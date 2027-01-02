#!/usr/bin/env node
/**
 * Read-only fare validity monitor (Phase 16.3E).
 *
 * Usage:
 *   npm run audit:fares -- [--date YYYY-MM-DD] [--horizon 60] [--json | --markdown]
 *   node scripts/audit-fare-validity.mjs --date 2026-12-24 --horizon 60 --json
 *
 * Non-blocking for validity findings (exit 0); nonzero exit (1) only for invalid
 * CLI arguments, DB/runtime errors, or malformed fare validity ranges (valid_to < valid_from).
 */

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const YEAR_SUFFIX_RE = /-\d{4}$/;
const DEFAULT_HORIZON_DAYS = 60;
const MAX_HORIZON_DAYS = 3650;

export function isValidIsoDate(value) {
  if (typeof value !== 'string' || !ISO_DATE_RE.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

export function addDaysIso(isoDate, days) {
  if (!isValidIsoDate(isoDate)) throw new Error(`Invalid ISO date: ${isoDate}`);
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  const yy = String(dt.getUTCFullYear()).padStart(4, '0');
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export function diffDaysIso(fromIso, toIso) {
  if (!isValidIsoDate(fromIso) || !isValidIsoDate(toIso)) {
    throw new Error(`Invalid ISO date range: ${fromIso}..${toIso}`);
  }
  const [fy, fm, fd] = fromIso.split('-').map(Number);
  const [ty, tm, td] = toIso.split('-').map(Number);
  const fromMs = Date.UTC(fy, fm - 1, fd);
  const toMs = Date.UTC(ty, tm - 1, td);
  return Math.round((toMs - fromMs) / 86_400_000);
}

export function toIsoDate(val) {
  if (val === null || val === undefined || val === '') return null;
  if (val instanceof Date) {
    const y = val.getFullYear();
    const m = String(val.getMonth() + 1).padStart(2, '0');
    const d = String(val.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  const s = String(val).slice(0, 10);
  return ISO_DATE_RE.test(s) ? s : null;
}

export function formatInstantInZone(instant, timeZone = 'Asia/Jakarta') {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(instant);
  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  return `${map.year}-${map.month}-${map.day}`;
}

export function getFareFamilyBaseCode(code) {
  return String(code || '').trim().toUpperCase().replace(YEAR_SUFFIX_RE, '');
}

function normalizeActiveHours(val) {
  return String(val || '00:00-24:00').trim().replace(/\s+/g, '');
}

/**
 * Strict successor compatibility:
 * - Same region_code and mode
 * - Same fare family base code (e.g., BODETABEK-DEPOK -> BODETABEK-DEPOK-2027, TJ-REG -> TJ-REG-2027)
 * - Same normalized active_hours (prevents TJ-PAGI <-> TJ-REG or peak <-> offpeak cross-matching)
 * - Strictly newer valid_from and extends past the expiring rule's valid_to
 */
export function isCompatibleSuccessor(rule, candidate) {
  if (!candidate || !candidate.is_active) return false;
  if (candidate.code === rule.code) return false;
  if ((candidate.region_code || 'jabodetabek') !== (rule.region_code || 'jabodetabek')) return false;
  if (candidate.mode !== rule.mode) return false;
  const explicitSuccessor = rule.pricing_details?.superseded_by;
  if (explicitSuccessor) {
    if (candidate.code !== explicitSuccessor) return false;
  } else {
    if (getFareFamilyBaseCode(candidate.code) !== getFareFamilyBaseCode(rule.code)) return false;
    if (normalizeActiveHours(candidate.active_hours) !== normalizeActiveHours(rule.active_hours)) return false;
  }
  const ruleFrom = toIsoDate(rule.valid_from);
  const ruleTo = toIsoDate(rule.valid_to);
  const candFrom = toIsoDate(candidate.valid_from);
  const candTo = toIsoDate(candidate.valid_to);
  if (!candFrom || !ruleTo) return false;
  if (ruleFrom && candFrom <= ruleFrom) return false;
  if (candTo && candTo <= ruleTo) return false;
  return true;
}

export function parseCliArgs(argv = []) {
  let referenceDate = null;
  let nowIso = null;
  let horizonDays = DEFAULT_HORIZON_DAYS;
  let format = 'text';

  for (let i = 0; i < argv.length; i++) {
    const rawArg = argv[i];
    const eqIdx = rawArg.indexOf('=');
    const arg = eqIdx >= 0 ? rawArg.slice(0, eqIdx) : rawArg;
    const inlineVal = eqIdx >= 0 ? rawArg.slice(eqIdx + 1) : undefined;
    const takeValue = () => (inlineVal !== undefined ? inlineVal : argv[++i]);

    if (arg === '--json') {
      format = 'json';
    } else if (arg === '--markdown') {
      format = 'markdown';
    } else if (arg === '--date' || arg === '--as-of') {
      const next = takeValue();
      if (!next || !isValidIsoDate(next)) {
        throw new Error(`Invalid ${arg} value "${next ?? ''}". Expected YYYY-MM-DD.`);
      }
      referenceDate = next;
    } else if (arg === '--now') {
      const next = takeValue();
      const dt = next ? new Date(next) : new Date(NaN);
      if (!next || Number.isNaN(dt.getTime())) {
        throw new Error(`Invalid --now timestamp "${next ?? ''}".`);
      }
      nowIso = dt.toISOString();
    } else if (arg === '--horizon') {
      const next = takeValue();
      if (next === undefined || !/^\d+$/.test(next)) {
        throw new Error(`Invalid --horizon value "${next ?? ''}". Expected integer 0..${MAX_HORIZON_DAYS}.`);
      }
      const n = Number(next);
      if (!Number.isInteger(n) || n < 0 || n > MAX_HORIZON_DAYS) {
        throw new Error(`Invalid --horizon value "${next}". Expected integer 0..${MAX_HORIZON_DAYS}.`);
      }
      horizonDays = n;
    } else {
      throw new Error(`Unknown argument: ${rawArg}`);
    }
  }

  return { referenceDate, nowIso, horizonDays, format };
}

export function evaluateFareValidity({
  fares = [],
  regionTimezones = {},
  referenceDate = null,
  now = new Date(),
  horizonDays = DEFAULT_HORIZON_DAYS,
} = {}) {
  if (referenceDate !== null && !isValidIsoDate(referenceDate)) {
    throw new Error(`Invalid referenceDate: ${referenceDate}`);
  }
  if (!Number.isInteger(horizonDays) || horizonDays < 0 || horizonDays > MAX_HORIZON_DAYS) {
    throw new Error(`Invalid horizonDays: ${horizonDays}`);
  }

  const activeFares = [];
  let inactiveCount = 0;
  const malformed = [];

  for (const row of fares) {
    if (!row || !row.code) {
      malformed.push('Fare row missing required code');
      continue;
    }
    if (!row.is_active) {
      inactiveCount++;
      continue;
    }
    const validFrom = toIsoDate(row.valid_from);
    const validTo = toIsoDate(row.valid_to);
    if (validFrom && validTo && validTo < validFrom) {
      malformed.push(`Fare "${row.code}" has valid_to (${validTo}) < valid_from (${validFrom})`);
      continue;
    }
    activeFares.push({
      ...row,
      region_code: row.region_code || 'jabodetabek',
      valid_from: validFrom,
      valid_to: validTo,
    });
  }

  if (malformed.length > 0) {
    throw new Error(`Malformed fare validity data:\n- ${malformed.join('\n- ')}`);
  }

  const upcomingExpiry = [];
  const expiredWithoutReplacement = [];
  const upcomingTariff = [];
  const coveredTransition = [];
  const validityGap = [];
  const overlappingValidity = [];
  let openEndedActiveCount = 0;
  let historicalCoveredCount = 0;

  for (const rule of activeFares) {
    const tz = regionTimezones[rule.region_code] || 'Asia/Jakarta';
    const refDate = referenceDate || formatInstantInZone(now, tz);
    const horizonEnd = addDaysIso(refDate, horizonDays);

    const isFuture = Boolean(rule.valid_from && rule.valid_from > refDate);
    const isExpired = Boolean(rule.valid_to && rule.valid_to < refDate);
    const isCurrent = !isFuture && !isExpired;

    if (isFuture) {
      if (rule.valid_from <= horizonEnd) {
        upcomingTariff.push({
          code: rule.code,
          region_code: rule.region_code,
          mode: rule.mode,
          base_fare_idr: Number(rule.base_fare_idr),
          valid_from: rule.valid_from,
          valid_to: rule.valid_to,
          days_until_effective: diffDaysIso(refDate, rule.valid_from),
          reference_date: refDate,
        });
      }
      continue;
    }

    if (isCurrent && !rule.valid_to) {
      openEndedActiveCount++;
      continue;
    }

    const successors = activeFares
      .filter((cand) => isCompatibleSuccessor(rule, cand))
      .sort((a, b) => a.valid_from.localeCompare(b.valid_from));
    const nextDay = addDaysIso(rule.valid_to, 1);
    const firstSuccessor = successors[0] || null;

    if (isExpired) {
      const activeSuccessor = successors.find(
        (c) => c.valid_from <= refDate && (!c.valid_to || c.valid_to >= refDate)
      );
      if (activeSuccessor) {
        if (activeSuccessor.valid_from <= rule.valid_to) {
          overlappingValidity.push({
            code: rule.code,
            successor_code: activeSuccessor.code,
            region_code: rule.region_code,
            mode: rule.mode,
            valid_to: rule.valid_to,
            successor_valid_from: activeSuccessor.valid_from,
            reference_date: refDate,
          });
        } else {
          historicalCoveredCount++;
        }
        continue;
      }

      if (firstSuccessor && firstSuccessor.valid_from > nextDay) {
        validityGap.push({
          code: rule.code,
          successor_code: firstSuccessor.code,
          region_code: rule.region_code,
          mode: rule.mode,
          valid_to: rule.valid_to,
          successor_valid_from: firstSuccessor.valid_from,
          gap_days: diffDaysIso(nextDay, firstSuccessor.valid_from),
          status: 'currently_in_gap',
          reference_date: refDate,
        });
      }

      expiredWithoutReplacement.push({
        code: rule.code,
        region_code: rule.region_code,
        mode: rule.mode,
        base_fare_idr: Number(rule.base_fare_idr),
        valid_from: rule.valid_from,
        valid_to: rule.valid_to,
        days_since_expiry: diffDaysIso(rule.valid_to, refDate),
        reference_date: refDate,
      });
      continue;
    }

    // Currently applicable rule with inclusive valid_to >= refDate
    if (rule.valid_to <= horizonEnd) {
      const daysRemaining = diffDaysIso(refDate, rule.valid_to);
      if (firstSuccessor) {
        if (firstSuccessor.valid_from === nextDay) {
          coveredTransition.push({
            code: rule.code,
            successor_code: firstSuccessor.code,
            region_code: rule.region_code,
            mode: rule.mode,
            valid_to: rule.valid_to,
            successor_valid_from: firstSuccessor.valid_from,
            days_remaining: daysRemaining,
            reference_date: refDate,
          });
        } else if (firstSuccessor.valid_from <= rule.valid_to) {
          overlappingValidity.push({
            code: rule.code,
            successor_code: firstSuccessor.code,
            region_code: rule.region_code,
            mode: rule.mode,
            valid_to: rule.valid_to,
            successor_valid_from: firstSuccessor.valid_from,
            reference_date: refDate,
          });
        } else {
          validityGap.push({
            code: rule.code,
            successor_code: firstSuccessor.code,
            region_code: rule.region_code,
            mode: rule.mode,
            valid_to: rule.valid_to,
            successor_valid_from: firstSuccessor.valid_from,
            gap_days: diffDaysIso(nextDay, firstSuccessor.valid_from),
            status: 'upcoming_gap',
            reference_date: refDate,
          });
        }
      } else {
        upcomingExpiry.push({
          code: rule.code,
          region_code: rule.region_code,
          mode: rule.mode,
          base_fare_idr: Number(rule.base_fare_idr),
          valid_from: rule.valid_from,
          valid_to: rule.valid_to,
          days_remaining: daysRemaining,
          reference_date: refDate,
        });
      }
    }
  }

  return {
    reference_date: referenceDate || formatInstantInZone(now, 'Asia/Jakarta'),
    reference_mode: referenceDate ? 'explicit_date' : 'regional_local_clock',
    horizon_days: horizonDays,
    totals: {
      active_rules: activeFares.length,
      inactive_rules: inactiveCount,
      open_ended_active_rules: openEndedActiveCount,
      historical_covered_transitions: historicalCoveredCount,
      upcoming_expiry: upcomingExpiry.length,
      expired_without_replacement: expiredWithoutReplacement.length,
      upcoming_tariff: upcomingTariff.length,
      covered_transition: coveredTransition.length,
      validity_gap: validityGap.length,
      overlapping_validity: overlappingValidity.length,
    },
    upcoming_expiry: upcomingExpiry,
    expired_without_replacement: expiredWithoutReplacement,
    upcoming_tariff: upcomingTariff,
    covered_transition: coveredTransition,
    validity_gap: validityGap,
    overlapping_validity: overlappingValidity,
  };
}

export function formatReportText(report) {
  const lines = [
    `Fare Validity Monitor (ref=${report.reference_date}, mode=${report.reference_mode}, horizon=${report.horizon_days}d)`,
    `Active rules: ${report.totals.active_rules} (open-ended: ${report.totals.open_ended_active_rules}, inactive: ${report.totals.inactive_rules}, historical covered: ${report.totals.historical_covered_transitions})`,
    `Upcoming expiry: ${report.totals.upcoming_expiry} | Expired w/o replacement: ${report.totals.expired_without_replacement} | Upcoming tariff: ${report.totals.upcoming_tariff} | Covered transition: ${report.totals.covered_transition} | Validity gap: ${report.totals.validity_gap} | Overlap: ${report.totals.overlapping_validity}`,
  ];
  for (const r of report.upcoming_expiry) {
    lines.push(`  [UPCOMING_EXPIRY] ${r.code} (${r.region_code}/${r.mode}) valid_to=${r.valid_to} (${r.days_remaining}d left) — no replacement`);
  }
  for (const r of report.expired_without_replacement) {
    lines.push(`  [EXPIRED_NO_REPLACEMENT] ${r.code} (${r.region_code}/${r.mode}) valid_to=${r.valid_to} (${r.days_since_expiry}d ago)`);
  }
  for (const r of report.covered_transition) {
    lines.push(`  [COVERED_TRANSITION] ${r.code} (valid_to=${r.valid_to}, ${r.days_remaining}d left) -> ${r.successor_code} (valid_from=${r.successor_valid_from})`);
  }
  for (const r of report.upcoming_tariff) {
    lines.push(`  [UPCOMING_TARIFF] ${r.code} (${r.region_code}/${r.mode}) valid_from=${r.valid_from} (in ${r.days_until_effective}d, Rp${r.base_fare_idr})`);
  }
  for (const r of report.validity_gap) {
    lines.push(`  [VALIDITY_GAP] ${r.code} (valid_to=${r.valid_to}) -> ${r.successor_code} (valid_from=${r.successor_valid_from}, gap=${r.gap_days}d, ${r.status})`);
  }
  for (const r of report.overlapping_validity) {
    lines.push(`  [OVERLAP] ${r.code} (valid_to=${r.valid_to}) overlaps ${r.successor_code} (valid_from=${r.successor_valid_from})`);
  }
  return lines.join('\n');
}

export function formatReportMarkdown(report) {
  const lines = [
    `## Fare Validity Monitor`,
    ``,
    `- **Reference date:** \`${report.reference_date}\` (\`${report.reference_mode}\`)`,
    `- **Horizon:** \`${report.horizon_days}\` days`,
    `- **Rules:** ${report.totals.active_rules} active (${report.totals.open_ended_active_rules} open-ended, ${report.totals.inactive_rules} inactive, ${report.totals.historical_covered_transitions} historical covered)`,
    ``,
    `| Category | Count | Details |`,
    `| --- | ---: | --- |`,
    `| Upcoming expiry (no replacement) | ${report.totals.upcoming_expiry} | ${report.upcoming_expiry.map((r) => `\`${r.code}\` (ends ${r.valid_to})`).join(', ') || 'None'} |`,
    `| Expired without replacement | ${report.totals.expired_without_replacement} | ${report.expired_without_replacement.map((r) => `\`${r.code}\` (ended ${r.valid_to})`).join(', ') || 'None'} |`,
    `| Covered transition | ${report.totals.covered_transition} | ${report.covered_transition.map((r) => `\`${r.code}\` → \`${r.successor_code}\` (${r.successor_valid_from})`).join(', ') || 'None'} |`,
    `| Upcoming tariff | ${report.totals.upcoming_tariff} | ${report.upcoming_tariff.map((r) => `\`${r.code}\` (${r.valid_from})`).join(', ') || 'None'} |`,
    `| Validity gap | ${report.totals.validity_gap} | ${report.validity_gap.map((r) => `\`${r.code}\` → \`${r.successor_code}\` (${r.gap_days}d gap)`).join(', ') || 'None'} |`,
    `| Overlapping validity | ${report.totals.overlapping_validity} | ${report.overlapping_validity.map((r) => `\`${r.code}\` / \`${r.successor_code}\``).join(', ') || 'None'} |`,
  ];
  return lines.join('\n');
}

export async function runFareAuditFromDb(options = {}) {
  const connectionString =
    options.connectionString ||
    process.env.DATABASE_URL ||
    process.env.DATABASE_URL_TEST ||
    'postgresql://postgres:postgres@127.0.0.1:5434/transit_companion';

  const client = new pg.Client({ connectionString });
  await client.connect();
  try {
    await client.query('BEGIN TRANSACTION READ ONLY');
    const [regionsRes, faresRes] = await Promise.all([
      client.query(`SELECT code, timezone FROM regions`),
      client.query(`
        SELECT code, mode, region_code, service_name, scheme, base_fare_idr, active_hours,
               to_char(valid_from, 'YYYY-MM-DD') AS valid_from,
               to_char(valid_to, 'YYYY-MM-DD') AS valid_to,
               is_active, pricing_details
        FROM fares
        ORDER BY region_code, mode, code
      `),
    ]);
    await client.query('COMMIT');
    const regionTimezones = Object.fromEntries(regionsRes.rows.map((r) => [r.code, r.timezone]));
    return evaluateFareValidity({
      fares: faresRes.rows,
      regionTimezones,
      referenceDate: options.referenceDate ?? null,
      now: options.nowIso ? new Date(options.nowIso) : new Date(),
      horizonDays: options.horizonDays ?? DEFAULT_HORIZON_DAYS,
    });
  } catch (err) {
    try {
      await client.query('ROLLBACK');
    } catch {
      // ignore rollback failure on closed/errored connection
    }
    throw err;
  } finally {
    await client.end();
  }
}

const isDirectExecution =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isDirectExecution) {
  try {
    const parsed = parseCliArgs(process.argv.slice(2));
    const report = await runFareAuditFromDb(parsed);
    if (parsed.format === 'json') {
      console.log(JSON.stringify(report, null, 2));
    } else if (parsed.format === 'markdown') {
      console.log(formatReportMarkdown(report));
    } else {
      console.log(formatReportText(report));
    }
  } catch (err) {
    console.error(`[audit:fares] ${err instanceof Error ? err.message : String(err)}`);
    process.exitCode = 1;
  }
}

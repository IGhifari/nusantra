#!/usr/bin/env node
/**
 * Broad semantic routing regression baseline generator & comparator.
 * Requires built API (`npm run build`) and safe test DB env vars:
 *   DATABASE_URL_TEST=postgresql://postgres:postgres@127.0.0.1:5434/transit_companion_test
 *   DATABASE_URL=$DATABASE_URL_TEST
 *
 * Usage:
 *   node scripts/golden-routing.mjs [out.json] [--limit N]
 *   node scripts/golden-routing.mjs --compare <before.json> <after.json>
 */

import fs from 'node:fs';
import path from 'node:path';
import { assertTestDatabaseUrl } from '../apps/api/tests/helpers/testDbGuard.js';

const args = process.argv.slice(2);
const compareIdx = args.indexOf('--compare');

const NON_DETERMINISTIC_KEYS = new Set(['id', 'created_at', 'updated_at', 'timestamp', 'elapsed_ms']);

function normalizeValue(val) {
  if (val === null || val === undefined) return val;
  if (val instanceof Date) return val.toISOString();
  if (Array.isArray(val)) return val.map(normalizeValue);
  if (typeof val === 'object') {
    const sorted = {};
    for (const key of Object.keys(val).sort()) {
      if (NON_DETERMINISTIC_KEYS.has(key)) continue;
      sorted[key] = normalizeValue(val[key]);
    }
    return sorted;
  }
  return val;
}

function diffCaseMaps(aCases, bCases) {
  const aKeys = Object.keys(aCases || {});
  const bKeys = Object.keys(bCases || {});
  const diffs = [];
  if (aKeys.length !== bKeys.length) {
    diffs.push(`Case count mismatch: ${aKeys.length} vs ${bKeys.length}`);
  }
  const allKeys = new Set([...aKeys, ...bKeys]);
  for (const key of allKeys) {
    if (JSON.stringify(aCases[key]) !== JSON.stringify(bCases[key])) {
      diffs.push(key);
    }
  }
  return { totalCompared: allKeys.size, diffCount: diffs.length, sampleDiffs: diffs.slice(0, 10) };
}

if (compareIdx !== -1) {
  const before = JSON.parse(fs.readFileSync(args[compareIdx + 1], 'utf8'));
  const after = JSON.parse(fs.readFileSync(args[compareIdx + 2], 'utf8'));
  const cmp = diffCaseMaps(before.cases, after.cases);
  console.log(JSON.stringify({ mode: 'compare', ...cmp }));
  if (cmp.diffCount > 0) process.exitCode = 1;
  process.exit();
}

const dbUrlTest = process.env.DATABASE_URL_TEST?.trim();
assertTestDatabaseUrl(dbUrlTest);
if (process.env.DATABASE_URL?.trim() !== dbUrlTest) {
  throw new Error('DATABASE_URL must match DATABASE_URL_TEST before running golden-routing.mjs.');
}

const { pool } = await import('../apps/api/dist/config/db.js');
const { planRoutes, invalidateNetworkCache } = await import('../apps/api/dist/services/routing/index.js');

const DEPART_TIMES = [
  { id: 'weekday_0730', iso: '2026-12-07T07:30:00+07:00' },
  { id: 'weekday_2135', iso: '2026-12-07T21:35:00+07:00' },
  { id: 'saturday_0800', iso: '2026-12-05T08:00:00+07:00' },
];

const SORTS = ['fastest', 'cheapest', 'fewest_transfers'];

const MODE_FILTERS = [
  { id: 'all', modes: null },
  { id: 'krl_only', modes: ['krl'] },
  { id: 'tj_mrt', modes: ['transjakarta', 'mrt'] },
];

const PAIR_SPECS = [
  { id: 'krl_bogor_manggarai', from: 'krl:B26', to: 'krl:B09' },
  { id: 'mrt_lebakbulus_hi', from: 'mrt:M01', to: 'mrt:M13' },
  { id: 'tj_mrt_jaklingko', from: 'tj:G00066', to: 'mrt:M01' },
  { id: 'p11_botani_lebakbulus', from: 'tj:B08181P', to: 'mrt:M01' },
  { id: 'krl_mrt_bogor_lebakbulus', from: 'krl:B26', to: 'mrt:M01' },
  { id: 'whoosh_halim_padalarang', from: 'jkt:whoosh:WH01', to: 'bdg:whoosh:WH03' },
  { id: 'sumbar_padang_bukittinggi', from: 'sumbar:ka:PLA', to: 'sumbar:damri:bukittinggi' },
  { id: 'sumut_medan_pmf', from: 'sumut:ka:MDN', to: 'sumut:damri:plaza_medan_fair' },
  { id: 'kaltara_tarakan_tanjungselor', from: 'kaltara:speedboat:tengkayu-1', to: 'kaltara:speedboat:kayan-2' },
];

const limitIdx = args.indexOf('--limit');
const pairLimit = limitIdx !== -1 ? Math.max(1, parseInt(args[limitIdx + 1], 10) || PAIR_SPECS.length) : PAIR_SPECS.length;
const positional = args.filter((a, i) => !a.startsWith('--') && (limitIdx === -1 || i !== limitIdx + 1));
const outPath = positional[0] || 'scratch/golden-routing-sample.json';

try {
  const { rows } = await pool.query('SELECT id, external_id FROM stops WHERE is_active = TRUE');
  const extToId = new Map(rows.map((r) => [r.external_id, Number(r.id)]));
  const selected = PAIR_SPECS.slice(0, pairLimit).map((p) => {
    const fromId = extToId.get(p.from);
    const toId = extToId.get(p.to);
    if (fromId == null || toId == null) throw new Error(`Missing stop external_id for ${p.id}`);
    return { ...p, fromId, toId };
  });

  invalidateNetworkCache();
  const cases = {};
  let totalCases = 0;
  for (const pair of selected) {
    for (const sort of SORTS) {
      for (const mf of MODE_FILTERS) {
        for (const dt of DEPART_TIMES) {
          const key = `${pair.id}__${sort}__${mf.id}__${dt.id}`;
          const res = await planRoutes(pair.fromId, pair.toId, { sort, modes: mf.modes, departAt: dt.iso });
          cases[key] = normalizeValue(res);
          totalCases += 1;
        }
      }
    }
  }

  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify({ meta: { pairs: selected.length, totalCases }, cases }, null, 2) + '\n', 'utf8');
  console.log(JSON.stringify({ mode: 'generate', outPath, pairs: selected.length, totalCases }));
} finally {
  await pool.end();
}

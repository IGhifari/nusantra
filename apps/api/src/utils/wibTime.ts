export const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;
export const WITA_OFFSET_MS = 8 * 60 * 60 * 1000;

export function zoneOffsetMinutes(timeZone: string): number {
  return timeZone === 'Asia/Jayapura' ? 540 : timeZone === 'Asia/Makassar' ? 480 : 420;
}

function zoneOffsetLabel(timeZone: string): string {
  return `+${String(zoneOffsetMinutes(timeZone) / 60).padStart(2, '0')}:00`;
}
export const LAST_SERVICE_WARNING_THRESHOLD_MIN = 45;
const ASSUMED_HOURS_WARNING = 'Jam operasional berupa jam perkiraan — cek aplikasi operator';

const HHMM_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;
const ISO_DATETIME_RE =
  /^(\d{4})-(\d{2})-(\d{2})T([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d)(?:\.\d{1,3})?)?(Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)?$/;

export type DayType = 'weekday' | 'weekend';

export interface ZoneParts {
  year: number;
  month: number;
  day: number;
  dayOfWeek: number;
  hour: number;
  minute: number;
  minuteOfDay: number;
  dayType: DayType;
  hhmm: string;
  isoDate: string;
  isoWib: string;
  timeZone: string;
  zoneLabel: 'WIB' | 'WITA' | 'WIT';
}

export interface ServiceWindowLike {
  day_type: string;
  start_minute: number | string;
  end_minute: number | string;
  headway_minutes: number | string;
  is_assumed?: boolean | null;
  headway_estimated?: boolean | null;
}

export interface ServiceEvaluationContext {
  dayOfWeek: number;
  minuteOfDay: number;
}

export interface ServiceEvaluationOptions {
  toleranceMinutes?: number;
  zoneLabel?: string;
}

export interface ServiceEvaluationResult {
  operating: boolean;
  headwayMinutes: number;
  isAssumed: boolean;
  headwayEstimated?: boolean;
  windowStartMinute?: number | null;
  windowEndMinute?: number | null;
  windowZoneLabel?: string | null;
  lastServiceWarning: string | null;
  assumedWarning: string | null;
  nextServiceMinute: number | null;
}

export interface ParseDepartAtSuccess extends ZoneParts {
  date: Date;
  explicit: boolean;
}

export interface ParseDepartAtError {
  error: string;
}

export type ParseDepartAtResult = ParseDepartAtSuccess | ParseDepartAtError;

export interface FormatMinuteOptions {
  formatEndBoundary?: boolean;
}

interface WindowMatch {
  win: ServiceWindowLike;
  effectiveEnd: number;
  span: number;
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

/**
 * Convert any JS Date to explicit Indonesian local (WIB/WITA/WIT) calendar & clock components,
 * completely independent of the host/server local timezone.
 */
export function getZoneParts(date: Date = new Date(), timeZone: string = 'Asia/Jakarta'): ZoneParts {
  const offset = zoneOffsetMinutes(timeZone) * 60_000;
  const shifted = new Date(date.getTime() + offset);
  const year = shifted.getUTCFullYear();
  const month = shifted.getUTCMonth() + 1;
  const day = shifted.getUTCDate();
  const dayOfWeek = shifted.getUTCDay(); // 0=Sun..6=Sat
  const hour = shifted.getUTCHours();
  const minute = shifted.getUTCMinutes();
  const minuteOfDay = hour * 60 + minute;
  const dayType: DayType = dayOfWeek === 0 || dayOfWeek === 6 ? 'weekend' : 'weekday';
  const hhmm = `${pad2(hour)}:${pad2(minute)}`;
  const isoDate = `${year}-${pad2(month)}-${pad2(day)}`;
  const isoWib = `${isoDate}T${hhmm}:00${zoneOffsetLabel(timeZone)}`;

  return {
    year,
    month,
    day,
    dayOfWeek,
    hour,
    minute,
    minuteOfDay,
    dayType,
    hhmm,
    isoDate,
    isoWib,
    timeZone,
    zoneLabel: timeZone === 'Asia/Jayapura' ? 'WIT' : timeZone === 'Asia/Makassar' ? 'WITA' : 'WIB',
  };
}

export function getWibParts(date: Date = new Date()): ZoneParts {
  return getZoneParts(date, 'Asia/Jakarta');
}

/**
 * Format minute-of-day (0..2880) as HH:MM in the route's local timezone (WIB/WITA/WIT).
 * Preserves "24:00" when formatEndBoundary=true and minute === 1440.
 */
export function formatMinuteOfDayWib(
  minute: number | string,
  { formatEndBoundary = false }: FormatMinuteOptions = {}
): string {
  const rounded = Math.round(Number(minute));
  if (formatEndBoundary && rounded === 1440) return '24:00';
  const normalized = ((rounded % 1440) + 1440) % 1440;
  const h = Math.floor(normalized / 60);
  const m = normalized % 60;
  return `${pad2(h)}:${pad2(m)}`;
}

function parseIsoDepartAt(
  trimmed: string,
  isoMatch: RegExpExecArray,
  timeZone: string
): ParseDepartAtResult {
  const year = Number(isoMatch[1]);
  const month = Number(isoMatch[2]);
  const day = Number(isoMatch[3]);
  const second = isoMatch[6] ? Number(isoMatch[6]) : 0;
  const tz = isoMatch[7];

  // Verify calendar date didn't overflow (e.g. 2026-02-30)
  const checkDate = new Date(Date.UTC(year, month - 1, day));
  if (
    checkDate.getUTCFullYear() !== year ||
    checkDate.getUTCMonth() + 1 !== month ||
    checkDate.getUTCDate() !== day
  ) {
    return { error: 'Parameter "depart_at" memiliki tanggal tidak valid.' };
  }

  const normalizedIso = tz
    ? trimmed
    : `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}T${isoMatch[4]}:${isoMatch[5]}:${pad2(second)}${zoneOffsetLabel(timeZone)}`;
  const date = new Date(normalizedIso);
  if (Number.isNaN(date.getTime())) {
    return { error: 'Parameter "depart_at" tidak valid.' };
  }
  return { date, explicit: true, ...getZoneParts(date, timeZone) };
}

/**
 * Parse optional `depart_at` parameter in the target timezone (WIB/WITA/WIT):
 * - empty / undefined / "now" -> referenceNow in `timeZone`
 * - "HH:MM" -> today's calendar date in `timeZone` at HH:MM
 * - ISO 8601 datetime (with Z / ±HH:MM, or without offset treated as `timeZone`)
 */
export function parseDepartAt(
  raw: unknown,
  referenceNow: Date = new Date(),
  timeZone: string = 'Asia/Jakarta'
): ParseDepartAtResult {
  const offset = zoneOffsetMinutes(timeZone) * 60_000;
  const zoneParts = (date: Date): ZoneParts => getZoneParts(date, timeZone);
  if (raw === undefined || raw === null) {
    return { date: referenceNow, explicit: false, ...zoneParts(referenceNow) };
  }

  const trimmed = String(raw).trim();
  if (!trimmed || trimmed.toLowerCase() === 'now') {
    return { date: referenceNow, explicit: false, ...zoneParts(referenceNow) };
  }

  const hhmmMatch = HHMM_RE.exec(trimmed);
  if (hhmmMatch) {
    const hour = Number(hhmmMatch[1]);
    const minute = Number(hhmmMatch[2]);
    const refParts = zoneParts(referenceNow);
    const utcMs = Date.UTC(refParts.year, refParts.month - 1, refParts.day, hour, minute, 0, 0) - offset;
    const date = new Date(utcMs);
    return { date, explicit: true, ...zoneParts(date) };
  }

  const isoMatch = ISO_DATETIME_RE.exec(trimmed);
  if (isoMatch) {
    return parseIsoDepartAt(trimmed, isoMatch, timeZone);
  }

  return {
    error:
      'Parameter "depart_at" tidak valid. Gunakan format HH:MM (WIB) atau ISO 8601 (mis. 2026-12-05T07:30:00+07:00).',
  };
}

function getEffectiveDayTypeForOffset(baseDayOfWeek: number, dayOffset: number): DayType {
  const dow = ((baseDayOfWeek + dayOffset) % 7 + 7) % 7;
  return dow === 0 || dow === 6 ? 'weekend' : 'weekday';
}

function windowMatchesDayType(win: ServiceWindowLike, dayType: DayType): boolean {
  return win.day_type === 'all' || win.day_type === dayType;
}

/**
 * Determine whether a route operates continuously across a 24h cycle for a given dayType.
 */
function computeContinuousEndMinute(
  windowsForDay: readonly ServiceWindowLike[],
  matchedEndMinute: number
): number {
  let end = matchedEndMinute;
  // Walk up to 4 contiguous handoffs (e.g. peak -> off-peak -> AMARI)
  for (let i = 0; i < 4; i++) {
    const next = windowsForDay.find(
      (w) => Number(w.start_minute) <= end && Number(w.end_minute) > end
    );
    if (!next) break;
    end = Number(next.end_minute);
    if (end - matchedEndMinute >= 1440) break;
  }
  return end;
}

function collectWindowMatches(
  todayWindows: readonly ServiceWindowLike[],
  prevDayOvernight: readonly ServiceWindowLike[],
  clockMin: number
): WindowMatch[] {
  const matches: WindowMatch[] = [];
  for (const w of todayWindows) {
    const start = Number(w.start_minute);
    const end = Number(w.end_minute);
    if (clockMin >= start && clockMin < end) {
      matches.push({ win: w, effectiveEnd: end, span: end - start });
    }
  }
  for (const w of prevDayOvernight) {
    const start = Number(w.start_minute);
    const end = Number(w.end_minute);
    const shiftedClock = clockMin + 1440;
    if (shiftedClock >= start && shiftedClock < end) {
      matches.push({ win: w, effectiveEnd: end - 1440, span: end - start });
    }
  }
  if (matches.length > 1) {
    // Prefer specific day_type over 'all', then narrower window (e.g. peak), then shorter headway
    matches.sort((a, b) => {
      const aSpec = a.win.day_type === 'all' ? 1 : 0;
      const bSpec = b.win.day_type === 'all' ? 1 : 0;
      if (aSpec !== bSpec) return aSpec - bSpec;
      if (a.span !== b.span) return a.span - b.span;
      return Number(a.win.headway_minutes) - Number(b.win.headway_minutes);
    });
  }
  return matches;
}

function evaluateContinuityAndClosing(
  chosen: WindowMatch,
  todayWindows: readonly ServiceWindowLike[],
  windowList: readonly ServiceWindowLike[],
  nextDayType: DayType,
  clockMin: number,
  headwayMinutes: number,
  isAssumed: boolean,
  zoneLabel: string
): { boardingBeyondClose: boolean; lastServiceWarning: string | null } {
  const continuityWindows: ServiceWindowLike[] = [
    ...todayWindows,
    ...windowList
      .filter((w) => windowMatchesDayType(w, nextDayType))
      .map((w) => ({
        ...w,
        start_minute: Number(w.start_minute) + 1440,
        end_minute: Number(w.end_minute) + 1440,
      })),
  ];
  const continuousEnd = computeContinuousEndMinute(continuityWindows, chosen.effectiveEnd);
  const estWaitMin = Number((headwayMinutes / 2).toFixed(1));
  if (!isAssumed && clockMin + estWaitMin > continuousEnd) {
    return { boardingBeyondClose: true, lastServiceWarning: null };
  }
  const remainingMin = continuousEnd - clockMin;
  const lastServiceWarning =
    remainingMin > 0 && remainingMin <= LAST_SERVICE_WARNING_THRESHOLD_MIN
      ? `Layanan terakhir sekitar ${formatMinuteOfDayWib(continuousEnd, { formatEndBoundary: true })} ${zoneLabel} (perkiraan, cek aplikasi operator)`
      : null;
  return { boardingBeyondClose: false, lastServiceWarning };
}

function findToleranceMatch(
  windowList: readonly ServiceWindowLike[],
  todayWindows: readonly ServiceWindowLike[],
  prevDayType: DayType,
  nextDayType: DayType,
  clockMin: number,
  safeTolerance: number
): ServiceWindowLike | null {
  const nextDayWindows = windowList.filter((w) => windowMatchesDayType(w, nextDayType));
  const prevDayWindows = windowList.filter((w) => windowMatchesDayType(w, prevDayType));

  const toleranceWindows: Array<{ win: ServiceWindowLike; start: number; end: number }> = [];
  for (const w of todayWindows) {
    toleranceWindows.push({ win: w, start: Number(w.start_minute), end: Number(w.end_minute) });
  }
  for (const w of prevDayWindows) {
    // Previous day's window ending near midnight (e.g. 23:55 -> end - 1440 = -5; at 00:10 gap = 15)
    toleranceWindows.push({
      win: w,
      start: Number(w.start_minute) - 1440,
      end: Number(w.end_minute) - 1440,
    });
  }
  for (const w of nextDayWindows) {
    // Next day's window starting just after midnight (e.g. 00:10 -> start + 1440 = 1450)
    toleranceWindows.push({
      win: w,
      start: Number(w.start_minute) + 1440,
      end: Number(w.end_minute) + 1440,
    });
  }

  let nearestWin: ServiceWindowLike | null = null;
  let nearestGap = Infinity;
  for (const candidate of toleranceWindows) {
    let gap = Infinity;
    if (clockMin < candidate.start) gap = candidate.start - clockMin;
    else if (clockMin >= candidate.end) gap = clockMin - candidate.end;
    if (gap <= safeTolerance && gap < nearestGap) {
      nearestGap = gap;
      nearestWin = candidate.win;
    }
  }
  return nearestWin;
}

function findNextServiceMinute(
  windowList: readonly ServiceWindowLike[],
  todayWindows: readonly ServiceWindowLike[],
  dayOfWeek: number,
  dayOffset: number,
  clockMin: number
): number | null {
  const upcomingToday = todayWindows
    .map((w) => Number(w.start_minute))
    .filter((s) => s > clockMin)
    .sort((a, b) => a - b);

  if (upcomingToday.length > 0) {
    return upcomingToday[0];
  }

  // Check next 7 days (handles weekday-only or weekend-only routes cleanly)
  for (let d = 1; d <= 7; d++) {
    const futureType = getEffectiveDayTypeForOffset(dayOfWeek, dayOffset + d);
    const futureStarts = windowList
      .filter((w) => windowMatchesDayType(w, futureType))
      .map((w) => Number(w.start_minute))
      .sort((a, b) => a - b);
    if (futureStarts.length > 0) {
      return futureStarts[0] + d * 1440;
    }
  }
  return null;
}

/**
 * Evaluate a route's operating status & headway at a given regional local clock minute (WIB/WITA/WIT).
 *
 * Rules (approved design):
 * - Windows with `is_assumed = TRUE` NEVER block routing; they attach a "jam perkiraan" warning.
 * - Only verified official schedules (no assumed windows) may mark a route as not operating.
 */
export function evaluateRouteService(
  windows: readonly ServiceWindowLike[] | null | undefined = [],
  { dayOfWeek, minuteOfDay }: ServiceEvaluationContext,
  fallbackHeadwayMinutes: number | string = 10,
  { toleranceMinutes = 0, zoneLabel = 'WIB' }: ServiceEvaluationOptions = {}
): ServiceEvaluationResult {
  const safeFallbackHw = Number(fallbackHeadwayMinutes) > 0 ? Number(fallbackHeadwayMinutes) : 10;
  const windowList: readonly ServiceWindowLike[] = Array.isArray(windows) ? windows : [];

  if (windowList.length === 0) {
    return {
      operating: true,
      headwayMinutes: safeFallbackHw,
      isAssumed: true,
      lastServiceWarning: null,
      assumedWarning: ASSUMED_HOURS_WARNING,
      nextServiceMinute: null,
    };
  }

  const dayOffset = Math.floor(minuteOfDay / 1440);
  const clockMin = ((minuteOfDay % 1440) + 1440) % 1440;
  const dayType = getEffectiveDayTypeForOffset(dayOfWeek, dayOffset);
  const prevDayType = getEffectiveDayTypeForOffset(dayOfWeek, dayOffset - 1);
  const nextDayType = getEffectiveDayTypeForOffset(dayOfWeek, dayOffset + 1);

  const hasAnyAssumed = windowList.some((w) => Boolean(w.is_assumed));
  const todayWindows = windowList.filter((w) => windowMatchesDayType(w, dayType));
  const prevDayOvernight = windowList.filter(
    (w) => windowMatchesDayType(w, prevDayType) && Number(w.end_minute) > 1440
  );

  const matches = collectWindowMatches(todayWindows, prevDayOvernight, clockMin);
  if (matches.length > 0) {
    const chosen = matches[0];
    const hw = Number(chosen.win.headway_minutes) || safeFallbackHw;
    const isAssumed = Boolean(chosen.win.is_assumed);
    const { boardingBeyondClose, lastServiceWarning } = evaluateContinuityAndClosing(
      chosen,
      todayWindows,
      windowList,
      nextDayType,
      clockMin,
      hw,
      isAssumed,
      zoneLabel
    );

    if (!boardingBeyondClose) {
      return {
        operating: true,
        headwayMinutes: hw,
        isAssumed,
        headwayEstimated: Boolean(chosen.win.headway_estimated),
        windowStartMinute: Number(chosen.win.start_minute),
        windowEndMinute: Number(chosen.win.end_minute),
        windowZoneLabel: zoneLabel,
        lastServiceWarning,
        assumedWarning: isAssumed ? ASSUMED_HOURS_WARNING : null,
        nextServiceMinute: null,
      };
    }
  }

  // No window matches clockMin:
  // If route schedule is assumed (is_assumed=TRUE), DO NOT block routing (Requirement 2a)
  if (hasAnyAssumed) {
    return {
      operating: true,
      headwayMinutes: safeFallbackHw,
      isAssumed: true,
      lastServiceWarning: null,
      assumedWarning: ASSUMED_HOURS_WARNING,
      nextServiceMinute: null,
    };
  }

  // Optional KRL tolerance: allow boarding within <= toleranceMinutes outside an official window
  // (e.g. per-line KRL hours differ by station), marking the leg as "jam perkiraan" instead of blocking.
  const safeTolerance = Number(toleranceMinutes) > 0 ? Number(toleranceMinutes) : 0;
  if (safeTolerance > 0) {
    const nearestToleranceWin = findToleranceMatch(
      windowList,
      todayWindows,
      prevDayType,
      nextDayType,
      clockMin,
      safeTolerance
    );
    if (nearestToleranceWin) {
      return {
        operating: true,
        headwayMinutes: Number(nearestToleranceWin.headway_minutes) || safeFallbackHw,
        isAssumed: true,
        lastServiceWarning: null,
        assumedWarning: ASSUMED_HOURS_WARNING,
        nextServiceMinute: null,
      };
    }
  }

  // Official verified schedule and currently outside operating hours -> compute next start_minute
  return {
    operating: false,
    headwayMinutes: safeFallbackHw,
    isAssumed: false,
    lastServiceWarning: null,
    assumedWarning: null,
    nextServiceMinute: findNextServiceMinute(windowList, todayWindows, dayOfWeek, dayOffset, clockMin),
  };
}

/**
 * 7-bit weekday bitmask aligned with Date.prototype.getUTCDay() (0=Sun..6=Sat).
 */
export const WEEKDAY_MASK = Object.freeze({
  SUN: 1 << 0,
  MON: 1 << 1,
  TUE: 1 << 2,
  WED: 1 << 3,
  THU: 1 << 4,
  FRI: 1 << 5,
  SAT: 1 << 6,
  WEEKDAYS: (1 << 1) | (1 << 2) | (1 << 3) | (1 << 4) | (1 << 5),
  WEEKENDS: (1 << 0) | (1 << 6),
  DAILY: 0b1111111,
} as const);

/**
 * Evaluates whether a scheduled service is active on a given regional local service date
 * (YYYY-MM-DD), checking validFrom/validUntil bounds and the 7-bit weekday bitmask.
 * Host-timezone-independent (parses YYYY-MM-DD at UTC midnight).
 * Omitted/null serviceDays defaults to DAILY (0b1111111) for backward compatibility.
 */
export function isServiceDayActive(
  serviceDateIso: string,
  serviceDays?: number | null,
  validFrom?: string | null,
  validUntil?: string | null
): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(serviceDateIso)) return false;
  if (validFrom && serviceDateIso < validFrom) return false;
  if (validUntil && serviceDateIso > validUntil) return false;
  const mask = serviceDays === undefined || serviceDays === null ? WEEKDAY_MASK.DAILY : serviceDays;
  if (!Number.isInteger(mask) || mask <= 0 || mask > WEEKDAY_MASK.DAILY) return false;
  const dow = new Date(`${serviceDateIso}T00:00:00Z`).getUTCDay();
  return ((mask >> dow) & 1) === 1;
}

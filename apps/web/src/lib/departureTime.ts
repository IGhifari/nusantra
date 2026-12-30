import { extractDepartIsoDate, extractDepartTimeHHMM, isValidDepartIso, isValidTimeHHMM } from './routePlanHelpers';

export type IndonesianZoneLabel = 'WIB' | 'WITA' | 'WIT';

export interface OriginTimezoneInfo {
  readonly timeZone: string;
  readonly label: IndonesianZoneLabel;
  readonly offset: '+07:00' | '+08:00' | '+09:00';
  readonly resolved: boolean;
}

const VALID_DATE_YMD_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const ISO_OFFSET_RE = /(Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/;

export function isValidDateYMD(val: unknown): val is string {
  if (typeof val !== 'string') return false;
  const match = VALID_DATE_YMD_RE.exec(val.trim());
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const check = new Date(Date.UTC(year, month - 1, day));
  return (
    check.getUTCFullYear() === year &&
    check.getUTCMonth() + 1 === month &&
    check.getUTCDate() === day
  );
}

export function resolveOriginTimezone(regionTimezone?: string | null): OriginTimezoneInfo {
  if (regionTimezone === 'Asia/Jayapura') {
    return { timeZone: 'Asia/Jayapura', label: 'WIT', offset: '+09:00', resolved: true };
  }
  if (regionTimezone === 'Asia/Makassar') {
    return { timeZone: 'Asia/Makassar', label: 'WITA', offset: '+08:00', resolved: true };
  }
  if (regionTimezone === 'Asia/Jakarta' || regionTimezone === 'Asia/Pontianak') {
    return { timeZone: regionTimezone, label: 'WIB', offset: '+07:00', resolved: true };
  }
  return { timeZone: 'Asia/Jakarta', label: 'WIB', offset: '+07:00', resolved: false };
}

export function resolveSelectedOriginTimezone({
  fromId,
  originStop,
  regions,
}: {
  fromId: string;
  originStop: { id: string | number; region_code?: string | null } | null | undefined;
  regions: readonly { code: string; timezone?: string | null }[];
}): OriginTimezoneInfo {
  const cleanFromId = fromId.trim();
  if (!cleanFromId) {
    return { timeZone: 'Asia/Jakarta', label: 'WIB', offset: '+07:00', resolved: true };
  }
  if (!originStop || String(originStop.id) !== cleanFromId) {
    return { timeZone: 'Asia/Jakarta', label: 'WIB', offset: '+07:00', resolved: false };
  }
  const region = regions.find((candidate) => candidate.code === originStop.region_code);
  return resolveOriginTimezone(region?.timezone);
}

export function getLocalDateYMD(timeZone: string, now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const year = parts.find((p) => p.type === 'year')?.value ?? '2026';
  const month = parts.find((p) => p.type === 'month')?.value ?? '01';
  const day = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${year}-${month}-${day}`;
}

export function getLocalTimeHHMM(timeZone: string, now: Date = new Date()): string {
  const formatted = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(now);
  return formatted.startsWith('24:') ? `00:${formatted.slice(3)}` : formatted;
}

export function extractDepartIsoOffset(departAtIso: string | null | undefined): string | null {
  if (!departAtIso || !isValidDepartIso(departAtIso)) return null;
  const match = ISO_OFFSET_RE.exec(departAtIso.trim());
  return match ? match[1] : null;
}

export function offsetToZoneLabel(offset: string | null): string | null {
  if (offset === '+07:00') return 'WIB';
  if (offset === '+08:00') return 'WITA';
  if (offset === '+09:00') return 'WIT';
  if (offset === 'Z' || offset === '+00:00') return 'UTC';
  return offset;
}

export function buildScheduledDepartAt({
  dateYmd,
  timeHHMM,
  offset,
}: {
  dateYmd?: string | null;
  timeHHMM: string;
  offset: string;
}): string | null {
  if (!isValidTimeHHMM(timeHHMM)) return null;
  const cleanTime = timeHHMM.trim();
  if (dateYmd && isValidDateYMD(dateYmd)) {
    return `${dateYmd.trim()}T${cleanTime}:00${offset}`;
  }
  return cleanTime;
}

export function getExplicitOffsetMismatch(
  departAtIso: string | null | undefined,
  originInfo: OriginTimezoneInfo,
): { timestampOffset: string; timestampZoneLabel: string } | null {
  const isoOffset = extractDepartIsoOffset(departAtIso);
  if (!isoOffset || !originInfo.resolved) return null;
  if (isoOffset === originInfo.offset) return null;
  return {
    timestampOffset: isoOffset,
    timestampZoneLabel: offsetToZoneLabel(isoOffset) ?? isoOffset,
  };
}

export function formatShortDateId(dateYmd: string): string {
  if (!isValidDateYMD(dateYmd)) return dateYmd;
  const [y, m, d] = dateYmd.split('-').map(Number);
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(y, m - 1, d)));
}

export function formatDepartureSummary({
  departMode,
  departTime,
  departAtIso,
  originZoneLabel,
}: {
  departMode: string;
  departTime: string;
  departAtIso?: string | null;
  originZoneLabel: IndonesianZoneLabel;
}): string {
  if (departMode !== 'custom') return 'Sekarang';
  const isoDate = extractDepartIsoDate(departAtIso);
  const hhmm = extractDepartTimeHHMM(departAtIso) ?? (isValidTimeHHMM(departTime) ? departTime.trim() : '');
  const isoOffset = extractDepartIsoOffset(departAtIso);
  const label = (isoOffset ? offsetToZoneLabel(isoOffset) : null) ?? originZoneLabel;
  if (isoDate && hhmm) {
    return `${formatShortDateId(isoDate)} · ${hhmm} ${label}`;
  }
  return hhmm ? `${hhmm} ${label}` : `Jadwal (${label})`;
}

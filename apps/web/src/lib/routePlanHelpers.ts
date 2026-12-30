import { isRecord, TRANSIT_MODES } from '@transit/shared';
import { readJson } from './storage';
import type { EntityId } from '../types/transit';

export interface PlanOverrides {
  reveal?: boolean;
  modes?: string[];
  sortBy?: string;
  routeIdx?: number;
  departAt?: string | null;
  avoidDisruptions?: boolean;
}

export interface UrlState {
  fromId?: EntityId;
  toId?: EntityId;
  modes?: readonly string[];
  availableModes?: readonly string[];
  sortBy?: string;
  routeIdx?: number;
  departAt?: string | null;
  avoidDisruptions?: boolean;
  clear?: boolean;
}

export const ALL_ROUTE_MODES = Object.freeze([
  'krl',
  'mrt',
  'lrt',
  'transjakarta',
  'bus_bodetabek',
  'ka_lokal',
  'ka_bandara',
  'mjt',
]);

const KNOWN_TRANSIT_MODES: readonly string[] = Object.freeze(Object.values(TRANSIT_MODES));

export const ROUTE_SORT_OPTIONS = Object.freeze([
  { id: 'fastest', label: 'Tercepat' },
  { id: 'cheapest', label: 'Termurah' },
  { id: 'fewest_transfers', label: 'Minim transit' },
]);

const VALID_MODES_SET = new Set(KNOWN_TRANSIT_MODES);
export const VALID_SORTS_SET = new Set(ROUTE_SORT_OPTIONS.map((o) => o.id));
export const PREFS_KEY = 'tc_planner_prefs_v1';

export function readPreferences() {
  const value = readJson(PREFS_KEY, 512);
  if (isRecord(value) && typeof value.sortBy === 'string' && VALID_SORTS_SET.has(value.sortBy)
      && typeof value.avoidDisruptions === 'boolean') {
    return { sortBy: value.sortBy, avoidDisruptions: value.avoidDisruptions };
  }
  return { sortBy: 'fastest', avoidDisruptions: false };
}

const VALID_AT_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;
const VALID_ISO_DEPART_RE = /^(\d{4})-(\d{2})-(\d{2})T([01]\d|2[0-3]):([0-5]\d)(?::[0-5]\d)?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/;

export function isValidTimeHHMM(val: unknown): val is string {
  return typeof val === 'string' && VALID_AT_RE.test(val.trim());
}

export function isValidDepartIso(val: unknown): val is string {
  if (typeof val !== 'string') return false;
  const m = VALID_ISO_DEPART_RE.exec(val.trim());
  if (!m) return false;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const dt = new Date(Date.UTC(y, mo - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() + 1 === mo && dt.getUTCDate() === d;
}

export function isValidDepartAt(val: unknown): val is string {
  return isValidTimeHHMM(val) || isValidDepartIso(val);
}

export function extractDepartTimeHHMM(val: unknown): string | null {
  if (isValidTimeHHMM(val)) return val.trim();
  if (isValidDepartIso(val)) return val.trim().slice(11, 16);
  return null;
}

export function extractDepartIsoDate(val: unknown): string | null {
  if (isValidDepartIso(val)) return val.trim().slice(0, 10);
  return null;
}

export function getDefaultWibHHMM(timeZone = 'Asia/Jakarta'): string {
  // Retain the existing helper contract; origin metadata selects the local clock.
  return new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date());
}

export function toFriendlyRouteError(status: number, rawMessage?: string): string {
  const lower = String(rawMessage || '').toLowerCase();
  if (status === 404 || lower.includes('not found') || lower.includes('tidak ditemukan')) {
    return 'Rute tidak ditemukan. Coba pilih stasiun atau halte terdekat lain di koridor utama (mis. Manggarai, Dukuh Atas, atau Tanah Abang).';
  }
  if (status === 400 || lower.includes('invalid') || lower.includes('same')) {
    return 'Titik asal dan tujuan belum valid. Pastikan keduanya dipilih dan tidak sama.';
  }
  if (status >= 500) {
    return 'Layanan perencana rute sedang mengalami gangguan. Coba beberapa saat lagi.';
  }
  return rawMessage || 'Gagal mencari rute. Periksa koneksi internet lalu coba lagi.';
}

export function buildPlanQueryParams({
  fromId,
  toId,
  modes,
  availableModes,
  sortBy,
  departAt,
  avoidDisruptions,
}: {
  fromId: EntityId;
  toId: EntityId;
  modes: readonly string[];
  availableModes: readonly string[];
  sortBy: string;
  departAt: string | null;
  avoidDisruptions: boolean;
}): URLSearchParams {
  const params = new URLSearchParams({
    from: String(fromId),
    to: String(toId),
  });
  if (modes.length > 0 && modes.length < availableModes.length) {
    params.set('modes', modes.join(','));
  }
  if (sortBy && sortBy !== 'fastest') {
    params.set('sort', sortBy);
  }
  if (departAt) {
    params.set('depart_at', departAt);
  }
  if (avoidDisruptions) {
    params.set('avoid_disruptions', 'true');
  }
  return params;
}

const ROUTE_URL_PARAM_KEYS = ['from', 'to', 'modes', 'sort', 'route', 'at', 'avoid_disruptions'] as const;

export function applyRouteUrlParams(
  baseUrl: URL,
  {
    fromId,
    toId,
    modes,
    availableModes = ALL_ROUTE_MODES,
    sortBy,
    routeIdx,
    departAt,
    avoidDisruptions = false,
    clear = false,
  }: UrlState
): URL {
  const url = new URL(baseUrl.toString());
  if (clear || !fromId || !toId) {
    for (const key of ROUTE_URL_PARAM_KEYS) {
      url.searchParams.delete(key);
    }
    return url;
  }

  url.searchParams.set('from', String(fromId));
  url.searchParams.set('to', String(toId));
  if (Array.isArray(modes) && modes.length > 0 && modes.length < availableModes.length) {
    url.searchParams.set('modes', modes.join(','));
  } else {
    url.searchParams.delete('modes');
  }
  if (sortBy && sortBy !== 'fastest') {
    url.searchParams.set('sort', sortBy);
  } else {
    url.searchParams.delete('sort');
  }
  if (Number.isInteger(routeIdx) && (routeIdx ?? 0) > 0) {
    url.searchParams.set('route', String(routeIdx));
  } else {
    url.searchParams.delete('route');
  }
  if (isValidDepartAt(departAt)) {
    url.searchParams.set('at', departAt.trim());
  } else {
    url.searchParams.delete('at');
  }
  if (avoidDisruptions) {
    url.searchParams.set('avoid_disruptions', '1');
  } else {
    url.searchParams.delete('avoid_disruptions');
  }
  return url;
}

// Explicit defaults keep a shared journey independent of the recipient's preferences.
function journeyUrl(state: UrlState) {
  const url = applyRouteUrlParams(new URL(window.location.href), state);
  if (!state.clear && state.fromId && state.toId) {
    url.searchParams.set('sort', state.sortBy || 'fastest');
    url.searchParams.set('avoid_disruptions', state.avoidDisruptions ? '1' : '0');
  }
  return url;
}

export function buildShareUrl(state: UrlState): string {
  if (typeof window === 'undefined' || !state.fromId || !state.toId) return '';
  return journeyUrl(state).toString();
}

export function initialPreferences(sp: URLSearchParams, defaults: ReturnType<typeof readPreferences>) {
  const sort = (sp.get('sort') || '').toLowerCase();
  const avoid = sp.get('avoid_disruptions')?.trim().toLowerCase();
  return {
    sortBy: VALID_SORTS_SET.has(sort) ? sort : defaults.sortBy,
    avoidDisruptions: avoid === '1' || avoid === 'true' ? true
      : avoid === '0' || avoid === 'false' ? false : defaults.avoidDisruptions,
  };
}

export interface ParsedRouteUrlParams {
  from: string;
  to: string;
  modes: string[];
  routeIdx: number;
  departAt: string | null;
  sortBy: string;
  avoidDisruptions: boolean;
}

export interface SingleStopUrlParams {
  from: string | null;
  to: string | null;
}

const VALID_STOP_ID_PARAM_RE = /^[1-9]\d{0,15}$/;

export function isValidStopIdParam(val: unknown): val is string {
  if (typeof val !== 'string') return false;
  const trimmed = val.trim();
  return VALID_STOP_ID_PARAM_RE.test(trimmed) && Number.isSafeInteger(Number(trimmed));
}

function resolveSearchParams(search?: string | URLSearchParams): URLSearchParams | null {
  if (search instanceof URLSearchParams) return search;
  if (typeof search === 'string') return new URLSearchParams(search);
  if (typeof window === 'undefined') return null;
  return new URLSearchParams(window.location.search);
}

export function parseSingleStopUrlParams(search?: string | URLSearchParams): SingleStopUrlParams {
  const sp = resolveSearchParams(search);
  if (!sp) return { from: null, to: null };
  const rawFrom = sp.get('from')?.trim();
  const rawTo = sp.get('to')?.trim();
  return {
    from: isValidStopIdParam(rawFrom) ? rawFrom : null,
    to: isValidStopIdParam(rawTo) ? rawTo : null,
  };
}

export function parseRouteUrlParams(
  availableModes: readonly string[] = ALL_ROUTE_MODES,
  search?: string | URLSearchParams
): ParsedRouteUrlParams | null {
  const sp = resolveSearchParams(search);
  if (!sp) return null;
  const from = sp.get('from')?.trim();
  const to = sp.get('to')?.trim();
  if (!isValidStopIdParam(from) || !isValidStopIdParam(to) || from === to) return null;

  const allowedSet = new Set<string>(
    Array.isArray(availableModes) && availableModes.length > 0 ? availableModes : ALL_ROUTE_MODES
  );
  const rawModes = sp.get('modes');
  let modes: string[] = [...allowedSet];
  if (rawModes) {
    const parsed = rawModes
      .split(',')
      .map((m) => m.trim().toLowerCase())
      .filter((m) => VALID_MODES_SET.has(m) && allowedSet.has(m));
    if (parsed.length > 0) {
      modes = [...new Set(parsed)];
    }
  }

  const rawRoute = Number.parseInt(sp.get('route') || '0', 10);
  const routeIdx = Number.isInteger(rawRoute) && rawRoute >= 0 ? rawRoute : 0;

  const rawAt = (sp.get('at') || '').trim();
  const departAt = isValidDepartAt(rawAt) ? rawAt : null;

  return { from, to, modes, routeIdx, departAt, ...initialPreferences(sp, readPreferences()) };
}

export function syncBrowserUrl(state: UrlState): void {
  if (typeof window === 'undefined') return;
  try {
    const url = journeyUrl(state);
    window.history.replaceState({}, '', url.pathname + url.search);
  } catch {
    // Ignore history API restrictions
  }
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  let copied = false;
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      copied = true;
    }
  } catch {
    copied = false;
  }

  if (!copied && typeof document !== 'undefined') {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      copied = document.execCommand('copy');
      document.body.removeChild(ta);
    } catch {
      copied = false;
    }
  }

  return copied;
}

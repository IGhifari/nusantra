import { TRANSIT_MODES } from '@transit/shared';
import type { EntityId } from '../types/transit';

export interface PlanOverrides {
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
const VALID_AT_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;

export function isValidTimeHHMM(val: unknown): val is string {
  return typeof val === 'string' && VALID_AT_RE.test(val.trim());
}

export function getDefaultWibHHMM(): string {
  const shifted = new Date(Date.now() + 7 * 60 * 60 * 1000);
  const h = String(shifted.getUTCHours()).padStart(2, '0');
  const m = String(shifted.getUTCMinutes()).padStart(2, '0');
  return `${h}:${m}`;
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

export function buildShareUrl({
  fromId,
  toId,
  modes,
  availableModes = ALL_ROUTE_MODES,
  sortBy,
  routeIdx,
  departAt,
  avoidDisruptions = false,
}: UrlState): string {
  if (typeof window === 'undefined' || !fromId || !toId) return '';
  const url = new URL(window.location.href);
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
  if (Number.isInteger(routeIdx) && routeIdx! > 0) {
    url.searchParams.set('route', String(routeIdx));
  } else {
    url.searchParams.delete('route');
  }
  if (isValidTimeHHMM(departAt)) {
    url.searchParams.set('at', departAt.trim());
  } else {
    url.searchParams.delete('at');
  }
  if (avoidDisruptions) {
    url.searchParams.set('avoid_disruptions', '1');
  } else {
    url.searchParams.delete('avoid_disruptions');
  }
  return url.toString();
}

export function parseRouteUrlParams(availableModes: readonly string[] = ALL_ROUTE_MODES) {
  if (typeof window === 'undefined') return null;
  const sp = new URLSearchParams(window.location.search);
  const from = sp.get('from');
  const to = sp.get('to');
  if (!from || !to) return null;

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

  const rawSort = (sp.get('sort') || 'fastest').toLowerCase();
  const sortBy = VALID_SORTS_SET.has(rawSort) ? rawSort : 'fastest';

  const rawRoute = Number.parseInt(sp.get('route') || '0', 10);
  const routeIdx = Number.isInteger(rawRoute) && rawRoute >= 0 ? rawRoute : 0;

  const rawAt = (sp.get('at') || '').trim();
  const departAt = isValidTimeHHMM(rawAt) ? rawAt : null;

  const rawAvoid = (sp.get('avoid_disruptions') || '').trim().toLowerCase();
  const avoidDisruptions = rawAvoid === '1' || rawAvoid === 'true';

  return { from, to, modes, sortBy, routeIdx, departAt, avoidDisruptions };
}

export function syncBrowserUrl({
  fromId,
  toId,
  modes,
  availableModes = ALL_ROUTE_MODES,
  sortBy,
  routeIdx,
  departAt,
  avoidDisruptions = false,
  clear = false,
}: UrlState): void {
  if (typeof window === 'undefined') return;
  try {
    const url = new URL(window.location.href);
    if (clear || !fromId || !toId) {
      url.searchParams.delete('from');
      url.searchParams.delete('to');
      url.searchParams.delete('modes');
      url.searchParams.delete('sort');
      url.searchParams.delete('route');
      url.searchParams.delete('at');
      url.searchParams.delete('avoid_disruptions');
    } else {
      url.searchParams.set('from', String(fromId));
      url.searchParams.set('to', String(toId));
      if (modes!.length > 0 && modes!.length < availableModes.length) {
        url.searchParams.set('modes', modes!.join(','));
      } else {
        url.searchParams.delete('modes');
      }
      if (sortBy && sortBy !== 'fastest') {
        url.searchParams.set('sort', sortBy);
      } else {
        url.searchParams.delete('sort');
      }
      if (routeIdx! > 0) {
        url.searchParams.set('route', String(routeIdx));
      } else {
        url.searchParams.delete('route');
      }
      if (isValidTimeHHMM(departAt)) {
        url.searchParams.set('at', departAt.trim());
      } else {
        url.searchParams.delete('at');
      }
      if (avoidDisruptions) {
        url.searchParams.set('avoid_disruptions', '1');
      } else {
        url.searchParams.delete('avoid_disruptions');
      }
    }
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

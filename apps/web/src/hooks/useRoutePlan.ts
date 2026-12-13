'use client';
import { readApiJson, isRoutePlan } from '../lib/contracts';


import type { EntityId, RoutePlan } from '../types/transit';
import { useCallback, useMemo, useRef, useState } from 'react';
import { API_URL, formatLegModeName } from '../lib/transitMeta';

interface PlanOverrides {
  modes?: string[];
  sortBy?: string;
  routeIdx?: number;
  departAt?: string | null;
  avoidDisruptions?: boolean;
}

interface UrlState {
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

interface RoutePlanOptions {
  availableModes?: readonly string[];
  onPlanSuccess?: (plan: RoutePlan, options: PlanOverrides) => void;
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
const KNOWN_TRANSIT_MODES = Object.freeze([
  'krl',
  'mrt',
  'lrt',
  'transjakarta',
  'bus_bodetabek',
  'ka_lokal',
  'ka_bandara',
  'mjt',
  'tmb',
  'whoosh',
  'trans_cirebon',
  'damri',
  'krl_diy',
  'ka_yia',
  'trans_jogja',
  'trans_semarang',
  'trans_jateng',
  'batik_solo_trans',
  'trans_banyumas',
  'suroboyo_bus',
  'trans_jatim',
  'trans_metro_dewata',
  'trans_sarbagita',
  'kapal_feri',
  'bus_antarkota',
  'trans_metro_pekanbaru',
  'bacitra',
  'trans_banjarbakula',
]);

export const ROUTE_SORT_OPTIONS = Object.freeze([
  { id: 'fastest', label: 'Tercepat' },
  { id: 'cheapest', label: 'Termurah' },
  { id: 'fewest_transfers', label: 'Minim transit' },
]);

const VALID_MODES_SET = new Set(KNOWN_TRANSIT_MODES);
const VALID_SORTS_SET = new Set(ROUTE_SORT_OPTIONS.map((o) => o.id));
const VALID_AT_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;

export function isValidTimeHHMM(val: unknown): val is string {
  return typeof val === 'string' && VALID_AT_RE.test(val.trim());
}

function getDefaultWibHHMM() {
  const shifted = new Date(Date.now() + 7 * 60 * 60 * 1000);
  const h = String(shifted.getUTCHours()).padStart(2, '0');
  const m = String(shifted.getUTCMinutes()).padStart(2, '0');
  return `${h}:${m}`;
}

function toFriendlyRouteError(status: number, rawMessage?: string) {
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

export function buildShareUrl({
  fromId,
  toId,
  modes,
  availableModes = ALL_ROUTE_MODES,
  sortBy,
  routeIdx,
  departAt,
  avoidDisruptions = false,
}: UrlState) {
  if (typeof window === 'undefined' || !fromId || !toId) return '';
  const url = new URL(window.location.href);
  url.searchParams.set('from', String(fromId));
  url.searchParams.set('to', String(toId));
  if (Array.isArray(modes) && modes.length > 0 && modes.length < availableModes.length) {
    url.searchParams.set('modes', modes!.join(','));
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

function syncBrowserUrl({
  fromId,
  toId,
  modes,
  availableModes = ALL_ROUTE_MODES,
  sortBy,
  routeIdx,
  departAt,
  avoidDisruptions = false,
  clear = false,
}: UrlState) {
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

export function useRoutePlan({ availableModes = ALL_ROUTE_MODES, onPlanSuccess }: RoutePlanOptions = {}) {
  const normalizedAvailableModes = useMemo<readonly string[]>(
    () => (Array.isArray(availableModes) && availableModes.length > 0 ? availableModes : ALL_ROUTE_MODES),
    [availableModes]
  );
  const [fromId, setFromId] = useState('');
  const [toId, setToId] = useState('');
  const [selectedModes, setSelectedModes] = useState<string[]>(() => [...normalizedAvailableModes]);
  const [sortBy, setSortBy] = useState('fastest');
  const [departMode, setDepartMode] = useState<'now' | 'custom'>('now'); // 'now' | 'custom'
  const [departTime, setDepartTime] = useState(() => getDefaultWibHHMM());
  const [avoidDisruptions, setAvoidDisruptions] = useState(false);
  const [planResult, setPlanResult] = useState<RoutePlan | null>(null);
  const [selectedRouteIdx, setSelectedRouteIdx] = useState(0);
  const [planError, setPlanError] = useState('');
  const [modeHint, setModeHint] = useState('');
  const [planning, setPlanning] = useState(false);
  const [shareFeedback, setShareFeedback] = useState('');

  const shareTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const planSeqRef = useRef(0);

  const activeDepartAt =
    departMode === 'custom' && isValidTimeHHMM(departTime) ? departTime.trim() : null;

  const executePlan = useCallback(
    async (srcId: EntityId, dstId: EntityId, opts: PlanOverrides = {}) => {
      const activeModes = Array.isArray(opts.modes) && opts.modes.length > 0 ? opts.modes : selectedModes;
      const activeSort = opts.sortBy || sortBy;
      const preferredRouteIdx = Number.isInteger(opts.routeIdx) ? opts.routeIdx! : 0;
      const effectiveDepartAt =
        opts.departAt !== undefined
          ? isValidTimeHHMM(opts.departAt)
            ? opts.departAt.trim()
            : null
          : activeDepartAt;
      const effectiveAvoidDisruptions =
        opts.avoidDisruptions !== undefined ? Boolean(opts.avoidDisruptions) : avoidDisruptions;

      setPlanError('');
      setModeHint('');
      setPlanResult(null);
      if (!srcId || !dstId) {
        setPlanError('Pilih stasiun atau halte asal dan tujuan terlebih dahulu.');
        return;
      }
      if (String(srcId) === String(dstId)) {
        setPlanError('Asal dan tujuan tidak boleh sama. Pilih titik tujuan yang berbeda.');
        return;
      }

      const seq = ++planSeqRef.current;
      setPlanning(true);
      try {
        const params = new URLSearchParams({
          from: String(srcId),
          to: String(dstId),
        });
        if (activeModes.length > 0 && activeModes.length < normalizedAvailableModes.length) {
          params.set('modes', activeModes.join(','));
        }
        if (activeSort && activeSort !== 'fastest') {
          params.set('sort', activeSort);
        }
        if (effectiveDepartAt) {
          params.set('depart_at', effectiveDepartAt);
        }
        if (effectiveAvoidDisruptions) {
          params.set('avoid_disruptions', 'true');
        }

        const res = await fetch(`${API_URL}/api/routes/plan?${params.toString()}`);
        const { ok, data } = await readApiJson(res, isRoutePlan);
        if (seq !== planSeqRef.current) return;
        if (!ok) {
          setPlanError(toFriendlyRouteError(res.status, data.error));
        } else {
          const safeIdx =
            data.routes?.length > 0
              ? Math.min(preferredRouteIdx, data.routes.length - 1)
              : 0;
          setPlanResult(data);
          setSelectedRouteIdx(safeIdx);
          syncBrowserUrl({
            fromId: srcId,
            toId: dstId,
            modes: activeModes,
            availableModes: normalizedAvailableModes,
            sortBy: activeSort,
            routeIdx: safeIdx,
            departAt: effectiveDepartAt,
            avoidDisruptions: effectiveAvoidDisruptions,
          });
          onPlanSuccess?.(data, {
            modes: activeModes,
            sortBy: activeSort,
            departAt: effectiveDepartAt,
            avoidDisruptions: effectiveAvoidDisruptions,
          });
        }
      } catch {
        if (seq !== planSeqRef.current) return;
        setPlanError(
          'Tidak dapat terhubung ke layanan rute. Periksa koneksi internet Anda lalu coba lagi.'
        );
      } finally {
        if (seq === planSeqRef.current) {
          setPlanning(false);
        }
      }
    },
    [
      onPlanSuccess,
      selectedModes,
      normalizedAvailableModes,
      sortBy,
      activeDepartAt,
      avoidDisruptions,
    ]
  );

  const handleSelectRouteIdx = useCallback(
    (idx: number) => {
      setSelectedRouteIdx(idx);
      if (planResult) {
        syncBrowserUrl({
          fromId,
          toId,
          modes: selectedModes,
          availableModes: normalizedAvailableModes,
          sortBy,
          routeIdx: idx,
          departAt: activeDepartAt,
          avoidDisruptions,
        });
      }
    },
    [
      planResult,
      fromId,
      toId,
      selectedModes,
      normalizedAvailableModes,
      sortBy,
      activeDepartAt,
      avoidDisruptions,
    ]
  );

  const handleChangeDepartMode = useCallback(
    (nextMode: string) => {
      const normalized = nextMode === 'custom' ? 'custom' : 'now';
      setDepartMode(normalized);
      const nextAt = normalized === 'custom' && isValidTimeHHMM(departTime) ? departTime.trim() : null;
      if (planResult && fromId && toId) {
        executePlan(fromId, toId, { modes: selectedModes, sortBy, departAt: nextAt });
      }
    },
    [departTime, planResult, fromId, toId, selectedModes, sortBy, executePlan]
  );

  const handleChangeDepartTime = useCallback(
    (nextTime: string) => {
      setDepartTime(nextTime);
      setDepartMode('custom');
      if (isValidTimeHHMM(nextTime) && planResult && fromId && toId) {
        executePlan(fromId, toId, { modes: selectedModes, sortBy, departAt: nextTime.trim() });
      }
    },
    [planResult, fromId, toId, selectedModes, sortBy, executePlan]
  );

  const handleApplySuggestedTime = useCallback(
    (suggestedHHMM: unknown) => {
      if (!isValidTimeHHMM(suggestedHHMM)) return;
      const clean = suggestedHHMM.trim();
      setDepartMode('custom');
      setDepartTime(clean);
      if (fromId && toId) {
        executePlan(fromId, toId, { modes: selectedModes, sortBy, departAt: clean });
      }
    },
    [fromId, toId, selectedModes, sortBy, executePlan]
  );

  const handleToggleMode = useCallback(
    (modeId: string) => {
      setModeHint('');
      setSelectedModes((prev) => {
        const exists = prev.includes(modeId);
        if (exists && prev.length === 1) {
          setModeHint('Minimal satu moda harus tetap aktif.');
          return prev;
        }
        const next = exists ? prev.filter((m) => m !== modeId) : [...prev, modeId];
        if (planResult && fromId && toId) {
          executePlan(fromId, toId, { modes: next, sortBy });
        }
        return next;
      });
    },
    [planResult, fromId, toId, sortBy, executePlan]
  );

  const handleResetModes = useCallback(() => {
    const all = [...normalizedAvailableModes];
    setModeHint('');
    setSelectedModes(all);
    if (planResult && fromId && toId) {
      executePlan(fromId, toId, { modes: all, sortBy });
    }
  }, [normalizedAvailableModes, planResult, fromId, toId, sortBy, executePlan]);

  const handleChangeSort = useCallback(
    (nextSort: string) => {
      if (!VALID_SORTS_SET.has(nextSort)) return;
      setSortBy(nextSort);
      if (planResult && fromId && toId) {
        executePlan(fromId, toId, { modes: selectedModes, sortBy: nextSort });
      }
    },
    [planResult, fromId, toId, selectedModes, executePlan]
  );

  const handleToggleAvoidDisruptions = useCallback(() => {
    const next = !avoidDisruptions;
    setAvoidDisruptions(next);
    if (planResult && fromId && toId) {
      executePlan(fromId, toId, {
        modes: selectedModes,
        sortBy,
        avoidDisruptions: next,
      });
    }
  }, [avoidDisruptions, planResult, fromId, toId, selectedModes, sortBy, executePlan]);

  const handleSwap = useCallback(() => {
    const nextFrom = toId;
    const nextTo = fromId;
    setFromId(nextFrom);
    setToId(nextTo);
    if (planResult && nextFrom && nextTo && nextFrom !== nextTo) {
      executePlan(nextFrom, nextTo, { modes: selectedModes, sortBy });
    }
  }, [fromId, toId, planResult, selectedModes, sortBy, executePlan]);

  const resetPlan = useCallback(() => {
    planSeqRef.current += 1;
    setPlanning(false);
    setPlanResult(null);
    setPlanError('');
    setSelectedRouteIdx(0);
    syncBrowserUrl({ clear: true });
  }, []);

  const resetForRegion = useCallback((nextAvailableModes?: readonly string[]) => {
    planSeqRef.current += 1;
    const modes: string[] =
      Array.isArray(nextAvailableModes) && nextAvailableModes.length > 0
        ? [...nextAvailableModes]
        : [...ALL_ROUTE_MODES];
    setPlanning(false);
    setFromId('');
    setToId('');
    setSelectedModes(modes);
    setPlanResult(null);
    setPlanError('');
    setModeHint('');
    setSelectedRouteIdx(0);
    setShareFeedback('');
  }, []);

  const shareCurrentRoute = useCallback(async () => {
    const url = buildShareUrl({
      fromId,
      toId,
      modes: selectedModes,
      availableModes: normalizedAvailableModes,
      sortBy,
      routeIdx: selectedRouteIdx,
      departAt: activeDepartAt,
      avoidDisruptions,
    });
    if (!url) return;

    let copied = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
        copied = true;
      }
    } catch {
      copied = false;
    }

    if (!copied && typeof document !== 'undefined') {
      try {
        const ta = document.createElement('textarea');
        ta.value = url;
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

    setShareFeedback(copied ? 'Tautan rute disalin!' : 'Salin tautan dari bilah alamat browser.');
    if (shareTimerRef.current) clearTimeout(shareTimerRef.current);
    shareTimerRef.current = setTimeout(() => setShareFeedback(''), 2600);
  }, [
    fromId,
    toId,
    selectedModes,
    normalizedAvailableModes,
    sortBy,
    selectedRouteIdx,
    activeDepartAt,
    avoidDisruptions,
  ]);

  const activeRoute = planResult?.routes?.[selectedRouteIdx] || null;
  const activeRouteModes = useMemo(() => {
    if (!activeRoute?.legs) return '';
    const rides = activeRoute.legs.filter((l) => l.type === 'ride');
    return rides.map(formatLegModeName).join(' → ');
  }, [activeRoute]);

  const isFilteredByMode = selectedModes.length < normalizedAvailableModes.length;

  return {
    fromId,
    setFromId,
    toId,
    setToId,
    selectedModes,
    setSelectedModes,
    isFilteredByMode,
    sortBy,
    setSortBy,
    departMode,
    setDepartMode,
    departTime,
    setDepartTime,
    activeDepartAt,
    avoidDisruptions,
    setAvoidDisruptions,
    planResult,
    selectedRouteIdx,
    setSelectedRouteIdx: handleSelectRouteIdx,
    planError,
    modeHint,
    planning,
    shareFeedback,
    activeRoute,
    activeRouteModes,
    executePlan,
    handleToggleMode,
    handleResetModes,
    handleChangeSort,
    handleToggleAvoidDisruptions,
    handleChangeDepartMode,
    handleChangeDepartTime,
    handleApplySuggestedTime,
    handleSwap,
    resetPlan,
    resetForRegion,
    shareCurrentRoute,
  };
}

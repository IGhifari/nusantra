'use client';

import { useCallback, useMemo, useRef, useState } from 'react';
import { API_URL, formatLegModeName } from '../lib/transitMeta';

export const ALL_ROUTE_MODES = Object.freeze(['krl', 'mrt', 'lrt', 'transjakarta']);

export const ROUTE_SORT_OPTIONS = Object.freeze([
  { id: 'fastest', label: 'Tercepat' },
  { id: 'cheapest', label: 'Termurah' },
  { id: 'fewest_transfers', label: 'Minim transit' },
]);

const VALID_MODES_SET = new Set(ALL_ROUTE_MODES);
const VALID_SORTS_SET = new Set(ROUTE_SORT_OPTIONS.map((o) => o.id));

function toFriendlyRouteError(status, rawMessage) {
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

export function buildShareUrl({ fromId, toId, modes, sortBy, routeIdx }) {
  if (typeof window === 'undefined' || !fromId || !toId) return '';
  const url = new URL(window.location.href);
  url.searchParams.set('from', String(fromId));
  url.searchParams.set('to', String(toId));
  if (Array.isArray(modes) && modes.length > 0 && modes.length < ALL_ROUTE_MODES.length) {
    url.searchParams.set('modes', modes.join(','));
  } else {
    url.searchParams.delete('modes');
  }
  if (sortBy && sortBy !== 'fastest') {
    url.searchParams.set('sort', sortBy);
  } else {
    url.searchParams.delete('sort');
  }
  if (Number.isInteger(routeIdx) && routeIdx > 0) {
    url.searchParams.set('route', String(routeIdx));
  } else {
    url.searchParams.delete('route');
  }
  return url.toString();
}

export function parseRouteUrlParams() {
  if (typeof window === 'undefined') return null;
  const sp = new URLSearchParams(window.location.search);
  const from = sp.get('from');
  const to = sp.get('to');
  if (!from || !to) return null;

  const rawModes = sp.get('modes');
  let modes = [...ALL_ROUTE_MODES];
  if (rawModes) {
    const parsed = rawModes
      .split(',')
      .map((m) => m.trim().toLowerCase())
      .filter((m) => VALID_MODES_SET.has(m));
    if (parsed.length > 0) {
      modes = [...new Set(parsed)];
    }
  }

  const rawSort = (sp.get('sort') || 'fastest').toLowerCase();
  const sortBy = VALID_SORTS_SET.has(rawSort) ? rawSort : 'fastest';

  const rawRoute = Number.parseInt(sp.get('route') || '0', 10);
  const routeIdx = Number.isInteger(rawRoute) && rawRoute >= 0 ? rawRoute : 0;

  return { from, to, modes, sortBy, routeIdx };
}

function syncBrowserUrl({ fromId, toId, modes, sortBy, routeIdx, clear = false }) {
  if (typeof window === 'undefined') return;
  try {
    const url = new URL(window.location.href);
    if (clear || !fromId || !toId) {
      url.searchParams.delete('from');
      url.searchParams.delete('to');
      url.searchParams.delete('modes');
      url.searchParams.delete('sort');
      url.searchParams.delete('route');
    } else {
      url.searchParams.set('from', String(fromId));
      url.searchParams.set('to', String(toId));
      if (modes.length > 0 && modes.length < ALL_ROUTE_MODES.length) {
        url.searchParams.set('modes', modes.join(','));
      } else {
        url.searchParams.delete('modes');
      }
      if (sortBy && sortBy !== 'fastest') {
        url.searchParams.set('sort', sortBy);
      } else {
        url.searchParams.delete('sort');
      }
      if (routeIdx > 0) {
        url.searchParams.set('route', String(routeIdx));
      } else {
        url.searchParams.delete('route');
      }
    }
    window.history.replaceState({}, '', url.pathname + url.search);
  } catch {
    // Ignore history API restrictions
  }
}

export function useRoutePlan({ onPlanSuccess } = {}) {
  const [fromId, setFromId] = useState('');
  const [toId, setToId] = useState('');
  const [selectedModes, setSelectedModes] = useState(() => [...ALL_ROUTE_MODES]);
  const [sortBy, setSortBy] = useState('fastest');
  const [planResult, setPlanResult] = useState(null);
  const [selectedRouteIdx, setSelectedRouteIdx] = useState(0);
  const [planError, setPlanError] = useState('');
  const [modeHint, setModeHint] = useState('');
  const [planning, setPlanning] = useState(false);
  const [shareFeedback, setShareFeedback] = useState('');

  const shareTimerRef = useRef(null);

  const executePlan = useCallback(
    async (srcId, dstId, opts = {}) => {
      const activeModes = Array.isArray(opts.modes) && opts.modes.length > 0 ? opts.modes : selectedModes;
      const activeSort = opts.sortBy || sortBy;
      const preferredRouteIdx = Number.isInteger(opts.routeIdx) ? opts.routeIdx : 0;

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

      setPlanning(true);
      try {
        const params = new URLSearchParams({
          from: String(srcId),
          to: String(dstId),
        });
        if (activeModes.length > 0 && activeModes.length < ALL_ROUTE_MODES.length) {
          params.set('modes', activeModes.join(','));
        }
        if (activeSort && activeSort !== 'fastest') {
          params.set('sort', activeSort);
        }

        const res = await fetch(`${API_URL}/api/routes/plan?${params.toString()}`);
        const data = await res.json();
        if (!res.ok) {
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
            sortBy: activeSort,
            routeIdx: safeIdx,
          });
          onPlanSuccess?.(data, { modes: activeModes, sortBy: activeSort });
        }
      } catch {
        setPlanError(
          'Tidak dapat terhubung ke layanan rute. Periksa koneksi internet Anda lalu coba lagi.'
        );
      } finally {
        setPlanning(false);
      }
    },
    [onPlanSuccess, selectedModes, sortBy]
  );

  const handleSelectRouteIdx = useCallback(
    (idx) => {
      setSelectedRouteIdx(idx);
      if (planResult) {
        syncBrowserUrl({
          fromId,
          toId,
          modes: selectedModes,
          sortBy,
          routeIdx: idx,
        });
      }
    },
    [planResult, fromId, toId, selectedModes, sortBy]
  );

  const handleToggleMode = useCallback(
    (modeId) => {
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
    const all = [...ALL_ROUTE_MODES];
    setModeHint('');
    setSelectedModes(all);
    if (planResult && fromId && toId) {
      executePlan(fromId, toId, { modes: all, sortBy });
    }
  }, [planResult, fromId, toId, sortBy, executePlan]);

  const handleChangeSort = useCallback(
    (nextSort) => {
      if (!VALID_SORTS_SET.has(nextSort)) return;
      setSortBy(nextSort);
      if (planResult && fromId && toId) {
        executePlan(fromId, toId, { modes: selectedModes, sortBy: nextSort });
      }
    },
    [planResult, fromId, toId, selectedModes, executePlan]
  );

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
    setPlanResult(null);
    setPlanError('');
    setSelectedRouteIdx(0);
    syncBrowserUrl({ clear: true });
  }, []);

  const shareCurrentRoute = useCallback(async () => {
    const url = buildShareUrl({
      fromId,
      toId,
      modes: selectedModes,
      sortBy,
      routeIdx: selectedRouteIdx,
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
  }, [fromId, toId, selectedModes, sortBy, selectedRouteIdx]);

  const activeRoute = planResult?.routes?.[selectedRouteIdx] || null;
  const activeRouteModes = useMemo(() => {
    if (!activeRoute?.legs) return '';
    const rides = activeRoute.legs.filter((l) => l.type === 'ride');
    return rides.map(formatLegModeName).join(' → ');
  }, [activeRoute]);

  const isFilteredByMode = selectedModes.length < ALL_ROUTE_MODES.length;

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
    handleSwap,
    resetPlan,
    shareCurrentRoute,
  };
}

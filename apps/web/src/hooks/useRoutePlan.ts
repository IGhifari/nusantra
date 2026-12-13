'use client';

import { useCallback, useMemo, useRef, useState } from 'react';
import { readApiJson, isRoutePlan } from '../lib/contracts';
import { API_URL, formatLegModeName } from '../lib/transitMeta';
import {
  ALL_ROUTE_MODES,
  ROUTE_SORT_OPTIONS,
  VALID_SORTS_SET,
  buildPlanQueryParams,
  buildShareUrl,
  copyTextToClipboard,
  getDefaultWibHHMM,
  isValidTimeHHMM,
  parseRouteUrlParams,
  syncBrowserUrl,
  toFriendlyRouteError,
} from '../lib/routePlanHelpers';
import type { PlanOverrides } from '../lib/routePlanHelpers';
import type { EntityId, RoutePlan } from '../types/transit';

export {
  ALL_ROUTE_MODES,
  ROUTE_SORT_OPTIONS,
  isValidTimeHHMM,
  buildShareUrl,
  parseRouteUrlParams,
};

interface RoutePlanOptions {
  availableModes?: readonly string[];
  onPlanSuccess?: (plan: RoutePlan, options: PlanOverrides) => void;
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
  const [departMode, setDepartMode] = useState<'now' | 'custom'>('now');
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
        const params = buildPlanQueryParams({
          fromId: srcId,
          toId: dstId,
          modes: activeModes,
          availableModes: normalizedAvailableModes,
          sortBy: activeSort,
          departAt: effectiveDepartAt,
          avoidDisruptions: effectiveAvoidDisruptions,
        });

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

    const copied = await copyTextToClipboard(url);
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

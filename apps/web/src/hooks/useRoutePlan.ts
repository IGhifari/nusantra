'use client';

import { writeLocal } from '../lib/storage';
import { useEffect, useCallback, useMemo, useRef, useState } from 'react';
import { readApiJson, isRoutePlan } from '../lib/contracts';
import { API_URL, formatLegModeName } from '../lib/transitMeta';
import {
  PREFS_KEY, initialPreferences, readPreferences,
  ALL_ROUTE_MODES,
  ROUTE_SORT_OPTIONS,
  VALID_SORTS_SET,
  buildPlanQueryParams,
  buildShareUrl,
  copyTextToClipboard,
  extractDepartTimeHHMM,
  getDefaultWibHHMM,
  isValidDepartAt,
  isValidDepartIso,
  isValidTimeHHMM,
  parseRouteUrlParams,
  syncBrowserUrl,
  toFriendlyRouteError,
} from '../lib/routePlanHelpers';
import {
  buildDisruptionReplanRequest,
  isRouteStillAffectedByStop,
} from '../lib/disruptionReplan';
import {
  buildScheduledDepartAt,
  extractDepartIsoOffset,
  isValidDateYMD,
} from '../lib/departureTime';
import { toggleModeGroupSelection } from '../lib/modeGroups';
import { extractDepartIsoDate } from '../lib/routePlanHelpers';
import type { PlanOverrides, UrlState } from '../lib/routePlanHelpers';
import type { EntityId, RoutePlan } from '../types/transit';

export type ReplanOutcome =
  | { status: 'replaced'; stillAffected: false }
  | { status: 'still_affected'; stillAffected: true }
  | { status: 'empty' | 'failed' | 'offline'; message: string }
  | { status: 'ignored' | 'superseded' };

export {
  ALL_ROUTE_MODES,
  ROUTE_SORT_OPTIONS,
  isValidTimeHHMM,
  buildShareUrl,
  parseRouteUrlParams,
};

interface RoutePlanOptions {
  availableModes?: readonly string[];
  onPlanSuccess?: (plan: RoutePlan, options: UrlState) => void;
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
  const [departAtIso, setDepartAtIso] = useState<string | null>(null);
  const [avoidDisruptions, setAvoidDisruptions] = useState(false);
  const [result, setResult] = useState<{
    plan: RoutePlan;
    request: Readonly<UrlState> | null;
  } | null>(null);
  const planResult = result?.plan ?? null;
  const completed = result?.request;
  const [selectedRouteIdx, setSelectedRouteIdx] = useState(0);
  const [planError, setPlanError] = useState('');
  const [modeHint, setModeHint] = useState('');
  const [planning, setPlanning] = useState(false);
  const [replanning, setReplanning] = useState(false);
  const [shareFeedback, setShareFeedback] = useState('');

  const shareTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const planSeqRef = useRef(0);
  const abortControllerRef = useRef<AbortController | null>(null);
  const replanInFlightRef = useRef(false);

  useEffect(() => {
    return () => {
      planSeqRef.current += 1;
      replanInFlightRef.current = false;
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
        abortControllerRef.current = null;
      }
      if (shareTimerRef.current) {
        clearTimeout(shareTimerRef.current);
        shareTimerRef.current = null;
      }
    };
  }, []);

  const revealResults = useRef(false);
  useEffect(() => {
    if (!revealResults.current) return;
    if (planning) {
      const controller = new AbortController();
      const cancel = () => { revealResults.current = false; };
      for (const event of ['wheel', 'touchmove', 'pointerdown', 'keydown']) {
        window.addEventListener(event, cancel, { signal: controller.signal, passive: true });
      }
      return () => controller.abort();
    }
    revealResults.current = false;
    if (!planResult?.routes.length || window.matchMedia('(min-width: 1024px)').matches) return;
    const heading = document.getElementById('route-results-heading');
    heading?.focus({ preventScroll: true });
    heading?.scrollIntoView({ block: 'start', behavior: 'instant' });
  }, [planResult, planning, planError]);

  const defaults = useRef({ sortBy: 'fastest', avoidDisruptions: false });
  const [savedDefaults, setSavedDefaults] = useState({ sortBy: 'fastest', avoidDisruptions: false });
  useEffect(() => {
    const loaded = readPreferences();
    defaults.current = loaded;
    setSavedDefaults(loaded);
    const initial = initialPreferences(new URLSearchParams(window.location.search), loaded);
    setSortBy(initial.sortBy);
    setAvoidDisruptions(initial.avoidDisruptions);
    // Other tabs update future defaults only, never the current journey.
    const sync = (event: StorageEvent) => {
      if (event.key === PREFS_KEY || event.key === null) {
        const synced = readPreferences();
        defaults.current = synced;
        setSavedDefaults(synced);
      }
    };
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, []);

  const savePreference = useCallback((patch: Partial<typeof defaults.current>) => {
    const next = { ...defaults.current, ...patch };
    defaults.current = next;
    setSavedDefaults(next);
    return writeLocal(PREFS_KEY, JSON.stringify(next));
  }, []);

  // SettingsPanel updates future defaults (tc_planner_prefs_v1) without auto-replanning an active journey.
  const updateDefaultPreference = useCallback(
    (patch: Partial<typeof defaults.current>) => {
      const safePatch: Partial<typeof defaults.current> = {};
      if (patch.sortBy !== undefined && VALID_SORTS_SET.has(patch.sortBy)) {
        safePatch.sortBy = patch.sortBy;
      }
      if (patch.avoidDisruptions !== undefined) {
        safePatch.avoidDisruptions = Boolean(patch.avoidDisruptions);
      }
      if (safePatch.sortBy === undefined && safePatch.avoidDisruptions === undefined) return true;
      const persisted = savePreference(safePatch);
      if (!planResult) {
        if (safePatch.sortBy !== undefined) setSortBy(safePatch.sortBy);
        if (safePatch.avoidDisruptions !== undefined) setAvoidDisruptions(safePatch.avoidDisruptions);
      }
      return persisted;
    },
    [planResult, savePreference]
  );

  const resetDefaultPreferences = useCallback(() => {
    const reset = { sortBy: 'fastest', avoidDisruptions: false };
    defaults.current = reset;
    setSavedDefaults(reset);
    const cleared = writeLocal(PREFS_KEY, null);
    if (!planResult) {
      setSortBy('fastest');
      setAvoidDisruptions(false);
    }
    return cleared;
  }, [planResult]);

  const activeDepartAt =
    departMode === 'custom'
      ? departAtIso ?? (isValidTimeHHMM(departTime) ? departTime.trim() : null)
      : null;

  const executePlan = useCallback(
    async (srcId: EntityId, dstId: EntityId, opts: PlanOverrides = {}) => {
      const activeModes = Array.isArray(opts.modes) && opts.modes.length > 0 ? opts.modes : selectedModes;
      const activeSort = opts.sortBy || sortBy;
      const preferredRouteIdx = Number.isInteger(opts.routeIdx) ? opts.routeIdx! : 0;
      const effectiveDepartAt =
        opts.departAt !== undefined
          ? isValidDepartAt(opts.departAt)
            ? opts.departAt.trim()
            : null
          : activeDepartAt;
      const effectiveAvoidDisruptions =
        opts.avoidDisruptions !== undefined ? Boolean(opts.avoidDisruptions) : avoidDisruptions;

      const seq = ++planSeqRef.current;
      replanInFlightRef.current = false;
      setReplanning(false);
      revealResults.current = Boolean(opts.reveal) && window.matchMedia('(max-width: 1023px)').matches;
      setPlanning(false);
      setPlanError('');
      setModeHint('');
      setResult(null);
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
          const request = Object.freeze({
            fromId: srcId,
            toId: dstId,
            modes: Object.freeze([...activeModes]),
            availableModes: normalizedAvailableModes,
            sortBy: activeSort,
            departAt: effectiveDepartAt,
            avoidDisruptions: effectiveAvoidDisruptions,
          });
          setResult({ plan: data, request: data.routes.length ? request : null });
          setSelectedRouteIdx(safeIdx);
          syncBrowserUrl({ ...request, routeIdx: safeIdx });
          onPlanSuccess?.(data, request);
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

  // Passenger-controlled replanning from the completed journey snapshot (RT-05).
  // Preserves previous usable itinerary & snapshot on failure/empty/offline and never mutates global preferences.
  const replanAvoidingDisruptions = useCallback(
    async (affectedStopId?: EntityId): Promise<ReplanOutcome> => {
      if (replanInFlightRef.current || planning) {
        return { status: 'ignored' };
      }
      const replanReq = buildDisruptionReplanRequest(completed);
      if (!replanReq) {
        return { status: 'ignored' };
      }
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        return {
          status: 'offline',
          message: 'Alternatif perjalanan belum tersedia. Rute sebelumnya tetap ditampilkan.',
        };
      }

      const seq = ++planSeqRef.current;
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
      const controller = new AbortController();
      abortControllerRef.current = controller;
      replanInFlightRef.current = true;
      setReplanning(true);

      const effectiveModes = replanReq.modes ?? [...normalizedAvailableModes];
      const effectiveAvailableModes = replanReq.availableModes ?? normalizedAvailableModes;
      const effectiveSort = replanReq.sortBy || 'fastest';

      try {
        const params = buildPlanQueryParams({
          fromId: replanReq.fromId,
          toId: replanReq.toId,
          modes: effectiveModes,
          availableModes: effectiveAvailableModes,
          sortBy: effectiveSort,
          departAt: replanReq.departAt,
          avoidDisruptions: true,
        });

        const res = await fetch(`${API_URL}/api/routes/plan?${params.toString()}`, {
          signal: controller.signal,
        });
        const { ok, data } = await readApiJson(res, isRoutePlan);
        if (controller.signal.aborted || seq !== planSeqRef.current) {
          return { status: 'superseded' };
        }
        if (!ok) {
          return {
            status: 'failed',
            message: 'Alternatif perjalanan belum tersedia. Rute sebelumnya tetap ditampilkan.',
          };
        }
        if (!data.routes || data.routes.length === 0) {
          return {
            status: 'empty',
            message: 'Alternatif perjalanan belum tersedia. Rute sebelumnya tetap ditampilkan.',
          };
        }

        const request = Object.freeze({
          fromId: replanReq.fromId,
          toId: replanReq.toId,
          modes: Object.freeze([...effectiveModes]),
          availableModes: effectiveAvailableModes,
          sortBy: effectiveSort,
          departAt: replanReq.departAt,
          avoidDisruptions: true,
        });

        revealResults.current = window.matchMedia('(max-width: 1023px)').matches;
        setPlanError('');
        setResult({ plan: data, request });
        setSelectedRouteIdx(0);
        syncBrowserUrl({ ...request, routeIdx: 0 });
        onPlanSuccess?.(data, request);

        const stillAffected = isRouteStillAffectedByStop(data, 0, affectedStopId);
        return stillAffected
          ? { status: 'still_affected', stillAffected: true }
          : { status: 'replaced', stillAffected: false };
      } catch {
        if (controller.signal.aborted || seq !== planSeqRef.current) {
          return { status: 'superseded' };
        }
        return {
          status: 'failed',
          message: 'Alternatif perjalanan belum tersedia. Rute sebelumnya tetap ditampilkan.',
        };
      } finally {
        if (seq === planSeqRef.current) {
          if (abortControllerRef.current === controller) {
            abortControllerRef.current = null;
          }
          replanInFlightRef.current = false;
          setReplanning(false);
        }
      }
    },
    [completed, normalizedAvailableModes, onPlanSuccess, planning]
  );

  const handleSelectRouteIdx = useCallback(
    (idx: number) => {
      setSelectedRouteIdx(idx);
      if (completed) syncBrowserUrl({ ...completed, routeIdx: idx });
    },
    [completed]
  );

  const handleChangeDepartMode = useCallback(
    (nextMode: string) => {
      const normalized = nextMode === 'custom' ? 'custom' : 'now';
      setDepartMode(normalized);
      if (normalized === 'now') setDepartAtIso(null);
      const nextAt =
        normalized === 'custom'
          ? departAtIso ?? (isValidTimeHHMM(departTime) ? departTime.trim() : null)
          : null;
      if (planResult && fromId && toId) {
        executePlan(fromId, toId, { modes: selectedModes, sortBy, departAt: nextAt });
      }
    },
    [departAtIso, departTime, planResult, fromId, toId, selectedModes, sortBy, executePlan]
  );

  const handleChangeDepartTime = useCallback(
    (nextTime: string, originOffset = '+07:00') => {
      setDepartTime(nextTime);
      setDepartMode('custom');
      const existingDate = extractDepartIsoDate(departAtIso);
      const existingOffset = extractDepartIsoOffset(departAtIso) ?? originOffset;
      const nextAt = existingDate
        ? buildScheduledDepartAt({ dateYmd: existingDate, timeHHMM: nextTime, offset: existingOffset })
        : isValidTimeHHMM(nextTime)
          ? nextTime.trim()
          : null;
      setDepartAtIso(existingDate && nextAt && isValidDepartIso(nextAt) ? nextAt : null);
      if (nextAt && planResult && fromId && toId) {
        executePlan(fromId, toId, { modes: selectedModes, sortBy, departAt: nextAt });
      }
    },
    [departAtIso, planResult, fromId, toId, selectedModes, sortBy, executePlan]
  );

  const handleChangeDepartDate = useCallback(
    (nextDate: string, originOffset = '+07:00') => {
      setDepartMode('custom');
      const cleanDate = nextDate.trim();
      const baseTime = isValidTimeHHMM(departTime) ? departTime.trim() : '08:00';
      if (!cleanDate) {
        setDepartAtIso(null);
        if (planResult && fromId && toId) {
          executePlan(fromId, toId, { modes: selectedModes, sortBy, departAt: baseTime });
        }
        return;
      }
      if (!isValidDateYMD(cleanDate)) return;
      const nextIso = buildScheduledDepartAt({
        dateYmd: cleanDate,
        timeHHMM: baseTime,
        offset: originOffset,
      });
      if (!nextIso || !isValidDepartIso(nextIso)) return;
      setDepartAtIso(nextIso);
      if (planResult && fromId && toId) {
        executePlan(fromId, toId, { modes: selectedModes, sortBy, departAt: nextIso });
      }
    },
    [departTime, planResult, fromId, toId, selectedModes, sortBy, executePlan]
  );

  const handleApplySuggestedTime = useCallback(
    (suggested: unknown) => {
      if (!isValidDepartAt(suggested)) return;
      const clean = suggested.trim();
      const hhmm = extractDepartTimeHHMM(clean);
      if (!hhmm) return;
      setDepartMode('custom');
      setDepartTime(hhmm);
      setDepartAtIso(isValidDepartIso(clean) ? clean : null);
      if (fromId && toId) {
        executePlan(fromId, toId, { modes: selectedModes, sortBy, departAt: clean });
      }
    },
    [fromId, toId, selectedModes, sortBy, executePlan]
  );

  const handleToggleMode = useCallback(
    (modeId: string) => {
      setModeHint('');
      const exists = selectedModes.includes(modeId);
      if (exists && selectedModes.length === 1) {
        setModeHint('Minimal satu moda harus tetap aktif.');
        return;
      }
      const next = exists ? selectedModes.filter(m => m !== modeId) : [...selectedModes, modeId];
      setSelectedModes(next);
      if (planResult && fromId && toId) {
        executePlan(fromId, toId, { modes: next, sortBy });
      }
    },
    [selectedModes, planResult, fromId, toId, sortBy, executePlan]
  );

  const handleToggleModeGroup = useCallback(
    (groupModes: readonly string[]) => {
      setModeHint('');
      const { nextModes, blocked } = toggleModeGroupSelection(groupModes, selectedModes);
      if (blocked) {
        setModeHint('Minimal satu moda harus tetap aktif.');
        return;
      }
      setSelectedModes(nextModes);
      if (planResult && fromId && toId) {
        executePlan(fromId, toId, { modes: nextModes, sortBy });
      }
    },
    [selectedModes, planResult, fromId, toId, sortBy, executePlan]
  );

  const handleResetModes = useCallback(() => {
    const all = [...normalizedAvailableModes];
    setModeHint('');
    setSelectedModes(all);
    if (planResult && fromId && toId) {
      executePlan(fromId, toId, { modes: all, sortBy });
    }
  }, [normalizedAvailableModes, planResult, fromId, toId, sortBy, executePlan]);

  const handleResetFilters = useCallback(() => {
    const all = [...normalizedAvailableModes];
    setModeHint('');
    setSelectedModes(all);
    setSortBy('fastest');
    setAvoidDisruptions(false);
    setDepartMode('now');
    setDepartAtIso(null);
    savePreference({ sortBy: 'fastest', avoidDisruptions: false });
    if (planResult && fromId && toId) {
      executePlan(fromId, toId, {
        modes: all,
        sortBy: 'fastest',
        avoidDisruptions: false,
        departAt: null,
      });
    }
  }, [normalizedAvailableModes, savePreference, planResult, fromId, toId, executePlan]);

  const handleChangeSort = useCallback(
    (nextSort: string) => {
      if (!VALID_SORTS_SET.has(nextSort)) return;
      savePreference({ sortBy: nextSort });
      setSortBy(nextSort);
      if (planResult && fromId && toId) {
        executePlan(fromId, toId, { modes: selectedModes, sortBy: nextSort });
      }
    },
    [planResult, fromId, toId, selectedModes, executePlan, savePreference]
  );

  const handleToggleAvoidDisruptions = useCallback(() => {
    const next = !avoidDisruptions;
    savePreference({ avoidDisruptions: next });
    setAvoidDisruptions(next);
    if (planResult && fromId && toId) {
      executePlan(fromId, toId, {
        modes: selectedModes,
        sortBy,
        avoidDisruptions: next,
      });
    }
  }, [savePreference, avoidDisruptions, planResult, fromId, toId, selectedModes, sortBy, executePlan]);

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
    revealResults.current = false;
    planSeqRef.current += 1;
    replanInFlightRef.current = false;
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setPlanning(false);
    setReplanning(false);
    setResult(null);
    setPlanError('');
    setSelectedRouteIdx(0);
    syncBrowserUrl({ clear: true });
  }, []);

  const shareCurrentRoute = useCallback(async () => {
    if (!completed) return;
    const url = buildShareUrl({ ...completed, routeIdx: selectedRouteIdx });
    if (!url) return;

    const copied = await copyTextToClipboard(url);
    setShareFeedback(copied ? 'Tautan rute disalin!' : 'Salin tautan dari bilah alamat browser.');
    if (shareTimerRef.current) clearTimeout(shareTimerRef.current);
    shareTimerRef.current = setTimeout(() => setShareFeedback(''), 2600);
  }, [completed, selectedRouteIdx]);

  const activeRoute = planResult?.routes?.[selectedRouteIdx] || null;
  const activeRouteModes = useMemo(() => {
    if (!activeRoute?.legs) return '';
    const rides = activeRoute.legs.filter((l) => l.type === 'ride');
    return rides.map(formatLegModeName).join(' → ');
  }, [activeRoute]);

  const isFilteredByMode = selectedModes.length < normalizedAvailableModes.length;

  return {
    defaults,
    savedDefaults,
    updateDefaultPreference,
    resetDefaultPreferences,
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
    departAtIso,
    setDepartAtIso,
    activeDepartAt,
    avoidDisruptions,
    setAvoidDisruptions,
    planResult,
    completed,
    selectedRouteIdx,
    setSelectedRouteIdx: handleSelectRouteIdx,
    planError,
    modeHint,
    planning,
    replanning,
    shareFeedback,
    activeRoute,
    activeRouteModes,
    executePlan,
    replanAvoidingDisruptions,
    handleToggleMode,
    handleToggleModeGroup,
    handleResetModes,
    handleResetFilters,
    handleChangeSort,
    handleToggleAvoidDisruptions,
    handleChangeDepartMode,
    handleChangeDepartTime,
    handleChangeDepartDate,
    handleApplySuggestedTime,
    handleSwap,
    resetPlan,
    shareCurrentRoute,
  };
}

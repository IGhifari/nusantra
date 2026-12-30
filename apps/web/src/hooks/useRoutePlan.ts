'use client';

import { writeLocal } from '../lib/storage';
import { useEffect, useCallback, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { API_URL, formatLegModeName } from '../lib/transitMeta';
import {
  PREFS_KEY, initialPreferences, readPreferences,
  ALL_ROUTE_MODES,
  ROUTE_SORT_OPTIONS,
  VALID_SORTS_SET,
  buildShareUrl,
  copyTextToClipboard,
  extractDepartTimeHHMM,
  getDefaultWibHHMM,
  isValidDepartAt,
  isValidDepartIso,
  isValidTimeHHMM,
  parseRouteUrlParams,
  syncBrowserUrl,
} from '../lib/routePlanHelpers';
import {
  createPlannerRequestLifecycle,
  executeDisruptionReplanRequest,
  executePlanRequest,
} from '../lib/routePlanLifecycle';
import type { ReplanOutcome, RoutePlanResultState } from '../lib/routePlanLifecycle';
import {
  buildScheduledDepartAt,
  extractDepartIsoOffset,
  isValidDateYMD,
} from '../lib/departureTime';
import { toggleModeGroupSelection } from '../lib/modeGroups';
import { extractDepartIsoDate } from '../lib/routePlanHelpers';
import type { PlanOverrides, UrlState } from '../lib/routePlanHelpers';
import type { EntityId, RoutePlan } from '../types/transit';

export type { ReplanOutcome };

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

interface PlannerPreferencesSnapshot {
  readonly savedDefaults: { readonly sortBy: string; readonly avoidDisruptions: boolean };
  readonly initialSortBy: string;
  readonly initialAvoidDisruptions: boolean;
}

const SERVER_PREFS_SNAPSHOT: PlannerPreferencesSnapshot = Object.freeze({
  savedDefaults: Object.freeze({ sortBy: 'fastest', avoidDisruptions: false }),
  initialSortBy: 'fastest',
  initialAvoidDisruptions: false,
});

function createPlannerPreferencesStore() {
  let snapshot: PlannerPreferencesSnapshot = SERVER_PREFS_SNAPSHOT;
  let initialized = false;
  const listeners = new Set<() => void>();
  let detachStorage: (() => void) | null = null;

  const notify = () => {
    for (const listener of Array.from(listeners)) {
      listener();
    }
  };

  const ensureInitialized = () => {
    if (initialized || typeof window === 'undefined') return;
    initialized = true;
    const loaded = readPreferences();
    const initial = initialPreferences(new URLSearchParams(window.location.search), loaded);
    snapshot = Object.freeze({
      savedDefaults: Object.freeze({ ...loaded }),
      initialSortBy: initial.sortBy,
      initialAvoidDisruptions: initial.avoidDisruptions,
    });
  };

  const setSavedDefaults = (next: { sortBy: string; avoidDisruptions: boolean }) => {
    ensureInitialized();
    if (
      snapshot.savedDefaults.sortBy === next.sortBy &&
      snapshot.savedDefaults.avoidDisruptions === next.avoidDisruptions
    ) {
      return;
    }
    snapshot = Object.freeze({
      ...snapshot,
      savedDefaults: Object.freeze({ ...next }),
    });
    notify();
  };

  const subscribe = (listener: () => void) => {
    const wasEmpty = listeners.size === 0;
    listeners.add(listener);
    if (wasEmpty && typeof window !== 'undefined') {
      ensureInitialized();
      // Other tabs update future defaults only, never the current journey.
      const onStorage = (event: StorageEvent) => {
        if (event.key === PREFS_KEY || event.key === null) {
          setSavedDefaults(readPreferences());
        }
      };
      window.addEventListener('storage', onStorage);
      detachStorage = () => {
        window.removeEventListener('storage', onStorage);
        detachStorage = null;
      };
    }
    return () => {
      listeners.delete(listener);
      if (listeners.size === 0 && detachStorage) {
        detachStorage();
      }
    };
  };

  const getSnapshot = (): PlannerPreferencesSnapshot => {
    ensureInitialized();
    return snapshot;
  };

  const getServerSnapshot = (): PlannerPreferencesSnapshot => SERVER_PREFS_SNAPSHOT;

  return {
    subscribe,
    getSnapshot,
    getServerSnapshot,
    setSavedDefaults,
  };
}

export function useRoutePlan({ availableModes = ALL_ROUTE_MODES, onPlanSuccess }: RoutePlanOptions = {}) {
  const normalizedAvailableModes = useMemo<readonly string[]>(
    () => (Array.isArray(availableModes) && availableModes.length > 0 ? availableModes : ALL_ROUTE_MODES),
    [availableModes]
  );
  const [prefsStore] = useState(createPlannerPreferencesStore);
  const prefsSnapshot = useSyncExternalStore(
    prefsStore.subscribe,
    prefsStore.getSnapshot,
    prefsStore.getServerSnapshot
  );
  const [fromId, setFromId] = useState('');
  const [toId, setToId] = useState('');
  const [selectedModes, setSelectedModes] = useState<string[]>(() => [...normalizedAvailableModes]);
  const [sortByOverride, setSortByOverride] = useState<string | null>(null);
  const [departMode, setDepartMode] = useState<'now' | 'custom'>('now');
  const [departTime, setDepartTime] = useState(() => getDefaultWibHHMM());
  const [departAtIso, setDepartAtIso] = useState<string | null>(null);
  const [avoidDisruptionsOverride, setAvoidDisruptionsOverride] = useState<boolean | null>(null);
  const sortBy = sortByOverride ?? prefsSnapshot.initialSortBy;
  const avoidDisruptions = avoidDisruptionsOverride ?? prefsSnapshot.initialAvoidDisruptions;
  const savedDefaults = prefsSnapshot.savedDefaults;
  const setSortBy = useCallback((nextSort: string) => {
    setSortByOverride(nextSort);
  }, []);
  const setAvoidDisruptions = useCallback((nextAvoid: boolean) => {
    setAvoidDisruptionsOverride(nextAvoid);
  }, []);
  const [result, setResult] = useState<RoutePlanResultState | null>(null);
  const planResult = result?.plan ?? null;
  const completed = result?.request;
  const [selectedRouteIdx, setSelectedRouteIdx] = useState(0);
  const [planError, setPlanError] = useState('');
  const [modeHint, setModeHint] = useState('');
  const [planning, setPlanning] = useState(false);
  const [replanning, setReplanning] = useState(false);
  const [shareFeedback, setShareFeedback] = useState('');

  const shareTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [lifecycle] = useState(createPlannerRequestLifecycle);

  useEffect(() => {
    lifecycle.activate();
    return () => {
      lifecycle.dispose();
      if (shareTimerRef.current) {
        clearTimeout(shareTimerRef.current);
        shareTimerRef.current = null;
      }
    };
  }, [lifecycle]);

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
  useEffect(() => {
    defaults.current = {
      sortBy: savedDefaults.sortBy,
      avoidDisruptions: savedDefaults.avoidDisruptions,
    };
  }, [savedDefaults]);

  const savePreference = useCallback(
    (patch: Partial<typeof defaults.current>) => {
      const next = { ...defaults.current, ...patch };
      defaults.current = next;
      prefsStore.setSavedDefaults(next);
      return writeLocal(PREFS_KEY, JSON.stringify(next));
    },
    [prefsStore]
  );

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
    [planResult, savePreference, setSortBy, setAvoidDisruptions]
  );

  const resetDefaultPreferences = useCallback(() => {
    const reset = { sortBy: 'fastest', avoidDisruptions: false };
    defaults.current = reset;
    prefsStore.setSavedDefaults(reset);
    const cleared = writeLocal(PREFS_KEY, null);
    if (!planResult) {
      setSortBy('fastest');
      setAvoidDisruptions(false);
    }
    return cleared;
  }, [planResult, prefsStore, setSortBy, setAvoidDisruptions]);

  const activeDepartAt =
    departMode === 'custom'
      ? departAtIso ?? (isValidTimeHHMM(departTime) ? departTime.trim() : null)
      : null;

  const getRequestDeps = useCallback(
    () => ({
      apiUrl: API_URL,
      isOnline: () => typeof navigator === 'undefined' || navigator.onLine !== false,
      isMobileViewport: () => window.matchMedia('(max-width: 1023px)').matches,
      isPlanning: () => planning,
      setPlanning,
      setReplanning,
      setResult,
      setSelectedRouteIdx,
      setPlanError,
      setModeHint,
      setRevealResults: (value: boolean) => {
        revealResults.current = value;
      },
      syncUrl: syncBrowserUrl,
      onPlanSuccess,
    }),
    [onPlanSuccess, planning]
  );

  const executePlan = useCallback(
    async (srcId: EntityId, dstId: EntityId, opts: PlanOverrides = {}) => {
      await executePlanRequest(
        lifecycle,
        {
          srcId,
          dstId,
          selectedModes,
          availableModes: normalizedAvailableModes,
          sortBy,
          activeDepartAt,
          avoidDisruptions,
          overrides: opts,
        },
        getRequestDeps()
      );
    },
    [
      lifecycle,
      selectedModes,
      normalizedAvailableModes,
      sortBy,
      activeDepartAt,
      avoidDisruptions,
      getRequestDeps,
    ]
  );

  // Passenger-controlled replanning from the completed journey snapshot (RT-05).
  // Preserves previous usable itinerary & snapshot on failure/empty/offline and never mutates global preferences.
  const replanAvoidingDisruptions = useCallback(
    async (affectedStopId?: EntityId): Promise<ReplanOutcome> =>
      executeDisruptionReplanRequest(
        lifecycle,
        {
          completed,
          availableModes: normalizedAvailableModes,
          affectedStopId,
        },
        getRequestDeps()
      ),
    [lifecycle, completed, normalizedAvailableModes, getRequestDeps]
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
  }, [
    normalizedAvailableModes,
    savePreference,
    planResult,
    fromId,
    toId,
    executePlan,
    setSortBy,
    setAvoidDisruptions,
  ]);

  const handleChangeSort = useCallback(
    (nextSort: string) => {
      if (!VALID_SORTS_SET.has(nextSort)) return;
      savePreference({ sortBy: nextSort });
      setSortBy(nextSort);
      if (planResult && fromId && toId) {
        executePlan(fromId, toId, { modes: selectedModes, sortBy: nextSort });
      }
    },
    [planResult, fromId, toId, selectedModes, executePlan, savePreference, setSortBy]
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
  }, [
    savePreference,
    avoidDisruptions,
    planResult,
    fromId,
    toId,
    selectedModes,
    sortBy,
    executePlan,
    setAvoidDisruptions,
  ]);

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
    lifecycle.reset();
    setPlanning(false);
    setReplanning(false);
    setResult(null);
    setPlanError('');
    setSelectedRouteIdx(0);
    syncBrowserUrl({ clear: true });
  }, [lifecycle]);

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

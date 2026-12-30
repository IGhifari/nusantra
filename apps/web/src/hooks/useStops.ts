'use client';
import { readApiJson, isStopsResponse } from '../lib/contracts';


import type { Stop, Report, EntityId } from '../types/transit';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { countStopsByMode } from '../lib/stopCounts';
import { createBoundedReportIdTracker } from '../lib/liveReportTracker';
import {
  getNextHomeLiveSyncDelayMs,
  MAX_TRACKED_HOME_EXPIRIES,
  mergeAuthoritativeLiveStatuses,
  type PendingHomeLiveEvent,
} from '../lib/homeLiveSync';
import { API_URL } from '../lib/transitMeta';
import { NATIONAL_REGIONS_PARAM } from './useUnifiedNetwork';

const MAX_PENDING_LIVE_EVENTS = 100;

const STOPS_LIMIT = '5000';
const SEARCH_DEBOUNCE_MS = 200;
const RECOVERY_COALESCE_WINDOW_MS = 1500;

interface StopsOptions {
  regionCodes?: readonly string[] | null;
  enabled?: boolean;
  onInitialDefaults?: (from: string, to: string) => void;
}

export function useStops({
  regionCodes = null,
  enabled = true,
  onInitialDefaults,
}: StopsOptions) {
  const [allStops, setAllStops] = useState<Stop[]>([]);
  const [stops, setStops] = useState<Stop[]>([]);
  const [query, setQuery] = useState('');
  const [modeFilter, setModeFilter] = useState('all');
  const [onlyReported, setOnlyReported] = useState(false);
  const [status, setStatus] = useState('Memuat daftar stasiun/halte...');
  const [stopsLoading, setStopsLoading] = useState(true);
  const [stopsError, setStopsError] = useState('');
  const [isStaleCache, setIsStaleCache] = useState(false);
  const [totalCount, setTotalCount] = useState(0);
  const [truncated, setTruncated] = useState(false);
  const [reloadNonce, setReloadNonce] = useState(0);
  const defaultsAppliedRef = useRef(false);
  const appliedReportIdsRef = useRef(createBoundedReportIdTracker());
  const removedReportIdsRef = useRef(createBoundedReportIdTracker());
  const fetchInFlightRef = useRef(false);
  const fetchEpochRef = useRef(0);
  const lastAuthoritativeFetchAtRef = useRef(0);
  const pendingDuringFetchRef = useRef<PendingHomeLiveEvent[]>([]);
  const liveSyncInFlightRef = useRef(false);
  const pendingDuringLiveSyncRef = useRef<PendingHomeLiveEvent[]>([]);
  const knownExpiriesRef = useRef<Map<number, number>>(new Map());
  const [expiryVersion, setExpiryVersion] = useState(0);

  const regionsKey = useMemo(() => {
    if (Array.isArray(regionCodes) && regionCodes.length > 0) {
      return [...new Set(regionCodes)].join(',');
    }
    return NATIONAL_REGIONS_PARAM;
  }, [regionCodes]);

  // Single fetch pipeline keeps allStops (counts/presets/planner) independent from filtered view.
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    const trimmedQuery = query.trim();
    const isDefaultFilters = !trimmedQuery && modeFilter === 'all' && !onlyReported;
    const params = new URLSearchParams({ regions: regionsKey, limit: STOPS_LIMIT });
    if (trimmedQuery) params.set('q', trimmedQuery);
    if (modeFilter !== 'all') params.set('mode', modeFilter);
    if (onlyReported) params.set('has_reports', 'true');

    const runFetch = () => {
      const requestEpoch = fetchEpochRef.current;
      setStopsLoading(true);
      setStopsError('');
      fetchInFlightRef.current = true;
      pendingDuringFetchRef.current = [];

      fetch(`${API_URL}/api/stops?${params.toString()}`, { signal: controller.signal })
        .then(async (res) => {
          const { ok, data } = await readApiJson(res, isStopsResponse);
          if (!ok) {
            throw new Error(data.error || 'Gagal memuat daftar perhentian.');
          }
          return data;
        })
        .then((data) => {
          if (controller.signal.aborted || requestEpoch !== fetchEpochRef.current) return;
          fetchInFlightRef.current = false;
          const fromCache = Boolean(data?.cached);
          if (!fromCache) {
            lastAuthoritativeFetchAtRef.current = Date.now();
          }
          let list = (data.stops || []).map((s) => (fromCache ? { ...s, live_status: null } : s));
          if (!fromCache) {
            const pending = pendingDuringFetchRef.current;
            pendingDuringFetchRef.current = [];
            const replayedAdds = new Set<number>();
            const replayedRemoves = new Set<number>();
            for (const ev of pending) {
              if (ev.type === 'add') {
                const rep = ev.report;
                const repNumId = Number(rep.id);
                if (!Number.isFinite(repNumId) || replayedAdds.has(repNumId)) continue;
                replayedAdds.add(repNumId);
                appliedReportIdsRef.current.record(rep.id);
                const repCreatedMs = Date.parse(rep.created_at);
                list = list.map((s) => {
                  if (Number(s.id) !== Number(rep.stop_id)) return s;
                  const existingLatestMs = s.live_status?.latest_at ? Date.parse(s.live_status.latest_at) : Number.NaN;
                  if (Number.isFinite(existingLatestMs) && Number.isFinite(repCreatedMs) && existingLatestMs >= repCreatedMs) {
                    return s;
                  }
                  return {
                    ...s,
                    live_status: {
                      category: rep.category,
                      severity: rep.severity,
                      report_count: (s.live_status?.report_count || 0) + 1,
                      latest_at: rep.created_at,
                    },
                  };
                });
              } else if (ev.type === 'remove') {
                if (ev.reportId != null) {
                  if (replayedRemoves.has(ev.reportId)) continue;
                  replayedRemoves.add(ev.reportId);
                  removedReportIdsRef.current.record(ev.reportId);
                }
                list = list.map((s) => {
                  if (Number(s.id) !== ev.stopId || !s.live_status) return s;
                  const nextCount = Math.max(0, (s.live_status.report_count || 1) - 1);
                  return {
                    ...s,
                    live_status: nextCount <= 0 ? null : { ...s.live_status, report_count: nextCount },
                  };
                });
              }
            }
          } else {
            pendingDuringFetchRef.current = [];
          }
          const resolvedTotal = typeof data.total_count === 'number' ? data.total_count : (data.count ?? list.length);
          const isTruncated = Boolean(data.truncated || data.has_more);
          setIsStaleCache(fromCache);
          setTotalCount(resolvedTotal);
          setTruncated(isTruncated);

          setStops(list);
          if (isDefaultFilters) setAllStops(list);
          setStopsLoading(false);
          setStatus(
            fromCache
              ? `${list.length} perhentian tersimpan (offline)`
              : isTruncated && resolvedTotal > list.length
                ? `${list.length} dari ${resolvedTotal} perhentian dimuat`
                : `${data.count ?? list.length} perhentian ditemukan`
          );

          if (isDefaultFilters && !defaultsAppliedRef.current && list.length >= 2 && onInitialDefaults) {
            defaultsAppliedRef.current = true;
            const bgr = list.find((s) => s.code === 'B26') || list[0];
            const bhi =
              list.find(
                (s) => s.mode === 'transjakarta' && s.name.toLowerCase().includes('bundaran hi')
              ) || list[list.length - 1];
            onInitialDefaults(String(bgr.id), String(bhi.id));
          }
        })
        .catch((err) => {
          if (err.name === 'AbortError' || controller.signal.aborted) return;
          fetchInFlightRef.current = false;
          pendingDuringFetchRef.current = [];
          const msg = 'Backend belum berjalan atau tidak dapat dijangkau.';
          setStopsError(msg);
          setStatus(msg);
          setStopsLoading(false);
        });
    };

    const debounceTimer = trimmedQuery ? setTimeout(runFetch, SEARCH_DEBOUNCE_MS) : null;
    if (!trimmedQuery) {
      runFetch();
    }

    return () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      controller.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, regionsKey, query, modeFilter, onlyReported, reloadNonce]);

  // Strip stale live crowding/disruption badges immediately when connection drops,
  // and refresh fresh data once connectivity returns (coalescing rapid online/reconnect triggers).
  const triggerCoalescedRefresh = useCallback(() => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
    if (fetchInFlightRef.current) return;
    if (
      lastAuthoritativeFetchAtRef.current > 0 &&
      Date.now() - lastAuthoritativeFetchAtRef.current < RECOVERY_COALESCE_WINDOW_MS
    ) {
      return;
    }
    setReloadNonce((n) => n + 1);
  }, []);

  useEffect(() => {
    function handleOffline() {
      fetchEpochRef.current += 1;
      fetchInFlightRef.current = false;
      lastAuthoritativeFetchAtRef.current = 0;
      const stripLive = (prev: Stop[]) => prev.map((s) => (s.live_status ? { ...s, live_status: null } : s));
      setStops(stripLive);
      setAllStops(stripLive);
    }
    function handleOnline() {
      triggerCoalescedRefresh();
    }
    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);
    return () => {
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
    };
  }, [triggerCoalescedRefresh]);

  const retryFetchStops = useCallback(
    (options?: { coalesce?: boolean }) => {
      if (options?.coalesce) {
        triggerCoalescedRefresh();
        return;
      }
      lastAuthoritativeFetchAtRef.current = 0;
      setReloadNonce((n) => n + 1);
    },
    [triggerCoalescedRefresh]
  );

  const hasActiveLiveStatus = useMemo(
    () => allStops.some((s) => Boolean(s.live_status)) || stops.some((s) => Boolean(s.live_status)),
    [allStops, stops]
  );

  // Bounded, coalesced authoritative refresh for home aggregate live_status expiration
  // and 30-minute crowding window rollover using lightweight has_reports=true queries.
  useEffect(() => {
    if (!enabled || !hasActiveLiveStatus || isStaleCache) return;
    let disposed = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let controller: AbortController | null = null;

    const isOnline = () => typeof navigator === 'undefined' || navigator.onLine !== false;
    const isVisible = () => typeof document === 'undefined' || document.visibilityState !== 'hidden';

    const clearTimer = () => {
      if (timer !== null) {
        clearTimeout(timer);
        timer = null;
      }
    };

    const prunePastExpiries = (nowMs: number) => {
      for (const [repId, expMs] of knownExpiriesRef.current.entries()) {
        if (expMs <= nowMs) knownExpiriesRef.current.delete(repId);
      }
    };

    const scheduleNext = () => {
      clearTimer();
      if (disposed || !isOnline() || !isVisible()) return;
      const delayMs = getNextHomeLiveSyncDelayMs(true, knownExpiriesRef.current.values(), Date.now());
      if (delayMs === null) return;
      timer = setTimeout(() => {
        timer = null;
        void runLiveSync();
      }, delayMs);
    };

    const runLiveSync = async () => {
      if (disposed || !isOnline() || !isVisible()) return;
      if (fetchInFlightRef.current || liveSyncInFlightRef.current) {
        scheduleNext();
        return;
      }
      liveSyncInFlightRef.current = true;
      pendingDuringLiveSyncRef.current = [];
      controller = new AbortController();
      const params = new URLSearchParams({
        regions: regionsKey,
        has_reports: 'true',
        limit: STOPS_LIMIT,
      });

      try {
        const res = await fetch(`${API_URL}/api/stops?${params.toString()}`, {
          signal: controller.signal,
        });
        const { ok, data } = await readApiJson(res, isStopsResponse);
        if (disposed || controller.signal.aborted || !ok) return;
        if (data.cached) return; // Never treat stale offline cache as fresh confirmation

        const authoritativeReported = data.stops || [];
        const pending = pendingDuringLiveSyncRef.current;
        pendingDuringLiveSyncRef.current = [];
        prunePastExpiries(Date.now());

        setAllStops((prev) => mergeAuthoritativeLiveStatuses(prev, authoritativeReported, pending));
        setStops((prev) =>
          mergeAuthoritativeLiveStatuses(prev, authoritativeReported, pending, { onlyReported })
        );
      } catch {
        // Transient network error: keep current state and retry on next bounded cycle
      } finally {
        liveSyncInFlightRef.current = false;
        pendingDuringLiveSyncRef.current = [];
        controller = null;
        if (!disposed) {
          scheduleNext();
        }
      }
    };

    const handleVisibilityChange = () => {
      if (disposed) return;
      if (!isVisible()) {
        clearTimer();
        return;
      }
      if (isOnline()) {
        clearTimer();
        void runLiveSync();
      }
    };

    scheduleNext();
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      disposed = true;
      clearTimer();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      if (controller) {
        controller.abort();
        controller = null;
      }
      liveSyncInFlightRef.current = false;
      pendingDuringLiveSyncRef.current = [];
    };
  }, [enabled, hasActiveLiveStatus, isStaleCache, regionsKey, onlyReported, expiryVersion]);

  const applyLiveReport = useCallback((rep: Report) => {
    if (!appliedReportIdsRef.current.record(rep.id)) return;
    const repNumId = Number(rep.id);
    const expMs = rep.expires_at ? Date.parse(rep.expires_at) : Number.NaN;
    if (Number.isFinite(repNumId) && Number.isFinite(expMs)) {
      const map = knownExpiriesRef.current;
      map.set(repNumId, expMs);
      if (map.size > MAX_TRACKED_HOME_EXPIRIES) {
        const oldestKey = map.keys().next().value;
        if (oldestKey !== undefined) map.delete(oldestKey);
      }
      setExpiryVersion((v) => v + 1);
    }
    if (fetchInFlightRef.current && pendingDuringFetchRef.current.length < MAX_PENDING_LIVE_EVENTS) {
      pendingDuringFetchRef.current.push({ type: 'add', report: rep });
    }
    if (liveSyncInFlightRef.current && pendingDuringLiveSyncRef.current.length < MAX_PENDING_LIVE_EVENTS) {
      pendingDuringLiveSyncRef.current.push({ type: 'add', report: rep });
    }
    const updateList = (prev: Stop[]) =>
      prev.map((s) =>
        Number(s.id) === Number(rep.stop_id)
          ? {
              ...s,
              live_status: {
                category: rep.category,
                severity: rep.severity,
                report_count: (s.live_status?.report_count || 0) + 1,
                latest_at: rep.created_at,
              },
            }
          : s
      );
    setStops(updateList);
    setAllStops(updateList);
  }, []);

  const removeLiveReport = useCallback((stopId: EntityId, reportId?: EntityId) => {
    if (reportId != null && !removedReportIdsRef.current.record(reportId)) return;
    if (reportId != null) {
      knownExpiriesRef.current.delete(Number(reportId));
    }
    if (fetchInFlightRef.current && pendingDuringFetchRef.current.length < MAX_PENDING_LIVE_EVENTS) {
      pendingDuringFetchRef.current.push({
        type: 'remove',
        stopId: Number(stopId),
        reportId: reportId != null ? Number(reportId) : undefined,
      });
    }
    if (liveSyncInFlightRef.current && pendingDuringLiveSyncRef.current.length < MAX_PENDING_LIVE_EVENTS) {
      pendingDuringLiveSyncRef.current.push({
        type: 'remove',
        stopId: Number(stopId),
        reportId: reportId != null ? Number(reportId) : undefined,
      });
    }
    const removeFromList = (prev: Stop[]) =>
      prev.map((s) => {
        if (Number(s.id) !== Number(stopId) || !s.live_status) return s;
        const nextCount = Math.max(0, (s.live_status.report_count || 1) - 1);
        return {
          ...s,
          live_status:
            nextCount <= 0
              ? null
              : { ...s.live_status, report_count: nextCount },
        };
      });
    setStops(removeFromList);
    setAllStops(removeFromList);
  }, []);

  const counts = useMemo(() => countStopsByMode(allStops), [allStops]);

  const presets = useMemo(() => {
    const byCode = new Map(allStops.map((s) => [s.code, s]));
    // PN02 also identifies Kiaracondong in Bandung.
    const eastJavaRail = (code: string) => allStops.find(stop =>
      stop.region_code === 'surabaya_raya' && stop.mode === 'ka_lokal' && stop.code === code
    );
    const findByMode = (mode: string, keyword: string) =>
      allStops.find((s) => s.mode === mode && s.name.toLowerCase().includes(keyword));

    const findTj = (keyword: string) => findByMode('transjakarta', keyword);
    const findMjt = (keyword: string) => findByMode('mjt', keyword);
    const findTs = (keyword: string) => findByMode('trans_semarang', keyword);
    const findTbm = (keyword: string) => findByMode('trans_banyumas', keyword);

    const items = [
      {
        label: 'Bogor → Bundaran HI',
        sub: 'KRL Bogor Line + MRT / TransJakarta',
        badge: 'POPULER',
        tone: 'lime',
        from: byCode.get('B26'),
        to: byCode.get('M13') || findTj('bundaran hi'),
      },
      {
        label: 'Manggarai → Bandung',
        sub: 'KRL Cikarang + Walahar + Garut + Commuter Line',
        badge: 'LINTAS KOTA',
        tone: 'ka-lokal',
        from: byCode.get('B09'),
        to: byCode.get('BD'),
      },
      {
        label: 'Padalarang → Dipatiukur',
        sub: 'Commuter Line Bandung Raya + MJT K4',
        badge: 'BANDUNG',
        tone: 'mjt',
        from: byCode.get('PDL'),
        to: findMjt('dipatiukur'),
      },
      {
        label: 'Semarang Tawang → Simpang Lima',
        sub: 'Stasiun Semarang Tawang + Trans Semarang K1',
        badge: 'SEMARANG',
        tone: 'trans-semarang',
        from: byCode.get('JM10'),
        to: findTs('simpang lima'),
      },
      {
        label: 'Yogyakarta → Solo Balapan',
        sub: 'KRL Commuter Line Yogyakarta–Palur (Rp8.000)',
        badge: 'KRL DIY',
        tone: 'krl-diy',
        from: byCode.get('YK'),
        to: byCode.get('SLO'),
      },
      {
        label: 'Surabaya Gubeng → Malang',
        sub: 'Commuter Line Penataran (Rp10.000–Rp30.000)',
        badge: 'JAWA TIMUR',
        tone: 'ka-lokal',
        from: eastJavaRail('PN02'),
        to: eastJavaRail('PN10'),
      },
      {
        label: 'Purwokerto → Terminal Baturraden',
        sub: 'Stasiun Purwokerto + Trans Banyumas K2',
        badge: 'TRANS BANYUMAS',
        tone: 'trans-banyumas',
        from: byCode.get('JM01'),
        to: findTbm('terminal baturraden'),
      },
      {
        label: 'Yogyakarta → Terminal Purabaya',
        sub: 'KA Sancaka, sambungan rel via Gubeng, dan Suroboyo Bus',
        badge: 'SUROBOYO BUS',
        tone: 'suroboyo-bus',
        from: byCode.get('SC01'),
        to: byCode.get('SB-11126772859'),
      },
      {
        label: 'Semarang Tawang → Terminal Bunder',
        sub: 'KA Ambarawa Ekspres, sambungan rel via Pasarturi, dan Trans Jatim K1',
        badge: 'TRANS JATIM',
        tone: 'trans-jatim',
        from: byCode.get('AE02'),
        to: byCode.get('TJ-10841176385'),
      },
    ];
    items.push({
      label: 'Bandara Ngurah Rai → Monkey Forest Ubud',
      sub: 'Trans Metro Dewata K2 + K4, integrasi 180 menit',
      badge: 'BALI',
      tone: 'tmd',
      from: findByMode('trans_metro_dewata', 'bandara ngurah rai'),
      to: findByMode('trans_metro_dewata', 'sentral parkir monkey forest'),
    });
    items.push({
      label: 'Surabaya Gubeng → Terminal Ubung',
      sub: 'Kereta ke Ketapang, feri ke Gilimanuk, lalu bus ke Ubung',
      badge: 'JAWA–BALI',
      tone: 'kapal-feri',
      from: eastJavaRail('PW01'),
      to: findByMode('bus_antarkota', 'terminal ubung'),
    });
    return items.filter((p) => p.from && p.to);
  }, [allStops]);

  return {
    allStops,
    plannerStops: allStops,
    stops,
    setStops,
    query,
    setQuery,
    modeFilter,
    setModeFilter,
    onlyReported,
    setOnlyReported,
    status,
    setStatus,
    stopsLoading,
    stopsError,
    isStaleCache,
    totalCount,
    truncated,
    retryFetchStops,
    applyLiveReport,
    removeLiveReport,
    counts,
    presets,
  };
}

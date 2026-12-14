'use client';
import { readApiJson, isStopsResponse } from '../lib/contracts';


import type { Stop, Report, EntityId } from '../types/transit';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { API_URL } from '../lib/transitMeta';
import { SUPPORTED_REGION_CODES } from './useUnifiedNetwork';

const STOPS_LIMIT = '5000';
const SEARCH_DEBOUNCE_MS = 200;

interface StopsOptions {
  regionCodes?: readonly string[];
  enabled?: boolean;
  onInitialDefaults?: (from: string, to: string) => void;
}

export function useStops({
  regionCodes = SUPPORTED_REGION_CODES,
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
  const [reloadNonce, setReloadNonce] = useState(0);
  const defaultsAppliedRef = useRef(false);

  const regionsKey = useMemo(() => {
    const list: readonly string[] =
      Array.isArray(regionCodes) && regionCodes.length > 0 ? regionCodes : SUPPORTED_REGION_CODES;
    return [...new Set(list)].join(',');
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
      setStopsLoading(true);
      setStopsError('');

      fetch(`${API_URL}/api/stops?${params.toString()}`, { signal: controller.signal })
        .then(async (res) => {
          const { ok, data } = await readApiJson(res, isStopsResponse);
          if (!ok) {
            throw new Error(data.error || 'Gagal memuat daftar perhentian.');
          }
          return data;
        })
        .then((data) => {
          if (controller.signal.aborted) return;
          const fromCache = Boolean(data?.cached);
          const list = (data.stops || []).map((s) => (fromCache ? { ...s, live_status: null } : s));
          setIsStaleCache(fromCache);

          setStops(list);
          if (isDefaultFilters) setAllStops(list);
          setStopsLoading(false);
          setStatus(
            fromCache
              ? `${list.length} perhentian tersimpan (offline)`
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
  // and refresh fresh data once connectivity returns.
  useEffect(() => {
    function handleOffline() {
      const stripLive = (prev: Stop[]) => prev.map((s) => (s.live_status ? { ...s, live_status: null } : s));
      setStops(stripLive);
      setAllStops(stripLive);
    }
    function handleOnline() {
      setReloadNonce((n) => n + 1);
    }
    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);
    return () => {
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
    };
  }, []);

  const retryFetchStops = useCallback(() => {
    setReloadNonce((n) => n + 1);
  }, []);

  const applyLiveReport = useCallback((rep: Report) => {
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

  const removeLiveReport = useCallback((stopId: EntityId) => {
    const removeFromList = (prev: Stop[]) =>
      prev.map((s) => {
        if (Number(s.id) !== Number(stopId) || !s.live_status) return s;
        const nextCount = (s.live_status.report_count || 1) - 1;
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

  const counts = useMemo(() => {
    let reported = 0;
    let krl = 0;
    let mrt = 0;
    let lrt = 0;
    let tj = 0;
    let bus_bodetabek = 0;
    let ka_lokal = 0;
    let ka_bandara = 0;
    let mjt = 0;
    let tmb = 0;
    let whoosh = 0;
    let trans_cirebon = 0;
    let damri = 0;
    let krl_diy = 0;
    let ka_yia = 0;
    let trans_jogja = 0;
    let trans_semarang = 0;
    let trans_jateng = 0;
    let batik_solo_trans = 0;
    let trans_banyumas = 0;
    let suroboyo_bus = 0;
    let trans_jatim = 0;
    let trans_metro_dewata = 0;
    let trans_sarbagita = 0;
    let kapal_feri = 0;
    let bus_antarkota = 0;
    let trans_metro_pekanbaru = 0;
    let bacitra = 0;
    let trans_banjarbakula = 0;
    for (const s of allStops) {
      if (s.live_status) reported++;
      if (s.mode === 'krl') krl++;
      else if (s.mode === 'mrt') mrt++;
      else if (s.mode === 'lrt') lrt++;
      else if (s.mode === 'bus_bodetabek') bus_bodetabek++;
      else if (s.mode === 'ka_lokal') ka_lokal++;
      else if (s.mode === 'ka_bandara') ka_bandara++;
      else if (s.mode === 'mjt') mjt++;
      else if (s.mode === 'tmb') tmb++;
      else if (s.mode === 'whoosh') whoosh++;
      else if (s.mode === 'trans_cirebon') trans_cirebon++;
      else if (s.mode === 'damri') damri++;
      else if (s.mode === 'krl_diy') krl_diy++;
      else if (s.mode === 'ka_yia') ka_yia++;
      else if (s.mode === 'trans_jogja') trans_jogja++;
      else if (s.mode === 'trans_semarang') trans_semarang++;
      else if (s.mode === 'trans_jateng') trans_jateng++;
      else if (s.mode === 'batik_solo_trans') batik_solo_trans++;
      else if (s.mode === 'trans_banyumas') trans_banyumas++;
      else if (s.mode === 'suroboyo_bus') suroboyo_bus++;
      else if (s.mode === 'trans_jatim') trans_jatim++;
      else if (s.mode === 'trans_metro_dewata') trans_metro_dewata++;
      else if (s.mode === 'trans_sarbagita') trans_sarbagita++;
      else if (s.mode === 'kapal_feri') kapal_feri++;
      else if (s.mode === 'bus_antarkota') bus_antarkota++;
      else if (s.mode === 'trans_metro_pekanbaru') trans_metro_pekanbaru++;
      else if (s.mode === 'bacitra') bacitra++;
      else if (s.mode === 'trans_banjarbakula') trans_banjarbakula++;
      else tj++;
    }
    return {
      reported,
      krl,
      mrt,
      lrt,
      tj,
      bus_bodetabek,
      ka_lokal,
      ka_bandara,
      mjt,
      tmb,
      whoosh,
      trans_cirebon,
      damri,
      krl_diy,
      ka_yia,
      trans_jogja,
      trans_semarang,
      trans_jateng,
      batik_solo_trans,
      trans_banyumas,
      suroboyo_bus,
      trans_jatim,
      trans_metro_dewata,
      trans_sarbagita,
      kapal_feri,
      bus_antarkota,
      trans_metro_pekanbaru,
      bacitra,
      trans_banjarbakula,
      total: allStops.length,
    };
  }, [allStops]);

  const presets = useMemo(() => {
    const byCode = new Map(allStops.map((s) => [s.code, s]));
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
        from: byCode.get('SGU'),
        to: byCode.get('ML'),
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
      from: byCode.get('SGU'),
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
    retryFetchStops,
    applyLiveReport,
    removeLiveReport,
    counts,
    presets,
  };
}

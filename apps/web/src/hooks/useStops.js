'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { API_URL } from '../lib/transitMeta';

export function useStops({
  regionCode = 'jabodetabek',
  memberRegions = null,
  enabled = true,
  onInitialDefaults,
}) {
  const [allStops, setAllStops] = useState([]);
  const [stops, setStops] = useState([]);
  const [query, setQuery] = useState('');
  const [modeFilter, setModeFilter] = useState('all');
  const [onlyReported, setOnlyReported] = useState(false);
  const [status, setStatus] = useState('Memuat daftar stasiun/halte...');
  const [stopsLoading, setStopsLoading] = useState(true);
  const [stopsError, setStopsError] = useState('');
  const [isStaleCache, setIsStaleCache] = useState(false);
  const [reloadNonce, setReloadNonce] = useState(0);

  const regionsKey = useMemo(() => {
    const list =
      Array.isArray(memberRegions) && memberRegions.length > 0
        ? memberRegions
        : [regionCode || 'jabodetabek'];
    return [...new Set(list)].join(',');
  }, [memberRegions, regionCode]);
  const isMultiRegion = regionsKey.includes(',');

  // Load full stop list for the active network (unified Jabodetabek-Bandung or single region)
  useEffect(() => {
    if (!enabled) return;
    let active = true;
    const params = new URLSearchParams(
      isMultiRegion
        ? { regions: regionsKey, limit: '3000' }
        : { region: regionsKey, limit: '3000' }
    );

    fetch(`${API_URL}/api/stops?${params.toString()}`)
      .then((r) => r.json())
      .then((data) => {
        if (!active) return;
        const fromCache = Boolean(data?.cached);
        const list = (data.stops || []).map((s) => (fromCache ? { ...s, live_status: null } : s));
        if (fromCache) setIsStaleCache(true);

        setAllStops(list);

        if (list.length >= 2 && onInitialDefaults) {
          if (regionCode !== 'jabodetabek') {
            onInitialDefaults('', '', regionCode);
          } else {
            const bgr = list.find((s) => s.code === 'B26') || list[0];
            const bhi =
              list.find(
                (s) => s.mode === 'transjakarta' && s.name.toLowerCase().includes('bundaran hi')
              ) || list[list.length - 1];
            onInitialDefaults(String(bgr.id), String(bhi.id), regionCode);
          }
        }
      })
      .catch(() => {});

    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [regionCode, regionsKey, isMultiRegion, enabled]);

  const fetchFilteredStops = useCallback(
    async (signal) => {
      if (!enabled) return;
      const params = new URLSearchParams(
        isMultiRegion
          ? { regions: regionsKey, limit: '3000' }
          : { region: regionsKey, limit: '3000' }
      );
      if (query.trim()) params.set('q', query.trim());
      if (modeFilter !== 'all') params.set('mode', modeFilter);
      if (onlyReported) params.set('has_reports', 'true');

      setStopsLoading(true);
      setStopsError('');

      try {
        const res = await fetch(`${API_URL}/api/stops?${params.toString()}`, { signal });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || 'Gagal memuat daftar perhentian.');
        }
        const fromCache = Boolean(data?.cached) || res.headers.get('X-Transit-Cache') === 'stale';
        setIsStaleCache(fromCache);
        const list = (data.stops || []).map((s) => (fromCache ? { ...s, live_status: null } : s));
        setStops(list);
        setStatus(
          fromCache
            ? `${list.length} perhentian tersimpan (offline)`
            : `${data.count ?? list.length} perhentian ditemukan`
        );
      } catch (err) {
        if (err.name !== 'AbortError') {
          const msg = 'Backend belum berjalan atau tidak dapat dijangkau.';
          setStopsError(msg);
          setStatus(msg);
        }
      } finally {
        if (!signal?.aborted) {
          setStopsLoading(false);
        }
      }
    },
    [enabled, regionsKey, isMultiRegion, query, modeFilter, onlyReported]
  );

  useEffect(() => {
    const controller = new AbortController();
    fetchFilteredStops(controller.signal);
    return () => controller.abort();
  }, [fetchFilteredStops, reloadNonce]);

  // Strip stale live crowding/disruption badges immediately when connection drops,
  // and refresh fresh data once connectivity returns.
  useEffect(() => {
    function handleOffline() {
      const stripLive = (prev) => prev.map((s) => (s.live_status ? { ...s, live_status: null } : s));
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

  const applyLiveReport = useCallback((rep) => {
    const updateList = (prev) =>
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

  const removeLiveReport = useCallback((stopId) => {
    const removeFromList = (prev) =>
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
    for (const s of allStops) {
      if (s.live_status) reported++;
      if (s.mode === 'krl') krl++;
      else if (s.mode === 'mrt') mrt++;
      else if (s.mode === 'lrt') lrt++;
      else if (s.mode === 'bus_bodetabek') bus_bodetabek++;
      else if (s.mode === 'ka_lokal') ka_lokal++;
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
      total: allStops.length,
    };
  }, [allStops]);

  const presets = useMemo(() => {
    const byCode = new Map(allStops.map((s) => [s.code, s]));
    if (regionCode === 'semarang_raya') {
      const findTs = (kw) =>
        allStops.find((s) => s.mode === 'trans_semarang' && s.name.toLowerCase().includes(kw));
      const findTjg = (kw) =>
        allStops.find((s) => s.mode === 'trans_jateng' && s.name.toLowerCase().includes(kw));
      const findTbm = (kw) =>
        allStops.find((s) => s.mode === 'trans_banyumas' && s.name.toLowerCase().includes(kw));
      const items = [
        {
          label: 'Semarang Tawang → Simpang Lima',
          sub: 'Stasiun Semarang Tawang + Trans Jateng / Trans Semarang',
          badge: 'GABUNGAN',
          tone: 'lime',
          from: byCode.get('JM10'),
          to: findTs('simpang lima'),
        },
        {
          label: 'Terminal Mangkang → Simpang Lima',
          sub: 'Trans Semarang K1 non-tunai (Rp3.500)',
          badge: 'TRANS SEMARANG',
          tone: 'trans-semarang',
          from: findTs('terminal mangkang'),
          to: findTs('simpang lima'),
        },
        {
          label: 'Stasiun Tawang → Terminal Bawen',
          sub: 'BRT Trans Jateng Kedungsepur K1 (Rp4.000)',
          badge: 'TRANS JATENG',
          tone: 'trans-jateng',
          from: findTjg('stasiun tawang'),
          to: findTjg('terminal bawen'),
        },
        {
          label: 'Purwokerto → Terminal Baturraden',
          sub: 'Stasiun Purwokerto + Trans Banyumas K3 & K2 (Rp3.900/leg)',
          badge: 'TRANS BANYUMAS',
          tone: 'trans-banyumas',
          from: byCode.get('JM01'),
          to: findTbm('terminal baturraden'),
        },
      ];
      return items.filter((p) => p.from && p.to);
    }
    if (regionCode === 'diy_solo') {
      const findTjJogja = (kw) =>
        allStops.find((s) => s.mode === 'trans_jogja' && s.name.toLowerCase().includes(kw));
      const findBst = (kw) =>
        allStops.find((s) => s.mode === 'batik_solo_trans' && s.name.toLowerCase().includes(kw));
      const items = [
        {
          label: 'Yogyakarta → Solo Balapan',
          sub: 'KRL Commuter Line Yogyakarta–Palur (Rp8.000)',
          badge: 'KRL DIY',
          tone: 'krl-diy',
          from: byCode.get('YK'),
          to: byCode.get('SLO'),
        },
        {
          label: 'Solo Balapan → Terminal Palur (BST)',
          sub: 'Batik Solo Trans K2 non-tunai (Rp3.700)',
          badge: 'BATIK SOLO',
          tone: 'batik-solo-trans',
          from: findBst('balapan utara'),
          to: findBst('terminal palur'),
        },
        {
          label: 'Solo Balapan → Terminal Ngabean',
          sub: 'KRL Jogja–Palur + Trans Jogja via St. Yogyakarta',
          badge: 'GABUNGAN',
          tone: 'lime',
          from: byCode.get('SLO'),
          to: findTjJogja('terminal ngabean'),
        },
        {
          label: 'Yogyakarta → Bandara YIA',
          sub: 'KA Bandara YIA Reguler (Rp20.000)',
          badge: 'KA YIA',
          tone: 'ka-yia',
          from: byCode.get('YIA-YK'),
          to: byCode.get('YIA'),
        },
      ];
      return items.filter((p) => p.from && p.to);
    }
    if (regionCode === 'bandung_raya') {
      const findMjt = (kw) =>
        allStops.find((s) => s.mode === 'mjt' && s.name.toLowerCase().includes(kw));
      const items = [
        {
          label: 'Padalarang → Bandung',
          sub: 'Commuter Line Bandung Raya (Rp5.000)',
          badge: 'KA LOKAL',
          tone: 'ka-lokal',
          from: byCode.get('PDL'),
          to: byCode.get('BD'),
        },
        {
          label: 'Padalarang → Dipatiukur',
          sub: 'Commuter Line + MJT K4 via Stasiun Bandung',
          badge: 'GABUNGAN',
          tone: 'lime',
          from: byCode.get('PDL'),
          to: findMjt('dipatiukur'),
        },
        {
          label: 'Leuwipanjang → Soreang',
          sub: 'Metro Jabar Trans K1 (Rp4.900)',
          badge: 'MJT K1',
          tone: 'mjt',
          from: findMjt('terminal leuwipanjang'),
          to: findMjt('pasar ikan modern'),
        },
      ];
      return items.filter((p) => p.from && p.to);
    }

    const findTj = (kw) =>
      allStops.find((s) => s.mode === 'transjakarta' && s.name.toLowerCase().includes(kw));
    const findMjt = (kw) =>
      allStops.find((s) => s.mode === 'mjt' && s.name.toLowerCase().includes(kw));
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
        label: 'Lebak Bulus → Bundaran HI',
        sub: 'MRT Jakarta (Utara–Selatan)',
        badge: 'MRT LANGSUNG',
        tone: 'mrt',
        from: byCode.get('M01'),
        to: byCode.get('M13'),
      },
    ];
    return items.filter((p) => p.from && p.to);
  }, [allStops, regionCode]);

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

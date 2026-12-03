'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import StopAutocomplete from '../components/StopAutocomplete';
import RouteTimeline from '../components/RouteTimeline';
import OfflineBanner from '../components/OfflineBanner';
import { getStatusMeta } from '../lib/statusStyles';

const TransitMap = dynamic(() => import('../components/TransitMap'), {
  ssr: false,
  loading: () => (
    <div className="flex h-full w-full items-center justify-center bg-[#ececec] text-sm text-zinc-500">
      Memuat peta Jabodetabek...
    </div>
  ),
});

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';
const WS_URL = API_URL.replace(/^http/, 'ws') + '/ws';

function formatRupiah(amount) {
  return `Rp${Number(amount || 0).toLocaleString('id-ID')}`;
}

export default function HomePage() {
  const [activeTab, setActiveTab] = useState('route');
  const [allStops, setAllStops] = useState([]);
  const [stops, setStops] = useState([]);
  const [query, setQuery] = useState('');
  const [modeFilter, setModeFilter] = useState('all'); // 'all' | 'krl' | 'transjakarta'
  const [onlyReported, setOnlyReported] = useState(false);
  const [selectedStop, setSelectedStop] = useState(null);
  const [userLocation, setUserLocation] = useState(null);
  const [status, setStatus] = useState('Memuat daftar stasiun/halte...');
  const [wsLive, setWsLive] = useState(false);
  const [isStaleCache, setIsStaleCache] = useState(false);

  // Route planner state
  const [fromId, setFromId] = useState('');
  const [toId, setToId] = useState('');
  const [planResult, setPlanResult] = useState(null);
  const [selectedRouteIdx, setSelectedRouteIdx] = useState(0);
  const [planError, setPlanError] = useState('');
  const [planning, setPlanning] = useState(false);

  const searchInputRef = useRef(null);

  // Load full stop list once for autocomplete & presets
  useEffect(() => {
    fetch(`${API_URL}/api/stops?limit=1000`)
      .then((r) => r.json())
      .then((data) => {
        const fromCache = Boolean(data?.cached);
        const list = (data.stops || []).map((s) => (fromCache ? { ...s, live_status: null } : s));
        if (fromCache) setIsStaleCache(true);
        setAllStops(list);
        if (list.length >= 2) {
          const bgr = list.find((s) => s.code === 'B26') || list[0];
          const bhi =
            list.find((s) => s.mode === 'transjakarta' && s.name.toLowerCase().includes('bundaran hi')) ||
            list[list.length - 1];
          setFromId(String(bgr.id));
          setToId(String(bhi.id));
        }
      })
      .catch(() => {});
  }, []);

  const fetchFilteredStops = useCallback(
    async (signal) => {
      const params = new URLSearchParams({ limit: '1000' });
      if (query.trim()) params.set('q', query.trim());
      if (modeFilter !== 'all') params.set('mode', modeFilter);
      if (onlyReported) params.set('has_reports', 'true');

      try {
        const res = await fetch(`${API_URL}/api/stops?${params.toString()}`, { signal });
        const data = await res.json();
        const fromCache = Boolean(data?.cached) || res.headers.get('X-Transit-Cache') === 'stale';
        setIsStaleCache(fromCache);
        const list = (data.stops || []).map((s) => (fromCache ? { ...s, live_status: null } : s));
        setStops(list);
        setStatus(
          fromCache
            ? `${list.length} perhentian tersimpan (offline)`
            : `${data.count ?? 0} perhentian ditemukan`
        );
      } catch (err) {
        if (err.name !== 'AbortError') {
          setStatus('Backend belum berjalan atau tidak dapat dijangkau.');
        }
      }
    },
    [query, modeFilter, onlyReported]
  );

  useEffect(() => {
    const controller = new AbortController();
    fetchFilteredStops(controller.signal);
    return () => controller.abort();
  }, [fetchFilteredStops]);

  // Global WebSocket subscription for live map crowding badges
  useEffect(() => {
    let ws;
    try {
      ws = new WebSocket(WS_URL);
      ws.onopen = () => {
        setWsLive(true);
        ws.send(JSON.stringify({ type: 'subscribe_all' }));
      };
      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          if (msg.type === 'new_report' && msg.data) {
            const rep = msg.data;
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
          } else if (msg.type === 'report_removed' && msg.stop_id != null) {
            const removeFromList = (prev) =>
              prev.map((s) => {
                if (Number(s.id) !== Number(msg.stop_id) || !s.live_status) return s;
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
          }
        } catch {
          // Ignore malformed WS message
        }
      };
      ws.onclose = () => setWsLive(false);
      ws.onerror = () => setWsLive(false);
    } catch {
      setWsLive(false);
    }
    return () => {
      if (ws && ws.readyState <= 1) ws.close();
    };
  }, []);

  const reportedCount = useMemo(
    () => allStops.filter((s) => Boolean(s.live_status)).length,
    [allStops]
  );

  const krlCount = useMemo(
    () => allStops.filter((s) => s.mode === 'krl').length,
    [allStops]
  );

  const tjCount = useMemo(
    () => allStops.filter((s) => s.mode === 'transjakarta').length,
    [allStops]
  );

  const presets = useMemo(() => {
    const byCode = new Map(allStops.map((s) => [s.code, s]));
    const findTj = (kw) =>
      allStops.find((s) => s.mode === 'transjakarta' && s.name.toLowerCase().includes(kw));
    const items = [
      {
        label: 'Bogor → Bundaran HI',
        sub: 'KRL Bogor Line + TransJakarta',
        badge: 'POPULER',
        badgeClass: 'bg-[#c8f53b] text-zinc-900',
        from: byCode.get('B26'),
        to: findTj('bundaran hi'),
      },
      {
        label: 'Depok → Blok M',
        sub: 'KRL Bogor Line + TransJakarta',
        badge: 'LINTAS MODA',
        badgeClass: 'bg-[#e9d5ff] text-purple-950',
        from: byCode.get('B21'),
        to: findTj('blok m'),
      },
      {
        label: 'Cawang → Monas',
        sub: 'KRL Bogor Line + Koridor TJ',
        badge: 'LINTAS MODA',
        badgeClass: 'bg-[#e9d5ff] text-purple-950',
        from: byCode.get('B11'),
        to: findTj('monumen nasional'),
      },
      {
        label: 'Jakarta Kota → Bogor',
        sub: 'KRL Commuter Line Bogor',
        badge: 'KRL LANGSUNG',
        badgeClass: 'bg-zinc-200/80 text-zinc-700',
        from: byCode.get('B01'),
        to: byCode.get('B26'),
      },
    ];
    return items.filter((p) => p.from && p.to);
  }, [allStops]);

  const executePlan = useCallback(async (srcId, dstId) => {
    setPlanError('');
    setPlanResult(null);
    if (!srcId || !dstId) {
      setPlanError('Pilih stasiun/halte asal dan tujuan.');
      return;
    }
    if (srcId === dstId) {
      setPlanError('Asal dan tujuan tidak boleh sama.');
      return;
    }

    setPlanning(true);
    try {
      const res = await fetch(`${API_URL}/api/routes/plan?from=${srcId}&to=${dstId}`);
      const data = await res.json();
      if (!res.ok) {
        setPlanError(data.error || 'Gagal mencari rute.');
      } else {
        setPlanResult(data);
        setSelectedRouteIdx(0);
        setSelectedStop(null);
      }
    } catch {
      setPlanError('Gagal menghubungi server routing.');
    } finally {
      setPlanning(false);
    }
  }, []);

  function handlePlanSubmit(e) {
    e.preventDefault();
    executePlan(fromId, toId);
  }

  function handleSwap() {
    setFromId(toId);
    setToId(fromId);
  }

  const handleNearby = useCallback(() => {
    if (!navigator.geolocation) {
      setStatus('Browser tidak mendukung geolocation.');
      return;
    }
    setActiveTab('explore');
    setOnlyReported(false);
    setStatus('Mencari stasiun/halte terdekat...');
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const { latitude, longitude } = pos.coords;
          setUserLocation({ lat: latitude, lng: longitude });
          setSelectedStop(null);
          const res = await fetch(`${API_URL}/api/stops/nearby?lat=${latitude}&lng=${longitude}&radius=3000`);
          const data = await res.json();
          setStops(data.stops || []);
          setStatus(`${data.count ?? 0} perhentian dalam radius 3 km`);
        } catch {
          setStatus('Gagal memuat data perhentian terdekat.');
        }
      },
      () => setStatus('Izin lokasi ditolak.')
    );
  }, []);

  const handleOpenSearch = useCallback(() => {
    setActiveTab('explore');
    setOnlyReported(false);
    setTimeout(() => searchInputRef.current?.focus(), 60);
  }, []);

  const activeRoute = planResult?.routes?.[selectedRouteIdx] || null;
  const activeRouteModes = useMemo(() => {
    if (!activeRoute?.legs) return '';
    const rides = activeRoute.legs.filter((l) => l.type === 'ride');
    return rides
      .map((l) => (l.mode === 'krl' ? `KRL ${l.route_code}` : `TJ ${l.route_code}`))
      .join(' → ');
  }, [activeRoute]);

  const selectedStopMeta = selectedStop ? getStatusMeta(selectedStop.live_status) : null;

  return (
    <div className="relative flex min-h-screen w-full flex-col bg-[#ececec] lg:h-screen lg:overflow-hidden">
      {/* Full-bleed monochrome interactive map canvas */}
      <div className="relative h-[46vh] w-full shrink-0 lg:fixed lg:inset-0 lg:h-full">
        <TransitMap
          stops={stops}
          selectedStop={selectedStop}
          activeRoute={activeRoute}
          userLocation={userLocation}
          onSelectStop={setSelectedStop}
          onNearby={handleNearby}
          onOpenSearch={handleOpenSearch}
        />
      </div>

      {/* Floating slim left icon rail (desktop) */}
      <nav
        aria-label="Navigasi utama"
        className="pointer-events-auto fixed bottom-4 left-4 top-4 z-[450] hidden w-[60px] flex-col items-center justify-between rounded-2xl border border-zinc-200/80 bg-white py-3.5 shadow-[0_12px_36px_-10px_rgba(0,0,0,0.12),0_2px_8px_-2px_rgba(0,0,0,0.05)] lg:flex"
      >
        {/* Brand mark */}
        <button
          type="button"
          onClick={() => {
            setActiveTab('route');
            setOnlyReported(false);
          }}
          title="Transit Companion"
          className="flex h-10 w-10 items-center justify-center rounded-full border-2 border-zinc-900 bg-white text-[11px] font-extrabold tracking-tight text-zinc-900 transition hover:bg-zinc-900 hover:text-white"
        >
          TC
        </button>

        {/* Center nav icons */}
        <div className="flex flex-col items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setActiveTab('route');
              setOnlyReported(false);
            }}
            title="Perencana Rute"
            aria-label="Perencana Rute"
            aria-pressed={activeTab === 'route'}
            className={`flex h-10 w-10 items-center justify-center rounded-xl transition-colors ${
              activeTab === 'route'
                ? 'bg-zinc-900 text-white shadow-sm'
                : 'text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900'
            }`}
          >
            <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="6" cy="19" r="3" />
              <path d="M9 19h8.5a3.5 3.5 0 0 0 0-7h-11a3.5 3.5 0 0 1 0-7H15" />
              <circle cx="18" cy="5" r="3" />
            </svg>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab('explore');
              setOnlyReported(false);
            }}
            title="Stasiun & Halte"
            aria-label="Stasiun & Halte"
            aria-pressed={activeTab === 'explore' && !onlyReported}
            className={`flex h-10 w-10 items-center justify-center rounded-xl transition-colors ${
              activeTab === 'explore' && !onlyReported
                ? 'bg-zinc-900 text-white shadow-sm'
                : 'text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900'
            }`}
          >
            <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
              <rect x="3" y="3" width="7" height="7" rx="1.5" />
              <rect x="14" y="3" width="7" height="7" rx="1.5" />
              <rect x="3" y="14" width="7" height="7" rx="1.5" />
              <rect x="14" y="14" width="7" height="7" rx="1.5" />
            </svg>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab('explore');
              setOnlyReported(true);
            }}
            title={`Laporan Live (${reportedCount})`}
            aria-label={`Laporan Live, ${reportedCount} titik aktif`}
            aria-pressed={activeTab === 'explore' && onlyReported}
            className={`relative flex h-10 w-10 items-center justify-center rounded-xl transition-colors ${
              activeTab === 'explore' && onlyReported
                ? 'bg-zinc-900 text-white shadow-sm'
                : 'text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900'
            }`}
          >
            <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 22c5.523 0 10-4.477 10-10S17.523 2 12 2 2 6.477 2 12s4.477 10 10 10z" />
              <path d="M12 8v4l2.5 2.5" />
            </svg>
            {reportedCount > 0 && (
              <span aria-hidden="true" className="absolute right-2 top-2 h-2 w-2 rounded-full bg-[#c8f53b] ring-2 ring-white" />
            )}
          </button>

          <button
            type="button"
            onClick={handleNearby}
            title="Halte Terdekat"
            aria-label="Cari Halte Terdekat"
            className="flex h-10 w-10 items-center justify-center rounded-xl text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-900"
          >
            <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
              <polygon points="3 11 22 2 13 21 11 13 3 11" />
            </svg>
          </button>
        </div>

        {/* Bottom Admin link */}
        <Link
          href="/admin"
          title="Panel Moderasi Admin"
          aria-label="Panel Moderasi Admin"
          className="flex h-10 w-10 items-center justify-center rounded-xl text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-900"
        >
          <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="3" />
            <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
          </svg>
        </Link>
      </nav>

      {/* Floating main drawer card (left on desktop, bottom panel on mobile) */}
      <main className="pointer-events-auto relative z-[450] flex w-full flex-1 flex-col overflow-hidden bg-white lg:fixed lg:bottom-4 lg:left-[88px] lg:top-4 lg:w-[364px] lg:rounded-2xl lg:border lg:border-zinc-200/80 lg:shadow-[0_12px_36px_-10px_rgba(0,0,0,0.12),0_2px_8px_-2px_rgba(0,0,0,0.05)]">
        <OfflineBanner isStaleData={isStaleCache} />

        {/* Drawer Header */}
        <header className="flex items-center justify-between px-5 pb-3 pt-4">
          <div className="flex items-center gap-2">
            <h1 className="text-[18px] font-bold tracking-tight text-zinc-900">
              {activeTab === 'route' ? 'Perjalanan' : 'Stasiun & Halte'}
            </h1>
            {wsLive && (
              <span
                role="status"
                aria-atomic="true"
                className="inline-flex items-center gap-1 rounded-full bg-[#c8f53b] px-2.5 py-0.5 text-[11px] font-bold tracking-wide text-zinc-900"
                title="Pembaruan laporan live aktif"
              >
                <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-zinc-900" />
                LIVE
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            {planResult && activeTab === 'route' && (
              <button
                type="button"
                onClick={() => setPlanResult(null)}
                title="Reset rute"
                className="min-h-[36px] rounded-full border border-zinc-200 px-3 py-1 text-[11px] font-semibold text-zinc-700 transition-colors hover:border-zinc-900 hover:text-zinc-900"
              >
                Reset
              </button>
            )}
            <Link
              href="/admin"
              title="Moderasi Admin"
              aria-label="Moderasi Admin"
              className="flex h-11 w-11 items-center justify-center rounded-full border border-zinc-200 text-zinc-700 transition-colors hover:border-zinc-900 hover:text-zinc-900 lg:hidden"
            >
              <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="12" cy="5" r="1.5" fill="currentColor" />
                <circle cx="12" cy="12" r="1.5" fill="currentColor" />
                <circle cx="12" cy="19" r="1.5" fill="currentColor" />
              </svg>
            </Link>
          </div>
        </header>

        {/* Pill segmented tabs */}
        <div className="px-5 pb-3.5">
          <div role="tablist" aria-label="Mode tampilan" className="grid grid-cols-2 rounded-full bg-[#f4f4f5] p-1">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'route'}
              onClick={() => setActiveTab('route')}
              className={`min-h-[44px] rounded-full text-[13px] font-semibold transition-colors lg:min-h-[38px] ${
                activeTab === 'route'
                  ? 'bg-zinc-900 text-white shadow-sm'
                  : 'text-zinc-600 hover:text-zinc-900'
              }`}
            >
              Rute
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'explore'}
              onClick={() => setActiveTab('explore')}
              className={`min-h-[44px] rounded-full text-[13px] font-semibold transition-colors lg:min-h-[38px] ${
                activeTab === 'explore'
                  ? 'bg-zinc-900 text-white shadow-sm'
                  : 'text-zinc-600 hover:text-zinc-900'
              }`}
            >
              Halte ({allStops.length})
            </button>
          </div>
        </div>

        {/* Scrollable Drawer Body */}
        <div className="tc-scroll flex-1 overflow-y-auto px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          {activeTab === 'route' ? (
            <div className="space-y-3.5">
              {/* Origin & Destination Form */}
              <form onSubmit={handlePlanSubmit} className="space-y-2">
                <div className="relative space-y-2">
                  <StopAutocomplete
                    label="Stasiun atau halte asal"
                    placeholder="Pilih stasiun/halte asal..."
                    stops={allStops}
                    valueId={fromId}
                    onSelect={setFromId}
                    markerVariant="solid"
                  />
                  <StopAutocomplete
                    label="Stasiun atau halte tujuan"
                    placeholder="Pilih stasiun/halte tujuan..."
                    stops={allStops}
                    valueId={toId}
                    onSelect={setToId}
                    markerVariant="ring"
                  />
                  <button
                    type="button"
                    onClick={handleSwap}
                    title="Tukar asal dan tujuan"
                    aria-label="Tukar asal dan tujuan"
                    className="absolute right-11 top-1/2 z-10 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full border border-zinc-200 bg-white text-zinc-700 shadow-sm transition-colors hover:border-zinc-900 hover:text-zinc-900 lg:h-8 lg:w-8"
                  >
                    <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M7 16V4m0 0-3 3m3-3 3 3" />
                      <path d="M17 8v12m0 0 3-3m-3 3-3-3" />
                    </svg>
                  </button>
                </div>

                <button
                  type="submit"
                  disabled={planning}
                  className="min-h-[44px] w-full rounded-xl bg-zinc-900 px-4 text-[13.5px] font-semibold text-white transition-colors hover:bg-zinc-800 disabled:opacity-60"
                >
                  {planning ? 'Menghitung rute...' : 'Cari Rute Gabungan'}
                </button>
              </form>

              {planError && (
                <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-800">
                  {planError}
                </div>
              )}

              {/* Route results list */}
              {planResult ? (
                <div className="space-y-2.5">
                  {planResult.routes.length === 0 ? (
                    <div className="rounded-xl bg-[#f6f6f7] p-4 text-center text-xs text-zinc-600">
                      Tidak ditemukan rute yang menghubungkan dua titik ini.
                    </div>
                  ) : (
                    planResult.routes.map((route, idx) => (
                      <RouteTimeline
                        key={idx}
                        route={route}
                        index={idx}
                        origin={planResult.origin}
                        destination={planResult.destination}
                        isSelected={idx === selectedRouteIdx}
                        onSelect={() => setSelectedRouteIdx(idx)}
                      />
                    ))
                  )}
                  <p className="pt-1 text-[11px] leading-relaxed text-zinc-500">
                    {planResult.assumptions}
                  </p>
                </div>
              ) : (
                /* Popular routes styled as clean reference list cards before first search */
                presets.length > 0 && (
                  <div className="space-y-2 pt-1">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                      Rute populer
                    </div>
                    {presets.map((p) => (
                      <button
                        key={p.label}
                        type="button"
                        onClick={() => {
                          setFromId(String(p.from.id));
                          setToId(String(p.to.id));
                          executePlan(String(p.from.id), String(p.to.id));
                        }}
                        className="flex min-h-[44px] w-full items-start justify-between gap-2 rounded-xl bg-[#f6f6f7] px-3.5 py-3 text-left transition-colors hover:bg-zinc-200/70"
                      >
                        <div className="min-w-0">
                          <div className="truncate text-[13px] font-semibold tracking-tight text-zinc-900">
                            {p.label}
                          </div>
                          <div className="mt-0.5 truncate text-[11px] text-zinc-600">{p.sub}</div>
                        </div>
                        <span
                          className={`shrink-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-bold tracking-wide ${p.badgeClass}`}
                        >
                          {p.badge}
                        </span>
                      </button>
                    ))}
                  </div>
                )
              )}
            </div>
          ) : (
            /* Explore Tab */
            <div className="space-y-3">
              <div className="flex gap-2">
                <input
                  ref={searchInputRef}
                  type="search"
                  aria-label="Cari stasiun atau halte"
                  value={query}
                  onChange={(e) => {
                    setSelectedStop(null);
                    setQuery(e.target.value);
                  }}
                  placeholder="Cari stasiun atau halte..."
                  className="min-h-[44px] flex-1 rounded-xl border border-transparent bg-[#f6f6f7] px-3.5 text-[13.5px] text-zinc-900 outline-none placeholder:text-zinc-500 focus:border-zinc-900 focus:bg-white"
                />
                <button
                  type="button"
                  onClick={handleNearby}
                  className="min-h-[44px] rounded-xl bg-zinc-900 px-3.5 text-[12.5px] font-semibold text-white transition-colors hover:bg-zinc-800"
                >
                  Terdekat
                </button>
              </div>

              {/* Filter pills */}
              <div role="group" aria-label="Filter moda dan laporan" className="flex flex-wrap gap-1.5">
                {[
                  { id: 'all', label: 'Semua' },
                  { id: 'krl', label: 'KRL' },
                  { id: 'transjakarta', label: 'TransJakarta' },
                ].map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    aria-pressed={modeFilter === m.id}
                    onClick={() => setModeFilter(m.id)}
                    className={`min-h-[36px] rounded-full px-3 py-1 text-[11.5px] font-semibold transition-colors ${
                      modeFilter === m.id
                        ? 'bg-zinc-900 text-white'
                        : 'bg-[#f4f4f5] text-zinc-700 hover:bg-zinc-200/80'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
                <button
                  type="button"
                  aria-pressed={onlyReported}
                  onClick={() => setOnlyReported((v) => !v)}
                  className={`min-h-[36px] rounded-full px-3 py-1 text-[11.5px] font-semibold transition-colors ${
                    onlyReported
                      ? 'bg-[#c8f53b] text-zinc-900'
                      : 'bg-[#f4f4f5] text-zinc-700 hover:bg-zinc-200/80'
                  }`}
                >
                  Laporan ({reportedCount})
                </button>
              </div>

              <p role="status" aria-live="polite" className="text-[11.5px] text-zinc-500">
                {status}
              </p>

              <ul className="space-y-2">
                {stops.map((stop) => {
                  const isSelected = selectedStop?.id === stop.id;
                  const isKrl = stop.mode === 'krl';
                  const statusMeta = getStatusMeta(stop.live_status);

                  return (
                    <li
                      key={stop.id}
                      className={`transition-colors ${
                        isSelected
                          ? 'rounded-2xl border-[1.5px] border-zinc-900 bg-white p-3.5 shadow-[0_6px_20px_-10px_rgba(0,0,0,0.12)]'
                          : 'rounded-xl bg-[#f6f6f7] hover:bg-zinc-200/70'
                      }`}
                    >
                      <button
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => setSelectedStop(stop)}
                        className={`flex min-h-[44px] w-full items-start justify-between gap-2 text-left ${
                          isSelected ? '' : 'px-3.5 py-3'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="truncate text-[13px] font-semibold tracking-tight text-zinc-900">
                            {stop.name}
                          </div>
                          <div className="mt-0.5 truncate text-[11px] text-zinc-600">
                            {isKrl
                              ? stop.metadata?.line === 'basoetta' || /^A\d+/i.test(String(stop.code || ''))
                                ? 'KA Bandara Soekarno-Hatta'
                                : stop.metadata?.line === 'tanjung_priok' || /^TP\d+/i.test(String(stop.code || ''))
                                  ? 'KRL Tanjung Priok Line'
                                  : stop.code === 'B01'
                                    ? 'KRL Bogor & Tanjung Priok'
                                    : stop.code === 'C07'
                                      ? 'KRL Cikarang & Tanjung Priok'
                                      : stop.metadata?.line === 'tangerang' || /^T\d+/i.test(String(stop.code || ''))
                                        ? 'KRL Tangerang Line'
                                        : stop.code === 'C09'
                                          ? 'KRL Cikarang, Tangerang & KA Bandara'
                                          : stop.metadata?.line === 'rangkasbitung' || /^R\d+/i.test(String(stop.code || ''))
                                            ? 'KRL Rangkasbitung Line'
                                            : stop.code === 'C10'
                                              ? 'KRL Cikarang & Rangkasbitung'
                                              : stop.metadata?.line === 'cikarang' || /^C\d+/i.test(String(stop.code || ''))
                                                ? 'KRL Cikarang Line'
                                                : stop.code === 'B09'
                                                  ? 'KRL Bogor, Cikarang & KA Bandara'
                                                  : stop.metadata?.branch === 'nambo' || /^B\d+N$/i.test(String(stop.code || ''))
                                                    ? 'KRL Bogor Line (Cabang Nambo)'
                                                    : 'KRL Bogor Line'
                              : 'TransJakarta'}
                            {stop.code ? ` · ${stop.code}` : ''}
                            {typeof stop.distance_m === 'number' ? ` · ${stop.distance_m} m` : ''}
                          </div>
                        </div>
                        <span
                          className={`shrink-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-bold tracking-wide ${
                            statusMeta
                              ? statusMeta.badgeClass
                              : 'bg-zinc-200/90 text-zinc-700'
                          }`}
                        >
                          {statusMeta ? statusMeta.label : isKrl ? 'KRL' : 'TJ'}
                        </span>
                      </button>

                      {isSelected && (
                        <div className="mt-3 flex items-center justify-between border-t border-zinc-100 pt-2.5">
                          <span className="text-[11.5px] text-zinc-600">
                            {stop.live_status
                              ? `${stop.live_status.report_count} laporan aktif`
                              : 'Belum ada laporan terbaru'}
                          </span>
                          <Link
                            href={`/stops/${stop.id}`}
                            className="inline-flex min-h-[36px] items-center rounded-full bg-zinc-900 px-3.5 py-1 text-[11.5px] font-semibold text-white transition-colors hover:bg-zinc-800"
                          >
                            Detail &amp; Lapor
                          </Link>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </div>
      </main>

      {/* Floating bottom-right summary card over the map (exact reference bottom card) */}
      <section
        aria-label="Ringkasan rute atau perhentian aktif"
        className="pointer-events-auto fixed bottom-4 left-[468px] right-4 z-[450] hidden rounded-2xl border border-zinc-200/80 bg-white px-5 py-4 shadow-[0_12px_36px_-10px_rgba(0,0,0,0.12),0_2px_8px_-2px_rgba(0,0,0,0.05)] lg:block"
      >
        {activeRoute && planResult ? (
          <>
            <div className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <h2 className="truncate text-[15px] font-bold tracking-tight text-zinc-900">
                  {planResult.origin?.name} &rarr; {planResult.destination?.name}
                </h2>
                <span className="shrink-0 rounded-full bg-zinc-900 px-2.5 py-0.5 text-[10px] font-bold tracking-wider text-white">
                  ~{activeRoute.total_est_minutes} MNT
                </span>
                {activeRoute.fare_estimated && (
                  <span className="shrink-0 rounded-full bg-[#e9d5ff] px-2.5 py-0.5 text-[10px] font-bold tracking-wider text-purple-950">
                    TARIF PERKIRAAN
                  </span>
                )}
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {planResult.origin?.id && (
                  <Link
                    href={`/stops/${planResult.origin.id}`}
                    className="rounded-full border border-zinc-200 bg-white px-3.5 py-1.5 text-[12px] font-semibold text-zinc-900 transition hover:border-zinc-900"
                  >
                    Lapor Kondisi
                  </Link>
                )}
              </div>
            </div>

            <div className="mt-3 grid grid-cols-5 gap-4 border-t border-zinc-100 pt-3">
              <div className="min-w-0">
                <div className="text-[11px] font-medium text-zinc-500">Asal</div>
                <div className="mt-0.5 truncate text-[12.5px] font-semibold text-zinc-900">
                  {planResult.origin?.name}
                </div>
              </div>
              <div className="min-w-0">
                <div className="text-[11px] font-medium text-zinc-500">Tujuan</div>
                <div className="mt-0.5 truncate text-[12.5px] font-semibold text-zinc-900">
                  {planResult.destination?.name}
                </div>
              </div>
              <div className="min-w-0">
                <div className="text-[11px] font-medium text-zinc-500">Rangkaian Moda</div>
                <div className="mt-0.5 truncate text-[12.5px] font-semibold text-zinc-900">
                  {activeRouteModes}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-medium text-zinc-500">Jarak</div>
                <div className="mt-0.5 text-[12.5px] font-semibold text-zinc-900">
                  {activeRoute.total_distance_km} km
                </div>
              </div>
              <div>
                <div className="text-[11px] font-medium text-zinc-500">Estimasi Tarif</div>
                <div className="mt-0.5 text-[12.5px] font-semibold text-zinc-900">
                  {formatRupiah(activeRoute.total_est_fare_idr)}
                </div>
              </div>
            </div>
          </>
        ) : selectedStop ? (
          <>
            <div className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <h2 className="truncate text-[15px] font-bold tracking-tight text-zinc-900">
                  {selectedStop.name}
                </h2>
                <span className="shrink-0 rounded-full bg-zinc-900 px-2.5 py-0.5 text-[10px] font-bold tracking-wider text-white">
                  {selectedStop.mode === 'krl' ? 'KRL' : 'TRANSJAKARTA'}
                </span>
                {selectedStopMeta && (
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-bold tracking-wider ${selectedStopMeta.badgeClass}`}
                  >
                    {selectedStopMeta.label}
                  </span>
                )}
              </div>
              <Link
                href={`/stops/${selectedStop.id}`}
                className="shrink-0 rounded-full border border-zinc-200 bg-white px-3.5 py-1.5 text-[12px] font-semibold text-zinc-900 transition hover:border-zinc-900"
              >
                Detail &amp; Lapor
              </Link>
            </div>

            <div className="mt-3 grid grid-cols-5 gap-4 border-t border-zinc-100 pt-3">
              <div>
                <div className="text-[11px] font-medium text-zinc-500">Kode</div>
                <div className="mt-0.5 text-[12.5px] font-semibold text-zinc-900">
                  {selectedStop.code || '-'}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-medium text-zinc-500">Moda</div>
                <div className="mt-0.5 text-[12.5px] font-semibold text-zinc-900">
                  {selectedStop.mode === 'krl'
                    ? selectedStop.metadata?.line === 'basoetta' || /^A\d+/i.test(String(selectedStop.code || ''))
                      ? 'KA Bandara Soekarno-Hatta'
                      : selectedStop.metadata?.line === 'tanjung_priok' || /^TP\d+/i.test(String(selectedStop.code || ''))
                        ? 'KRL Tanjung Priok Line'
                        : selectedStop.code === 'B01'
                          ? 'KRL Bogor & Tanjung Priok'
                          : selectedStop.code === 'C07'
                            ? 'KRL Cikarang & Tanjung Priok'
                            : selectedStop.metadata?.line === 'tangerang' || /^T\d+/i.test(String(selectedStop.code || ''))
                              ? 'KRL Tangerang Line'
                              : selectedStop.code === 'C09'
                                ? 'KRL Cikarang, Tangerang & KA Bandara'
                                : selectedStop.metadata?.line === 'rangkasbitung' || /^R\d+/i.test(String(selectedStop.code || ''))
                                  ? 'KRL Rangkasbitung Line'
                                  : selectedStop.code === 'C10'
                                    ? 'KRL Cikarang & Rangkasbitung'
                                    : selectedStop.metadata?.line === 'cikarang' || /^C\d+/i.test(String(selectedStop.code || ''))
                                      ? 'KRL Cikarang Line'
                                      : selectedStop.code === 'B09'
                                        ? 'KRL Bogor, Cikarang & KA Bandara'
                                        : selectedStop.metadata?.branch === 'nambo' || /^B\d+N$/i.test(String(selectedStop.code || ''))
                                          ? 'KRL Bogor Line (Cabang Nambo)'
                                          : 'KRL Bogor Line'
                    : 'TransJakarta'}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-medium text-zinc-500">Status Live</div>
                <div className="mt-0.5 text-[12.5px] font-semibold text-zinc-900">
                  {selectedStopMeta ? selectedStopMeta.label : 'Normal'}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-medium text-zinc-500">Laporan Aktif</div>
                <div className="mt-0.5 text-[12.5px] font-semibold text-zinc-900">
                  {selectedStop.live_status?.report_count || 0} laporan
                </div>
              </div>
              <div>
                <div className="text-[11px] font-medium text-zinc-500">Koordinat</div>
                <div className="mt-0.5 truncate text-[12px] font-semibold text-zinc-900">
                  {Number(selectedStop.latitude).toFixed(4)}, {Number(selectedStop.longitude).toFixed(4)}
                </div>
              </div>
            </div>
          </>
        ) : (
          <>
            <div className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <h2 className="truncate text-[15px] font-bold tracking-tight text-zinc-900">
                  Jaringan Transit Jabodetabek
                </h2>
                <span className="shrink-0 rounded-full bg-zinc-900 px-2.5 py-0.5 text-[10px] font-bold tracking-wider text-white">
                  {wsLive ? 'LIVE FEED' : 'SIAP'}
                </span>
              </div>
              {presets[0] && (
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('route');
                    setFromId(String(presets[0].from.id));
                    setToId(String(presets[0].to.id));
                    executePlan(String(presets[0].from.id), String(presets[0].to.id));
                  }}
                  className="shrink-0 rounded-full border border-zinc-200 bg-white px-3.5 py-1.5 text-[12px] font-semibold text-zinc-900 transition hover:border-zinc-900"
                >
                  Coba Rute Populer
                </button>
              )}
            </div>

            <div className="mt-3 grid grid-cols-5 gap-4 border-t border-zinc-100 pt-3">
              <div>
                <div className="text-[11px] font-medium text-zinc-500">Stasiun KRL</div>
                <div className="mt-0.5 text-[12.5px] font-semibold text-zinc-900">
                  {krlCount} stasiun
                </div>
              </div>
              <div>
                <div className="text-[11px] font-medium text-zinc-500">Halte TransJakarta</div>
                <div className="mt-0.5 text-[12.5px] font-semibold text-zinc-900">
                  {tjCount} halte
                </div>
              </div>
              <div>
                <div className="text-[11px] font-medium text-zinc-500">Titik Dilaporkan</div>
                <div className="mt-0.5 text-[12.5px] font-semibold text-zinc-900">
                  {reportedCount} titik aktif
                </div>
              </div>
              <div>
                <div className="text-[11px] font-medium text-zinc-500">Cakupan</div>
                <div className="mt-0.5 text-[12.5px] font-semibold text-zinc-900">
                  Bogor – Jakarta
                </div>
              </div>
              <div>
                <div className="text-[11px] font-medium text-zinc-500">Status Feed</div>
                <div className="mt-0.5 text-[12.5px] font-semibold text-zinc-900">
                  {wsLive ? 'WebSocket Aktif' : 'Polling'}
                </div>
              </div>
            </div>
          </>
        )}
      </section>
    </div>
  );
}

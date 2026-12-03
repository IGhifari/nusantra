'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import StopAutocomplete from '../components/StopAutocomplete';
import RouteTimeline from '../components/RouteTimeline';
import OfflineBanner from '../components/OfflineBanner';
import { getStatusMeta } from '../lib/statusStyles';

const TransitMap = dynamic(() => import('../components/TransitMap'), {
  ssr: false,
  loading: () => (
    <div className="flex h-full w-full items-center justify-center bg-slate-100 text-sm text-slate-500 dark:bg-slate-900">
      Memuat peta OpenStreetMap...
    </div>
  ),
});

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';
const WS_URL = API_URL.replace(/^http/, 'ws') + '/ws';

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
      const params = new URLSearchParams({ limit: '200' });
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
            ? `${list.length} perhentian tersimpan (offline, tanpa status langsung)`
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

  const presets = useMemo(() => {
    const byCode = new Map(allStops.map((s) => [s.code, s]));
    const findTj = (kw) =>
      allStops.find((s) => s.mode === 'transjakarta' && s.name.toLowerCase().includes(kw));
    const items = [
      { label: 'Bogor → Bundaran HI', from: byCode.get('B26'), to: findTj('bundaran hi') },
      { label: 'Depok → Blok M', from: byCode.get('B21'), to: findTj('blok m') },
      { label: 'Cawang → Monas', from: byCode.get('B11'), to: findTj('monumen nasional') },
      { label: 'Jakarta Kota → Bogor', from: byCode.get('B01'), to: byCode.get('B26') },
    ];
    return items.filter((p) => p.from && p.to);
  }, [allStops]);

  async function executePlan(srcId, dstId) {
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
  }

  function handlePlanSubmit(e) {
    e.preventDefault();
    executePlan(fromId, toId);
  }

  function handleSwap() {
    setFromId(toId);
    setToId(fromId);
  }

  function handleNearby() {
    if (!navigator.geolocation) {
      setStatus('Browser tidak mendukung geolocation.');
      return;
    }
    setActiveTab('explore');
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
  }

  const activeRoute = planResult?.routes?.[selectedRouteIdx] || null;

  return (
    <div className="flex min-h-screen flex-col lg:h-screen lg:flex-row lg:overflow-hidden">
      {/* Left Sidebar (Desktop) / Bottom Content (Mobile) */}
      <aside className="order-2 flex w-full flex-col border-t border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950 lg:order-1 lg:h-full lg:w-[430px] lg:shrink-0 lg:border-r lg:border-t-0">
        {/* Brand Header */}
        <OfflineBanner isStaleData={isStaleCache} />
        <header className="flex items-center justify-between border-b border-slate-200 px-4 py-3.5 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#1F3864] text-xs font-extrabold tracking-tight text-white shadow-sm">
              TC
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <h1 className="text-base font-bold leading-tight text-slate-900 dark:text-white">
                  Transit Companion
                </h1>
                {wsLive && (
                  <span
                    className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300"
                    title="Pembaruan laporan live aktif"
                  >
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> Live
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                KRL Bogor Line &amp; TransJakarta
              </p>
            </div>
          </div>
          <Link
            href="/admin"
            className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:border-slate-800 dark:text-slate-400 dark:hover:bg-slate-900"
          >
            Admin
          </Link>
        </header>

        {/* Segmented Navigation Tabs */}
        <div className="border-b border-slate-200 px-4 py-2.5 dark:border-slate-800">
          <div className="grid grid-cols-2 rounded-xl bg-slate-100 p-1 dark:bg-slate-900">
            <button
              type="button"
              onClick={() => setActiveTab('route')}
              className={`min-h-[38px] rounded-lg text-xs font-semibold transition ${
                activeTab === 'route'
                  ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              Perencana Rute
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('explore')}
              className={`min-h-[38px] rounded-lg text-xs font-semibold transition ${
                activeTab === 'explore'
                  ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              Stasiun &amp; Halte ({allStops.length})
            </button>
          </div>
        </div>

        {/* Scrollable Panel Body */}
        <div className="flex-1 overflow-y-auto px-4 py-4">
          {activeTab === 'route' ? (
            <div className="space-y-4">
              <form onSubmit={handlePlanSubmit} className="space-y-2.5">
                <div className="relative space-y-2">
                  <StopAutocomplete
                    label="Asal"
                    placeholder="Pilih stasiun/halte asal..."
                    stops={allStops}
                    valueId={fromId}
                    onSelect={setFromId}
                    dotColor="bg-emerald-500"
                  />
                  <StopAutocomplete
                    label="Tujuan"
                    placeholder="Pilih stasiun/halte tujuan..."
                    stops={allStops}
                    valueId={toId}
                    onSelect={setToId}
                    dotColor="bg-rose-600"
                  />
                  <button
                    type="button"
                    onClick={handleSwap}
                    title="Tukar asal dan tujuan"
                    className="absolute right-12 top-1/2 z-10 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full border border-slate-200 bg-white text-xs font-bold text-slate-600 shadow-sm hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                  >
                    ⇅
                  </button>
                </div>

                <div className="flex gap-2">
                  <button
                    type="submit"
                    disabled={planning}
                    className="min-h-[44px] flex-1 rounded-xl bg-red-600 px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-red-700 disabled:opacity-60"
                  >
                    {planning ? 'Menghitung rute...' : 'Cari Rute Gabungan'}
                  </button>
                  {planResult && (
                    <button
                      type="button"
                      onClick={() => setPlanResult(null)}
                      className="min-h-[44px] rounded-xl border border-slate-200 px-3 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:border-slate-800 dark:text-slate-400"
                    >
                      Reset
                    </button>
                  )}
                </div>
              </form>

              {presets.length > 0 && (
                <div>
                  <div className="mb-1.5 text-[11px] font-medium text-slate-400">Rute populer:</div>
                  <div className="flex flex-wrap gap-1.5">
                    {presets.map((p) => (
                      <button
                        key={p.label}
                        type="button"
                        onClick={() => {
                          setFromId(String(p.from.id));
                          setToId(String(p.to.id));
                          executePlan(String(p.from.id), String(p.to.id));
                        }}
                        className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-700 transition hover:border-red-300 hover:bg-red-50 hover:text-red-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300"
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {planError && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300">
                  {planError}
                </div>
              )}

              {planResult && (
                <div className="space-y-3">
                  {planResult.routes.length === 0 ? (
                    <p className="text-sm text-slate-500">
                      Tidak ditemukan rute yang menghubungkan dua titik ini.
                    </p>
                  ) : (
                    planResult.routes.map((route, idx) => (
                      <RouteTimeline
                        key={idx}
                        route={route}
                        index={idx}
                        isSelected={idx === selectedRouteIdx}
                        onSelect={() => setSelectedRouteIdx(idx)}
                      />
                    ))
                  )}
                  <p className="text-[11px] leading-relaxed text-slate-400">
                    {planResult.assumptions}
                  </p>
                </div>
              )}
            </div>
          ) : (
            /* Explore Tab */
            <div className="space-y-3">
              <div className="flex gap-2">
                <input
                  type="search"
                  value={query}
                  onChange={(e) => {
                    setSelectedStop(null);
                    setQuery(e.target.value);
                  }}
                  placeholder="Cari stasiun atau halte..."
                  className="min-h-[44px] flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm outline-none focus:border-blue-600 focus:bg-white dark:border-slate-700 dark:bg-slate-900"
                />
                <button
                  type="button"
                  onClick={handleNearby}
                  className="min-h-[44px] rounded-xl bg-blue-700 px-3.5 text-xs font-semibold text-white hover:bg-blue-800"
                >
                  Terdekat
                </button>
              </div>

              {/* Mode + Live Report filter pills */}
              <div className="flex flex-wrap gap-1.5">
                {[
                  { id: 'all', label: 'Semua' },
                  { id: 'krl', label: 'KRL' },
                  { id: 'transjakarta', label: 'TransJakarta' },
                ].map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setModeFilter(m.id)}
                    className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                      modeFilter === m.id
                        ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-900 dark:text-slate-400'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setOnlyReported((v) => !v)}
                  className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                    onlyReported
                      ? 'bg-amber-500 text-white'
                      : 'bg-amber-50 text-amber-800 hover:bg-amber-100 dark:bg-amber-950/50 dark:text-amber-300'
                  }`}
                >
                  Ada Laporan ({reportedCount})
                </button>
              </div>

              <p className="text-xs text-slate-500">{status}</p>

              <ul className="space-y-2">
                {stops.map((stop) => {
                  const isSelected = selectedStop?.id === stop.id;
                  const isKrl = stop.mode === 'krl';
                  const statusMeta = getStatusMeta(stop.live_status);

                  return (
                    <li
                      key={stop.id}
                      className={`flex items-center justify-between rounded-xl border p-3 transition ${
                        isSelected
                          ? 'border-red-600 bg-red-50/70 dark:border-red-500 dark:bg-red-950/30'
                          : 'border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setSelectedStop(stop)}
                        className="min-w-0 flex-1 text-left"
                      >
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-full"
                            style={{
                              backgroundColor: statusMeta
                                ? statusMeta.hex
                                : isKrl
                                  ? '#D62828'
                                  : '#0055A5',
                            }}
                          />
                          <span className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                            {stop.name}
                          </span>
                          {statusMeta && (
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${statusMeta.badgeClass}`}
                            >
                              {statusMeta.label} ({stop.live_status.report_count})
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 pl-4 text-xs text-slate-500">
                          {isKrl ? 'KRL' : 'TransJakarta'} {stop.code ? `· ${stop.code}` : ''}
                          {stop.metadata?.bus_transit ? ` · ${stop.metadata.bus_transit}` : ''}
                        </div>
                      </button>
                      <div className="ml-2 flex shrink-0 items-center gap-2">
                        {typeof stop.distance_m === 'number' && (
                          <span className="text-xs font-semibold text-blue-600 dark:text-blue-400">
                            {stop.distance_m} m
                          </span>
                        )}
                        <Link
                          href={`/stops/${stop.id}`}
                          className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                        >
                          Detail
                        </Link>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </div>
      </aside>

      {/* Right Full-Height Interactive Map */}
      <section className="order-1 h-[44vh] w-full lg:order-2 lg:h-full lg:flex-1">
        <TransitMap
          stops={stops}
          selectedStop={selectedStop}
          activeRoute={activeRoute}
          userLocation={userLocation}
          onSelectStop={setSelectedStop}
        />
      </section>
    </div>
  );
}

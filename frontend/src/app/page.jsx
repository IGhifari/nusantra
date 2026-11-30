'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useEffect, useState } from 'react';

const TransitMap = dynamic(() => import('../components/TransitMap'), {
  ssr: false,
  loading: () => (
    <div className="flex h-[360px] w-full items-center justify-center rounded-xl border border-slate-200 bg-slate-100 text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900 sm:h-[420px]">
      Memuat peta OpenStreetMap...
    </div>
  ),
});

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

function formatRupiah(amount) {
  return `Rp${Number(amount || 0).toLocaleString('id-ID')}`;
}

export default function HomePage() {
  const [query, setQuery] = useState('');
  const [allStops, setAllStops] = useState([]);
  const [stops, setStops] = useState([]);
  const [selectedStop, setSelectedStop] = useState(null);
  const [userLocation, setUserLocation] = useState(null);
  const [status, setStatus] = useState('Memuat daftar stasiun/halte...');

  // Route planner state (FR-4..FR-8)
  const [fromId, setFromId] = useState('');
  const [toId, setToId] = useState('');
  const [planResult, setPlanResult] = useState(null);
  const [selectedRouteIdx, setSelectedRouteIdx] = useState(0);
  const [planError, setPlanError] = useState('');
  const [planning, setPlanning] = useState(false);

  // Load full list once for route planner dropdowns
  useEffect(() => {
    fetch(`${API_URL}/api/stops?limit=500`)
      .then((r) => r.json())
      .then((data) => {
        const list = data.stops || [];
        setAllStops(list);
        if (list.length >= 2) {
          const jkt = list.find((s) => s.code === 'B01') || list[0];
          const bgr = list.find((s) => s.code === 'B26') || list[list.length - 1];
          setFromId(String(jkt.id));
          setToId(String(bgr.id));
        }
      })
      .catch(() => {});
  }, []);

  // Filtered stops list for map & search
  useEffect(() => {
    const controller = new AbortController();
    const url = query.trim()
      ? `${API_URL}/api/stops?q=${encodeURIComponent(query.trim())}`
      : `${API_URL}/api/stops?limit=100`;

    fetch(url, { signal: controller.signal })
      .then((r) => r.json())
      .then((data) => {
        setStops(data.stops || []);
        setStatus(`${data.count ?? 0} perhentian ditemukan`);
      })
      .catch((err) => {
        if (err.name !== 'AbortError') {
          setStatus('Backend belum berjalan atau tidak dapat dijangkau.');
        }
      });

    return () => controller.abort();
  }, [query]);

  async function handlePlanRoute(e) {
    e.preventDefault();
    setPlanError('');
    setPlanResult(null);
    if (!fromId || !toId) {
      setPlanError('Pilih stasiun/halte asal dan tujuan.');
      return;
    }
    if (fromId === toId) {
      setPlanError('Asal dan tujuan tidak boleh sama.');
      return;
    }

    setPlanning(true);
    try {
      const res = await fetch(`${API_URL}/api/routes/plan?from=${fromId}&to=${toId}`);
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

  function handleSwap() {
    setFromId(toId);
    setToId(fromId);
  }

  function handleNearby() {
    if (!navigator.geolocation) {
      setStatus('Browser tidak mendukung geolocation.');
      return;
    }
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
    <main className="mx-auto max-w-4xl px-4 py-6">
      <header className="mb-4">
        <h1 className="text-2xl font-bold">Transit Companion</h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          MVP KRL Bogor Line &amp; TransJakarta — Peta, rute gabungan, dan laporan komunitas.
        </p>
      </header>

      {/* Route Planner Card (FR-4..FR-8) */}
      <section className="mb-4 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <h2 className="mb-3 text-base font-semibold">Perencana Rute</h2>
        <form onSubmit={handlePlanRoute} className="grid gap-2 sm:grid-cols-[1fr_auto_1fr_auto]">
          <select
            aria-label="Asal"
            value={fromId}
            onChange={(e) => setFromId(e.target.value)}
            className="min-h-[44px] rounded-lg border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
          >
            {allStops.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} ({s.mode.toUpperCase()})
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={handleSwap}
            className="min-h-[44px] rounded-lg border border-slate-300 px-3 text-sm font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
            title="Tukar asal dan tujuan"
          >
            Tukar
          </button>

          <select
            aria-label="Tujuan"
            value={toId}
            onChange={(e) => setToId(e.target.value)}
            className="min-h-[44px] rounded-lg border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
          >
            {allStops.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} ({s.mode.toUpperCase()})
              </option>
            ))}
          </select>

          <button
            type="submit"
            disabled={planning}
            className="min-h-[44px] rounded-lg bg-red-600 px-4 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-60"
          >
            {planning ? 'Mencari...' : 'Cari Rute'}
          </button>
        </form>

        {planError && <p className="mt-2 text-xs text-red-600">{planError}</p>}

        {planResult && (
          <div className="mt-4 space-y-3">
            {planResult.routes.length === 0 ? (
              <p className="text-sm text-slate-500">Tidak ditemukan rute yang menghubungkan dua titik ini.</p>
            ) : (
              planResult.routes.map((route, idx) => (
                <div
                  key={idx}
                  onClick={() => setSelectedRouteIdx(idx)}
                  className={`cursor-pointer rounded-lg border p-3 transition ${
                    idx === selectedRouteIdx
                      ? 'border-red-600 bg-red-50/50 dark:border-red-500 dark:bg-red-950/20'
                      : 'border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="font-semibold">
                      Alternatif {idx + 1} · ~{route.total_est_minutes} menit · {formatRupiah(route.total_est_fare_idr)}
                    </div>
                    <span className="rounded bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-900 dark:bg-amber-900/40 dark:text-amber-200">
                      Estimasi · {route.total_distance_km} km
                    </span>
                  </div>
                  <ol className="mt-2 space-y-1.5 text-sm text-slate-700 dark:text-slate-300">
                    {route.legs.map((leg, lIdx) => (
                      <li key={lIdx}>
                        {leg.type === 'ride' ? (
                          <span>
                            Naik <strong>{leg.route_name}</strong> dari <strong>{leg.from_stop.name}</strong> ke{' '}
                            <strong>{leg.to_stop.name}</strong> ({leg.stop_count} perhentian, {leg.distance_km} km,
                            tunggu ~{leg.est_wait_minutes} mnt + jalan ~{leg.est_ride_minutes} mnt,{' '}
                            {formatRupiah(leg.est_fare_idr)})
                          </span>
                        ) : (
                          <span>
                            Pindah jalan kaki dari <strong>{leg.from_stop.name}</strong> ke{' '}
                            <strong>{leg.to_stop.name}</strong> (~{leg.est_minutes} mnt)
                          </span>
                        )}
                      </li>
                    ))}
                  </ol>
                </div>
              ))
            )}
            <p className="text-xs text-slate-500">{planResult.assumptions}</p>
          </div>
        )}
      </section>

      <div className="mb-4">
        <TransitMap
          stops={stops}
          selectedStop={selectedStop}
          activeRoute={activeRoute}
          userLocation={userLocation}
          onSelectStop={setSelectedStop}
        />
      </div>

      <div className="mb-3 flex gap-2">
        <input
          type="search"
          value={query}
          onChange={(e) => {
            setSelectedStop(null);
            setQuery(e.target.value);
          }}
          placeholder="Cari stasiun KRL atau halte TransJakarta..."
          className="min-h-[44px] flex-1 rounded-lg border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-900"
        />
        <button
          type="button"
          onClick={handleNearby}
          className="min-h-[44px] rounded-lg bg-blue-700 px-4 text-sm font-medium text-white hover:bg-blue-800"
        >
          Terdekat
        </button>
      </div>

      <p className="mb-3 text-xs text-slate-500">{status}</p>

      <ul className="grid gap-2 sm:grid-cols-2">
        {stops.map((stop) => {
          const isSelected = selectedStop?.id === stop.id;
          return (
            <li
              key={stop.id}
              className={`flex min-h-[44px] items-center justify-between rounded-lg border p-3 transition ${
                isSelected
                  ? 'border-red-600 bg-red-50 dark:border-red-500 dark:bg-red-950/30'
                  : 'border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900'
              }`}
            >
              <button
                type="button"
                onClick={() => setSelectedStop(stop)}
                className="flex-1 text-left"
              >
                <div className="font-medium">{stop.name}</div>
                <div className="text-xs text-slate-500">
                  {stop.mode.toUpperCase()} {stop.code ? `· ${stop.code}` : ''}
                  {stop.metadata?.bus_transit ? ` · ${stop.metadata.bus_transit}` : ''}
                </div>
              </button>
              <div className="ml-2 flex items-center gap-2">
                {typeof stop.distance_m === 'number' && (
                  <span className="text-xs font-medium text-blue-600 dark:text-blue-400">
                    {stop.distance_m} m
                  </span>
                )}
                <Link
                  href={`/stops/${stop.id}`}
                  className="rounded border border-slate-300 px-2.5 py-1.5 text-xs font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                >
                  Detail
                </Link>
              </div>
            </li>
          );
        })}
      </ul>
    </main>
  );
}

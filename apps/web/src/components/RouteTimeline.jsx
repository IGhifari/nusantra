'use client';

import Link from 'next/link';
import { useState } from 'react';

function formatRupiah(amount) {
  return `Rp${Number(amount || 0).toLocaleString('id-ID')}`;
}

function formatRideBadge(leg) {
  if (leg.mode === 'krl') {
    return leg.route_code === 'A' ? 'KA Bandara' : `KRL ${leg.route_code}`;
  }
  if (leg.mode === 'mrt') {
    return 'MRT Jakarta';
  }
  if (leg.mode === 'lrt') {
    if (leg.route_code === 'CB') return 'LRT Cibubur';
    if (leg.route_code === 'BK') return 'LRT Bekasi';
    if (leg.route_code === 'LJ') return 'LRT Jakarta';
    return `LRT ${leg.route_code || ''}`.trim();
  }
  return `TJ ${leg.route_code}`;
}

function buildModeChain(legs) {
  const rides = (legs || []).filter((l) => l.type === 'ride');
  if (rides.length === 0) return 'Jalan kaki';
  return rides.map(formatRideBadge).join(' → ');
}

export default function RouteTimeline({ route, index, origin, destination, isSelected, onSelect }) {
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [expandedLegs, setExpandedLegs] = useState({});

  const firstStop = origin || route.legs?.[0]?.from_stop;
  const lastStop = destination || route.legs?.[route.legs.length - 1]?.to_stop;
  const routeTitle =
    firstStop && lastStop
      ? `${firstStop.name} → ${lastStop.name}`
      : `Alternatif ${index + 1}`;
  const modeChain = buildModeChain(route.legs);

  const badgeLabel =
    index === 0
      ? 'TERCEPAT'
      : route.transfer_count === 0
        ? 'LANGSUNG'
        : `${route.transfer_count} TRANSIT`;
  const badgeClass =
    index === 0 || route.transfer_count === 0
      ? 'bg-[#c8f53b] text-zinc-900'
      : 'bg-[#e9d5ff] text-purple-950';

  const totalRideMin = (route.legs || [])
    .filter((l) => l.type === 'ride')
    .reduce((acc, l) => acc + (Number(l.est_ride_minutes) || 0), 0);
  const ridePct =
    route.total_est_minutes > 0
      ? Math.min(92, Math.max(35, Math.round((totalRideMin / route.total_est_minutes) * 100)))
      : 65;

  function toggleLeg(legIdx, e) {
    e.stopPropagation();
    setExpandedLegs((prev) => ({ ...prev, [legIdx]: !prev[legIdx] }));
  }

  // Collapsed reference-style card (native button for full keyboard accessibility)
  if (!isSelected) {
    return (
      <button
        type="button"
        onClick={onSelect}
        aria-pressed={false}
        className="min-h-[44px] w-full rounded-xl bg-[#f6f6f7] px-3.5 py-3 text-left transition-colors hover:bg-zinc-200/70"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="truncate text-[13px] font-semibold tracking-tight text-zinc-900">
              {routeTitle}
            </div>
            <div className="mt-0.5 truncate text-[11px] text-zinc-600">
              ~{route.total_est_minutes} mnt · {formatRupiah(route.total_est_fare_idr)} · {modeChain}
            </div>
          </div>
          <span
            className={`shrink-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-bold tracking-wide ${badgeClass}`}
          >
            {badgeLabel}
          </span>
        </div>
      </button>
    );
  }

  // Expanded active card with crisp 1.5px dark border
  return (
    <article
      aria-label={`Rute aktif: ${routeTitle}`}
      className="rounded-2xl border-[1.5px] border-zinc-900 bg-white p-4 shadow-[0_8px_24px_-12px_rgba(0,0,0,0.12)]"
    >
      {/* Title & mode chain */}
      <div>
        <div className="truncate text-[14px] font-bold tracking-tight text-zinc-900">
          {routeTitle}
        </div>
        <div className="mt-0.5 truncate text-[11px] text-zinc-500">
          Alternatif #{index + 1} · {modeChain}
        </div>
      </div>

      {/* Centered pill badge + horizontal lime progress bar */}
      <div className="mt-3.5 flex flex-col items-center">
        <span
          className={`whitespace-nowrap rounded-full px-3 py-0.5 text-[11px] font-bold tracking-wide ${badgeClass}`}
        >
          {badgeLabel}
        </span>
        <div
          aria-hidden="true"
          className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-zinc-100"
        >
          <div
            className="h-full rounded-full bg-[#c8f53b] transition-all duration-300 motion-reduce:transition-none"
            style={{ width: `${ridePct}%` }}
          />
        </div>
      </div>

      {/* 4-column metadata grid (WCAG AA contrast zinc-500 labels + zinc-900 values) */}
      <div className="mt-3.5 grid grid-cols-4 gap-2 border-b border-zinc-100 pb-3.5">
        <div>
          <div className="text-[11px] font-medium text-zinc-500">Durasi</div>
          <div className="mt-0.5 text-[12px] font-semibold text-zinc-900">
            ~{route.total_est_minutes} mnt
          </div>
        </div>
        <div>
          <div className="text-[11px] font-medium text-zinc-500">Tarif</div>
          <div className="mt-0.5 flex flex-wrap items-center gap-1 text-[12px] font-semibold text-zinc-900">
            <span>{formatRupiah(route.total_est_fare_idr)}</span>
            {route.fare_estimated && (
              <span className="whitespace-nowrap rounded bg-[#e9d5ff] px-1.5 py-0.5 text-[10px] font-bold text-purple-950">
                perkiraan
              </span>
            )}
          </div>
        </div>
        <div>
          <div className="text-[11px] font-medium text-zinc-500">Jarak</div>
          <div className="mt-0.5 text-[12px] font-semibold text-zinc-900">
            {route.total_distance_km} km
          </div>
        </div>
        <div>
          <div className="text-[11px] font-medium text-zinc-500">Transit</div>
          <div className="mt-0.5 text-[12px] font-semibold text-zinc-900">
            {route.transfer_count === 0 ? 'Langsung' : `${route.transfer_count} kali`}
          </div>
        </div>
      </div>

      {/* Station quick row */}
      {firstStop && (
        <div className="mt-3 flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-zinc-900 text-[11px] font-bold text-white">
              {firstStop.code || (firstStop.mode === 'transjakarta' ? 'TJ' : firstStop.mode.toUpperCase())}
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-zinc-500">Keberangkatan</div>
              <div className="truncate text-[12.5px] font-semibold text-zinc-900">
                {firstStop.name}
              </div>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <Link
              href={`/stops/${firstStop.id}`}
              title={`Detail & Lapor di ${firstStop.name}`}
              aria-label={`Detail & Lapor di ${firstStop.name}`}
              className="flex h-11 w-11 items-center justify-center rounded-full border border-zinc-200 bg-white text-zinc-700 transition-colors hover:border-zinc-900 hover:text-zinc-900 lg:h-9 lg:w-9"
            >
              <svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
              </svg>
            </Link>
            {lastStop && (
              <Link
                href={`/stops/${lastStop.id}`}
                title={`Detail & Lapor di ${lastStop.name}`}
                aria-label={`Detail & Lapor di ${lastStop.name}`}
                className="flex h-11 w-11 items-center justify-center rounded-full border border-zinc-200 bg-white text-zinc-700 transition-colors hover:border-zinc-900 hover:text-zinc-900 lg:h-9 lg:w-9"
              >
                <svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
                  <circle cx="12" cy="10" r="3" />
                </svg>
              </Link>
            )}
          </div>
        </div>
      )}

      {/* Collapsible accordion footer */}
      <button
        type="button"
        aria-expanded={detailsOpen}
        onClick={() => setDetailsOpen((v) => !v)}
        className="mt-3 flex min-h-[44px] w-full items-center justify-between border-t border-zinc-100 pt-2.5 text-left text-[12px] font-medium text-zinc-600 transition-colors hover:text-zinc-900 lg:min-h-[36px]"
      >
        <span>Detail perjalanan &amp; perhentian</span>
        <svg
          aria-hidden="true"
          width="15"
          height="15"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={`transition-transform duration-200 motion-reduce:transition-none ${
            detailsOpen ? 'rotate-180' : ''
          }`}
        >
          <polyline points="6 9 12 15 18 9" />
        </svg>
      </button>

      {detailsOpen && (
        <div className="mt-2.5 space-y-3 border-t border-zinc-100 pt-3">
          {route.legs.map((leg, legIdx) => {
            const isWalk = leg.type === 'transfer';
            const isRail = !isWalk && (leg.mode === 'krl' || leg.mode === 'mrt' || leg.mode === 'lrt');
            const legColor = isRail ? leg.color_hex || '#D62828' : '#18181b';
            const intermediate = (leg.stops || []).slice(1, -1);
            const isExpanded = !!expandedLegs[legIdx];

            return (
              <div key={legIdx} className="relative pl-5">
                <span
                  aria-hidden="true"
                  className="absolute bottom-1 left-[5px] top-2 w-0.5"
                  style={{
                    backgroundColor: isWalk ? 'transparent' : legColor,
                    borderLeft: isWalk ? '2px dashed #71717a' : undefined,
                  }}
                />
                <span
                  aria-hidden="true"
                  className={`absolute left-0 top-1.5 h-3 w-3 rounded-full border-2 border-white ${
                    isWalk ? 'bg-zinc-500' : ''
                  }`}
                  style={!isWalk ? { backgroundColor: legColor } : undefined}
                />

                {isWalk ? (
                  <div className="rounded-xl bg-[#f6f6f7] px-3 py-2 text-[12px] text-zinc-700">
                    <div className="font-semibold text-zinc-900">
                      Jalan kaki ~{leg.est_minutes} mnt
                      {leg.walk_distance_m ? ` · ${leg.walk_distance_m} m` : ''}
                    </div>
                    <div className="mt-0.5 text-[11px] text-zinc-600">
                      {leg.from_stop.name} &rarr; {leg.to_stop.name}
                    </div>
                  </div>
                ) : (
                  <div className="text-[12px]">
                    <div className="font-semibold text-zinc-900">{leg.from_stop.name}</div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-zinc-600">
                      <span
                        className="rounded px-1.5 py-0.5 text-[10px] font-bold text-white"
                        style={{ backgroundColor: legColor }}
                      >
                        {formatRideBadge(leg)}
                      </span>
                      <span>tunggu ~{leg.est_wait_minutes} mnt</span>
                      <span>· jalan ~{leg.est_ride_minutes} mnt</span>
                      <span className="font-semibold text-zinc-900">
                        · {leg.est_fare_idr === 0
                          ? leg.mode === 'krl'
                            ? 'Terintegrasi (transit KRL)'
                            : leg.mode === 'lrt'
                              ? 'Terintegrasi (transit LRT)'
                              : 'Gratis (transit BRT)'
                          : formatRupiah(leg.est_fare_idr)}
                      </span>
                    </div>

                    {intermediate.length > 0 && (
                      <div className="mt-1">
                        <button
                          type="button"
                          aria-expanded={isExpanded}
                          onClick={(e) => toggleLeg(legIdx, e)}
                          className="min-h-[32px] text-[11px] font-medium text-zinc-700 underline decoration-zinc-400 underline-offset-2 hover:text-zinc-900"
                        >
                          {isExpanded
                            ? 'Sembunyikan perhentian'
                            : `Lewati ${leg.stop_count} perhentian (${leg.distance_km} km)`}
                        </button>
                        {isExpanded && (
                          <ul className="mt-1 space-y-0.5 border-l border-zinc-200 pl-2.5 text-[11px] text-zinc-600">
                            {intermediate.map((st) => (
                              <li key={st.id}>{st.name}</li>
                            ))}
                          </ul>
                        )}
                      </div>
                    )}

                    <div className="mt-1 font-semibold text-zinc-900">
                      Turun di {leg.to_stop.name}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </article>
  );
}

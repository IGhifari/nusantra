'use client';

import { useState } from 'react';

function formatRupiah(amount) {
  return `Rp${Number(amount || 0).toLocaleString('id-ID')}`;
}

export default function RouteTimeline({ route, index, isSelected, onSelect }) {
  const [expandedLegs, setExpandedLegs] = useState({});

  function toggleLeg(legIdx, e) {
    e.stopPropagation();
    setExpandedLegs((prev) => ({ ...prev, [legIdx]: !prev[legIdx] }));
  }

  return (
    <div
      onClick={onSelect}
      className={`cursor-pointer rounded-2xl border p-4 transition ${
        isSelected
          ? 'border-red-600 bg-white shadow-sm ring-1 ring-red-600/20 dark:border-red-500 dark:bg-slate-900'
          : 'border-slate-200 bg-white/70 hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900/60'
      }`}
    >
      {/* Top summary */}
      <div className="flex items-baseline justify-between gap-2">
        <div className="flex items-baseline gap-2">
          <span className="text-xl font-bold text-slate-900 dark:text-white">
            ~{route.total_est_minutes} mnt
          </span>
          <span className="text-sm font-semibold text-emerald-700 dark:text-emerald-400">
            {formatRupiah(route.total_est_fare_idr)}
          </span>
          {route.fare_estimated && (
            <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium text-amber-800 dark:bg-amber-900/40 dark:text-amber-200">
              perkiraan
            </span>
          )}
        </div>
        <div className="flex items-center gap-1.5">
          {route.transfer_count > 0 && (
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
              {route.transfer_count} transit
            </span>
          )}
          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-900 dark:bg-amber-900/40 dark:text-amber-200">
            Estimasi · {route.total_distance_km} km
          </span>
        </div>
      </div>

      {/* Mode chips bar */}
      <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
        {route.legs.map((leg, i) => (
          <div key={i} className="flex items-center gap-1.5">
            {i > 0 && <span className="text-xs text-slate-400">&rarr;</span>}
            {leg.type === 'ride' ? (
              <span
                className="rounded-md px-2 py-0.5 text-[11px] font-bold text-white"
                style={{ backgroundColor: leg.color_hex || (leg.mode === 'krl' ? '#D62828' : '#0055A5') }}
              >
                {leg.mode === 'krl' ? `KRL ${leg.route_code}` : `TJ Koridor ${leg.route_code}`}
              </span>
            ) : (
              <span className="rounded-md bg-slate-200 px-2 py-0.5 text-[11px] font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                Jalan {leg.est_minutes} mnt
              </span>
            )}
          </div>
        ))}
      </div>

      {/* Visual Vertical Timeline */}
      <div className="mt-4 space-y-3">
        {route.legs.map((leg, legIdx) => {
          const isWalk = leg.type === 'transfer';
          const lineColor = isWalk
            ? '#94a3b8'
            : leg.color_hex || (leg.mode === 'krl' ? '#D62828' : '#0055A5');
          const intermediate = (leg.stops || []).slice(1, -1);
          const isExpanded = !!expandedLegs[legIdx];

          return (
            <div key={legIdx} className="relative pl-5">
              {/* Vertical rail line */}
              <span
                aria-hidden="true"
                className="absolute bottom-1 left-[5px] top-2 w-0.5"
                style={{
                  backgroundColor: isWalk ? 'transparent' : lineColor,
                  borderLeft: isWalk ? '2px dashed #94a3b8' : undefined,
                }}
              />
              {/* Start dot */}
              <span
                aria-hidden="true"
                className="absolute left-0 top-1.5 h-3 w-3 rounded-full border-2 border-white dark:border-slate-900"
                style={{ backgroundColor: lineColor }}
              />

              {isWalk ? (
                <div className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600 dark:bg-slate-800/60 dark:text-slate-300">
                  <div className="font-semibold text-slate-800 dark:text-slate-100">
                    Pindah jalan kaki (~{leg.est_minutes} menit
                    {leg.walk_distance_m ? ` · ${leg.walk_distance_m} m` : ''})
                  </div>
                  <div className="mt-0.5">
                    {leg.from_stop.name} &rarr; {leg.to_stop.name}
                  </div>
                </div>
              ) : (
                <div className="text-xs">
                  <div className="font-semibold text-slate-900 dark:text-white">
                    {leg.from_stop.name}
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-slate-500 dark:text-slate-400">
                    <span className="font-medium text-slate-700 dark:text-slate-300">
                      {leg.route_name}
                    </span>
                    <span>· tunggu ~{leg.est_wait_minutes} mnt</span>
                    <span>· jalan ~{leg.est_ride_minutes} mnt</span>
                    <span className="font-medium text-emerald-700 dark:text-emerald-400">
                      {leg.est_fare_idr === 0 ? 'Gratis (transit BRT)' : formatRupiah(leg.est_fare_idr)}
                    </span>
                  </div>

                  {intermediate.length > 0 && (
                    <div className="mt-1.5">
                      <button
                        type="button"
                        onClick={(e) => toggleLeg(legIdx, e)}
                        className="text-[11px] font-medium text-blue-600 hover:underline dark:text-blue-400"
                      >
                        {isExpanded
                          ? 'Sembunyikan perhentian'
                          : `Lewati ${leg.stop_count} perhentian (${leg.distance_km} km)`}
                      </button>
                      {isExpanded && (
                        <ul className="mt-1 space-y-0.5 border-l border-slate-200 pl-2.5 text-[11px] text-slate-500 dark:border-slate-700 dark:text-slate-400">
                          {intermediate.map((st) => (
                            <li key={st.id}>{st.name}</li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}

                  <div className="mt-1.5 font-semibold text-slate-900 dark:text-white">
                    Turun di {leg.to_stop.name}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="mt-2 text-[11px] text-slate-400">Alternatif {index + 1}</div>
    </div>
  );
}

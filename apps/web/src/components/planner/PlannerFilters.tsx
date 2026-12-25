'use client';

import { useId, useState } from 'react';
import type { PlannerFiltersProps } from '../../types/components';
import { ROUTE_SORT_OPTIONS } from '../../hooks/useRoutePlan';
import { getRouteModeOptions } from '../../lib/transitMeta';

const DEPART_MODE_OPTIONS = [
  { id: 'now', label: 'Berangkat sekarang' },
  { id: 'custom', label: 'Pilih jam' },
] as const;

export default function PlannerFilters({
  originTimezone = 'Asia/Jakarta',
  availableModes,
  selectedModes,
  modeHint,
  sortBy,
  departMode = 'now',
  departTime = '08:00',
  departDate,
  avoidDisruptions = false,
  onToggleMode,
  onChangeSort,
  onToggleAvoidDisruptions,
  onChangeDepartMode,
  onChangeDepartTime,
}: PlannerFiltersProps) {
  const clockLabel =
    originTimezone === 'Asia/Jayapura'
      ? 'WIT'
      : originTimezone === 'Asia/Makassar'
        ? 'WITA'
        : 'WIB';
  const modeOptions = getRouteModeOptions(availableModes);

  const [expanded, setExpanded] = useState(false);
  const panelId = useId();
  const summary = [
    selectedModes.length !== modeOptions.length ? selectedModes.length + ' moda' : '',
    ROUTE_SORT_OPTIONS.find(option => option.id === sortBy)?.label,
    departDate,
    departMode === 'custom' ? departTime + ' ' + clockLabel : 'Sekarang',
    avoidDisruptions ? 'Hindari gangguan' : '',
  ].filter(Boolean).join(' \u00b7 ');

  return (
    <>
      <button
        type="button"
        aria-expanded={expanded}
        aria-controls={panelId}
        onClick={() => setExpanded(value => !value)}
        className="flex min-h-11 w-full items-center justify-between gap-2 rounded-control border border-border bg-card px-3 text-xs font-semibold lg:hidden"
      >
        <span className="shrink-0">Filter &amp; Opsi</span>
        <span className="text-right text-muted-foreground">{summary}</span>
        <span aria-hidden="true">{expanded ? '\u2212' : '+'}</span>
      </button>
      <div id={panelId} className={expanded ? 'space-y-2.5' : 'hidden space-y-2.5 lg:block'}>
        {/* Mode filters */}
        <div className="space-y-1.5">
          <div className="text-[11px] font-semibold text-label">Filter moda</div>
          <div
            role="group"
            aria-label="Filter moda transportasi rute"
            className="tc-scroll flex min-w-0 max-w-full gap-1.5 overflow-x-auto pb-1"
          >
            {modeOptions.map((opt) => {
              const active = selectedModes.includes(opt.id);
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onToggleMode(opt.id)}
                  className={`min-h-[44px] min-w-[44px] shrink-0 whitespace-nowrap rounded-control border px-2.5 text-[11.5px] font-bold transition-colors lg:min-h-[34px] lg:min-w-0 ${
                    active
                      ? opt.activeClass
                      : 'border-border bg-card text-muted-foreground hover:border-primary hover:text-foreground'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
          {modeHint && (
            <p role="status" className="text-[11px] font-medium text-muted-foreground">
              {modeHint}
            </p>
          )}
        </div>

        {/* Sort selector */}
        <div className="space-y-1.5">
          <div className="text-[11px] font-semibold text-label">Urutkan hasil</div>
          <div
            role="radiogroup"
            aria-label="Urutan alternatif rute"
            className="grid grid-cols-3 rounded-pill border border-border bg-subtle p-1"
          >
            {ROUTE_SORT_OPTIONS.map((opt) => {
              const active = sortBy === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => onChangeSort(opt.id)}
                  className={`min-h-[44px] rounded-pill px-2 text-[11.5px] font-semibold transition-colors lg:min-h-[34px] ${
                    active
                      ? 'bg-brand text-brand-ink shadow-sm'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Departure time selector (Berangkat sekarang / Pilih jam) */}
        <div className="space-y-1.5">
          <div className="text-[11px] font-semibold text-label">Waktu keberangkatan ({clockLabel})</div>
          <div
            role="radiogroup"
            aria-label="Waktu keberangkatan"
            className="grid grid-cols-2 rounded-pill border border-border bg-subtle p-1"
          >
            {DEPART_MODE_OPTIONS.map((opt) => {
              const active = departMode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => onChangeDepartMode?.(opt.id)}
                  className={`min-h-[44px] rounded-pill px-2.5 text-[11.5px] font-semibold transition-colors lg:min-h-[36px] ${
                    active
                      ? 'bg-brand text-brand-ink shadow-sm'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
          {departMode === 'custom' && (
            <div className="flex items-center gap-2 rounded-control border border-border bg-muted px-3 py-1.5">
              <label
                htmlFor="route-depart-time"
                className="shrink-0 text-[11.5px] font-semibold text-muted-foreground"
              >
                Jam ({clockLabel})
              </label>
              <input
                id="route-depart-time"
                type="time"
                aria-label={`Jam keberangkatan (${clockLabel})`}
                value={departTime}
                onChange={(e) => onChangeDepartTime?.(e.target.value)}
                className="min-h-[44px] flex-1 bg-transparent font-mono text-sm font-semibold tabular-nums text-foreground outline-none lg:min-h-[36px]"
              />
            </div>
          )}
        </div>

        {/* Congestion-aware routing switch */}
        <div className="flex items-center justify-between gap-3 rounded-control border border-border bg-subtle px-3 py-2">
          <div className="min-w-0">
            <div
              id="avoid-disruptions-label"
              className="text-[12px] font-semibold leading-tight text-foreground"
            >
              Hindari gangguan/padat
            </div>
            <div
              id="avoid-disruptions-desc"
              className="mt-0.5 text-[11px] leading-snug text-muted-foreground"
            >
              Prioritaskan jalur alternatif dari laporan live
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={avoidDisruptions}
            aria-labelledby="avoid-disruptions-label"
            aria-describedby="avoid-disruptions-desc"
            onClick={() => onToggleAvoidDisruptions?.()}
            className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-end rounded-control focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 focus-visible:ring-offset-subtle"
          >
            <span
              aria-hidden="true"
              className={`relative inline-flex h-6 w-11 items-center rounded-pill border transition-colors ${
                avoidDisruptions ? 'border-brand bg-brand' : 'border-border bg-card'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 rounded-pill transition-transform motion-reduce:transition-none ${
                  avoidDisruptions
                    ? 'translate-x-5 bg-brand-ink'
                    : 'translate-x-1 bg-muted-foreground'
                }`}
              />
            </span>
          </button>
        </div>
      </div>
    </>
  );
}

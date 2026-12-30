'use client';

import type { KeyboardEvent as ReactKeyboardEvent } from 'react';
import { useEffect, useId, useRef, useState } from 'react';
import type { PlannerFiltersProps } from '../../types/components';
import { ROUTE_SORT_OPTIONS } from '../../hooks/useRoutePlan';
import {
  formatDepartureSummary,
  getExplicitOffsetMismatch,
  getLocalDateYMD,
  resolveOriginTimezone,
} from '../../lib/departureTime';
import { computeActiveFilterCount } from '../../lib/plannerFilters';
import { getRovingTabIndex, resolveRovingIndex } from '../../lib/rovingFocus';
import GroupedModeFilter from './GroupedModeFilter';

const DEPART_MODE_OPTIONS = [
  { id: 'now', label: 'Berangkat sekarang' },
  { id: 'custom', label: 'Pilih jam' },
] as const;

export default function PlannerFilters({
  originTimezone = 'Asia/Jakarta',
  originTimezoneResolved,
  availableModes,
  selectedModes,
  modeHint,
  sortBy,
  departMode = 'now',
  departTime = '08:00',
  departDate,
  departAtIso = null,
  avoidDisruptions = false,
  onToggleMode,
  onToggleModeGroup,
  onChangeSort,
  onToggleAvoidDisruptions,
  onChangeDepartMode,
  onChangeDepartTime,
  onChangeDepartDate,
  onResetFilters,
}: PlannerFiltersProps) {
  const tzInfo = resolveOriginTimezone(originTimezone);
  const timezoneResolved = originTimezoneResolved ?? tzInfo.resolved;
  const clockLabel = tzInfo.label;
  const minLocalDate = getLocalDateYMD(tzInfo.timeZone);
  const offsetMismatch = getExplicitOffsetMismatch(departAtIso, {
    ...tzInfo,
    resolved: timezoneResolved,
  });

  const [expanded, setExpanded] = useState(false);
  const panelId = useId();
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const sortRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const departModeRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const activeSortIndex = ROUTE_SORT_OPTIONS.findIndex((opt) => opt.id === sortBy);
  const activeDepartModeIndex = DEPART_MODE_OPTIONS.findIndex((opt) => opt.id === departMode);

  function handleSortKeyDown(e: ReactKeyboardEvent<HTMLButtonElement>, index: number) {
    const nextIdx = resolveRovingIndex(index, ROUTE_SORT_OPTIONS.length, e.key, 'radiogroup');
    if (nextIdx === null) return;
    e.preventDefault();
    onChangeSort(ROUTE_SORT_OPTIONS[nextIdx].id);
    sortRefs.current[nextIdx]?.focus();
  }

  function handleDepartModeKeyDown(e: ReactKeyboardEvent<HTMLButtonElement>, index: number) {
    const nextIdx = resolveRovingIndex(index, DEPART_MODE_OPTIONS.length, e.key, 'radiogroup');
    if (nextIdx === null) return;
    e.preventDefault();
    onChangeDepartMode?.(DEPART_MODE_OPTIONS[nextIdx].id);
    departModeRefs.current[nextIdx]?.focus();
  }

  const activeFilterCount = computeActiveFilterCount({
    selectedModesCount: selectedModes.length,
    availableModesCount: availableModes.length,
    sortBy,
    avoidDisruptions,
  });
  const hasAnyNonDefault = activeFilterCount > 0 || departMode === 'custom';

  const departureSummary = formatDepartureSummary({
    departMode,
    departTime,
    departAtIso,
    originZoneLabel: clockLabel,
  });

  const summary = [
    selectedModes.length !== availableModes.length ? `${selectedModes.length} moda` : '',
    ROUTE_SORT_OPTIONS.find((option) => option.id === sortBy)?.label,
    departureSummary,
    avoidDisruptions ? 'Hindari gangguan' : '',
  ]
    .filter(Boolean)
    .join(' \u00b7 ');

  function closeMobileFilters() {
    setExpanded(false);
    triggerRef.current?.focus();
  }

  useEffect(() => {
    if (!expanded) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      if (document.querySelector('[role="dialog"], [role="alertdialog"]')) return;
      event.preventDefault();
      event.stopPropagation();
      setExpanded(false);
      triggerRef.current?.focus();
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [expanded]);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-expanded={expanded}
        aria-controls={panelId}
        onClick={() => setExpanded((value) => !value)}
        className="flex min-h-11 w-full items-center justify-between gap-2 rounded-control border border-border-interactive bg-card px-3 text-xs font-semibold text-foreground transition-colors hover:border-brand lg:hidden"
      >
        <span className="inline-flex shrink-0 items-center gap-1.5">
          <span>Filter &amp; Opsi</span>
          {activeFilterCount > 0 && (
            <span
              data-testid="active-filter-count"
              className="inline-flex items-center rounded-pill bg-accent-selected-bg px-2 py-0.5 font-mono text-[10.5px] font-bold tabular-nums text-accent-selected"
            >
              {activeFilterCount} aktif
            </span>
          )}
        </span>
        <span className="truncate text-right text-muted-foreground">{summary}</span>
        <span aria-hidden="true" className="shrink-0">
          {expanded ? '\u2212' : '+'}
        </span>
      </button>

      <div
        id={panelId}
        className={
          expanded
            ? 'space-y-2.5 rounded-control border border-border bg-card/70 p-2.5 lg:border-0 lg:bg-transparent lg:p-0'
            : 'hidden space-y-2.5 lg:block'
        }
      >
        {/* Grouped Transport Mode Filters (UI-02) */}
        <GroupedModeFilter
          availableModes={availableModes}
          selectedModes={selectedModes}
          modeHint={modeHint}
          onToggleMode={onToggleMode}
          onToggleModeGroup={onToggleModeGroup}
        />

        {/* Sort selector */}
        <div className="space-y-1.5">
          <div className="text-[11px] font-semibold text-label">Urutkan hasil</div>
          <div
            role="radiogroup"
            aria-label="Urutan alternatif rute"
            className="grid grid-cols-3 rounded-pill border border-border bg-subtle p-1"
          >
            {ROUTE_SORT_OPTIONS.map((opt, idx) => {
              const active = sortBy === opt.id;
              return (
                <button
                  key={opt.id}
                  ref={(el) => {
                    sortRefs.current[idx] = el;
                  }}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  tabIndex={getRovingTabIndex(idx, activeSortIndex)}
                  onClick={() => onChangeSort(opt.id)}
                  onKeyDown={(e) => handleSortKeyDown(e, idx)}
                  className={`min-h-[44px] rounded-pill px-2 text-[11.5px] font-semibold transition-colors lg:min-h-[32px] ${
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

        {/* Departure date & time selector (UI-06) */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-label">
              Waktu keberangkatan ({clockLabel})
            </span>
            <span className="font-mono text-[10.5px] font-semibold tabular-nums text-muted-foreground">
              {departMode === 'custom' ? `Jadwal: ${departureSummary}` : departureSummary}
            </span>
          </div>

          <div
            role="radiogroup"
            aria-label="Waktu keberangkatan"
            className="grid grid-cols-2 rounded-pill border border-border bg-subtle p-1"
          >
            {DEPART_MODE_OPTIONS.map((opt, idx) => {
              const active = departMode === opt.id;
              return (
                <button
                  key={opt.id}
                  ref={(el) => {
                    departModeRefs.current[idx] = el;
                  }}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  tabIndex={getRovingTabIndex(idx, activeDepartModeIndex)}
                  onClick={() => onChangeDepartMode?.(opt.id)}
                  onKeyDown={(e) => handleDepartModeKeyDown(e, idx)}
                  className={`min-h-[44px] rounded-pill px-2.5 text-[11.5px] font-semibold transition-colors lg:min-h-[32px] ${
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

          {!timezoneResolved && (
            <p role="status" className="text-[11px] text-muted-foreground">
              Zona waktu wilayah asal belum teridentifikasi; menampilkan WIB (+07:00).
            </p>
          )}

          {departMode === 'custom' && (
            <div className="space-y-1.5">
              <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                <div className="flex flex-col gap-0.5 rounded-control border border-border-interactive bg-muted px-2.5 py-1.5">
                  <label
                    htmlFor="route-depart-date"
                    className="text-[10.5px] font-semibold leading-none text-muted-foreground"
                  >
                    Tanggal
                  </label>
                  <input
                    id="route-depart-date"
                    type="date"
                    min={minLocalDate}
                    aria-label={`Tanggal keberangkatan (${clockLabel})`}
                    value={departDate || ''}
                    onChange={(e) => onChangeDepartDate?.(e.target.value, tzInfo.offset)}
                    className="min-h-[44px] w-full min-w-0 bg-transparent font-mono text-xs font-semibold tabular-nums text-foreground outline-none lg:min-h-[30px]"
                  />
                </div>

                <div className="flex flex-col gap-0.5 rounded-control border border-border-interactive bg-muted px-2.5 py-1.5">
                  <label
                    htmlFor="route-depart-time"
                    className="text-[10.5px] font-semibold leading-none text-muted-foreground"
                  >
                    Jam ({clockLabel})
                  </label>
                  <input
                    id="route-depart-time"
                    type="time"
                    aria-label={`Jam keberangkatan (${clockLabel})`}
                    value={departTime}
                    onChange={(e) => onChangeDepartTime?.(e.target.value, tzInfo.offset)}
                    className="min-h-[44px] w-full min-w-0 bg-transparent font-mono text-xs font-semibold tabular-nums text-foreground outline-none lg:min-h-[30px]"
                  />
                </div>
              </div>

              {offsetMismatch && (
                <p
                  role="status"
                  className="rounded-control border border-status-warning-fg/25 bg-status-warning-bg px-2.5 py-1.5 text-[11px] font-medium text-status-warning-fg"
                >
                  Jadwal tersimpan menggunakan {offsetMismatch.timestampZoneLabel} (
                  {offsetMismatch.timestampOffset}), sedangkan wilayah asal saat ini memakai{' '}
                  {clockLabel} ({tzInfo.offset}).
                </p>
              )}
            </div>
          )}
        </div>

        {/* Congestion-aware routing switch */}
        <div className="flex items-center justify-between gap-3 rounded-control border border-border bg-subtle px-3 py-1.5">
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
            className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-end rounded-control focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 focus-visible:ring-offset-subtle lg:min-h-[34px]"
          >
            <span
              aria-hidden="true"
              className={`relative inline-flex h-6 w-11 items-center rounded-pill border transition-colors ${
                avoidDisruptions ? 'border-brand bg-brand' : 'border-border-interactive bg-card'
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

        {/* Filter status, Reset & Mobile close footer (UI-05) */}
        <div className="flex items-center justify-between gap-2 pt-0.5">
          <span
            data-testid="filter-status-label"
            className="text-[11px] font-semibold text-muted-foreground"
          >
            {activeFilterCount > 0 ? `${activeFilterCount} filter aktif` : 'Pengaturan default'}
          </span>
          <div className="flex items-center gap-1.5">
            {onResetFilters && (
              <button
                type="button"
                disabled={!hasAnyNonDefault}
                onClick={onResetFilters}
                className="inline-flex min-h-[44px] items-center rounded-pill border border-border-interactive bg-card px-3 text-[11px] font-semibold text-foreground transition-colors hover:border-brand hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50 lg:min-h-[30px]"
              >
                Reset filter
              </button>
            )}
            <button
              type="button"
              onClick={closeMobileFilters}
              className="inline-flex min-h-[44px] items-center rounded-pill bg-brand px-3.5 text-[11.5px] font-semibold text-brand-ink transition-colors hover:bg-brand-hover lg:hidden"
            >
              Selesai
            </button>
          </div>
        </div>
      </div>
    </>
  );
}

'use client';

import type { PlannerEndpointsProps } from '../../types/components';
import StopAutocomplete from '../StopAutocomplete';

export default function PlannerEndpoints({
  activeRegionCode = null,
  regionCodes = null,
  regions,
  showRegionLabels = false,
  allStops,
  fromId,
  toId,
  isFilteredByMode,
  locatingOrigin,
  originLocationHint,
  originLocationError,
  onSelectFrom,
  onSelectTo,
  onSelectFromStop,
  onSelectToStop,
  onUseLocationAsOrigin,
  onSwap,
  onResetModes,
}: PlannerEndpointsProps) {
  return (
    <>
      <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
        <StopAutocomplete
          label="Stasiun atau halte asal"
          placeholder="Pilih stasiun/halte asal..."
          stops={allStops}
          valueId={fromId}
          onSelect={onSelectFrom}
          onSelectStop={onSelectFromStop}
          activeRegionCode={activeRegionCode}
          regionCodes={regionCodes}
          regions={regions}
          showRegionLabels={showRegionLabels}
          markerVariant="solid"
        />
        <StopAutocomplete
          label="Stasiun atau halte tujuan"
          placeholder="Pilih stasiun/halte tujuan..."
          stops={allStops}
          valueId={toId}
          onSelect={onSelectTo}
          onSelectStop={onSelectToStop}
          activeRegionCode={activeRegionCode}
          regionCodes={regionCodes}
          regions={regions}
          showRegionLabels={showRegionLabels}
          markerVariant="ring"
        />
        <button
          type="button"
          onClick={onSwap}
          disabled={!fromId && !toId}
          title={!fromId && !toId ? 'Pilih asal atau tujuan terlebih dahulu untuk menukar' : 'Tukar asal dan tujuan'}
          aria-label="Tukar asal dan tujuan"
          className="col-start-2 row-start-1 row-span-2 flex h-11 w-11 self-center items-center justify-center rounded-pill border border-border-interactive bg-card text-foreground shadow-control transition-colors hover:border-brand disabled:cursor-not-allowed disabled:opacity-45 lg:h-9 lg:w-9"
        >
          <svg
            aria-hidden="true"
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M7 16V4m0 0-3 3m3-3 3 3" />
            <path d="M17 8v12m0 0 3-3m-3 3-3-3" />
          </svg>
        </button>
      </div>

      {/* "Lokasi saya" as Origin quick button */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          disabled={locatingOrigin}
          onClick={onUseLocationAsOrigin}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-pill border border-border-interactive bg-muted px-3 text-[11.5px] font-semibold text-foreground transition-colors hover:border-brand hover:bg-card disabled:opacity-60 lg:min-h-[34px]"
        >
          <svg
            aria-hidden="true"
            width="13"
            height="13"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <circle cx="12" cy="12" r="3" />
            <path d="M12 2v3m0 14v3M2 12h3m14 0h3" />
          </svg>
          <span>{locatingOrigin ? 'Mencari titik terdekat...' : 'Lokasi saya sebagai asal'}</span>
        </button>

        {isFilteredByMode && (
          <button
            type="button"
            onClick={onResetModes}
            className="inline-flex min-h-[44px] items-center px-2 text-[11px] font-semibold text-muted-foreground underline underline-offset-2 hover:text-foreground lg:min-h-[36px]"
          >
            Semua moda
          </button>
        )}
      </div>

      {originLocationHint && (
        <p role="status" aria-live="polite" className="text-[11px] font-medium text-muted-foreground">
          {originLocationHint}
        </p>
      )}

      {originLocationError && (
        <p
          role="alert"
          className="rounded-control bg-status-danger-bg px-3 py-2 text-[11.5px] font-medium text-status-danger-fg"
        >
          {originLocationError}
        </p>
      )}
    </>
  );
}

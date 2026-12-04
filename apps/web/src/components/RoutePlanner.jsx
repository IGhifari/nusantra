'use client';

import StopAutocomplete from './StopAutocomplete';
import { ErrorState } from './StateFeedback';

const PRESET_BADGE_CLASSES = {
  lime: 'bg-accent-lime text-on-accent-lime',
  mrt: 'bg-transit-mrt text-white',
  'lrt-bekasi': 'bg-transit-lrt-bekasi text-white',
  'lrt-jakarta': 'bg-transit-lrt-jakarta text-white',
};

export default function RoutePlanner({
  allStops,
  fromId,
  toId,
  planning,
  planError,
  showPresets,
  presets,
  onSelectFrom,
  onSelectTo,
  onSwap,
  onSubmit,
  onRetry,
  onSelectPreset,
  children,
}) {
  return (
    <div className="space-y-3.5">
      <form onSubmit={onSubmit} className="space-y-2">
        <div className="relative space-y-2">
          <StopAutocomplete
            label="Stasiun atau halte asal"
            placeholder="Pilih stasiun/halte asal..."
            stops={allStops}
            valueId={fromId}
            onSelect={onSelectFrom}
            markerVariant="solid"
          />
          <StopAutocomplete
            label="Stasiun atau halte tujuan"
            placeholder="Pilih stasiun/halte tujuan..."
            stops={allStops}
            valueId={toId}
            onSelect={onSelectTo}
            markerVariant="ring"
          />
          <button
            type="button"
            onClick={onSwap}
            title="Tukar asal dan tujuan"
            aria-label="Tukar asal dan tujuan"
            className="absolute right-12 top-1/2 z-10 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-pill border border-border bg-card text-foreground shadow-control transition-colors hover:border-primary lg:h-8 lg:w-8"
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
          className="min-h-[44px] w-full rounded-control bg-primary px-4 text-[13.5px] font-semibold text-on-primary transition-opacity hover:opacity-90 disabled:opacity-60"
        >
          {planning ? 'Menghitung rute...' : 'Cari Rute Gabungan'}
        </button>
      </form>

      {planError && (
        <ErrorState
          title="Pencarian rute gagal"
          message={planError}
          onRetry={onRetry}
          retryLabel="Coba cari lagi"
        />
      )}

      {children}

      {showPresets && presets.length > 0 && (
        <div className="space-y-2 pt-1">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-label">
            Rute populer
          </div>
          {presets.map((p) => (
            <button
              key={p.label}
              type="button"
              onClick={() => onSelectPreset(p)}
              className="flex min-h-[44px] w-full items-start justify-between gap-2 rounded-control bg-muted px-3.5 py-3 text-left transition-colors hover:bg-subtle hover:ring-1 hover:ring-border"
            >
              <div className="min-w-0">
                <div className="truncate text-[13px] font-semibold tracking-tight text-foreground">
                  {p.label}
                </div>
                <div className="mt-0.5 truncate text-[11px] text-muted-foreground">{p.sub}</div>
              </div>
              <span
                className={`shrink-0 whitespace-nowrap rounded-pill px-2.5 py-0.5 text-[11px] font-bold tracking-wide ${
                  PRESET_BADGE_CLASSES[p.tone] || PRESET_BADGE_CLASSES.lime
                }`}
              >
                {p.badge}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

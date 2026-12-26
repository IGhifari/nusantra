'use client';

import { IconButton } from '../ui';

export default function MapControls({
  onOpenSearch,
  onNearby,
  onZoomIn,
  onZoomOut,
  onRecenter,
}: { onOpenSearch?: () => void; onNearby?: () => void; onZoomIn: () => void; onZoomOut: () => void; onRecenter: () => void }) {
  return (
    <>
      {/* Top-right compact search, zoom, and recenter stack (clears mobile floating header) */}
      <div className="absolute right-3 top-[64px] z-[400] flex flex-col items-end gap-1.5 lg:right-4 lg:top-4 lg:gap-2">
        {onOpenSearch && (
          <IconButton
            variant="secondary"
            onClick={onOpenSearch}
            aria-label="Cari stasiun atau halte"
            title="Cari stasiun atau halte"
          >
            <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="11" cy="11" r="7" />
              <line x1="21" y1="21" x2="16.65" y2="16.65" />
            </svg>
          </IconButton>
        )}

        <div className="flex flex-col overflow-hidden rounded-control border border-border-interactive bg-card shadow-control">
          <button
            type="button"
            onClick={onZoomIn}
            aria-label="Perbesar peta"
            title="Perbesar peta"
            className="flex h-11 w-11 items-center justify-center text-foreground transition-colors hover:bg-muted lg:h-10 lg:w-10"
          >
            <svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
              <line x1="12" y1="5" x2="12" y2="19" />
              <line x1="5" y1="12" x2="19" y2="12" />
            </svg>
          </button>
          <div className="h-px bg-border" />
          <button
            type="button"
            onClick={onZoomOut}
            aria-label="Perkecil peta"
            title="Perkecil peta"
            className="flex h-11 w-11 items-center justify-center text-foreground transition-colors hover:bg-muted lg:h-10 lg:w-10"
          >
            <svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
              <line x1="5" y1="12" x2="19" y2="12" />
            </svg>
          </button>
        </div>

        <IconButton
          variant="secondary"
          onClick={onRecenter}
          aria-label="Pusatkan peta"
          title="Pusatkan peta"
        >
          <svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
            <path d="M3 3v5h5" />
          </svg>
        </IconButton>
      </div>

      {/* Desktop-only "Lokasi saya" control (mobile uses PlannerEndpoints / ExplorePanel Terdekat to avoid duplicate buttons) */}
      <div className="hidden lg:block lg:absolute lg:bottom-[168px] lg:right-4 lg:z-[400]">
        <button
          type="button"
          onClick={onNearby || onRecenter}
          aria-label="Lokasi saya — cari stasiun atau halte terdekat"
          title="Lokasi saya"
          className="flex min-h-[44px] items-center gap-2 rounded-pill border border-border-interactive bg-card px-3.5 text-xs font-semibold text-foreground shadow-control transition-colors hover:border-brand"
        >
          <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="3" />
            <path d="M12 2v3m0 14v3M2 12h3m14 0h3" />
          </svg>
          <span>Lokasi saya</span>
        </button>
      </div>
    </>
  );
}

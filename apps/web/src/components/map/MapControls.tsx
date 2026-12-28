'use client';

import { IconButton } from '../ui';
import type { SheetSnap } from '../shell/sheetState';

interface MapControlsProps {
  sheetSnap?: SheetSnap;
  hasActiveRoute?: boolean;
  locatingNearby?: boolean;
  onOpenSearch?: () => void;
  onNearby?: () => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onRecenter: () => void;
}

export default function MapControls({
  sheetSnap = 'half',
  hasActiveRoute = false,
  locatingNearby = false,
  onOpenSearch,
  onNearby,
  onZoomIn,
  onZoomOut,
  onRecenter,
}: MapControlsProps) {
  const hideMobileControls = sheetSnap === 'full';
  const recenterLabel = hasActiveRoute ? 'Sesuaikan peta ke rute aktif' : 'Pusatkan peta';

  return (
    <>
      {/* Top-right compact search, zoom, and recenter stack (clears mobile floating header; hidden on mobile when full sheet covers map) */}
      <div
        role="group"
        aria-label="Kontrol peta"
        className={`absolute right-3 top-[calc(max(0.75rem,env(safe-area-inset-top))+52px)] z-[400] flex-col items-end gap-1.5 lg:right-4 lg:top-4 lg:flex lg:gap-2 ${
          hideMobileControls ? 'hidden' : sheetSnap === 'half' ? 'flex tc-map-half' : 'flex'
        }`}
      >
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
          aria-label={recenterLabel}
          title={recenterLabel}
        >
          {hasActiveRoute ? (
            <svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="15 3 21 3 21 9" />
              <polyline points="9 21 3 21 3 15" />
              <line x1="21" y1="3" x2="14" y2="10" />
              <line x1="3" y1="21" x2="10" y2="14" />
            </svg>
          ) : (
            <svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
              <path d="M3 3v5h5" />
            </svg>
          )}
        </IconButton>
      </div>

      {/* Desktop-only "Lokasi saya" control (mobile uses PlannerEndpoints / ExplorePanel Terdekat to avoid duplicate buttons) */}
      <div className="hidden lg:block lg:absolute lg:bottom-[168px] lg:right-4 lg:z-[400]">
        <button
          type="button"
          disabled={locatingNearby}
          onClick={onNearby || onRecenter}
          aria-label="Lokasi saya — cari stasiun atau halte terdekat"
          title="Lokasi saya"
          className="flex min-h-[44px] items-center gap-2 rounded-pill border border-border-interactive bg-card px-3.5 text-xs font-semibold text-foreground shadow-control transition-colors hover:border-brand disabled:cursor-wait disabled:opacity-60"
        >
          <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="3" />
            <path d="M12 2v3m0 14v3M2 12h3m14 0h3" />
          </svg>
          <span>{locatingNearby ? 'Mencari...' : 'Lokasi saya'}</span>
        </button>
      </div>
    </>
  );
}

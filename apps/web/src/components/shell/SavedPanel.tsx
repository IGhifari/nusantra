'use client';

import type { TransitMode } from '@transit/shared';
import type { SavedRoute } from '../../types/transit';
import { formatRupiah, getRouteModeOptions, getShortModeBadge } from '../../lib/transitMeta';
import { Badge, EmptyState } from '../ui';

interface SavedPanelProps {
  availableModes: readonly TransitMode[];
  favorites: SavedRoute[];
  history: SavedRoute[];
  temporary: boolean;
  onSelectSavedRoute: (saved: SavedRoute) => void;
  onRemoveFavorite: (key: string) => void;
  onRemoveHistoryItem: (key: string) => void;
  onClearHistory: () => void;
  onGoToRoute: () => void;
}

export function SavedPanel({
  availableModes,
  favorites,
  history,
  temporary,
  onSelectSavedRoute,
  onRemoveFavorite,
  onRemoveHistoryItem,
  onClearHistory,
  onGoToRoute,
}: SavedPanelProps) {
  const recent = history.filter((item) => !favorites.some((fav) => fav.key === item.key));
  const modeCount = getRouteModeOptions(availableModes).length;
  const hasAny = favorites.length > 0 || recent.length > 0;

  return (
    <div className="space-y-4 pt-1">
      {temporary && (
        <p role="status" className="rounded-control bg-muted px-3 py-2 text-xs text-muted-foreground">
          Perubahan favorit atau riwayat hanya berlaku di halaman ini.
        </p>
      )}

      {!hasAny ? (
        <EmptyState
          title="Belum ada rute tersimpan"
          description="Simpan rute favorit atau cari perjalanan dari tab Rute agar mudah dibuka kembali."
          actionLabel="Buka perencana rute"
          onAction={onGoToRoute}
        />
      ) : (
        <>
          {favorites.length > 0 && (
            <section aria-label="Daftar rute favorit" className="space-y-2">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-label">
                Rute favorit (<span className="font-mono tabular-nums">{favorites.length}</span>)
              </div>
              {favorites.map((fav) => (
                <div
                  key={fav.key}
                  className="flex items-center gap-1.5 rounded-control border border-border bg-muted pr-1.5 transition-colors hover:bg-subtle"
                >
                  <button
                    type="button"
                    onClick={() => onSelectSavedRoute(fav)}
                    className="flex min-h-[44px] min-w-0 flex-1 items-center justify-between gap-2 px-3.5 py-2.5 text-left"
                  >
                    <div className="min-w-0">
                      <div className="truncate text-[13px] font-semibold tracking-tight text-foreground">
                        {fav.fromName} &rarr; {fav.toName}
                      </div>
                      <div className="mt-0.5 truncate text-[11px] text-muted-foreground">
                        Rute tersimpan
                        {fav.modes && fav.modes.length < modeCount
                          ? ` · ${fav.modes.map((m) => getShortModeBadge(m)).join(', ')}`
                          : ''}
                      </div>
                    </div>
                    <Badge variant="selected">FAVORIT</Badge>
                  </button>
                  <button
                    type="button"
                    onClick={() => onRemoveFavorite(fav.key)}
                    aria-label={`Hapus rute favorit ${fav.fromName} ke ${fav.toName}`}
                    title="Hapus favorit"
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-pill text-muted-foreground hover:bg-card hover:text-destructive lg:h-9 lg:w-9"
                  >
                    <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round">
                      <line x1="18" y1="6" x2="6" y2="18" />
                      <line x1="6" y1="6" x2="18" y2="18" />
                    </svg>
                  </button>
                </div>
              ))}
            </section>
          )}

          {recent.length > 0 && (
            <section aria-label="Riwayat pencarian" className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-label">
                  Riwayat pencarian
                </span>
                <button
                  type="button"
                  onClick={onClearHistory}
                  className="inline-flex min-h-[44px] items-center px-2 text-[11px] font-semibold text-muted-foreground hover:text-foreground hover:underline lg:min-h-[32px]"
                >
                  Bersihkan
                </button>
              </div>
              {recent.map((item) => (
                <div
                  key={item.key}
                  className="flex items-center gap-1.5 rounded-control border border-border bg-muted pr-1.5 transition-colors hover:bg-subtle"
                >
                  <button
                    type="button"
                    onClick={() => onSelectSavedRoute(item)}
                    className="flex min-h-[44px] min-w-0 flex-1 items-center justify-between gap-2 px-3.5 py-2.5 text-left"
                  >
                    <div className="min-w-0">
                      <div className="truncate text-[13px] font-semibold tracking-tight text-foreground">
                        {item.fromName} &rarr; {item.toName}
                      </div>
                      <div className="mt-0.5 truncate font-mono text-[11px] tabular-nums text-muted-foreground">
                        {item.estMinutes != null
                          ? `~${item.estMinutes} mnt · ${formatRupiah(item.estFareIdr)}`
                          : 'Pencarian terakhir'}
                      </div>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => onRemoveHistoryItem(item.key)}
                    aria-label={`Hapus riwayat ${item.fromName} ke ${item.toName}`}
                    title="Hapus riwayat"
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-pill text-muted-foreground hover:bg-card hover:text-destructive lg:h-9 lg:w-9"
                  >
                    <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round">
                      <line x1="18" y1="6" x2="6" y2="18" />
                      <line x1="6" y1="6" x2="18" y2="18" />
                    </svg>
                  </button>
                </div>
              ))}
            </section>
          )}
        </>
      )}
    </div>
  );
}

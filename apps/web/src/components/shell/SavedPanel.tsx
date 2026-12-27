'use client';

import { useState } from 'react';
import type { TransitMode } from '@transit/shared';
import type { SavedRoute } from '../../types/transit';
import { getRouteModeOptions } from '../../lib/transitMeta';
import {
  summarizeHistoryMetadata,
  summarizeSavedRoutePreferences,
} from '../../lib/personalizationPresentation';
import { Badge, ConfirmActionDialog, EmptyState } from '../ui';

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
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [statusFeedback, setStatusFeedback] = useState('');

  const recent = history.filter((item) => !favorites.some((fav) => fav.key === item.key));
  const modeCount = getRouteModeOptions(availableModes).length;
  const hasAny = favorites.length > 0 || recent.length > 0;

  function handleConfirmClearHistory() {
    onClearHistory();
    setConfirmClearOpen(false);
    setStatusFeedback('Riwayat pencarian dibersihkan. Rute favorit dan setelan tetap aman.');
  }

  return (
    <div className="space-y-4 pt-1">
      {temporary && (
        <p role="status" className="rounded-control border border-status-warning-fg/25 bg-status-warning-bg px-3 py-2 text-xs font-medium text-status-warning-fg">
          Perubahan favorit atau riwayat hanya berlaku di halaman ini.
        </p>
      )}

      {statusFeedback && (
        <p role="status" className="rounded-control border border-border bg-subtle px-3 py-2 text-xs font-medium text-foreground">
          {statusFeedback}
        </p>
      )}

      {!hasAny ? (
        <EmptyState
          title="Belum ada rute tersimpan"
          description="Simpan perjalanan favorit atau cari rute dari tab Rute. Data disimpan lokal di perangkat ini tanpa akun."
          actionLabel="Buka perencana rute"
          onAction={onGoToRoute}
        />
      ) : (
        <>
          {favorites.length > 0 && (
            <section aria-labelledby="saved-favorites-heading" className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h2
                  id="saved-favorites-heading"
                  className="text-[11px] font-semibold uppercase tracking-wider text-label"
                >
                  Rute favorit (<span className="font-mono tabular-nums">{favorites.length}</span>)
                </h2>
                <span className="text-[11px] text-muted-foreground">
                  Dicari ulang saat dibuka
                </span>
              </div>

              <ul className="space-y-2">
                {favorites.map((fav) => {
                  const summary = summarizeSavedRoutePreferences(fav, modeCount);
                  return (
                    <li
                      key={fav.key}
                      className="flex items-start gap-1.5 rounded-control border border-border-interactive bg-card p-1.5 shadow-control transition-colors hover:border-brand"
                    >
                      <button
                        type="button"
                        onClick={() => onSelectSavedRoute(fav)}
                        className="flex min-h-[44px] min-w-0 flex-1 flex-col gap-1.5 rounded-control px-2.5 py-2 text-left transition-colors hover:bg-subtle"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <span className="text-[11px] font-semibold text-accent-selected">
                            Rute tersimpan
                          </span>
                          <Badge variant="selected">FAVORIT</Badge>
                        </div>

                        <div className="flex min-w-0 items-start gap-2">
                          <span
                            aria-hidden="true"
                            className="mt-1 flex shrink-0 flex-col items-center gap-0.5"
                          >
                            <span className="h-2 w-2 rounded-full bg-brand" />
                            <span className="h-3 w-px bg-border-interactive" />
                            <span className="h-2 w-2 rounded-full border-2 border-brand bg-card" />
                          </span>
                          <div className="min-w-0 flex-1 space-y-0.5">
                            <div className="break-words text-[13px] font-bold leading-snug tracking-tight text-foreground">
                              {fav.fromName || `ID ${fav.fromId}`}
                            </div>
                            <div className="break-words text-[13px] font-semibold leading-snug tracking-tight text-foreground">
                              {fav.toName || `ID ${fav.toId}`}
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                          {summary.tags.map((tag) => (
                            <span
                              key={tag}
                              className="rounded-pill border border-border bg-subtle px-2 py-0.5 text-[10.5px] font-semibold text-muted-foreground"
                            >
                              {tag}
                            </span>
                          ))}
                          <span className="text-[10.5px] text-muted-foreground">
                            Jadwal saat dibuka
                          </span>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          onRemoveFavorite(fav.key);
                          setStatusFeedback(`Favorit ${fav.fromName} ke ${fav.toName} dihapus.`);
                        }}
                        aria-label={`Hapus rute favorit ${fav.fromName} ke ${fav.toName}`}
                        title="Hapus favorit"
                        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-pill border border-transparent text-muted-foreground transition-colors hover:border-border-interactive hover:bg-muted hover:text-destructive lg:h-9 lg:w-9"
                      >
                        <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round">
                          <line x1="18" y1="6" x2="6" y2="18" />
                          <line x1="6" y1="6" x2="18" y2="18" />
                        </svg>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          {recent.length > 0 && (
            <section aria-labelledby="saved-history-heading" className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h2
                  id="saved-history-heading"
                  className="text-[11px] font-semibold uppercase tracking-wider text-label"
                >
                  Riwayat pencarian (<span className="font-mono tabular-nums">{recent.length}</span>)
                </h2>
                <button
                  type="button"
                  onClick={() => setConfirmClearOpen(true)}
                  className="inline-flex min-h-[44px] items-center rounded-pill border border-border-interactive bg-card px-3 text-[11px] font-semibold text-foreground transition-colors hover:border-brand hover:bg-subtle lg:min-h-[34px]"
                >
                  Bersihkan
                </button>
              </div>

              <ul className="space-y-2">
                {recent.map((item) => {
                  const historyMeta = summarizeHistoryMetadata(item);
                  const summary = summarizeSavedRoutePreferences(item, modeCount);
                  return (
                    <li
                      key={item.key}
                      className="flex items-start gap-1.5 rounded-control border border-border bg-muted p-1.5 transition-colors hover:border-border-interactive hover:bg-subtle"
                    >
                      <button
                        type="button"
                        onClick={() => onSelectSavedRoute(item)}
                        className="flex min-h-[44px] min-w-0 flex-1 flex-col gap-1 rounded-control px-2.5 py-2 text-left"
                      >
                        <div className="break-words text-[13px] font-semibold leading-snug tracking-tight text-foreground">
                          {item.fromName || `ID ${item.fromId}`} &rarr; {item.toName || `ID ${item.toId}`}
                        </div>
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-[11px] tabular-nums text-muted-foreground">
                          <span>{historyMeta}</span>
                          {summary.modesSummary && (
                            <span className="font-sans text-[10.5px] font-medium">
                              · {summary.modesSummary}
                            </span>
                          )}
                          {summary.avoidDisruptions && (
                            <span className="font-sans text-[10.5px] font-medium">
                              · Hindari gangguan
                            </span>
                          )}
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onRemoveHistoryItem(item.key);
                          setStatusFeedback(`Riwayat ${item.fromName} ke ${item.toName} dihapus.`);
                        }}
                        aria-label={`Hapus riwayat ${item.fromName} ke ${item.toName}`}
                        title="Hapus riwayat"
                        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-pill border border-transparent text-muted-foreground transition-colors hover:border-border-interactive hover:bg-card hover:text-destructive lg:h-9 lg:w-9"
                      >
                        <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round">
                          <line x1="18" y1="6" x2="6" y2="18" />
                          <line x1="6" y1="6" x2="18" y2="18" />
                        </svg>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
        </>
      )}

      <ConfirmActionDialog
        isOpen={confirmClearOpen}
        title="Hapus semua riwayat pencarian?"
        description="Hanya daftar riwayat pencarian lokal di perangkat ini yang dihapus. Rute favorit, preferensi rute, tema, dan ID perangkat komunitas tetap dipertahankan."
        confirmLabel="Ya, hapus riwayat"
        onConfirm={handleConfirmClearHistory}
        onCancel={() => setConfirmClearOpen(false)}
      />
    </div>
  );
}

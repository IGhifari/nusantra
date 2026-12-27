'use client';

import { lookup } from '@transit/shared';
import type { PlannerQuickPicksProps } from '../../types/components';
import { formatRupiah, getRouteModeOptions, getShortModeBadge } from '../../lib/transitMeta';

const PRESET_BADGE_CLASSES = {
  'kapal-feri': 'bg-transit-kapal-feri text-white',
  lime: 'bg-brand text-brand-ink',
  mrt: 'bg-transit-mrt text-white',
  'lrt-bekasi': 'bg-transit-lrt-bekasi text-white',
  'lrt-jakarta': 'bg-transit-lrt-jakarta text-white',
  'bus-bodetabek': 'bg-transit-bus-bodetabek text-white',
  'ka-lokal': 'bg-transit-ka-lokal text-white',
  mjt: 'bg-transit-mjt text-white',
  tmb: 'bg-transit-tmb text-white',
  whoosh: 'bg-transit-whoosh text-white',
  'trans-cirebon': 'bg-transit-trans-cirebon text-white',
  damri: 'bg-transit-damri text-white',
  'krl-diy': 'bg-transit-krl-diy text-white',
  'ka-yia': 'bg-transit-ka-yia text-white',
  'trans-jogja': 'bg-transit-trans-jogja text-white',
  'trans-semarang': 'bg-transit-trans-semarang text-white',
  'trans-jateng': 'bg-transit-trans-jateng text-white',
  'batik-solo-trans': 'bg-transit-batik-solo-trans text-white',
  'trans-banyumas': 'bg-transit-trans-banyumas text-white',
  'suroboyo-bus': 'bg-transit-suroboyo-bus text-white',
  'trans-jatim': 'bg-transit-trans-jatim text-white',
  tmd: 'bg-transit-tmd text-white',
  sarbagita: 'bg-transit-sarbagita text-white',
};

export default function PlannerQuickPicks({
  availableModes,
  presets,
  favorites = [],
  history = [],
  onSelectPreset,
  onSelectSavedRoute,
  onRemoveFavorite,
  onRemoveHistoryItem,
  onClearHistory,
}: PlannerQuickPicksProps) {
  const recent = history.filter(item => !favorites.some(fav => fav.key === item.key));
  const modeCount = getRouteModeOptions(availableModes).length;

  return (
    <div className="space-y-4 pt-1">
      {favorites.length > 0 && (
        <div className="space-y-2">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-label">
            Rute favorit (<span className="font-mono tabular-nums">{favorites.length}</span>)
          </div>
          {favorites.map((fav) => (
            <div
              key={fav.key}
              className="flex items-center gap-1.5 rounded-control border border-border bg-muted pr-1.5 transition-colors hover:border-border-interactive hover:bg-subtle"
            >
              <button
                type="button"
                onClick={() => onSelectSavedRoute(fav)}
                className="flex min-h-[44px] min-w-0 flex-1 items-center justify-between gap-2 px-3.5 py-2.5 text-left"
              >
                <div className="min-w-0">
                  <div className="break-words text-[13px] font-semibold leading-snug tracking-tight text-foreground">
                    {fav.fromName} &rarr; {fav.toName}
                  </div>
                  <div className="mt-0.5 truncate text-[11px] text-muted-foreground">
                    Rute tersimpan
                    {fav.modes && fav.modes.length < modeCount
                      ? ` · ${fav.modes.map((m) => getShortModeBadge(m)).join(', ')}`
                      : ''}
                  </div>
                </div>
                <span className="shrink-0 rounded-pill bg-accent-selected-bg px-2 py-0.5 font-mono text-[10.5px] font-bold tracking-wider text-accent-selected">
                  FAVORIT
                </span>
              </button>
              <button
                type="button"
                onClick={() => onRemoveFavorite(fav.key)}
                aria-label={`Hapus rute favorit ${fav.fromName} ke ${fav.toName}`}
                title="Hapus favorit"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-pill text-muted-foreground hover:bg-card hover:text-destructive lg:h-9 lg:w-9"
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
                >
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </button>
            </div>
          ))}
        </div>
      )}

      {recent.length > 0 && (
        <div className="space-y-2">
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
              className="flex items-center gap-1.5 rounded-control border border-border bg-muted pr-1.5 transition-colors hover:border-border-interactive hover:bg-subtle"
            >
              <button
                type="button"
                onClick={() => onSelectSavedRoute(item)}
                className="flex min-h-[44px] min-w-0 flex-1 items-center justify-between gap-2 px-3.5 py-2.5 text-left"
              >
                <div className="min-w-0">
                  <div className="break-words text-[13px] font-semibold leading-snug tracking-tight text-foreground">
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
                <svg
                  aria-hidden="true"
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.1"
                  strokeLinecap="round"
                >
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </button>
            </div>
          ))}
        </div>
      )}

      {presets.length > 0 && (
        <div className="space-y-2">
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
                className={`shrink-0 whitespace-nowrap rounded-pill px-2.5 py-0.5 font-mono text-[10.5px] font-bold tracking-wide tabular-nums ${
                  lookup(PRESET_BADGE_CLASSES, p.tone) || PRESET_BADGE_CLASSES.lime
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

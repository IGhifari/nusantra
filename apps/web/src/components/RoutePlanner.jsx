'use client';

import StopAutocomplete from './StopAutocomplete';
import { ErrorState } from './StateFeedback';
import { ROUTE_SORT_OPTIONS } from '../hooks/useRoutePlan';
import { formatRupiah, getRouteModeOptions, getShortModeBadge } from '../lib/transitMeta';

const PRESET_BADGE_CLASSES = {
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
};

export default function RoutePlanner({
  availableModes,
  activeRegionCode = null,
  regionCodes = null,
  showRegionLabels = false,
  allStops,
  fromId,
  toId,
  selectedModes,
  isFilteredByMode,
  modeHint,
  sortBy,
  departMode = 'now',
  departTime = '08:00',
  avoidDisruptions = false,
  planning,
  planError,
  locatingOrigin,
  originLocationHint,
  originLocationError,
  showPresets,
  presets,
  favorites = [],
  history = [],
  onSelectFrom,
  onSelectTo,
  onUseLocationAsOrigin,
  onSwap,
  onToggleMode,
  onResetModes,
  onChangeSort,
  onToggleAvoidDisruptions,
  onChangeDepartMode,
  onChangeDepartTime,
  onSubmit,
  onRetry,
  onSelectPreset,
  onSelectSavedRoute,
  onRemoveFavorite,
  onRemoveHistoryItem,
  onClearHistory,
  children,
}) {
  const modeOptions = getRouteModeOptions(availableModes);
  const useFlexModes =
    modeOptions.length > 4 &&
    modeOptions.length !== 6 &&
    modeOptions.length !== 8 &&
    modeOptions.length !== 9;
  const modeGridClass =
    modeOptions.length === 6 || modeOptions.length === 9
      ? 'grid grid-cols-3 gap-1.5'
      : modeOptions.length === 8
        ? 'grid grid-cols-4 gap-1.5'
        : useFlexModes
          ? 'flex flex-wrap gap-1.5'
          : modeOptions.length <= 2 || modeOptions.length === 4
            ? 'grid grid-cols-2 gap-1.5'
            : 'grid grid-cols-3 gap-1.5';

  return (
    <div className="space-y-3.5">
      <form onSubmit={onSubmit} className="space-y-2.5">
        <div className="relative space-y-2">
          <StopAutocomplete
            label="Stasiun atau halte asal"
            placeholder="Pilih stasiun/halte asal..."
            stops={allStops}
            valueId={fromId}
            onSelect={onSelectFrom}
            activeRegionCode={activeRegionCode}
            regionCodes={regionCodes}
            showRegionLabels={showRegionLabels}
            markerVariant="solid"
          />
          <StopAutocomplete
            label="Stasiun atau halte tujuan"
            placeholder="Pilih stasiun/halte tujuan..."
            stops={allStops}
            valueId={toId}
            onSelect={onSelectTo}
            activeRegionCode={activeRegionCode}
            regionCodes={regionCodes}
            showRegionLabels={showRegionLabels}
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

        {/* "Lokasi saya" as Origin quick button */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            disabled={locatingOrigin}
            onClick={onUseLocationAsOrigin}
            aria-label="Gunakan lokasi saya saat ini sebagai titik asal"
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-pill border border-border bg-muted px-3 text-[11.5px] font-semibold text-foreground transition-colors hover:border-primary hover:bg-card disabled:opacity-60 lg:min-h-[34px]"
          >
            <svg aria-hidden="true" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="3" />
              <path d="M12 2v3m0 14v3M2 12h3m14 0h3" />
            </svg>
            <span>{locatingOrigin ? 'Mencari titik terdekat...' : 'Lokasi saya sebagai asal'}</span>
          </button>

          {isFilteredByMode && (
            <button
              type="button"
              onClick={onResetModes}
              className="min-h-[36px] text-[11px] font-semibold text-muted-foreground underline underline-offset-2 hover:text-foreground"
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
          <p role="alert" className="rounded-control bg-status-danger-bg px-3 py-2 text-[11.5px] font-medium text-status-danger-fg">
            {originLocationError}
          </p>
        )}

        {/* Mode filters */}
        <div className="space-y-1.5">
          <div className="text-[11px] font-semibold text-label">Filter moda</div>
          <div
            role="group"
            aria-label="Filter moda transportasi rute"
            className={modeGridClass}
          >
            {modeOptions.map((opt) => {
              const active = selectedModes.includes(opt.id);
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onToggleMode(opt.id)}
                  className={`min-h-[44px] rounded-control border font-bold transition-colors lg:min-h-[34px] ${
                    modeOptions.length === 3 || modeOptions.length === 8 || modeOptions.length === 9
                      ? 'px-1.5 text-[11px] leading-tight'
                      : 'px-2.5 text-[11.5px]'
                  } ${
                    useFlexModes ? 'flex-1 whitespace-nowrap' : ''
                  } ${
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

        {/* Departure time selector (Berangkat sekarang / Pilih jam WIB) */}
        <div className="space-y-1.5">
          <div className="text-[11px] font-semibold text-label">Waktu keberangkatan (WIB)</div>
          <div
            role="radiogroup"
            aria-label="Waktu keberangkatan"
            className="grid grid-cols-2 rounded-pill border border-border bg-subtle p-1"
          >
            {[
              { id: 'now', label: 'Berangkat sekarang' },
              { id: 'custom', label: 'Pilih jam' },
            ].map((opt) => {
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
                Jam (WIB)
              </label>
              <input
                id="route-depart-time"
                type="time"
                aria-label="Jam keberangkatan (WIB)"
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
                avoidDisruptions
                  ? 'border-brand bg-brand'
                  : 'border-border bg-card'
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

        <button
          type="submit"
          disabled={planning}
          className="min-h-[44px] w-full rounded-control bg-brand px-4 text-[13.5px] font-semibold text-brand-ink transition-colors hover:bg-brand-hover disabled:opacity-60"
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

      {/* Saved Favorites, Recent History, and Popular Presets when no active result */}
      {showPresets && (
        <div className="space-y-4 pt-1">
          {favorites.length > 0 && (
            <div className="space-y-2">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-label">
                Rute favorit (<span className="font-mono tabular-nums">{favorites.length}</span>)
              </div>
              {favorites.map((fav) => (
                <div
                  key={fav.key}
                  className="flex items-center gap-1.5 rounded-control bg-muted pr-1.5 transition-colors hover:bg-subtle hover:ring-1 hover:ring-border"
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
                        {fav.modes && fav.modes.length < modeOptions.length
                          ? ` · ${fav.modes.map((m) => getShortModeBadge(m)).join(', ')}`
                          : ''}
                      </div>
                    </div>
                    <span className="shrink-0 rounded-pill bg-brand px-2 py-0.5 font-mono text-[10.5px] font-bold tracking-wider text-brand-ink">
                      FAVORIT
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onRemoveFavorite(fav.key)}
                    aria-label={`Hapus rute favorit ${fav.fromName} ke ${fav.toName}`}
                    title="Hapus favorit"
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-pill text-muted-foreground hover:bg-card hover:text-destructive"
                  >
                    <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round">
                      <line x1="18" y1="6" x2="6" y2="18" />
                      <line x1="6" y1="6" x2="18" y2="18" />
                    </svg>
                  </button>
                </div>
              ))}
            </div>
          )}

          {history.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-label">
                  Riwayat pencarian
                </span>
                <button
                  type="button"
                  onClick={onClearHistory}
                  className="text-[11px] font-semibold text-muted-foreground hover:text-foreground hover:underline"
                >
                  Bersihkan
                </button>
              </div>
              {history.map((item) => (
                <div
                  key={item.key}
                  className="flex items-center gap-1.5 rounded-control bg-muted pr-1.5 transition-colors hover:bg-subtle hover:ring-1 hover:ring-border"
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
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-pill text-muted-foreground hover:bg-card hover:text-destructive"
                  >
                    <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round">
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
      )}
    </div>
  );
}

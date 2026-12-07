'use client';

import RouteTimeline from './RouteTimeline';
import { EmptyState, SkeletonCardList } from './StateFeedback';

export default function RouteResults({
  planning,
  planResult,
  selectedRouteIdx,
  sortBy,
  isFilteredByMode,
  isCurrentFavorite,
  shareFeedback,
  onSelectRoute,
  onResetPlan,
  onResetModes,
  onApplySuggestedTime,
  onToggleFavorite,
  onShareRoute,
  onReportStop,
}) {
  if (planning) {
    return <SkeletonCardList count={3} />;
  }

  if (!planResult) return null;

  return (
    <div className="space-y-2.5">
      {/* Quick actions: Favorite & Share Link */}
      {planResult.routes.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-mono text-[11px] font-bold uppercase tracking-wider tabular-nums text-label">
              {planResult.routes.length} alternatif ditemukan
            </span>
            {planResult.depart_time_wib && (
              <span className="rounded-pill border border-border bg-subtle px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-foreground">
                {planResult.depart_time_wib} WIB
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onToggleFavorite}
              aria-pressed={isCurrentFavorite}
              aria-label={isCurrentFavorite ? 'Hapus dari rute favorit' : 'Simpan ke rute favorit'}
              className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-pill border px-3 text-[11.5px] font-semibold transition-colors lg:min-h-[34px] ${
                isCurrentFavorite
                  ? 'border-brand bg-brand text-brand-ink'
                  : 'border-border bg-card text-foreground hover:border-brand'
              }`}
            >
              <svg
                aria-hidden="true"
                width="13"
                height="13"
                viewBox="0 0 24 24"
                fill={isCurrentFavorite ? 'currentColor' : 'none'}
                stroke="currentColor"
                strokeWidth="2.1"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
              </svg>
              <span>{isCurrentFavorite ? 'Tersimpan' : 'Favorit'}</span>
            </button>

            <button
              type="button"
              onClick={onShareRoute}
              aria-label="Salin tautan rute untuk dibagikan"
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-pill border border-border bg-card px-3 text-[11.5px] font-semibold text-foreground transition-colors hover:border-brand lg:min-h-[34px]"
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
                <circle cx="18" cy="5" r="3" />
                <circle cx="6" cy="12" r="3" />
                <circle cx="18" cy="19" r="3" />
                <line x1="8.59" y1="13.51" x2="15.42" y2="17.49" />
                <line x1="15.41" y1="6.51" x2="8.59" y2="10.49" />
              </svg>
              <span>Bagikan</span>
            </button>
          </div>
        </div>
      )}

      {shareFeedback && (
        <p
          role="status"
          aria-live="polite"
          className="rounded-control bg-status-success-bg px-3 py-2 text-xs font-semibold text-status-success-fg"
        >
          {shareFeedback}
        </p>
      )}

      {planResult.routes.length === 0 ? (
        <EmptyState
          title={
            planResult.service_notice
              ? 'Belum ada layanan beroperasi'
              : isFilteredByMode
                ? 'Rute tidak ditemukan untuk moda terpilih'
                : 'Rute tidak ditemukan'
          }
          description={
            planResult.service_notice
              ? planResult.service_notice
              : isFilteredByMode
                ? 'Kombinasi moda yang dipilih belum menghubungkan dua titik ini. Aktifkan semua moda untuk melihat jalur alternatif.'
                : 'Belum ada jalur langsung atau transit yang menghubungkan dua titik ini. Coba pilih stasiun atau halte terdekat di koridor utama.'
          }
          actionLabel={
            planResult.service_notice && planResult.next_service_at && onApplySuggestedTime
              ? `Coba jam ${planResult.next_service_at} WIB`
              : isFilteredByMode
                ? 'Aktifkan semua moda'
                : 'Reset pilihan'
          }
          onAction={
            planResult.service_notice && planResult.next_service_at && onApplySuggestedTime
              ? () => onApplySuggestedTime(planResult.next_service_at)
              : isFilteredByMode
                ? onResetModes
                : onResetPlan
          }
        />
      ) : (
        planResult.routes.map((route, idx) => (
          <RouteTimeline
            key={idx}
            route={route}
            index={idx}
            origin={planResult.origin}
            destination={planResult.destination}
            sortBy={sortBy}
            isSelected={idx === selectedRouteIdx}
            onSelect={() => onSelectRoute(idx)}
            onReportStop={onReportStop}
          />
        ))
      )}
      <p className="pt-1 text-[11px] leading-relaxed text-label">
        {planResult.assumptions}
      </p>
    </div>
  );
}

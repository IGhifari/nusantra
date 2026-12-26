'use client';
import type { DisruptedStop } from '../types/transit';


import type { RouteResultsProps } from '../types/components';
import type { RoutePlan } from '../types/transit';


import RouteTimeline from './RouteTimeline';
import { EmptyState, SkeletonCardList } from './StateFeedback';
import { extractDepartIsoDate, extractDepartTimeHHMM, isValidDepartIso, isValidTimeHHMM } from '../lib/routePlanHelpers';

export function resolveSuggestedRetry(planResult: RoutePlan): { value: string; label: string } | null {
  if (!planResult.service_notice) return null;
  const zone = planResult.depart_zone_label || 'WIB';
  const rawIso = planResult.next_service_depart_at;
  if (rawIso !== undefined && rawIso !== null) {
    if (!isValidDepartIso(rawIso)) return null;
    const clean = rawIso.trim();
    const suggestedDate = extractDepartIsoDate(clean);
    const suggestedHHMM = extractDepartTimeHHMM(clean);
    if (!suggestedDate || !suggestedHHMM) return null;
    const requestedDate = extractDepartIsoDate(planResult.depart_at);
    const sameDay = Boolean(requestedDate && suggestedDate === requestedDate);
    const label = sameDay || !requestedDate
      ? `Coba jam ${suggestedHHMM} ${zone}`
      : `Coba jam ${suggestedHHMM} ${zone} (${suggestedDate})`;
    return { value: sameDay ? suggestedHHMM : clean, label };
  }
  if (isValidTimeHHMM(planResult.next_service_at)) {
    // Older cached payload without date: only offer retry when unambiguously same-day.
    if (/\b\d{4}-\d{2}-\d{2}\b|\bbesok\b/i.test(planResult.service_notice)) return null;
    const clean = planResult.next_service_at.trim();
    return { value: clean, label: `Coba jam ${clean} ${zone}` };
  }
  return null;
}

function formatStopNameList(stops: DisruptedStop[]) {
  if (!Array.isArray(stops) || stops.length === 0) return '';
  return stops.map((s) => s.stop_name).filter(Boolean).join(', ');
}

function getDisruptionCategoryPhrase(stops: DisruptedStop[]) {
  if (!Array.isArray(stops) || stops.length === 0) return 'gangguan';
  const hasDisruption = stops.some((s) => s.category === 'disruption');
  const hasCrowding = stops.some((s) => s.category === 'crowding');
  if (hasDisruption && hasCrowding) return 'gangguan/kepadatan';
  if (hasCrowding) return 'kepadatan';
  return 'gangguan';
}

function DisruptionAvoidanceBanner({ planResult, selectedRouteIdx }: { planResult: RoutePlan; selectedRouteIdx: number }) {
  const topDa = planResult?.disruption_avoidance;
  if (!topDa?.enabled) return null;

  const activeRoute = planResult.routes?.[selectedRouteIdx];
  const routeDa = activeRoute?.disruption_avoidance;
  const avoidedStops = routeDa?.avoided_stops ?? topDa.avoided_stops ?? [];
  const affectedStops = routeDa?.affected_stops ?? topDa.affected_stops_on_route ?? [];

  if (affectedStops.length > 0) {
    const affectedNames = formatStopNameList(affectedStops);
    const avoidedNames = formatStopNameList(avoidedStops);
    return (
      <div
        role="status"
        aria-live="polite"
        data-testid="disruption-avoidance-banner"
        className="space-y-1 rounded-control border border-border bg-status-warning-bg px-3 py-2 text-[11.5px] font-medium text-status-warning-fg"
      >
        <div className="flex items-start gap-1.5">
          <svg
            aria-hidden="true"
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.3"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="mt-0.5 shrink-0"
          >
            <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z" />
            <line x1="12" y1="9" x2="12" y2="13" />
            <line x1="12" y1="17" x2="12.01" y2="17" />
          </svg>
          <span>Tetap melewati {affectedNames} (tidak ada jalur alternatif)</span>
        </div>
        {avoidedNames && (
          <p className="pl-5 text-[11px]">
            Menghindari {getDisruptionCategoryPhrase(avoidedStops)} di {avoidedNames}.
          </p>
        )}
      </div>
    );
  }

  if (avoidedStops.length > 0) {
    const avoidedNames = formatStopNameList(avoidedStops);
    return (
      <div
        role="status"
        aria-live="polite"
        data-testid="disruption-avoidance-banner"
        className="flex items-start gap-1.5 rounded-control border border-border bg-status-success-bg px-3 py-2 text-[11.5px] font-semibold text-status-success-fg"
      >
        <svg
          aria-hidden="true"
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="mt-0.5 shrink-0"
        >
          <polyline points="20 6 9 17 4 12" />
        </svg>
        <span>
          Menghindari {getDisruptionCategoryPhrase(avoidedStops)} di {avoidedNames}
        </span>
      </div>
    );
  }

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="disruption-avoidance-banner"
      className="flex items-start gap-1.5 rounded-control border border-border bg-subtle px-3 py-2 text-[11.5px] font-medium text-foreground"
    >
      <svg
        aria-hidden="true"
        width="14"
        height="14"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="mt-0.5 shrink-0"
      >
        <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
        <polyline points="9 12 11 14 15 10" />
      </svg>
      <span>Mode hindari gangguan aktif · Jalur ini bebas gangguan terlaporkan</span>
    </div>
  );
}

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
}: RouteResultsProps) {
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
            <h2 id="route-results-heading" tabIndex={-1} aria-live="polite" className="scroll-mt-3 font-mono text-[11px] font-bold uppercase tracking-wider tabular-nums text-label">
              {planResult.routes.length} alternatif ditemukan
            </h2>
            {planResult.depart_time_wib && (
              <span className="rounded-pill border border-border bg-subtle px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-foreground">
                {planResult.depart_time_wib} {planResult.depart_zone_label || 'WIB'}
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
                  : 'border-border-interactive bg-card text-foreground hover:border-brand'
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
              aria-label="Bagikan tautan rute"
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-pill border border-border-interactive bg-card px-3 text-[11.5px] font-semibold text-foreground transition-colors hover:border-brand lg:min-h-[34px]"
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

      {planResult.routes.length > 0 && (
        <DisruptionAvoidanceBanner
          planResult={planResult}
          selectedRouteIdx={selectedRouteIdx}
        />
      )}

      {planResult.routes.length === 0 ? (() => {
        const retry = onApplySuggestedTime ? resolveSuggestedRetry(planResult) : null;
        return (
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
              retry
                ? retry.label
                : isFilteredByMode
                  ? 'Aktifkan semua moda'
                  : 'Reset pilihan'
            }
            onAction={
              retry
                ? () => onApplySuggestedTime!(retry.value)
                : isFilteredByMode
                  ? onResetModes
                  : onResetPlan
            }
          />
        );
      })() : (
        planResult.routes.map((route, idx) => (
          <RouteTimeline
            key={JSON.stringify(route.legs.map(leg => [
              leg.from_stop.id, leg.to_stop.id,
              leg.type === 'ride' ? [leg.route_id, leg.direction_id, leg.trip_code] : 'walk',
            ]))}
            route={route}
            routes={planResult.routes}
            index={idx}
            origin={planResult.origin}
            destination={planResult.destination}
            departAt={planResult.depart_at}
            departTimeLocal={planResult.depart_time_wib}
            departZoneLabel={planResult.depart_zone_label}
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

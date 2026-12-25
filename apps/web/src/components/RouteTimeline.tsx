'use client';

import type { MouseEvent as ReactMouseEvent } from 'react';
import { useState } from 'react';
import type { Stop, LegStop, PlannedRoute } from '../types/transit';
import { buildModeChain, getModeAccent } from '../lib/transitMeta';
import {
  DepartureStationSignage,
  resolveLegColor,
  RouteHeaderSummary,
  UnselectedRouteCard,
} from './timeline/RouteSummaryCard';
import RouteFarePanel from './timeline/RouteFarePanel';
import TransferLegRow from './timeline/TransferLegRow';
import RideLegRow from './timeline/RideLegRow';

export default function RouteTimeline({
  route,
  index,
  origin,
  destination,
  sortBy = 'fastest',
  isSelected,
  onSelect,
  onReportStop,
}: {
  route: PlannedRoute;
  index: number;
  origin: Stop;
  destination: Stop;
  sortBy?: string;
  isSelected: boolean;
  onSelect: () => void;
  onReportStop: (stop: LegStop) => void;
}) {
  const [detailsOpen, setDetailsOpen] = useState(true);
  const [expandedLegs, setExpandedLegs] = useState<Record<number, boolean>>({});

  const firstStop = origin || route.legs?.[0]?.from_stop;
  const lastStop = destination || route.legs?.[route.legs.length - 1]?.to_stop;
  const routeTitle =
    firstStop && lastStop ? `${firstStop.name} → ${lastStop.name}` : `Alternatif ${index + 1}`;
  const modeChain = buildModeChain(route.legs);

  const topLabel =
    sortBy === 'cheapest'
      ? 'TERMURAH'
      : sortBy === 'fewest_transfers'
        ? route.transfer_count === 0
          ? 'LANGSUNG'
          : 'MINIM TRANSIT'
        : 'TERCEPAT';

  const badgeLabel =
    index === 0
      ? topLabel
      : route.transfer_count === 0
        ? 'LANGSUNG'
        : `${route.transfer_count} TRANSIT`;
  const badgeClass =
    index === 0
      ? 'bg-brand text-brand-ink'
      : 'border border-border bg-card text-foreground';

  function toggleLeg(legIdx: number, e: ReactMouseEvent) {
    e.stopPropagation();
    setExpandedLegs((prev) => ({ ...prev, [legIdx]: !prev[legIdx] }));
  }

  if (!isSelected) {
    return (
      <UnselectedRouteCard
        route={route}
        routeTitle={routeTitle}
        modeChain={modeChain}
        badgeLabel={badgeLabel}
        badgeClass={badgeClass}
        onSelect={onSelect}
      />
    );
  }

  return (
    <article
      aria-label={`Rute aktif: ${routeTitle}`}
      className="rounded-card border-[1.5px] border-brand bg-card p-4 shadow-control"
    >
      <RouteHeaderSummary
        index={index}
        routeTitle={routeTitle}
        modeChain={modeChain}
        badgeLabel={badgeLabel}
        badgeClass={badgeClass}
        legs={route.legs}
      />

      <RouteFarePanel route={route} />

      <DepartureStationSignage firstStop={firstStop} lastStop={lastStop} />

      {/* Collapsible vertical wayfinding timeline toggle */}
      <button
        type="button"
        aria-expanded={detailsOpen}
        onClick={() => setDetailsOpen((v) => !v)}
        className="mt-3 flex min-h-[44px] w-full items-center justify-between border-t border-border pt-2.5 text-left text-[12px] font-semibold text-muted-foreground transition-colors hover:text-foreground lg:min-h-[36px]"
      >
        <span>Detail perjalanan &amp; perhentian</span>
        <svg
          aria-hidden="true"
          width="15"
          height="15"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={`transition-transform duration-200 motion-reduce:transition-none ${
            detailsOpen ? 'rotate-180' : ''
          }`}
        >
          <polyline points="6 9 12 15 18 9" />
        </svg>
      </button>

      {/* Vertical Wayfinding Timeline */}
      {detailsOpen && (
        <div className="mt-2.5 space-y-3.5 border-t border-border pt-3.5">
          {route.legs.map((leg, legIdx) => {
            const isWalk = leg.type === 'transfer';
            const legColor = isWalk ? undefined : resolveLegColor(leg);
            const legAccent = getModeAccent(leg.mode) || legColor;

            return (
              <div key={legIdx} className="relative pl-6">
                {/* Vertical wayfinding spine */}
                <span
                  aria-hidden="true"
                  className="absolute bottom-2 left-[6px] top-2.5 w-[3px] rounded-full"
                  style={{
                    backgroundColor: isWalk ? 'transparent' : legAccent,
                    borderLeft: isWalk ? '2px dashed var(--ink-muted)' : undefined,
                  }}
                />
                {/* Boarding / walk node ring */}
                <span
                  aria-hidden="true"
                  className={`absolute left-[1px] top-1.5 h-3.5 w-3.5 rounded-pill border-[2.5px] bg-card ${
                    isWalk ? 'border-muted-foreground' : ''
                  }`}
                  style={!isWalk ? { borderColor: legAccent } : undefined}
                />

                {isWalk ? (
                  <TransferLegRow
                    leg={leg}
                    onReportStop={route.legs[legIdx + 1]?.type === 'ride' &&
                      route.legs[legIdx + 1].from_stop.id === leg.to_stop.id ? undefined : onReportStop}
                  />
                ) : (
                  <RideLegRow
                    leg={leg}
                    legColor={legColor}
                    legAccent={legAccent}
                    isExpanded={Boolean(expandedLegs[legIdx])}
                    onToggleExpanded={(e) => toggleLeg(legIdx, e)}
                    onReportStop={onReportStop}
                  />
                )}
              </div>
            );
          })}
        </div>
      )}
    </article>
  );
}

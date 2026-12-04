'use client';

import RouteTimeline from './RouteTimeline';
import { EmptyState, SkeletonCardList } from './StateFeedback';

export default function RouteResults({
  planning,
  planResult,
  selectedRouteIdx,
  onSelectRoute,
  onResetPlan,
}) {
  if (planning) {
    return <SkeletonCardList count={3} />;
  }

  if (!planResult) return null;

  return (
    <div className="space-y-2.5">
      {planResult.routes.length === 0 ? (
        <EmptyState
          title="Rute tidak ditemukan"
          description="Belum ada jalur langsung atau transit yang menghubungkan dua titik ini. Coba pilih stasiun atau halte terdekat di koridor utama."
          actionLabel="Reset pilihan"
          onAction={onResetPlan}
        />
      ) : (
        planResult.routes.map((route, idx) => (
          <RouteTimeline
            key={idx}
            route={route}
            index={idx}
            origin={planResult.origin}
            destination={planResult.destination}
            isSelected={idx === selectedRouteIdx}
            onSelect={() => onSelectRoute(idx)}
          />
        ))
      )}
      <p className="pt-1 text-[11px] leading-relaxed text-label">
        {planResult.assumptions}
      </p>
    </div>
  );
}

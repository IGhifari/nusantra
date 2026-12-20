'use client';

import type { RoutePlannerProps } from '../types/components';
import { ErrorState } from './StateFeedback';

export default function RoutePlanner({
  planning,
  planError,
  onSubmit,
  onRetry,
  endpoints,
  filters,
  quickPicks,
  children,
}: RoutePlannerProps) {
  return (
    <div className="space-y-3.5">
      <form onSubmit={onSubmit} className="space-y-2.5">
        {endpoints}
        {filters}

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

      {quickPicks}
    </div>
  );
}

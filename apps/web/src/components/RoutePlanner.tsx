'use client';

import type { RoutePlannerProps } from '../types/components';
import { ErrorState } from './StateFeedback';
import { Button } from './ui';

export default function RoutePlanner({
  planning,
  planError,
  onSubmit,
  onRetry,
  endpoints,
  filters,
  coverage,
  quickPicks,
  children,
}: RoutePlannerProps) {
  return (
    <div className="space-y-3">
      <form onSubmit={onSubmit} className="space-y-2.5">
        {endpoints}
        {filters}

        <Button type="submit" variant="primary" fullWidth loading={planning}>
          {planning ? 'Menghitung rute...' : 'Cari Rute Gabungan'}
        </Button>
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

      {coverage}

      {quickPicks}
    </div>
  );
}

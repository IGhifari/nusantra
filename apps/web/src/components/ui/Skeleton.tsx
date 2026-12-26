'use client';

import type { HTMLAttributes } from 'react';

export function Skeleton({ className = '', ...rest }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      aria-hidden="true"
      className={`animate-pulse rounded bg-border motion-reduce:animate-none ${className}`.trim()}
      {...rest}
    />
  );
}

export function SkeletonCardList({ count = 4 }: { count?: number }) {
  return (
    <div role="status" aria-busy="true" aria-label="Sedang memuat data" className="space-y-2.5">
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="rounded-control bg-muted p-3.5"
        >
          <div className="flex items-center justify-between gap-3">
            <Skeleton className="h-3.5 w-2/3" />
            <Skeleton className="h-5 w-16 rounded-pill" />
          </div>
          <Skeleton className="mt-2 h-3 w-1/2" />
        </div>
      ))}
    </div>
  );
}

export function SkeletonStopDetail() {
  return (
    <div role="status" aria-busy="true" aria-label="Sedang memuat detail stasiun" className="space-y-4">
      {[1, 2, 3].map((n) => (
        <div
          key={n}
          className="rounded-card border border-border bg-card p-5 shadow-float"
        >
          <Skeleton className="h-4 w-24 bg-muted" />
          <Skeleton className="mt-3 h-7 w-1/2 bg-muted" />
          <Skeleton className="mt-2 h-3 w-2/3 bg-muted" />
        </div>
      ))}
    </div>
  );
}

'use client';

import { Button, EmptyState, SkeletonCardList, SkeletonStopDetail, StatusBanner } from './ui';

export { EmptyState, SkeletonCardList, SkeletonStopDetail };

export function ErrorState({
  title = 'Terjadi kesalahan',
  message,
  onRetry,
  retryLabel = 'Coba Lagi',
}: {
  title?: string;
  message?: string;
  onRetry?: () => void;
  retryLabel?: string;
}) {
  return (
    <StatusBanner
      tone="danger"
      role="alert"
      icon={
        <svg
          aria-hidden="true"
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <circle cx="12" cy="12" r="10" />
          <line x1="12" y1="8" x2="12" y2="12" />
          <line x1="12" y1="16" x2="12.01" y2="16" />
        </svg>
      }
    >
      <p className="text-xs font-bold">{title}</p>
      {message && <p className="mt-0.5 text-xs leading-relaxed opacity-95">{message}</p>}
      {onRetry && (
        <Button
          variant="ghost"
          size="sm"
          pill
          onClick={onRetry}
          className="mt-2.5 border border-current text-current hover:bg-transparent hover:opacity-80"
        >
          {retryLabel}
        </Button>
      )}
    </StatusBanner>
  );
}

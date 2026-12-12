'use client';


export function SkeletonCardList({ count = 4 }: { count?: number }) {
  return (
    <div role="status" aria-busy="true" aria-label="Sedang memuat data" className="space-y-2.5">
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="animate-pulse rounded-control bg-muted p-3.5 motion-reduce:animate-none"
        >
          <div className="flex items-center justify-between gap-3">
            <div className="h-3.5 w-2/3 rounded bg-border" />
            <div className="h-5 w-16 rounded-pill bg-border" />
          </div>
          <div className="mt-2 h-3 w-1/2 rounded bg-border" />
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
          className="animate-pulse rounded-card border border-border bg-card p-5 shadow-float motion-reduce:animate-none"
        >
          <div className="h-4 w-24 rounded bg-muted" />
          <div className="mt-3 h-7 w-1/2 rounded bg-muted" />
          <div className="mt-2 h-3 w-2/3 rounded bg-muted" />
        </div>
      ))}
    </div>
  );
}

export function EmptyState({ title, description, actionLabel, onAction }: { title: string; description?: string; actionLabel?: string; onAction?: () => void }) {
  return (
    <div className="rounded-control border border-dashed border-border bg-muted px-4 py-6 text-center">
      <p className="text-[13px] font-semibold text-foreground">{title}</p>
      {description && (
        <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{description}</p>
      )}
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="mt-3 inline-flex min-h-[44px] items-center justify-center rounded-pill bg-primary px-4 text-xs font-semibold text-on-primary transition-opacity hover:opacity-90 lg:min-h-[36px]"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}

export function ErrorState({ title = 'Terjadi kesalahan', message, onRetry, retryLabel = 'Coba Lagi' }: { title?: string; message?: string; onRetry?: () => void; retryLabel?: string }) {
  return (
    <div
      role="alert"
      className="rounded-control border border-destructive/30 bg-status-danger-bg px-4 py-3.5 text-status-danger-fg"
    >
      <div className="flex items-start gap-2.5">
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
          className="mt-0.5 shrink-0"
        >
          <circle cx="12" cy="12" r="10" />
          <line x1="12" y1="8" x2="12" y2="12" />
          <line x1="12" y1="16" x2="12.01" y2="16" />
        </svg>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-bold">{title}</p>
          {message && <p className="mt-0.5 text-xs leading-relaxed opacity-95">{message}</p>}
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="mt-2.5 inline-flex min-h-[44px] items-center rounded-pill border border-current px-3.5 text-xs font-semibold transition-opacity hover:opacity-80 lg:min-h-[36px]"
            >
              {retryLabel}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

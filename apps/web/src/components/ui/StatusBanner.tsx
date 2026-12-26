'use client';

import type { HTMLAttributes, ReactNode } from 'react';

export type StatusBannerTone = 'info' | 'warning' | 'danger' | 'success' | 'neutral';

export interface StatusBannerProps extends HTMLAttributes<HTMLDivElement> {
  tone?: StatusBannerTone;
  compact?: boolean;
  icon?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
}

const TONE_CLASSES: Record<StatusBannerTone, string> = {
  info: 'border-info/30 bg-info-bg text-info',
  warning: 'border-status-warning-fg/25 bg-status-warning-bg text-status-warning-fg',
  danger: 'border-destructive/30 bg-status-danger-bg text-status-danger-fg',
  success: 'border-status-success-fg/25 bg-status-success-bg text-status-success-fg',
  neutral: 'border-border bg-muted text-foreground',
};

export function StatusBanner({
  tone = 'info',
  compact = false,
  icon,
  actions,
  role,
  className = '',
  children,
  ...rest
}: StatusBannerProps) {
  const resolvedRole = role ?? (tone === 'danger' ? 'alert' : 'status');
  return (
    <div
      role={resolvedRole}
      aria-live={resolvedRole === 'status' ? 'polite' : undefined}
      className={`flex items-start justify-between gap-2.5 text-xs ${
        compact ? 'border-b px-4 py-2.5' : 'rounded-control border px-4 py-3.5'
      } ${TONE_CLASSES[tone]} ${className}`.trim()}
      {...rest}
    >
      <div className="flex min-w-0 flex-1 items-start gap-2.5">
        {icon && <span className="mt-0.5 shrink-0">{icon}</span>}
        <div className="min-w-0 flex-1">{children}</div>
      </div>
      {actions && <div className="flex shrink-0 items-center gap-1.5">{actions}</div>}
    </div>
  );
}

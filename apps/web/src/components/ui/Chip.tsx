'use client';

import type { ButtonHTMLAttributes, HTMLAttributes, ReactNode } from 'react';
import { forwardRef } from 'react';

export interface ChipProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  selected?: boolean;
  tone?: 'selected' | 'brand';
  children: ReactNode;
}

export const Chip = forwardRef<HTMLButtonElement, ChipProps>(function Chip(
  {
    selected = false,
    tone = 'selected',
    type = 'button',
    className = '',
    children,
    ...rest
  },
  ref
) {
  const activeClass =
    tone === 'brand'
      ? 'border-brand bg-brand text-brand-ink font-bold'
      : 'border-accent-selected bg-accent-selected-bg text-accent-selected font-bold';
  const inactiveClass =
    'border-border-interactive bg-card text-foreground font-semibold hover:border-brand hover:bg-muted';

  return (
    <button
      ref={ref}
      type={type}
      aria-pressed={selected}
      className={`inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-pill border px-3 py-1 text-[11.5px] transition-colors duration-fast ease-transit disabled:cursor-not-allowed disabled:opacity-60 lg:min-h-[36px] ${
        selected ? activeClass : inactiveClass
      } ${className}`.trim()}
      {...rest}
    >
      {children}
    </button>
  );
});

export type BadgeVariant =
  | 'neutral'
  | 'selected'
  | 'info'
  | 'violet'
  | 'success'
  | 'warning'
  | 'danger';

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant;
  children: ReactNode;
}

const BADGE_CLASSES: Record<BadgeVariant, string> = {
  neutral: 'border-border bg-card text-muted-foreground',
  selected: 'border-accent-selected/30 bg-accent-selected-bg text-accent-selected',
  info: 'border-info/30 bg-info-bg text-info',
  violet: 'border-violet/30 bg-violet-bg text-violet',
  success: 'border-status-success-fg/20 bg-status-success-bg text-status-success-fg',
  warning: 'border-status-warning-fg/25 bg-status-warning-bg text-status-warning-fg',
  danger: 'border-destructive/30 bg-status-danger-bg text-status-danger-fg',
};

export function Badge({
  variant = 'neutral',
  className = '',
  children,
  ...rest
}: BadgeProps) {
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-pill border px-2.5 py-0.5 text-[11px] font-bold tracking-wide ${BADGE_CLASSES[variant]} ${className}`.trim()}
      {...rest}
    >
      {children}
    </span>
  );
}

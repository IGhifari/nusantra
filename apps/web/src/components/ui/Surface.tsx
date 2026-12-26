'use client';

import type { HTMLAttributes, ReactNode } from 'react';

export type SurfaceVariant = 'default' | 'subtle' | 'floating' | 'interactive';
export type SurfacePadding = 'none' | 'sm' | 'md';

export interface SurfaceProps extends HTMLAttributes<HTMLElement> {
  as?: 'div' | 'section' | 'article';
  variant?: SurfaceVariant;
  padding?: SurfacePadding;
  children: ReactNode;
}

const SURFACE_CLASSES: Record<SurfaceVariant, string> = {
  default: 'rounded-card border border-border bg-card text-card-foreground',
  subtle: 'rounded-control border border-border bg-muted text-foreground',
  floating: 'rounded-card border border-border bg-card text-card-foreground shadow-float',
  interactive:
    'rounded-control border border-border-interactive bg-card text-card-foreground shadow-control transition-colors duration-fast ease-transit hover:border-brand',
};

const PADDING_CLASSES: Record<SurfacePadding, string> = {
  none: '',
  sm: 'p-3.5',
  md: 'p-5',
};

export function Surface({
  as = 'div',
  variant = 'default',
  padding = 'md',
  className = '',
  children,
  ...rest
}: SurfaceProps) {
  const classes = `${SURFACE_CLASSES[variant]} ${PADDING_CLASSES[padding]} ${className}`.trim();
  if (as === 'section') {
    return (
      <section className={classes} {...rest}>
        {children}
      </section>
    );
  }
  if (as === 'article') {
    return (
      <article className={classes} {...rest}>
        {children}
      </article>
    );
  }
  return (
    <div className={classes} {...rest}>
      {children}
    </div>
  );
}

export const Card = Surface;

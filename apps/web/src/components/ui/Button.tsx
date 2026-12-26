'use client';

import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { forwardRef } from 'react';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'destructive';
export type ButtonSize = 'sm' | 'md';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  pill?: boolean;
  fullWidth?: boolean;
  loading?: boolean;
  children: ReactNode;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'border border-transparent bg-brand text-brand-ink hover:bg-brand-hover',
  secondary:
    'border border-border-interactive bg-card text-foreground hover:border-brand hover:bg-muted',
  ghost:
    'border border-transparent bg-transparent text-foreground hover:bg-muted',
  destructive:
    'border border-transparent bg-destructive text-on-destructive hover:opacity-90',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'min-h-[44px] px-3.5 text-xs lg:min-h-[36px]',
  md: 'min-h-[44px] px-4 text-[13.5px]',
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    variant = 'primary',
    size = 'md',
    pill = false,
    fullWidth = false,
    loading = false,
    disabled,
    type = 'button',
    className = '',
    children,
    ...rest
  },
  ref
) {
  const isDisabled = Boolean(disabled || loading);
  return (
    <button
      ref={ref}
      type={type}
      disabled={isDisabled}
      aria-busy={loading || undefined}
      className={`inline-flex items-center justify-center gap-1.5 font-semibold transition-colors duration-fast ease-transit disabled:cursor-not-allowed disabled:opacity-60 ${
        pill ? 'rounded-pill' : 'rounded-control'
      } ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${fullWidth ? 'w-full' : ''} ${className}`.trim()}
      {...rest}
    >
      {children}
    </button>
  );
});

export type IconButtonVariant = 'secondary' | 'ghost' | 'primary';

export interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  'aria-label': string;
  variant?: IconButtonVariant;
  pill?: boolean;
  children: ReactNode;
}

const ICON_VARIANT_CLASSES: Record<IconButtonVariant, string> = {
  secondary:
    'border border-border-interactive bg-card text-foreground shadow-control hover:border-brand hover:bg-muted',
  ghost:
    'border border-transparent bg-transparent text-muted-foreground hover:bg-muted hover:text-foreground',
  primary:
    'border border-transparent bg-brand text-brand-ink hover:bg-brand-hover',
};

export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  {
    variant = 'secondary',
    pill = false,
    type = 'button',
    className = '',
    children,
    ...rest
  },
  ref
) {
  return (
    <button
      ref={ref}
      type={type}
      className={`inline-flex h-11 w-11 shrink-0 items-center justify-center transition-colors duration-fast ease-transit disabled:cursor-not-allowed disabled:opacity-60 lg:h-10 lg:w-10 ${
        pill ? 'rounded-pill' : 'rounded-control'
      } ${ICON_VARIANT_CLASSES[variant]} ${className}`.trim()}
      {...rest}
    >
      {children}
    </button>
  );
});

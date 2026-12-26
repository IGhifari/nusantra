'use client';

import type { InputHTMLAttributes } from 'react';
import { forwardRef, useId } from 'react';

export interface TextFieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  hint?: string;
  error?: string;
  containerClassName?: string;
}

export const TextField = forwardRef<HTMLInputElement, TextFieldProps>(function TextField(
  {
    id,
    label,
    hint,
    error,
    containerClassName = '',
    className = '',
    'aria-describedby': ariaDescribedBy,
    ...rest
  },
  ref
) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const hintId = hint ? `${inputId}-hint` : undefined;
  const errorId = error ? `${inputId}-error` : undefined;
  const describedBy = [ariaDescribedBy, errorId, hintId].filter(Boolean).join(' ') || undefined;

  const inputEl = (
    <input
      ref={ref}
      id={inputId}
      aria-invalid={error ? true : rest['aria-invalid']}
      aria-describedby={describedBy}
      className={`min-h-[44px] w-full rounded-control border bg-card px-3.5 text-[13.5px] text-foreground outline-none transition-colors duration-fast ease-transit placeholder:text-label focus:border-brand disabled:cursor-not-allowed disabled:opacity-60 ${
        error ? 'border-destructive' : 'border-border-interactive'
      } ${className}`.trim()}
      {...rest}
    />
  );

  if (!label && !hint && !error) {
    return inputEl;
  }

  return (
    <div className={`space-y-1 ${containerClassName}`.trim()}>
      {label && (
        <label htmlFor={inputId} className="block text-xs font-semibold text-foreground">
          {label}
        </label>
      )}
      {inputEl}
      {error && (
        <p id={errorId} role="alert" className="text-xs font-medium text-status-danger-fg">
          {error}
        </p>
      )}
      {hint && !error && (
        <p id={hintId} className="text-xs text-muted-foreground">
          {hint}
        </p>
      )}
    </div>
  );
});

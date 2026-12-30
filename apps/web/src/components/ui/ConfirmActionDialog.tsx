'use client';

import type { ReactNode } from 'react';
import { useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useFocusTrap } from '../../hooks/useFocusTrap';

export interface ConfirmActionDialogProps {
  isOpen: boolean;
  title: ReactNode;
  description: ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  tone?: 'destructive' | 'primary';
  busy?: boolean;
  icon?: ReactNode;
  maxWidth?: 'sm' | 'md';
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmActionDialog({
  isOpen,
  title,
  description,
  confirmLabel,
  cancelLabel = 'Batal',
  tone = 'destructive',
  busy = false,
  icon,
  maxWidth = 'sm',
  onConfirm,
  onCancel,
}: ConfirmActionDialogProps) {
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const titleId = useId();
  const descId = useId();

  useFocusTrap(dialogRef, isOpen, () => {
    if (!busy) onCancel();
  });

  if (!isOpen || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[650] flex items-end justify-center bg-black/50 p-3 pb-[max(1rem,env(safe-area-inset-bottom))] backdrop-blur-[1px] sm:items-center sm:p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !busy) onCancel();
      }}
    >
      <div
        ref={dialogRef}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descId}
        tabIndex={-1}
        className={`w-full ${maxWidth === 'md' ? 'max-w-md' : 'max-w-sm'} rounded-card border border-border-interactive bg-card p-5 shadow-float outline-none`}
      >
        <div className={icon ? 'flex items-start gap-3' : undefined}>
          {icon}
          <div className={icon ? 'min-w-0 flex-1' : undefined}>
            <h2 id={titleId} className="text-base font-bold tracking-tight text-foreground">
              {title}
            </h2>
            <p id={descId} className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
              {description}
            </p>
          </div>
        </div>

        <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            className="min-h-[44px] flex-1 rounded-pill border border-border-interactive bg-card px-4 text-xs font-semibold text-foreground transition-colors hover:border-brand hover:bg-subtle disabled:cursor-not-allowed disabled:opacity-50 lg:min-h-[40px]"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            disabled={busy}
            aria-busy={busy}
            onClick={onConfirm}
            className={`min-h-[44px] flex-1 rounded-pill px-4 text-xs font-semibold transition-opacity hover:opacity-90 disabled:opacity-50 lg:min-h-[40px] ${
              busy ? 'disabled:cursor-wait' : 'disabled:cursor-not-allowed'
            } ${
              tone === 'destructive'
                ? 'bg-destructive text-on-destructive'
                : 'bg-primary text-on-primary'
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

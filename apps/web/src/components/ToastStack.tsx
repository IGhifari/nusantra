'use client';

import type { ToastStackProps } from '../types/components';


import { useEffect, useState } from 'react';

export default function ToastStack({ toast, onDismiss }: ToastStackProps) {
  const [remainingSec, setRemainingSec] = useState(0);

  useEffect(() => {
    if (!toast?.undoExpiresAt) {
      setRemainingSec(0);
      return;
    }
    const update = () => {
      const left = Math.max(0, Math.ceil((toast.undoExpiresAt! - Date.now()) / 1000));
      setRemainingSec(left);
    };
    update();
    const timer = setInterval(update, 1000);
    return () => clearInterval(timer);
  }, [toast?.id, toast?.undoExpiresAt]);

  if (!toast) return null;

  const toneClass =
    toast.tone === 'error'
      ? 'border-destructive/40 bg-status-danger-bg text-status-danger-fg'
      : toast.tone === 'success'
        ? 'border-primary/20 bg-status-success-bg text-status-success-fg'
        : 'border-border bg-card text-foreground';

  return (
    <div
      aria-live="polite"
      aria-atomic="true"
      className="pointer-events-none fixed inset-x-4 bottom-[calc(64px+env(safe-area-inset-bottom))] z-[600] flex justify-center lg:bottom-4 lg:left-auto lg:right-4 lg:max-w-sm"
    >
      <div
        role={toast.tone === 'error' ? 'alert' : 'status'}
        className={`pointer-events-auto flex w-full items-center justify-between gap-3 rounded-card border px-4 py-3 text-xs font-semibold shadow-float ${toneClass}`}
      >
        <div className="min-w-0 flex-1">
          <p className="leading-snug">{toast.message}</p>
          {toast.subtext && (
            <p className="mt-0.5 text-[11px] font-normal opacity-90">{toast.subtext}</p>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          {toast.onUndo && remainingSec > 0 && (
            <button
              type="button"
              onClick={toast.onUndo}
              disabled={toast.undoBusy}
              className="min-h-[44px] rounded-pill bg-primary px-3 text-[11px] font-bold text-on-primary transition-opacity hover:opacity-90 disabled:opacity-50 lg:min-h-[36px]"
            >
              {toast.undoBusy ? 'Membatalkan...' : `Batalkan (${remainingSec} dtk)`}
            </button>
          )}
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Tutup notifikasi"
            className="flex h-11 w-11 items-center justify-center rounded-pill border border-current/20 opacity-80 transition-opacity hover:opacity-100 lg:h-8 lg:w-8"
          >
            <svg aria-hidden="true" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>
      </div>
    </div>
  );
}

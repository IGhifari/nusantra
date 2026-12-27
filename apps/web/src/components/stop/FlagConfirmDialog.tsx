'use client';

import { useRef } from 'react';
import { useFocusTrap } from '../../hooks/useFocusTrap';

export default function FlagConfirmDialog({
  isOpen,
  busy = false,
  onConfirm,
  onCancel,
}: {
  isOpen: boolean;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const dialogRef = useRef<HTMLDivElement | null>(null);
  useFocusTrap(dialogRef, isOpen, () => {
    if (!busy) onCancel?.();
  });

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[650] flex items-center justify-center bg-black/50 p-4 backdrop-blur-[1px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !busy) onCancel?.();
      }}
    >
      <div
        ref={dialogRef}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="flag-dialog-title"
        aria-describedby="flag-dialog-desc"
        tabIndex={-1}
        className="w-full max-w-md rounded-card border border-border-interactive bg-card p-5 shadow-float outline-none"
      >
        <div className="flex items-start gap-3">
          <span
            aria-hidden="true"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-pill bg-status-danger-bg text-status-danger-fg"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z" />
              <line x1="4" y1="22" x2="4" y2="15" />
            </svg>
          </span>
          <div className="min-w-0 flex-1">
            <h2 id="flag-dialog-title" className="text-base font-bold tracking-tight text-foreground">
              Laporkan penyalahgunaan?
            </h2>
            <p id="flag-dialog-desc" className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
              Aksi ini menandai laporan komunitas sebagai spam, tidak pantas, atau informasi palsu untuk ditinjau moderator. Jika kondisi di stasiun/halte hanya sudah membaik, gunakan tombol <strong>&ldquo;Sudah normal&rdquo;</strong>.
            </p>
          </div>
        </div>

        <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            className="min-h-[44px] rounded-pill border border-border-interactive bg-card px-4 text-xs font-semibold text-foreground transition-colors hover:border-brand disabled:opacity-50 lg:min-h-[38px]"
          >
            Batal
          </button>
          <button
            type="button"
            disabled={busy}
            aria-busy={busy}
            onClick={onConfirm}
            className="min-h-[44px] rounded-pill bg-destructive px-4 text-xs font-semibold text-on-destructive transition-opacity hover:opacity-90 disabled:cursor-wait disabled:opacity-60 lg:min-h-[38px]"
          >
            {busy ? 'Mengirim...' : 'Ya, laporkan penyalahgunaan'}
          </button>
        </div>
      </div>
    </div>
  );
}

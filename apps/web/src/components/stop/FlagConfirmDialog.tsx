'use client';

import { ConfirmActionDialog } from '../ui';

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
  return (
    <ConfirmActionDialog
      isOpen={isOpen}
      busy={busy}
      maxWidth="md"
      tone="destructive"
      icon={
        <span
          aria-hidden="true"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-pill bg-status-danger-bg text-status-danger-fg"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z" />
            <line x1="4" y1="22" x2="4" y2="15" />
          </svg>
        </span>
      }
      title="Laporkan penyalahgunaan?"
      description={
        <>
          Aksi ini menandai laporan komunitas sebagai spam, tidak pantas, atau informasi palsu untuk ditinjau moderator. Jika kondisi di stasiun/halte hanya sudah membaik, gunakan tombol <strong>&ldquo;Sudah normal&rdquo;</strong>.
        </>
      }
      confirmLabel={busy ? 'Mengirim...' : 'Ya, laporkan penyalahgunaan'}
      onConfirm={onConfirm}
      onCancel={onCancel}
    />
  );
}

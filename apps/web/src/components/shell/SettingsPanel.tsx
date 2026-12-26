'use client';

import Link from 'next/link';
import ThemeToggle from '../ThemeToggle';
import { Surface } from '../ui';

interface SettingsPanelProps {
  reportedCount: number;
  onOpenReportedStops: () => void;
}

export function SettingsPanel({ reportedCount, onOpenReportedStops }: SettingsPanelProps) {
  return (
    <div className="space-y-3.5 pt-1">
      <Surface variant="subtle" padding="sm" className="space-y-2.5">
        <div>
          <h2 className="text-[13px] font-bold text-foreground">Tampilan</h2>
          <p className="mt-0.5 text-[11.5px] text-muted-foreground">
            Pilih tema terang, gelap, atau ikuti sistem perangkat.
          </p>
        </div>
        <ThemeToggle variant="segmented" />
      </Surface>

      <Surface variant="subtle" padding="sm" className="space-y-2">
        <h2 className="text-[13px] font-bold text-foreground">Informasi &amp; Komunitas</h2>
        <div className="flex flex-col gap-2">
          <button
            type="button"
            onClick={onOpenReportedStops}
            className="flex min-h-[44px] w-full items-center justify-between gap-2 rounded-control border border-border-interactive bg-card px-3.5 py-2 text-left text-xs font-semibold text-foreground transition-colors hover:border-brand hover:bg-muted"
          >
            <span>Lihat halte dengan laporan live</span>
            <span className="rounded-pill bg-muted px-2 py-0.5 font-mono text-[11px] font-bold tabular-nums text-foreground">
              {reportedCount}
            </span>
          </button>

          <Link
            href="/tentang"
            className="flex min-h-[44px] w-full items-center justify-between gap-2 rounded-control border border-border-interactive bg-card px-3.5 py-2 text-xs font-semibold text-foreground transition-colors hover:border-brand hover:bg-muted"
          >
            <span>Tentang dan Data</span>
            <span aria-hidden="true" className="text-muted-foreground">&rarr;</span>
          </Link>

          <Link
            href="/admin"
            className="flex min-h-[44px] w-full items-center justify-between gap-2 rounded-control border border-border-interactive bg-card px-3.5 py-2 text-xs font-semibold text-foreground transition-colors hover:border-brand hover:bg-muted"
          >
            <span>Panel Moderasi Admin</span>
            <span aria-hidden="true" className="text-muted-foreground">&rarr;</span>
          </Link>
        </div>
      </Surface>
    </div>
  );
}

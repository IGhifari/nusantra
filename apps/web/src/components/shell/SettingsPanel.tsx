'use client';

import type { KeyboardEvent as ReactKeyboardEvent } from 'react';
import { useRef, useState } from 'react';
import Link from 'next/link';
import ThemeToggle from '../ThemeToggle';
import { useTheme } from '../../hooks/useTheme';
import { ROUTE_SORT_OPTIONS } from '../../lib/routePlanHelpers';
import { getRovingTabIndex, resolveRovingIndex } from '../../lib/rovingFocus';
import {
  arePlannerDefaultsCustomized,
  describeThemeMode,
  type PlannerDefaultsState,
} from '../../lib/personalizationPresentation';
import { ConfirmActionDialog, Surface } from '../ui';

interface SettingsPanelProps {
  reportedCount: number;
  favoritesCount: number;
  historyCount: number;
  storageTemporary?: boolean;
  savedDefaults: PlannerDefaultsState;
  onUpdateDefaultPreference: (patch: Partial<PlannerDefaultsState>) => boolean;
  onResetDefaultPreferences: () => boolean;
  onClearHistory: () => void;
  onOpenReportedStops: () => void;
}

type PendingConfirm = 'history' | 'preferences' | null;

export function SettingsPanel({
  reportedCount,
  favoritesCount,
  historyCount,
  storageTemporary = false,
  savedDefaults,
  onUpdateDefaultPreference,
  onResetDefaultPreferences,
  onClearHistory,
  onOpenReportedStops,
}: SettingsPanelProps) {
  const { mode } = useTheme();
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirm>(null);
  const [feedback, setFeedback] = useState('');
  const sortRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const activeSortIndex = ROUTE_SORT_OPTIONS.findIndex((opt) => opt.id === savedDefaults.sortBy);

  const prefsCustomized = arePlannerDefaultsCustomized(savedDefaults);

  function handleSortKeyDown(e: ReactKeyboardEvent<HTMLButtonElement>, index: number) {
    const nextIdx = resolveRovingIndex(index, ROUTE_SORT_OPTIONS.length, e.key, 'radiogroup');
    if (nextIdx === null) return;
    e.preventDefault();
    handleSelectDefaultSort(ROUTE_SORT_OPTIONS[nextIdx].id);
    sortRefs.current[nextIdx]?.focus();
  }

  function handleSelectDefaultSort(sortId: string) {
    const persisted = onUpdateDefaultPreference({ sortBy: sortId });
    setFeedback(
      persisted
        ? 'Preferensi prioritas rute diperbarui untuk pencarian berikutnya.'
        : 'Preferensi berlaku sementara di sesi ini karena penyimpanan lokal tidak tersedia.'
    );
  }

  function handleToggleDefaultAvoid() {
    const next = !savedDefaults.avoidDisruptions;
    const persisted = onUpdateDefaultPreference({ avoidDisruptions: next });
    setFeedback(
      persisted
        ? next
          ? 'Hindari gangguan diaktifkan sebagai default pencarian berikutnya.'
          : 'Hindari gangguan dinonaktifkan sebagai default pencarian berikutnya.'
        : 'Preferensi berlaku sementara di sesi ini karena penyimpanan lokal tidak tersedia.'
    );
  }

  function handleConfirmAction() {
    if (pendingConfirm === 'history') {
      onClearHistory();
      setPendingConfirm(null);
      setFeedback('Riwayat pencarian lokal dihapus. Favorit, preferensi, dan ID komunitas tetap aman.');
      return;
    }
    if (pendingConfirm === 'preferences') {
      const ok = onResetDefaultPreferences();
      setPendingConfirm(null);
      setFeedback(
        ok
          ? 'Preferensi perjalanan dikembalikan ke bawaan (Tercepat, hindari gangguan nonaktif).'
          : 'Preferensi dikembalikan ke bawaan untuk sesi ini.'
      );
    }
  }

  return (
    <div className="space-y-3.5 pt-1">
      {feedback && (
        <p
          role="status"
          className="rounded-control border border-border bg-subtle px-3 py-2 text-xs font-medium text-foreground"
        >
          {feedback}
        </p>
      )}

      {storageTemporary && (
        <p
          role="status"
          className="rounded-control border border-status-warning-fg/25 bg-status-warning-bg px-3 py-2 text-xs font-medium text-status-warning-fg"
        >
          Penyimpanan lokal terbatas — perubahan hanya berlaku di halaman ini.
        </p>
      )}

      {/* 1. Tampilan */}
      <Surface variant="subtle" padding="sm" className="space-y-2.5">
        <div className="flex items-baseline justify-between gap-2">
          <div>
            <h2 className="text-[13px] font-bold text-foreground">Tampilan</h2>
            <p className="mt-0.5 text-[11.5px] text-muted-foreground">
              Pilih tema terang, gelap, atau ikuti sistem perangkat.
            </p>
          </div>
          <span className="shrink-0 text-[11px] font-semibold text-label">
            {describeThemeMode(mode)}
          </span>
        </div>
        <ThemeToggle variant="segmented" />
      </Surface>

      {/* 2. Preferensi Perjalanan */}
      <Surface variant="subtle" padding="sm" className="space-y-3">
        <div>
          <h2 className="text-[13px] font-bold text-foreground">Preferensi perjalanan</h2>
          <p className="mt-0.5 text-[11.5px] leading-relaxed text-muted-foreground">
            Default untuk pencarian berikutnya. Tidak mengubah rute yang sedang tampil atau rute favorit tersimpan.
          </p>
        </div>

        <div className="space-y-1.5">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-label">
            Prioritas rute bawaan
          </div>
          <div
            role="radiogroup"
            aria-label="Prioritas rute bawaan"
            className="grid grid-cols-3 gap-1.5"
          >
            {ROUTE_SORT_OPTIONS.map((opt, idx) => {
              const selected = savedDefaults.sortBy === opt.id;
              return (
                <button
                  key={opt.id}
                  ref={(el) => {
                    sortRefs.current[idx] = el;
                  }}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  tabIndex={getRovingTabIndex(idx, activeSortIndex)}
                  onClick={() => handleSelectDefaultSort(opt.id)}
                  onKeyDown={(e) => handleSortKeyDown(e, idx)}
                  className={`min-h-[44px] rounded-control border px-2 py-2 text-center text-[11.5px] font-semibold transition-colors lg:min-h-[38px] ${
                    selected
                      ? 'border-accent-selected bg-accent-selected-bg text-accent-selected'
                      : 'border-border-interactive bg-card text-foreground hover:border-brand hover:bg-muted'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 rounded-control border border-border bg-card px-3 py-2.5">
          <div className="min-w-0 flex-1">
            <div className="text-xs font-semibold text-foreground">Hindari gangguan aktif</div>
            <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">
              Kurangi prioritas perhentian dengan laporan gangguan aktif pada pencarian baru.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-label="Hindari gangguan aktif sebagai bawaan"
            aria-checked={savedDefaults.avoidDisruptions}
            onClick={handleToggleDefaultAvoid}
            className={`relative inline-flex h-11 w-14 shrink-0 items-center rounded-pill border p-1 transition-colors lg:h-9 lg:w-12 ${
              savedDefaults.avoidDisruptions
                ? 'border-accent-selected bg-accent-selected'
                : 'border-border-interactive bg-muted'
            }`}
          >
            <span
              aria-hidden="true"
              className={`block h-6 w-6 rounded-full bg-card shadow-sm transition-transform lg:h-5 lg:w-5 ${
                savedDefaults.avoidDisruptions ? 'translate-x-5 lg:translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>
      </Surface>

      {/* 3. Data Lokal & Privasi */}
      <Surface variant="subtle" padding="sm" className="space-y-2.5">
        <div>
          <h2 className="text-[13px] font-bold text-foreground">Data tersimpan di perangkat</h2>
          <p className="mt-0.5 text-[11.5px] leading-relaxed text-muted-foreground">
            Favorit, riwayat, tema, dan preferensi disimpan lokal di browser ini tanpa akun atau sinkronisasi cloud.
          </p>
        </div>

        <dl className="grid grid-cols-2 gap-2">
          <div className="rounded-control border border-border bg-card px-3 py-2">
            <dt className="text-[11px] text-label">Rute favorit</dt>
            <dd className="mt-0.5 font-mono text-sm font-bold tabular-nums text-foreground">
              {favoritesCount}
            </dd>
          </div>
          <div className="rounded-control border border-border bg-card px-3 py-2">
            <dt className="text-[11px] text-label">Riwayat pencarian</dt>
            <dd className="mt-0.5 font-mono text-sm font-bold tabular-nums text-foreground">
              {historyCount}
            </dd>
          </div>
        </dl>

        <div className="flex flex-col gap-2">
          <button
            type="button"
            disabled={historyCount === 0}
            onClick={() => setPendingConfirm('history')}
            className="flex min-h-[44px] w-full items-center justify-between gap-2 rounded-control border border-border-interactive bg-card px-3.5 py-2 text-left text-xs font-semibold text-foreground transition-colors hover:border-brand hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50"
          >
            <span>Hapus riwayat pencarian</span>
            <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
              {historyCount}
            </span>
          </button>

          <button
            type="button"
            disabled={!prefsCustomized}
            onClick={() => setPendingConfirm('preferences')}
            className="flex min-h-[44px] w-full items-center justify-between gap-2 rounded-control border border-border-interactive bg-card px-3.5 py-2 text-left text-xs font-semibold text-foreground transition-colors hover:border-brand hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50"
          >
            <span>Reset preferensi perjalanan</span>
            <span className="text-[11px] font-medium text-muted-foreground">
              {prefsCustomized ? 'Kustom' : 'Bawaan'}
            </span>
          </button>
        </div>

        <ul className="list-disc space-y-1 border-t border-border pt-2.5 pl-4 text-[11px] leading-relaxed text-muted-foreground">
          <li>Permintaan perencanaan rute tidak menyertakan ID perangkat komunitas.</li>
          <li>
            ID perangkat anonim hanya dipakai untuk anti-spam laporan komunitas dan tidak ikut terhapus saat membersihkan riwayat atau preferensi.
          </li>
          <li>Data offline dan penyimpanan lokal terbatas pada browser perangkat ini.</li>
        </ul>
      </Surface>

      {/* 4. Tentang & Sumber Data */}
      <Surface variant="subtle" padding="sm" className="space-y-2">
        <h2 className="text-[13px] font-bold text-foreground">Tentang &amp; sumber data</h2>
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

      <ConfirmActionDialog
        isOpen={pendingConfirm === 'history'}
        title="Hapus semua riwayat pencarian?"
        description="Hanya daftar riwayat pencarian lokal yang dihapus. Rute favorit, preferensi rute, tema, dan ID perangkat komunitas tetap dipertahankan."
        confirmLabel="Ya, hapus riwayat"
        onConfirm={handleConfirmAction}
        onCancel={() => setPendingConfirm(null)}
      />

      <ConfirmActionDialog
        isOpen={pendingConfirm === 'preferences'}
        title="Reset preferensi perjalanan?"
        description="Hanya prioritas rute bawaan dan opsi hindari gangguan yang dikembalikan ke bawaan. Rute favorit, riwayat pencarian, tema, dan ID perangkat komunitas tidak diubah."
        confirmLabel="Ya, reset preferensi"
        tone="primary"
        onConfirm={handleConfirmAction}
        onCancel={() => setPendingConfirm(null)}
      />
    </div>
  );
}

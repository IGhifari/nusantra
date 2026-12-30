'use client';
import { readApiJson, isReportCreated, isCategory } from '../lib/contracts';

import { lookup } from '@transit/shared';

import type { FormEvent, KeyboardEvent as ReactKeyboardEvent } from 'react';
import type { ReportCategory } from '@transit/shared';
import type { ReportSheetProps } from '../types/components';

import { useEffect, useRef, useState } from 'react';
import { REPORT_CATEGORY_LABELS, SEVERITY_OPTIONS, STATUS_META } from '../lib/statusStyles';
import {
  REPORT_NOTE_MAX_LENGTH,
  mapReportSubmitError,
  validateReportNote,
} from '../lib/communityPresentation';
import { API_URL, getShortModeBadge, getStopColor } from '../lib/transitMeta';
import { getOrCreateDeviceId } from '../lib/deviceId';
import { findRecentOwnCategoryReport, recordOwnReport } from '../lib/communityStorage';
import { getRovingTabIndex, resolveRovingIndex } from '../lib/rovingFocus';
import { StatusIcon } from './StatusBadge';
import { useFocusTrap } from '../hooks/useFocusTrap';

const REPORT_CATEGORIES = ['crowding', 'disruption'] as const;

function ReportSheetDialog({
  stop,
  onClose,
  onSubmitted,
}: {
  stop: NonNullable<ReportSheetProps['stop']>;
  onClose?: ReportSheetProps['onClose'];
  onSubmitted?: ReportSheetProps['onSubmitted'];
}) {
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const submittingRef = useRef(false);
  const categoryRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const severityRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const [category, setCategory] = useState<ReportCategory>('crowding');
  const [severity, setSeverity] = useState('ramai');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [isOffline, setIsOffline] = useState(
    () => typeof navigator !== 'undefined' && navigator.onLine === false
  );

  useFocusTrap(sheetRef, true, () => {
    if (!submittingRef.current) onClose?.();
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const syncOnline = () => setIsOffline(navigator.onLine === false);
    window.addEventListener('online', syncOnline);
    window.addEventListener('offline', syncOnline);
    return () => {
      window.removeEventListener('online', syncOnline);
      window.removeEventListener('offline', syncOnline);
    };
  }, []);

  const recentSameCategory = findRecentOwnCategoryReport(stop.id, category, 10);
  const noteValidation = validateReportNote(note, REPORT_NOTE_MAX_LENGTH);
  const severityOptions = SEVERITY_OPTIONS[category];
  const activeCategoryIndex = REPORT_CATEGORIES.indexOf(category);
  const activeSeverityIndex = severityOptions.findIndex((opt) => opt.value === severity);

  function handleCategoryChange(nextCat: string) {
    if (!isCategory(nextCat) || submitting) return;
    setCategory(nextCat);
    setSeverity(SEVERITY_OPTIONS[nextCat][0].value);
    setErrorMsg('');
  }

  function handleCategoryKeyDown(e: ReactKeyboardEvent<HTMLButtonElement>, index: number) {
    if (submitting) return;
    const nextIdx = resolveRovingIndex(index, REPORT_CATEGORIES.length, e.key, 'tablist');
    if (nextIdx === null) return;
    e.preventDefault();
    handleCategoryChange(REPORT_CATEGORIES[nextIdx]);
    categoryRefs.current[nextIdx]?.focus();
  }

  function handleSeverityKeyDown(e: ReactKeyboardEvent<HTMLButtonElement>, index: number) {
    if (submitting) return;
    const nextIdx = resolveRovingIndex(index, severityOptions.length, e.key, 'radiogroup');
    if (nextIdx === null) return;
    e.preventDefault();
    setSeverity(severityOptions[nextIdx].value);
    severityRefs.current[nextIdx]?.focus();
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (submittingRef.current || submitting) return;

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setErrorMsg('Anda sedang offline. Sambungkan internet untuk mengirim laporan komunitas.');
      return;
    }

    const validation = validateReportNote(note, REPORT_NOTE_MAX_LENGTH);
    if (!validation.valid) {
      setErrorMsg(validation.error);
      return;
    }

    submittingRef.current = true;
    setErrorMsg('');
    setSubmitting(true);

    try {
      const deviceId = getOrCreateDeviceId();
      const res = await fetch(`${API_URL}/api/reports`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Device-Id': deviceId,
        },
        body: JSON.stringify({
          stop_id: Number(stop!.id),
          category,
          severity,
          note: note.trim(),
        }),
      });
      const { ok, data: json } = await readApiJson(res, isReportCreated);
      if (!ok) {
        setErrorMsg(mapReportSubmitError(res.status, json.error));
        return;
      }

      if (json.report) {
        recordOwnReport({
          id: json.report.id,
          stopId: stop!.id,
          category: json.report.category,
          createdAt: json.report.created_at,
        });
      }

      onSubmitted?.(json.report, stop!);
      onClose?.();
    } catch {
      setErrorMsg('Tidak dapat menghubungi server. Periksa koneksi internet Anda.');
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-[620] flex items-end justify-center bg-black/50 p-0 backdrop-blur-[1px] sm:items-center sm:p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose?.();
      }}
    >
      <div
        ref={sheetRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="report-sheet-title"
        aria-describedby="report-sheet-desc"
        tabIndex={-1}
        className="tc-scroll max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-t-sheet border border-border-interactive bg-card p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-float outline-none sm:rounded-card"
      >
        {/* Header: clear stop identity + accessible close */}
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className="rounded-md px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide text-white"
                style={{ backgroundColor: getStopColor(stop) }}
              >
                {getShortModeBadge(stop.mode)}
              </span>
              {stop.code && (
                <span className="rounded border border-border bg-subtle px-1.5 py-0.5 font-mono text-[11px] font-bold tabular-nums text-foreground">
                  {stop.code}
                </span>
              )}
              <span className="rounded-pill bg-muted px-2 py-0.5 text-[10.5px] font-semibold text-muted-foreground">
                Laporan komunitas
              </span>
            </div>
            <h2
              id="report-sheet-title"
              className="mt-1.5 break-words text-base font-bold leading-snug tracking-tight text-foreground"
            >
              Laporkan kondisi · {stop.name}
            </h2>
            <p id="report-sheet-desc" className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
              Tanpa login. Kedaluwarsa otomatis 60 mnt (kepadatan) / 3 jam (gangguan).
            </p>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="Tutup formulir laporan"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-pill border border-border-interactive bg-muted text-foreground transition-colors hover:border-brand disabled:opacity-50"
          >
            <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>

        {isOffline && (
          <div
            role="status"
            className="mt-3 rounded-control border border-status-warning-fg/25 bg-status-warning-bg px-3 py-2 text-xs font-medium text-status-warning-fg"
          >
            Mode offline — pengiriman laporan membutuhkan koneksi internet aktif.
          </div>
        )}

        {recentSameCategory && (
          <div
            role="status"
            className="mt-3 rounded-control border border-status-warning-fg/25 bg-status-warning-bg px-3 py-2 text-xs font-medium text-status-warning-fg"
          >
            Kamu baru saja mengirim laporan {REPORT_CATEGORY_LABELS[category].toLowerCase()} di {stop.name}. Pastikan kondisinya memang berubah sebelum melapor ulang.
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate className="mt-4 space-y-4">
          {/* Ketukan 1: Kategori */}
          <div>
            <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-label">
              1. Kategori
            </div>
            <div
              role="tablist"
              aria-label="Kategori laporan"
              className="grid grid-cols-2 gap-1 rounded-pill border border-border bg-subtle p-1"
            >
              {REPORT_CATEGORIES.map((cat, idx) => {
                const active = category === cat;
                return (
                  <button
                    key={cat}
                    ref={(el) => {
                      categoryRefs.current[idx] = el;
                    }}
                    type="button"
                    role="tab"
                    disabled={submitting}
                    aria-selected={active}
                    tabIndex={getRovingTabIndex(idx, activeCategoryIndex)}
                    onClick={() => handleCategoryChange(cat)}
                    onKeyDown={(e) => handleCategoryKeyDown(e, idx)}
                    className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-pill px-3 text-xs font-semibold transition-colors lg:min-h-[40px] ${
                      active
                        ? 'bg-primary text-on-primary shadow-sm'
                        : 'text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    <StatusIcon icon={cat === 'crowding' ? 'users' : 'alert'} size={13} />
                    <span>{lookup(REPORT_CATEGORY_LABELS, cat)}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Ketukan 2: Tingkat kondisi */}
          <div>
            <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-label">
              2. Tingkat kondisi
            </div>
            <div role="radiogroup" aria-label="Tingkat kondisi" className="grid grid-cols-3 gap-2">
              {severityOptions.map((opt, idx) => {
                const meta = lookup(STATUS_META, opt.value) || STATUS_META.lainnya;
                const isSelected = severity === opt.value;
                return (
                  <button
                    key={opt.value}
                    ref={(el) => {
                      severityRefs.current[idx] = el;
                    }}
                    type="button"
                    role="radio"
                    disabled={submitting}
                    aria-checked={isSelected}
                    tabIndex={getRovingTabIndex(idx, activeSeverityIndex)}
                    onClick={() => setSeverity(opt.value)}
                    onKeyDown={(e) => handleSeverityKeyDown(e, idx)}
                    className={`flex min-h-[48px] flex-col items-center justify-center gap-1 rounded-control border px-2 py-2 text-center text-xs font-semibold transition-colors sm:flex-row sm:gap-1.5 sm:text-[13px] ${
                      isSelected
                        ? `border-brand ring-1 ring-brand ${meta.badgeClass}`
                        : 'border-border-interactive bg-card text-foreground hover:border-brand hover:bg-subtle'
                    }`}
                  >
                    <StatusIcon icon={meta.icon} size={14} />
                    <span className="leading-tight">{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Catatan opsional (tidak menambah ketukan wajib) */}
          <div>
            <div className="mb-1 flex items-center justify-between gap-2">
              <label htmlFor="sheet-report-note" className="text-[11px] font-semibold text-label">
                Catatan singkat (opsional)
              </label>
              <span
                className={`font-mono text-[11px] tabular-nums ${
                  noteValidation.valid ? 'text-label' : 'font-bold text-status-danger-fg'
                }`}
              >
                {note.length}/{REPORT_NOTE_MAX_LENGTH}
              </span>
            </div>
            <input
              id="sheet-report-note"
              type="text"
              maxLength={REPORT_NOTE_MAX_LENGTH}
              disabled={submitting}
              aria-invalid={!noteValidation.valid}
              value={note}
              onChange={(e) => {
                setNote(e.target.value);
                if (errorMsg) setErrorMsg('');
              }}
              placeholder="Misal: peron 2 antre panjang (maks 140 karakter)"
              className="min-h-[44px] w-full rounded-control border border-border-interactive bg-card px-3.5 text-sm text-foreground outline-none transition-colors placeholder:text-label focus:border-brand disabled:opacity-60"
            />
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="rounded-control border border-destructive/30 bg-status-danger-bg px-3 py-2 text-xs font-semibold text-status-danger-fg"
            >
              {errorMsg}
            </div>
          )}

          {/* Ketukan 3: Kirim */}
          <button
            type="submit"
            disabled={submitting || isOffline}
            aria-busy={submitting}
            className="min-h-[44px] w-full rounded-control bg-primary px-4 text-sm font-semibold text-on-primary shadow-control transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting ? 'Mengirim laporan...' : 'Kirim Laporan'}
          </button>
        </form>
      </div>
    </div>
  );
}

export default function ReportSheet({ isOpen, stop, onClose, onSubmitted }: ReportSheetProps) {
  if (!isOpen || !stop) return null;
  return (
    <ReportSheetDialog
      key={String(stop.id)}
      stop={stop}
      onClose={onClose}
      onSubmitted={onSubmitted}
    />
  );
}

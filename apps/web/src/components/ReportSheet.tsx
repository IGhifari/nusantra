'use client';
import { readApiJson, isReportCreated, isCategory } from '../lib/contracts';

import { lookup } from '@transit/shared';

import type { FormEvent } from 'react';
import type { ReportCategory } from '@transit/shared';


import type { ReportSheetProps } from '../types/components';


import { useEffect, useRef, useState } from 'react';
import { REPORT_CATEGORY_LABELS, SEVERITY_OPTIONS, STATUS_META } from '../lib/statusStyles';
import { API_URL, getShortModeBadge, getStopColor } from '../lib/transitMeta';
import { getOrCreateDeviceId } from '../lib/deviceId';
import { findRecentOwnCategoryReport, recordOwnReport } from '../lib/communityStorage';
import { StatusIcon } from './StatusBadge';
import { useFocusTrap } from '../hooks/useFocusTrap';

function mapSubmitError(status: number, rawError?: string) {
  if (status === 429) {
    return 'Kamu sudah mencapai batas pengiriman laporan (maks 5 laporan per jam). Tunggu sebentar lalu coba lagi.';
  }
  if (status === 403) {
    return 'Perangkat ini sementara tidak dapat mengirim laporan.';
  }
  if (status === 404) {
    return 'Stasiun atau halte ini tidak ditemukan atau sudah tidak aktif.';
  }
  return rawError || 'Gagal mengirim laporan. Periksa koneksi internet Anda lalu coba lagi.';
}

export default function ReportSheet({ isOpen, stop, onClose, onSubmitted }: ReportSheetProps) {
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const [category, setCategory] = useState<ReportCategory>('crowding');
  const [severity, setSeverity] = useState('ramai');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useFocusTrap(sheetRef, isOpen, () => {
    if (!submitting) onClose?.();
  });

  useEffect(() => {
    if (isOpen) {
      setCategory('crowding');
      setSeverity('ramai');
      setNote('');
      setErrorMsg('');
    }
  }, [isOpen, stop?.id]);

  if (!isOpen || !stop) return null;

  const recentSameCategory = findRecentOwnCategoryReport(stop.id, category, 10);

  function handleCategoryChange(nextCat: string) {
    if (!isCategory(nextCat)) return;
    setCategory(nextCat);
    setSeverity(SEVERITY_OPTIONS[nextCat][0].value);
    setErrorMsg('');
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (submitting) return;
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
        setErrorMsg(mapSubmitError(res.status, json.error));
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
        tabIndex={-1}
        className="w-full max-w-lg rounded-t-card border border-border bg-card p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-float outline-none sm:rounded-card"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span
                className="rounded-md px-2 py-0.5 text-[11px] font-bold uppercase text-white"
                style={{ backgroundColor: getStopColor(stop) }}
              >
                {getShortModeBadge(stop.mode)}
              </span>
              {stop.code && <span className="text-xs font-semibold text-label">{stop.code}</span>}
            </div>
            <h2 id="report-sheet-title" className="mt-1 truncate text-base font-bold tracking-tight text-foreground">
              Laporkan kondisi · {stop.name}
            </h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Tanpa login. Kedaluwarsa otomatis 60 mnt (kepadatan) / 3 jam (gangguan).
            </p>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="Tutup formulir laporan"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-pill border border-border bg-muted text-foreground transition-colors hover:border-primary"
          >
            <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>

        {recentSameCategory && (
          <div
            role="status"
            className="mt-3 rounded-control border border-border bg-status-warning-bg px-3 py-2 text-xs font-medium text-status-warning-fg"
          >
            Kamu baru saja mengirim laporan {REPORT_CATEGORY_LABELS[category].toLowerCase()} di {stop.name}. Pastikan kondisinya memang berubah sebelum melapor ulang.
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
          {/* Ketukan 1: Kategori */}
          <div>
            <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-label">
              1. Kategori
            </div>
            <div role="tablist" aria-label="Kategori laporan" className="grid grid-cols-2 rounded-pill bg-subtle p-1">
              {['crowding', 'disruption'].map((cat) => (
                <button
                  key={cat}
                  type="button"
                  role="tab"
                  aria-selected={category === cat}
                  onClick={() => handleCategoryChange(cat)}
                  className={`min-h-[44px] rounded-pill text-xs font-semibold transition lg:min-h-[40px] ${
                    category === cat
                      ? 'bg-primary text-on-primary shadow-sm'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {lookup(REPORT_CATEGORY_LABELS, cat)}
                </button>
              ))}
            </div>
          </div>

          {/* Ketukan 2: Tingkat kondisi */}
          <div>
            <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-label">
              2. Tingkat kondisi
            </div>
            <div role="radiogroup" aria-label="Tingkat kondisi" className="grid grid-cols-3 gap-2">
              {SEVERITY_OPTIONS[category].map((opt) => {
                const meta = lookup(STATUS_META, opt.value) || STATUS_META.lainnya;
                const isSelected = severity === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    onClick={() => setSeverity(opt.value)}
                    className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-control border px-2 text-xs font-semibold transition sm:text-sm ${
                      isSelected
                        ? `border-primary ${meta.badgeClass}`
                        : 'border-transparent bg-muted text-muted-foreground hover:bg-subtle hover:text-foreground'
                    }`}
                  >
                    <StatusIcon icon={meta.icon} size={13} />
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Catatan opsional (tidak menambah ketukan wajib) */}
          <div>
            <label htmlFor="sheet-report-note" className="mb-1 block text-[11px] font-semibold text-label">
              Catatan singkat (opsional)
            </label>
            <input
              id="sheet-report-note"
              type="text"
              maxLength={140}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Misal: peron 2 antre panjang (maks 140 karakter)"
              className="min-h-[44px] w-full rounded-control border border-transparent bg-muted px-3.5 text-sm text-foreground outline-none placeholder:text-label focus:border-primary focus:bg-card"
            />
            <div className="mt-1 text-right text-[11px] text-label">{note.length}/140</div>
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
            disabled={submitting}
            className="min-h-[44px] w-full rounded-control bg-primary px-4 text-sm font-semibold text-on-primary transition-opacity hover:opacity-90 disabled:opacity-60"
          >
            {submitting ? 'Mengirim laporan...' : 'Kirim Laporan'}
          </button>
        </form>
      </div>
    </div>
  );
}

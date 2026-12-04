'use client';

import { useState } from 'react';
import { REPORT_CATEGORY_LABELS, SEVERITY_OPTIONS, STATUS_META } from '../../lib/statusStyles';
import { StatusIcon } from '../StatusBadge';

export default function ReportForm({ submitting, feedback, feedbackTone = 'neutral', onSubmit }) {
  const [category, setCategory] = useState('crowding');
  const [severity, setSeverity] = useState('ramai');
  const [note, setNote] = useState('');

  function handleCategoryChange(nextCat) {
    setCategory(nextCat);
    setSeverity(SEVERITY_OPTIONS[nextCat][0].value);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    const ok = await onSubmit({ category, severity, note });
    if (ok) {
      setNote('');
    }
  }

  return (
    <section
      id="lapor-kondisi"
      className="rounded-card border border-border bg-card p-5 shadow-float"
    >
      <h2 className="text-base font-bold tracking-tight text-foreground">Laporkan Kondisi Sekarang</h2>
      <p className="mt-0.5 text-xs text-muted-foreground">
        Tanpa login (tamu). Kedaluwarsa otomatis 60 menit (kepadatan) / 3 jam (gangguan). Maks 5 laporan/jam.
      </p>

      <form onSubmit={handleSubmit} className="mt-3.5 space-y-3">
        {/* Tap 1: Category */}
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
              {REPORT_CATEGORY_LABELS[cat]}
            </button>
          ))}
        </div>

        {/* Tap 2: Severity (icon + label, never color alone) */}
        <div role="radiogroup" aria-label="Tingkat kondisi" className="grid grid-cols-3 gap-2">
          {SEVERITY_OPTIONS[category].map((opt) => {
            const meta = STATUS_META[opt.value] || STATUS_META.lainnya;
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

        {/* Optional note <= 140 chars */}
        <div>
          <label htmlFor="report-note" className="sr-only">
            Catatan kondisi (opsional, maksimal 140 karakter)
          </label>
          <input
            id="report-note"
            type="text"
            maxLength={140}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Catatan opsional (misal: peron 2 antre panjang, maks 140 karakter)"
            className="min-h-[44px] w-full rounded-control border border-transparent bg-muted px-3.5 text-sm text-foreground outline-none placeholder:text-label focus:border-primary focus:bg-card"
          />
          <div className="mt-1 text-right text-xs text-label">{note.length}/140</div>
        </div>

        {/* Tap 3: Submit */}
        <button
          type="submit"
          disabled={submitting}
          className="min-h-[44px] w-full rounded-control bg-primary px-4 text-sm font-semibold text-on-primary transition-opacity hover:opacity-90 disabled:opacity-60"
        >
          {submitting ? 'Mengirim...' : 'Kirim Laporan'}
        </button>
      </form>

      {feedback && (
        <p
          role={feedbackTone === 'error' ? 'alert' : 'status'}
          aria-live="polite"
          className={`mt-3 rounded-control px-3 py-2 text-xs font-semibold ${
            feedbackTone === 'error'
              ? 'bg-status-danger-bg text-status-danger-fg'
              : feedbackTone === 'success'
                ? 'bg-status-success-bg text-status-success-fg'
                : 'bg-muted text-foreground'
          }`}
        >
          {feedback}
        </p>
      )}
    </section>
  );
}

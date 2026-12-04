'use client';

import ReportCard from './ReportCard';
import { EmptyState } from '../StateFeedback';

export default function ReportList({ reports, votedIds, flaggedIds, onUpvote, onFlag }) {
  function scrollToForm() {
    const el = document.getElementById('report-note');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      el.focus();
    }
  }

  return (
    <section className="rounded-card border border-border bg-card p-5 shadow-float">
      <h2 className="text-base font-bold tracking-tight text-foreground">
        Laporan Komunitas Aktif ({reports.length})
      </h2>
      {reports.length === 0 ? (
        <div className="mt-3">
          <EmptyState
            title="Belum ada laporan aktif"
            description="Belum ada laporan kepadatan atau gangguan pada jendela waktu terbaru. Bagikan kondisi terkini untuk membantu penumpang lain."
            actionLabel="Tulis laporan pertama"
            onAction={scrollToForm}
          />
        </div>
      ) : (
        <ul className="mt-3 space-y-2.5">
          {reports.map((rep) => (
            <ReportCard
              key={rep.id}
              report={rep}
              hasVoted={votedIds.has(rep.id)}
              hasFlagged={flaggedIds.has(rep.id)}
              onUpvote={onUpvote}
              onFlag={onFlag}
            />
          ))}
        </ul>
      )}
    </section>
  );
}

'use client';

import Link from 'next/link';
import { useState } from 'react';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

export default function AdminModerationPage() {
  const [adminKey, setAdminKey] = useState('');
  const [reports, setReports] = useState([]);
  const [logs, setLogs] = useState([]);
  const [status, setStatus] = useState('Masukkan ADMIN_KEY untuk memuat laporan.');
  const [loading, setLoading] = useState(false);

  async function loadLogs(key) {
    try {
      const res = await fetch(`${API_URL}/api/reports/admin/log?limit=50`, {
        headers: { 'X-Admin-Key': key },
      });
      if (res.ok) {
        const json = await res.json();
        setLogs(json.logs || []);
      }
    } catch {
      // Ignore secondary log load failure
    }
  }

  async function fetchReports(e) {
    if (e) e.preventDefault();
    const trimmedKey = adminKey.trim();
    if (!trimmedKey) {
      setStatus('ADMIN_KEY wajib diisi.');
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(`${API_URL}/api/reports/admin`, {
        headers: { 'X-Admin-Key': trimmedKey },
      });
      const json = await res.json();
      if (!res.ok) {
        setStatus(json.error || 'Gagal memuat laporan.');
        setReports([]);
        setLogs([]);
      } else {
        setReports(json.reports || []);
        setStatus(`${json.count ?? 0} laporan dimuat.`);
        await loadLogs(trimmedKey);
      }
    } catch {
      setStatus('Gagal menghubungi backend.');
    } finally {
      setLoading(false);
    }
  }

  async function toggleHide(rep) {
    const nextHidden = !rep.is_hidden;
    const trimmedKey = adminKey.trim();
    const res = await fetch(`${API_URL}/api/reports/${rep.id}/hide`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'X-Admin-Key': trimmedKey,
      },
      body: JSON.stringify({ is_hidden: nextHidden, reason: 'Moderasi admin' }),
    });
    if (res.ok) {
      setReports((prev) =>
        prev.map((r) => (r.id === rep.id ? { ...r, is_hidden: nextHidden } : r))
      );
      await loadLogs(trimmedKey);
    }
  }

  async function deleteReport(id) {
    const trimmedKey = adminKey.trim();
    const res = await fetch(`${API_URL}/api/reports/${id}`, {
      method: 'DELETE',
      headers: { 'X-Admin-Key': trimmedKey },
    });
    if (res.ok) {
      setReports((prev) => prev.filter((r) => r.id !== id));
      await loadLogs(trimmedKey);
    }
  }

  return (
    <main className="mx-auto max-w-4xl px-4 py-6">
      <div className="mb-4 flex items-center justify-between">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-zinc-900 shadow-sm transition hover:border-zinc-900"
        >
          &larr; Kembali ke Peta &amp; Rute
        </Link>
        <span className="rounded-full bg-zinc-900 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-white">
          Panel Admin (FR-17)
        </span>
      </div>

      <section className="rounded-2xl border border-zinc-200/80 bg-white p-5 shadow-[0_10px_30px_-12px_rgba(0,0,0,0.08)]">
        <h1 className="text-xl font-bold tracking-tight text-zinc-900">Moderasi Laporan Komunitas</h1>

        <form onSubmit={fetchReports} className="mt-4 flex gap-2">
          <input
            type="password"
            aria-label="Admin Key"
            autoComplete="current-password"
            value={adminKey}
            onChange={(e) => setAdminKey(e.target.value)}
            placeholder="Masukkan ADMIN_KEY dari apps/api/.env"
            className="min-h-[44px] flex-1 rounded-xl border border-transparent bg-[#f6f6f7] px-3.5 text-sm text-zinc-900 outline-none placeholder:text-zinc-500 focus:border-zinc-900 focus:bg-white"
          />
          <button
            type="submit"
            disabled={loading}
            className="min-h-[44px] rounded-xl bg-zinc-900 px-4 text-sm font-semibold text-white transition-colors hover:bg-zinc-800"
          >
            {loading ? 'Memuat...' : 'Muat Laporan'}
          </button>
        </form>

        <p role="status" aria-live="polite" className="mt-2 text-xs text-zinc-600">{status}</p>

        <ul className="mt-4 space-y-2.5">
          {reports.map((rep) => (
            <li
              key={rep.id}
              className={`rounded-xl border p-3.5 text-sm ${
                rep.is_hidden
                  ? 'border-zinc-900 bg-white'
                  : 'border-transparent bg-[#f6f6f7]'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-semibold text-zinc-900">
                    #{rep.id} · {rep.stop_name} ({rep.stop_mode.toUpperCase()})
                  </span>
                  <span className="ml-2 text-xs text-zinc-500">
                    {rep.category} / {rep.severity} · Upvote: {rep.upvote_count} · Flag: {rep.abuse_flag_count}
                  </span>
                  {rep.is_hidden && (
                    <span className="ml-2 rounded-full bg-[#e9d5ff] px-2 py-0.5 text-[10px] font-bold text-purple-950">
                      Disembunyikan{rep.hidden_reason ? ` (${rep.hidden_reason})` : ''}
                    </span>
                  )}
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => toggleHide(rep)}
                    className="min-h-[44px] rounded-full border border-zinc-200 bg-white px-3.5 text-xs font-semibold text-zinc-800 transition-colors hover:border-zinc-900 lg:min-h-[36px]"
                  >
                    {rep.is_hidden ? 'Tampilkan' : 'Sembunyikan'}
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteReport(rep.id)}
                    className="min-h-[44px] rounded-full border border-red-200 bg-white px-3.5 text-xs font-semibold text-red-700 transition-colors hover:border-red-500 hover:bg-red-50 lg:min-h-[36px]"
                  >
                    Hapus
                  </button>
                </div>
              </div>
              {rep.note && <p className="mt-1.5 text-zinc-700">{rep.note}</p>}
            </li>
          ))}
        </ul>

        {logs.length > 0 && (
          <section className="mt-8 border-t border-zinc-100 pt-6">
            <h2 className="text-base font-bold tracking-tight text-zinc-900">Log Moderasi Terbaru</h2>
            <div className="mt-3 overflow-x-auto rounded-xl border border-zinc-200">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#f6f6f7] text-zinc-600">
                  <tr>
                    <th className="px-3 py-2.5 font-semibold">Waktu</th>
                    <th className="px-3 py-2.5 font-semibold">Report</th>
                    <th className="px-3 py-2.5 font-semibold">Aksi</th>
                    <th className="px-3 py-2.5 font-semibold">Aktor</th>
                    <th className="px-3 py-2.5 font-semibold">Alasan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 bg-white">
                  {logs.map((entry) => (
                    <tr key={entry.id}>
                      <td className="whitespace-nowrap px-3 py-2 text-zinc-500">
                        {new Date(entry.created_at).toLocaleString('id-ID')}
                      </td>
                      <td className="px-3 py-2 font-semibold text-zinc-900">#{entry.report_id}</td>
                      <td className="px-3 py-2">{entry.action}</td>
                      <td className="px-3 py-2">{entry.actor}</td>
                      <td className="px-3 py-2 text-zinc-600">
                        {entry.reason || '-'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </section>
    </main>
  );
}

'use client';

import Link from 'next/link';
import { useState } from 'react';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

export default function AdminModerationPage() {
  const [adminKey, setAdminKey] = useState('');
  const [reports, setReports] = useState([]);
  const [status, setStatus] = useState('Masukkan ADMIN_KEY untuk memuat laporan.');
  const [loading, setLoading] = useState(false);

  async function fetchReports(e) {
    if (e) e.preventDefault();
    if (!adminKey.trim()) {
      setStatus('ADMIN_KEY wajib diisi.');
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(`${API_URL}/api/reports/admin`, {
        headers: { 'X-Admin-Key': adminKey.trim() },
      });
      const json = await res.json();
      if (!res.ok) {
        setStatus(json.error || 'Gagal memuat laporan.');
        setReports([]);
      } else {
        setReports(json.reports || []);
        setStatus(`${json.count ?? 0} laporan dimuat.`);
      }
    } catch {
      setStatus('Gagal menghubungi backend.');
    } finally {
      setLoading(false);
    }
  }

  async function toggleHide(rep) {
    const nextHidden = !rep.is_hidden;
    const res = await fetch(`${API_URL}/api/reports/${rep.id}/hide`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'X-Admin-Key': adminKey.trim(),
      },
      body: JSON.stringify({ is_hidden: nextHidden, reason: 'Moderasi admin' }),
    });
    if (res.ok) {
      setReports((prev) =>
        prev.map((r) => (r.id === rep.id ? { ...r, is_hidden: nextHidden } : r))
      );
    }
  }

  async function deleteReport(id) {
    const res = await fetch(`${API_URL}/api/reports/${id}`, {
      method: 'DELETE',
      headers: { 'X-Admin-Key': adminKey.trim() },
    });
    if (res.ok) {
      setReports((prev) => prev.filter((r) => r.id !== id));
    }
  }

  return (
    <main className="mx-auto max-w-4xl px-4 py-6">
      <div className="mb-4 flex items-center justify-between">
        <Link href="/" className="text-sm font-medium text-blue-700 hover:underline dark:text-blue-400">
          &larr; Kembali ke Peta &amp; Rute
        </Link>
        <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
          Panel Admin (FR-17)
        </span>
      </div>

      <h1 className="text-2xl font-bold">Moderasi Laporan Komunitas</h1>

      <form onSubmit={fetchReports} className="mt-4 flex gap-2">
        <input
          type="password"
          value={adminKey}
          onChange={(e) => setAdminKey(e.target.value)}
          placeholder="Masukkan ADMIN_KEY dari apps/api/.env"
          className="min-h-[44px] flex-1 rounded-lg border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-900"
        />
        <button
          type="submit"
          disabled={loading}
          className="min-h-[44px] rounded-lg bg-slate-900 px-4 text-sm font-medium text-white hover:bg-slate-800 dark:bg-blue-700"
        >
          {loading ? 'Memuat...' : 'Muat Laporan'}
        </button>
      </form>

      <p className="mt-2 text-xs text-slate-500">{status}</p>

      <ul className="mt-4 space-y-2.5">
        {reports.map((rep) => (
          <li
            key={rep.id}
            className={`rounded-lg border p-3 text-sm ${
              rep.is_hidden
                ? 'border-amber-300 bg-amber-50/60 dark:border-amber-800 dark:bg-amber-950/20'
                : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="font-semibold">
                  #{rep.id} · {rep.stop_name} ({rep.stop_mode.toUpperCase()})
                </span>
                <span className="ml-2 text-xs text-slate-500">
                  {rep.category} / {rep.severity} · Upvote: {rep.upvote_count} · Flag: {rep.abuse_flag_count}
                </span>
                {rep.is_hidden && (
                  <span className="ml-2 rounded bg-amber-200 px-1.5 py-0.5 text-xs font-medium text-amber-900">
                    Disembunyikan
                  </span>
                )}
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => toggleHide(rep)}
                  className="min-h-[36px] rounded border border-slate-300 px-2.5 text-xs font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                >
                  {rep.is_hidden ? 'Tampilkan' : 'Sembunyikan'}
                </button>
                <button
                  type="button"
                  onClick={() => deleteReport(rep.id)}
                  className="min-h-[36px] rounded border border-red-300 px-2.5 text-xs font-medium text-red-600 hover:bg-red-50 dark:border-red-800"
                >
                  Hapus
                </button>
              </div>
            </div>
            {rep.note && <p className="mt-1.5 text-slate-700 dark:text-slate-300">{rep.note}</p>}
          </li>
        ))}
      </ul>
    </main>
  );
}

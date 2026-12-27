import type { ReportCategory } from '@transit/shared';
import type { AdminReport } from '../types/pages';

export const REPORT_NOTE_MAX_LENGTH = 140;

export interface NoteValidationResult {
  valid: boolean;
  length: number;
  remaining: number;
  error: string;
}

/**
 * Validates optional community report notes against the API's 140-character limit.
 */
export function validateReportNote(
  note: string,
  maxLength: number = REPORT_NOTE_MAX_LENGTH,
): NoteValidationResult {
  const length = note.length;
  const trimmedLength = note.trim().length;
  const remaining = maxLength - length;
  if (trimmedLength > maxLength || length > maxLength) {
    return {
      valid: false,
      length,
      remaining,
      error: `Catatan maksimal ${maxLength} karakter.`,
    };
  }
  return { valid: true, length, remaining, error: '' };
}

/**
 * Maps supported POST /api/reports HTTP status codes to honest Indonesian messages.
 */
export function mapReportSubmitError(status: number, rawError?: string): string {
  if (status === 429) {
    return 'Kamu sudah mencapai batas pengiriman laporan (maks 5 laporan per jam). Tunggu sebentar lalu coba lagi.';
  }
  if (status === 409) {
    return rawError || 'Laporan serupa sudah tercatat baru-baru ini untuk perhentian ini.';
  }
  if (status === 403) {
    return 'Perangkat ini sementara tidak dapat mengirim laporan.';
  }
  if (status === 404) {
    return 'Stasiun atau halte ini tidak ditemukan atau sudah tidak aktif.';
  }
  if (status === 400) {
    return rawError || 'Data laporan belum valid. Periksa kategori, kondisi, atau panjang catatan.';
  }
  if (status >= 500) {
    return rawError || 'Layanan laporan sedang mengalami gangguan sementara. Coba beberapa saat lagi.';
  }
  return rawError || 'Gagal mengirim laporan. Periksa koneksi internet Anda lalu coba lagi.';
}

/**
 * Maps confirmed HTTP 401 admin authorization failures to concise Indonesian copy
 * while preserving distinct backend messages for other statuses (e.g. 429, 404, 500).
 */
export function mapAdminApiError(status: number, fallback: string, rawError?: string): string {
  if (status === 401) {
    return 'Kunci admin tidak valid atau belum terotorisasi. Periksa ADMIN_KEY Anda.';
  }
  return rawError || fallback;
}

/**
 * Formats an ISO report timestamp into a compact HH:MM local time string for chronological clarity.
 */
export function formatReportClock(isoString?: string | null): string | null {
  if (!isoString) return null;
  const ms = Date.parse(isoString);
  if (!Number.isFinite(ms)) return null;
  const date = new Date(ms);
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

/**
 * Returns subtle semantic left-border accent styling distinguishing disruption vs crowding cards.
 */
export function getReportCategoryAccentClass(category: ReportCategory | string): string {
  return category === 'disruption'
    ? 'border-l-[3px] border-l-destructive'
    : 'border-l-[3px] border-l-brand';
}

export type AdminReportFilter = 'all' | 'needs_review' | 'hidden' | 'resolved';

export interface AdminModerationCounts {
  total: number;
  needsReview: number;
  hidden: number;
  resolved: number;
}

/**
 * Computes real counts from loaded moderation reports without inventing statistics.
 */
export function summarizeAdminModerationQueue(
  reports: readonly AdminReport[],
): AdminModerationCounts {
  let needsReview = 0;
  let hidden = 0;
  let resolved = 0;
  for (const rep of reports) {
    if (rep.needs_review) needsReview += 1;
    if (rep.is_hidden) hidden += 1;
    if (rep.resolved_at) resolved += 1;
  }
  return {
    total: reports.length,
    needsReview,
    hidden,
    resolved,
  };
}

/**
 * Filters moderation reports while preserving exact server priority ordering.
 */
export function filterAdminReports(
  reports: readonly AdminReport[],
  filter: AdminReportFilter,
): AdminReport[] {
  if (filter === 'needs_review') return reports.filter((r) => r.needs_review);
  if (filter === 'hidden') return reports.filter((r) => r.is_hidden);
  if (filter === 'resolved') return reports.filter((r) => Boolean(r.resolved_at));
  return [...reports];
}

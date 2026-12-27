import test from 'node:test';
import assert from 'node:assert/strict';
import {
  REPORT_NOTE_MAX_LENGTH,
  filterAdminReports,
  formatReportClock,
  getReportCategoryAccentClass,
  mapAdminApiError,
  mapReportSubmitError,
  summarizeAdminModerationQueue,
  validateReportNote,
} from '../src/lib/communityPresentation.ts';

test('validateReportNote enforces 140-char API limit without rejecting valid optional notes', () => {
  assert.deepEqual(validateReportNote(''), { valid: true, length: 0, remaining: 140, error: '' });
  assert.deepEqual(validateReportNote('Peron 2 ramai'), {
    valid: true,
    length: 13,
    remaining: 127,
    error: '',
  });
  const exact = 'a'.repeat(REPORT_NOTE_MAX_LENGTH);
  assert.equal(validateReportNote(exact).valid, true);
  assert.equal(validateReportNote(exact).remaining, 0);

  const tooLong = 'a'.repeat(REPORT_NOTE_MAX_LENGTH + 1);
  const res = validateReportNote(tooLong);
  assert.equal(res.valid, false);
  assert.equal(res.remaining, -1);
  assert.match(res.error, /140/);
});

test('mapReportSubmitError distinguishes supported API statuses honestly', () => {
  assert.match(mapReportSubmitError(429), /maks 5 laporan per jam/i);
  assert.match(mapReportSubmitError(409), /serupa sudah tercatat/i);
  assert.equal(mapReportSubmitError(409, 'Duplikat tercatat'), 'Duplikat tercatat');
  assert.match(mapReportSubmitError(403), /sementara tidak dapat mengirim/i);
  assert.match(mapReportSubmitError(404), /tidak ditemukan/i);
  assert.match(mapReportSubmitError(400), /belum valid/i);
  assert.match(mapReportSubmitError(500), /gangguan sementara/i);
  assert.match(mapReportSubmitError(0), /Gagal mengirim laporan/i);
});

test('mapAdminApiError localizes confirmed HTTP 401 without altering other status messages', () => {
  const unauth = mapAdminApiError(401, 'Gagal memuat laporan.', 'Unauthorized');
  assert.match(unauth, /Kunci admin tidak valid/i);
  assert.doesNotMatch(unauth, /\bUnauthorized\b/);

  assert.equal(
    mapAdminApiError(429, 'Gagal memuat laporan.', 'Terlalu banyak percobaan login admin.'),
    'Terlalu banyak percobaan login admin.',
  );
  assert.equal(mapAdminApiError(500, 'Gagal menghapus laporan.'), 'Gagal menghapus laporan.');
  assert.equal(
    mapAdminApiError(404, 'Gagal menghapus laporan.', 'Laporan tidak ditemukan.'),
    'Laporan tidak ditemukan.',
  );
});

test('formatReportClock and getReportCategoryAccentClass handle valid and invalid inputs', () => {
  const clock = formatReportClock('2026-12-27T01:05:00Z');
  assert.match(clock ?? '', /^\d{2}:\d{2}$/);
  assert.equal(formatReportClock('not-a-date'), null);
  assert.equal(formatReportClock(null), null);

  assert.match(getReportCategoryAccentClass('disruption'), /border-l-destructive/);
  assert.match(getReportCategoryAccentClass('crowding'), /border-l-brand/);
});

test('summarizeAdminModerationQueue and filterAdminReports preserve server order and compute real counts', () => {
  const sample = [
    {
      id: 101,
      category: 'disruption',
      severity: 'jalur_terganggu',
      created_at: '2026-12-27T01:00:00Z',
      expires_at: '2026-12-27T04:00:00Z',
      upvote_count: 1,
      resolve_count: 0,
      note: 'Gangguan sinyal',
      is_hidden: false,
      stop_name: 'Manggarai',
      stop_mode: 'krl',
      abuse_flag_count: 1,
      needs_review: true,
      needs_review_reason: 'url_link',
      resolved_at: null,
      hidden_reason: null,
    },
    {
      id: 102,
      category: 'crowding',
      severity: 'ramai',
      created_at: '2026-12-27T01:05:00Z',
      expires_at: '2026-12-27T02:05:00Z',
      upvote_count: 0,
      resolve_count: 2,
      note: 'Sudah lancar',
      is_hidden: true,
      stop_name: 'Bogor',
      stop_mode: 'krl',
      abuse_flag_count: 0,
      needs_review: false,
      needs_review_reason: null,
      resolved_at: '2026-12-27T01:15:00Z',
      hidden_reason: 'Moderasi admin',
    },
  ];

  assert.deepEqual(summarizeAdminModerationQueue(sample), {
    total: 2,
    needsReview: 1,
    hidden: 1,
    resolved: 1,
  });

  assert.deepEqual(filterAdminReports(sample, 'all').map((r) => r.id), [101, 102]);
  assert.deepEqual(filterAdminReports(sample, 'needs_review').map((r) => r.id), [101]);
  assert.deepEqual(filterAdminReports(sample, 'hidden').map((r) => r.id), [102]);
  assert.deepEqual(filterAdminReports(sample, 'resolved').map((r) => r.id), [102]);
});

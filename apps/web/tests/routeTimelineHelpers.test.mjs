import test from 'node:test';
import assert from 'node:assert/strict';
import { formatRideLegFareLabel } from '../src/components/timeline/RideLegRow.tsx';
import { resolveSuggestedRetry } from '../src/components/RouteResults.tsx';

test('formatRideLegFareLabel distinguishes null/undefined, zero-fare modes, and paid fares', () => {
  assert.equal(formatRideLegFareLabel({ mode: 'damri', est_fare_idr: null }), 'Tarif belum tersedia');
  assert.equal(formatRideLegFareLabel({ mode: 'ka_lokal', est_fare_idr: undefined }), 'Tarif belum tersedia');
  assert.equal(formatRideLegFareLabel({ mode: 'krl', est_fare_idr: 0 }), 'Terintegrasi (transit KRL)');
  assert.equal(formatRideLegFareLabel({ mode: 'lrt', est_fare_idr: 0 }), 'Terintegrasi (transit LRT)');
  assert.equal(formatRideLegFareLabel({ mode: 'bus_bodetabek', est_fare_idr: 0 }), 'Rp0 (gratis)');
  assert.equal(formatRideLegFareLabel({ mode: 'whoosh', est_fare_idr: 0 }), 'Rp0 (gratis pemegang tiket Whoosh)');
  assert.equal(formatRideLegFareLabel({ mode: 'mjt', est_fare_idr: 0 }), 'Rp0 (integrasi MJT 120 mnt)');
  assert.equal(formatRideLegFareLabel({ mode: 'trans_metro_dewata', est_fare_idr: 0 }), 'Rp0 (integrasi Bali 180 mnt)');
  assert.equal(formatRideLegFareLabel({ mode: 'trans_sarbagita', est_fare_idr: 0 }), 'Rp0 (TS1 gratis / integrasi Bali)');
  assert.equal(formatRideLegFareLabel({ mode: 'transjakarta', est_fare_idr: 0 }), 'Gratis (transit BRT)');
  assert.equal(formatRideLegFareLabel({ mode: 'bus_antarkota', est_fare_idr: 0 }), 'Rp0 (gratis)');
  assert.equal(formatRideLegFareLabel({ mode: 'damri', est_fare_idr: 0 }), 'Rp0 (gratis)');
  assert.equal(formatRideLegFareLabel({ mode: 'kapal_feri', est_fare_idr: 145000 }), 'Rp145.000');
  assert.equal(formatRideLegFareLabel({ mode: 'bus_antarkota', est_fare_idr: 170000 }), 'Rp170.000');
});

test('resolveSuggestedRetry handles same-day, multi-day, cached legacy, and malformed timestamps safely', () => {
  const sameDay = resolveSuggestedRetry({
    depart_at: '2026-12-23T04:59:00+07:00', depart_zone_label: 'WIB',
    service_notice: 'Layanan pertama tersedia sekitar 05:00 WIB.',
    next_service_at: '05:00', next_service_depart_at: '2026-12-23T05:00:00+07:00',
  });
  assert.deepEqual(sameDay, { value: '05:00', label: 'Coba jam 05:00 WIB' });

  const multiDay = resolveSuggestedRetry({
    depart_at: '2026-12-22T17:00:00+09:00', depart_zone_label: 'WIT',
    service_notice: 'Perkiraan perjalanan feri berikutnya 2026-12-29 pukul 13:00 WIT.',
    next_service_at: '13:00', next_service_depart_at: '2026-12-29T13:00:00+09:00',
  });
  assert.deepEqual(multiDay, { value: '2026-12-29T13:00:00+09:00', label: 'Coba jam 13:00 WIT (2026-12-29)' });

  const legacySameDay = resolveSuggestedRetry({
    depart_zone_label: 'WIB', service_notice: 'Layanan pertama tersedia sekitar 05:00 WIB.',
    next_service_at: '05:00',
  });
  assert.deepEqual(legacySameDay, { value: '05:00', label: 'Coba jam 05:00 WIB' });

  const legacyNextDayAmbiguous = resolveSuggestedRetry({
    depart_zone_label: 'WIB', service_notice: 'Layanan pertama tersedia sekitar 05:00 WIB besok.',
    next_service_at: '05:00',
  });
  assert.equal(legacyNextDayAmbiguous, null);

  const malformed = resolveSuggestedRetry({
    depart_zone_label: 'WIB', service_notice: 'notice',
    next_service_at: '13:00', next_service_depart_at: '2026-02-30T13:00:00+07:00',
  });
  assert.equal(malformed, null);
});

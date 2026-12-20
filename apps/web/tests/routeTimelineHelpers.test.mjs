import test from 'node:test';
import assert from 'node:assert/strict';
import { formatRideLegFareLabel } from '../src/components/timeline/RideLegRow.tsx';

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
  assert.equal(formatRideLegFareLabel({ mode: 'kapal_feri', est_fare_idr: 145000 }), 'Rp145.000');
});

-- ============================================================================
-- Migration 089: BisKita Trans Depok (TD-K1) 2027 Tariff Transition
-- ============================================================================
-- Official Pemkot Depok announcement (berita.depok.go.id, accessed 2026-12-24):
--   https://berita.depok.go.id/mulai-1-januari-2027-biskita-trans-depok-koridor-1-berlaku-tarif-rp6000
--   https://berita.depok.go.id/tahun-2027-tarif-biskita-depok-koridor-1-jadi-rp6000-koridor-2-segera-beroperasi
--
-- - Free promotion (BODETABEK-DEPOK, Rp0) ends 2026-12-31 (inclusive).
-- - General passenger tariff (BODETABEK-DEPOK-2027, Rp6.000 cashless) takes
--   effect 2027-01-01 (valid_to = NULL).
-- - Special passenger tariff Rp4.000 (students 7-18, seniors >=60, disabilities)
--   is documented in notes only and not auto-applied to general riders.
-- ============================================================================

UPDATE fares
SET
  valid_to = DATE '2026-12-31',
  notes = 'Tarif promo Rp0 (gratis, tetap tap kartu non-tunai) BisKita Trans Depok K1 berlaku hingga 31 Des 2026; beralih ke tarif umum Rp6.000 (BODETABEK-DEPOK-2027) mulai 1 Jan 2027. Tidak termasuk Tarif Integrasi JakLingko.',
  updated_at = NOW()
WHERE code = 'BODETABEK-DEPOK'
  AND mode = 'bus_bodetabek'
  AND region_code = 'jabodetabek';

INSERT INTO fares (
  code, mode, region_code, service_name, scheme,
  base_fare_idr, base_distance_km, step_fare_idr, step_distance_km, max_fare_idr,
  active_hours, valid_from, valid_to, is_active, notes
) VALUES (
  'BODETABEK-DEPOK-2027',
  'bus_bodetabek',
  'jabodetabek',
  'BisKita Trans Depok (K1)',
  'flat',
  6000, NULL, 0, NULL, 6000,
  '05:00-21:00',
  DATE '2027-01-01',
  NULL,
  TRUE,
  'Tarif umum non-tunai Rp6.000 BisKita Trans Depok K1 (Terminal Depok - LRT Harjamukti) berlaku mulai 1 Jan 2027 (berita.depok.go.id). Tarif khusus pelajar 7-18 thn/lansia >=60 thn/disabilitas Rp4.000 tidak diterapkan otomatis. Tidak termasuk Tarif Integrasi JakLingko.'
)
ON CONFLICT (code) DO UPDATE SET
  mode = EXCLUDED.mode,
  region_code = EXCLUDED.region_code,
  service_name = EXCLUDED.service_name,
  scheme = EXCLUDED.scheme,
  base_fare_idr = EXCLUDED.base_fare_idr,
  base_distance_km = EXCLUDED.base_distance_km,
  step_fare_idr = EXCLUDED.step_fare_idr,
  step_distance_km = EXCLUDED.step_distance_km,
  max_fare_idr = EXCLUDED.max_fare_idr,
  active_hours = EXCLUDED.active_hours,
  valid_from = EXCLUDED.valid_from,
  valid_to = EXCLUDED.valid_to,
  is_active = EXCLUDED.is_active,
  notes = EXCLUDED.notes,
  updated_at = NOW();

UPDATE data_sources
SET
  source_url = 'https://berita.depok.go.id/mulai-1-januari-2027-biskita-trans-depok-koridor-1-berlaku-tarif-rp6000',
  verified_at = DATE '2026-12-24',
  coverage_notes = 'Koridor 1 Terminal Depok - LRT Harjamukti (45 halte unik dari OSM), tarif promo Rp0 hingga 31 Des 2026 lalu tarif umum Rp6.000 (khusus pelajar/lansia/disabilitas Rp4.000) mulai 1 Jan 2027 (berita.depok.go.id), jam 05:00-21:00 WIB. Koridor 2 belum tersedia di OSM.',
  updated_at = NOW()
WHERE code = 'bodetabek-trans-depok'
  AND region_code = 'jabodetabek';

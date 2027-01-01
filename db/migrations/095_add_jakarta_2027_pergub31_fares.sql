-- ============================================================================
-- Migration 095: Jakarta 2027 Tariff Policy — Pergub DKI Jakarta No. 31/2026
-- ============================================================================
-- Effective 2027-01-02 (2027-01-01 remains Nataru Rp1 holiday / transitional):
--   - TJ-REG (Rp3.500): stays valid_to = 2026-12-31 (2027-01-01 stays Policy A2 unavailable).
--   - TJ-REG-2027 (Rp5.000): Transjakarta BRT & Non-BRT intramodal 3-hour fare (valid_from = 2027-01-02).
--   - TJ-MIKRO (Rp0): expires 2027-01-01 (inclusive; free through New Year holiday).
--   - TJ-MIKRO-2027 (Rp2.000): Mikrotrans standalone 3-hour fare (valid_from = 2027-01-02; +Rp3.000 cap with TJ).
--   - TJ-TRANSJABODETABEK-2027 (Rp10.000): Transjabodetabek max 3-hour fare excluding Transbandara (valid_from = 2027-01-02).
--   - TJ-PAGI (Rp2.000, 05:00-07:00 WIB): preserved under Policy A3 (valid_to = NULL, estimated=true on >=2027-01-01).
--   - Cross-operator JakLingko (TJ BRT + MRT + LRT Jakarta): Rp2.500 + Rp250/km, max Rp10.000 / 3 hours.
-- Evidence: data/jakarta_2027_tariff_transition_sources.md
-- ============================================================================

BEGIN;

UPDATE fares
SET
  valid_to = DATE '2027-01-01',
  notes = 'Tarif Rp0 Mikrotrans berlaku hingga 1 Jan 2027 (termasuk periode Nataru); mulai 2 Jan 2027 beralih ke TJ-MIKRO-2027 Rp2.000 (Pergub DKI Jakarta No. 31/2026). Wajib tap-in/tap-out.',
  updated_at = NOW()
WHERE code = 'TJ-MIKRO'
  AND mode = 'transjakarta'
  AND region_code = 'jabodetabek';

INSERT INTO fares (
  code, mode, region_code, service_name, scheme,
  base_fare_idr, base_distance_km, step_fare_idr, step_distance_km, max_fare_idr,
  active_hours, valid_from, valid_to, is_active, notes
) VALUES
  (
    'TJ-REG-2027',
    'transjakarta',
    'jabodetabek',
    'BRT / Non-BRT Reguler (Pergub 31/2026)',
    'flat',
    5000, NULL, 0, NULL, 5000,
    '07:00-24:00',
    DATE '2027-01-02',
    NULL,
    TRUE,
    'Pergub DKI Jakarta No. 31 Tahun 2026 (berlaku 2 Jan 2027): tarif intramoda Transjakarta (BRT & Non-BRT) Rp5.000 berlaku hingga 3 jam termasuk perpindahan antar-layanan BRT/Non-BRT/Mikrotrans dengan kartu yang sama dan tap-in/tap-out wajib.'
  ),
  (
    'TJ-MIKRO-2027',
    'transjakarta',
    'jabodetabek',
    'Mikrotrans (Pergub 31/2026)',
    'flat',
    2000, NULL, 0, NULL, 2000,
    '00:00-24:00',
    DATE '2027-01-02',
    NULL,
    TRUE,
    'Pergub DKI Jakarta No. 31 Tahun 2026 (berlaku 2 Jan 2027): tarif Mikrotrans Rp2.000 berlaku hingga 3 jam (mandiri); jika melanjutkan ke Transjakarta BRT/Non-BRT dalam 3 jam total dibatasi Rp5.000 (tambah Rp3.000). Wajib tap-in/tap-out dengan kartu yang sama.'
  ),
  (
    'TJ-TRANSJABODETABEK-2027',
    'transjakarta',
    'jabodetabek',
    'Transjabodetabek (Pergub 31/2026)',
    'flat',
    10000, NULL, 0, NULL, 10000,
    '05:00-24:00',
    DATE '2027-01-02',
    NULL,
    TRUE,
    'Pergub DKI Jakarta No. 31 Tahun 2026 (berlaku 2 Jan 2027): tarif maksimal Transjabodetabek Rp10.000 untuk durasi hingga 3 jam (di luar Transbandara), termasuk perpindahan terintegrasi dengan Transjakarta/MRT/LRT. Wajib tap-in/tap-out dengan kartu yang sama.'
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
  service_label = 'Transjakarta, Mikrotrans & Transjabodetabek — Pergub DKI 31/2026 & Promo Nataru Rp1',
  source_name = 'Pemprov DKI Jakarta (Pergub No. 31 Tahun 2026), Berita Jakarta & PT Transportasi Jakarta',
  verified_at = DATE '2027-01-01',
  coverage_notes = 'Pergub DKI Jakarta No. 31/2026 berlaku efektif 2 Jan 2027: Transjakarta BRT/Non-BRT Rp5.000 (intramoda 3 jam), Mikrotrans Rp2.000 (3 jam; total maks Rp5.000 bersama TJ), Transjabodetabek maks Rp10.000 (3 jam, luar Transbandara), integrasi antarmoda TJ+MRT+LRT Rp2.500+Rp250/km maks Rp10.000 (3 jam). 1 Jan 2027 tetap transisi Nataru Rp1 (TJ-REG tidak tersedia, TJ-MIKRO Rp0). TJ-PAGI (05.00-07.00 WIB Rp2.000) dipertahankan Policy A3 (estimasi) hingga konfirmasi resmi.',
  updated_at = NOW()
WHERE code = 'fare-jakarta-2027-transition';

COMMIT;

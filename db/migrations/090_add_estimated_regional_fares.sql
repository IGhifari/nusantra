-- ============================================================================
-- Migration 090: Representative Estimated Regional Fares (Phase 16.3B)
-- ============================================================================
-- Adds explicitly estimated representative general adult fares for 4 single-hop
-- regional corridors where corroborated operator/OTA pricing is available:
--   1. BABEL-EXPRESS-BAHARI-EXEC (EB-PGK-TJQ, Rp260.000 est. Executive)
--   2. KALBAR-DAMRI-SINGKAWANG   (DM-PNK-SKW, Rp110.000 est. Executive AC)
--   3. KALBAR-DAMRI-SINTANG      (DM-PNK-STG, Rp160.000 est. Executive)
--   4. KALTENG-DAMRI-PKB         (DM-PR-PKB, Rp220.000 est. Patas/Executive)
--
-- Validity date note: valid_from = 2026-12-01 (valid_to = NULL) is an assumed
-- modeling baseline date aligned with existing schedule coverage (e.g. migration
-- 088), NOT an official operator tariff decree effective date.
--
-- Deferred (kept fare_unavailable): ACL (SS-MGL pairs), SU-DB (8-stop distance
-- band unverified), ASDP-MASIREI (3-port per-segment tariffs unverified).
-- ============================================================================

INSERT INTO fares (
  code, mode, region_code, service_name, scheme,
  base_fare_idr, base_distance_km, step_fare_idr, step_distance_km, max_fare_idr,
  active_hours, valid_from, valid_to, is_active, notes
) VALUES
  (
    'BABEL-EXPRESS-BAHARI-EXEC',
    'kapal_feri',
    'babel',
    'Express Bahari Pangkalbalam–Tanjung Pandan (Eksekutif)',
    'flat',
    260000, NULL, 0, NULL, 260000,
    '00:00-24:00',
    DATE '2026-12-01',
    NULL,
    TRUE,
    'Tarif acuan estimasi penumpang dewasa kelas Eksekutif Rp260.000 (kisaran Rp260.000-Rp262.000 termasuk asuransi Jasa Raharja & pas pelabuhan; VIP ~Rp310.000-Rp312.000). Sumber: expressbahari.com, RRI Sungailiat, IDN Times (diakses 2026-12-24). Konfirmasi harga aktual di Express Bahari Mobile.'
  ),
  (
    'KALBAR-DAMRI-SINGKAWANG',
    'damri',
    'kalbar',
    'DAMRI Pontianak–Singkawang (Eksekutif AC)',
    'flat',
    110000, NULL, 0, NULL, 110000,
    '00:00-24:00',
    DATE '2026-12-01',
    NULL,
    TRUE,
    'Tarif acuan estimasi penumpang umum DAMRI Eksekutif AC Pontianak-Singkawang Rp110.000 (kisaran Rp110.000-Rp120.000). Sumber: redbus.id & damri.co.id (diakses 2026-12-24). Konfirmasi harga aktual di DAMRI Apps.'
  ),
  (
    'KALBAR-DAMRI-SINTANG',
    'damri',
    'kalbar',
    'DAMRI Pontianak–Sintang (Eksekutif)',
    'flat',
    160000, NULL, 0, NULL, 160000,
    '00:00-24:00',
    DATE '2026-12-01',
    NULL,
    TRUE,
    'Tarif acuan estimasi penumpang umum DAMRI Eksekutif Pontianak-Sintang Rp160.000 (kisaran Rp160.000-Rp200.000 tergantung kelas/jam). Sumber: redbus.id & damri.co.id (diakses 2026-12-24). Konfirmasi harga aktual di DAMRI Apps.'
  ),
  (
    'KALTENG-DAMRI-PKB',
    'damri',
    'kalteng',
    'DAMRI Palangka Raya–Pangkalan Bun (Patas/Eksekutif)',
    'flat',
    220000, NULL, 0, NULL, 220000,
    '00:00-24:00',
    DATE '2026-12-01',
    NULL,
    TRUE,
    'Tarif acuan estimasi penumpang umum DAMRI Palangka Raya-Pangkalan Bun Rp220.000 (kisaran Rp220.000-Rp270.000 tergantung kelas Patas/Eksekutif). Sumber: redbus.id & damri.co.id (diakses 2026-12-24). Konfirmasi harga aktual di DAMRI Apps.'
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

UPDATE routes
SET
  fare_code = 'BABEL-EXPRESS-BAHARI-EXEC',
  service_warning = 'Jadwal reguler kapal cepat Express Bahari (PT Sakti Inti Makmur) setiap Senin, Rabu, Jumat, dan Minggu: Pangkalbalam 13:00 WIB -> Tanjung Pandan est. 17:30 WIB; Tanjung Pandan 07:00 WIB -> Pangkalbalam est. 11:30 WIB (estimasi durasi 4,5–5 jam; jadwal dapat berubah mengikuti cuaca atau periode libur Nataru). Tarif acuan kelas Eksekutif ~Rp260.000 (estimasi; VIP ~Rp310.000) — cek aplikasi Express Bahari Mobile atau loket pelabuhan. Jarak merupakan estimasi garis lurus.',
  updated_at = NOW()
WHERE external_id = 'babel:feri:express-bahari-pgk-tjq'
  AND region_code = 'babel';

UPDATE routes
SET fare_code = 'KALBAR-DAMRI-SINGKAWANG', updated_at = NOW()
WHERE external_id = 'kalbar:damri:singkawang'
  AND region_code = 'kalbar';

UPDATE routes
SET fare_code = 'KALBAR-DAMRI-SINTANG', updated_at = NOW()
WHERE external_id = 'kalbar:damri:sintang'
  AND region_code = 'kalbar';

UPDATE routes
SET fare_code = 'KALTENG-DAMRI-PKB', updated_at = NOW()
WHERE external_id = 'kalteng:damri:pangkalan-bun'
  AND region_code = 'kalteng';

-- Provenance updates below record source access date (2026-12-24) and estimated
-- fare notes while preserving status = 'partial' (not verified fixed tariffs).
UPDATE data_sources
SET
  verified_at = DATE '2026-12-24',
  coverage_notes = 'Jadwal reguler Mon/Wed/Fri/Sun Pangkalbalam 13:00 WIB & Tanjung Pandan 07:00 WIB (est. 270 mnt); tarif estimasi Eksekutif Rp260.000 (kisaran Rp260k-Rp262k; VIP Rp310k-Rp312k) via expressbahari.com, RRI Sungailiat & IDN Times.',
  updated_at = NOW()
WHERE code = 'babel-express-bahari-schedule'
  AND region_code = 'babel';

UPDATE data_sources
SET
  source_url = 'https://damri.co.id/id/tiket',
  verified_at = DATE '2026-12-24',
  coverage_notes = 'DAMRI Kalbar: DM-PNK-SKW est. Rp110.000 (kisaran Rp110k-Rp120k), DM-PNK-STG est. Rp160.000 (kisaran Rp160k-Rp200k) via redbus.id & damri.co.id.',
  updated_at = NOW()
WHERE code = 'kalbar-damri-expansion'
  AND region_code = 'kalbar';

UPDATE data_sources
SET
  source_url = 'https://damri.co.id/id/tiket',
  verified_at = DATE '2026-12-24',
  coverage_notes = 'DAMRI Kalteng: DM-PR-PKB est. Rp220.000 (kisaran Rp220k-Rp270k) via redbus.id & damri.co.id.',
  updated_at = NOW()
WHERE code = 'kalteng-damri-expansion'
  AND region_code = 'kalteng';

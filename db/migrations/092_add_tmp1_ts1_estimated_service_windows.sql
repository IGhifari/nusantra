-- ============================================================================
-- Migration 092: Estimated Operating Windows & Headway Disclosure for TMP-1 & TS1 (Phase 16.3C)
-- ============================================================================
-- Resolves 24-hour fallback availability for two daytime bus corridors that
-- previously lacked both explicit trips and route_service_windows:
--   1. riau:tmp:k1 (TMP-1, WIB): daily 06:00-20:00 WIB, est. headway 15 min (10-15 min range)
--   2. bali:ts:ts1 (TS1, WITA): weekday 06:30-20:30 WITA, weekend 07:00-20:00 WITA,
--      est. headway 30 min (30-60 min range)
--
-- Both corridors use strict daytime windows (is_assumed = FALSE) with
-- headway_estimated = TRUE and explicit service_warning disclosures (matching
-- TKR-2A, TLP-TKG, SB-TRK-TJS) so 03:00 / after-closing departures are blocked
-- with next_service_depart_at while disclosing estimated headways & schedules.
-- Preserves all fares, stops, route_stops, transfers, and shapes unchanged.
-- ============================================================================

BEGIN;

INSERT INTO route_service_windows (
  route_id, day_type, start_minute, end_minute, headway_minutes,
  is_assumed, headway_estimated, source_name, source_url, verified_at, notes
)
SELECT
  r.id,
  'all',
  360,
  1200,
  15.00,
  FALSE,
  TRUE,
  'Pemko Pekanbaru / Dishub Kota Pekanbaru (corroborated operational hours)',
  'https://www.pekanbaru.go.id/berkas_file/majalah/emag-2025-01-103-30643.pdf',
  DATE '2026-12-24',
  'Estimasi jam operasional harian 06:00-20:00 WIB dan headway ~15 menit (kisaran 10-15 mnt; bus terakhir ~19:10-20:00 WIB; hari libur dapat lebih singkat).'
FROM routes r
WHERE r.external_id = 'riau:tmp:k1'
ON CONFLICT (route_id, day_type, start_minute, end_minute) DO UPDATE SET
  headway_minutes = EXCLUDED.headway_minutes,
  is_assumed = EXCLUDED.is_assumed,
  headway_estimated = EXCLUDED.headway_estimated,
  source_name = EXCLUDED.source_name,
  source_url = EXCLUDED.source_url,
  verified_at = EXCLUDED.verified_at,
  notes = EXCLUDED.notes;

UPDATE routes
SET
  avg_headway_minutes = 15.00,
  headway_estimated = TRUE,
  service_warning = 'Jam operasional estimasi 06:00–20:00 WIB (bus terakhir ~19:10–20:00 WIB; headway perkiraan ~10–15 menit, dapat berubah pada hari libur). Pemodelan satu arah Pandau -> Ramayana STC; konfirmasi jadwal di Dishub Kota Pekanbaru.',
  updated_at = NOW()
WHERE external_id = 'riau:tmp:k1'
  AND region_code = 'riau';

INSERT INTO route_service_windows (
  route_id, day_type, start_minute, end_minute, headway_minutes,
  is_assumed, headway_estimated, source_name, source_url, verified_at, notes
)
SELECT
  r.id,
  v.day_type,
  v.start_minute,
  v.end_minute,
  30.00,
  FALSE,
  TRUE,
  'Dishub Provinsi Bali / Trans Sarbagita (corroborated operational hours)',
  'https://dishub.baliprov.go.id/sejarah-baru-transportasi-bali-bus-listrik-trans-sarbagita-mulai-beroperasi',
  DATE '2026-12-24',
  v.notes
FROM routes r
CROSS JOIN (
  VALUES
    ('weekday', 390, 1230, 'Estimasi jam operasional hari kerja 06:30-20:30 WITA dan headway ~30 menit (kisaran 30-60 mnt; ritase bus listrik dapat menyesuaikan).'),
    ('weekend', 420, 1200, 'Estimasi jam operasional akhir pekan/libur 07:00-20:00 WITA dan headway ~30 menit (kisaran 30-60 mnt; ritase bus listrik dapat menyesuaikan).')
) AS v(day_type, start_minute, end_minute, notes)
WHERE r.external_id = 'bali:ts:ts1'
ON CONFLICT (route_id, day_type, start_minute, end_minute) DO UPDATE SET
  headway_minutes = EXCLUDED.headway_minutes,
  is_assumed = EXCLUDED.is_assumed,
  headway_estimated = EXCLUDED.headway_estimated,
  source_name = EXCLUDED.source_name,
  source_url = EXCLUDED.source_url,
  verified_at = EXCLUDED.verified_at,
  notes = EXCLUDED.notes;

UPDATE routes
SET
  avg_headway_minutes = 30.00,
  headway_estimated = TRUE,
  service_warning = 'Jam operasional estimasi Trans Sarbagita TS1: Senin–Jumat ~06:30–20:30 WITA, Sabtu–Minggu ~07:00–20:00 WITA (headway perkiraan ~30–60 menit; ritase bus listrik dapat berubah). Pemodelan satu arah GOR Ngurah Rai -> GWK; tetap wajib tap kartu uang elektronik (Rp0 selama program).',
  updated_at = NOW()
WHERE external_id = 'bali:ts:ts1'
  AND region_code = 'bali';

UPDATE data_sources
SET
  verified_at = DATE '2026-12-24',
  coverage_notes = '27 halte, hanya satu arah Pandau -> Ramayana STC. Tarif umum Rp4.000; jam operasional estimasi 06:00-20:00 WIB dan headway perkiraan ~15 mnt (kisaran 10-15 mnt; migrasi 092).',
  updated_at = NOW()
WHERE code = 'riau-tmp-k1'
  AND region_code = 'riau';

UPDATE data_sources
SET
  verified_at = DATE '2026-12-24',
  coverage_notes = '29 halte satu arah GOR Ngurah Rai -> GWK. Tarif Rp0 program bus listrik (wajib tap kartu); jam operasional estimasi Senin-Jumat 06:30-20:30 WITA, Sabtu-Minggu 07:00-20:00 WITA, headway perkiraan ~30 mnt (kisaran 30-60 mnt; migrasi 092).',
  updated_at = NOW()
WHERE code = 'bali-ts1'
  AND region_code = 'bali';

COMMIT;

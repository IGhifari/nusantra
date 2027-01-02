-- ============================================================================
-- Migration 098: Pergub DKI Jakarta No. 31/2026 — Expire TJ-PAGI & JDIH Provenance
-- ============================================================================
-- Verified against official full-text Pergub Provinsi DKI Jakarta No. 31 Tahun 2026
-- (Berita Daerah Provinsi DKI Jakarta Tahun 2026 Nomor 62012, ditetapkan 23 Des 2026,
--  diundangkan 28 Des 2026; JDIH DKI Jakarta dokumen/detail/15203, PDF 2026PERGUB003131.pdf):
--   - Pasal 12: Revokes Pergub No. 97 Tahun 2018 (eliminating legacy Rp2.000 TJ-PAGI tier).
--   - Pasal 13: Effective 1 Jan 2027 (with 1 Jan 2027 Nataru Rp1 promo; regular collection 2 Jan 2027).
--   - Lampiran 1.a: Flat 24-hour BRT/Non-BRT Rp5.000, Mikrotrans Rp2.000, Transjabodetabek Rp10.000.
--   - Preserves 100% of historical 2026 TJ-PAGI (Rp2.000, 05:00-06:59 WIB) through 2026-12-31.
-- Additive, idempotent migration.
-- ============================================================================

BEGIN;

UPDATE fares
SET
  valid_to = DATE '2026-12-31',
  pricing_details = COALESCE(pricing_details, '{}'::jsonb) || jsonb_build_object(
    'superseded_by', 'TJ-REG-2027',
    'superseded_reason', 'Pergub DKI Jakarta No. 31/2026 Pasal 12 & Lampiran 1.a (tarif datar 24 jam Rp5.000)'
  ),
  notes = 'Tarif pagi Rp2.000 (05:00-07:00 WIB, Pergub 97/2018) berlaku hingga 31 Des 2026; dicabut oleh Pergub DKI Jakarta No. 31/2026 Pasal 12 dan digantikan tarif datar Rp5.000 (TJ-REG-2027) mulai 2 Jan 2027 (1 Jan 2027 promo Nataru Rp1).',
  updated_at = NOW()
WHERE code = 'TJ-PAGI'
  AND mode = 'transjakarta'
  AND region_code = 'jabodetabek';

UPDATE fares
SET
  pricing_details = COALESCE(pricing_details, '{}'::jsonb) || jsonb_build_object(
    'superseded_by', 'TJ-REG-2027',
    'superseded_reason', 'Pergub DKI Jakarta No. 31/2026 Pasal 12 & Lampiran 1.a'
  ),
  updated_at = NOW()
WHERE code = 'TJ-REG'
  AND mode = 'transjakarta'
  AND region_code = 'jabodetabek';

UPDATE fares
SET
  active_hours = '00:00-24:00',
  notes = 'Pergub DKI Jakarta No. 31 Tahun 2026 (Pasal 5-7, Lampiran 1.a-1.b; berlaku 2 Jan 2027): tarif datar 24 jam (termasuk pagi & AMARI) intramoda Transjakarta BRT/Non-BRT Rp5.000 untuk periode perjalanan paling lama 3 jam (transaksi pertama s.d. transaksi terakhir, uang elektronik/kartu yang sama).',
  updated_at = NOW()
WHERE code = 'TJ-REG-2027'
  AND mode = 'transjakarta'
  AND region_code = 'jabodetabek';

UPDATE data_sources
SET
  source_name = 'JDIH Provinsi DKI Jakarta — Pergub DKI Jakarta No. 31 Tahun 2026 (Berita Daerah 2026 No. 62012) & PT Transportasi Jakarta',
  source_url = 'https://jdih.jakarta.go.id/dokumen/detail/15203/peraturan-gubernur-nomor-31-tahun-2026tentang-tarif-layanan-angkutan-penumpang-umum-transjakarta',
  verified_at = DATE '2027-01-02',
  coverage_notes = 'Naskah resmi Pergub DKI No. 31/2026 (2026PERGUB003131.pdf, ditetapkan 23 Des 2026, diundangkan 28 Des 2026): Pasal 12 mencabut Pergub 97/2018 (TJ-PAGI berakhir 31 Des 2026); Lampiran 1.a menetapkan tarif datar 24 jam BRT/Non-BRT Rp5.000, Mikrotrans Rp2.000, Transjabodetabek Rp10.000 (pengecualian halte BRT-ke-BRT Rp5.000 pada Pasal 8 ayat 2); Pasal 7 ayat 2 menetapkan periode perjalanan paling lama 3 jam dari transaksi pertama s.d. transaksi terakhir. Lihat data/jakarta_2027_tariff_transition_sources.md.',
  status = 'verified'
WHERE code = 'fare-jakarta-2027-transition';

COMMIT;

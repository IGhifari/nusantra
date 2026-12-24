-- ============================================================================
-- Migration 091: Jakarta 2027 Tariff Transition & Nataru Rp1 Provenance (Phase 16.3D / 16.3D.1)
-- ============================================================================
-- Policy A2 for Transjakarta & Transjabodetabek regular tariff (TJ-REG):
--   Pemprov DKI Jakarta confirmed the regular Transjakarta & Transjabodetabek
--   tariff adjustment takes effect 2027-01-01 (replacing Rp3.500), while the
--   final replacement nominal has not yet been officially enacted (DTKJ Rp5.000
--   remains a recommendation). Expire TJ-REG on 2026-12-31 so regular-hour
--   journeys on or after 2027-01-01 return fare_unavailable.
--
-- Policy A3 for Transjakarta morning tariff (TJ-PAGI, 05:00-07:00 WIB):
--   Official announcements do not explicitly confirm expiry of the Rp2.000
--   morning tier. Preserve TJ-PAGI (valid_to = NULL) strictly for 05:00-06:59
--   WIB with estimated=true and pending-adjustment uncertainty disclosure from
--   2027-01-01 onward (never leaked into regular hours).
--
-- Policy A4 (unaffected, preserved as valid_to = NULL):
--   TJ-MIKRO (Rp0), MRT-REG (Pergub DKI 34/2019), LRT-JKT (Rp5.000),
--   LRT-JB-PEAK / LRT-JB-OFFPEAK, KRL-REG, and all Bodetabek/regional fares.
-- ============================================================================

UPDATE fares
SET
  valid_to = DATE '2026-12-31',
  notes = 'Tarif reguler Rp3.500 berlaku hingga 31 Des 2026. Penyesuaian tarif Transjakarta & Transjabodetabek mulai 1 Jan 2027 telah diumumkan Pemprov DKI Jakarta, namun nominal final belum ditetapkan resmi (usulan DTKJ Rp5.000 belum berlaku); mulai 1 Jan 2027 tarif reguler ditampilkan belum tersedia. Promo khusus Nataru Rp1 Pemprov DKI berlaku 24-25 Des 2026 & 31 Des 2026-1 Jan 2027 (tidak termasuk total tarif perencana).',
  updated_at = NOW()
WHERE code = 'TJ-REG'
  AND mode = 'transjakarta'
  AND region_code = 'jabodetabek';

UPDATE fares
SET
  valid_to = NULL,
  notes = 'Tarif khusus pagi Rp2.000 (05.00-07.00 WIB). Kebijakan tarif pagi setelah penyesuaian tarif Transjakarta 1 Jan 2027 belum dikonfirmasi resmi (Policy A3: dipertahankan sebagai estimasi dengan peringatan ketidakpastian mulai 1 Jan 2027).',
  updated_at = NOW()
WHERE code = 'TJ-PAGI'
  AND mode = 'transjakarta'
  AND region_code = 'jabodetabek';

INSERT INTO data_sources (
  code, mode, region_code, service_label, source_name, source_url, doc_path, status, verified_at, coverage_notes
) VALUES (
  'fare-jakarta-2027-transition',
  'transjakarta',
  'jabodetabek',
  'Transjakarta & Transjabodetabek — Transisi Tarif 2027 & Promo Nataru Rp1',
  'Pemprov DKI Jakarta & PT Transportasi Jakarta (Transjakarta)',
  'https://transjakarta.co.id/berita/pemprov-dki-jakarta-dan-transjakarta-hadirkan-tarif-khusus-rp1-selama-libur-natal-dan-tahun-baru',
  'data/jakarta_2027_tariff_transition_sources.md',
  'partial',
  DATE '2026-12-24',
  'TJ-REG (Rp3.500) berakhir 2026-12-31 (Policy A2: tarif reguler belum tersedia mulai 2027-01-01 menunggu Pergub nominal baru); TJ-PAGI (Rp2.000, 05.00-07.00 WIB) dipertahankan dengan peringatan ketidakpastian mulai 2027-01-01 (Policy A3); TJ-MIKRO, MRT-REG, LRT-JKT, LRT Jabodebek, & KRL tetap aktif. Promo tarif khusus Rp1 Pemprov DKI (diumumkan 23 Des 2026) berlaku 24-25 Des 2026 & 31 Des 2026-1 Jan 2027 untuk layanan berbayar Transjakarta, MRT Jakarta, dan LRT Jakarta (Mikrotrans tetap Rp0).'
)
ON CONFLICT (code) DO UPDATE SET
  mode = EXCLUDED.mode,
  region_code = EXCLUDED.region_code,
  service_label = EXCLUDED.service_label,
  source_name = EXCLUDED.source_name,
  source_url = EXCLUDED.source_url,
  doc_path = EXCLUDED.doc_path,
  status = EXCLUDED.status,
  verified_at = EXCLUDED.verified_at,
  coverage_notes = EXCLUDED.coverage_notes,
  updated_at = NOW();

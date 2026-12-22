-- Phase 15.10B: Activate Madura first passenger corridor — Trans Jatim Koridor 5 Cakraningrat
-- (Terminal Purabaya <-> Terminal Bangkalan via Jembatan Suramadu, WIB Asia/Jakarta UTC+7).
-- Reuses existing Terminal Purabaya (sby:tj:11126772859) directly: zero duplicated stops, zero artificial transfers,
-- no fabricated intermediate stops or route_shapes. Terminal-to-terminal partial coverage explicitly disclosed.

BEGIN;

INSERT INTO regions (code, name, island, timezone, center_lat, center_lng, default_zoom, status)
VALUES ('madura', 'Madura', 'Jawa', 'Asia/Jakarta', -7.053, 112.733, 11, 'active')
ON CONFLICT (code) DO UPDATE SET
  name = EXCLUDED.name,
  island = EXCLUDED.island,
  timezone = EXCLUDED.timezone,
  center_lat = EXCLUDED.center_lat,
  center_lng = EXCLUDED.center_lng,
  default_zoom = EXCLUDED.default_zoom,
  status = 'active';

INSERT INTO stops (external_id, code, name, mode, region_code, latitude, longitude, is_active, metadata)
VALUES (
  'madura:tj:bangkalan',
  'BKL',
  'Terminal Bangkalan',
  'trans_jatim',
  'madura',
  -7.0526345,
  112.7326847,
  TRUE,
  '{"osm_way":548083065,"facility_type":"bus_terminal","city":"Bangkalan","island":"Madura"}'::jsonb
)
ON CONFLICT (external_id) DO UPDATE SET
  code = EXCLUDED.code,
  name = EXCLUDED.name,
  mode = EXCLUDED.mode,
  region_code = EXCLUDED.region_code,
  latitude = EXCLUDED.latitude,
  longitude = EXCLUDED.longitude,
  is_active = TRUE,
  metadata = EXCLUDED.metadata;

-- Published general cashless fare Rp5.000 (student/santri/lansia/disabilitas Rp2.500 with ID not auto-applied).
INSERT INTO fares (code, mode, region_code, service_name, scheme, base_fare_idr, step_fare_idr, max_fare_idr, pricing_details, active_hours, valid_from, is_active, notes)
VALUES (
  'MADURA-TRANS-JATIM',
  'trans_jatim',
  'madura',
  'Trans Jatim Koridor 5 Cakraningrat (Umum)',
  'flat',
  5000,
  0,
  5000,
  '{"fare_class":"general_public","student_eligible_fare_idr":2500,"payment":"cashless_qris_emoney","cashless_required":true}'::jsonb,
  '05:00-21:00',
  DATE '2026-09-15',
  TRUE,
  'Tarif umum datar Trans Jatim Koridor 5 Cakraningrat (Purabaya–Bangkalan) Rp5.000 non-tunai (QRIS/uang elektronik); tarif pelajar/mahasiswa/santri/lansia/disabilitas Rp2.500 dengan kartu identitas tidak diterapkan otomatis.'
)
ON CONFLICT (code) DO UPDATE SET
  service_name = EXCLUDED.service_name,
  base_fare_idr = EXCLUDED.base_fare_idr,
  max_fare_idr = EXCLUDED.max_fare_idr,
  pricing_details = EXCLUDED.pricing_details,
  active_hours = EXCLUDED.active_hours,
  valid_from = EXCLUDED.valid_from,
  is_active = TRUE,
  notes = EXCLUDED.notes,
  updated_at = NOW();

INSERT INTO routes (external_id, code, name, mode, region_code, color_hex, avg_headway_minutes, avg_stop_minutes, fare_code, headway_estimated, service_warning, is_active)
VALUES (
  'madura:tj:k5',
  'TJ-K5',
  'Trans Jatim K5 Cakraningrat (Purabaya – Bangkalan)',
  'trans_jatim',
  'madura',
  '#365B12',
  18,
  100,
  'MADURA-TRANS-JATIM',
  TRUE,
  'Cakupan parsial terminal-ke-terminal (Terminal Purabaya – Terminal Bangkalan via Jembatan Suramadu; halte antara belum dimodelkan). Waktu tempuh (~100 menit, jarak jalan ~59 km) dan headway (15–20 menit, dimodelkan 18 menit) merupakan estimasi. Jam operasional 05:00–21:00 WIB merujuk jam layanan umum; cek aplikasi Trans Jatim untuk keberangkatan terakhir. Pembayaran non-tunai (QRIS/uang elektronik) Rp5.000 umum (Rp2.500 pelajar/santri dengan identitas).',
  TRUE
)
ON CONFLICT (external_id) DO UPDATE SET
  code = EXCLUDED.code,
  name = EXCLUDED.name,
  mode = EXCLUDED.mode,
  region_code = EXCLUDED.region_code,
  color_hex = EXCLUDED.color_hex,
  avg_headway_minutes = EXCLUDED.avg_headway_minutes,
  avg_stop_minutes = EXCLUDED.avg_stop_minutes,
  fare_code = EXCLUDED.fare_code,
  headway_estimated = TRUE,
  service_warning = EXCLUDED.service_warning,
  is_active = TRUE;

DELETE FROM route_stops
WHERE route_id = (SELECT id FROM routes WHERE external_id = 'madura:tj:k5');

-- Source-supported road distance ~59.00 km and estimated duration 100 minutes in both directions.
WITH r AS (SELECT id FROM routes WHERE external_id = 'madura:tj:k5'),
     s_prb AS (SELECT id FROM stops WHERE external_id = 'sby:tj:11126772859'),
     s_bkl AS (SELECT id FROM stops WHERE external_id = 'madura:tj:bangkalan')
INSERT INTO route_stops (route_id, direction_id, stop_id, stop_sequence, distance_from_prev_km, cumulative_distance_km, est_minutes_from_prev)
SELECT r.id, 0, s_prb.id, 1, 0, 0, 0 FROM r, s_prb
UNION ALL
SELECT r.id, 0, s_bkl.id, 2, 59.00, 59.00, 100 FROM r, s_bkl
UNION ALL
SELECT r.id, 1, s_bkl.id, 1, 0, 0, 0 FROM r, s_bkl
UNION ALL
SELECT r.id, 1, s_prb.id, 2, 59.00, 59.00, 100 FROM r, s_prb;

DELETE FROM route_service_windows
WHERE route_id = (SELECT id FROM routes WHERE external_id = 'madura:tj:k5');

INSERT INTO route_service_windows (route_id, day_type, start_minute, end_minute, headway_minutes, is_assumed, headway_estimated, source_name, source_url, verified_at, notes)
SELECT
  r.id,
  'all',
  300,
  1260,
  18,
  FALSE,
  TRUE,
  'Dishub Jatim / IDN Times (Trans Jatim Koridor 5 Cakraningrat)',
  'https://www.idntimes.com/travel/destination/cara-ke-bangkalan-dari-terminal-bungurasih-naik-trans-jatim-mudah-untuk-pemula-c1c2-01-gcvvx-n46cnw',
  DATE '2026-12-22',
  'Layanan harian 05:00–21:00 WIB dengan headway estimasi 15–20 menit (dimodelkan 18 menit; jam sibuk ±13 menit). Jam tutup 21:00 WIB merujuk jam operasional umum.'
FROM routes r
WHERE r.external_id = 'madura:tj:k5';

INSERT INTO data_sources (code, mode, region_code, service_label, source_name, source_url, license, verified_at, coverage_notes, doc_path, status)
VALUES
  (
    'madura-trans-jatim-k5-schedule-fare',
    'trans_jatim',
    'madura',
    'Trans Jatim Koridor 5 Cakraningrat (Purabaya – Bangkalan) — Jadwal & Tarif',
    'Dishub Jawa Timur via IDN Times & ANTARA Jatim',
    'https://www.idntimes.com/travel/destination/cara-ke-bangkalan-dari-terminal-bungurasih-naik-trans-jatim-mudah-untuk-pemula-c1c2-01-gcvvx-n46cnw',
    'Operational facts attributed to published regional reporting',
    DATE '2026-12-22',
    'Layanan harian 05:00–21:00 WIB, headway estimasi 15–20 menit (dimodelkan 18 menit, headway_estimated=TRUE), durasi ~100 menit, jarak jalan ~59 km via Suramadu. Tarif umum datar Rp5.000 non-tunai (pelajar/santri Rp2.500 informasional). Cakupan parsial terminal-ke-terminal.',
    'data/madura_trans_jatim_sources.md',
    'partial'
  ),
  (
    'madura-trans-jatim-k5-terminals-osm',
    'trans_jatim',
    'madura',
    'Trans Jatim Koridor 5 — Terminal Purabaya & Terminal Bangkalan',
    'OpenStreetMap contributors',
    'https://www.openstreetmap.org/way/548083065',
    'OSM geography: ODbL 1.0',
    DATE '2026-12-22',
    'Menggunakan ulang Terminal Purabaya (sby:tj:11126772859) di Surabaya Raya tanpa duplikasi dan menambahkan Terminal Bangkalan (OSM way/548083065, -7.0526345, 112.7326847). Tanpa halte antara dan tanpa route_shapes.',
    'data/madura_trans_jatim_sources.md',
    'partial'
  )
ON CONFLICT (code) DO UPDATE SET
  service_label = EXCLUDED.service_label,
  source_name = EXCLUDED.source_name,
  source_url = EXCLUDED.source_url,
  coverage_notes = EXCLUDED.coverage_notes,
  verified_at = EXCLUDED.verified_at,
  doc_path = EXCLUDED.doc_path,
  status = EXCLUDED.status;

COMMIT;

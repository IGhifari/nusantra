-- Phase 15.8B: Activate North Maluku (malut, WIT Asia/Jayapura UTC+9) first passenger corridor:
-- KM Express Cantika 08 (PT Pelayaran Dharma Indah), Pelabuhan Ahmad Yani (Ternate) <-> Pelabuhan Guraping (Sofifi).
-- Additive, idempotent, external_id-scoped migration. No route_shapes (unverified sailing track omitted),
-- no artificial transfers, no assumed service windows, no Friday-Sunday sailings (vessel serves Jailolo Fri-Sun).

BEGIN;

INSERT INTO regions (code, name, island, timezone, center_lat, center_lng, default_zoom, status)
VALUES ('malut', 'Maluku Utara', 'Maluku', 'Asia/Jayapura', 0.769, 127.492, 11, 'active')
ON CONFLICT (code) DO UPDATE SET
  name = EXCLUDED.name,
  island = EXCLUDED.island,
  timezone = EXCLUDED.timezone,
  center_lat = EXCLUDED.center_lat,
  center_lng = EXCLUDED.center_lng,
  default_zoom = EXCLUDED.default_zoom,
  status = 'active';

INSERT INTO stops (external_id, code, name, mode, region_code, latitude, longitude, is_active, metadata)
VALUES
  (
    'malut:feri:ahmad-yani',
    'TTE-AY',
    'Pelabuhan Ahmad Yani (Ternate)',
    'kapal_feri',
    'malut',
    0.7800995,
    127.3883475,
    TRUE,
    '{"osm_node":6766602991,"facility_type":"passenger_port","city":"Ternate"}'::jsonb
  ),
  (
    'malut:feri:guraping',
    'SOF-GRP',
    'Pelabuhan Guraping (Sofifi)',
    'kapal_feri',
    'malut',
    0.7581385,
    127.5948685,
    TRUE,
    '{"osm_pier_ways":[897475225,897475224],"facility_type":"representative_passenger_pier","city":"Sofifi"}'::jsonb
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

-- Published general executive fare Rp65.000 (VIP Rp80.000 not default; ASN/POLRI discounts & temporary subsidies excluded).
INSERT INTO fares (code, mode, region_code, service_name, scheme, base_fare_idr, step_fare_idr, max_fare_idr, pricing_details, active_hours, valid_from, is_active, notes)
VALUES (
  'MALUT-CANTIKA-08-EXEC',
  'kapal_feri',
  'malut',
  'KM Express Cantika 08 (Eksekutif Umum)',
  'flat',
  65000,
  0,
  65000,
  '{"fare_class":"executive_general","vip_fare_idr":80000,"excluded_discounts":["ASN","POLRI","temporary_holiday_subsidy"]}'::jsonb,
  '07:00-17:00',
  DATE '2026-02-15',
  TRUE,
  'Tarif umum Kelas Eksekutif KM Express Cantika 08 Ternate–Sofifi Rp65.000 (narasitimur.id 2026-02-14 & kalesang.id 2025-12-30; estimasi, konfirmasi ke operator).'
)
ON CONFLICT (code) DO UPDATE SET
  service_name = EXCLUDED.service_name,
  base_fare_idr = EXCLUDED.base_fare_idr,
  max_fare_idr = EXCLUDED.max_fare_idr,
  pricing_details = EXCLUDED.pricing_details,
  active_hours = EXCLUDED.active_hours,
  is_active = TRUE,
  notes = EXCLUDED.notes,
  updated_at = NOW();

INSERT INTO routes (external_id, code, name, mode, region_code, color_hex, avg_headway_minutes, avg_stop_minutes, fare_code, headway_estimated, service_warning, is_active)
VALUES (
  'malut:feri:cantika-08',
  'EC08-TTE-SOF',
  'KM Express Cantika 08 (Ternate – Sofifi)',
  'kapal_feri',
  'malut',
  '#0284C7',
  60,
  30,
  'MALUT-CANTIKA-08-EXEC',
  FALSE,
  'Jadwal KM Express Cantika 08 berdasarkan publikasi Februari 2026 dan belum dikonfirmasi ulang. Waktu tempuh sekitar 30 menit. Konfirmasi jadwal, tarif, dan dermaga sebelum perjalanan. Jarak peta merupakan estimasi garis lurus.',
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
  headway_estimated = FALSE,
  service_warning = EXCLUDED.service_warning,
  is_active = TRUE;

DELETE FROM route_stops
WHERE route_id = (SELECT id FROM routes WHERE external_id = 'malut:feri:cantika-08');

WITH r AS (SELECT id FROM routes WHERE external_id = 'malut:feri:cantika-08'),
     s_ay AS (SELECT id, geom FROM stops WHERE external_id = 'malut:feri:ahmad-yani'),
     s_gr AS (SELECT id, geom FROM stops WHERE external_id = 'malut:feri:guraping'),
     dist AS (SELECT ROUND((ST_Distance(s_ay.geom, s_gr.geom) / 1000.0)::numeric, 2) AS km FROM s_ay, s_gr)
INSERT INTO route_stops (route_id, direction_id, stop_id, stop_sequence, distance_from_prev_km, cumulative_distance_km, est_minutes_from_prev)
SELECT r.id, 0, s_ay.id, 1, 0, 0, 0 FROM r, s_ay
UNION ALL
SELECT r.id, 0, s_gr.id, 2, dist.km, dist.km, 30 FROM r, s_gr, dist
UNION ALL
SELECT r.id, 1, s_gr.id, 1, 0, 0, 0 FROM r, s_gr
UNION ALL
SELECT r.id, 1, s_ay.id, 2, dist.km, dist.km, 30 FROM r, s_ay, dist;

DELETE FROM route_trip_stops
WHERE route_id = (SELECT id FROM routes WHERE external_id = 'malut:feri:cantika-08');

-- Explicit Monday-Thursday scheduled trips (service_days = 30: Mon=2 + Tue=4 + Wed=8 + Thu=16; Sun=1, Fri=32, Sat=64 excluded).
-- Direction 0: Ahmad Yani (Ternate) 07:00 WIT (420) -> Guraping (Sofifi) 07:30 WIT (450).
-- Direction 1: Guraping (Sofifi) 16:30 WIT (990) -> Ahmad Yani (Ternate) 17:00 WIT (1020).
WITH r AS (SELECT id FROM routes WHERE external_id = 'malut:feri:cantika-08'),
     s_ay AS (SELECT id FROM stops WHERE external_id = 'malut:feri:ahmad-yani'),
     s_gr AS (SELECT id FROM stops WHERE external_id = 'malut:feri:guraping')
INSERT INTO route_trip_stops (route_id, direction_id, trip_code, stop_id, valid_from, arrival_minute, departure_minute, time_estimated, service_days)
SELECT r.id, 0, 'EC08-TTE-SOF-0700', s_ay.id, DATE '2026-02-15', 420, 420, TRUE, 30 FROM r, s_ay
UNION ALL
SELECT r.id, 0, 'EC08-TTE-SOF-0700', s_gr.id, DATE '2026-02-15', 450, 450, TRUE, 30 FROM r, s_gr
UNION ALL
SELECT r.id, 1, 'EC08-SOF-TTE-1630', s_gr.id, DATE '2026-02-15', 990, 990, TRUE, 30 FROM r, s_gr
UNION ALL
SELECT r.id, 1, 'EC08-SOF-TTE-1630', s_ay.id, DATE '2026-02-15', 1020, 1020, TRUE, 30 FROM r, s_ay;

INSERT INTO data_sources (code, mode, region_code, service_label, source_name, source_url, license, verified_at, coverage_notes, doc_path, status)
VALUES
  (
    'malut-cantika-08-timetable',
    'kapal_feri',
    'malut',
    'KM Express Cantika 08 (Ternate – Sofifi) — Jadwal & Tarif',
    'PT Pelayaran Dharma Indah via NarasiTimur / Tandaseru / Kalesang',
    'https://www.narasitimur.id/2026/02/14/km-express-cantika-08-beroperasi-kembali-berikut-jam-keberangkatan-dan-harga-tiket/',
    'Operational facts attributed to published local reporting',
    DATE '2026-12-20',
    'Jadwal reguler Senin–Kamis (service_days=30): Ternate 07:00 WIT -> Sofifi 07:30 WIT dan Sofifi 16:30 WIT -> Ternate 17:00 WIT (estimasi 30 mnt); Jumat–Minggu tidak diaktifkan (melayani Jailolo). Tarif Eksekutif Umum Rp65.000 (estimasi).',
    'data/malut_cantika_sources.md',
    'partial'
  ),
  (
    'malut-cantika-08-facilities',
    'kapal_feri',
    'malut',
    'KM Express Cantika 08 — Fasilitas Pelabuhan Ahmad Yani & Guraping',
    'ANTARA Foto / OpenStreetMap contributors / idalamat.com',
    'https://www.antarafoto.com/view/2864468/high-speed-boat-serves-the-ternate-sofifi-crossing',
    'OSM geography: ODbL 1.0; passenger facility evidence separately attributed',
    DATE '2026-12-20',
    'Pelabuhan Ahmad Yani Ternate (OSM node/6766602991) dan Pelabuhan Guraping Sofifi (koordinat representatif di dekat OSM pier way/897475225 & way/897475224). Jarak lurus PostGIS ~23,12 km; tanpa route_shapes dan tanpa transfer buatan.',
    'data/malut_cantika_sources.md',
    'partial'
  )
ON CONFLICT (code) DO UPDATE SET
  service_label = EXCLUDED.service_label,
  source_name = EXCLUDED.source_name,
  source_url = EXCLUDED.source_url,
  coverage_notes = EXCLUDED.coverage_notes,
  verified_at = EXCLUDED.verified_at,
  status = EXCLUDED.status,
  updated_at = NOW();

COMMIT;

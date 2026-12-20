-- Phase 15.8D: Additional Maluku Connectivity — North Maluku (malut, WIT Asia/Jayapura UTC+9):
-- KM Express Cantika 08 (PT Pelayaran Dharma Indah), Pelabuhan Ahmad Yani (Ternate) <-> Pelabuhan Jailolo (Halmahera Barat).
-- Route code: EC08-TTE-JLO (external_id: malut:feri:cantika-08-jailolo).
-- Reuses existing confirmed stop malut:feri:ahmad-yani (OSM node/6766602991); adds Pelabuhan Jailolo (OSM node/9598470757).
-- Explicit Friday-Sunday scheduled trips ONLY (service_days = 97: Sun=1 + Fri=32 + Sat=64), mutually exclusive with
-- EC08-TTE-SOF (Mon-Thu, service_days = 30) so the same vessel never has overlapping trips.
-- Additive, idempotent, external_id-scoped migration. No route_shapes (unverified sea track omitted), no artificial transfers.

BEGIN;

INSERT INTO stops (external_id, code, name, mode, region_code, latitude, longitude, is_active, metadata)
VALUES (
  'malut:feri:jailolo',
  'JLO-PLB',
  'Pelabuhan Jailolo',
  'kapal_feri',
  'malut',
  1.0573369,
  127.4698239,
  TRUE,
  '{"osm_node":9598470757,"osm_pier_way":202715876,"facility_type":"passenger_port","city":"Jailolo"}'::jsonb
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

-- Published general executive fare Rp100.000 (VIP Rp150.000 not default; temporary holiday subsidies excluded).
INSERT INTO fares (code, mode, region_code, service_name, scheme, base_fare_idr, step_fare_idr, max_fare_idr, pricing_details, active_hours, valid_from, is_active, notes)
VALUES (
  'MALUT-CANTIKA-08-JAILOLO-EXEC',
  'kapal_feri',
  'malut',
  'KM Express Cantika 08 Ternate – Jailolo (Eksekutif Umum)',
  'flat',
  100000,
  0,
  100000,
  '{"fare_class":"executive_general","vip_fare_idr":150000,"excluded_discounts":["temporary_holiday_subsidy"]}'::jsonb,
  '08:00-17:30',
  DATE '2026-02-15',
  TRUE,
  'Tarif umum Kelas Eksekutif KM Express Cantika 08 Ternate–Jailolo Rp100.000 (VIP Rp150.000; narasitimur.id 2026-02-14 & kalesang.id 2025-12-30; estimasi, konfirmasi ke operator).'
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
  'malut:feri:cantika-08-jailolo',
  'EC08-TTE-JLO',
  'KM Express Cantika 08 (Ternate – Jailolo)',
  'kapal_feri',
  'malut',
  '#0284C7',
  60,
  55,
  'MALUT-CANTIKA-08-JAILOLO-EXEC',
  FALSE,
  'Jadwal KM Express Cantika 08 Ternate–Jailolo (Jumat–Minggu) berdasarkan publikasi Februari 2026 dan belum dikonfirmasi ulang. Waktu tempuh sekitar 45–56 menit (dimodelkan 55 menit). Konfirmasi jadwal, tarif, dan dermaga sebelum perjalanan. Jarak peta merupakan estimasi garis lurus.',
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
WHERE route_id = (SELECT id FROM routes WHERE external_id = 'malut:feri:cantika-08-jailolo');

WITH r AS (SELECT id FROM routes WHERE external_id = 'malut:feri:cantika-08-jailolo'),
     s_ay AS (SELECT id, geom FROM stops WHERE external_id = 'malut:feri:ahmad-yani'),
     s_jl AS (SELECT id, geom FROM stops WHERE external_id = 'malut:feri:jailolo'),
     dist AS (SELECT ROUND((ST_Distance(s_ay.geom, s_jl.geom) / 1000.0)::numeric, 2) AS km FROM s_ay, s_jl)
INSERT INTO route_stops (route_id, direction_id, stop_id, stop_sequence, distance_from_prev_km, cumulative_distance_km, est_minutes_from_prev)
SELECT r.id, 0, s_ay.id, 1, 0, 0, 0 FROM r, s_ay
UNION ALL
SELECT r.id, 0, s_jl.id, 2, dist.km, dist.km, 55 FROM r, s_jl, dist
UNION ALL
SELECT r.id, 1, s_jl.id, 1, 0, 0, 0 FROM r, s_jl
UNION ALL
SELECT r.id, 1, s_ay.id, 2, dist.km, dist.km, 55 FROM r, s_ay, dist;

DELETE FROM route_trip_stops
WHERE route_id = (SELECT id FROM routes WHERE external_id = 'malut:feri:cantika-08-jailolo');

-- Explicit Friday-Sunday scheduled trips (service_days = 97: Sun=1 + Fri=32 + Sat=64; Mon-Thu excluded because vessel serves Sofifi).
-- Direction 0: Ahmad Yani (Ternate) 08:00 WIT (480) -> Pelabuhan Jailolo 08:55 WIT (535).
-- Direction 1: Pelabuhan Jailolo 16:30 WIT (990) -> Ahmad Yani (Ternate) 17:25 WIT (1045).
WITH r AS (SELECT id FROM routes WHERE external_id = 'malut:feri:cantika-08-jailolo'),
     s_ay AS (SELECT id FROM stops WHERE external_id = 'malut:feri:ahmad-yani'),
     s_jl AS (SELECT id FROM stops WHERE external_id = 'malut:feri:jailolo')
INSERT INTO route_trip_stops (route_id, direction_id, trip_code, stop_id, valid_from, arrival_minute, departure_minute, time_estimated, service_days)
SELECT r.id, 0, 'EC08-TTE-JLO-0800', s_ay.id, DATE '2026-02-15', 480, 480, TRUE, 97 FROM r, s_ay
UNION ALL
SELECT r.id, 0, 'EC08-TTE-JLO-0800', s_jl.id, DATE '2026-02-15', 535, 535, TRUE, 97 FROM r, s_jl
UNION ALL
SELECT r.id, 1, 'EC08-JLO-TTE-1630', s_jl.id, DATE '2026-02-15', 990, 990, TRUE, 97 FROM r, s_jl
UNION ALL
SELECT r.id, 1, 'EC08-JLO-TTE-1630', s_ay.id, DATE '2026-02-15', 1045, 1045, TRUE, 97 FROM r, s_ay;

INSERT INTO data_sources (code, mode, region_code, service_label, source_name, source_url, license, verified_at, coverage_notes, doc_path, status)
VALUES
  (
    'malut-cantika-08-jailolo-timetable',
    'kapal_feri',
    'malut',
    'KM Express Cantika 08 (Ternate – Jailolo) — Jadwal & Tarif',
    'NarasiTimur / Tandaseru / Kalesang / TribunTernate',
    'https://www.narasitimur.id/2026/02/14/km-express-cantika-08-beroperasi-kembali-berikut-jam-keberangkatan-dan-harga-tiket/',
    'Operational facts attributed to published regional reporting',
    DATE '2026-12-20',
    'Operasi reguler Jumat–Minggu (service_days=97, eksklusif dari rute Sofifi Senin–Kamis): Ahmad Yani (Ternate) 08:00 WIT -> Jailolo ~08:55 WIT; Jailolo 16:30 WIT -> Ahmad Yani ~17:25 WIT; durasi 45–56 mnt (dimodelkan 55 mnt estimasi); tarif Eksekutif umum Rp100.000 (estimasi).',
    'data/malut_cantika_jailolo_sources.md',
    'partial'
  ),
  (
    'malut-cantika-08-jailolo-port',
    'kapal_feri',
    'malut',
    'KM Express Cantika 08 (Ternate – Jailolo) — Pelabuhan Jailolo',
    'OpenStreetMap contributors',
    'https://api.openstreetmap.org/api/0.6/node/9598470757.json',
    'ODbL 1.0',
    DATE '2026-12-20',
    'Pelabuhan Jailolo (OSM node/9598470757, pier way/202715876); memakai ulang Pelabuhan Ahmad Yani Ternate (malut:feri:ahmad-yani, OSM node/6766602991); jarak lurus PostGIS ~31,97 km; tanpa route_shapes dan tanpa transfer buatan.',
    'data/malut_cantika_jailolo_sources.md',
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

-- Phase 15.9F: Activate second Papua passenger corridor — Teluk Cenderawasih (cenderawasih, WIT Asia/Jayapura UTC+9):
-- PT ASDP Indonesia Ferry (Persero) KMP Masirei weekly Tuesday service:
-- Pelabuhan Serui (13:00 WIT) -> Pelabuhan Waren (16:00–19:00 WIT) -> Pelabuhan Penyeberangan Nabire (06:00+1 WIT).
-- Additive, idempotent, external_id-scoped migration. No route_shapes (unverified sailing track omitted),
-- no artificial transfers, no fabricated reverse or Monday Biak->Serui departure times, unavailable fare (fare_code NULL).

BEGIN;

INSERT INTO regions (code, name, island, timezone, center_lat, center_lng, default_zoom, status)
VALUES ('cenderawasih', 'Teluk Cenderawasih', 'Papua', 'Asia/Jayapura', -2.45, 136.08, 8, 'active')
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
    'cenderawasih:feri:serui',
    'SRU',
    'Pelabuhan Serui',
    'kapal_feri',
    'cenderawasih',
    -1.8873979,
    136.2459915,
    TRUE,
    '{"osm_node":3306728380,"facility_type":"ferry_terminal","city":"Serui","regency":"Kepulauan Yapen"}'::jsonb
  ),
  (
    'cenderawasih:feri:waren',
    'WRN',
    'Pelabuhan Waren',
    'kapal_feri',
    'cenderawasih',
    -2.2007225,
    136.4219296,
    TRUE,
    '{"osm_node":12617978798,"facility_type":"ferry_terminal","city":"Waren","regency":"Waropen"}'::jsonb
  ),
  (
    'cenderawasih:feri:nabire-asdp',
    'NBX-ASDP',
    'Pelabuhan Penyeberangan Nabire',
    'kapal_feri',
    'cenderawasih',
    -3.2367398,
    135.5815518,
    TRUE,
    '{"osm_node":5261841157,"facility_type":"ferry_terminal","city":"Nabire","district":"Samabusa","operator":"ASDP"}'::jsonb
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

-- Single supported direction (0: Serui -> Waren -> Nabire, every Tuesday).
-- Fare intentionally NULL (fare_unavailable=true): no authoritative 2026 ASDP tariff table published for KMP Masirei.
INSERT INTO routes (external_id, code, name, mode, region_code, color_hex, avg_headway_minutes, avg_stop_minutes, fare_code, headway_estimated, service_warning, is_active)
VALUES (
  'cenderawasih:feri:asdp-masirei-sru-wrn-nbx',
  'ASDP-MASIREI',
  'ASDP KMP Masirei (Serui – Waren – Nabire)',
  'kapal_feri',
  'cenderawasih',
  '#0369A1',
  720,
  420,
  NULL,
  FALSE,
  'Layanan mingguan ASDP KMP Masirei setiap Selasa satu arah (Serui 13:00 WIT -> Waren 16:00–19:00 WIT -> Nabire Rabu 06:00 WIT; transit pelabuhan Waren 3 jam). Arah balik dan segmen Biak–Serui belum dimodelkan karena jam berangkat belum terpublikasi. Jadwal sewaktu-waktu dapat berubah mengikuti cuaca dan operasional ASDP. Tarif resmi 2026 belum tersedia — cek loket ASDP pelabuhan. Jarak merupakan estimasi garis lurus.',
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
  fare_code = NULL,
  headway_estimated = FALSE,
  service_warning = EXCLUDED.service_warning,
  is_active = TRUE;

DELETE FROM route_stops
WHERE route_id = (SELECT id FROM routes WHERE external_id = 'cenderawasih:feri:asdp-masirei-sru-wrn-nbx');

WITH r AS (SELECT id FROM routes WHERE external_id = 'cenderawasih:feri:asdp-masirei-sru-wrn-nbx'),
     s_sru AS (SELECT id, geom FROM stops WHERE external_id = 'cenderawasih:feri:serui'),
     s_wrn AS (SELECT id, geom FROM stops WHERE external_id = 'cenderawasih:feri:waren'),
     s_nbx AS (SELECT id, geom FROM stops WHERE external_id = 'cenderawasih:feri:nabire-asdp'),
     d1 AS (SELECT ROUND((ST_Distance(s_sru.geom, s_wrn.geom) / 1000.0)::numeric, 2) AS km FROM s_sru, s_wrn),
     d2 AS (SELECT ROUND((ST_Distance(s_wrn.geom, s_nbx.geom) / 1000.0)::numeric, 2) AS km FROM s_wrn, s_nbx)
INSERT INTO route_stops (route_id, direction_id, stop_id, stop_sequence, distance_from_prev_km, cumulative_distance_km, est_minutes_from_prev)
SELECT r.id, 0, s_sru.id, 1, 0, 0, 0 FROM r, s_sru
UNION ALL
SELECT r.id, 0, s_wrn.id, 2, d1.km, d1.km, 180 FROM r, s_wrn, d1
UNION ALL
SELECT r.id, 0, s_nbx.id, 3, d2.km, d1.km + d2.km, 660 FROM r, s_nbx, d1, d2;

DELETE FROM route_trip_stops
WHERE route_id = (SELECT id FROM routes WHERE external_id = 'cenderawasih:feri:asdp-masirei-sru-wrn-nbx');

-- Explicit weekly Tuesday scheduled trip (service_days = 4 -> 1 << 2 = Tuesday in getUTCDay bitmask).
-- Valid from 2026-11-01 (RRI Nabire published 2026-11-25 for November 2026 ongoing schedule; no fabricated valid_until).
-- Pelabuhan Serui 13:00 WIT (780) -> Pelabuhan Waren 16:00–19:00 WIT (960–1140) -> Pelabuhan Penyeberangan Nabire 06:00+1 WIT (1800).
WITH r AS (SELECT id FROM routes WHERE external_id = 'cenderawasih:feri:asdp-masirei-sru-wrn-nbx'),
     s_sru AS (SELECT id FROM stops WHERE external_id = 'cenderawasih:feri:serui'),
     s_wrn AS (SELECT id FROM stops WHERE external_id = 'cenderawasih:feri:waren'),
     s_nbx AS (SELECT id FROM stops WHERE external_id = 'cenderawasih:feri:nabire-asdp')
INSERT INTO route_trip_stops (route_id, direction_id, trip_code, stop_id, valid_from, arrival_minute, departure_minute, time_estimated, service_days)
SELECT r.id, 0, 'MASIREI-TUE-1300', s_sru.id, DATE '2026-11-01', 780, 780, TRUE, 4 FROM r, s_sru
UNION ALL
SELECT r.id, 0, 'MASIREI-TUE-1300', s_wrn.id, DATE '2026-11-01', 960, 1140, TRUE, 4 FROM r, s_wrn
UNION ALL
SELECT r.id, 0, 'MASIREI-TUE-1300', s_nbx.id, DATE '2026-11-01', 1800, 1800, TRUE, 4 FROM r, s_nbx;

INSERT INTO data_sources (code, mode, region_code, service_label, source_name, source_url, license, verified_at, coverage_notes, doc_path, status)
VALUES
  (
    'cenderawasih-asdp-masirei-schedule',
    'kapal_feri',
    'cenderawasih',
    'ASDP KMP Masirei (Serui – Waren – Nabire) — Jadwal Mingguan Selasa',
    'PT ASDP Indonesia Ferry (Persero) via RRI Nabire',
    'https://rri.co.id/nabire/berita-lain/2915218/jadwal-pelayaran-kmp-masirei-pada-november-2026',
    'Operational facts attributed to published regional reporting',
    DATE '2026-12-21',
    'Jadwal reguler mingguan setiap Selasa (service_days=4) berlaku mulai November 2026: Pelabuhan Serui 13:00 WIT -> Pelabuhan Waren 16:00–19:00 WIT (singgah 3 jam) -> Pelabuhan Penyeberangan Nabire Rabu 06:00 WIT (lintas tengah malam, 11 jam). Segmen Biak->Serui dan arah balik ditunda karena jam berangkat tidak terpublikasi; tarif tidak tersedia (fare_code NULL).',
    'data/cenderawasih_asdp_sources.md',
    'partial'
  ),
  (
    'cenderawasih-asdp-masirei-ports-osm',
    'kapal_feri',
    'cenderawasih',
    'ASDP KMP Masirei — Pelabuhan Serui, Waren, & Penyeberangan Nabire (Samabusa)',
    'OpenStreetMap contributors',
    'https://www.openstreetmap.org/node/5261841157',
    'OSM geography: ODbL 1.0',
    DATE '2026-12-21',
    'Pelabuhan Serui (OSM node/3306728380), Pelabuhan Waren (OSM node/12617978798), dan Pelabuhan Penyeberangan Nabire ASDP Samabusa (OSM node/5261841157, dipisahkan dari Pelabuhan Nabire PELNI node/9488014482). Jarak garis lurus PostGIS: Serui–Waren ~39,79 km, Waren–Nabire ~147,84 km (total ~187,63 km); tanpa route_shapes dan tanpa transfer buatan.',
    'data/cenderawasih_asdp_sources.md',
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

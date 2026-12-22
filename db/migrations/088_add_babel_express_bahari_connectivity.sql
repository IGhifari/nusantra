-- Phase 15.10D: Activate Bangka Belitung first passenger corridor — Express Bahari (PT Sakti Inti Makmur)
-- Pelabuhan Pangkalbalam (Bangka) <-> Pelabuhan Tanjung Pandan (Belitung), WIB Asia/Jakarta UTC+7.
-- Additive, idempotent, external_id-scoped migration. Region #31 (first actual dataset beyond explicit 30-region CSV cap,
-- dynamically discovered via regions=all with zero production TypeScript changes). Isolated island region, no route_shapes,
-- no artificial walking transfers, unavailable dynamic fare (fare_code NULL).

BEGIN;

INSERT INTO regions (code, name, island, timezone, center_lat, center_lng, default_zoom, status)
VALUES ('babel', 'Bangka Belitung', 'Sumatera', 'Asia/Jakarta', -2.42, 106.88, 8, 'active')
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
    'babel:feri:pangkalbalam',
    'PGK-PB',
    'Pelabuhan Pangkalbalam',
    'kapal_feri',
    'babel',
    -2.0977384,
    106.1296663,
    TRUE,
    '{"osm_node":9567197301,"supporting_osm_way":127623308,"facility_type":"passenger_ferry_terminal","city":"Pangkalpinang","island":"Bangka"}'::jsonb
  ),
  (
    'babel:feri:tanjung-pandan',
    'TJQ-TP',
    'Pelabuhan Tanjung Pandan',
    'kapal_feri',
    'babel',
    -2.7438786,
    107.6291246,
    TRUE,
    '{"osm_node":14075885701,"supporting_osm_node":5262672631,"facility_type":"passenger_ferry_terminal","city":"Tanjung Pandan","island":"Belitung"}'::jsonb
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

-- Fare intentionally NULL (fare_unavailable=true): official expressbahari.com publishes dynamic app pricing without static table.
INSERT INTO routes (external_id, code, name, mode, region_code, color_hex, avg_headway_minutes, avg_stop_minutes, fare_code, headway_estimated, service_warning, is_active)
VALUES (
  'babel:feri:express-bahari-pgk-tjq',
  'EB-PGK-TJQ',
  'Express Bahari (Pangkalbalam – Tanjung Pandan)',
  'kapal_feri',
  'babel',
  '#0284C7',
  720,
  270,
  NULL,
  FALSE,
  'Jadwal reguler kapal cepat Express Bahari (PT Sakti Inti Makmur) setiap Senin, Rabu, Jumat, dan Minggu: Pangkalbalam 13:00 WIB -> Tanjung Pandan est. 17:30 WIB; Tanjung Pandan 07:00 WIB -> Pangkalbalam est. 11:30 WIB (estimasi durasi 4,5–5 jam; jadwal dapat berubah mengikuti cuaca atau periode libur Nataru). Tarif resmi dinamis belum tersedia — cek aplikasi Express Bahari Mobile atau loket pelabuhan. Jarak merupakan estimasi garis lurus.',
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
WHERE route_id = (SELECT id FROM routes WHERE external_id = 'babel:feri:express-bahari-pgk-tjq');

WITH r AS (SELECT id FROM routes WHERE external_id = 'babel:feri:express-bahari-pgk-tjq'),
     s_pgk AS (SELECT id, geom FROM stops WHERE external_id = 'babel:feri:pangkalbalam'),
     s_tjq AS (SELECT id, geom FROM stops WHERE external_id = 'babel:feri:tanjung-pandan'),
     dist AS (SELECT ROUND((ST_Distance(s_pgk.geom, s_tjq.geom) / 1000.0)::numeric, 2) AS km FROM s_pgk, s_tjq)
INSERT INTO route_stops (route_id, direction_id, stop_id, stop_sequence, distance_from_prev_km, cumulative_distance_km, est_minutes_from_prev)
SELECT r.id, 0, s_pgk.id, 1, 0, 0, 0 FROM r, s_pgk
UNION ALL
SELECT r.id, 0, s_tjq.id, 2, dist.km, dist.km, 270 FROM r, s_tjq, dist
UNION ALL
SELECT r.id, 1, s_tjq.id, 1, 0, 0, 0 FROM r, s_tjq
UNION ALL
SELECT r.id, 1, s_pgk.id, 2, dist.km, dist.km, 270 FROM r, s_pgk, dist;

DELETE FROM route_trip_stops
WHERE route_id = (SELECT id FROM routes WHERE external_id = 'babel:feri:express-bahari-pgk-tjq');

-- Official Express Bahari regular schedule (expressbahari.com, corroborated by ANTARA Babel / GM Pelindo 2026-12-20):
-- service_days = 43 -> SUN(1) + MON(2) + WED(8) + FRI(32) = 43 (Mon, Wed, Fri, Sun; Tue/Thu/Sat inactive).
-- Direction 0: Pangkalbalam 13:00 WIB (780) -> Tanjung Pandan est. 17:30 WIB (1050, 270 min).
-- Direction 1: Tanjung Pandan 07:00 WIB (420) -> Pangkalbalam est. 11:30 WIB (690, 270 min; Pelindo notes ~12:00 / 5h).
WITH r AS (SELECT id FROM routes WHERE external_id = 'babel:feri:express-bahari-pgk-tjq'),
     s_pgk AS (SELECT id FROM stops WHERE external_id = 'babel:feri:pangkalbalam'),
     s_tjq AS (SELECT id FROM stops WHERE external_id = 'babel:feri:tanjung-pandan')
INSERT INTO route_trip_stops (route_id, direction_id, trip_code, stop_id, valid_from, arrival_minute, departure_minute, time_estimated, service_days)
SELECT r.id, 0, 'EB-PGK-TJQ-1300', s_pgk.id, DATE '2026-12-01', 780, 780, TRUE, 43 FROM r, s_pgk
UNION ALL
SELECT r.id, 0, 'EB-PGK-TJQ-1300', s_tjq.id, DATE '2026-12-01', 1050, 1050, TRUE, 43 FROM r, s_tjq
UNION ALL
SELECT r.id, 1, 'EB-TJQ-PGK-0700', s_tjq.id, DATE '2026-12-01', 420, 420, TRUE, 43 FROM r, s_tjq
UNION ALL
SELECT r.id, 1, 'EB-TJQ-PGK-0700', s_pgk.id, DATE '2026-12-01', 690, 690, TRUE, 43 FROM r, s_pgk;

INSERT INTO data_sources (code, mode, region_code, service_label, source_name, source_url, license, verified_at, coverage_notes, doc_path, status)
VALUES
  (
    'babel-express-bahari-schedule',
    'kapal_feri',
    'babel',
    'Express Bahari (Pangkalbalam – Tanjung Pandan) — Jadwal Reguler',
    'PT Sakti Inti Makmur (Express Bahari) & PT Pelindo Regional 2 via ANTARA Babel',
    'https://expressbahari.com/',
    'Operational facts attributed to published operator catalogue and regional reporting',
    DATE '2026-12-22',
    'Jadwal reguler Senin, Rabu, Jumat, dan Minggu (service_days=43) berlaku mulai Desember 2026: Pangkalbalam 13:00 WIB -> Tanjung Pandan est. 17:30 WIB dan Tanjung Pandan 07:00 WIB -> Pangkalbalam est. 11:30 WIB (4,5–5 jam; dikonfirmasi ANTARA Babel 20 Desember 2026). Tarif dinamis belum tersedia (fare_code NULL).',
    'data/babel_express_bahari_sources.md',
    'partial'
  ),
  (
    'babel-express-bahari-ports-osm',
    'kapal_feri',
    'babel',
    'Express Bahari — Terminal Penumpang Pelabuhan Pangkalbalam & Tanjung Pandan',
    'OpenStreetMap contributors',
    'https://www.openstreetmap.org/node/9567197301',
    'OSM geography: ODbL 1.0',
    DATE '2026-12-22',
    'Pelabuhan Pangkalbalam (OSM node/9567197301, didukung Terminal Penumpang way/127623308) dan Pelabuhan Tanjung Pandan (OSM node/14075885701, didukung node/5262672631). Jarak garis lurus PostGIS ~181,43 km; tanpa route_shapes dan tanpa transfer buatan.',
    'data/babel_express_bahari_sources.md',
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

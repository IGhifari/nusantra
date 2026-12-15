-- Sulawesi Selatan: Kereta Api Perintis Trans-Sulawesi (BPKA Sulsel / DJKA Kemenhub).
-- Phase 15.1A: 1 wilayah baru (sulsel, WITA Asia/Makassar, terisolasi), 11 stasiun fisik terverifikasi OSM API v0.6,
-- 2 rute (KA Lontara Mandai–Garongkong 10 stasiun; KA Andalan Celebes Mangilu–Garongkong 7 stasiun via Labakkang),
-- 4 arah layanan, mode eksisting 'ka_lokal' (tanpa perubahan CHECK constraint), tanpa route_shapes buatan.
-- Sumber: OSM API v0.6 / Nominatim (ODbL 1.0), BPKA Sulsel, Detik Sulsel, Kontan, Kompas; rincian di data/sulsel_rail_sources.md.
-- Idempoten: ON CONFLICT + DELETE route_stops per rute.

BEGIN;

INSERT INTO regions (code, name, island, timezone, center_lat, center_lng, default_zoom, status) VALUES
  ('sulsel', 'Sulawesi Selatan', 'Sulawesi', 'Asia/Makassar', -4.72, 119.58, 10, 'active')
ON CONFLICT (code) DO UPDATE SET
  name = EXCLUDED.name,
  island = EXCLUDED.island,
  timezone = EXCLUDED.timezone,
  center_lat = EXCLUDED.center_lat,
  center_lng = EXCLUDED.center_lng,
  default_zoom = EXCLUDED.default_zoom,
  status = EXCLUDED.status;

INSERT INTO stops (external_id, code, name, mode, region_code, latitude, longitude, metadata, is_active) VALUES
  ('sulsel:ka:mandai', 'SS-MND', 'Stasiun Mandai', 'ka_lokal', 'sulsel', -5.0510200, 119.5281870,
   '{"source":"OSM API v0.6","osm_way_id":1203531897,"operator":"BPKA Sulsel","services":["KA Lontara"]}'::jsonb, TRUE),
  ('sulsel:ka:maros', 'SS-MRS', 'Stasiun Maros', 'ka_lokal', 'sulsel', -5.0223949, 119.5474061,
   '{"source":"OSM API v0.6","osm_way_id":1133501817,"operator":"BPKA Sulsel","services":["KA Lontara"]}'::jsonb, TRUE),
  ('sulsel:ka:rammang-rammang', 'SS-RMM', 'Stasiun Rammang-Rammang', 'ka_lokal', 'sulsel', -4.9265979, 119.5944909,
   '{"source":"OSM API v0.6","osm_way_id":1119533400,"operator":"BPKA Sulsel","services":["KA Lontara"]}'::jsonb, TRUE),
  ('sulsel:ka:pangkajene', 'SS-PKJ', 'Stasiun Pangkajene', 'ka_lokal', 'sulsel', -4.8680404, 119.5837026,
   '{"source":"OSM API v0.6","osm_way_id":1451862436,"operator":"BPKA Sulsel","services":["KA Lontara"]}'::jsonb, TRUE),
  ('sulsel:ka:labakkang', 'SS-LBK', 'Stasiun Labakkang', 'ka_lokal', 'sulsel', -4.7597439, 119.5619807,
   '{"source":"OSM API v0.6","osm_way_id":1294677923,"operator":"BPKA Sulsel","services":["KA Lontara","KA Andalan Celebes"],"junction":true}'::jsonb, TRUE),
  ('sulsel:ka:mangilu', 'SS-MGL', 'Stasiun Mangilu', 'ka_lokal', 'sulsel', -4.7793457, 119.6297506,
   '{"source":"OSM API v0.6","osm_way_id":1375828197,"operator":"BPKA Sulsel","services":["KA Andalan Celebes"]}'::jsonb, TRUE),
  ('sulsel:ka:marang', 'SS-MRG', 'Stasiun Ma''rang', 'ka_lokal', 'sulsel', -4.6644897, 119.5859047,
   '{"source":"OSM API v0.6","osm_way_id":1293812244,"operator":"BPKA Sulsel","services":["KA Lontara","KA Andalan Celebes"]}'::jsonb, TRUE),
  ('sulsel:ka:mandalle', 'SS-MDL', 'Stasiun Mandalle', 'ka_lokal', 'sulsel', -4.6053714, 119.6049351,
   '{"source":"OSM API v0.6","osm_way_id":1294752141,"operator":"BPKA Sulsel","services":["KA Lontara","KA Andalan Celebes"]}'::jsonb, TRUE),
  ('sulsel:ka:tanete-rilau', 'SS-TNR', 'Stasiun Tanete Rilau', 'ka_lokal', 'sulsel', -4.4868696, 119.6121546,
   '{"source":"OSM API v0.6","osm_way_id":1186523975,"operator":"BPKA Sulsel","services":["KA Lontara","KA Andalan Celebes"]}'::jsonb, TRUE),
  ('sulsel:ka:barru', 'SS-BRU', 'Stasiun Barru', 'ka_lokal', 'sulsel', -4.4152971, 119.6269489,
   '{"source":"OSM API v0.6","osm_way_id":1186517443,"operator":"BPKA Sulsel","services":["KA Lontara","KA Andalan Celebes"]}'::jsonb, TRUE),
  ('sulsel:ka:garongkong', 'SS-GRK', 'Stasiun Garongkong', 'ka_lokal', 'sulsel', -4.3807696, 119.6166861,
   '{"source":"OSM API v0.6","osm_way_id":1293836322,"operator":"BPKA Sulsel","services":["KA Lontara","KA Andalan Celebes"]}'::jsonb, TRUE)
ON CONFLICT (external_id) DO UPDATE SET
  code = EXCLUDED.code,
  name = EXCLUDED.name,
  mode = EXCLUDED.mode,
  region_code = EXCLUDED.region_code,
  latitude = EXCLUDED.latitude,
  longitude = EXCLUDED.longitude,
  metadata = EXCLUDED.metadata,
  is_active = TRUE,
  updated_at = NOW();

INSERT INTO routes (external_id, code, name, mode, region_code, color_hex, avg_headway_minutes, avg_stop_minutes, is_active) VALUES
  ('sulsel:ka:lontara', 'LNT', 'KA Lontara (Mandai–Garongkong)', 'ka_lokal', 'sulsel', '#0D9488', 420, 12, TRUE),
  ('sulsel:ka:andalan-celebes', 'ACL', 'KA Andalan Celebes (Mangilu–Garongkong)', 'ka_lokal', 'sulsel', '#0F766E', 720, 12, TRUE)
ON CONFLICT (external_id) DO UPDATE SET
  code = EXCLUDED.code,
  name = EXCLUDED.name,
  mode = EXCLUDED.mode,
  region_code = EXCLUDED.region_code,
  color_hex = EXCLUDED.color_hex,
  avg_headway_minutes = EXCLUDED.avg_headway_minutes,
  avg_stop_minutes = EXCLUDED.avg_stop_minutes,
  is_active = TRUE,
  updated_at = NOW();

DELETE FROM route_stops WHERE route_id IN (
  SELECT id FROM routes WHERE external_id IN (
    'sulsel:ka:lontara',
    'sulsel:ka:andalan-celebes'
  )
);

WITH ordered(route_ext, direction_id, stop_ext, seq, minutes) AS (VALUES
  -- KA Lontara dir 0: Mandai -> Garongkong (10 stasiun)
  ('sulsel:ka:lontara', 0, 'sulsel:ka:mandai',          1,  0),
  ('sulsel:ka:lontara', 0, 'sulsel:ka:maros',           2,  6),
  ('sulsel:ka:lontara', 0, 'sulsel:ka:rammang-rammang', 3, 15),
  ('sulsel:ka:lontara', 0, 'sulsel:ka:pangkajene',      4, 10),
  ('sulsel:ka:lontara', 0, 'sulsel:ka:labakkang',       5, 16),
  ('sulsel:ka:lontara', 0, 'sulsel:ka:marang',          6, 14),
  ('sulsel:ka:lontara', 0, 'sulsel:ka:mandalle',        7, 10),
  ('sulsel:ka:lontara', 0, 'sulsel:ka:tanete-rilau',    8, 17),
  ('sulsel:ka:lontara', 0, 'sulsel:ka:barru',           9, 11),
  ('sulsel:ka:lontara', 0, 'sulsel:ka:garongkong',     10,  7),

  -- KA Lontara dir 1: Garongkong -> Mandai (10 stasiun)
  ('sulsel:ka:lontara', 1, 'sulsel:ka:garongkong',      1,  0),
  ('sulsel:ka:lontara', 1, 'sulsel:ka:barru',           2,  7),
  ('sulsel:ka:lontara', 1, 'sulsel:ka:tanete-rilau',    3, 11),
  ('sulsel:ka:lontara', 1, 'sulsel:ka:mandalle',        4, 17),
  ('sulsel:ka:lontara', 1, 'sulsel:ka:marang',          5, 10),
  ('sulsel:ka:lontara', 1, 'sulsel:ka:labakkang',       6, 14),
  ('sulsel:ka:lontara', 1, 'sulsel:ka:pangkajene',      7, 16),
  ('sulsel:ka:lontara', 1, 'sulsel:ka:rammang-rammang', 8, 10),
  ('sulsel:ka:lontara', 1, 'sulsel:ka:maros',           9, 15),
  ('sulsel:ka:lontara', 1, 'sulsel:ka:mandai',         10,  6),

  -- KA Andalan Celebes dir 0: Mangilu -> Garongkong (7 stasiun via percabangan Labakkang)
  ('sulsel:ka:andalan-celebes', 0, 'sulsel:ka:mangilu',      1,  0),
  ('sulsel:ka:andalan-celebes', 0, 'sulsel:ka:labakkang',    2, 13),
  ('sulsel:ka:andalan-celebes', 0, 'sulsel:ka:marang',       3, 14),
  ('sulsel:ka:andalan-celebes', 0, 'sulsel:ka:mandalle',     4, 10),
  ('sulsel:ka:andalan-celebes', 0, 'sulsel:ka:tanete-rilau', 5, 17),
  ('sulsel:ka:andalan-celebes', 0, 'sulsel:ka:barru',        6, 11),
  ('sulsel:ka:andalan-celebes', 0, 'sulsel:ka:garongkong',   7,  7),

  -- KA Andalan Celebes dir 1: Garongkong -> Mangilu (7 stasiun via percabangan Labakkang)
  ('sulsel:ka:andalan-celebes', 1, 'sulsel:ka:garongkong',   1,  0),
  ('sulsel:ka:andalan-celebes', 1, 'sulsel:ka:barru',        2,  7),
  ('sulsel:ka:andalan-celebes', 1, 'sulsel:ka:tanete-rilau', 3, 11),
  ('sulsel:ka:andalan-celebes', 1, 'sulsel:ka:mandalle',     4, 17),
  ('sulsel:ka:andalan-celebes', 1, 'sulsel:ka:marang',       5, 10),
  ('sulsel:ka:andalan-celebes', 1, 'sulsel:ka:labakkang',    6, 14),
  ('sulsel:ka:andalan-celebes', 1, 'sulsel:ka:mangilu',      7, 13)
), points AS (
  SELECT r.id route_id, s.id stop_id, o.direction_id, o.seq, o.minutes,
    ST_SetSRID(ST_MakePoint(s.longitude, s.latitude), 4326)::geography geom,
    LAG(ST_SetSRID(ST_MakePoint(s.longitude, s.latitude), 4326)::geography)
      OVER (PARTITION BY r.id, o.direction_id ORDER BY o.seq) prev_geom
  FROM ordered o
  JOIN routes r ON r.external_id = o.route_ext
  JOIN stops s ON s.external_id = o.stop_ext
), distances AS (
  SELECT *, COALESCE(ROUND((ST_Distance(prev_geom, geom) / 1000)::numeric, 2), 0) km
  FROM points
)
INSERT INTO route_stops (route_id, stop_id, direction_id, stop_sequence, distance_from_prev_km, cumulative_distance_km, est_minutes_from_prev)
SELECT route_id, stop_id, direction_id, seq, km,
  SUM(km) OVER (PARTITION BY route_id, direction_id ORDER BY seq), minutes
FROM distances
ON CONFLICT (route_id, direction_id, stop_sequence) DO UPDATE SET
  stop_id = EXCLUDED.stop_id,
  distance_from_prev_km = EXCLUDED.distance_from_prev_km,
  cumulative_distance_km = EXCLUDED.cumulative_distance_km,
  est_minutes_from_prev = EXCLUDED.est_minutes_from_prev;

INSERT INTO route_service_windows (route_id, day_type, start_minute, end_minute, headway_minutes, is_assumed, source_name, source_url, verified_at, notes)
SELECT id, 'all', 420, 1080, 420, TRUE, 'BPKA Sulsel / MetroTVNews / Kontan',
  NULL, DATE '2026-12-15',
  'Estimasi jendela operasional KA Lontara (07:00–18:00 WITA, 2x/hari pagi ~07:00 & siang ~14:07 WITA -> headway 420 mnt). URL jadwal resmi BPKA Sulsel belum tersedia terstruktur.'
FROM routes WHERE external_id = 'sulsel:ka:lontara'
UNION ALL
SELECT id, 'all', 900, 1140, 720, TRUE, 'BPKA Sulsel / Alurail / Detik Sulsel',
  NULL, DATE '2026-12-15',
  'Estimasi jendela operasional KA Andalan Celebes (15:00–19:00 WITA, 1x/hari sesi sore SS3 15:47 & SS4 17:14 WITA -> headway 720 mnt). URL jadwal resmi BPKA Sulsel belum tersedia terstruktur.'
FROM routes WHERE external_id = 'sulsel:ka:andalan-celebes'
ON CONFLICT (route_id, day_type, start_minute, end_minute) DO UPDATE SET
  headway_minutes = EXCLUDED.headway_minutes,
  is_assumed = EXCLUDED.is_assumed,
  source_name = EXCLUDED.source_name,
  source_url = EXCLUDED.source_url,
  notes = EXCLUDED.notes,
  verified_at = EXCLUDED.verified_at;

DELETE FROM fares WHERE code = 'SULSEL-KA-PERINTIS';

INSERT INTO fares (code, mode, region_code, service_name, scheme, base_fare_idr, step_fare_idr, max_fare_idr, valid_from, is_active, pricing_details, notes) VALUES
  ('SULSEL-KA-PERINTIS-SHORT', 'ka_lokal', 'sulsel', 'KA Perintis Trans-Sulawesi (Jarak Dekat/Menengah)', 'flat',
   5000, 0, 5000, DATE '2026-12-15', TRUE,
   '{"estimated": true, "range_idr": [5000, 10000], "tier": "short_medium"}'::jsonb,
   'Tarif subsidi KA Perintis BPKA Sulsel Rp5.000 untuk jarak dekat/menengah (mis. Mandai–Labakkang, Labakkang–Garongkong). Ditandai estimasi karena belum ada matriks tarif resmi per pasangan stasiun.'),
  ('SULSEL-KA-PERINTIS-LONG', 'ka_lokal', 'sulsel', 'KA Perintis Trans-Sulawesi (Lintas Penuh)', 'flat',
   10000, 0, 10000, DATE '2026-12-15', TRUE,
   '{"estimated": true, "range_idr": [5000, 10000], "tier": "full_corridor"}'::jsonb,
   'Tarif subsidi KA Perintis BPKA Sulsel Rp10.000 untuk pasangan terverifikasi lintas penuh (Mandai/Maros–Garongkong). Pasangan stasiun lain yang belum terverifikasi dikembalikan sebagai fare_unavailable.')
ON CONFLICT (code) DO UPDATE SET
  service_name = EXCLUDED.service_name,
  base_fare_idr = EXCLUDED.base_fare_idr,
  step_fare_idr = EXCLUDED.step_fare_idr,
  max_fare_idr = EXCLUDED.max_fare_idr,
  valid_from = EXCLUDED.valid_from,
  pricing_details = EXCLUDED.pricing_details,
  notes = EXCLUDED.notes,
  is_active = TRUE,
  updated_at = NOW();

INSERT INTO data_sources (code, mode, region_code, service_label, source_name, source_url, license, verified_at, coverage_notes, doc_path, status) VALUES
  ('sulsel-trans-sulawesi-rail', 'ka_lokal', 'sulsel', 'KA Perintis Trans-Sulawesi (KA Lontara & KA Andalan Celebes)', 'OSM API v0.6 / BPKA Sulsel / Detik Sulsel',
   'https://api.openstreetmap.org/api/0.6/way/1203531897.json', 'ODbL 1.0', DATE '2026-12-15',
   '11 stasiun fisik terverifikasi OSM API v0.6 (Mandai–Garongkong & percabangan Mangilu via Labakkang); tarif estimasi Rp5.000–Rp10.000; jendela layanan WITA bertanda is_assumed=true; tanpa route_shapes (Overpass 502).',
   'data/sulsel_rail_sources.md', 'partial')
ON CONFLICT (code) DO UPDATE SET
  service_label = EXCLUDED.service_label,
  source_name = EXCLUDED.source_name,
  source_url = EXCLUDED.source_url,
  coverage_notes = EXCLUDED.coverage_notes,
  verified_at = EXCLUDED.verified_at,
  status = EXCLUDED.status,
  updated_at = NOW();

COMMIT;

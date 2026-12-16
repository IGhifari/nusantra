-- Sulawesi Tenggara: Penyeberangan Feri Publik ASDP (Torobulu–Tampo & Amolengo–Labuan).
-- Phase 15.2D: wilayah ke-19 ('sultra', WITA Asia/Makassar, terisolasi), menggunakan kembali mode 'kapal_feri' (0 mode baru),
-- 4 pelabuhan feri terverifikasi OSM, 2 lintasan feri mandiri (4 arah, 8 route_stops, 2 komponen terpisah):
--   1. ASDP-TRB: Torobulu <-> Tampo (~180 mnt, ~4-5 trip/hari -> headway 180 mnt asumsi, tarif pejalan kaki dewasa Rp31.000 estimasi)
--   2. ASDP-AML: Amolengo <-> Labuan (~60 mnt, 08:00-17:00 WITA -> headway 180 mnt asumsi, tarif belum tersedia -> fare_unavailable)
-- DAMRI Kendari–Baubau ditunda (tiket terintegrasi bus+feri tidak dapat dimodelkan tanpa risiko double-charging).
-- Tanpa route_shapes (tidak membuat garis lurus laut buatan).
-- Idempoten: ON CONFLICT + DELETE route_stops per rute.

BEGIN;

INSERT INTO regions (code, name, island, timezone, center_lat, center_lng, default_zoom, status) VALUES
  ('sultra', 'Sulawesi Tenggara', 'Sulawesi', 'Asia/Makassar', -4.49, 122.73, 10, 'active')
ON CONFLICT (code) DO UPDATE SET
  name = EXCLUDED.name,
  island = EXCLUDED.island,
  timezone = EXCLUDED.timezone,
  center_lat = EXCLUDED.center_lat,
  center_lng = EXCLUDED.center_lng,
  default_zoom = EXCLUDED.default_zoom,
  status = EXCLUDED.status;

INSERT INTO stops (external_id, code, name, mode, region_code, latitude, longitude, metadata, is_active) VALUES
  ('sultra:feri:torobulu', 'FR-TRB', 'Pelabuhan Feri Torobulu', 'kapal_feri', 'sultra', -4.4458001, 122.4556247,
   '{"source":"Nominatim/OSM","osm_ref":"way/312168638","operator":"PT ASDP Indonesia Ferry","crossing":"Torobulu-Tampo"}'::jsonb, TRUE),
  ('sultra:feri:tampo', 'FR-TMP', 'Pelabuhan Feri Tampo', 'kapal_feri', 'sultra', -4.6244006, 122.7092826,
   '{"source":"Nominatim/OSM","osm_ref":"way/604162561","operator":"PT ASDP Indonesia Ferry","crossing":"Torobulu-Tampo"}'::jsonb, TRUE),
  ('sultra:feri:amolengo', 'FR-AML', 'Pelabuhan Feri Amolengo', 'kapal_feri', 'sultra', -4.4191630, 122.8503850,
   '{"source":"Nominatim/OSM","osm_ref":"way/1135910627","operator":"PT ASDP Indonesia Ferry","crossing":"Amolengo-Labuan"}'::jsonb, TRUE),
  ('sultra:feri:labuan', 'FR-LBN', 'Pelabuhan Feri Labuan', 'kapal_feri', 'sultra', -4.4719190, 122.9043759,
   '{"source":"Nominatim/OSM","osm_ref":"way/604129535","operator":"PT ASDP Indonesia Ferry","crossing":"Amolengo-Labuan"}'::jsonb, TRUE)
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
  ('sultra:feri:torobulu-tampo', 'ASDP-TRB', 'Feri ASDP Torobulu–Tampo', 'kapal_feri', 'sultra', '#0284C7', 180, 180, TRUE),
  ('sultra:feri:amolengo-labuan', 'ASDP-AML', 'Feri ASDP Amolengo–Labuan', 'kapal_feri', 'sultra', '#0284C7', 180, 60, TRUE)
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
    'sultra:feri:torobulu-tampo',
    'sultra:feri:amolengo-labuan'
  )
);

WITH ordered(route_ext, direction_id, stop_ext, seq, minutes) AS (VALUES
  -- Torobulu <-> Tampo (~3 jam / 180 mnt)
  ('sultra:feri:torobulu-tampo', 0, 'sultra:feri:torobulu', 1,   0),
  ('sultra:feri:torobulu-tampo', 0, 'sultra:feri:tampo',    2, 180),
  ('sultra:feri:torobulu-tampo', 1, 'sultra:feri:tampo',    1,   0),
  ('sultra:feri:torobulu-tampo', 1, 'sultra:feri:torobulu', 2, 180),

  -- Amolengo <-> Labuan (~1 jam / 60 mnt)
  ('sultra:feri:amolengo-labuan', 0, 'sultra:feri:amolengo', 1,  0),
  ('sultra:feri:amolengo-labuan', 0, 'sultra:feri:labuan',   2, 60),
  ('sultra:feri:amolengo-labuan', 1, 'sultra:feri:labuan',   1,  0),
  ('sultra:feri:amolengo-labuan', 1, 'sultra:feri:amolengo', 2, 60)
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
SELECT id, 'all', 420, 1140, 180, TRUE, 'PT ASDP Indonesia Ferry / Tribunnews Sultra',
  NULL, DATE '2026-12-15',
  'Estimasi jendela operasional ASDP Torobulu–Tampo (07:00–19:00 WITA, ~4-5 trip/hari, durasi ~2,5–3,5 jam). Jadwal pasti menyesuaikan kondisi laut & hari Jumat.'
FROM routes WHERE external_id = 'sultra:feri:torobulu-tampo'
UNION ALL
SELECT id, 'all', 480, 1020, 180, TRUE, 'PT ASDP Indonesia Ferry',
  NULL, DATE '2026-12-15',
  'Estimasi jendela operasional ASDP Amolengo–Labuan (08:00–17:00 WITA, beberapa trip/hari, durasi ~1 jam).'
FROM routes WHERE external_id = 'sultra:feri:amolengo-labuan'
ON CONFLICT (route_id, day_type, start_minute, end_minute) DO UPDATE SET
  headway_minutes = EXCLUDED.headway_minutes,
  is_assumed = EXCLUDED.is_assumed,
  notes = EXCLUDED.notes,
  verified_at = EXCLUDED.verified_at;

INSERT INTO fares (code, mode, region_code, service_name, scheme, base_fare_idr, step_fare_idr, max_fare_idr, valid_from, is_active, pricing_details, notes) VALUES
  ('SULTRA-ASDP-TOROBULU-TAMPO', 'kapal_feri', 'sultra', 'ASDP Feri Torobulu–Tampo (Pejalan Kaki Dewasa)', 'flat',
   31000, 0, 31000, DATE '2026-12-15', TRUE,
   '{"estimated": true, "passenger_class": "adult_foot_passenger"}'::jsonb,
   'Tarif acuan penumpang pejalan kaki dewasa ASDP Torobulu–Tampo ±Rp31.000 (estimasi; terpisah dari tarif kendaraan).')
ON CONFLICT (code) DO UPDATE SET
  service_name = EXCLUDED.service_name,
  base_fare_idr = EXCLUDED.base_fare_idr,
  max_fare_idr = EXCLUDED.max_fare_idr,
  valid_from = EXCLUDED.valid_from,
  pricing_details = EXCLUDED.pricing_details,
  notes = EXCLUDED.notes,
  is_active = TRUE,
  updated_at = NOW();

INSERT INTO data_sources (code, mode, region_code, service_label, source_name, source_url, license, verified_at, coverage_notes, doc_path, status) VALUES
  ('sultra-asdp-ferry', 'kapal_feri', 'sultra', 'Feri ASDP Torobulu–Tampo & Amolengo–Labuan', 'PT ASDP Indonesia Ferry / Nominatim OSM',
   'https://nominatim.openstreetmap.org/', 'ODbL 1.0', DATE '2026-12-15',
   '4 pelabuhan feri terverifikasi OSM, 2 lintasan feri mandiri (2 komponen terpisah); tarif pejalan kaki Torobulu–Tampo Rp31.000 estimasi, Amolengo–Labuan fare_unavailable; jadwal WITA is_assumed=true; tanpa route_shapes; DAMRI Kendari–Baubau ditunda.',
   'data/sultra_transit_sources.md', 'partial')
ON CONFLICT (code) DO UPDATE SET
  service_label = EXCLUDED.service_label,
  source_name = EXCLUDED.source_name,
  coverage_notes = EXCLUDED.coverage_notes,
  verified_at = EXCLUDED.verified_at,
  status = EXCLUDED.status,
  updated_at = NOW();

COMMIT;

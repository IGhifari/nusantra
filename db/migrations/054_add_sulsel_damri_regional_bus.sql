-- Sulawesi Selatan: DAMRI Bandara Sultan Hasanuddin & Antarkota Regional (Perum DAMRI).
-- Phase 15.1C: menggunakan kembali mode 'damri' (0 mode baru), wilayah eksisting 'sulsel' (WITA, terisolasi),
-- 4 terminal/halte fisik terverifikasi Nominatim/OSM, 2 rute (4 arah, 8 route_stops):
--   1. DM-BSH: DAMRI Bandara Sultan Hasanuddin <-> Pantai Losari (Rp40.000 estimasi, 06:00-18:00 WITA, headway 60 mnt asumsi)
--   2. DM-PRE: DAMRI Terminal Daya Makassar <-> Terminal Induk Parepare (Rp70.000 estimasi, 08:30-16:30 WITA, 3x/hari -> headway 240 mnt asumsi)
-- Transfer bus<->bus terverifikasi (<= 300 m) ke Trans Sulsel di Bandara (60 m) & Pantai Losari (80 m).
-- Ditunda: Sinjai (Terminal Sinjai belum ada di OSM), Tanjung Bira (tarif belum terstruktur), Palopo/Toraja (PO swasta).
-- Idempoten: ON CONFLICT + DELETE route_stops per rute.

BEGIN;

INSERT INTO stops (external_id, code, name, mode, region_code, latitude, longitude, metadata, is_active) VALUES
  ('sulsel:damri:bandara-hasanuddin', 'DMR-BSH', 'DAMRI Bandara Sultan Hasanuddin', 'damri', 'sulsel', -5.0699923, 119.5318364,
   '{"source":"Nominatim/OSM","osm_ref":"way/562407862","operator":"Perum DAMRI","route":"DM-BSH"}'::jsonb, TRUE),
  ('sulsel:damri:pantai-losari', 'DMR-LSR', 'DAMRI Halte Pualam Pantai Losari', 'damri', 'sulsel', -5.1433800, 119.4075647,
   '{"source":"Nominatim/OSM","osm_ref":"way/819177391","operator":"Perum DAMRI","route":"DM-BSH"}'::jsonb, TRUE),
  ('sulsel:damri:daya', 'DMR-DYA', 'DAMRI Terminal Regional Daya Makassar', 'damri', 'sulsel', -5.1102236, 119.5080352,
   '{"source":"Nominatim/OSM","osm_ref":"way/407491811","operator":"Perum DAMRI","route":"DM-PRE"}'::jsonb, TRUE),
  ('sulsel:damri:parepare', 'DMR-PRE', 'DAMRI Terminal Induk Parepare', 'damri', 'sulsel', -4.0553651, 119.6319538,
   '{"source":"Nominatim/OSM","osm_ref":"way/1111845479","operator":"Perum DAMRI","route":"DM-PRE"}'::jsonb, TRUE)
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
  ('sulsel:damri:bandara-losari', 'DM-BSH', 'DAMRI Bandara Sultan Hasanuddin–Pantai Losari', 'damri', 'sulsel', '#1E3A8A', 60, 45, TRUE),
  ('sulsel:damri:makassar-parepare', 'DM-PRE', 'DAMRI Makassar (Daya)–Parepare', 'damri', 'sulsel', '#1E3A8A', 240, 180, TRUE)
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
    'sulsel:damri:bandara-losari',
    'sulsel:damri:makassar-parepare'
  )
);

WITH ordered(route_ext, direction_id, stop_ext, seq, minutes) AS (VALUES
  -- DM-BSH dir 0: Bandara Sultan Hasanuddin -> Pantai Losari
  ('sulsel:damri:bandara-losari', 0, 'sulsel:damri:bandara-hasanuddin', 1,   0),
  ('sulsel:damri:bandara-losari', 0, 'sulsel:damri:pantai-losari',      2,  45),
  -- DM-BSH dir 1: Pantai Losari -> Bandara Sultan Hasanuddin
  ('sulsel:damri:bandara-losari', 1, 'sulsel:damri:pantai-losari',      1,   0),
  ('sulsel:damri:bandara-losari', 1, 'sulsel:damri:bandara-hasanuddin', 2,  45),

  -- DM-PRE dir 0: Terminal Daya Makassar -> Terminal Induk Parepare
  ('sulsel:damri:makassar-parepare', 0, 'sulsel:damri:daya',     1,   0),
  ('sulsel:damri:makassar-parepare', 0, 'sulsel:damri:parepare', 2, 180),
  -- DM-PRE dir 1: Terminal Induk Parepare -> Terminal Daya Makassar
  ('sulsel:damri:makassar-parepare', 1, 'sulsel:damri:parepare', 1,   0),
  ('sulsel:damri:makassar-parepare', 1, 'sulsel:damri:daya',     2, 180)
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

-- Transfer bus<->bus terverifikasi (<= 300 m): DAMRI Bandara <-> Trans Sulsel K2 (60 m) & DAMRI Losari <-> Trans Sulsel K1/K4 (80 m)
INSERT INTO transfers (from_stop_id, to_stop_id, walk_distance_m, walk_minutes, notes)
SELECT a.id, b.id, 60, 2, 'Transfer bus<->bus DAMRI Bandara <-> Trans Sulsel K2 di selasar kedatangan Bandara Sultan Hasanuddin (estimasi 60 m, <= 300 m)'
FROM stops a, stops b
WHERE (a.external_id = 'sulsel:damri:bandara-hasanuddin' AND b.external_id = 'sulsel:ts:bandara-hasanuddin')
   OR (a.external_id = 'sulsel:ts:bandara-hasanuddin' AND b.external_id = 'sulsel:damri:bandara-hasanuddin')
UNION ALL
SELECT a.id, b.id, 80, 2, 'Transfer bus<->bus DAMRI Halte Pualam <-> Trans Sulsel K1/K4 di kawasan Pantai Losari (estimasi 80 m, <= 300 m)'
FROM stops a, stops b
WHERE (a.external_id = 'sulsel:damri:pantai-losari' AND b.external_id = 'sulsel:ts:pantai-losari')
   OR (a.external_id = 'sulsel:ts:pantai-losari' AND b.external_id = 'sulsel:damri:pantai-losari')
ON CONFLICT (from_stop_id, to_stop_id) DO UPDATE SET
  walk_distance_m = EXCLUDED.walk_distance_m,
  walk_minutes = EXCLUDED.walk_minutes,
  notes = EXCLUDED.notes;

INSERT INTO route_service_windows (route_id, day_type, start_minute, end_minute, headway_minutes, is_assumed, source_name, source_url, verified_at, notes)
SELECT id, 'all', 360, 1080, 60, TRUE, 'Perum DAMRI / Bandara Sultan Hasanuddin',
  NULL, DATE '2026-12-15',
  'Estimasi jendela operasional DAMRI Bandara–Pantai Losari (06:00–18:00 WITA, headway perkiraan 60 mnt mengikuti kedatangan penerbangan).'
FROM routes WHERE external_id = 'sulsel:damri:bandara-losari'
UNION ALL
SELECT id, 'all', 510, 990, 240, TRUE, 'Perum DAMRI',
  NULL, DATE '2026-12-15',
  'Estimasi jendela operasional DAMRI Makassar–Parepare (08:30–16:30 WITA, 3x/hari ~08:30, 11:30, 16:30 WITA -> headway 240 mnt).'
FROM routes WHERE external_id = 'sulsel:damri:makassar-parepare'
ON CONFLICT (route_id, day_type, start_minute, end_minute) DO UPDATE SET
  headway_minutes = EXCLUDED.headway_minutes,
  is_assumed = EXCLUDED.is_assumed,
  notes = EXCLUDED.notes,
  verified_at = EXCLUDED.verified_at;

INSERT INTO fares (code, mode, region_code, service_name, scheme, base_fare_idr, step_fare_idr, max_fare_idr, valid_from, is_active, pricing_details, notes) VALUES
  ('SULSEL-DAMRI-BANDARA', 'damri', 'sulsel', 'DAMRI Bandara Sultan Hasanuddin–Pantai Losari', 'flat',
   40000, 0, 40000, DATE '2026-12-15', TRUE,
   '{"estimated": true}'::jsonb,
   'Tarif acuan DAMRI Pemadu Moda Bandara Sultan Hasanuddin–Pantai Losari Rp40.000 (estimasi; dapat berubah sesuai kebijakan DAMRI).'),
  ('SULSEL-DAMRI-PAREPARE', 'damri', 'sulsel', 'DAMRI Makassar (Daya)–Parepare', 'flat',
   70000, 0, 70000, DATE '2026-12-15', TRUE,
   '{"estimated": true}'::jsonb,
   'Tarif acuan DAMRI Eksekutif Makassar–Parepare Rp70.000 (damri.co.id; ditandai estimasi karena tarif dinamis DAMRI Apps).')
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
  ('sulsel-damri-regional', 'damri', 'sulsel', 'DAMRI Bandara Sultan Hasanuddin–Losari & Makassar–Parepare', 'Perum DAMRI / Nominatim OSM',
   'https://nominatim.openstreetmap.org/', 'ODbL 1.0', DATE '2026-12-15',
   '4 terminal/halte terverifikasi OSM, 2 rute DAMRI (Rp40.000 & Rp70.000 estimasi), transfer bus<->bus ke Trans Sulsel di Bandara (60 m) & Losari (80 m); tanpa route_shapes; Sinjai/Bira/Toraja/Palopo ditunda.',
   'data/sulsel_damri_regional_sources.md', 'partial')
ON CONFLICT (code) DO UPDATE SET
  service_label = EXCLUDED.service_label,
  source_name = EXCLUDED.source_name,
  coverage_notes = EXCLUDED.coverage_notes,
  verified_at = EXCLUDED.verified_at,
  status = EXCLUDED.status,
  updated_at = NOW();

COMMIT;

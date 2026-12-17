-- Phase 15.6F: Kalimantan Utara Speedboat Expansion (kaltara region + SB-TRK-TJS Tarakan <-> Tanjung Selor).
-- Registers 23rd active region 'kaltara' (Kalimantan Utara, Asia/Makassar WITA), isolated from other regional groups.
-- Reuses existing mode 'kapal_feri' with explicit passenger speedboat naming.
-- Adds 2 verified OSM passenger terminals:
--   - kaltara:speedboat:tengkayu-1 (node/6845898924, 3.2896947, 117.5846032, Pelabuhan Tengkayu I / SDF Tarakan)
--   - kaltara:speedboat:kayan-2    (way/1312946630,  2.8414462, 117.3611811, Pelabuhan Kayan II Tanjung Selor)
-- Adds 1 active route SB-TRK-TJS (bidirectional, 4 route_stops, daytime service window 07:00-16:10 WITA,
-- est. 30m headway / 80m crossing), 1 route-specific fare KALTARA-SPEEDBOAT-TRK-TJS (Rp145.000 est.),
-- and 1 data_sources row. Standalone 2-terminal component; zero artificial transfers.
-- Idempotent: ON CONFLICT DO UPDATE + DELETE route_stops/route_service_windows for SB-TRK-TJS.

BEGIN;

INSERT INTO regions (code, name, island, timezone, center_lat, center_lng, default_zoom, status) VALUES
  ('kaltara', 'Kalimantan Utara', 'Kalimantan', 'Asia/Makassar', 3.0650000, 117.4730000, 9, 'active')
ON CONFLICT (code) DO UPDATE SET
  name = EXCLUDED.name,
  island = EXCLUDED.island,
  timezone = EXCLUDED.timezone,
  center_lat = EXCLUDED.center_lat,
  center_lng = EXCLUDED.center_lng,
  default_zoom = EXCLUDED.default_zoom,
  status = 'active';

INSERT INTO stops (external_id, code, name, mode, region_code, latitude, longitude, metadata, is_active) VALUES
  ('kaltara:speedboat:tengkayu-1', 'SB-TKY1', 'Pelabuhan Tengkayu I / SDF Tarakan (Speedboat)', 'kapal_feri', 'kaltara', 3.2896947, 117.5846032,
   '{"source":"OpenStreetMap contributors","osm_ref":"node/6845898924","operator":"Speedboat Reguler Tarakan–Tanjung Selor","coordinate_accuracy":"verified_ferry_terminal","boarding_note":"Datang minimal 30 menit sebelum keberangkatan; jadwal armada reguler 07:00–16:10 WITA."}'::jsonb, TRUE),
  ('kaltara:speedboat:kayan-2', 'SB-KYN2', 'Pelabuhan Kayan II Tanjung Selor (Speedboat)', 'kapal_feri', 'kaltara', 2.8414462, 117.3611811,
   '{"source":"OpenStreetMap contributors","osm_ref":"way/1312946630","operator":"Speedboat Reguler Tarakan–Tanjung Selor","coordinate_accuracy":"verified_ferry_terminal","boarding_note":"Datang minimal 30 menit sebelum keberangkatan; jadwal armada reguler 07:00–16:10 WITA."}'::jsonb, TRUE)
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
  ('kaltara:speedboat:tarakan-tanjung-selor', 'SB-TRK-TJS', 'Speedboat Reguler Tarakan (Tengkayu I) – Tanjung Selor (Kayan II)', 'kapal_feri', 'kaltara', '#0369A1', 30, 80, TRUE)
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

DELETE FROM route_service_windows WHERE route_id IN (
  SELECT id FROM routes WHERE external_id = 'kaltara:speedboat:tarakan-tanjung-selor'
);
DELETE FROM route_stops WHERE route_id IN (
  SELECT id FROM routes WHERE external_id = 'kaltara:speedboat:tarakan-tanjung-selor'
);

WITH ordered(route_ext, direction_id, stop_ext, seq, minutes) AS (VALUES
  ('kaltara:speedboat:tarakan-tanjung-selor', 0, 'kaltara:speedboat:tengkayu-1', 1,  0),
  ('kaltara:speedboat:tarakan-tanjung-selor', 0, 'kaltara:speedboat:kayan-2',    2, 80),
  ('kaltara:speedboat:tarakan-tanjung-selor', 1, 'kaltara:speedboat:kayan-2',    1,  0),
  ('kaltara:speedboat:tarakan-tanjung-selor', 1, 'kaltara:speedboat:tengkayu-1', 2, 80)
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
FROM distances;

INSERT INTO route_service_windows (route_id, day_type, start_minute, end_minute, headway_minutes, is_assumed, source_name, source_url, verified_at, notes)
SELECT r.id, 'all', 420, 970, 30, FALSE,
  'Dishub Kalimantan Utara / Tribunnews Kaltara', 'https://kaltara.tribunnews.com/', DATE '2026-12-17',
  'Layanan speedboat reguler Tarakan (Tengkayu I) <-> Tanjung Selor (Kayan II) beroperasi harian 07:00–16:10 WITA (estimasi headway 30 menit, durasi ~80 menit; tidak beroperasi malam hari).'
FROM routes r
WHERE r.external_id = 'kaltara:speedboat:tarakan-tanjung-selor';

INSERT INTO fares (code, mode, region_code, service_name, scheme, base_fare_idr, step_fare_idr, max_fare_idr, pricing_details, active_hours, valid_from, is_active, notes) VALUES
  ('KALTARA-SPEEDBOAT-TRK-TJS', 'kapal_feri', 'kaltara', 'Speedboat Reguler Tarakan–Tanjung Selor', 'flat', 145000, 0, 145000,
   '{"estimated": true}'::jsonb, '07:00-16:10', DATE '2026-12-17', TRUE,
   'Tarif estimasi penumpang dewasa speedboat reguler Tarakan (Tengkayu I)–Tanjung Selor (Kayan II) Rp145.000; konfirmasi di loket pelabuhan.')
ON CONFLICT (code) DO UPDATE SET
  service_name = EXCLUDED.service_name,
  base_fare_idr = EXCLUDED.base_fare_idr,
  max_fare_idr = EXCLUDED.max_fare_idr,
  pricing_details = EXCLUDED.pricing_details,
  active_hours = EXCLUDED.active_hours,
  is_active = TRUE,
  notes = EXCLUDED.notes,
  updated_at = NOW();

INSERT INTO data_sources (code, mode, region_code, service_label, source_name, source_url, license, verified_at, coverage_notes, doc_path, status) VALUES
  ('kaltara-tarakan-tanjung-selor-speedboat', 'kapal_feri', 'kaltara', 'Speedboat Reguler Tarakan–Tanjung Selor',
   'Dishub Kalimantan Utara / Tribunnews Kaltara / OpenStreetMap contributors',
   'https://kaltara.tribunnews.com/', 'OSM geography: ODbL 1.0; operational facts separately attributed', DATE '2026-12-17',
   'Wilayah aktif ke-23 (kaltara, WITA); 2 pelabuhan terverifikasi OSM (Tengkayu I node/6845898924 & Kayan II way/1312946630), jendela layanan harian 07:00–16:10 WITA (estimasi headway 30 menit, durasi ~80 menit), tarif Rp145.000 estimasi.',
   'data/kaltara_speedboat_sources.md', 'partial')
ON CONFLICT (code) DO UPDATE SET
  service_label = EXCLUDED.service_label,
  source_name = EXCLUDED.source_name,
  coverage_notes = EXCLUDED.coverage_notes,
  verified_at = EXCLUDED.verified_at,
  status = EXCLUDED.status,
  updated_at = NOW();

COMMIT;

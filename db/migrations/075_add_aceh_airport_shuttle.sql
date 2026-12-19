-- Phase 15.7D: Aceh Airport Shuttle (TKR-2A: Trans Koetaradja Koridor 2A Pusat Kota / Masjid Raya Baiturrahman <-> Bandara SIM).
-- Reuses existing region 'aceh' (Asia/Jakarta WIB) and mode 'bus_antarkota' (explicitly named Trans Koetaradja Koridor 2A).
-- Adds 2 verified OSM passenger stops:
--   - aceh:bus:baiturrahman (way/61164428,  5.5536310, 95.3171926, Pusat Kota / Masjid Raya Baiturrahman)
--   - aceh:bus:bandara-sim  (way/302810274, 5.5294657, 95.4190832, Bandara Internasional Sultan Iskandar Muda)
-- Adds 1 active route TKR-2A (bidirectional, 4 route_stops, strict daytime window 06:00-18:00 WIB,
-- est. 30m headway / 35m ride), 1 subsidized free fare rule ACEH-TKR-2A (Rp0, NOT fare_unavailable),
-- and 1 data_sources row. Zero artificial transfers (Terminal Bus Batoh is 2.95 km away).
-- Idempotent: ON CONFLICT DO UPDATE + DELETE route_stops/route_service_windows for TKR-2A.

BEGIN;

INSERT INTO stops (external_id, code, name, mode, region_code, latitude, longitude, metadata, is_active) VALUES
  ('aceh:bus:baiturrahman', 'TKR-BTR', 'Pusat Kota / Masjid Raya Baiturrahman (Trans Koetaradja)', 'bus_antarkota', 'aceh', 5.5536310, 95.3171926,
   '{"source":"OpenStreetMap contributors","osm_ref":"way/61164428","operator":"Trans Koetaradja (Dishub Aceh)","coordinate_accuracy":"verified_city_hub","boarding_note":"Trans Koetaradja Koridor 2A menuju Bandara SIM; operasional 06:00–18:00 WIB; tarif Rp0 (subsidi APBD Aceh)."}'::jsonb, TRUE),
  ('aceh:bus:bandara-sim', 'TKR-SIM', 'Bandara Sultan Iskandar Muda (Trans Koetaradja)', 'bus_antarkota', 'aceh', 5.5294657, 95.4190832,
   '{"source":"OpenStreetMap contributors","osm_ref":"way/302810274","operator":"Trans Koetaradja (Dishub Aceh)","coordinate_accuracy":"verified_airport_facility","boarding_note":"Trans Koetaradja Koridor 2A menuju Pusat Kota Banda Aceh; operasional 06:00–18:00 WIB; tarif Rp0 (subsidi APBD Aceh)."}'::jsonb, TRUE)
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
  ('aceh:bus:trans-koetaradja-2a', 'TKR-2A', 'Trans Koetaradja Koridor 2A (Pusat Kota – Bandara SIM)', 'bus_antarkota', 'aceh', '#0F766E', 30, 35, TRUE)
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
  SELECT id FROM routes WHERE external_id = 'aceh:bus:trans-koetaradja-2a'
);
DELETE FROM route_stops WHERE route_id IN (
  SELECT id FROM routes WHERE external_id = 'aceh:bus:trans-koetaradja-2a'
);

WITH ordered(route_ext, direction_id, stop_ext, seq, minutes) AS (VALUES
  ('aceh:bus:trans-koetaradja-2a', 0, 'aceh:bus:baiturrahman', 1,  0),
  ('aceh:bus:trans-koetaradja-2a', 0, 'aceh:bus:bandara-sim',  2, 35),
  ('aceh:bus:trans-koetaradja-2a', 1, 'aceh:bus:bandara-sim',  1,  0),
  ('aceh:bus:trans-koetaradja-2a', 1, 'aceh:bus:baiturrahman', 2, 35)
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
SELECT r.id, 'all', 360, 1080, 30, FALSE,
  'Dishub Aceh / Trans Koetaradja', 'https://acehprov.go.id/', DATE '2026-12-19',
  'Trans Koetaradja Koridor 2A Pusat Kota (Masjid Raya Baiturrahman) <-> Bandara SIM beroperasi 06:00–18:00 WIB (estimasi headway 30 menit, durasi ~35 menit).'
FROM routes r
WHERE r.external_id = 'aceh:bus:trans-koetaradja-2a';

INSERT INTO fares (code, mode, region_code, service_name, scheme, base_fare_idr, step_fare_idr, max_fare_idr, pricing_details, active_hours, valid_from, is_active, notes) VALUES
  ('ACEH-TKR-2A', 'bus_antarkota', 'aceh', 'Trans Koetaradja Koridor 2A (Subsidi APBD Aceh)', 'flat', 0, 0, 0,
   '{"estimated": false, "subsidized_free": true}'::jsonb, '06:00-18:00', DATE '2026-12-19', TRUE,
   'Layanan Trans Koetaradja Koridor 2A disubsidi APBD Pemerintah Aceh (Rp0 / gratis).')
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
  ('aceh-airport-shuttle', 'bus_antarkota', 'aceh', 'Trans Koetaradja Koridor 2A (Pusat Kota–Bandara SIM)',
   'Dishub Aceh / Pemerintah Aceh / BisnisNews / OpenStreetMap contributors',
   'https://acehprov.go.id/', 'OSM geography: ODbL 1.0; operational facts separately attributed', DATE '2026-12-19',
   '2 perhentian baru terverifikasi OSM (Masjid Raya Baiturrahman way/61164428 & Bandara SIM way/302810274); jendela layanan ketat 06:00–18:00 WIB (headway 30m est., durasi 35m), tarif Rp0 subsidi APBD Aceh.',
   'data/aceh_airport_shuttle_sources.md', 'partial')
ON CONFLICT (code) DO UPDATE SET
  service_label = EXCLUDED.service_label,
  source_name = EXCLUDED.source_name,
  coverage_notes = EXCLUDED.coverage_notes,
  verified_at = EXCLUDED.verified_at,
  status = EXCLUDED.status,
  updated_at = NOW();

COMMIT;

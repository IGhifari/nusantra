-- Phase 15.7C: Lampung Airport Shuttle (TLP-TKG: Bandara Radin Inten II <-> Tanjung Karang).
-- Reuses existing region 'sumbagsel' (Asia/Jakarta WIB), mode 'bus_antarkota', and existing hub 'sumbagsel:damri:154318847'.
-- Adds 1 verified OSM airport stop:
--   - sumbagsel:bus:radin-inten-2 (relation/18488456, -5.2467371, 105.1820628, Bandara Radin Inten II)
-- Adds 1 active route TLP-TKG (bidirectional, 4 route_stops, strict daytime window 04:30-21:00 WIB,
-- est. 60m headway / 55m ride), 1 route-specific fare SUMBAGSEL-BUS-BANDARA-TKG (Rp25.000 est.),
-- and 1 data_sources row. Zero new transfers (reuses Tanjung Karang hub with existing <=205m KAI transfer & DM-BKH).
-- Idempotent: ON CONFLICT DO UPDATE + DELETE route_stops/route_service_windows for TLP-TKG.

BEGIN;

INSERT INTO stops (external_id, code, name, mode, region_code, latitude, longitude, metadata, is_active) VALUES
  ('sumbagsel:bus:radin-inten-2', 'TKG-AIR', 'Bandara Radin Inten II (Bus Bandara)', 'bus_antarkota', 'sumbagsel', -5.2467371, 105.1820628,
   '{"source":"OpenStreetMap contributors","osm_ref":"relation/18488456","operator":"Trans Lampung / Bus Bandara","coordinate_accuracy":"verified_airport_facility","boarding_note":"Operasional 04:30–21:00 WIB menyesuaikan jadwal penerbangan (estimasi headway 60 menit); tarif Rp25.000."}'::jsonb, TRUE)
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
  ('sumbagsel:bus:radin-inten-tanjungkarang', 'TLP-TKG', 'Bus Bandara Trans Lampung (Radin Inten II – Tanjung Karang)', 'bus_antarkota', 'sumbagsel', '#0F766E', 60, 55, TRUE)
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
  SELECT id FROM routes WHERE external_id = 'sumbagsel:bus:radin-inten-tanjungkarang'
);
DELETE FROM route_stops WHERE route_id IN (
  SELECT id FROM routes WHERE external_id = 'sumbagsel:bus:radin-inten-tanjungkarang'
);

WITH ordered(route_ext, direction_id, stop_ext, seq, minutes) AS (VALUES
  ('sumbagsel:bus:radin-inten-tanjungkarang', 0, 'sumbagsel:bus:radin-inten-2', 1,  0),
  ('sumbagsel:bus:radin-inten-tanjungkarang', 0, 'sumbagsel:damri:154318847',   2, 55),
  ('sumbagsel:bus:radin-inten-tanjungkarang', 1, 'sumbagsel:damri:154318847',   1,  0),
  ('sumbagsel:bus:radin-inten-tanjungkarang', 1, 'sumbagsel:bus:radin-inten-2', 2, 55)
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
SELECT r.id, 'all', 270, 1260, 60, FALSE,
  'Trans Lampung / Traveloka', 'https://www.traveloka.com/', DATE '2026-12-18',
  'Bus Bandara Trans Lampung Bandara Radin Inten II <-> Tanjung Karang beroperasi 04:30–21:00 WIB (estimasi headway 60 menit menyesuaikan jadwal penerbangan, durasi ~55 menit).'
FROM routes r
WHERE r.external_id = 'sumbagsel:bus:radin-inten-tanjungkarang';

INSERT INTO fares (code, mode, region_code, service_name, scheme, base_fare_idr, step_fare_idr, max_fare_idr, pricing_details, active_hours, valid_from, is_active, notes) VALUES
  ('SUMBAGSEL-BUS-BANDARA-TKG', 'bus_antarkota', 'sumbagsel', 'Bus Bandara Trans Lampung (Radin Inten II–Tanjung Karang)', 'flat', 25000, 0, 25000,
   '{"estimated": true}'::jsonb, '04:30-21:00', DATE '2026-12-18', TRUE,
   'Tarif estimasi Bus Bandara Trans Lampung Bandara Radin Inten II–Tanjung Karang Rp25.000 per penumpang.')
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
  ('lampung-airport-shuttle', 'bus_antarkota', 'sumbagsel', 'Bus Bandara Trans Lampung (Radin Inten II–Tanjung Karang)',
   'Trans Lampung / Traveloka / OpenStreetMap contributors',
   'https://www.traveloka.com/', 'OSM geography: ODbL 1.0; operational facts separately attributed', DATE '2026-12-18',
   '1 perhentian baru terverifikasi OSM (Bandara Radin Inten II relation/18488456) berbagi hub Tanjung Karang (sumbagsel:damri:154318847); jendela layanan 04:30–21:00 WIB (headway 60m est., durasi 55m), tarif Rp25.000 estimasi.',
   'data/lampung_airport_shuttle_sources.md', 'partial')
ON CONFLICT (code) DO UPDATE SET
  service_label = EXCLUDED.service_label,
  source_name = EXCLUDED.source_name,
  coverage_notes = EXCLUDED.coverage_notes,
  verified_at = EXCLUDED.verified_at,
  status = EXCLUDED.status,
  updated_at = NOW();

COMMIT;

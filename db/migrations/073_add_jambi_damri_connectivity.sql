-- Phase 15.7B: Jambi DAMRI Connectivity (24th active region 'jambi' + DM-PLM-JMB Palembang -> Jambi).
-- Registers 'jambi' (Jambi, island 'Sumatra', Asia/Jakarta WIB) connected to 'sumbagsel'.
-- Reuses existing mode 'damri'.
-- Adds 2 verified OSM passenger stops:
--   - sumbagsel:damri:alang-alang-lebar (relation/10713149, -2.9394118, 104.7000131, Pool DAMRI KM 9 / Alang-Alang Lebar Palembang)
--   - jambi:damri:alam-barajo           (node/5026015934,   -1.6293536, 103.5537462, Terminal Alam Barajo Jambi)
-- Adds 1 active route DM-PLM-JMB (outbound dir 0 only: 20:00 -> 05:00+1 WIB, 540 min / 9h est., overnight, service_days = 127;
-- reverse Jambi -> Palembang deferred pending single verified fixed departure time instead of 14:00-20:00 range).
-- Adds 1 route-specific estimated fare JAMBI-DAMRI-PLM-JMB (Rp150.000) and 1 data_sources row.
-- Zero artificial transfers (nearest LRT Asrama Haji is 2.55 km away).
-- Idempotent: ON CONFLICT DO UPDATE + DELETE route_trip_stops/route_stops for DM-PLM-JMB.

BEGIN;

INSERT INTO regions (code, name, island, timezone, center_lat, center_lng, default_zoom, status) VALUES
  ('jambi', 'Jambi', 'Sumatra', 'Asia/Jakarta', -1.6100000, 103.6100000, 10, 'active')
ON CONFLICT (code) DO UPDATE SET
  name = EXCLUDED.name,
  island = EXCLUDED.island,
  timezone = EXCLUDED.timezone,
  center_lat = EXCLUDED.center_lat,
  center_lng = EXCLUDED.center_lng,
  default_zoom = EXCLUDED.default_zoom,
  status = 'active';

INSERT INTO stops (external_id, code, name, mode, region_code, latitude, longitude, metadata, is_active) VALUES
  ('sumbagsel:damri:alang-alang-lebar', 'DMR-AAL', 'Pool DAMRI KM 9 / Alang-Alang Lebar Palembang', 'damri', 'sumbagsel', -2.9394118, 104.7000131,
   '{"source":"OpenStreetMap contributors","osm_ref":"relation/10713149","operator":"Perum DAMRI","coordinate_accuracy":"representative_passenger_facility","boarding_note":"Keberangkatan DAMRI Palembang–Jambi sekitar 20:00 WIB; konfirmasi di DAMRI Apps."}'::jsonb, TRUE),
  ('jambi:damri:alam-barajo', 'DMR-ABJ', 'Terminal Alam Barajo Jambi (DAMRI)', 'damri', 'jambi', -1.6293536, 103.5537462,
   '{"source":"OpenStreetMap contributors","osm_ref":"node/5026015934","operator":"Perum DAMRI","coordinate_accuracy":"verified_bus_station","boarding_note":"Arah balik Jambi–Palembang ditunda menunggu jadwal tetap terverifikasi; konfirmasi di DAMRI Apps."}'::jsonb, TRUE)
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
  ('jambi:damri:palembang-jambi', 'DM-PLM-JMB', 'DAMRI Palembang (Alang-Alang Lebar) – Jambi (Alam Barajo)', 'damri', 'jambi', '#1E3A8A', 720, 540, TRUE)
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

DELETE FROM route_trip_stops WHERE route_id IN (
  SELECT id FROM routes WHERE external_id = 'jambi:damri:palembang-jambi'
);
DELETE FROM route_stops WHERE route_id IN (
  SELECT id FROM routes WHERE external_id = 'jambi:damri:palembang-jambi'
);

WITH ordered(route_ext, direction_id, stop_ext, seq, minutes) AS (VALUES
  ('jambi:damri:palembang-jambi', 0, 'sumbagsel:damri:alang-alang-lebar', 1,   0),
  ('jambi:damri:palembang-jambi', 0, 'jambi:damri:alam-barajo',           2, 540)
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

INSERT INTO route_trip_stops (route_id, direction_id, trip_code, stop_id, valid_from, arrival_minute, departure_minute, time_estimated, service_days, valid_until)
SELECT r.id, v.dir, v.trip_code, s.id, DATE '2026-12-18', v.minute, v.minute, TRUE, 127, NULL
FROM (VALUES
  ('jambi:damri:palembang-jambi', 0, 'DM-PLM-JMB-20', 'sumbagsel:damri:alang-alang-lebar', 1200),
  ('jambi:damri:palembang-jambi', 0, 'DM-PLM-JMB-20', 'jambi:damri:alam-barajo',           1740)
) v(route_ext, dir, trip_code, ext, minute)
JOIN routes r ON r.external_id = v.route_ext
JOIN stops s ON s.external_id = v.ext;

INSERT INTO fares (code, mode, region_code, service_name, scheme, base_fare_idr, step_fare_idr, max_fare_idr, pricing_details, active_hours, valid_from, is_active, notes) VALUES
  ('JAMBI-DAMRI-PLM-JMB', 'damri', 'jambi', 'DAMRI Palembang–Jambi (Bisnis)', 'flat', 150000, 0, 150000,
   '{"estimated": true}'::jsonb, '00:00-24:00', DATE '2026-12-18', TRUE,
   'Tarif estimasi kelas bisnis DAMRI Palembang–Jambi Rp150.000 (kisaran Rp150.000–Rp160.000); konfirmasi di DAMRI Apps.')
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
  ('jambi-damri-palembang', 'damri', 'jambi', 'DAMRI Palembang–Jambi',
   'Perum DAMRI / Tirto.id / redBus / OpenStreetMap contributors',
   'https://damri.co.id/', 'OSM geography: ODbL 1.0; operational facts separately attributed', DATE '2026-12-18',
   'Wilayah aktif ke-24 (jambi, WIB); 2 perhentian baru (Alang-Alang Lebar Palembang & Terminal Alam Barajo Jambi node/5026015934); arah pergi 20:00->05:00+1 WIB (540m est.), tarif Rp150.000 est.; arah balik Jambi->Palembang ditunda.',
   'data/jambi_damri_sources.md', 'partial')
ON CONFLICT (code) DO UPDATE SET
  service_label = EXCLUDED.service_label,
  source_name = EXCLUDED.source_name,
  coverage_notes = EXCLUDED.coverage_notes,
  verified_at = EXCLUDED.verified_at,
  status = EXCLUDED.status,
  updated_at = NOW();

COMMIT;

-- Phase 15.5F: Timor & Kupang Transit Implementation (Express Bahari Kupang Tenau <-> Rote Ba'a).
-- Region #21 ('timor', WITA Asia/Makassar, isolated from other regional groups).
-- Reuses existing mode 'kapal_feri' (0 new modes).
-- 2 verified OSM passenger terminals, 1 active route (2 directions, 4 route_stops, 4 route_trip_stops):
--   Dir 0 (EB-KPG-09): Terminal Penumpang Pelabuhan Tenau Kupang 09:00 -> Pelabuhan Ba'a Rote 11:15 WITA (~135 mnt)
--   Dir 1 (EB-BAA-12): Terminal Penumpang Pelabuhan Ba'a Rote 12:00 -> Pelabuhan Tenau Kupang 14:15 WITA (~135 mnt)
-- Fare: Rp187.000 estimasi (Executive Rp174.000–Rp187.000, VIP Rp204.000–Rp217.000; konfirmasi di Express Bahari Mobile).
-- Idempotent: ON CONFLICT + DELETE route_stops/route_trip_stops per rute.

BEGIN;

INSERT INTO regions (code, name, island, timezone, center_lat, center_lng, default_zoom, status) VALUES
  ('timor', 'Timor & Kupang', 'Nusa Tenggara', 'Asia/Makassar', -10.1772, 123.6070, 10, 'active')
ON CONFLICT (code) DO UPDATE SET
  name = EXCLUDED.name,
  island = EXCLUDED.island,
  timezone = EXCLUDED.timezone,
  center_lat = EXCLUDED.center_lat,
  center_lng = EXCLUDED.center_lng,
  default_zoom = EXCLUDED.default_zoom,
  status = EXCLUDED.status;

INSERT INTO stops (external_id, code, name, mode, region_code, latitude, longitude, metadata, is_active) VALUES
  ('timor:feri:tenau', 'FR-TNU', 'Terminal Penumpang Pelabuhan Tenau Kupang', 'kapal_feri', 'timor', -10.1933481, 123.5277360,
   '{"source":"OpenStreetMap contributors","osm_ref":"way/139219978","operator":"Express Bahari","coordinate_accuracy":"representative_passenger_facility","ticket_channel":"Express Bahari Mobile"}'::jsonb, TRUE),
  ('timor:feri:baa', 'FR-BAA', 'Terminal Penumpang Pelabuhan Ba''a Rote', 'kapal_feri', 'timor', -10.7251949, 123.0441557,
   '{"source":"OpenStreetMap contributors","osm_ref":"way/1577663055","operator":"Express Bahari","coordinate_accuracy":"representative_passenger_facility","ticket_channel":"Express Bahari Mobile"}'::jsonb, TRUE)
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
  ('timor:feri:tenau-baa', 'EB-KPG', 'Express Bahari Kupang (Tenau) – Rote (Ba''a)', 'kapal_feri', 'timor', '#0284C7', 720, 135, TRUE)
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
  SELECT id FROM routes WHERE external_id = 'timor:feri:tenau-baa'
);
DELETE FROM route_stops WHERE route_id IN (
  SELECT id FROM routes WHERE external_id = 'timor:feri:tenau-baa'
);

WITH ordered(direction_id, stop_ext, seq, minutes) AS (VALUES
  (0, 'timor:feri:tenau', 1,   0),
  (0, 'timor:feri:baa',   2, 135),
  (1, 'timor:feri:baa',   1,   0),
  (1, 'timor:feri:tenau', 2, 135)
), points AS (
  SELECT r.id route_id, s.id stop_id, o.direction_id, o.seq, o.minutes,
    ST_SetSRID(ST_MakePoint(s.longitude, s.latitude), 4326)::geography geom,
    LAG(ST_SetSRID(ST_MakePoint(s.longitude, s.latitude), 4326)::geography)
      OVER (PARTITION BY r.id, o.direction_id ORDER BY o.seq) prev_geom
  FROM ordered o
  JOIN routes r ON r.external_id = 'timor:feri:tenau-baa'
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
SELECT r.id, v.dir, v.trip_code, s.id, DATE '2026-12-17', v.minute, v.minute, TRUE, 127, NULL
FROM routes r
CROSS JOIN (VALUES
  (0, 'EB-KPG-09', 'timor:feri:tenau', 540),
  (0, 'EB-KPG-09', 'timor:feri:baa',   675),
  (1, 'EB-BAA-12', 'timor:feri:baa',   720),
  (1, 'EB-BAA-12', 'timor:feri:tenau', 855)
) v(dir, trip_code, ext, minute)
JOIN stops s ON s.external_id = v.ext
WHERE r.external_id = 'timor:feri:tenau-baa';

INSERT INTO fares (code, mode, region_code, service_name, scheme, base_fare_idr, step_fare_idr, max_fare_idr, valid_from, is_active, pricing_details, notes) VALUES
  ('TIMOR-EXPRESS-BAHARI-KPG-ROTE', 'kapal_feri', 'timor', 'Express Bahari Kupang (Tenau) – Rote (Ba''a)', 'flat',
   187000, 0, 217000, DATE '2026-12-17', TRUE,
   '{"estimated": true, "fare_range_idr": [174000, 217000], "ticket_channel": "Express Bahari Mobile"}'::jsonb,
   'Estimasi tarif kelas Eksekutif Express Bahari Kupang–Rote Rp187.000 (arah balik Rp174.000; VIP Rp204.000–Rp217.000; konfirmasi di Express Bahari Mobile).')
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
  ('timor-express-bahari', 'kapal_feri', 'timor', 'Express Bahari Kupang (Tenau) – Rote (Ba''a)', 'Express Bahari / OpenStreetMap contributors',
   'https://expressbahari.com/', 'OSM geography: ODbL 1.0; operational facts separately attributed', DATE '2026-12-17',
   '2 terminal penumpang terverifikasi OSM (Tenau & Ba''a), jadwal harian estimasi 09:00 WITA (Kupang->Rote) dan 12:00 WITA (Rote->Kupang), durasi ~135 mnt, tarif estimasi Rp187.000; DAMRI El Tari, bemo Kupang, DAMRI Trans-Timor, dan ASDP Bolok–Pantai Baru ditunda.',
   'data/timor_kupang_sources.md', 'partial')
ON CONFLICT (code) DO UPDATE SET
  service_label = EXCLUDED.service_label,
  source_name = EXCLUDED.source_name,
  coverage_notes = EXCLUDED.coverage_notes,
  verified_at = EXCLUDED.verified_at,
  status = EXCLUDED.status,
  updated_at = NOW();

COMMIT;

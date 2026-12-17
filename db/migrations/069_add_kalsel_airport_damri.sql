-- Phase 15.6D: Kalimantan Selatan Airport DAMRI Expansion (DM-BDJ: Bandara Syamsudin Noor <-> Gambut Barakat <-> Siring Km 0).
-- Reuses existing region 'kalsel' (Asia/Makassar WITA), mode 'damri', and legitimately recovers 'kalsel:damri:gambut'.
-- Keeps inactive interprovincial DM-BJM (Batu Ampar-Banjarmasin) inactive and preserves kalsel:bbk:syamsudin-noor deferred notice.
-- Adds 2 verified passenger stops (kalsel:damri:syamsudin-noor, kalsel:damri:siring), 1 active route DM-BDJ,
-- 6 route_stops, 12 route_trip_stops (verified first/last boundary departures: 09:30 & 19:00 WITA from Airport; 07:00 & 17:00 WITA from Siring),
-- 1 estimated fare rule KSL-DAMRI-BDJ (Rp75.000), 4 directed same-hub 0m transfers (Gambut & Siring), and 1 data_sources row.
-- Idempotent: ON CONFLICT DO UPDATE + DELETE route_trip_stops/route_stops for DM-BDJ.

BEGIN;

-- 1. Add DAMRI airport and Siring Km 0 stops (distinct from Trans Banjarbakula stops)
INSERT INTO stops (external_id, code, name, mode, region_code, latitude, longitude, metadata, is_active) VALUES
  ('kalsel:damri:syamsudin-noor', 'DMR-BDJ', 'Bandara Syamsudin Noor (DAMRI)', 'damri', 'kalsel', -3.4412117, 114.7572252,
   '{"source":"OpenStreetMap contributors","operator":"Perum DAMRI","coordinate_accuracy":"verified_airport_facility","fare_note":"Tarif DAMRI Bandara Syamsudin Noor–Siring Km 0 Rp75.000 (estimasi); konfirmasi di DAMRI Apps"}'::jsonb, TRUE),
  ('kalsel:damri:siring', 'DMR-SRG', 'Siring Km 0 Banjarmasin (DAMRI)', 'damri', 'kalsel', -3.3150739, 114.5925353,
   '{"source":"OpenStreetMap contributors","operator":"Perum DAMRI","coordinate_accuracy":"verified_hub_facility","fare_note":"Tarif DAMRI Siring Km 0–Bandara Syamsudin Noor Rp75.000 (estimasi); konfirmasi di DAMRI Apps"}'::jsonb, TRUE)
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

-- 2. Legitimately recover kalsel:damri:gambut (now served by DM-BDJ at Terminal Gambut Barakat Km 17)
UPDATE stops
SET metadata = (COALESCE(metadata, '{}'::jsonb) - 'routing_unavailable_reason')
  || '{"recovered_by":"DM-BDJ","service":"DAMRI Bandara Syamsudin Noor–Gambut–Siring Km 0"}'::jsonb,
  is_active = TRUE,
  updated_at = NOW()
WHERE external_id = 'kalsel:damri:gambut';

-- 3. Add active airport DAMRI route DM-BDJ (distinct from inactive interprovincial DM-BJM)
INSERT INTO routes (external_id, code, name, mode, region_code, color_hex, avg_headway_minutes, avg_stop_minutes, is_active) VALUES
  ('kalsel:damri:syamsudin-noor', 'DM-BDJ', 'DAMRI Bandara Syamsudin Noor – Gambut – Siring Km 0', 'damri', 'kalsel', '#1E3A8A', 120, 60, TRUE)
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
  SELECT id FROM routes WHERE external_id = 'kalsel:damri:syamsudin-noor'
);
DELETE FROM route_stops WHERE route_id IN (
  SELECT id FROM routes WHERE external_id = 'kalsel:damri:syamsudin-noor'
);

WITH ordered(route_ext, direction_id, stop_ext, seq, minutes) AS (VALUES
  ('kalsel:damri:syamsudin-noor', 0, 'kalsel:damri:syamsudin-noor', 1,  0),
  ('kalsel:damri:syamsudin-noor', 0, 'kalsel:damri:gambut',         2, 20),
  ('kalsel:damri:syamsudin-noor', 0, 'kalsel:damri:siring',         3, 40),
  ('kalsel:damri:syamsudin-noor', 1, 'kalsel:damri:siring',         1,  0),
  ('kalsel:damri:syamsudin-noor', 1, 'kalsel:damri:gambut',         2, 40),
  ('kalsel:damri:syamsudin-noor', 1, 'kalsel:damri:syamsudin-noor', 3, 20)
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

-- Verified boundary departures (daily, WITA):
--   dir 0 (Airport -> Gambut -> Siring): 09:30 (570) and 19:00 (1140)
--   dir 1 (Siring -> Gambut -> Airport): 07:00 (420) and 17:00 (1020)
INSERT INTO route_trip_stops (route_id, direction_id, trip_code, stop_id, valid_from, arrival_minute, departure_minute, time_estimated, service_days, valid_until)
SELECT r.id, v.dir, v.trip_code, s.id, DATE '2026-12-17', v.minute, v.minute, TRUE, 127, NULL
FROM (VALUES
  ('kalsel:damri:syamsudin-noor', 0, 'DM-BDJ-0930', 'kalsel:damri:syamsudin-noor',  570),
  ('kalsel:damri:syamsudin-noor', 0, 'DM-BDJ-0930', 'kalsel:damri:gambut',          590),
  ('kalsel:damri:syamsudin-noor', 0, 'DM-BDJ-0930', 'kalsel:damri:siring',          630),
  ('kalsel:damri:syamsudin-noor', 0, 'DM-BDJ-1900', 'kalsel:damri:syamsudin-noor', 1140),
  ('kalsel:damri:syamsudin-noor', 0, 'DM-BDJ-1900', 'kalsel:damri:gambut',         1160),
  ('kalsel:damri:syamsudin-noor', 0, 'DM-BDJ-1900', 'kalsel:damri:siring',         1200),
  ('kalsel:damri:syamsudin-noor', 1, 'DM-BDJ-R0700', 'kalsel:damri:siring',         420),
  ('kalsel:damri:syamsudin-noor', 1, 'DM-BDJ-R0700', 'kalsel:damri:gambut',         460),
  ('kalsel:damri:syamsudin-noor', 1, 'DM-BDJ-R0700', 'kalsel:damri:syamsudin-noor', 480),
  ('kalsel:damri:syamsudin-noor', 1, 'DM-BDJ-R1700', 'kalsel:damri:siring',        1020),
  ('kalsel:damri:syamsudin-noor', 1, 'DM-BDJ-R1700', 'kalsel:damri:gambut',        1060),
  ('kalsel:damri:syamsudin-noor', 1, 'DM-BDJ-R1700', 'kalsel:damri:syamsudin-noor',1080)
) v(route_ext, dir, trip_code, ext, minute)
JOIN routes r ON r.external_id = v.route_ext
JOIN stops s ON s.external_id = v.ext;

-- 4. Estimated flat fare rule KSL-DAMRI-BDJ (Rp75.000)
INSERT INTO fares (code, mode, region_code, service_name, scheme, base_fare_idr, step_fare_idr, max_fare_idr, pricing_details, active_hours, valid_from, is_active, notes) VALUES
  ('KSL-DAMRI-BDJ', 'damri', 'kalsel', 'DAMRI Bandara Syamsudin Noor–Siring Km 0', 'flat', 75000, 0, 75000,
   '{"estimated": true}'::jsonb, '07:00-19:00', DATE '2026-12-17', TRUE,
   'Tarif resmi DAMRI Bandara Syamsudin Noor–Siring Km 0 via Gambut Barakat Rp75.000 sekali jalan (estimasi; konfirmasi di DAMRI Apps).')
ON CONFLICT (code) DO UPDATE SET
  service_name = EXCLUDED.service_name,
  base_fare_idr = EXCLUDED.base_fare_idr,
  max_fare_idr = EXCLUDED.max_fare_idr,
  pricing_details = EXCLUDED.pricing_details,
  active_hours = EXCLUDED.active_hours,
  is_active = TRUE,
  notes = EXCLUDED.notes,
  updated_at = NOW();

-- 5. Verified same-hub 0m transfers between DAMRI and Trans Banjarbakula at Gambut Barakat & Siring Km 0
INSERT INTO transfers (from_stop_id, to_stop_id, walk_distance_m, walk_minutes)
SELECT s1.id, s2.id, 0, 1.0
FROM (VALUES
  ('kalsel:damri:gambut', 'kalsel:bbk:gambut-barakat'),
  ('kalsel:bbk:gambut-barakat', 'kalsel:damri:gambut'),
  ('kalsel:damri:siring', 'kalsel:bbk:taman-siring'),
  ('kalsel:bbk:taman-siring', 'kalsel:damri:siring')
) pairs(from_ext, to_ext)
JOIN stops s1 ON s1.external_id = pairs.from_ext
JOIN stops s2 ON s2.external_id = pairs.to_ext
ON CONFLICT (from_stop_id, to_stop_id) DO NOTHING;

-- 6. Register operational data source
INSERT INTO data_sources (code, mode, region_code, service_label, source_name, source_url, license, verified_at, coverage_notes, doc_path, status) VALUES
  ('kalsel-airport-damri', 'damri', 'kalsel', 'DAMRI Bandara Syamsudin Noor–Gambut–Siring Km 0',
   'Perum DAMRI / BCA Sekuritas / BanuaTV / OpenStreetMap contributors',
   'https://damri.co.id/', 'OSM geography: ODbL 1.0; operational facts separately attributed', DATE '2026-12-17',
   '2 perhentian baru (Bandara Syamsudin Noor DAMRI & Siring Km 0 DAMRI) + pemulihan sah kalsel:damri:gambut; jadwal harian batas awal/akhir WITA (09:30 & 19:00 dari Bandara, 07:00 & 17:00 dari Siring), durasi ~60 menit, tarif Rp75.000 estimasi; DM-BJM tetap nonaktif.',
   'data/kalsel_airport_damri_sources.md', 'partial')
ON CONFLICT (code) DO UPDATE SET
  service_label = EXCLUDED.service_label,
  source_name = EXCLUDED.source_name,
  coverage_notes = EXCLUDED.coverage_notes,
  verified_at = EXCLUDED.verified_at,
  status = EXCLUDED.status,
  updated_at = NOW();

COMMIT;

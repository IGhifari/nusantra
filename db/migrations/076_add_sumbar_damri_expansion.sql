-- Phase 15.7E: Sumbar DAMRI Expansion (DM-BIM-BKT: DAMRI KSPN Bandara Internasional Minangkabau <-> Bukittinggi).
-- Reuses existing region 'sumbar' (Asia/Jakarta WIB) and mode 'damri'.
-- Adds 2 verified OSM passenger stops:
--   - sumbar:damri:bim         (-0.7833205, 100.2865820, Bandara Internasional Minangkabau DAMRI, same airport hub as sumbar:ka:BIM)
--   - sumbar:damri:bukittinggi (way/1375076612, -0.3052036, 100.3695462, Jam Gadang / Lapangan Kantin Bukittinggi)
-- Adds 1 active route DM-BIM-BKT (bidirectional, 4 route_stops, 4 route_trip_stops):
--   - dir 0 (DM-BIM-BKT-09):  BIM -> Bukittinggi (09:00 -> 13:00 WIB, 240m / 4h est., service_days = 127)
--   - dir 1 (DM-BIM-BKT-R14): Bukittinggi -> BIM (14:00 -> 18:00 WIB, 240m / 4h est., service_days = 127)
-- Adds 2 directed 0m same-hub transfers (sumbar:damri:bim <-> sumbar:ka:BIM, 1.0 min) connecting Minangkabau Ekspres (SB-M) to Bukittinggi.
-- Adds 1 route-specific estimated fare SUMBAR-DAMRI-BIM-BKT (Rp25.000) and 1 data_sources row.
-- Idempotent: ON CONFLICT DO UPDATE + DELETE route_trip_stops/route_stops for DM-BIM-BKT.

BEGIN;

INSERT INTO stops (external_id, code, name, mode, region_code, latitude, longitude, metadata, is_active) VALUES
  ('sumbar:damri:bim', 'DMR-BIM', 'Bandara Internasional Minangkabau (DAMRI)', 'damri', 'sumbar', -0.7833205, 100.286582,
   '{"source":"OpenStreetMap contributors","operator":"Perum DAMRI (KSPN)","coordinate_accuracy":"verified_airport_facility","boarding_note":"DAMRI KSPN BIM–Bukittinggi berangkat ~09:00 WIB; terhubung dengan Stasiun KA Bandara Minangkabau (SB-M)."}'::jsonb, TRUE),
  ('sumbar:damri:bukittinggi', 'DMR-BKT', 'Bukittinggi Jam Gadang / Lapangan Kantin (DAMRI)', 'damri', 'sumbar', -0.3052036, 100.3695462,
   '{"source":"OpenStreetMap contributors","osm_ref":"way/1375076612","operator":"Perum DAMRI (KSPN)","coordinate_accuracy":"verified_city_hub","boarding_note":"DAMRI KSPN Bukittinggi–BIM berangkat ~14:00 WIB dari kawasan Lapangan Kantin / Jam Gadang."}'::jsonb, TRUE)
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
  ('sumbar:damri:bim-bukittinggi', 'DM-BIM-BKT', 'DAMRI KSPN Bandara Minangkabau (BIM) – Bukittinggi', 'damri', 'sumbar', '#1E3A8A', 720, 240, TRUE)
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
  SELECT id FROM routes WHERE external_id = 'sumbar:damri:bim-bukittinggi'
);
DELETE FROM route_stops WHERE route_id IN (
  SELECT id FROM routes WHERE external_id = 'sumbar:damri:bim-bukittinggi'
);

WITH ordered(route_ext, direction_id, stop_ext, seq, minutes) AS (VALUES
  ('sumbar:damri:bim-bukittinggi', 0, 'sumbar:damri:bim',         1,   0),
  ('sumbar:damri:bim-bukittinggi', 0, 'sumbar:damri:bukittinggi', 2, 240),
  ('sumbar:damri:bim-bukittinggi', 1, 'sumbar:damri:bukittinggi', 1,   0),
  ('sumbar:damri:bim-bukittinggi', 1, 'sumbar:damri:bim',         2, 240)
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
SELECT r.id, v.dir, v.trip_code, s.id, DATE '2026-12-19', v.minute, v.minute, TRUE, 127, NULL
FROM (VALUES
  ('sumbar:damri:bim-bukittinggi', 0, 'DM-BIM-BKT-09',  'sumbar:damri:bim',          540),
  ('sumbar:damri:bim-bukittinggi', 0, 'DM-BIM-BKT-09',  'sumbar:damri:bukittinggi',  780),
  ('sumbar:damri:bim-bukittinggi', 1, 'DM-BIM-BKT-R14', 'sumbar:damri:bukittinggi',  840),
  ('sumbar:damri:bim-bukittinggi', 1, 'DM-BIM-BKT-R14', 'sumbar:damri:bim',         1080)
) v(route_ext, dir, trip_code, ext, minute)
JOIN routes r ON r.external_id = v.route_ext
JOIN stops s ON s.external_id = v.ext;

INSERT INTO transfers (from_stop_id, to_stop_id, walk_distance_m, walk_minutes)
SELECT s1.id, s2.id, 0, 1.0
FROM (VALUES
  ('sumbar:damri:bim', 'sumbar:ka:BIM'),
  ('sumbar:ka:BIM', 'sumbar:damri:bim')
) pairs(from_ext, to_ext)
JOIN stops s1 ON s1.external_id = pairs.from_ext
JOIN stops s2 ON s2.external_id = pairs.to_ext
ON CONFLICT (from_stop_id, to_stop_id) DO NOTHING;

INSERT INTO fares (code, mode, region_code, service_name, scheme, base_fare_idr, step_fare_idr, max_fare_idr, pricing_details, active_hours, valid_from, is_active, notes) VALUES
  ('SUMBAR-DAMRI-BIM-BKT', 'damri', 'sumbar', 'DAMRI KSPN Bandara Minangkabau–Bukittinggi', 'flat', 25000, 0, 25000,
   '{"estimated": true}'::jsonb, '09:00-18:00', DATE '2026-12-19', TRUE,
   'Tarif estimasi DAMRI KSPN BIM–Bukittinggi Rp25.000 sekali jalan; konfirmasi di DAMRI Apps.')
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
  ('sumbar-damri-bim-bukittinggi', 'damri', 'sumbar', 'DAMRI KSPN Bandara Minangkabau–Bukittinggi',
   'Perum DAMRI / KotaBukittinggi / RRI / Kompas / OpenStreetMap contributors',
   'https://damri.co.id/', 'OSM geography: ODbL 1.0; operational facts separately attributed', DATE '2026-12-19',
   '2 perhentian baru (BIM DAMRI & Bukittinggi Jam Gadang way/1375076612) + 2 transfer 0m same-hub ke KA Bandara Minangkabau (sumbar:ka:BIM); jadwal harian estimasi 09:00->13:00 WIB (pergi) & 14:00->18:00 WIB (pulang), tarif Rp25.000 estimasi.',
   'data/sumbar_damri_expansion_sources.md', 'partial')
ON CONFLICT (code) DO UPDATE SET
  service_label = EXCLUDED.service_label,
  source_name = EXCLUDED.source_name,
  coverage_notes = EXCLUDED.coverage_notes,
  verified_at = EXCLUDED.verified_at,
  status = EXCLUDED.status,
  updated_at = NOW();

COMMIT;

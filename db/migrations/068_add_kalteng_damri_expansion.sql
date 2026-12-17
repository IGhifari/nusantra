-- Phase 15.6C: Kalimantan Tengah DAMRI Expansion (Palangka Raya <-> Pangkalan Bun).
-- Reuses existing region 'kalteng' (Asia/Jakarta WIB), mode 'damri', and shared stop 'kalteng:damri:wagara'.
-- Adds 1 verified OSM passenger stop (node/4763212489, Terminal Natai Suka Pangkalan Bun),
-- 1 active route DM-PR-PKB (2 independently verified directions, 4 route_stops, 4 route_trip_stops):
--   - dir 0 (DM-PKB-08):  W.A. Gara -> Natai Suka (08:00 -> 18:30 WIB, ~630 min / 10h30m est.)
--   - dir 1 (DM-PKB-R19): Natai Suka -> W.A. Gara (19:00 -> 05:30+1 WIB, ~630 min / 10h30m est., overnight)
-- Fare policy: dynamic DAMRI tariff -> fare_unavailable: true (isolated from KTG-DAMRI-SMP / KTG-DAMRI-BJM).
-- Idempotent: ON CONFLICT DO UPDATE + DELETE route_trip_stops/route_stops for DM-PR-PKB.

BEGIN;

INSERT INTO stops (external_id, code, name, mode, region_code, latitude, longitude, metadata, is_active) VALUES
  ('kalteng:damri:pangkalan-bun', 'DMR-PKB', 'Terminal Natai Suka Pangkalan Bun (DAMRI)', 'damri', 'kalteng', -2.6740379, 111.6526669,
   '{"source":"OpenStreetMap contributors","osm_ref":"node/4763212489","operator":"Perum DAMRI","coordinate_accuracy":"verified_bus_station","fare_note":"Tarif dinamis DAMRI Palangka Raya–Pangkalan Bun (~Rp150.000–Rp370.000); konfirmasi di DAMRI Apps"}'::jsonb, TRUE)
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
  ('kalteng:damri:pangkalan-bun', 'DM-PR-PKB', 'DAMRI Palangka Raya (W.A. Gara) – Pangkalan Bun (Natai Suka)', 'damri', 'kalteng', '#1E3A8A', 720, 630, TRUE)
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
  SELECT id FROM routes WHERE external_id = 'kalteng:damri:pangkalan-bun'
);
DELETE FROM route_stops WHERE route_id IN (
  SELECT id FROM routes WHERE external_id = 'kalteng:damri:pangkalan-bun'
);

WITH ordered(route_ext, direction_id, stop_ext, seq, minutes) AS (VALUES
  ('kalteng:damri:pangkalan-bun', 0, 'kalteng:damri:wagara',        1,   0),
  ('kalteng:damri:pangkalan-bun', 0, 'kalteng:damri:pangkalan-bun', 2, 630),
  ('kalteng:damri:pangkalan-bun', 1, 'kalteng:damri:pangkalan-bun', 1,   0),
  ('kalteng:damri:pangkalan-bun', 1, 'kalteng:damri:wagara',        2, 630)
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
SELECT r.id, v.dir, v.trip_code, s.id, DATE '2026-12-17', v.minute, v.minute, TRUE, 127, NULL
FROM (VALUES
  ('kalteng:damri:pangkalan-bun', 0, 'DM-PKB-08',  'kalteng:damri:wagara',         480),
  ('kalteng:damri:pangkalan-bun', 0, 'DM-PKB-08',  'kalteng:damri:pangkalan-bun', 1110),
  ('kalteng:damri:pangkalan-bun', 1, 'DM-PKB-R19', 'kalteng:damri:pangkalan-bun', 1140),
  ('kalteng:damri:pangkalan-bun', 1, 'DM-PKB-R19', 'kalteng:damri:wagara',        1770)
) v(route_ext, dir, trip_code, ext, minute)
JOIN routes r ON r.external_id = v.route_ext
JOIN stops s ON s.external_id = v.ext;

INSERT INTO data_sources (code, mode, region_code, service_label, source_name, source_url, license, verified_at, coverage_notes, doc_path, status) VALUES
  ('kalteng-damri-expansion', 'damri', 'kalteng', 'DAMRI Palangka Raya–Pangkalan Bun',
   'Perum DAMRI / redBus / Traveloka / OpenStreetMap contributors',
   'https://damri.co.id/', 'OSM geography: ODbL 1.0; operational facts separately attributed', DATE '2026-12-17',
   '1 perhentian baru terverifikasi OSM (Terminal Natai Suka Pangkalan Bun, node/4763212489) berbagi Terminal Tipe A W.A. Gara; jadwal harian estimasi 08:00 WIB (pergi) & 19:00 WIB (pulang, overnight), durasi ~10,5 jam (630 menit); tarif dinamis (fare_unavailable).',
   'data/kalteng_damri_expansion_sources.md', 'partial')
ON CONFLICT (code) DO UPDATE SET
  service_label = EXCLUDED.service_label,
  source_name = EXCLUDED.source_name,
  coverage_notes = EXCLUDED.coverage_notes,
  verified_at = EXCLUDED.verified_at,
  status = EXCLUDED.status,
  updated_at = NOW();

COMMIT;

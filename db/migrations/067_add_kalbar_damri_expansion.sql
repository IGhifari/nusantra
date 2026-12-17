-- Phase 15.6B: Kalimantan Barat DAMRI Expansion (Pontianak <-> Singkawang & Pontianak <-> Sintang).
-- Reuses existing region 'kalbar' (Asia/Jakarta WIB), mode 'damri', and shared stop 'kalbar:damri:ambawang'.
-- Adds 2 verified OSM passenger stops, 2 active routes (3 evidence-supported directions, 6 route_stops, 6 route_trip_stops):
--   1. DM-PNK-SKW (kalbar:damri:singkawang): ALBN Sei Ambawang -> Singkawang Grand Mall (08:00 WIB, ~240 min / 4h est.; reverse Singkawang -> Ambawang deferred pending verified domestic departure time)
--   2. DM-PNK-STG (kalbar:damri:sintang):    ALBN Sei Ambawang <-> DAMRI Sintang Sungai Durian (08:00 WIB, ~480 min / 8h est.)
-- Putussibau (14:00 WIB Royal Rp340.000) remains deferred to keep scope bounded to 2 routes.
-- Idempotent: ON CONFLICT + DELETE route_stops/route_trip_stops per rute.

BEGIN;

INSERT INTO stops (external_id, code, name, mode, region_code, latitude, longitude, metadata, is_active) VALUES
  ('kalbar:damri:singkawang', 'DMR-SKW', 'DAMRI Singkawang Grand Mall', 'damri', 'kalbar', 0.8985222, 108.9693142,
   '{"source":"OpenStreetMap contributors","osm_ref":"way/573790177","operator":"Perum DAMRI","coordinate_accuracy":"representative_passenger_facility","fare_note":"Estimasi tarif Pontianak–Singkawang ~Rp100.000; konfirmasi di DAMRI Apps"}'::jsonb, TRUE),
  ('kalbar:damri:sintang', 'DMR-STG', 'DAMRI Sintang (Sungai Durian)', 'damri', 'kalbar', 0.0823639, 111.4843075,
   '{"source":"OpenStreetMap contributors","osm_ref":"way/1161718162","operator":"Perum DAMRI","coordinate_accuracy":"representative_passenger_facility","fare_note":"Estimasi tarif Pontianak–Sintang ~Rp180.000; konfirmasi di DAMRI Apps"}'::jsonb, TRUE)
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
  ('kalbar:damri:singkawang', 'DM-PNK-SKW', 'DAMRI Pontianak (Ambawang) – Singkawang', 'damri', 'kalbar', '#1E3A8A', 720, 240, TRUE),
  ('kalbar:damri:sintang',    'DM-PNK-STG', 'DAMRI Pontianak (Ambawang) – Sintang',    'damri', 'kalbar', '#1E3A8A', 720, 480, TRUE)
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
  SELECT id FROM routes WHERE external_id IN ('kalbar:damri:singkawang', 'kalbar:damri:sintang')
);
DELETE FROM route_stops WHERE route_id IN (
  SELECT id FROM routes WHERE external_id IN ('kalbar:damri:singkawang', 'kalbar:damri:sintang')
);

WITH ordered(route_ext, direction_id, stop_ext, seq, minutes) AS (VALUES
  ('kalbar:damri:singkawang', 0, 'kalbar:damri:ambawang',   1,   0),
  ('kalbar:damri:singkawang', 0, 'kalbar:damri:singkawang', 2, 240),
  ('kalbar:damri:sintang',    0, 'kalbar:damri:ambawang',   1,   0),
  ('kalbar:damri:sintang',    0, 'kalbar:damri:sintang',    2, 480),
  ('kalbar:damri:sintang',    1, 'kalbar:damri:sintang',    1,   0),
  ('kalbar:damri:sintang',    1, 'kalbar:damri:ambawang',   2, 480)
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
  ('kalbar:damri:singkawang', 0, 'DM-SKW-08',  'kalbar:damri:ambawang',   480),
  ('kalbar:damri:singkawang', 0, 'DM-SKW-08',  'kalbar:damri:singkawang', 720),
  ('kalbar:damri:sintang',    0, 'DM-STG-08',  'kalbar:damri:ambawang',   480),
  ('kalbar:damri:sintang',    0, 'DM-STG-08',  'kalbar:damri:sintang',    960),
  ('kalbar:damri:sintang',    1, 'DM-STG-R08', 'kalbar:damri:sintang',    480),
  ('kalbar:damri:sintang',    1, 'DM-STG-R08', 'kalbar:damri:ambawang',   960)
) v(route_ext, dir, trip_code, ext, minute)
JOIN routes r ON r.external_id = v.route_ext
JOIN stops s ON s.external_id = v.ext;

INSERT INTO data_sources (code, mode, region_code, service_label, source_name, source_url, license, verified_at, coverage_notes, doc_path, status) VALUES
  ('kalbar-damri-expansion', 'damri', 'kalbar', 'DAMRI Pontianak–Singkawang & Pontianak–Sintang',
   'Perum DAMRI / redBus / OpenStreetMap contributors',
   'https://damri.co.id/', 'OSM geography: ODbL 1.0; operational facts separately attributed', DATE '2026-12-17',
   '2 perhentian baru terverifikasi OSM (Singkawang Grand Mall & Sintang Sungai Durian) berbagi Terminal ALBN Sei Ambawang; jadwal harian estimasi 08:00 WIB (durasi ~4 jam Singkawang searah pergi, ~8 jam Sintang PP); arah balik Singkawang->Ambawang dan Putussibau ditunda.',
   'data/kalbar_damri_expansion_sources.md', 'partial')
ON CONFLICT (code) DO UPDATE SET
  service_label = EXCLUDED.service_label,
  source_name = EXCLUDED.source_name,
  coverage_notes = EXCLUDED.coverage_notes,
  verified_at = EXCLUDED.verified_at,
  status = EXCLUDED.status,
  updated_at = NOW();

COMMIT;

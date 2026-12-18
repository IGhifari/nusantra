-- Phase 15.6G: Kalimantan Interregional Connectivity (DM-BJM-BPN: Banjarmasin Gambut Barakat <-> Balikpapan Batu Ampar).
-- Bridges Kalbar-Kalteng-Kalsel with Kaltim using existing verified terminals (zero duplicate stops, zero artificial transfers):
--   - kalsel:damri:gambut       (DAMRI Gambut Barakat, -3.430642, 114.6805429, recovered in Phase 15.6D)
--   - kaltim:bacitra:batu-ampar (Terminal Batu Ampar,  -1.2202593, 116.8568074, shared with DM-IKN & DM-SMQ)
-- Keeps historical DM-BJM (kalsel:damri:banjarmasin) inactive.
-- Independently verified bidirectional WITA schedules (service_days = 127, time_estimated = TRUE, 780 min / 13h est.):
--   - dir 0 (DM-BJM-BPN-10):  Gambut Barakat -> Batu Ampar (10:00 -> 23:00 WITA)
--   - dir 1 (DM-BJM-BPN-R13): Batu Ampar -> Gambut Barakat (13:00 -> 02:00+1 WITA, overnight)
-- Reuses existing KTI-DAMRI-BJM (Rp310.000 est.) via narrow route mapping in fare.service.ts.
-- Idempotent: ON CONFLICT DO UPDATE + DELETE route_trip_stops/route_stops for DM-BJM-BPN.

BEGIN;

INSERT INTO routes (external_id, code, name, mode, region_code, color_hex, avg_headway_minutes, avg_stop_minutes, is_active) VALUES
  ('kalsel:damri:bjm-balikpapan', 'DM-BJM-BPN', 'DAMRI Banjarmasin (Gambut) – Balikpapan (Batu Ampar)', 'damri', 'kalsel', '#1E3A8A', 720, 780, TRUE)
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
  SELECT id FROM routes WHERE external_id = 'kalsel:damri:bjm-balikpapan'
);
DELETE FROM route_stops WHERE route_id IN (
  SELECT id FROM routes WHERE external_id = 'kalsel:damri:bjm-balikpapan'
);

WITH ordered(route_ext, direction_id, stop_ext, seq, minutes) AS (VALUES
  ('kalsel:damri:bjm-balikpapan', 0, 'kalsel:damri:gambut',       1,   0),
  ('kalsel:damri:bjm-balikpapan', 0, 'kaltim:bacitra:batu-ampar', 2, 780),
  ('kalsel:damri:bjm-balikpapan', 1, 'kaltim:bacitra:batu-ampar', 1,   0),
  ('kalsel:damri:bjm-balikpapan', 1, 'kalsel:damri:gambut',       2, 780)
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
  ('kalsel:damri:bjm-balikpapan', 0, 'DM-BJM-BPN-10',  'kalsel:damri:gambut',        600),
  ('kalsel:damri:bjm-balikpapan', 0, 'DM-BJM-BPN-10',  'kaltim:bacitra:batu-ampar', 1380),
  ('kalsel:damri:bjm-balikpapan', 1, 'DM-BJM-BPN-R13', 'kaltim:bacitra:batu-ampar',  780),
  ('kalsel:damri:bjm-balikpapan', 1, 'DM-BJM-BPN-R13', 'kalsel:damri:gambut',       1560)
) v(route_ext, dir, trip_code, ext, minute)
JOIN routes r ON r.external_id = v.route_ext
JOIN stops s ON s.external_id = v.ext;

INSERT INTO data_sources (code, mode, region_code, service_label, source_name, source_url, license, verified_at, coverage_notes, doc_path, status) VALUES
  ('kalimantan-interregional-bjm-bpn', 'damri', 'kalsel', 'DAMRI Lintas Kalimantan Banjarmasin–Balikpapan',
   'Perum DAMRI / Traveloka / redBus / Easybook / Tribunnews',
   'https://damri.co.id/', 'Operational facts attributed; reuses existing OSM terminals (ODbL 1.0)', DATE '2026-12-17',
   'Menghubungkan Terminal Gambut Barakat (kalsel:damri:gambut) <-> Terminal Batu Ampar (kaltim:bacitra:batu-ampar) tanpa stop duplikat/transfer buatan; jadwal harian estimasi 10:00 WITA (pergi) & 13:00 WITA (pulang, overnight), durasi ~13 jam (780 menit), tarif Rp310.000 estimasi (KTI-DAMRI-BJM); DM-BJM historis tetap nonaktif.',
   'data/kalimantan_interregional_sources.md', 'partial')
ON CONFLICT (code) DO UPDATE SET
  service_label = EXCLUDED.service_label,
  source_name = EXCLUDED.source_name,
  coverage_notes = EXCLUDED.coverage_notes,
  verified_at = EXCLUDED.verified_at,
  status = EXCLUDED.status,
  updated_at = NOW();

COMMIT;

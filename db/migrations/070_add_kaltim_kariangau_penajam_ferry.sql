-- Phase 15.6E: Kalimantan Timur Ferry Expansion (FERI-KPN: ASDP Kariangau <-> Penajam).
-- Reuses existing region 'kaltim' (Asia/Makassar WITA) and mode 'kapal_feri'.
-- Adds 2 verified OSM ferry terminals:
--   - kaltim:feri:kariangau (node/3255306668, -1.2008863, 116.8175169, Pelabuhan Ferry Kariangau ASDP)
--   - kaltim:feri:penajam   (node/5828393010, -1.2416444, 116.7768133, Pelabuhan Ferry Penajam ASDP)
-- Adds 1 active route FERI-KPN (bidirectional, 4 route_stops, 24h continuous service window 00:00-24:00 WITA,
-- est. 60m headway / 60m crossing), 1 estimated adult foot-passenger fare KALTIM-ASDP-KARIANGAU-PENAJAM (Rp19.600),
-- and 1 data_sources row. Zero artificial transfers (nearest Balikpapan Bacitra stop is 3.94 km away).
-- Idempotent: ON CONFLICT DO UPDATE + DELETE route_stops/route_service_windows for FERI-KPN.

BEGIN;

INSERT INTO stops (external_id, code, name, mode, region_code, latitude, longitude, metadata, is_active) VALUES
  ('kaltim:feri:kariangau', 'FER-KRG', 'Pelabuhan Ferry Kariangau (ASDP)', 'kapal_feri', 'kaltim', -1.2008863, 116.8175169,
   '{"source":"OpenStreetMap contributors","osm_ref":"node/3255306668","operator":"PT ASDP Indonesia Ferry","coordinate_accuracy":"verified_ferry_terminal","boarding_note":"Check-in Ferizy diperlukan sebelum keberangkatan; jadwal kapal bervariasi sesuai antrean dermaga."}'::jsonb, TRUE),
  ('kaltim:feri:penajam', 'FER-PNJ', 'Pelabuhan Ferry Penajam (ASDP)', 'kapal_feri', 'kaltim', -1.2416444, 116.7768133,
   '{"source":"OpenStreetMap contributors","osm_ref":"node/5828393010","operator":"PT ASDP Indonesia Ferry","coordinate_accuracy":"verified_ferry_terminal","boarding_note":"Check-in Ferizy diperlukan sebelum keberangkatan; jadwal kapal bervariasi sesuai antrean dermaga."}'::jsonb, TRUE)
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
  ('kaltim:feri:kariangau-penajam', 'FERI-KPN', 'ASDP Feri Kariangau – Penajam', 'kapal_feri', 'kaltim', '#0369A1', 60, 60, TRUE)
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
  SELECT id FROM routes WHERE external_id = 'kaltim:feri:kariangau-penajam'
);
DELETE FROM route_stops WHERE route_id IN (
  SELECT id FROM routes WHERE external_id = 'kaltim:feri:kariangau-penajam'
);

WITH ordered(route_ext, direction_id, stop_ext, seq, minutes) AS (VALUES
  ('kaltim:feri:kariangau-penajam', 0, 'kaltim:feri:kariangau', 1,  0),
  ('kaltim:feri:kariangau-penajam', 0, 'kaltim:feri:penajam',   2, 60),
  ('kaltim:feri:kariangau-penajam', 1, 'kaltim:feri:penajam',   1,  0),
  ('kaltim:feri:kariangau-penajam', 1, 'kaltim:feri:kariangau', 2, 60)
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
SELECT r.id, 'all', 0, 1440, 60, TRUE,
  'PT ASDP Indonesia Ferry / Ferizy', 'https://www.ferizy.com/', DATE '2026-12-17',
  'Layanan feri ASDP Kariangau–Penajam beroperasi 24 jam harian (estimasi headway 60 menit, penyeberangan ~60 menit; slot check-in Ferizy bukan jam sandar tetap).'
FROM routes r
WHERE r.external_id = 'kaltim:feri:kariangau-penajam';

INSERT INTO fares (code, mode, region_code, service_name, scheme, base_fare_idr, step_fare_idr, max_fare_idr, pricing_details, active_hours, valid_from, is_active, notes) VALUES
  ('KALTIM-ASDP-KARIANGAU-PENAJAM', 'kapal_feri', 'kaltim', 'ASDP Feri Kariangau–Penajam (Pejalan Kaki Dewasa)', 'flat', 19600, 0, 19600,
   '{"estimated": true}'::jsonb, '00:00-24:00', DATE '2026-12-17', TRUE,
   'Tarif estimasi pejalan kaki dewasa kelas ekonomi ASDP Kariangau–Penajam Rp19.600; konfirmasi di Ferizy.')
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
  ('kaltim-kariangau-penajam-ferry', 'kapal_feri', 'kaltim', 'ASDP Feri Kariangau–Penajam',
   'PT ASDP Indonesia Ferry / Ferizy / OpenStreetMap contributors',
   'https://www.ferizy.com/', 'OSM geography: ODbL 1.0; operational facts separately attributed', DATE '2026-12-17',
   '2 pelabuhan terverifikasi OSM (Kariangau node/3255306668 & Penajam node/5828393010), operasi 24 jam harian (estimasi headway 60 menit, penyeberangan ~60 menit), tarif pejalan kaki dewasa Rp19.600 estimasi; komponen lokal tanpa transfer buatan (jarak ke Bacitra 3,94 km).',
   'data/kaltim_ferry_sources.md', 'partial')
ON CONFLICT (code) DO UPDATE SET
  service_label = EXCLUDED.service_label,
  source_name = EXCLUDED.source_name,
  coverage_notes = EXCLUDED.coverage_notes,
  verified_at = EXCLUDED.verified_at,
  status = EXCLUDED.status,
  updated_at = NOW();

COMMIT;

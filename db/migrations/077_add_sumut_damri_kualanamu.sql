-- Phase 15.7F: Sumut DAMRI Airport Connectivity (Kualanamu KNO <-> Plaza Medan Fair)
-- Idempotent additive migration. Observed 2026-12-19 from Perum DAMRI (damri.co.id),
-- Bandara Internasional Kualanamu (kualanamuairport.id), Kompas, Kumparan, and OSM ODbL 1.0.

BEGIN;

INSERT INTO stops (external_id, code, name, mode, region_code, latitude, longitude, metadata, is_active)
VALUES
  (
    'sumut:damri:kno',
    'DMR-KNO',
    'Bandara Internasional Kualanamu (DAMRI)',
    'damri',
    'sumut',
    3.6338370,
    98.8774720,
    jsonb_build_object(
      'operator', 'Perum DAMRI',
      'facility', 'Terminal Kedatangan / Area Transportasi Darat Bandara Internasional Kualanamu',
      'osm_reference', 'hub sumut:ka:KNM (Stasiun KA Bandara Kualanamu)',
      'verified_at', '2026-12-19'
    ),
    TRUE
  ),
  (
    'sumut:damri:plaza_medan_fair',
    'DMR-PMF',
    'Plaza Medan Fair (DAMRI)',
    'damri',
    'sumut',
    3.5928674,
    98.6637444,
    jsonb_build_object(
      'operator', 'Perum DAMRI',
      'facility', 'Loket / Titik Naik DAMRI Plaza Medan Fair (Jl. Gatot Subroto, Medan Petisah)',
      'osm_way_id', 267279521,
      'verified_at', '2026-12-19'
    ),
    TRUE
  )
ON CONFLICT (external_id) DO UPDATE SET
  code = EXCLUDED.code,
  name = EXCLUDED.name,
  mode = EXCLUDED.mode,
  region_code = EXCLUDED.region_code,
  latitude = EXCLUDED.latitude,
  longitude = EXCLUDED.longitude,
  metadata = EXCLUDED.metadata,
  is_active = TRUE;

INSERT INTO routes (external_id, code, name, mode, region_code, color_hex, avg_headway_minutes, avg_stop_minutes, is_active)
VALUES
  (
    'sumut:damri:kno-plaza-medan-fair',
    'DM-KNO-PMF',
    'DAMRI Bandara Kualanamu (KNO) – Plaza Medan Fair',
    'damri',
    'sumut',
    '#1E3A8A',
    60,
    75,
    TRUE
  )
ON CONFLICT (external_id) DO UPDATE SET
  code = EXCLUDED.code,
  name = EXCLUDED.name,
  mode = EXCLUDED.mode,
  region_code = EXCLUDED.region_code,
  color_hex = EXCLUDED.color_hex,
  avg_headway_minutes = EXCLUDED.avg_headway_minutes,
  avg_stop_minutes = EXCLUDED.avg_stop_minutes,
  is_active = TRUE;

DELETE FROM route_stops
WHERE route_id = (SELECT id FROM routes WHERE external_id = 'sumut:damri:kno-plaza-medan-fair');

INSERT INTO route_stops (route_id, direction_id, stop_id, stop_sequence)
SELECT r.id, v.dir, s.id, v.seq
FROM (
  VALUES
    (0, 'sumut:damri:kno', 1),
    (0, 'sumut:damri:plaza_medan_fair', 2),
    (1, 'sumut:damri:plaza_medan_fair', 1),
    (1, 'sumut:damri:kno', 2)
) AS v(dir, ext, seq)
JOIN routes r ON r.external_id = 'sumut:damri:kno-plaza-medan-fair'
JOIN stops s ON s.external_id = v.ext;

DELETE FROM route_trip_stops
WHERE route_id = (SELECT id FROM routes WHERE external_id = 'sumut:damri:kno-plaza-medan-fair');

-- Estimated hourly departures reflecting published directional windows (damri.co.id / kumparan.com):
-- dir 0 (KNO -> Plaza Medan Fair): 08:00..23:00 WIB (16 trips, 75m est. toll duration; 23:00 arrives 00:15+1)
-- dir 1 (Plaza Medan Fair -> KNO): 04:00..19:00 WIB (16 trips, 75m est. toll duration)
WITH r AS (SELECT id FROM routes WHERE external_id = 'sumut:damri:kno-plaza-medan-fair'),
     s_kno AS (SELECT id FROM stops WHERE external_id = 'sumut:damri:kno'),
     s_pmf AS (SELECT id FROM stops WHERE external_id = 'sumut:damri:plaza_medan_fair'),
     out_hours AS (SELECT generate_series(8, 23) AS h),
     in_hours AS (SELECT generate_series(4, 19) AS h)
INSERT INTO route_trip_stops (route_id, direction_id, trip_code, stop_id, valid_from, arrival_minute, departure_minute, time_estimated, service_days)
SELECT r.id, 0, 'DM-KNO-PMF-' || lpad(h::text, 2, '0'), s_kno.id, DATE '2026-12-19', h * 60, h * 60, TRUE, 127
FROM r, s_kno, out_hours
UNION ALL
SELECT r.id, 0, 'DM-KNO-PMF-' || lpad(h::text, 2, '0'), s_pmf.id, DATE '2026-12-19', h * 60 + 75, h * 60 + 75, TRUE, 127
FROM r, s_pmf, out_hours
UNION ALL
SELECT r.id, 1, 'DM-KNO-PMF-R' || lpad(h::text, 2, '0'), s_pmf.id, DATE '2026-12-19', h * 60, h * 60, TRUE, 127
FROM r, s_pmf, in_hours
UNION ALL
SELECT r.id, 1, 'DM-KNO-PMF-R' || lpad(h::text, 2, '0'), s_kno.id, DATE '2026-12-19', h * 60 + 75, h * 60 + 75, TRUE, 127
FROM r, s_kno, in_hours;

-- Same-hub Kualanamu airport transfer connecting DAMRI KNO <-> KA Bandara Kualanamu (SU-BA)
INSERT INTO transfers (from_stop_id, to_stop_id, walk_distance_m, walk_minutes, is_bidirectional)
SELECT a.id, b.id, 0, 1.0, TRUE
FROM stops a
JOIN stops b ON b.external_id = 'sumut:ka:KNM'
WHERE a.external_id = 'sumut:damri:kno'
ON CONFLICT (from_stop_id, to_stop_id) DO UPDATE SET
  walk_distance_m = EXCLUDED.walk_distance_m,
  walk_minutes = EXCLUDED.walk_minutes,
  is_bidirectional = TRUE;

INSERT INTO transfers (from_stop_id, to_stop_id, walk_distance_m, walk_minutes, is_bidirectional)
SELECT a.id, b.id, 0, 1.0, TRUE
FROM stops a
JOIN stops b ON b.external_id = 'sumut:damri:kno'
WHERE a.external_id = 'sumut:ka:KNM'
ON CONFLICT (from_stop_id, to_stop_id) DO UPDATE SET
  walk_distance_m = EXCLUDED.walk_distance_m,
  walk_minutes = EXCLUDED.walk_minutes,
  is_bidirectional = TRUE;

INSERT INTO fares (code, mode, region_code, service_name, scheme, base_fare_idr, step_fare_idr, max_fare_idr, pricing_details, active_hours, valid_from, is_active, notes)
VALUES (
  'SUMUT-DAMRI-KNO-PMF',
  'damri',
  'sumut',
  'DAMRI Bandara Kualanamu–Plaza Medan Fair',
  'flat',
  40000,
  0,
  40000,
  '{"estimated": true}'::jsonb,
  '04:00-23:59',
  DATE '2026-12-19',
  TRUE,
  'Tarif estimasi DAMRI Bandara Kualanamu (KNO) – Plaza Medan Fair Rp40.000 sekali jalan (damri.co.id / kompas.com, observasi 2026-12-19).'
)
ON CONFLICT (code) DO UPDATE SET
  service_name = EXCLUDED.service_name,
  base_fare_idr = EXCLUDED.base_fare_idr,
  max_fare_idr = EXCLUDED.max_fare_idr,
  pricing_details = EXCLUDED.pricing_details,
  active_hours = EXCLUDED.active_hours,
  is_active = TRUE,
  notes = EXCLUDED.notes,
  updated_at = NOW();

INSERT INTO data_sources (code, mode, region_code, service_label, source_name, source_url, license, verified_at, coverage_notes, doc_path, status)
VALUES (
  'sumut-damri-kno-plaza-medan-fair',
  'damri',
  'sumut',
  'DAMRI Bandara Kualanamu (KNO) – Plaza Medan Fair',
  'Perum DAMRI / Bandara Internasional Kualanamu / Kompas / Kumparan / OpenStreetMap contributors',
  'https://damri.co.id/',
  'OSM geography: ODbL 1.0; operational facts separately attributed',
  DATE '2026-12-19',
  '2 perhentian baru (KNO DAMRI & Plaza Medan Fair way/267279521) + 2 transfer 0m same-hub ke KA Bandara Kualanamu (sumut:ka:KNM); jadwal harian estimasi KNO 08:00-23:00 WIB & Plaza Medan Fair 04:00-19:00 WIB (interval 60m, 75m via tol), tarif Rp40.000 estimasi.',
  'data/sumut_damri_kualanamu_sources.md',
  'partial'
)
ON CONFLICT (code) DO UPDATE SET
  service_label = EXCLUDED.service_label,
  source_name = EXCLUDED.source_name,
  coverage_notes = EXCLUDED.coverage_notes,
  verified_at = EXCLUDED.verified_at,
  status = EXCLUDED.status,
  updated_at = NOW();

COMMIT;

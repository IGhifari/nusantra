-- Phase 15.8C: Activate Maluku (maluku, WIT Asia/Jayapura UTC+9) passenger ferry corridor:
-- ASDP Indonesia Ferry Hunimua (Liang, Ambon) <-> Waipirit (Seram), route FERI-HW.
-- Additive, idempotent, external_id-scoped migration. No route_shapes (unverified sailing track omitted),
-- no artificial transfers, no CONNECTED_REGION_GROUPS expansion (maluku and malut remain independent).
-- Service window: daily regular 05:30-21:30 WIT strict (day_type='all', is_assumed=FALSE, headway_estimated=TRUE, 75m est.);
-- ASDP's 24h weekend (Fri-Sun) overnight service is intentionally not modeled because no official overnight interval is published.

BEGIN;

INSERT INTO regions (code, name, island, timezone, center_lat, center_lng, default_zoom, status)
VALUES ('maluku', 'Maluku', 'Maluku', 'Asia/Jayapura', -3.423, 128.343, 11, 'active')
ON CONFLICT (code) DO UPDATE SET
  name = EXCLUDED.name,
  island = EXCLUDED.island,
  timezone = EXCLUDED.timezone,
  center_lat = EXCLUDED.center_lat,
  center_lng = EXCLUDED.center_lng,
  default_zoom = EXCLUDED.default_zoom,
  status = 'active';

INSERT INTO stops (external_id, code, name, mode, region_code, latitude, longitude, is_active, metadata)
VALUES
  (
    'maluku:feri:hunimua',
    'AMB-HNM',
    'Pelabuhan Penyeberangan Hunimua (Liang)',
    'kapal_feri',
    'maluku',
    -3.5099474,
    128.3461482,
    TRUE,
    '{"osm_node":1850658942,"osm_ticket_validator":12582820015,"facility_type":"ferry_terminal","island":"Ambon"}'::jsonb
  ),
  (
    'maluku:feri:waipirit',
    'SRM-WPR',
    'Pelabuhan Penyeberangan Waipirit',
    'kapal_feri',
    'maluku',
    -3.3367166,
    128.3405860,
    TRUE,
    '{"osm_node":6743337921,"osm_ticket_validator":12582820014,"facility_type":"ferry_terminal","island":"Seram"}'::jsonb
  )
ON CONFLICT (external_id) DO UPDATE SET
  code = EXCLUDED.code,
  name = EXCLUDED.name,
  mode = EXCLUDED.mode,
  region_code = EXCLUDED.region_code,
  latitude = EXCLUDED.latitude,
  longitude = EXCLUDED.longitude,
  is_active = TRUE,
  metadata = EXCLUDED.metadata;

-- Official ASDP adult economy walk-on passenger fare Rp27.500 (business Rp34.600 / executive Rp53.600 not default).
INSERT INTO fares (code, mode, region_code, service_name, scheme, base_fare_idr, step_fare_idr, max_fare_idr, pricing_details, active_hours, valid_from, is_active, notes)
VALUES (
  'MALUKU-ASDP-HUNIMUA-WAIPIRIT',
  'kapal_feri',
  'maluku',
  'ASDP Feri Hunimua – Waipirit (Penumpang Dewasa Ekonomi)',
  'flat',
  27500,
  0,
  27500,
  '{"fare_class":"adult_economy_walkon","business_fare_idr":34600,"executive_fare_idr":53600}'::jsonb,
  '05:30-21:30',
  DATE '2026-06-01',
  TRUE,
  'Tarif penumpang pejalan kaki dewasa Kelas Ekonomi ASDP Hunimua–Waipirit Rp27.500 (asdp.id / Pemprov Maluku; estimasi, konfirmasi di Ferizy/pelabuhan).'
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

INSERT INTO routes (external_id, code, name, mode, region_code, color_hex, avg_headway_minutes, avg_stop_minutes, fare_code, headway_estimated, service_warning, is_active)
VALUES (
  'maluku:feri:hunimua-waipirit',
  'FERI-HW',
  'ASDP Feri Hunimua – Waipirit',
  'kapal_feri',
  'maluku',
  '#0284C7',
  75,
  90,
  'MALUKU-ASDP-HUNIMUA-WAIPIRIT',
  TRUE,
  'Penyeberangan ASDP Hunimua–Waipirit: durasi sekitar 60–90 menit tergantung cuaca & sandar. Jadwal reguler harian dimodelkan 05:30–21:30 WIT (~12–13 trip/hari, interval estimasi 75 menit). Layanan 24 jam akhir pekan ASDP (Jumat–Minggu) tidak dimodelkan pada malam hari karena interval malam belum dipublikasikan resmi. Konfirmasi jadwal & tiket pejalan kaki di Ferizy. Jarak peta merupakan estimasi garis lurus.',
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
  fare_code = EXCLUDED.fare_code,
  headway_estimated = TRUE,
  service_warning = EXCLUDED.service_warning,
  is_active = TRUE;

DELETE FROM route_stops
WHERE route_id = (SELECT id FROM routes WHERE external_id = 'maluku:feri:hunimua-waipirit');

WITH r AS (SELECT id FROM routes WHERE external_id = 'maluku:feri:hunimua-waipirit'),
     s_hn AS (SELECT id, geom FROM stops WHERE external_id = 'maluku:feri:hunimua'),
     s_wp AS (SELECT id, geom FROM stops WHERE external_id = 'maluku:feri:waipirit'),
     dist AS (SELECT ROUND((ST_Distance(s_hn.geom, s_wp.geom) / 1000.0)::numeric, 2) AS km FROM s_hn, s_wp)
INSERT INTO route_stops (route_id, direction_id, stop_id, stop_sequence, distance_from_prev_km, cumulative_distance_km, est_minutes_from_prev)
SELECT r.id, 0, s_hn.id, 1, 0, 0, 0 FROM r, s_hn
UNION ALL
SELECT r.id, 0, s_wp.id, 2, dist.km, dist.km, 90 FROM r, s_wp, dist
UNION ALL
SELECT r.id, 1, s_wp.id, 1, 0, 0, 0 FROM r, s_wp
UNION ALL
SELECT r.id, 1, s_hn.id, 2, dist.km, dist.km, 90 FROM r, s_hn, dist;

DELETE FROM route_service_windows
WHERE route_id = (SELECT id FROM routes WHERE external_id = 'maluku:feri:hunimua-waipirit');

INSERT INTO route_service_windows (route_id, day_type, start_minute, end_minute, headway_minutes, is_assumed, headway_estimated, source_name, verified_at, notes)
SELECT
  r.id,
  v.day_type,
  v.start_min,
  v.end_min,
  v.headway_min,
  FALSE,
  TRUE,
  v.source_name,
  DATE '2026-12-20',
  v.notes
FROM (
  VALUES
    ('all', 330, 1290, 75.00, 'ASDP Ambon / Maluku24 / TribunAmbon', 'Operasional reguler harian 05:30–21:30 WIT (~12–13 trip/hari, pola interval 60–90 menit, estimasi 75 menit). Layanan 24 jam akhir pekan ASDP (Jumat–Minggu) tidak dimodelkan pada malam hari karena interval malam tidak dipublikasikan resmi.')
) AS v(day_type, start_min, end_min, headway_min, source_name, notes)
CROSS JOIN routes r
WHERE r.external_id = 'maluku:feri:hunimua-waipirit';

INSERT INTO data_sources (code, mode, region_code, service_label, source_name, source_url, license, verified_at, coverage_notes, doc_path, status)
VALUES
  (
    'maluku-asdp-hunimua-waipirit-ops',
    'kapal_feri',
    'maluku',
    'ASDP Feri Hunimua – Waipirit — Operasional, Jam Layanan & Tarif',
    'PT ASDP Indonesia Ferry / ANTARA Maluku / Maluku24',
    'https://ambon.antaranews.com/berita/359780/asdp-ambon-siapkan-11-kapal-layani-penyeberangan-nataru-di-maluku',
    'Operational facts attributed to ASDP & published news reporting',
    DATE '2026-12-20',
    'Armada aktif KMP Erana, Inelika, Rokatenda, Terubuk; operasional reguler harian dimodelkan 05:30–21:30 WIT (~12–13 trip/hari, estimasi interval 75 mnt), durasi ~60–90 mnt, tarif dewasa Ekonomi Rp27.500 (estimasi); layanan 24 jam akhir pekan (Jumat–Minggu) tidak dimodelkan malam hari karena interval malam tidak dipublikasikan.',
    'data/maluku_hunimua_waipirit_sources.md',
    'partial'
  ),
  (
    'maluku-asdp-hunimua-waipirit-ports',
    'kapal_feri',
    'maluku',
    'ASDP Feri Hunimua – Waipirit — Pelabuhan Hunimua & Waipirit',
    'OpenStreetMap contributors',
    'https://api.openstreetmap.org/api/0.6/node/1850658942.json',
    'ODbL 1.0',
    DATE '2026-12-20',
    'Pelabuhan Hunimua (OSM node/1850658942, validator node/12582820015) dan Pelabuhan Waipirit (OSM node/6743337921, validator node/12582820014); jarak lurus PostGIS ~19,17 km; tanpa route_shapes dan tanpa transfer buatan.',
    'data/maluku_hunimua_waipirit_sources.md',
    'partial'
  )
ON CONFLICT (code) DO UPDATE SET
  service_label = EXCLUDED.service_label,
  source_name = EXCLUDED.source_name,
  source_url = EXCLUDED.source_url,
  coverage_notes = EXCLUDED.coverage_notes,
  verified_at = EXCLUDED.verified_at,
  status = EXCLUDED.status,
  updated_at = NOW();

COMMIT;

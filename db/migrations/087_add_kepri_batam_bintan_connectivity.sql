-- Phase 15.10C: Activate Kepulauan Riau first passenger corridor — ASDP RoRo Batam–Bintan
-- (Pelabuhan Telaga Punggur <-> Pelabuhan Penyeberangan Tanjung Uban, WIB Asia/Jakarta UTC+7).
-- Additive, idempotent, external_id-scoped migration. Isolated island region (no artificial Sumatra link),
-- no route_shapes (unverified sailing track omitted), no artificial walking transfers.

BEGIN;

INSERT INTO regions (code, name, island, timezone, center_lat, center_lng, default_zoom, status)
VALUES ('kepri', 'Kepulauan Riau', 'Sumatera', 'Asia/Jakarta', 1.047, 104.176, 11, 'active')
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
    'kepri:feri:telaga-punggur',
    'BTH-PG',
    'Pelabuhan Telaga Punggur',
    'kapal_feri',
    'kepri',
    1.0328627,
    104.1315223,
    TRUE,
    '{"osm_node":14457477329,"facility_type":"ferry_terminal","operator":"ASDP","city":"Batam","island":"Batam"}'::jsonb
  ),
  (
    'kepri:feri:tanjung-uban',
    'UBN',
    'Pelabuhan Penyeberangan Tanjung Uban',
    'kapal_feri',
    'kepri',
    1.0619288,
    104.2201644,
    TRUE,
    '{"osm_node":12854874168,"osm_way":1144586030,"facility_type":"ferry_terminal","operator":"ASDP","city":"Tanjung Uban","island":"Bintan"}'::jsonb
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

-- Adult foot-passenger normal tariff Rp27.000 via Ferizy (infant Rp2.000, vehicle classes, and seasonal Nataru promos not auto-applied).
INSERT INTO fares (code, mode, region_code, service_name, scheme, base_fare_idr, step_fare_idr, max_fare_idr, pricing_details, active_hours, valid_from, is_active, notes)
VALUES (
  'KEPRI-ASDP-BATAM-BINTAN',
  'kapal_feri',
  'kepri',
  'ASDP RoRo Telaga Punggur – Tanjung Uban (Pejalan Kaki Dewasa)',
  'flat',
  27000,
  0,
  27000,
  '{"fare_class":"adult_foot_passenger","infant_fare_idr":2000,"vehicle_tariffs_excluded":true,"booking":"ferizy_online","seasonal_promo_not_applied":true}'::jsonb,
  '07:30-18:00',
  DATE '2026-04-13',
  TRUE,
  'Tarif normal penumpang pejalan kaki dewasa ASDP RoRo Telaga Punggur–Tanjung Uban Rp27.000 melalui Ferizy (trip.ferizy.com); tarif bayi Rp2.000, golongan kendaraan, dan promo musiman Nataru tidak diterapkan otomatis.'
)
ON CONFLICT (code) DO UPDATE SET
  service_name = EXCLUDED.service_name,
  base_fare_idr = EXCLUDED.base_fare_idr,
  max_fare_idr = EXCLUDED.max_fare_idr,
  pricing_details = EXCLUDED.pricing_details,
  active_hours = EXCLUDED.active_hours,
  valid_from = EXCLUDED.valid_from,
  is_active = TRUE,
  notes = EXCLUDED.notes,
  updated_at = NOW();

INSERT INTO routes (external_id, code, name, mode, region_code, color_hex, avg_headway_minutes, avg_stop_minutes, fare_code, headway_estimated, service_warning, is_active)
VALUES (
  'kepri:feri:asdp-batam-bintan',
  'FERI-BATAM-BINTAN',
  'ASDP RoRo Telaga Punggur – Tanjung Uban',
  'kapal_feri',
  'kepri',
  '#0284C7',
  60,
  45,
  'KEPRI-ASDP-BATAM-BINTAN',
  TRUE,
  'Layanan ASDP RoRo Batam–Bintan beroperasi setiap hari pukul 07:30–18:00 WIB (jam operasional umum, bukan jaminan keberangkatan terakhir; 10–13 trip/hari dengan estimasi headway ~60 menit). Durasi pelayaran diperkirakan 30–60 menit (dimodelkan 45 menit) dan dapat berubah mengikuti cuaca/gelombang. Tarif Rp27.000 adalah estimasi penumpang pejalan kaki dewasa via Ferizy (trip.ferizy.com); check-in disarankan sebelum keberangkatan. Jarak merupakan estimasi garis lurus.',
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
WHERE route_id = (SELECT id FROM routes WHERE external_id = 'kepri:feri:asdp-batam-bintan');

WITH r AS (SELECT id FROM routes WHERE external_id = 'kepri:feri:asdp-batam-bintan'),
     s_pg AS (SELECT id, geom FROM stops WHERE external_id = 'kepri:feri:telaga-punggur'),
     s_ub AS (SELECT id, geom FROM stops WHERE external_id = 'kepri:feri:tanjung-uban'),
     dist AS (SELECT ROUND((ST_Distance(s_pg.geom, s_ub.geom) / 1000.0)::numeric, 2) AS km FROM s_pg, s_ub)
INSERT INTO route_stops (route_id, direction_id, stop_id, stop_sequence, distance_from_prev_km, cumulative_distance_km, est_minutes_from_prev)
SELECT r.id, 0, s_pg.id, 1, 0, 0, 0 FROM r, s_pg
UNION ALL
SELECT r.id, 0, s_ub.id, 2, dist.km, dist.km, 45 FROM r, s_ub, dist
UNION ALL
SELECT r.id, 1, s_ub.id, 1, 0, 0, 0 FROM r, s_ub
UNION ALL
SELECT r.id, 1, s_pg.id, 2, dist.km, dist.km, 45 FROM r, s_pg, dist;

DELETE FROM route_service_windows
WHERE route_id = (SELECT id FROM routes WHERE external_id = 'kepri:feri:asdp-batam-bintan');

INSERT INTO route_service_windows (route_id, day_type, start_minute, end_minute, headway_minutes, is_assumed, headway_estimated, source_name, source_url, verified_at, notes)
SELECT
  r.id,
  'all',
  450,
  1080,
  60,
  FALSE,
  TRUE,
  'PT ASDP Indonesia Ferry (Cabang Batam) via MataKepri & Ulasan',
  'https://www.matakepri.com/detail-news/2026/04/13/35282/Info-tarif-dan-Jadwal-Roro-Pelabuhan-Telaga-Punggur-Batam-13-April-2026',
  DATE '2026-12-22',
  'Layanan harian 07:30–18:00 WIB (10–13 trip/hari, headway estimasi ~60 menit, durasi 30–60 menit). Jam tutup 18:00 WIB merujuk jam operasional umum.'
FROM routes r
WHERE r.external_id = 'kepri:feri:asdp-batam-bintan';

INSERT INTO data_sources (code, mode, region_code, service_label, source_name, source_url, license, verified_at, coverage_notes, doc_path, status)
VALUES
  (
    'kepri-asdp-batam-bintan-schedule-fare',
    'kapal_feri',
    'kepri',
    'ASDP RoRo Telaga Punggur – Tanjung Uban — Jadwal & Tarif',
    'PT ASDP Indonesia Ferry (Cabang Batam) via MataKepri & Ulasan',
    'https://www.matakepri.com/detail-news/2026/04/13/35282/Info-tarif-dan-Jadwal-Roro-Pelabuhan-Telaga-Punggur-Batam-13-April-2026',
    'Operational facts attributed to published regional reporting',
    DATE '2026-12-22',
    'Layanan harian ASDP RoRo 07:30–18:00 WIB (~10–13 trip/hari, estimasi headway 60 menit, durasi 30–60 menit dimodelkan 45 menit). Tarif normal pejalan kaki dewasa Rp27.000 via Ferizy (bayi Rp2.000, kendaraan, dan promo Nataru tidak diterapkan otomatis).',
    'data/kepri_asdp_sources.md',
    'partial'
  ),
  (
    'kepri-asdp-batam-bintan-ports-osm',
    'kapal_feri',
    'kepri',
    'ASDP RoRo Batam–Bintan — Pelabuhan Telaga Punggur & Tanjung Uban',
    'OpenStreetMap contributors',
    'https://www.openstreetmap.org/node/14457477329',
    'OSM geography: ODbL 1.0',
    DATE '2026-12-22',
    'Pelabuhan Telaga Punggur (OSM node/14457477329) dan Pelabuhan Penyeberangan Tanjung Uban ASDP RoRo (OSM node/12854874168 dalam way/1144586030). Jarak garis lurus PostGIS ~10,38 km (estimasi garis lurus; alur pelayaran ~14 km). Tanpa route_shapes dan tanpa transfer buatan.',
    'data/kepri_asdp_sources.md',
    'partial'
  )
ON CONFLICT (code) DO UPDATE SET
  service_label = EXCLUDED.service_label,
  source_name = EXCLUDED.source_name,
  source_url = EXCLUDED.source_url,
  coverage_notes = EXCLUDED.coverage_notes,
  verified_at = EXCLUDED.verified_at,
  doc_path = EXCLUDED.doc_path,
  status = EXCLUDED.status;

COMMIT;

-- Phase 15.9B: Activate Papua first passenger corridor — Sorong–Raja Ampat (sorong, WIT Asia/Jayapura UTC+9):
-- PT Belibis Papua Mandiri express ferry, Pelabuhan Waisai <-> Pelabuhan Rakyat Sorong.
-- Additive, idempotent, external_id-scoped migration. No route_shapes (unverified sailing track omitted),
-- no artificial transfers, no assumed continuous service windows, no secondary unverified extra sailings.

BEGIN;

INSERT INTO regions (code, name, island, timezone, center_lat, center_lng, default_zoom, status)
VALUES ('sorong', 'Sorong–Raja Ampat', 'Papua', 'Asia/Jayapura', -0.661, 131.035, 9, 'active')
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
    'sorong:feri:waisai',
    'WAI',
    'Pelabuhan Waisai',
    'kapal_feri',
    'sorong',
    -0.4325286,
    130.8027935,
    TRUE,
    '{"osm_node":5097306417,"osm_relations":[17497359,17497360],"facility_type":"ferry_terminal","city":"Waisai","island":"Waigeo"}'::jsonb
  ),
  (
    'sorong:feri:pelabuhan-rakyat',
    'SOQ-PR',
    'Pelabuhan Rakyat Sorong',
    'kapal_feri',
    'sorong',
    -0.8895699,
    131.2681214,
    TRUE,
    '{"osm_node":4232412408,"supporting_osm_node":6458502295,"osm_relations":[17497359,17497360],"facility_type":"passenger_ferry_terminal","city":"Sorong"}'::jsonb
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

-- Published general domestic passenger fare Rp175.000 effective 2026-09-01 (RRI Sorong 2026-08-26).
-- Raja Ampat KTP Rp125.000, international Rp200.000, secondary-reported VIP Rp300.000 not auto-applied.
INSERT INTO fares (code, mode, region_code, service_name, scheme, base_fare_idr, step_fare_idr, max_fare_idr, pricing_details, active_hours, valid_from, is_active, notes)
VALUES (
  'SORONG-BELIBIS-DOMESTIC',
  'kapal_feri',
  'sorong',
  'Kapal Cepat PT Belibis Papua Mandiri (Domestik Umum)',
  'flat',
  175000,
  0,
  175000,
  '{"fare_class":"general_domestic","raja_ampat_ktp_fare_idr":125000,"international_fare_idr":200000,"secondary_vip_fare_idr":300000,"port_fees_included":false}'::jsonb,
  '09:00-16:00',
  DATE '2026-09-01',
  TRUE,
  'Tarif umum domestik non-KTP Raja Ampat kapal cepat PT Belibis Papua Mandiri Sorong–Waisai Rp175.000 berlaku 1 September 2026 (RRI Sorong rapat Pemprov Papua Barat Daya & operator 26 Agustus 2026; estimasi, biaya pelabuhan dapat terpisah).'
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
  'sorong:feri:belibis-waisai-sorong',
  'BELIBIS-WAI-SOQ',
  'Kapal Cepat Belibis (Waisai – Sorong)',
  'kapal_feri',
  'sorong',
  '#0284C7',
  300,
  120,
  'SORONG-BELIBIS-DOMESTIC',
  FALSE,
  'Jadwal kapal cepat Belibis dapat berubah mengikuti kondisi operasional, cuaca, dan hari libur nasional (keberangkatan pagi dapat dibatalkan saat hari libur). Waktu tempuh diperkirakan 2–3 jam. Tarif merupakan estimasi penumpang domestik umum dan dapat berbeda berdasarkan kategori penumpang. Konfirmasi jadwal, tarif, dan dermaga sebelum perjalanan. Jarak merupakan estimasi garis lurus.',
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
  headway_estimated = FALSE,
  service_warning = EXCLUDED.service_warning,
  is_active = TRUE;

DELETE FROM route_stops
WHERE route_id = (SELECT id FROM routes WHERE external_id = 'sorong:feri:belibis-waisai-sorong');

WITH r AS (SELECT id FROM routes WHERE external_id = 'sorong:feri:belibis-waisai-sorong'),
     s_wai AS (SELECT id, geom FROM stops WHERE external_id = 'sorong:feri:waisai'),
     s_soq AS (SELECT id, geom FROM stops WHERE external_id = 'sorong:feri:pelabuhan-rakyat'),
     dist AS (SELECT ROUND((ST_Distance(s_wai.geom, s_soq.geom) / 1000.0)::numeric, 2) AS km FROM s_wai, s_soq)
INSERT INTO route_stops (route_id, direction_id, stop_id, stop_sequence, distance_from_prev_km, cumulative_distance_km, est_minutes_from_prev)
SELECT r.id, 0, s_wai.id, 1, 0, 0, 0 FROM r, s_wai
UNION ALL
SELECT r.id, 0, s_soq.id, 2, dist.km, dist.km, 120 FROM r, s_soq, dist
UNION ALL
SELECT r.id, 1, s_soq.id, 1, 0, 0, 0 FROM r, s_soq
UNION ALL
SELECT r.id, 1, s_wai.id, 2, dist.km, dist.km, 120 FROM r, s_wai, dist;

DELETE FROM route_trip_stops
WHERE route_id = (SELECT id FROM routes WHERE external_id = 'sorong:feri:belibis-waisai-sorong');

-- Explicit daily scheduled trips effective 2026-09-01 (service_days = 127: Mon–Sun, RRI Sorong 2026-08-26).
-- Direction 0: Pelabuhan Waisai 14:00 WIT (840) -> Pelabuhan Rakyat Sorong est. 16:00 WIT (960, ~120 min normal, 2-3 h disclosure).
-- Direction 1: Pelabuhan Rakyat Sorong 09:00 WIT (540) -> Pelabuhan Waisai est. 11:00 WIT (660, ~120 min normal, 2-3 h disclosure).
WITH r AS (SELECT id FROM routes WHERE external_id = 'sorong:feri:belibis-waisai-sorong'),
     s_wai AS (SELECT id FROM stops WHERE external_id = 'sorong:feri:waisai'),
     s_soq AS (SELECT id FROM stops WHERE external_id = 'sorong:feri:pelabuhan-rakyat')
INSERT INTO route_trip_stops (route_id, direction_id, trip_code, stop_id, valid_from, arrival_minute, departure_minute, time_estimated, service_days)
SELECT r.id, 0, 'BELIBIS-WAI-SOQ-1400', s_wai.id, DATE '2026-09-01', 840, 840, TRUE, 127 FROM r, s_wai
UNION ALL
SELECT r.id, 0, 'BELIBIS-WAI-SOQ-1400', s_soq.id, DATE '2026-09-01', 960, 960, TRUE, 127 FROM r, s_soq
UNION ALL
SELECT r.id, 1, 'BELIBIS-SOQ-WAI-0900', s_soq.id, DATE '2026-09-01', 540, 540, TRUE, 127 FROM r, s_soq
UNION ALL
SELECT r.id, 1, 'BELIBIS-SOQ-WAI-0900', s_wai.id, DATE '2026-09-01', 660, 660, TRUE, 127 FROM r, s_wai;

INSERT INTO data_sources (code, mode, region_code, service_label, source_name, source_url, license, verified_at, coverage_notes, doc_path, status)
VALUES
  (
    'sorong-belibis-schedule-fare',
    'kapal_feri',
    'sorong',
    'Kapal Cepat PT Belibis Papua Mandiri (Waisai – Sorong) — Jadwal & Tarif',
    'PT Belibis Papua Mandiri & Pemprov Papua Barat Daya via RRI Sorong / RAI',
    'https://rri.co.id/sorong/regional/2682147/mulai-1-september-tarif-kapal-sorong-waisai-jadi-tiga-kategori',
    'Operational facts attributed to published regional reporting',
    DATE '2026-12-21',
    'Jadwal reguler harian (service_days=127) berlaku 1 September 2026: Sorong 09:00 WIT -> Waisai est. 11:00 WIT dan Waisai 14:00 WIT -> Sorong est. 16:00 WIT (estimasi normal 120 mnt / 2–3 jam; keberangkatan tambahan sekunder tidak ditambahkan). Tarif domestik umum Rp175.000 (estimasi; KTP Raja Ampat Rp125.000, mancanegara Rp200.000).',
    'data/sorong_belibis_sources.md',
    'partial'
  ),
  (
    'sorong-belibis-facilities-osm',
    'kapal_feri',
    'sorong',
    'Kapal Cepat Belibis — Fasilitas Pelabuhan Waisai & Pelabuhan Rakyat Sorong',
    'OpenStreetMap contributors / Raja Ampat Geopark / RAI',
    'https://www.openstreetmap.org/node/4232412408',
    'OSM geography: ODbL 1.0; passenger facility evidence separately attributed',
    DATE '2026-12-21',
    'Pelabuhan Waisai (OSM node/5097306417) dan Pelabuhan Rakyat Sorong (OSM node/4232412408, didukung node/6458502295 serta relasi 17497359 & 17497360). Dipisahkan dari ASDP Klademak, Pelindo Sorong, dan ASDP Waisai. Jarak garis lurus PostGIS ~72,37 km; tanpa route_shapes dan tanpa transfer buatan.',
    'data/sorong_belibis_sources.md',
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

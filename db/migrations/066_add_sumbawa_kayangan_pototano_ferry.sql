-- Phase 15.5G: Nusa Tenggara Interregional Connectivity (Feri ASDP Kayangan <-> Poto Tano).
-- Region #22 ('sumbawa', WITA Asia/Makassar, connected to 'lombok' via FERI-KP).
-- Reuses existing mode 'kapal_feri' (0 new modes).
-- 2 verified OSM ferry terminals, 1 active route (2 directions, 4 route_stops, 1 24h assumed service window):
--   FERI-KP (lombok <-> sumbawa): Pelabuhan Kayangan <-> Pelabuhan Poto Tano
--   24h operation, assumed ~90 min headway (1-2h interval), ~120 min crossing, Rp18.800 est. adult foot passenger via Ferizy.
-- No artificial Lembar-Kayangan transfer created.
-- Idempotent: ON CONFLICT + DELETE route_stops/route_service_windows per rute.

BEGIN;

INSERT INTO regions (code, name, island, timezone, center_lat, center_lng, default_zoom, status) VALUES
  ('sumbawa', 'Sumbawa', 'Nusa Tenggara', 'Asia/Makassar', -8.52, 117.42, 9, 'active')
ON CONFLICT (code) DO UPDATE SET
  name = EXCLUDED.name,
  island = EXCLUDED.island,
  timezone = EXCLUDED.timezone,
  center_lat = EXCLUDED.center_lat,
  center_lng = EXCLUDED.center_lng,
  default_zoom = EXCLUDED.default_zoom,
  status = EXCLUDED.status;

INSERT INTO stops (external_id, code, name, mode, region_code, latitude, longitude, metadata, is_active) VALUES
  ('lombok:feri:kayangan', 'FR-KYG', 'Pelabuhan Kayangan', 'kapal_feri', 'lombok', -8.4866762, 116.6745623,
   '{"source":"OpenStreetMap contributors","osm_ref":"way/323292116","operator":"PT ASDP Indonesia Ferry","crossing":"Kayangan-Poto Tano","ticket_channel":"Ferizy"}'::jsonb, TRUE),
  ('sumbawa:feri:pototano', 'FR-PTN', 'Pelabuhan Poto Tano', 'kapal_feri', 'sumbawa', -8.5216063, 116.8308997,
   '{"source":"OpenStreetMap contributors","osm_ref":"way/611450663","operator":"PT ASDP Indonesia Ferry","crossing":"Kayangan-Poto Tano","ticket_channel":"Ferizy"}'::jsonb, TRUE)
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
  ('lombok:feri:kayangan-pototano', 'FERI-KP', 'Feri ASDP Kayangan–Poto Tano', 'kapal_feri', 'lombok', '#0284C7', 90, 120, TRUE)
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

DELETE FROM route_stops WHERE route_id IN (
  SELECT id FROM routes WHERE external_id = 'lombok:feri:kayangan-pototano'
);

WITH ordered(direction_id, stop_ext, seq, minutes) AS (VALUES
  (0, 'lombok:feri:kayangan',  1,   0),
  (0, 'sumbawa:feri:pototano', 2, 120),
  (1, 'sumbawa:feri:pototano', 1,   0),
  (1, 'lombok:feri:kayangan',  2, 120)
), points AS (
  SELECT r.id route_id, s.id stop_id, o.direction_id, o.seq, o.minutes,
    ST_SetSRID(ST_MakePoint(s.longitude, s.latitude), 4326)::geography geom,
    LAG(ST_SetSRID(ST_MakePoint(s.longitude, s.latitude), 4326)::geography)
      OVER (PARTITION BY r.id, o.direction_id ORDER BY o.seq) prev_geom
  FROM ordered o
  JOIN routes r ON r.external_id = 'lombok:feri:kayangan-pototano'
  JOIN stops s ON s.external_id = o.stop_ext
), distances AS (
  SELECT *, COALESCE(ROUND((ST_Distance(prev_geom, geom) / 1000)::numeric, 2), 0) km
  FROM points
)
INSERT INTO route_stops (route_id, stop_id, direction_id, stop_sequence, distance_from_prev_km, cumulative_distance_km, est_minutes_from_prev)
SELECT route_id, stop_id, direction_id, seq, km,
  SUM(km) OVER (PARTITION BY route_id, direction_id ORDER BY seq), minutes
FROM distances;

DELETE FROM route_service_windows WHERE route_id IN (
  SELECT id FROM routes WHERE external_id = 'lombok:feri:kayangan-pototano'
);

INSERT INTO route_service_windows (route_id, day_type, start_minute, end_minute, headway_minutes, is_assumed, source_name, source_url, verified_at, notes)
SELECT id, 'all', 0, 1440, 90, TRUE, 'PT ASDP Indonesia Ferry / Ferizy',
  'https://asdp.id/siaran-pers/asdp-perkuat-konektivitas-kayangan-pototano-dongkrak-wisata-dan-ekonomi-ntb', DATE '2026-12-17',
  'Beroperasi 24 jam (headway asumsi ~90 mnt / interval 1–2 jam, durasi penyeberangan ~1,5–2 jam / 120 mnt). Tiket wajib melalui Ferizy.'
FROM routes WHERE external_id = 'lombok:feri:kayangan-pototano'
ON CONFLICT (route_id, day_type, start_minute, end_minute) DO UPDATE SET
  headway_minutes = EXCLUDED.headway_minutes,
  is_assumed = EXCLUDED.is_assumed,
  notes = EXCLUDED.notes,
  verified_at = EXCLUDED.verified_at;

INSERT INTO fares (code, mode, region_code, service_name, scheme, base_fare_idr, step_fare_idr, max_fare_idr, valid_from, is_active, pricing_details, notes) VALUES
  ('LOMBOK-ASDP-KAYANGAN-POTOTANO', 'kapal_feri', 'lombok', 'ASDP Feri Kayangan–Poto Tano (Pejalan Kaki Dewasa)', 'flat',
   18800, 0, 18800, DATE '2026-12-17', TRUE,
   '{"estimated": true, "passenger_class": "adult_foot_passenger", "ticket_channel": "Ferizy"}'::jsonb,
   'Estimasi tarif penumpang pejalan kaki dewasa ASDP Kayangan–Poto Tano ±Rp18.800 via Ferizy (terpisah dari tarif kendaraan).')
ON CONFLICT (code) DO UPDATE SET
  service_name = EXCLUDED.service_name,
  base_fare_idr = EXCLUDED.base_fare_idr,
  max_fare_idr = EXCLUDED.max_fare_idr,
  valid_from = EXCLUDED.valid_from,
  pricing_details = EXCLUDED.pricing_details,
  notes = EXCLUDED.notes,
  is_active = TRUE,
  updated_at = NOW();

INSERT INTO data_sources (code, mode, region_code, service_label, source_name, source_url, license, verified_at, coverage_notes, doc_path, status) VALUES
  ('lombok-sumbawa-asdp-ferry', 'kapal_feri', 'sumbawa', 'Feri ASDP Kayangan–Poto Tano', 'PT ASDP Indonesia Ferry / Ferizy / OpenStreetMap contributors',
   'https://asdp.id/siaran-pers/asdp-perkuat-konektivitas-kayangan-pototano-dongkrak-wisata-dan-ekonomi-ntb',
   'OSM geography: ODbL 1.0; operational facts separately attributed', DATE '2026-12-17',
   '2 pelabuhan feri terverifikasi OSM (Kayangan & Poto Tano), beroperasi 24 jam (headway asumsi ~90 mnt / interval 1–2 jam, durasi ~120 mnt), estimasi tarif pejalan kaki Rp18.800 via Ferizy; tanpa koneksi buatan Lembar–Kayangan.',
   'data/sumbawa_ferry_sources.md', 'partial')
ON CONFLICT (code) DO UPDATE SET
  service_label = EXCLUDED.service_label,
  source_name = EXCLUDED.source_name,
  coverage_notes = EXCLUDED.coverage_notes,
  verified_at = EXCLUDED.verified_at,
  status = EXCLUDED.status,
  updated_at = NOW();

COMMIT;

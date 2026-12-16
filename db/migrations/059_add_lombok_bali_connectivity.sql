-- Phase 15.3: Konektivitas Lombok & Bali (Feri ASDP Padangbai–Lembar + DAMRI Bandara Lombok–Mataram).
-- Wilayah ke-20 ('lombok', WITA Asia/Makassar, terhubung ke 'bali' via Feri ASDP Padangbai–Lembar).
-- Menggunakan kembali mode eksisting 'kapal_feri' dan 'damri' (0 mode baru).
-- 5 perhentian terverifikasi OSM (1 di 'bali', 4 di 'lombok'), 2 rute (4 arah, 10 route_stops):
--   1. FERI-PL (bali, kapal_feri): Pelabuhan Padangbai <-> Pelabuhan Lembar (24 jam, headway 120 mnt, ~270 mnt, Rp65.000 pejalan kaki)
--   2. DM-BIZAM (lombok, damri): Bandara Internasional Lombok (BIZAM) <-> Pool DAMRI Mataram <-> Lombok Epicentrum Mall (06:00–20:00 WITA, headway 60 mnt, ~60 mnt, Rp40.000 flat)
-- Layanan yang ditunda (deferred): Trans Mataram (armada terbatas 16 kursi, tanpa jadwal/halte lengkap),
-- DAMRI Ngurah Rai–Padangbai–Amed (1 trip/hari belum terkonfirmasi di jadwal resmi 2026),
-- DAMRI BIZAM–Senggigi/Mandalika/Bangsal (jadwal fluktuatif KSPN), dan bus umum Lembar–Mataram.
-- Idempoten: ON CONFLICT + DELETE route_stops/route_service_windows per rute.

BEGIN;

INSERT INTO regions (code, name, island, timezone, center_lat, center_lng, default_zoom, status) VALUES
  ('lombok', 'Lombok', 'Nusa Tenggara', 'Asia/Makassar', -8.65, 116.15, 10, 'active')
ON CONFLICT (code) DO UPDATE SET
  name = EXCLUDED.name,
  island = EXCLUDED.island,
  timezone = EXCLUDED.timezone,
  center_lat = EXCLUDED.center_lat,
  center_lng = EXCLUDED.center_lng,
  default_zoom = EXCLUDED.default_zoom,
  status = EXCLUDED.status;

INSERT INTO stops (external_id, code, name, mode, region_code, latitude, longitude, metadata, is_active) VALUES
  ('bali:feri:padangbai', 'FR-PDB', 'Pelabuhan Padangbai', 'kapal_feri', 'bali', -8.5310707, 115.5060773,
   '{"source":"Nominatim/OSM","osm_ref":"way/1089535625","operator":"PT ASDP Indonesia Ferry","crossing":"Padangbai-Lembar","ticket_channel":"Ferizy"}'::jsonb, TRUE),
  ('lombok:feri:lembar', 'FR-LMB', 'Pelabuhan Lembar', 'kapal_feri', 'lombok', -8.7295122, 116.0729169,
   '{"source":"Nominatim/OSM","osm_ref":"way/1575959229","operator":"PT ASDP Indonesia Ferry","crossing":"Padangbai-Lembar","ticket_channel":"Ferizy"}'::jsonb, TRUE),
  ('lombok:damri:bizam', 'DM-BIZAM', 'Bandara Internasional Lombok (BIZAM)', 'damri', 'lombok', -8.7591966, 116.2749897,
   '{"source":"Nominatim/OSM","osm_ref":"way/404339178","operator":"Perum DAMRI Cabang Mataram","service":"Angkutan Bandara","routing_unavailable_reason":"Jadwal DAMRI Bandara Lombok–Mataram menyesuaikan penerbangan dan belum terverifikasi sebagai jadwal tetap. Cek ketersediaan langsung di konter DAMRI BIZAM atau DAMRI Apps."}'::jsonb, TRUE),
  ('lombok:damri:pool-mataram', 'DM-MTR', 'Pool DAMRI Mataram', 'damri', 'lombok', -8.5953404, 116.1469359,
   '{"source":"Nominatim/OSM","osm_ref":"node/2690663226","operator":"Perum DAMRI Cabang Mataram","service":"Angkutan Bandara","routing_unavailable_reason":"Jadwal DAMRI Bandara Lombok–Mataram menyesuaikan penerbangan dan belum terverifikasi sebagai jadwal tetap. Cek ketersediaan langsung di konter DAMRI BIZAM atau DAMRI Apps."}'::jsonb, TRUE),
  ('lombok:damri:epicentrum', 'DM-EPM', 'Lombok Epicentrum Mall', 'damri', 'lombok', -8.5934966, 116.1046795,
   '{"source":"Nominatim/OSM","osm_ref":"way/366649309","operator":"Perum DAMRI Cabang Mataram","service":"Angkutan Bandara","routing_unavailable_reason":"Jadwal DAMRI Bandara Lombok–Mataram menyesuaikan penerbangan dan belum terverifikasi sebagai jadwal tetap. Cek ketersediaan langsung di konter DAMRI BIZAM atau DAMRI Apps."}'::jsonb, TRUE)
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
  ('bali:feri:padangbai-lembar', 'FERI-PL', 'Feri ASDP Padangbai–Lembar', 'kapal_feri', 'bali', '#0284C7', 120, 270, TRUE),
  ('lombok:damri:bizam-mataram', 'DM-BIZAM', 'DAMRI Bandara Lombok–Mataram', 'damri', 'lombok', '#1E3A8A', 60, 30, FALSE)
ON CONFLICT (external_id) DO UPDATE SET
  code = EXCLUDED.code,
  name = EXCLUDED.name,
  mode = EXCLUDED.mode,
  region_code = EXCLUDED.region_code,
  color_hex = EXCLUDED.color_hex,
  avg_headway_minutes = EXCLUDED.avg_headway_minutes,
  avg_stop_minutes = EXCLUDED.avg_stop_minutes,
  is_active = EXCLUDED.is_active,
  updated_at = NOW();

DELETE FROM route_stops WHERE route_id IN (
  SELECT id FROM routes WHERE external_id IN (
    'bali:feri:padangbai-lembar',
    'lombok:damri:bizam-mataram'
  )
);

WITH ordered(route_ext, direction_id, stop_ext, seq, minutes) AS (VALUES
  -- Feri ASDP Padangbai <-> Lembar (~4.5 jam / 270 mnt)
  ('bali:feri:padangbai-lembar', 0, 'bali:feri:padangbai', 1,   0),
  ('bali:feri:padangbai-lembar', 0, 'lombok:feri:lembar',  2, 270),
  ('bali:feri:padangbai-lembar', 1, 'lombok:feri:lembar',  1,   0),
  ('bali:feri:padangbai-lembar', 1, 'bali:feri:padangbai', 2, 270),

  -- DAMRI Bandara Lombok (BIZAM) <-> Pool DAMRI Mataram <-> Lombok Epicentrum Mall (~60 mnt total)
  ('lombok:damri:bizam-mataram', 0, 'lombok:damri:bizam',        1,  0),
  ('lombok:damri:bizam-mataram', 0, 'lombok:damri:pool-mataram', 2, 45),
  ('lombok:damri:bizam-mataram', 0, 'lombok:damri:epicentrum',   3, 15),
  ('lombok:damri:bizam-mataram', 1, 'lombok:damri:epicentrum',   1,  0),
  ('lombok:damri:bizam-mataram', 1, 'lombok:damri:pool-mataram', 2, 15),
  ('lombok:damri:bizam-mataram', 1, 'lombok:damri:bizam',        3, 45)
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

DELETE FROM route_service_windows WHERE route_id IN (
  SELECT id FROM routes WHERE external_id IN (
    'bali:feri:padangbai-lembar',
    'lombok:damri:bizam-mataram'
  )
);

INSERT INTO route_service_windows (route_id, day_type, start_minute, end_minute, headway_minutes, is_assumed, source_name, source_url, verified_at, notes)
SELECT id, 'all', 0, 1440, 120, TRUE, 'PT ASDP Indonesia Ferry / Ferizy',
  'https://www.ferizy.com/', DATE '2026-12-16',
  'Beroperasi 24 jam (headway asumsi ~120 mnt, durasi penyeberangan ~4,5 jam / 270 mnt). Pemesanan tiket wajib melalui aplikasi/situs Ferizy.'
FROM routes WHERE external_id = 'bali:feri:padangbai-lembar'
ON CONFLICT (route_id, day_type, start_minute, end_minute) DO UPDATE SET
  headway_minutes = EXCLUDED.headway_minutes,
  is_assumed = EXCLUDED.is_assumed,
  notes = EXCLUDED.notes,
  verified_at = EXCLUDED.verified_at;

INSERT INTO fares (code, mode, region_code, service_name, scheme, base_fare_idr, step_fare_idr, max_fare_idr, valid_from, is_active, pricing_details, notes) VALUES
  ('BALI-ASDP-PADANGBAI-LEMBAR', 'kapal_feri', 'bali', 'ASDP Feri Padangbai–Lembar (Pejalan Kaki Dewasa)', 'flat',
   65000, 0, 65000, DATE '2026-12-16', TRUE,
   '{"estimated": true, "passenger_class": "adult_foot_passenger", "ticket_channel": "Ferizy"}'::jsonb,
   'Estimasi tarif penumpang pejalan kaki dewasa ASDP Padangbai–Lembar ±Rp65.000 via Ferizy (terpisah dari tarif kendaraan).'),
  ('LOMBOK-DAMRI-BIZAM-MATARAM', 'damri', 'lombok', 'DAMRI Bandara Internasional Lombok (BIZAM)–Mataram', 'flat',
   40000, 0, 40000, DATE '2026-12-16', TRUE,
   '{"estimated": true, "fare_range_idr": [35000, 40000]}'::jsonb,
   'Estimasi tarif DAMRI Bandara Lombok–Pool DAMRI Mataram/Epicentrum Mall Rp35.000–Rp40.000.')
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
  ('bali-lombok-asdp-ferry', 'kapal_feri', 'bali', 'Feri ASDP Padangbai–Lembar', 'PT ASDP Indonesia Ferry / Nominatim OSM',
   'https://www.ferizy.com/', 'ODbL 1.0', DATE '2026-12-16',
   '2 pelabuhan feri terverifikasi OSM (Padangbai & Lembar), beroperasi 24 jam (headway asumsi ~120 mnt, durasi ~270 mnt), estimasi tarif pejalan kaki Rp65.000 via Ferizy.',
   'docs/coverage-and-sources.md', 'partial'),
  ('lombok-damri-bizam', 'damri', 'lombok', 'DAMRI Bandara Internasional Lombok–Mataram', 'Perum DAMRI / Angkasa Pura BIZAM / Nominatim OSM',
   'https://damri.co.id/', 'ODbL 1.0', DATE '2026-12-16',
   '3 perhentian terverifikasi OSM (BIZAM, Pool DAMRI Mataram, Lombok Epicentrum Mall), 06:00–20:00 WITA (headway asumsi 60 mnt), estimasi tarif flat Rp40.000; Trans Mataram dan koridor KSPN lain ditunda.',
   'docs/coverage-and-sources.md', 'partial')
ON CONFLICT (code) DO UPDATE SET
  service_label = EXCLUDED.service_label,
  source_name = EXCLUDED.source_name,
  coverage_notes = EXCLUDED.coverage_notes,
  verified_at = EXCLUDED.verified_at,
  status = EXCLUDED.status,
  updated_at = NOW();

COMMIT;

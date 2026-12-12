-- Kalimantan Barat & Tengah: DAMRI antarkota Pontianak–Palangka Raya–Sampit/Banjarmasin.
-- Keputusan Langkah 0 (11 Des 2026): reuse mode damri (tanpa mode baru); Asia/Jakarta (WIB);
-- CONNECTED_REGION_GROUPS += kalbar, kalteng, kalsel (kaltim tetap terisolasi);
-- hanya terminal dengan koordinat terverifikasi; tanpa mengarang halte/shape.
-- Sumber: Nominatim/OSM, redBus/DAMRI; rincian di data/kalimantan_west_central_sources.md.
-- Idempoten: ON CONFLICT + DELETE route_stops per rute + transfer ST_DWithin ketat.

BEGIN;

INSERT INTO regions (code, name, island, timezone, center_lat, center_lng, default_zoom, status) VALUES
  ('kalbar', 'Kalimantan Barat', 'Kalimantan', 'Asia/Jakarta', -0.02, 109.34, 10, 'active'),
  ('kalteng', 'Kalimantan Tengah', 'Kalimantan', 'Asia/Jakarta', -2.21, 113.92, 10, 'active')
ON CONFLICT (code) DO UPDATE SET
  name = EXCLUDED.name, timezone = EXCLUDED.timezone,
  center_lat = EXCLUDED.center_lat, center_lng = EXCLUDED.center_lng,
  status = EXCLUDED.status;

INSERT INTO stops (external_id, code, name, mode, region_code, latitude, longitude, metadata, is_active) VALUES
  -- Terminal terverifikasi Nominatim/OSM 11 Des 2026 (tanpa karang koordinat)
  ('kalbar:damri:ambawang', 'DMR-AWB', 'ALBN Sei Ambawang (DAMRI)', 'damri', 'kalbar', -0.0411411, 109.4033303,
   '{"source":"Nominatim","operator":"DAMRI","route":"Pontianak-Palangka Raya"}'::jsonb, TRUE),
  ('kalteng:damri:wagara', 'DMR-WGR', 'Terminal Tipe A W.A. Gara', 'damri', 'kalteng', -2.2720073, 113.9067938,
   '{"source":"OSM","osm_way_id":784143237,"operator":"DAMRI","amenity":"bus_station"}'::jsonb, TRUE),
  ('kalteng:damri:sampit', 'DMR-SPT', 'Terminal Sampit Patih Rumbih', 'damri', 'kalteng', -2.5407700, 112.9534521,
   '{"source":"Nominatim","operator":"DAMRI","route":"Palangka Raya-Sampit"}'::jsonb, TRUE),
  ('kalsel:damri:km6', 'DMR-KM6', 'Terminal KM 6 Banjarmasin (DAMRI)', 'damri', 'kalsel', -3.3477434, 114.6269663,
   '{"source":"Nominatim","operator":"DAMRI","route":"Palangka Raya-Banjarmasin","co_located_with":"kalsel:bbk:km6"}'::jsonb, TRUE)
ON CONFLICT (external_id) DO UPDATE SET
  code = EXCLUDED.code, name = EXCLUDED.name, mode = EXCLUDED.mode, region_code = EXCLUDED.region_code,
  latitude = EXCLUDED.latitude, longitude = EXCLUDED.longitude, metadata = EXCLUDED.metadata,
  is_active = TRUE, updated_at = NOW();

INSERT INTO routes (external_id, code, name, mode, region_code, color_hex, avg_headway_minutes, avg_stop_minutes, is_active) VALUES
  ('kalbar:damri:palangkaraya', 'DM-PNK-PR', 'DAMRI Sei Ambawang–Palangka Raya', 'damri', 'kalbar', '#1E3A8A', 720, 600, TRUE),
  ('kalteng:damri:sampit', 'DM-PR-SMP', 'DAMRI Palangka Raya–Sampit', 'damri', 'kalteng', '#1E3A8A', 720, 300, TRUE),
  ('kalteng:damri:banjarmasin', 'DM-PR-BJM', 'DAMRI Palangka Raya–Banjarmasin', 'damri', 'kalteng', '#1E3A8A', 720, 330, TRUE)
ON CONFLICT (external_id) DO UPDATE SET
  code = EXCLUDED.code, name = EXCLUDED.name, mode = EXCLUDED.mode, region_code = EXCLUDED.region_code,
  color_hex = EXCLUDED.color_hex, avg_headway_minutes = EXCLUDED.avg_headway_minutes,
  avg_stop_minutes = EXCLUDED.avg_stop_minutes, is_active = TRUE, updated_at = NOW();

DELETE FROM route_stops WHERE route_id IN (
  SELECT id FROM routes WHERE external_id IN (
    'kalbar:damri:palangkaraya', 'kalteng:damri:sampit', 'kalteng:damri:banjarmasin'
  )
);

WITH ordered(route_ext, direction_id, stop_ext, seq, minutes) AS (VALUES
  -- Sei Ambawang ↔ Palangka Raya (W.A. Gara)
  ('kalbar:damri:palangkaraya', 0, 'kalbar:damri:ambawang', 1, 0),
  ('kalbar:damri:palangkaraya', 0, 'kalteng:damri:wagara', 2, 600),
  ('kalbar:damri:palangkaraya', 1, 'kalteng:damri:wagara', 1, 0),
  ('kalbar:damri:palangkaraya', 1, 'kalbar:damri:ambawang', 2, 600),
  -- Palangka Raya ↔ Sampit
  ('kalteng:damri:sampit', 0, 'kalteng:damri:wagara', 1, 0),
  ('kalteng:damri:sampit', 0, 'kalteng:damri:sampit', 2, 300),
  ('kalteng:damri:sampit', 1, 'kalteng:damri:sampit', 1, 0),
  ('kalteng:damri:sampit', 1, 'kalteng:damri:wagara', 2, 300),
  -- Palangka Raya ↔ Banjarmasin (KM 6; transfer ke kalsel:bbk:km6)
  ('kalteng:damri:banjarmasin', 0, 'kalteng:damri:wagara', 1, 0),
  ('kalteng:damri:banjarmasin', 0, 'kalsel:damri:km6', 2, 330),
  ('kalteng:damri:banjarmasin', 1, 'kalsel:damri:km6', 1, 0),
  ('kalteng:damri:banjarmasin', 1, 'kalteng:damri:wagara', 2, 330)
), points AS (
  SELECT r.id route_id, s.id stop_id, o.direction_id, o.seq, o.minutes, s.geom,
    LAG(s.geom) OVER (PARTITION BY r.id, o.direction_id ORDER BY o.seq) prev_geom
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
FROM distances
ON CONFLICT (route_id, direction_id, stop_sequence) DO UPDATE SET
  stop_id = EXCLUDED.stop_id,
  distance_from_prev_km = EXCLUDED.distance_from_prev_km,
  cumulative_distance_km = EXCLUDED.cumulative_distance_km,
  est_minutes_from_prev = EXCLUDED.est_minutes_from_prev;

INSERT INTO route_service_windows (route_id, day_type, start_minute, end_minute, headway_minutes, is_assumed, source_name, source_url, verified_at, notes)
SELECT id, 'all', 360, 1080, 720, TRUE, 'DAMRI / redBus',
  'https://www.redbus.id/', DATE '2026-12-11',
  'Antarkota harian; headway perkiraan 12 jam (1–2 trip/hari, dibatasi kolom). Lintas hari → arrival_day_offset +1 bila dijadwalkan.'
FROM routes WHERE external_id = 'kalbar:damri:palangkaraya'
UNION ALL
SELECT id, 'all', 360, 1080, 720, TRUE, 'DAMRI / redBus',
  'https://www.redbus.id/', DATE '2026-12-11',
  'Antarkota Kalteng; headway perkiraan; lintas WIB→WITA pada rute Banjarmasin.'
FROM routes WHERE external_id IN ('kalteng:damri:sampit', 'kalteng:damri:banjarmasin')
ON CONFLICT (route_id, day_type, start_minute, end_minute) DO UPDATE SET
  headway_minutes = EXCLUDED.headway_minutes, is_assumed = EXCLUDED.is_assumed,
  notes = EXCLUDED.notes, verified_at = EXCLUDED.verified_at;

INSERT INTO fares (code, mode, region_code, service_name, scheme, base_fare_idr, step_fare_idr, max_fare_idr, valid_from, is_active, pricing_details, notes) VALUES
  ('KBR-DAMRI-PR', 'damri', 'kalbar', 'DAMRI Sei Ambawang–Palangka Raya', 'flat',
   725000, 0, 725000, DATE '2026-12-10', TRUE,
   '{"estimated": true}'::jsonb,
   'Acuan DAMRI 2026: Rp725.000; harga dinamis → fare_estimated.'),
  ('KTG-DAMRI-SMP', 'damri', 'kalteng', 'DAMRI Palangka Raya–Sampit', 'flat',
   130000, 0, 130000, DATE '2026-12-10', TRUE,
   '{"estimated": true}'::jsonb,
   'Acuan DAMRI 2026: Rp130.000; harga dinamis → fare_estimated.'),
  ('KTG-DAMRI-BJM', 'damri', 'kalteng', 'DAMRI Palangka Raya–Banjarmasin', 'flat',
   195000, 0, 195000, DATE '2026-12-10', TRUE,
   '{"estimated": true}'::jsonb,
   'Acuan DAMRI 2026: Rp195.000; harga dinamis → fare_estimated.')
ON CONFLICT (code) DO UPDATE SET
  base_fare_idr = EXCLUDED.base_fare_idr, max_fare_idr = EXCLUDED.max_fare_idr,
  valid_from = EXCLUDED.valid_from,
  pricing_details = EXCLUDED.pricing_details, notes = EXCLUDED.notes,
  is_active = TRUE, updated_at = NOW();

-- Transfer PostGIS ketat: DAMRI KM6 ↔ Trans Banjarbakula KM6 (koordinat identik, ≤450 m)
WITH pairs(a, b, limit_m) AS (VALUES
  ('kalsel:damri:km6', 'kalsel:bbk:km6', 450)
), verified AS (
  SELECT f.id from_id, t.id to_id, ST_Distance(f.geom, t.geom) d,
    f.name from_name, t.name to_name
  FROM pairs p
  JOIN stops f ON f.external_id = p.a
  JOIN stops t ON t.external_id = p.b
  WHERE ST_DWithin(f.geom, t.geom, p.limit_m)
)
INSERT INTO transfers (from_stop_id, to_stop_id, walk_distance_m, walk_minutes, is_bidirectional, notes)
SELECT from_id, to_id, ROUND(d)::int, ROUND(GREATEST(1, d / 75)::numeric, 1), TRUE,
  'Transfer ' || from_name || ' ke ' || to_name || ' (PostGIS)'
FROM verified
ON CONFLICT (from_stop_id, to_stop_id) DO UPDATE SET
  walk_distance_m = EXCLUDED.walk_distance_m,
  walk_minutes = EXCLUDED.walk_minutes,
  is_bidirectional = TRUE;

INSERT INTO data_sources (code, mode, region_code, service_label, source_name, source_url, license, verified_at, coverage_notes, doc_path, status) VALUES
  ('kalimantan-west-damri', 'damri', 'kalbar', 'DAMRI Pontianak–Palangka Raya–Sampit/Banjarmasin', 'Nominatim / OSM / redBus / DAMRI', 'https://www.redbus.id/', NULL, DATE '2026-12-11',
   '3 rute damri dengan 4 terminal terverifikasi; tarif Rp725.000 / Rp130.000 / Rp195.000 (estimated); transfer KM6 ≤450 m ke Trans Banjarbakula; tanpa route_shapes; gap Trans Pontianak & Trans Palangka Raya.', 'data/kalimantan_west_central_sources.md', 'partial')
ON CONFLICT (code) DO UPDATE SET
  coverage_notes = EXCLUDED.coverage_notes, verified_at = EXCLUDED.verified_at,
  status = EXCLUDED.status, updated_at = NOW();

COMMIT;

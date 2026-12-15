-- Sulawesi Tengah: Trans Palu (BRT / BTS PT Bagong Transport).
-- Phase 15.2C: wilayah ke-18 ('sulteng', WITA Asia/Makassar, terisolasi), moda ke-31 ('trans_palu', bus),
-- 4 halte simpul terverifikasi Nominatim/OSM, 2 koridor (K4A Terminal Tipo–Taman GOR, K4B Terminal Tipo–Bandara Mutiara SIS Al-Jufrie; 4 arah),
-- berbagi fisik di Terminal Tipo & Palu Grand Mall (tanpa transfer redundan), tarif umum Rp5.000 non-tunai (tanpa integrasi 90 mnt),
-- jam operasional 05:30–18:40 WITA (K4A) & 05:30–20:48 WITA (K4B), headway 20 mnt (estimasi). Tanpa route_shapes.
-- DAMRI AKAP Makassar–Palu ditunda ke Phase 15.2G.
-- Idempoten: DO block CHECK + ON CONFLICT + DELETE route_stops per rute.

BEGIN;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='stops'::regclass
    AND conname='stops_mode_check' AND pg_get_constraintdef(oid) LIKE '%''trans_palu''%') THEN
    ALTER TABLE stops DROP CONSTRAINT IF EXISTS stops_mode_check;
    ALTER TABLE stops ADD CONSTRAINT stops_mode_check CHECK (mode IN ('krl', 'transjakarta', 'mrt', 'lrt', 'ka_lokal', 'mjt', 'krl_diy', 'ka_yia', 'trans_jogja', 'bus_bodetabek', 'whoosh', 'trans_cirebon', 'damri', 'tmb', 'trans_semarang', 'trans_jateng', 'batik_solo_trans', 'trans_banyumas', 'suroboyo_bus', 'trans_jatim', 'trans_metro_dewata', 'trans_sarbagita', 'kapal_feri', 'bus_antarkota', 'trans_metro_pekanbaru', 'ka_bandara', 'bacitra', 'trans_banjarbakula', 'trans_sulsel', 'trans_manado', 'trans_palu'));
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='routes'::regclass
    AND conname='routes_mode_check' AND pg_get_constraintdef(oid) LIKE '%''trans_palu''%') THEN
    ALTER TABLE routes DROP CONSTRAINT IF EXISTS routes_mode_check;
    ALTER TABLE routes ADD CONSTRAINT routes_mode_check CHECK (mode IN ('krl', 'transjakarta', 'mrt', 'lrt', 'ka_lokal', 'mjt', 'krl_diy', 'ka_yia', 'trans_jogja', 'bus_bodetabek', 'whoosh', 'trans_cirebon', 'damri', 'tmb', 'trans_semarang', 'trans_jateng', 'batik_solo_trans', 'trans_banyumas', 'suroboyo_bus', 'trans_jatim', 'trans_metro_dewata', 'trans_sarbagita', 'kapal_feri', 'bus_antarkota', 'trans_metro_pekanbaru', 'ka_bandara', 'bacitra', 'trans_banjarbakula', 'trans_sulsel', 'trans_manado', 'trans_palu'));
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='fares'::regclass
    AND conname='fares_mode_check' AND pg_get_constraintdef(oid) LIKE '%''trans_palu''%') THEN
    ALTER TABLE fares DROP CONSTRAINT IF EXISTS fares_mode_check;
    ALTER TABLE fares ADD CONSTRAINT fares_mode_check CHECK (mode IN ('krl', 'transjakarta', 'mrt', 'lrt', 'ka_lokal', 'mjt', 'krl_diy', 'ka_yia', 'trans_jogja', 'bus_bodetabek', 'whoosh', 'trans_cirebon', 'damri', 'tmb', 'trans_semarang', 'trans_jateng', 'batik_solo_trans', 'trans_banyumas', 'suroboyo_bus', 'trans_jatim', 'trans_metro_dewata', 'trans_sarbagita', 'kapal_feri', 'bus_antarkota', 'trans_metro_pekanbaru', 'ka_bandara', 'bacitra', 'trans_banjarbakula', 'trans_sulsel', 'trans_manado', 'trans_palu'));
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='data_sources'::regclass
    AND conname='data_sources_mode_check' AND pg_get_constraintdef(oid) LIKE '%''trans_palu''%') THEN
    ALTER TABLE data_sources DROP CONSTRAINT IF EXISTS data_sources_mode_check;
    ALTER TABLE data_sources ADD CONSTRAINT data_sources_mode_check CHECK (mode IN ('krl', 'transjakarta', 'mrt', 'lrt', 'ka_lokal', 'mjt', 'krl_diy', 'ka_yia', 'trans_jogja', 'bus_bodetabek', 'whoosh', 'trans_cirebon', 'damri', 'tmb', 'trans_semarang', 'trans_jateng', 'batik_solo_trans', 'trans_banyumas', 'suroboyo_bus', 'trans_jatim', 'trans_metro_dewata', 'trans_sarbagita', 'kapal_feri', 'bus_antarkota', 'trans_metro_pekanbaru', 'ka_bandara', 'bacitra', 'trans_banjarbakula', 'trans_sulsel', 'trans_manado', 'trans_palu', 'all'));
  END IF;
END $$;

INSERT INTO regions (code, name, island, timezone, center_lat, center_lng, default_zoom, status) VALUES
  ('sulteng', 'Sulawesi Tengah', 'Sulawesi', 'Asia/Makassar', -0.89, 119.86, 12, 'active')
ON CONFLICT (code) DO UPDATE SET
  name = EXCLUDED.name,
  island = EXCLUDED.island,
  timezone = EXCLUDED.timezone,
  center_lat = EXCLUDED.center_lat,
  center_lng = EXCLUDED.center_lng,
  default_zoom = EXCLUDED.default_zoom,
  status = EXCLUDED.status;

INSERT INTO stops (external_id, code, name, mode, region_code, latitude, longitude, metadata, is_active) VALUES
  ('sulteng:tp:tipo', 'TP-TPO', 'Terminal Tipo Palu', 'trans_palu', 'sulteng', -0.8618306, 119.8263829,
   '{"source":"Nominatim/OSM","osm_ref":"way/849664486","operator":"PT Bagong Transport (Trans Palu)","corridors":["K4A","K4B"],"interchange":true}'::jsonb, TRUE),
  ('sulteng:tp:pgm', 'TP-PGM', 'Halte Palu Grand Mall', 'trans_palu', 'sulteng', -0.8834236, 119.8426033,
   '{"source":"Nominatim/OSM","osm_ref":"way/1347725764","operator":"PT Bagong Transport (Trans Palu)","corridors":["K4A","K4B"]}'::jsonb, TRUE),
  ('sulteng:tp:taman-gor', 'TP-GOR', 'Halte Taman GOR Palu', 'trans_palu', 'sulteng', -0.8959003, 119.8723653,
   '{"source":"Nominatim/OSM","osm_ref":"way/724213632","operator":"PT Bagong Transport (Trans Palu)","corridors":["K4A"]}'::jsonb, TRUE),
  ('sulteng:tp:bandara', 'TP-PLW', 'Halte Bandara Mutiara SIS Al-Jufrie', 'trans_palu', 'sulteng', -0.9173642, 119.9071453,
   '{"source":"Nominatim/OSM","osm_ref":"way/317408406","operator":"PT Bagong Transport (Trans Palu)","corridors":["K4B"]}'::jsonb, TRUE)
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
  ('sulteng:tp:k4a', 'TP-K4A', 'Trans Palu K4A Terminal Tipo–Taman GOR', 'trans_palu', 'sulteng', '#15803D', 20, 12, TRUE),
  ('sulteng:tp:k4b', 'TP-K4B', 'Trans Palu K4B Terminal Tipo–Bandara Mutiara SIS Al-Jufrie', 'trans_palu', 'sulteng', '#15803D', 20, 15, TRUE)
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
  SELECT id FROM routes WHERE external_id IN ('sulteng:tp:k4a', 'sulteng:tp:k4b')
);

WITH ordered(route_ext, direction_id, stop_ext, seq, minutes) AS (VALUES
  -- K4A dir 0: Terminal Tipo -> Taman GOR
  ('sulteng:tp:k4a', 0, 'sulteng:tp:tipo',      1,  0),
  ('sulteng:tp:k4a', 0, 'sulteng:tp:pgm',       2, 10),
  ('sulteng:tp:k4a', 0, 'sulteng:tp:taman-gor', 3, 12),
  -- K4A dir 1: Taman GOR -> Terminal Tipo
  ('sulteng:tp:k4a', 1, 'sulteng:tp:taman-gor', 1,  0),
  ('sulteng:tp:k4a', 1, 'sulteng:tp:pgm',       2, 12),
  ('sulteng:tp:k4a', 1, 'sulteng:tp:tipo',      3, 10),

  -- K4B dir 0: Terminal Tipo -> Bandara Mutiara SIS Al-Jufrie
  ('sulteng:tp:k4b', 0, 'sulteng:tp:tipo',    1,  0),
  ('sulteng:tp:k4b', 0, 'sulteng:tp:pgm',     2, 10),
  ('sulteng:tp:k4b', 0, 'sulteng:tp:bandara', 3, 22),
  -- K4B dir 1: Bandara Mutiara SIS Al-Jufrie -> Terminal Tipo
  ('sulteng:tp:k4b', 1, 'sulteng:tp:bandara', 1,  0),
  ('sulteng:tp:k4b', 1, 'sulteng:tp:pgm',     2, 22),
  ('sulteng:tp:k4b', 1, 'sulteng:tp:tipo',    3, 10)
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
FROM distances
ON CONFLICT (route_id, direction_id, stop_sequence) DO UPDATE SET
  stop_id = EXCLUDED.stop_id,
  distance_from_prev_km = EXCLUDED.distance_from_prev_km,
  cumulative_distance_km = EXCLUDED.cumulative_distance_km,
  est_minutes_from_prev = EXCLUDED.est_minutes_from_prev;

INSERT INTO route_service_windows (route_id, day_type, start_minute, end_minute, headway_minutes, is_assumed, source_name, source_url, verified_at, notes)
SELECT id, 'all', 330, 1120, 20, TRUE, 'Trans Palu (PT Bagong Transport / BTS)',
  NULL, DATE '2026-12-15',
  'Jam operasional K4A 05:30–18:40 WITA; headway estimasi 20 mnt. Tarif umum Rp5.000 non-tunai.'
FROM routes WHERE external_id = 'sulteng:tp:k4a'
UNION ALL
SELECT id, 'all', 330, 1248, 20, TRUE, 'Trans Palu (PT Bagong Transport / BTS)',
  NULL, DATE '2026-12-15',
  'Jam operasional K4B 05:30–20:48 WITA; headway estimasi 20 mnt. Tarif umum Rp5.000 non-tunai.'
FROM routes WHERE external_id = 'sulteng:tp:k4b'
ON CONFLICT (route_id, day_type, start_minute, end_minute) DO UPDATE SET
  headway_minutes = EXCLUDED.headway_minutes,
  is_assumed = EXCLUDED.is_assumed,
  notes = EXCLUDED.notes,
  verified_at = EXCLUDED.verified_at;

INSERT INTO fares (code, mode, region_code, service_name, scheme, base_fare_idr, step_fare_idr, max_fare_idr, valid_from, is_active, pricing_details, notes) VALUES
  ('SULTENG-TRANS-PALU', 'trans_palu', 'sulteng', 'Trans Palu (Tarif Umum)', 'flat',
   5000, 0, 5000, DATE '2026-12-15', TRUE,
   '{"estimated": false, "student_fare_idr": 2500, "payment": "cashless"}'::jsonb,
   'Tarif umum resmi Trans Palu Rp5.000 non-tunai. Tarif pelajar/mahasiswa Rp2.500 tidak diterapkan otomatis; integrasi antarkoridor tidak diasumsikan.')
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
  ('sulteng-trans-palu', 'trans_palu', 'sulteng', 'Trans Palu K4A & K4B (subset simpul terverifikasi)', 'PT Bagong Transport / Nominatim OSM',
   'https://nominatim.openstreetmap.org/', 'ODbL 1.0', DATE '2026-12-15',
   '4 halte simpul terverifikasi OSM untuk koridor K4A (Tipo–Taman GOR) & K4B (Tipo–Bandara Mutiara SIS Al-Jufrie); tarif umum Rp5.000; jam 05:30–18:40/20:48 WITA (headway 20 mnt estimasi); tanpa route_shapes; DAMRI AKAP ditunda ke 15.2G.',
   'data/sulteng_transit_sources.md', 'partial')
ON CONFLICT (code) DO UPDATE SET
  service_label = EXCLUDED.service_label,
  source_name = EXCLUDED.source_name,
  coverage_notes = EXCLUDED.coverage_notes,
  verified_at = EXCLUDED.verified_at,
  status = EXCLUDED.status,
  updated_at = NOW();

COMMIT;

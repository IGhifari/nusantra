-- Sulawesi Utara: Trans Manado (Bus BTS / Teman Bus Kemenhub).
-- Phase 15.2B: wilayah ke-17 ('sulut', WITA Asia/Makassar, terisolasi), moda ke-30 ('trans_manado', bus),
-- 9 halte simpul terverifikasi Nominatim/OSM, 2 koridor (K1 Malalayang–Kalimas, K2 Kalimas–Bandara Sam Ratulangi; 4 arah),
-- berbagi fisik di Terminal Kalimas (tanpa transfer redundan), tarif umum Rp6.000 non-tunai + integrasi 90 menit,
-- jam operasional 05:00–21:00 WITA (headway 15 mnt estimasi). Tanpa route_shapes (Overpass tidak tersedia).
-- DAMRI Bandara Sam Ratulangi (Tomohon/Bitung) ditunda (2x/hari, tarif minimum tidak terkonfirmasi per rute).
-- Idempoten: DO block CHECK + ON CONFLICT + DELETE route_stops per rute.

BEGIN;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='stops'::regclass
    AND conname='stops_mode_check' AND pg_get_constraintdef(oid) LIKE '%''trans_manado''%') THEN
    ALTER TABLE stops DROP CONSTRAINT IF EXISTS stops_mode_check;
    ALTER TABLE stops ADD CONSTRAINT stops_mode_check CHECK (mode IN ('krl', 'transjakarta', 'mrt', 'lrt', 'ka_lokal', 'mjt', 'krl_diy', 'ka_yia', 'trans_jogja', 'bus_bodetabek', 'whoosh', 'trans_cirebon', 'damri', 'tmb', 'trans_semarang', 'trans_jateng', 'batik_solo_trans', 'trans_banyumas', 'suroboyo_bus', 'trans_jatim', 'trans_metro_dewata', 'trans_sarbagita', 'kapal_feri', 'bus_antarkota', 'trans_metro_pekanbaru', 'ka_bandara', 'bacitra', 'trans_banjarbakula', 'trans_sulsel', 'trans_manado'));
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='routes'::regclass
    AND conname='routes_mode_check' AND pg_get_constraintdef(oid) LIKE '%''trans_manado''%') THEN
    ALTER TABLE routes DROP CONSTRAINT IF EXISTS routes_mode_check;
    ALTER TABLE routes ADD CONSTRAINT routes_mode_check CHECK (mode IN ('krl', 'transjakarta', 'mrt', 'lrt', 'ka_lokal', 'mjt', 'krl_diy', 'ka_yia', 'trans_jogja', 'bus_bodetabek', 'whoosh', 'trans_cirebon', 'damri', 'tmb', 'trans_semarang', 'trans_jateng', 'batik_solo_trans', 'trans_banyumas', 'suroboyo_bus', 'trans_jatim', 'trans_metro_dewata', 'trans_sarbagita', 'kapal_feri', 'bus_antarkota', 'trans_metro_pekanbaru', 'ka_bandara', 'bacitra', 'trans_banjarbakula', 'trans_sulsel', 'trans_manado'));
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='fares'::regclass
    AND conname='fares_mode_check' AND pg_get_constraintdef(oid) LIKE '%''trans_manado''%') THEN
    ALTER TABLE fares DROP CONSTRAINT IF EXISTS fares_mode_check;
    ALTER TABLE fares ADD CONSTRAINT fares_mode_check CHECK (mode IN ('krl', 'transjakarta', 'mrt', 'lrt', 'ka_lokal', 'mjt', 'krl_diy', 'ka_yia', 'trans_jogja', 'bus_bodetabek', 'whoosh', 'trans_cirebon', 'damri', 'tmb', 'trans_semarang', 'trans_jateng', 'batik_solo_trans', 'trans_banyumas', 'suroboyo_bus', 'trans_jatim', 'trans_metro_dewata', 'trans_sarbagita', 'kapal_feri', 'bus_antarkota', 'trans_metro_pekanbaru', 'ka_bandara', 'bacitra', 'trans_banjarbakula', 'trans_sulsel', 'trans_manado'));
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='data_sources'::regclass
    AND conname='data_sources_mode_check' AND pg_get_constraintdef(oid) LIKE '%''trans_manado''%') THEN
    ALTER TABLE data_sources DROP CONSTRAINT IF EXISTS data_sources_mode_check;
    ALTER TABLE data_sources ADD CONSTRAINT data_sources_mode_check CHECK (mode IN ('krl', 'transjakarta', 'mrt', 'lrt', 'ka_lokal', 'mjt', 'krl_diy', 'ka_yia', 'trans_jogja', 'bus_bodetabek', 'whoosh', 'trans_cirebon', 'damri', 'tmb', 'trans_semarang', 'trans_jateng', 'batik_solo_trans', 'trans_banyumas', 'suroboyo_bus', 'trans_jatim', 'trans_metro_dewata', 'trans_sarbagita', 'kapal_feri', 'bus_antarkota', 'trans_metro_pekanbaru', 'ka_bandara', 'bacitra', 'trans_banjarbakula', 'trans_sulsel', 'trans_manado', 'all'));
  END IF;
END $$;

INSERT INTO regions (code, name, island, timezone, center_lat, center_lng, default_zoom, status) VALUES
  ('sulut', 'Sulawesi Utara', 'Sulawesi', 'Asia/Makassar', 1.49, 124.85, 12, 'active')
ON CONFLICT (code) DO UPDATE SET
  name = EXCLUDED.name,
  island = EXCLUDED.island,
  timezone = EXCLUDED.timezone,
  center_lat = EXCLUDED.center_lat,
  center_lng = EXCLUDED.center_lng,
  default_zoom = EXCLUDED.default_zoom,
  status = EXCLUDED.status;

INSERT INTO stops (external_id, code, name, mode, region_code, latitude, longitude, metadata, is_active) VALUES
  ('sulut:tm:malalayang', 'TM-MLY', 'Terminal Malalayang', 'trans_manado', 'sulut', 1.4583314, 124.7940120,
   '{"source":"Nominatim/OSM","osm_ref":"way/1429134969","operator":"Trans Manado (BTS)","corridors":["K1"]}'::jsonb, TRUE),
  ('sulut:tm:mantos', 'TM-MTS', 'Halte Manado Town Square', 'trans_manado', 'sulut', 1.4714045, 124.8312362,
   '{"source":"Nominatim/OSM","osm_ref":"way/247064974","operator":"Trans Manado (BTS)","corridors":["K1"]}'::jsonb, TRUE),
  ('sulut:tm:kalimas', 'TM-KLM', 'Terminal Kalimas', 'trans_manado', 'sulut', 1.4959861, 124.8417447,
   '{"source":"Nominatim/OSM","osm_ref":"node/10547834078","operator":"Trans Manado (BTS)","corridors":["K1","K2"],"interchange":true}'::jsonb, TRUE),
  ('sulut:tm:tikala', 'TM-TKL', 'Halte Tikala', 'trans_manado', 'sulut', 1.4843908, 124.8466157,
   '{"source":"Nominatim/OSM","osm_ref":"node/1308724329","operator":"Trans Manado (BTS)","corridors":["K2"]}'::jsonb, TRUE),
  ('sulut:tm:walikota', 'TM-WLK', 'Halte Kantor Wali Kota Manado', 'trans_manado', 'sulut', 1.4843369, 124.8492319,
   '{"source":"Nominatim/OSM","osm_ref":"way/1115640887","operator":"Trans Manado (BTS)","corridors":["K2"]}'::jsonb, TRUE),
  ('sulut:tm:lippo-plaza', 'TM-LPP', 'Halte Lippo Plaza Kairagi', 'trans_manado', 'sulut', 1.5012002, 124.8917658,
   '{"source":"Nominatim/OSM","osm_ref":"way/478798867","operator":"Trans Manado (BTS)","corridors":["K2"]}'::jsonb, TRUE),
  ('sulut:tm:transmart', 'TM-TMR', 'Halte Transmart Kairagi', 'trans_manado', 'sulut', 1.5032886, 124.9005172,
   '{"source":"Nominatim/OSM","osm_ref":"node/13140283740","operator":"Trans Manado (BTS)","corridors":["K2"]}'::jsonb, TRUE),
  ('sulut:tm:kairagi', 'TM-KRG', 'Halte Kairagi', 'trans_manado', 'sulut', 1.5093273, 124.8905056,
   '{"source":"Nominatim/OSM","osm_ref":"node/1308674099","operator":"Trans Manado (BTS)","corridors":["K2"]}'::jsonb, TRUE),
  ('sulut:tm:bandara', 'TM-MDC', 'Halte Bandara Sam Ratulangi', 'trans_manado', 'sulut', 1.5420093, 124.9225639,
   '{"source":"Nominatim/OSM","osm_ref":"way/1311301594","operator":"Trans Manado (BTS)","corridors":["K2"]}'::jsonb, TRUE)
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
  ('sulut:tm:k1', 'TM-K1', 'Trans Manado K1 Terminal Malalayang–Terminal Kalimas', 'trans_manado', 'sulut', '#0369A1', 15, 10, TRUE),
  ('sulut:tm:k2', 'TM-K2', 'Trans Manado K2 Terminal Kalimas–Bandara Sam Ratulangi', 'trans_manado', 'sulut', '#0369A1', 15, 8, TRUE)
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
  SELECT id FROM routes WHERE external_id IN ('sulut:tm:k1', 'sulut:tm:k2')
);

WITH ordered(route_ext, direction_id, stop_ext, seq, minutes) AS (VALUES
  -- K1 dir 0: Terminal Malalayang -> Terminal Kalimas
  ('sulut:tm:k1', 0, 'sulut:tm:malalayang', 1,  0),
  ('sulut:tm:k1', 0, 'sulut:tm:mantos',     2, 12),
  ('sulut:tm:k1', 0, 'sulut:tm:kalimas',    3, 10),
  -- K1 dir 1: Terminal Kalimas -> Terminal Malalayang
  ('sulut:tm:k1', 1, 'sulut:tm:kalimas',    1,  0),
  ('sulut:tm:k1', 1, 'sulut:tm:mantos',     2, 10),
  ('sulut:tm:k1', 1, 'sulut:tm:malalayang', 3, 12),

  -- K2 dir 0: Terminal Kalimas -> Bandara Sam Ratulangi
  ('sulut:tm:k2', 0, 'sulut:tm:kalimas',     1,  0),
  ('sulut:tm:k2', 0, 'sulut:tm:tikala',      2,  6),
  ('sulut:tm:k2', 0, 'sulut:tm:walikota',    3,  3),
  ('sulut:tm:k2', 0, 'sulut:tm:lippo-plaza', 4, 15),
  ('sulut:tm:k2', 0, 'sulut:tm:transmart',   5,  5),
  ('sulut:tm:k2', 0, 'sulut:tm:kairagi',     6,  5),
  ('sulut:tm:k2', 0, 'sulut:tm:bandara',     7, 15),
  -- K2 dir 1: Bandara Sam Ratulangi -> Terminal Kalimas
  ('sulut:tm:k2', 1, 'sulut:tm:bandara',     1,  0),
  ('sulut:tm:k2', 1, 'sulut:tm:kairagi',     2, 15),
  ('sulut:tm:k2', 1, 'sulut:tm:transmart',   3,  5),
  ('sulut:tm:k2', 1, 'sulut:tm:lippo-plaza', 4,  5),
  ('sulut:tm:k2', 1, 'sulut:tm:walikota',    5, 15),
  ('sulut:tm:k2', 1, 'sulut:tm:tikala',      6,  3),
  ('sulut:tm:k2', 1, 'sulut:tm:kalimas',     7,  6)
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
SELECT id, 'all', 300, 1260, 15, TRUE, 'Kemenhub BTS / Trans Manado',
  NULL, DATE '2026-12-15',
  'Jam operasional 05:00–21:00 WITA; headway 14–15 mnt (estimasi). Tarif umum Rp6.000 non-tunai dengan integrasi koridor 90 menit.'
FROM routes WHERE external_id IN ('sulut:tm:k1', 'sulut:tm:k2')
ON CONFLICT (route_id, day_type, start_minute, end_minute) DO UPDATE SET
  headway_minutes = EXCLUDED.headway_minutes,
  is_assumed = EXCLUDED.is_assumed,
  notes = EXCLUDED.notes,
  verified_at = EXCLUDED.verified_at;

INSERT INTO fares (code, mode, region_code, service_name, scheme, base_fare_idr, step_fare_idr, max_fare_idr, valid_from, is_active, pricing_details, notes) VALUES
  ('SULUT-TRANS-MANADO', 'trans_manado', 'sulut', 'Trans Manado (Tarif Umum BTS)', 'flat',
   6000, 0, 6000, DATE '2026-12-15', TRUE,
   '{"estimated": false, "special_fare_idr": 2000, "integration_window_minutes": 90, "payment": "cashless"}'::jsonb,
   'Tarif umum resmi Trans Manado Rp6.000 non-tunai (e-money) dengan integrasi antarkoridor 90 menit. Tarif khusus Rp2.000 (pelajar/mahasiswa/lansia/disabilitas) tidak diterapkan otomatis.')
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
  ('sulut-trans-manado', 'trans_manado', 'sulut', 'Trans Manado K1 & K2 (subset simpul terverifikasi)', 'Kemenhub BTS / Nominatim OSM',
   'https://nominatim.openstreetmap.org/', 'ODbL 1.0', DATE '2026-12-15',
   '9 halte simpul terverifikasi OSM untuk koridor K1 (Malalayang–Kalimas) & K2 (Kalimas–Bandara Sam Ratulangi); tarif umum Rp6.000 + integrasi 90 mnt; jam 05:00–21:00 WITA (headway 15 mnt estimasi); tanpa route_shapes; DAMRI Bandara ditunda.',
   'data/sulut_transit_sources.md', 'partial')
ON CONFLICT (code) DO UPDATE SET
  service_label = EXCLUDED.service_label,
  source_name = EXCLUDED.source_name,
  coverage_notes = EXCLUDED.coverage_notes,
  verified_at = EXCLUDED.verified_at,
  status = EXCLUDED.status,
  updated_at = NOW();

COMMIT;

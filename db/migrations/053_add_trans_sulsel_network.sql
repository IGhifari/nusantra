-- Sulawesi Selatan: Bus Perkotaan Trans Sulsel (Pemprov Sulsel / Dishub Sulsel / DAMRI).
-- Phase 15.1B: moda ke-29 'trans_sulsel' (bus), 11 halte simpul terverifikasi Nominatim/OSM,
-- 4 koridor (K1, K2, K4, K5; 8 arah), transfer rel<->bus 0 m di Stasiun Mandai (K2 <-> KA Lontara),
-- tarif umum Rp4.600 (non-tunai; tarif khusus Rp2.000 tidak otomatis), jam 05:30–21:00 WITA (headway estimasi 15 mnt).
-- K3 tidak diaktifkan (status operasional belum terkonfirmasi). Tanpa route_shapes (Overpass tidak tersedia).
-- Idempoten: DO block CHECK + ON CONFLICT + DELETE route_stops per rute.

BEGIN;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='stops'::regclass
    AND conname='stops_mode_check' AND pg_get_constraintdef(oid) LIKE '%''trans_sulsel''%') THEN
    ALTER TABLE stops DROP CONSTRAINT IF EXISTS stops_mode_check;
    ALTER TABLE stops ADD CONSTRAINT stops_mode_check CHECK (mode IN ('krl', 'transjakarta', 'mrt', 'lrt', 'ka_lokal', 'mjt', 'krl_diy', 'ka_yia', 'trans_jogja', 'bus_bodetabek', 'whoosh', 'trans_cirebon', 'damri', 'tmb', 'trans_semarang', 'trans_jateng', 'batik_solo_trans', 'trans_banyumas', 'suroboyo_bus', 'trans_jatim', 'trans_metro_dewata', 'trans_sarbagita', 'kapal_feri', 'bus_antarkota', 'trans_metro_pekanbaru', 'ka_bandara', 'bacitra', 'trans_banjarbakula', 'trans_sulsel'));
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='routes'::regclass
    AND conname='routes_mode_check' AND pg_get_constraintdef(oid) LIKE '%''trans_sulsel''%') THEN
    ALTER TABLE routes DROP CONSTRAINT IF EXISTS routes_mode_check;
    ALTER TABLE routes ADD CONSTRAINT routes_mode_check CHECK (mode IN ('krl', 'transjakarta', 'mrt', 'lrt', 'ka_lokal', 'mjt', 'krl_diy', 'ka_yia', 'trans_jogja', 'bus_bodetabek', 'whoosh', 'trans_cirebon', 'damri', 'tmb', 'trans_semarang', 'trans_jateng', 'batik_solo_trans', 'trans_banyumas', 'suroboyo_bus', 'trans_jatim', 'trans_metro_dewata', 'trans_sarbagita', 'kapal_feri', 'bus_antarkota', 'trans_metro_pekanbaru', 'ka_bandara', 'bacitra', 'trans_banjarbakula', 'trans_sulsel'));
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='fares'::regclass
    AND conname='fares_mode_check' AND pg_get_constraintdef(oid) LIKE '%''trans_sulsel''%') THEN
    ALTER TABLE fares DROP CONSTRAINT IF EXISTS fares_mode_check;
    ALTER TABLE fares ADD CONSTRAINT fares_mode_check CHECK (mode IN ('krl', 'transjakarta', 'mrt', 'lrt', 'ka_lokal', 'mjt', 'krl_diy', 'ka_yia', 'trans_jogja', 'bus_bodetabek', 'whoosh', 'trans_cirebon', 'damri', 'tmb', 'trans_semarang', 'trans_jateng', 'batik_solo_trans', 'trans_banyumas', 'suroboyo_bus', 'trans_jatim', 'trans_metro_dewata', 'trans_sarbagita', 'kapal_feri', 'bus_antarkota', 'trans_metro_pekanbaru', 'ka_bandara', 'bacitra', 'trans_banjarbakula', 'trans_sulsel'));
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='data_sources'::regclass
    AND conname='data_sources_mode_check' AND pg_get_constraintdef(oid) LIKE '%''trans_sulsel''%') THEN
    ALTER TABLE data_sources DROP CONSTRAINT IF EXISTS data_sources_mode_check;
    ALTER TABLE data_sources ADD CONSTRAINT data_sources_mode_check CHECK (mode IN ('krl', 'transjakarta', 'mrt', 'lrt', 'ka_lokal', 'mjt', 'krl_diy', 'ka_yia', 'trans_jogja', 'bus_bodetabek', 'whoosh', 'trans_cirebon', 'damri', 'tmb', 'trans_semarang', 'trans_jateng', 'batik_solo_trans', 'trans_banyumas', 'suroboyo_bus', 'trans_jatim', 'trans_metro_dewata', 'trans_sarbagita', 'kapal_feri', 'bus_antarkota', 'trans_metro_pekanbaru', 'ka_bandara', 'bacitra', 'trans_banjarbakula', 'trans_sulsel', 'all'));
  END IF;
END $$;

INSERT INTO stops (external_id, code, name, mode, region_code, latitude, longitude, metadata, is_active) VALUES
  ('sulsel:ts:unhas-tamalanrea', 'TSS-UHT', 'Halte Unhas Tamalanrea', 'trans_sulsel', 'sulsel', -5.1325657, 119.4884552,
   '{"source":"Nominatim/OSM","osm_ref":"way/1507151796","operator":"Trans Sulsel","corridors":["K2","K5"]}'::jsonb, TRUE),
  ('sulsel:ts:rsau-dody', 'TSS-RSD', 'Halte RSAU dr. Dody Sardjoto', 'trans_sulsel', 'sulsel', -5.0721666, 119.5349186,
   '{"source":"Nominatim/OSM","osm_ref":"way/1574347047","operator":"Trans Sulsel","corridors":["K2"]}'::jsonb, TRUE),
  ('sulsel:ts:bandara-hasanuddin', 'TSS-BSH', 'Halte Bandara Sultan Hasanuddin', 'trans_sulsel', 'sulsel', -5.0699923, 119.5318364,
   '{"source":"Nominatim/OSM","osm_ref":"way/562407862","operator":"Trans Sulsel","corridors":["K2"]}'::jsonb, TRUE),
  ('sulsel:ts:mandai', 'TSS-MND', 'Halte Stasiun Mandai', 'trans_sulsel', 'sulsel', -5.0510200, 119.5281870,
   '{"source":"OSM API v0.6","osm_ref":"way/1203531897","operator":"Trans Sulsel","corridors":["K2"],"rail_transfer":"sulsel:ka:mandai"}'::jsonb, TRUE),
  ('sulsel:ts:panakkukang-square', 'TSS-PNK', 'Halte Panakkukang Square', 'trans_sulsel', 'sulsel', -5.1581476, 119.4484867,
   '{"source":"Nominatim/OSM","osm_ref":"way/182347656","operator":"Trans Sulsel","corridors":["K1"]}'::jsonb, TRUE),
  ('sulsel:ts:mall-ratu-indah', 'TSS-MRI', 'Halte Mall Ratu Indah', 'trans_sulsel', 'sulsel', -5.1532849, 119.4173080,
   '{"source":"Nominatim/OSM","osm_ref":"way/193312320","operator":"Trans Sulsel","corridors":["K1"]}'::jsonb, TRUE),
  ('sulsel:ts:pantai-losari', 'TSS-LSR', 'Halte Pantai Losari', 'trans_sulsel', 'sulsel', -5.1433800, 119.4075647,
   '{"source":"Nominatim/OSM","osm_ref":"way/819177391","operator":"Trans Sulsel","corridors":["K1","K4"]}'::jsonb, TRUE),
  ('sulsel:ts:pelabuhan-galesong', 'TSS-GLS', 'Halte Pelabuhan Galesong', 'trans_sulsel', 'sulsel', -5.3241534, 119.3569816,
   '{"source":"Nominatim/OSM","osm_ref":"way/1316369704","operator":"Trans Sulsel","corridors":["K1"]}'::jsonb, TRUE),
  ('sulsel:ts:cappa-bungayya', 'TSS-CPB', 'Terminal Cappa Bungayya', 'trans_sulsel', 'sulsel', -5.2172496, 119.4465825,
   '{"source":"Nominatim/OSM","osm_ref":"way/343659651","operator":"Trans Sulsel","corridors":["K4"]}'::jsonb, TRUE),
  ('sulsel:ts:pelabuhan-soekarno-hatta', 'TSS-PSH', 'Halte Pelabuhan Soekarno-Hatta', 'trans_sulsel', 'sulsel', -5.1230786, 119.4090800,
   '{"source":"Nominatim/OSM","osm_ref":"node/14459997634","operator":"Trans Sulsel","corridors":["K4"]}'::jsonb, TRUE),
  ('sulsel:ts:unhas-teknik-gowa', 'TSS-UTG', 'Halte Unhas Teknik Gowa', 'trans_sulsel', 'sulsel', -5.2312292, 119.5011244,
   '{"source":"Nominatim/OSM","osm_ref":"way/106049932","operator":"Trans Sulsel","corridors":["K5"]}'::jsonb, TRUE)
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
  ('sulsel:ts:k1', 'TS-K1', 'Trans Sulsel K1 Panakkukang–Pelabuhan Galesong', 'trans_sulsel', 'sulsel', '#B45309', 15, 15, TRUE),
  ('sulsel:ts:k2', 'TS-K2', 'Trans Sulsel K2 Unhas–Bandara–Stasiun Mandai', 'trans_sulsel', 'sulsel', '#B45309', 15, 12, TRUE),
  ('sulsel:ts:k4', 'TS-K4', 'Trans Sulsel K4 Cappa Bungayya–Pelabuhan Soekarno-Hatta', 'trans_sulsel', 'sulsel', '#B45309', 15, 15, TRUE),
  ('sulsel:ts:k5', 'TS-K5', 'Trans Sulsel K5 Unhas Tamalanrea–Teknik Gowa', 'trans_sulsel', 'sulsel', '#B45309', 15, 25, TRUE)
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
  SELECT id FROM routes WHERE external_id IN (
    'sulsel:ts:k1', 'sulsel:ts:k2', 'sulsel:ts:k4', 'sulsel:ts:k5'
  )
);

WITH ordered(route_ext, direction_id, stop_ext, seq, minutes) AS (VALUES
  -- K1 dir 0: Panakkukang Square -> Pelabuhan Galesong
  ('sulsel:ts:k1', 0, 'sulsel:ts:panakkukang-square', 1,  0),
  ('sulsel:ts:k1', 0, 'sulsel:ts:mall-ratu-indah',    2, 12),
  ('sulsel:ts:k1', 0, 'sulsel:ts:pantai-losari',      3,  8),
  ('sulsel:ts:k1', 0, 'sulsel:ts:pelabuhan-galesong', 4, 45),
  -- K1 dir 1: Pelabuhan Galesong -> Panakkukang Square (tanpa Pantai Losari searah)
  ('sulsel:ts:k1', 1, 'sulsel:ts:pelabuhan-galesong', 1,  0),
  ('sulsel:ts:k1', 1, 'sulsel:ts:mall-ratu-indah',    2, 48),
  ('sulsel:ts:k1', 1, 'sulsel:ts:panakkukang-square', 3, 12),

  -- K2 dir 0: Unhas Tamalanrea -> Bandara Sultan Hasanuddin -> Stasiun Mandai
  ('sulsel:ts:k2', 0, 'sulsel:ts:unhas-tamalanrea',   1,  0),
  ('sulsel:ts:k2', 0, 'sulsel:ts:rsau-dody',          2, 20),
  ('sulsel:ts:k2', 0, 'sulsel:ts:bandara-hasanuddin', 3,  5),
  ('sulsel:ts:k2', 0, 'sulsel:ts:mandai',             4, 10),
  -- K2 dir 1: Stasiun Mandai -> Bandara Sultan Hasanuddin -> Unhas Tamalanrea
  ('sulsel:ts:k2', 1, 'sulsel:ts:mandai',             1,  0),
  ('sulsel:ts:k2', 1, 'sulsel:ts:bandara-hasanuddin', 2, 10),
  ('sulsel:ts:k2', 1, 'sulsel:ts:rsau-dody',          3,  5),
  ('sulsel:ts:k2', 1, 'sulsel:ts:unhas-tamalanrea',   4, 20),

  -- K4 dir 0: Terminal Cappa Bungayya -> Pelabuhan Soekarno-Hatta
  ('sulsel:ts:k4', 0, 'sulsel:ts:cappa-bungayya',           1,  0),
  ('sulsel:ts:k4', 0, 'sulsel:ts:pantai-losari',            2, 25),
  ('sulsel:ts:k4', 0, 'sulsel:ts:pelabuhan-soekarno-hatta', 3, 10),
  -- K4 dir 1: Pelabuhan Soekarno-Hatta -> Terminal Cappa Bungayya (jalur balik tidak melintasi Pantai Losari)
  ('sulsel:ts:k4', 1, 'sulsel:ts:pelabuhan-soekarno-hatta', 1,  0),
  ('sulsel:ts:k4', 1, 'sulsel:ts:cappa-bungayya',           2, 35),

  -- K5 dir 0: Unhas Tamalanrea -> Unhas Teknik Gowa
  ('sulsel:ts:k5', 0, 'sulsel:ts:unhas-tamalanrea',  1,  0),
  ('sulsel:ts:k5', 0, 'sulsel:ts:unhas-teknik-gowa', 2, 30),
  -- K5 dir 1: Unhas Teknik Gowa -> Unhas Tamalanrea
  ('sulsel:ts:k5', 1, 'sulsel:ts:unhas-teknik-gowa', 1,  0),
  ('sulsel:ts:k5', 1, 'sulsel:ts:unhas-tamalanrea',  2, 30)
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

-- Transfer rel<->bus terverifikasi di Stasiun Mandai (estimasi jalan kaki 80 m pelataran bus -> gedung stasiun, <= 450 m)
INSERT INTO transfers (from_stop_id, to_stop_id, walk_distance_m, walk_minutes, notes)
SELECT a.id, b.id, 80, 2, 'Transfer rel<->bus Trans Sulsel K2 <-> KA Lontara di pelataran Stasiun Mandai (estimasi 80 m pejalan kaki, <= 450 m)'
FROM stops a, stops b
WHERE (a.external_id = 'sulsel:ts:mandai' AND b.external_id = 'sulsel:ka:mandai')
   OR (a.external_id = 'sulsel:ka:mandai' AND b.external_id = 'sulsel:ts:mandai')
ON CONFLICT (from_stop_id, to_stop_id) DO UPDATE SET
  walk_distance_m = EXCLUDED.walk_distance_m,
  walk_minutes = EXCLUDED.walk_minutes,
  notes = EXCLUDED.notes;

INSERT INTO route_service_windows (route_id, day_type, start_minute, end_minute, headway_minutes, is_assumed, source_name, source_url, verified_at, notes)
SELECT id, 'all', 330, 1260, 15, TRUE, 'Dishub Sulsel / Trans Sulsel (Mamminasata)',
  NULL, DATE '2026-12-15',
  'Jam operasional 05:30–21:00 WITA; headway estimasi 15 mnt. Tarif umum Rp4.600 non-tunai (e-money/QRIS).'
FROM routes WHERE external_id IN ('sulsel:ts:k1', 'sulsel:ts:k2', 'sulsel:ts:k4', 'sulsel:ts:k5')
ON CONFLICT (route_id, day_type, start_minute, end_minute) DO UPDATE SET
  headway_minutes = EXCLUDED.headway_minutes,
  is_assumed = EXCLUDED.is_assumed,
  notes = EXCLUDED.notes,
  verified_at = EXCLUDED.verified_at;

INSERT INTO fares (code, mode, region_code, service_name, scheme, base_fare_idr, step_fare_idr, max_fare_idr, valid_from, is_active, pricing_details, notes) VALUES
  ('SULSEL-TRANS-SULSEL', 'trans_sulsel', 'sulsel', 'Trans Sulsel (Tarif Umum)', 'flat',
   4600, 0, 4600, DATE '2026-12-15', TRUE,
   '{"estimated": false, "special_fare_idr": 2000, "payment": "cashless"}'::jsonb,
   'Tarif umum resmi Trans Sulsel Rp4.600 non-tunai (e-money/QRIS). Tarif khusus Rp2.000 (pelajar/mahasiswa/lansia/disabilitas) memerlukan pendaftaran dan tidak diterapkan otomatis.')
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
  ('sulsel-trans-sulsel', 'trans_sulsel', 'sulsel', 'Trans Sulsel K1, K2, K4, K5 (subset simpul terverifikasi)', 'Dishub Sulsel / DAMRI / Nominatim OSM',
   'https://nominatim.openstreetmap.org/', 'ODbL 1.0', DATE '2026-12-15',
   '11 halte simpul terverifikasi OSM untuk koridor K1, K2, K4, K5; transfer rel<->bus 0 m di Stasiun Mandai; tarif umum Rp4.600; jam 05:30–21:00 WITA (headway estimasi 15 mnt); tanpa route_shapes; K3 ditunda.',
   'data/sulsel_urban_sources.md', 'partial')
ON CONFLICT (code) DO UPDATE SET
  service_label = EXCLUDED.service_label,
  source_name = EXCLUDED.source_name,
  coverage_notes = EXCLUDED.coverage_notes,
  verified_at = EXCLUDED.verified_at,
  status = EXCLUDED.status,
  updated_at = NOW();

COMMIT;

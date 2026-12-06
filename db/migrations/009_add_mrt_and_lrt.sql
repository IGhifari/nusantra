-- Migration 009: Expand transit modes to include MRT Jakarta and LRT (Jabodebek & Jakarta)
-- Idempotent: safe to run repeatedly on existing or fresh databases.
-- Sources verified 2026-12-03 (see data/mrt_lrt_sources.md):
--   - PT MRT Jakarta (jakartamrt.co.id), Pergub DKI Jakarta No. 34/2019
--   - PT KAI LRT Jabodebek (kai.id)
--   - PT LRT Jakarta Fase 1A + 1B aktif (lrtjakarta.co.id)
--   - Coordinates verified via OpenStreetMap Nominatim & Wikidata P625

BEGIN;

-- ---------------------------------------------------------------------------
-- 1. Expand mode CHECK constraints on stops, routes, and fares (idempotent:
--    never narrows a superset constraint added by later migrations e.g. 017)
-- ---------------------------------------------------------------------------
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'stops'::regclass
      AND conname = 'stops_mode_check'
      AND pg_get_constraintdef(oid) LIKE '%mrt%'
      AND pg_get_constraintdef(oid) LIKE '%lrt%'
  ) THEN
    ALTER TABLE stops DROP CONSTRAINT IF EXISTS stops_mode_check;
    ALTER TABLE stops
      ADD CONSTRAINT stops_mode_check CHECK (mode IN ('krl', 'transjakarta', 'mrt', 'lrt'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'routes'::regclass
      AND conname = 'routes_mode_check'
      AND pg_get_constraintdef(oid) LIKE '%mrt%'
      AND pg_get_constraintdef(oid) LIKE '%lrt%'
  ) THEN
    ALTER TABLE routes DROP CONSTRAINT IF EXISTS routes_mode_check;
    ALTER TABLE routes
      ADD CONSTRAINT routes_mode_check CHECK (mode IN ('krl', 'transjakarta', 'mrt', 'lrt'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'fares'::regclass
      AND conname = 'fares_mode_check'
      AND pg_get_constraintdef(oid) LIKE '%mrt%'
      AND pg_get_constraintdef(oid) LIKE '%lrt%'
  ) THEN
    ALTER TABLE fares DROP CONSTRAINT IF EXISTS fares_mode_check;
    ALTER TABLE fares
      ADD CONSTRAINT fares_mode_check CHECK (mode IN ('krl', 'transjakarta', 'mrt', 'lrt'));
  END IF;
END $$;

-- ---------------------------------------------------------------------------
-- 2. Insert / upsert MRT & LRT fare rules
-- ---------------------------------------------------------------------------
INSERT INTO fares (
  code, mode, service_name, scheme,
  base_fare_idr, base_distance_km, step_fare_idr, step_distance_km, max_fare_idr,
  active_hours, valid_from, valid_to, is_active, notes
)
VALUES
  (
    'MRT-REG', 'mrt', 'MRT Jakarta (Jalur Utara-Selatan)', 'distance',
    3000, 1.00, 1000, 1.20, 14000,
    '05:00-24:00', '2026-01-01', NULL, TRUE,
    'Pergub DKI Jakarta No. 34/2019 (Rp3.000-Rp14.000; matriks antar-stasiun resmi M01-M13 di fare.service)'
  ),
  (
    'LRT-JB-PEAK', 'lrt', 'LRT Jabodebek (Jam Sibuk)', 'distance',
    5000, 1.00, 700, 1.00, 20000,
    '06:00-09:00,16:00-20:00', '2026-01-01', NULL, TRUE,
    'Senin-Jumat 06.00-08.59 & 16.00-19.59 WIB: Rp5.000 km pertama + Rp700/km, maks Rp20.000'
  ),
  (
    'LRT-JB-OFFPEAK', 'lrt', 'LRT Jabodebek (Luar Jam Sibuk / Akhir Pekan)', 'distance',
    5000, 1.00, 700, 1.00, 10000,
    '00:00-24:00', '2026-01-01', NULL, TRUE,
    'Luar jam sibuk & akhir pekan/libur: Rp5.000 km pertama + Rp700/km, maks Rp10.000'
  ),
  (
    'LRT-JKT', 'lrt', 'LRT Jakarta', 'flat',
    5000, NULL, 0, NULL, 5000,
    '05:30-23:00', '2026-01-01', NULL, TRUE,
    'Tarif flat Rp5.000 seluruh lintasan Pegangsaan Dua - Manggarai'
  )
ON CONFLICT (code) DO UPDATE SET
  mode             = EXCLUDED.mode,
  service_name     = EXCLUDED.service_name,
  scheme           = EXCLUDED.scheme,
  base_fare_idr    = EXCLUDED.base_fare_idr,
  base_distance_km = EXCLUDED.base_distance_km,
  step_fare_idr    = EXCLUDED.step_fare_idr,
  step_distance_km = EXCLUDED.step_distance_km,
  max_fare_idr     = EXCLUDED.max_fare_idr,
  active_hours     = EXCLUDED.active_hours,
  valid_from       = EXCLUDED.valid_from,
  valid_to         = EXCLUDED.valid_to,
  is_active        = EXCLUDED.is_active,
  notes            = EXCLUDED.notes,
  updated_at       = NOW();

-- ---------------------------------------------------------------------------
-- 3. Insert / upsert MRT Jakarta, LRT Jabodebek, and LRT Jakarta routes
-- ---------------------------------------------------------------------------
INSERT INTO routes (
  external_id, code, name, mode, color_hex, avg_headway_minutes, avg_stop_minutes, is_active
)
VALUES
  (
    'mrt:north-south',
    'M',
    'MRT Jakarta (Lebak Bulus - Bundaran HI)',
    'mrt',
    '#0D9488',
    7.50,
    2.50,
    TRUE
  ),
  (
    'lrt:jabodebek-cibubur',
    'CB',
    'LRT Jabodebek Cibubur Line (Dukuh Atas - Harjamukti)',
    'lrt',
    '#EA580C',
    10.00,
    3.50,
    TRUE
  ),
  (
    'lrt:jabodebek-bekasi',
    'BK',
    'LRT Jabodebek Bekasi Line (Dukuh Atas - Jatimulya)',
    'lrt',
    '#7C3AED',
    10.00,
    3.30,
    TRUE
  ),
  (
    'lrt:jakarta-line',
    'LJ',
    'LRT Jakarta (Pegangsaan Dua - Manggarai)',
    'lrt',
    '#D97706',
    10.00,
    2.75,
    TRUE
  )
ON CONFLICT (external_id) DO UPDATE SET
  code                = EXCLUDED.code,
  name                = EXCLUDED.name,
  mode                = EXCLUDED.mode,
  color_hex           = EXCLUDED.color_hex,
  avg_headway_minutes = EXCLUDED.avg_headway_minutes,
  avg_stop_minutes    = EXCLUDED.avg_stop_minutes,
  is_active           = EXCLUDED.is_active,
  updated_at          = NOW();

-- ---------------------------------------------------------------------------
-- 4. Insert / upsert 40 verified MRT & LRT stations
--    (13 MRT Jakarta + 18 LRT Jabodebek + 9 active LRT Jakarta)
-- ---------------------------------------------------------------------------
INSERT INTO stops (external_id, code, name, mode, latitude, longitude, metadata, is_active)
VALUES
  -- MRT Jakarta North-South Line (13 stations, South -> North)
  ('mrt:M01', 'M01', 'Lebak Bulus Grab', 'mrt', -6.289300, 106.774600,
   '{"operator":"mrt_jakarta","line":"north_south","station_type":"elevated","source":"wikidata_Q61365057_osm","bus_transit":"TransJakarta Koridor 8 (Lebak Bulus)"}'::jsonb, TRUE),
  ('mrt:M02', 'M02', 'Fatmawati Indomaret', 'mrt', -6.292467, 106.792454,
   '{"operator":"mrt_jakarta","line":"north_south","station_type":"elevated","source":"osm_way_1298002487_wd_Q61365063"}'::jsonb, TRUE),
  ('mrt:M03', 'M03', 'Cipete Raya', 'mrt', -6.278342, 106.797326,
   '{"operator":"mrt_jakarta","line":"north_south","station_type":"elevated","source":"osm_way_1300045443_wd_Q61365099"}'::jsonb, TRUE),
  ('mrt:M04', 'M04', 'Haji Nawi', 'mrt', -6.266636, 106.797331,
   '{"operator":"mrt_jakarta","line":"north_south","station_type":"elevated","source":"osm_way_661773065_wd_Q61365102"}'::jsonb, TRUE),
  ('mrt:M05', 'M05', 'Blok A', 'mrt', -6.255733, 106.797149,
   '{"operator":"mrt_jakarta","line":"north_south","station_type":"elevated","source":"osm_way_1299089705_wd_Q61365108"}'::jsonb, TRUE),
  ('mrt:M06', 'M06', 'Blok M BCA', 'mrt', -6.244444, 106.798119,
   '{"operator":"mrt_jakarta","line":"north_south","station_type":"elevated","source":"osm_way_661773063_wd_Q61365118","bus_transit":"Terminal & Halte TJ Blok M, P11 Bogor-Blok M"}'::jsonb, TRUE),
  ('mrt:M07', 'M07', 'ASEAN', 'mrt', -6.238921, 106.798446,
   '{"operator":"mrt_jakarta","line":"north_south","station_type":"elevated","source":"osm_way_661773062_wd_Q61365133","bus_transit":"Halte CSW (Koridor 1, 13)"}'::jsonb, TRUE),
  ('mrt:M08', 'M08', 'Senayan Mastercard', 'mrt', -6.226691, 106.802470,
   '{"operator":"mrt_jakarta","line":"north_south","station_type":"underground","source":"wikidata_Q61365153","bus_transit":"Halte TJ Bundaran Senayan"}'::jsonb, TRUE),
  ('mrt:M09', 'M09', 'Istora Mandiri', 'mrt', -6.222955, 106.807368,
   '{"operator":"mrt_jakarta","line":"north_south","station_type":"underground","source":"wikidata_Q61365156","bus_transit":"Halte TJ Polda Metro Jaya / Senayan Bank DKI"}'::jsonb, TRUE),
  ('mrt:M10', 'M10', 'Bendungan Hilir', 'mrt', -6.215446, 106.817319,
   '{"operator":"mrt_jakarta","line":"north_south","station_type":"underground","source":"wikidata_Q61365164","bus_transit":"Halte TJ Karet / Bendungan Hilir"}'::jsonb, TRUE),
  ('mrt:M11', 'M11', 'Setiabudi Astra', 'mrt', -6.209930, 106.821517,
   '{"operator":"mrt_jakarta","line":"north_south","station_type":"underground","source":"wikidata_Q61365174"}'::jsonb, TRUE),
  ('mrt:M12', 'M12', 'Dukuh Atas BNI', 'mrt', -6.200950, 106.822809,
   '{"operator":"mrt_jakarta","line":"north_south","station_type":"underground","source":"wikidata_Q61365190","bus_transit":"KRL Sudirman, KA Bandara BNI City, LRT Jabodebek Dukuh Atas, TJ Dukuh Atas"}'::jsonb, TRUE),
  ('mrt:M13', 'M13', 'Bundaran HI Bank DKI', 'mrt', -6.193409, 106.822858,
   '{"operator":"mrt_jakarta","line":"north_south","station_type":"underground","source":"wikidata_Q52906919","bus_transit":"Halte TJ Bundaran HI Astra (Koridor 1)"}'::jsonb, TRUE),

  -- LRT Jabodebek shared trunk (Dukuh Atas - Cawang, 8 stations)
  ('lrt:JB01', 'JB01', 'LRT Dukuh Atas', 'lrt', -6.204855, 106.825633,
   '{"operator":"lrt_jabodebek","line":"jabodebek_trunk","lines":["cibubur","bekasi"],"distance_source":"postgis_estimated","source":"osm_way_1068919545_wd_Q19740981","bus_transit":"JPM Dukuh Atas (MRT Dukuh Atas BNI, KRL Sudirman, KA Bandara BNI City, TJ Galunggung)"}'::jsonb, TRUE),
  ('lrt:JB02', 'JB02', 'LRT Setiabudi', 'lrt', -6.209264, 106.830213,
   '{"operator":"lrt_jabodebek","line":"jabodebek_trunk","lines":["cibubur","bekasi"],"distance_source":"postgis_estimated","source":"osm_way_1238740849_wd_Q21177475","bus_transit":"Halte TJ Setiabudi (Koridor 6)"}'::jsonb, TRUE),
  ('lrt:JB03', 'JB03', 'LRT Rasuna Said', 'lrt', -6.221672, 106.832264,
   '{"operator":"lrt_jabodebek","line":"jabodebek_trunk","lines":["cibubur","bekasi"],"distance_source":"postgis_estimated","source":"osm_way_1239624793_wd_Q25580740","bus_transit":"Halte TJ Rasuna Said (Koridor 6)"}'::jsonb, TRUE),
  ('lrt:JB04', 'JB04', 'LRT Kuningan', 'lrt', -6.228851, 106.833219,
   '{"operator":"lrt_jabodebek","line":"jabodebek_trunk","lines":["cibubur","bekasi"],"distance_source":"postgis_estimated","source":"osm_way_1240891731_wd_Q10166373","bus_transit":"Halte TJ Departemen Kesehatan / Kuningan (Koridor 6)"}'::jsonb, TRUE),
  ('lrt:JB05', 'JB05', 'LRT Pancoran', 'lrt', -6.242135, 106.838501,
   '{"operator":"lrt_jabodebek","line":"jabodebek_trunk","lines":["cibubur","bekasi"],"distance_source":"postgis_estimated","source":"osm_way_1280081139_wd_Q10166185","bus_transit":"Halte TJ Pancoran (Koridor 9)"}'::jsonb, TRUE),
  ('lrt:JB06', 'JB06', 'LRT Cikoko', 'lrt', -6.243481, 106.857066,
   '{"operator":"lrt_jabodebek","line":"jabodebek_trunk","lines":["cibubur","bekasi"],"distance_source":"postgis_estimated","source":"osm_way_1225528651_wd_Q10166205","bus_transit":"KRL Cawang (Skybridge), Halte TJ Cikoko (Koridor 9)"}'::jsonb, TRUE),
  ('lrt:JB07', 'JB07', 'LRT Ciliwung', 'lrt', -6.243477, 106.864131,
   '{"operator":"lrt_jabodebek","line":"jabodebek_trunk","lines":["cibubur","bekasi"],"distance_source":"postgis_estimated","source":"wikidata_Q10166356_osm_way_1553689678","bus_transit":"Halte TJ Ciliwung (Koridor 9)"}'::jsonb, TRUE),
  ('lrt:JB08', 'JB08', 'LRT Cawang', 'lrt', -6.246225, 106.872386,
   '{"operator":"lrt_jabodebek","line":"jabodebek_trunk","lines":["cibubur","bekasi"],"distance_source":"postgis_estimated","source":"wikidata_Q19726745_osm_way_1559031641","bus_transit":"Hub Transit Cibubur <-> Bekasi Line, Halte TJ Cawang Sentral"}'::jsonb, TRUE),

  -- LRT Jabodebek Cibubur Branch (4 stations)
  ('lrt:CB09', 'CB09', 'LRT TMII', 'lrt', -6.292874, 106.880535,
   '{"operator":"lrt_jabodebek","line":"cibubur","distance_source":"postgis_estimated","source":"wikidata_Q19726721"}'::jsonb, TRUE),
  ('lrt:CB10', 'CB10', 'LRT Kampung Rambutan', 'lrt', -6.309472, 106.884376,
   '{"operator":"lrt_jabodebek","line":"cibubur","distance_source":"postgis_estimated","source":"osm_way_1245254075_wd_Q19752040","bus_transit":"Terminal & Halte TJ Kampung Rambutan (Koridor 7)"}'::jsonb, TRUE),
  ('lrt:CB11', 'CB11', 'LRT Ciracas', 'lrt', -6.323826, 106.886606,
   '{"operator":"lrt_jabodebek","line":"cibubur","distance_source":"postgis_estimated","source":"wikidata_Q19726743"}'::jsonb, TRUE),
  ('lrt:CB12', 'CB12', 'LRT Harjamukti', 'lrt', -6.373610, 106.895618,
   '{"operator":"lrt_jabodebek","line":"cibubur","distance_source":"postgis_estimated","source":"osm_way_1186364778_wd_Q28163959","bus_transit":"Cibubur Junction (TransJabodetabek P11)"}'::jsonb, TRUE),

  -- LRT Jabodebek Bekasi Branch (6 stations)
  ('lrt:BK09', 'BK09', 'LRT Halim', 'lrt', -6.245837, 106.887112,
   '{"operator":"lrt_jabodebek","line":"bekasi","distance_source":"postgis_estimated","source":"osm_way_1062618121_wd_Q111590566","bus_transit":"Stasiun Kereta Cepat Whoosh Halim, TJ 7W"}'::jsonb, TRUE),
  ('lrt:BK10', 'BK10', 'LRT Jati Bening Baru', 'lrt', -6.257775, 106.927679,
   '{"operator":"lrt_jabodebek","line":"bekasi","distance_source":"postgis_estimated","source":"wikidata_Q33020703"}'::jsonb, TRUE),
  ('lrt:BK11', 'BK11', 'LRT Cikunir 1', 'lrt', -6.256570, 106.951866,
   '{"operator":"lrt_jabodebek","line":"bekasi","distance_source":"postgis_estimated","source":"osm_way_1219664082_wd_Q33022012"}'::jsonb, TRUE),
  ('lrt:BK12', 'BK12', 'LRT Cikunir 2', 'lrt', -6.254725, 106.963049,
   '{"operator":"lrt_jabodebek","line":"bekasi","distance_source":"postgis_estimated","source":"osm_way_1219664085_wd_Q33022543"}'::jsonb, TRUE),
  ('lrt:BK13', 'BK13', 'LRT Bekasi Barat', 'lrt', -6.252926, 106.990076,
   '{"operator":"lrt_jabodebek","line":"bekasi","distance_source":"postgis_estimated","source":"wikidata_Q33022844_osm_node_12646523970"}'::jsonb, TRUE),
  ('lrt:BK14', 'BK14', 'LRT Jatimulya', 'lrt', -6.263952, 107.021432,
   '{"operator":"lrt_jabodebek","line":"bekasi","distance_source":"postgis_estimated","source":"wikidata_Q19741279_osm_node_12594368782"}'::jsonb, TRUE),

  -- LRT Jakarta Fase 1A + 1B aktif per 3 Des 2026 (9 stations; Matraman & Proklamasi pass-through sementara)
  ('lrt:LJ01', 'LJ01', 'LRT Pegangsaan Dua', 'lrt', -6.157589, 106.914076,
   '{"operator":"lrt_jakarta","line":"lrt_jakarta","phase":"1A","source":"wikidata_Q8708716_osm_node_11656000858"}'::jsonb, TRUE),
  ('lrt:LJ02', 'LJ02', 'LRT Boulevard Utara', 'lrt', -6.159414, 106.906005,
   '{"operator":"lrt_jakarta","line":"lrt_jakarta","phase":"1A","source":"wikidata_Q65760424_osm_node_11656000867"}'::jsonb, TRUE),
  ('lrt:LJ03', 'LJ03', 'LRT Boulevard Selatan', 'lrt', -6.168990, 106.899996,
   '{"operator":"lrt_jakarta","line":"lrt_jakarta","phase":"1A","source":"wikidata_Q9970006_osm_node_13997509732"}'::jsonb, TRUE),
  ('lrt:LJ04', 'LJ04', 'LRT Pulomas', 'lrt', -6.177310, 106.893393,
   '{"operator":"lrt_jakarta","line":"lrt_jakarta","phase":"1A","source":"osm_node_5984702928_way_1214332415"}'::jsonb, TRUE),
  ('lrt:LJ05', 'LJ05', 'LRT Equestrian', 'lrt', -6.184059, 106.891269,
   '{"operator":"lrt_jakarta","line":"lrt_jakarta","phase":"1A","source":"wikidata_Q25329601_osm_node_13374321650"}'::jsonb, TRUE),
  ('lrt:LJ06', 'LJ06', 'LRT Velodrome', 'lrt', -6.192581, 106.891210,
   '{"operator":"lrt_jakarta","line":"lrt_jakarta","phase":"1A","source":"wikidata_Q20462389_osm_way_722391078","bus_transit":"Skybridge Halte TJ Pemuda Rawamangun (Koridor 4)"}'::jsonb, TRUE),
  ('lrt:LJ07', 'LJ07', 'LRT Rawamangun', 'lrt', -6.193151, 106.882571,
   '{"operator":"lrt_jakarta","line":"lrt_jakarta","phase":"1B","source":"osm_way_1350021871_wd_Q20579482","bus_transit":"Halte TJ Kayu Jati (Koridor 4)"}'::jsonb, TRUE),
  ('lrt:LJ08', 'LJ08', 'LRT Pramuka', 'lrt', -6.192024, 106.870633,
   '{"operator":"lrt_jakarta","line":"lrt_jakarta","phase":"1B","source":"wikidata_Q97241234","bus_transit":"Halte TJ Simpang Pramuka / Pemuda Pramuka (Koridor 4, 10)"}'::jsonb, TRUE),
  ('lrt:LJ11', 'LJ11', 'LRT Manggarai', 'lrt', -6.208628, 106.845620,
   '{"operator":"lrt_jakarta","line":"lrt_jakarta","phase":"1B","source":"osm_way_1552235513","bus_transit":"Stasiun KRL & KA Bandara Manggarai, Halte TJ Manggarai (Koridor 4)","notes":"Terminus Fase 1B; Stasiun Matraman & Proklamasi sementara dilewati langsung per Des 2026"}'::jsonb, TRUE)
ON CONFLICT (external_id) DO UPDATE SET
  code       = EXCLUDED.code,
  name       = EXCLUDED.name,
  mode       = EXCLUDED.mode,
  latitude   = EXCLUDED.latitude,
  longitude  = EXCLUDED.longitude,
  metadata   = EXCLUDED.metadata,
  is_active  = EXCLUDED.is_active,
  updated_at = NOW();

-- ---------------------------------------------------------------------------
-- 5. Populate route_stops idempotently for all 4 routes (directions 0 & 1)
-- ---------------------------------------------------------------------------
DELETE FROM route_stops
WHERE route_id IN (
  SELECT id FROM routes
  WHERE external_id IN (
    'mrt:north-south',
    'lrt:jabodebek-cibubur',
    'lrt:jabodebek-bekasi',
    'lrt:jakarta-line'
  )
);

-- 5A. MRT Jakarta (North-South Line: 13 stations, ~30 min total)
WITH seq_defs(seq, ext_id, mins_fwd) AS (
  VALUES
    ( 1, 'mrt:M01', 0.0),
    ( 2, 'mrt:M02', 3.0),
    ( 3, 'mrt:M03', 3.0),
    ( 4, 'mrt:M04', 2.5),
    ( 5, 'mrt:M05', 2.5),
    ( 6, 'mrt:M06', 2.5),
    ( 7, 'mrt:M07', 2.0),
    ( 8, 'mrt:M08', 3.0),
    ( 9, 'mrt:M09', 2.0),
    (10, 'mrt:M10', 2.5),
    (11, 'mrt:M11', 2.0),
    (12, 'mrt:M12', 2.5),
    (13, 'mrt:M13', 2.5)
),
fwd_pts AS (
  SELECT d.seq, s.id AS stop_id, s.geom, d.mins_fwd
  FROM seq_defs d
  JOIN stops s ON s.external_id = d.ext_id
),
fwd_dist AS (
  SELECT
    seq, stop_id, mins_fwd,
    ROUND(COALESCE(ST_Distance(geom, LAG(geom) OVER (ORDER BY seq)) / 1000.0, 0)::numeric, 2) AS dist_prev
  FROM fwd_pts
),
rev_pts AS (
  SELECT
    (14 - d.seq) AS seq,
    s.id AS stop_id,
    s.geom,
    COALESCE(LEAD(d.mins_fwd) OVER (ORDER BY d.seq), 0.0) AS mins_rev
  FROM seq_defs d
  JOIN stops s ON s.external_id = d.ext_id
),
rev_dist AS (
  SELECT
    seq, stop_id, mins_rev,
    ROUND(COALESCE(ST_Distance(geom, LAG(geom) OVER (ORDER BY seq)) / 1000.0, 0)::numeric, 2) AS dist_prev
  FROM rev_pts
)
INSERT INTO route_stops (
  route_id, stop_id, direction_id, stop_sequence,
  distance_from_prev_km, cumulative_distance_km, est_minutes_from_prev
)
SELECT
  (SELECT id FROM routes WHERE external_id = 'mrt:north-south'),
  stop_id, 0, seq,
  dist_prev,
  ROUND(SUM(dist_prev) OVER (ORDER BY seq)::numeric, 2),
  mins_fwd
FROM fwd_dist
UNION ALL
SELECT
  (SELECT id FROM routes WHERE external_id = 'mrt:north-south'),
  stop_id, 1, seq,
  dist_prev,
  ROUND(SUM(dist_prev) OVER (ORDER BY seq)::numeric, 2),
  mins_rev
FROM rev_dist;

-- 5B. LRT Jabodebek Cibubur Line (12 stations, ~39 min total)
WITH seq_defs(seq, ext_id, mins_fwd) AS (
  VALUES
    ( 1, 'lrt:JB01', 0.0),
    ( 2, 'lrt:JB02', 2.0),
    ( 3, 'lrt:JB03', 3.0),
    ( 4, 'lrt:JB04', 2.0),
    ( 5, 'lrt:JB05', 3.0),
    ( 6, 'lrt:JB06', 3.5),
    ( 7, 'lrt:JB07', 2.0),
    ( 8, 'lrt:JB08', 2.5),
    ( 9, 'lrt:CB09', 7.5),
    (10, 'lrt:CB10', 3.5),
    (11, 'lrt:CB11', 3.0),
    (12, 'lrt:CB12', 7.0)
),
fwd_pts AS (
  SELECT d.seq, s.id AS stop_id, s.geom, d.mins_fwd
  FROM seq_defs d
  JOIN stops s ON s.external_id = d.ext_id
),
fwd_dist AS (
  SELECT
    seq, stop_id, mins_fwd,
    ROUND(COALESCE(ST_Distance(geom, LAG(geom) OVER (ORDER BY seq)) / 1000.0, 0)::numeric, 2) AS dist_prev
  FROM fwd_pts
),
rev_pts AS (
  SELECT
    (13 - d.seq) AS seq,
    s.id AS stop_id,
    s.geom,
    COALESCE(LEAD(d.mins_fwd) OVER (ORDER BY d.seq), 0.0) AS mins_rev
  FROM seq_defs d
  JOIN stops s ON s.external_id = d.ext_id
),
rev_dist AS (
  SELECT
    seq, stop_id, mins_rev,
    ROUND(COALESCE(ST_Distance(geom, LAG(geom) OVER (ORDER BY seq)) / 1000.0, 0)::numeric, 2) AS dist_prev
  FROM rev_pts
)
INSERT INTO route_stops (
  route_id, stop_id, direction_id, stop_sequence,
  distance_from_prev_km, cumulative_distance_km, est_minutes_from_prev
)
SELECT
  (SELECT id FROM routes WHERE external_id = 'lrt:jabodebek-cibubur'),
  stop_id, 0, seq,
  dist_prev,
  ROUND(SUM(dist_prev) OVER (ORDER BY seq)::numeric, 2),
  mins_fwd
FROM fwd_dist
UNION ALL
SELECT
  (SELECT id FROM routes WHERE external_id = 'lrt:jabodebek-cibubur'),
  stop_id, 1, seq,
  dist_prev,
  ROUND(SUM(dist_prev) OVER (ORDER BY seq)::numeric, 2),
  mins_rev
FROM rev_dist;

-- 5C. LRT Jabodebek Bekasi Line (14 stations, ~43 min total)
WITH seq_defs(seq, ext_id, mins_fwd) AS (
  VALUES
    ( 1, 'lrt:JB01', 0.0),
    ( 2, 'lrt:JB02', 2.0),
    ( 3, 'lrt:JB03', 3.0),
    ( 4, 'lrt:JB04', 2.0),
    ( 5, 'lrt:JB05', 3.0),
    ( 6, 'lrt:JB06', 3.5),
    ( 7, 'lrt:JB07', 2.0),
    ( 8, 'lrt:JB08', 2.5),
    ( 9, 'lrt:BK09', 3.0),
    (10, 'lrt:BK10', 6.5),
    (11, 'lrt:BK11', 4.0),
    (12, 'lrt:BK12', 2.5),
    (13, 'lrt:BK13', 4.0),
    (14, 'lrt:BK14', 5.0)
),
fwd_pts AS (
  SELECT d.seq, s.id AS stop_id, s.geom, d.mins_fwd
  FROM seq_defs d
  JOIN stops s ON s.external_id = d.ext_id
),
fwd_dist AS (
  SELECT
    seq, stop_id, mins_fwd,
    ROUND(COALESCE(ST_Distance(geom, LAG(geom) OVER (ORDER BY seq)) / 1000.0, 0)::numeric, 2) AS dist_prev
  FROM fwd_pts
),
rev_pts AS (
  SELECT
    (15 - d.seq) AS seq,
    s.id AS stop_id,
    s.geom,
    COALESCE(LEAD(d.mins_fwd) OVER (ORDER BY d.seq), 0.0) AS mins_rev
  FROM seq_defs d
  JOIN stops s ON s.external_id = d.ext_id
),
rev_dist AS (
  SELECT
    seq, stop_id, mins_rev,
    ROUND(COALESCE(ST_Distance(geom, LAG(geom) OVER (ORDER BY seq)) / 1000.0, 0)::numeric, 2) AS dist_prev
  FROM rev_pts
)
INSERT INTO route_stops (
  route_id, stop_id, direction_id, stop_sequence,
  distance_from_prev_km, cumulative_distance_km, est_minutes_from_prev
)
SELECT
  (SELECT id FROM routes WHERE external_id = 'lrt:jabodebek-bekasi'),
  stop_id, 0, seq,
  dist_prev,
  ROUND(SUM(dist_prev) OVER (ORDER BY seq)::numeric, 2),
  mins_fwd
FROM fwd_dist
UNION ALL
SELECT
  (SELECT id FROM routes WHERE external_id = 'lrt:jabodebek-bekasi'),
  stop_id, 1, seq,
  dist_prev,
  ROUND(SUM(dist_prev) OVER (ORDER BY seq)::numeric, 2),
  mins_rev
FROM rev_dist;

-- 5D. LRT Jakarta Line (9 active stopping stations per Dec 2026, ~22 min total)
WITH seq_defs(seq, ext_id, mins_fwd) AS (
  VALUES
    (1, 'lrt:LJ01', 0.0),
    (2, 'lrt:LJ02', 2.5),
    (3, 'lrt:LJ03', 3.0),
    (4, 'lrt:LJ04', 2.5),
    (5, 'lrt:LJ05', 2.5),
    (6, 'lrt:LJ06', 2.5),
    (7, 'lrt:LJ07', 2.0),
    (8, 'lrt:LJ08', 2.5),
    (9, 'lrt:LJ11', 4.5)
),
fwd_pts AS (
  SELECT d.seq, s.id AS stop_id, s.geom, d.mins_fwd
  FROM seq_defs d
  JOIN stops s ON s.external_id = d.ext_id
),
fwd_dist AS (
  SELECT
    seq, stop_id, mins_fwd,
    ROUND(COALESCE(ST_Distance(geom, LAG(geom) OVER (ORDER BY seq)) / 1000.0, 0)::numeric, 2) AS dist_prev
  FROM fwd_pts
),
rev_pts AS (
  SELECT
    (10 - d.seq) AS seq,
    s.id AS stop_id,
    s.geom,
    COALESCE(LEAD(d.mins_fwd) OVER (ORDER BY d.seq), 0.0) AS mins_rev
  FROM seq_defs d
  JOIN stops s ON s.external_id = d.ext_id
),
rev_dist AS (
  SELECT
    seq, stop_id, mins_rev,
    ROUND(COALESCE(ST_Distance(geom, LAG(geom) OVER (ORDER BY seq)) / 1000.0, 0)::numeric, 2) AS dist_prev
  FROM rev_pts
)
INSERT INTO route_stops (
  route_id, stop_id, direction_id, stop_sequence,
  distance_from_prev_km, cumulative_distance_km, est_minutes_from_prev
)
SELECT
  (SELECT id FROM routes WHERE external_id = 'lrt:jakarta-line'),
  stop_id, 0, seq,
  dist_prev,
  ROUND(SUM(dist_prev) OVER (ORDER BY seq)::numeric, 2),
  mins_fwd
FROM fwd_dist
UNION ALL
SELECT
  (SELECT id FROM routes WHERE external_id = 'lrt:jakarta-line'),
  stop_id, 1, seq,
  dist_prev,
  ROUND(SUM(dist_prev) OVER (ORDER BY seq)::numeric, 2),
  mins_rev
FROM rev_dist;

-- ---------------------------------------------------------------------------
-- 6. Intermodal walking transfers for MRT & LRT stops
--    (a) Auto PostGIS <= 450 m to any active stop of a different mode
--    (b) Explicit official integrated interchange walkways (> 450 m):
--        - JPM Dukuh Atas: MRT Dukuh Atas BNI <-> LRT Jabodebek Dukuh Atas (~535 m)
--        - Kawasan Integrasi Manggarai: LRT Jakarta Manggarai <-> KRL Manggarai (~507 m)
-- ---------------------------------------------------------------------------
INSERT INTO transfers (from_stop_id, to_stop_id, walk_distance_m, walk_minutes, is_bidirectional, notes)
SELECT
  a.id AS from_stop_id,
  b.id AS to_stop_id,
  GREATEST(20, ROUND(ST_Distance(a.geom, b.geom))::int) AS walk_distance_m,
  GREATEST(1.0, ROUND((ST_Distance(a.geom, b.geom) / 75.0)::numeric, 1)) AS walk_minutes,
  TRUE AS is_bidirectional,
  'Transfer jalan kaki ' || UPPER(a.mode) || ' ' || a.name || ' <-> ' || UPPER(b.mode) || ' ' || b.name
FROM stops a
JOIN stops b
  ON a.mode IN ('mrt', 'lrt')
 AND b.is_active = TRUE
 AND a.is_active = TRUE
 AND a.id <> b.id
 AND a.mode <> b.mode
 AND (
   b.mode IN ('krl', 'transjakarta')
   OR (a.mode = 'mrt' AND b.mode = 'lrt')
 )
 AND ST_DWithin(a.geom, b.geom, 450)
ON CONFLICT (from_stop_id, to_stop_id) DO UPDATE SET
  walk_distance_m  = EXCLUDED.walk_distance_m,
  walk_minutes     = EXCLUDED.walk_minutes,
  is_bidirectional = EXCLUDED.is_bidirectional,
  notes            = EXCLUDED.notes;

-- Explicit official skybridge / hub interchanges slightly over 450 m
INSERT INTO transfers (from_stop_id, to_stop_id, walk_distance_m, walk_minutes, is_bidirectional, notes)
SELECT
  a.id,
  b.id,
  ROUND(ST_Distance(a.geom, b.geom))::int,
  GREATEST(1.0, ROUND((ST_Distance(a.geom, b.geom) / 75.0)::numeric, 1)),
  TRUE,
  x.note
FROM (
  VALUES
    ('mrt:M12', 'lrt:JB01', 'JPM Dukuh Atas: MRT Dukuh Atas BNI <-> LRT Jabodebek Dukuh Atas'),
    ('lrt:LJ11', 'krl:B09', 'Kawasan Integrasi Manggarai: LRT Jakarta Manggarai <-> KRL Manggarai')
) AS x(ext_a, ext_b, note)
JOIN stops a ON a.external_id = x.ext_a
JOIN stops b ON b.external_id = x.ext_b
ON CONFLICT (from_stop_id, to_stop_id) DO UPDATE SET
  walk_distance_m  = EXCLUDED.walk_distance_m,
  walk_minutes     = EXCLUDED.walk_minutes,
  is_bidirectional = EXCLUDED.is_bidirectional,
  notes            = EXCLUDED.notes;

COMMIT;

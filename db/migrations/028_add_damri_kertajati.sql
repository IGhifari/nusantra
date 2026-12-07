-- Migration 028: Paket C Jawa Barat — DAMRI Bandara Kertajati (BIJB, Majalengka)
--   - Expands mode CHECK constraints across stops, routes, fares, data_sources to add 'damri'
--   - 5 OSM-verified hub stops (region_code='bandung_raya', mode='damri'):
--       DM01 Bandara Kertajati (BIJB) (way/502226819),
--       DM02 Terminal Leuwipanjang Bandung (way/321073551),
--       DM03 Terminal Harjamukti Cirebon (way/1424968834),
--       DM04 Terminal Kertawangunan Kuningan (node/1847844723),
--       DM05 Terminal Sindang Indramayu (way/234844853)
--   - 4 bidirectional routes (03:00-21:00 WIB, ~60m estimated headway, fare_estimated=true):
--       DM-BDG (Rp80.000, ~80m via Tol Cisumdawu),
--       DM-CRB (Rp80.000, ~60m),
--       DM-KNG (Rp100.000, ~90m),
--       DM-IDM (Rp60.000, ~75m)
--   - Verified walking transfers <= 450m only (DM02 <-> MJT Leuwipanjang 108m/162m; DM03 <-> TC-K2 Harjamukti 85m;
--     no artificial transfers for Kuningan/Indramayu/BIJB)
-- Idempotent: safe to run multiple times via db/scripts/migrate.mjs and db/scripts/load-all.sh.
-- Sources verified 2026-12-07 (see data/damri_kertajati_sources.md):
--   - Coordinates: OpenStreetMap Overpass / Nominatim (ODbL 1.0)
--   - Fares & operations: Perum DAMRI (DAMRI Apps) & BIJB Kertajati

BEGIN;

-- ---------------------------------------------------------------------------
-- 1. Expand mode CHECK constraints (idempotent; forward-compatible guard)
-- ---------------------------------------------------------------------------
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'stops'::regclass
      AND conname = 'stops_mode_check'
      AND pg_get_constraintdef(oid) LIKE '%damri%'
  ) THEN
    ALTER TABLE stops DROP CONSTRAINT IF EXISTS stops_mode_check;
    ALTER TABLE stops
      ADD CONSTRAINT stops_mode_check
      CHECK (mode IN ('krl', 'transjakarta', 'mrt', 'lrt', 'ka_lokal', 'mjt', 'krl_diy', 'ka_yia', 'trans_jogja', 'bus_bodetabek', 'whoosh', 'trans_cirebon', 'damri'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'routes'::regclass
      AND conname = 'routes_mode_check'
      AND pg_get_constraintdef(oid) LIKE '%damri%'
  ) THEN
    ALTER TABLE routes DROP CONSTRAINT IF EXISTS routes_mode_check;
    ALTER TABLE routes
      ADD CONSTRAINT routes_mode_check
      CHECK (mode IN ('krl', 'transjakarta', 'mrt', 'lrt', 'ka_lokal', 'mjt', 'krl_diy', 'ka_yia', 'trans_jogja', 'bus_bodetabek', 'whoosh', 'trans_cirebon', 'damri'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'fares'::regclass
      AND conname = 'fares_mode_check'
      AND pg_get_constraintdef(oid) LIKE '%damri%'
  ) THEN
    ALTER TABLE fares DROP CONSTRAINT IF EXISTS fares_mode_check;
    ALTER TABLE fares
      ADD CONSTRAINT fares_mode_check
      CHECK (mode IN ('krl', 'transjakarta', 'mrt', 'lrt', 'ka_lokal', 'mjt', 'krl_diy', 'ka_yia', 'trans_jogja', 'bus_bodetabek', 'whoosh', 'trans_cirebon', 'damri'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'data_sources'::regclass
      AND conname = 'data_sources_mode_check'
      AND pg_get_constraintdef(oid) LIKE '%damri%'
  ) THEN
    ALTER TABLE data_sources DROP CONSTRAINT IF EXISTS data_sources_mode_check;
    ALTER TABLE data_sources
      ADD CONSTRAINT data_sources_mode_check
      CHECK (mode IN ('krl', 'transjakarta', 'mrt', 'lrt', 'ka_lokal', 'mjt', 'krl_diy', 'ka_yia', 'trans_jogja', 'bus_bodetabek', 'whoosh', 'trans_cirebon', 'damri', 'all'));
  END IF;
END $$;

-- ---------------------------------------------------------------------------
-- 2. Fares: JBR-DAMRI-BDG, JBR-DAMRI-CRB, JBR-DAMRI-KNG, JBR-DAMRI-IDM
-- ---------------------------------------------------------------------------
INSERT INTO fares (
  code, mode, region_code, service_name, scheme,
  base_fare_idr, base_distance_km, step_fare_idr, step_distance_km, max_fare_idr,
  active_hours, valid_from, valid_to, is_active, notes
) VALUES
  (
    'JBR-DAMRI-BDG', 'damri', 'bandung_raya',
    'DAMRI Bandara Kertajati – Bandung (Terminal Leuwipanjang)', 'flat',
    80000, NULL, 0, NULL, 80000,
    '03:00-21:00', DATE '2023-10-29', NULL, TRUE,
    'Tarif estimasi DAMRI Bandara Kertajati rute Terminal Leuwipanjang Bandung ↔ BIJB Kertajati Rp80.000 via Tol Cisumdawu. Cek jadwal & pesan tiket di DAMRI Apps. Non-JakLingko & non-integrasi MJT 120 menit.'
  ),
  (
    'JBR-DAMRI-CRB', 'damri', 'bandung_raya',
    'DAMRI Bandara Kertajati – Cirebon (Terminal Harjamukti)', 'flat',
    80000, NULL, 0, NULL, 80000,
    '03:00-21:00', DATE '2023-10-29', NULL, TRUE,
    'Tarif estimasi DAMRI Bandara Kertajati rute Terminal Harjamukti Cirebon ↔ BIJB Kertajati Rp80.000. Cek jadwal & pesan tiket di DAMRI Apps. Non-JakLingko & non-integrasi MJT 120 menit.'
  ),
  (
    'JBR-DAMRI-KNG', 'damri', 'bandung_raya',
    'DAMRI Bandara Kertajati – Kuningan (Terminal Kertawangunan)', 'flat',
    100000, NULL, 0, NULL, 100000,
    '03:00-21:00', DATE '2023-10-29', NULL, TRUE,
    'Tarif estimasi DAMRI Bandara Kertajati rute Terminal Kertawangunan Kuningan ↔ BIJB Kertajati Rp100.000. Cek jadwal & pesan tiket di DAMRI Apps. Non-JakLingko & non-integrasi MJT 120 menit.'
  ),
  (
    'JBR-DAMRI-IDM', 'damri', 'bandung_raya',
    'DAMRI Bandara Kertajati – Indramayu (Terminal Sindang)', 'flat',
    60000, NULL, 0, NULL, 60000,
    '03:00-21:00', DATE '2023-10-29', NULL, TRUE,
    'Tarif estimasi DAMRI Bandara Kertajati rute Terminal Sindang Indramayu ↔ BIJB Kertajati Rp60.000. Cek jadwal & pesan tiket di DAMRI Apps. Non-JakLingko & non-integrasi MJT 120 menit.'
  )
ON CONFLICT (code) DO UPDATE SET
  mode             = EXCLUDED.mode,
  region_code      = EXCLUDED.region_code,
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
-- 3. Stops: 5 OSM-verified hub stops in bandung_raya (mode='damri')
-- ---------------------------------------------------------------------------
INSERT INTO stops (external_id, code, name, mode, region_code, latitude, longitude, metadata, is_active) VALUES
  ('bdg:damri:DM01', 'DM01', 'Bandara Kertajati (BIJB)', 'damri', 'bandung_raya', -6.651938, 108.157769, '{"operator":"damri","service":"damri_bandara","city":"Majalengka","osm_id":"way/502226819","osm_aerodrome":"way/772977540","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('bdg:damri:DM02', 'DM02', 'Terminal Leuwipanjang (DAMRI)', 'damri', 'bandung_raya', -6.945443, 107.594012, '{"operator":"damri","service":"damri_bandara","city":"Bandung","osm_id":"way/321073551","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('bdg:damri:DM03', 'DM03', 'Terminal Harjamukti (DAMRI)', 'damri', 'bandung_raya', -6.739376, 108.552975, '{"operator":"damri","service":"damri_bandara","city":"Cirebon","osm_id":"way/1424968834","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('bdg:damri:DM04', 'DM04', 'Terminal Kertawangunan (DAMRI)', 'damri', 'bandung_raya', -6.972576, 108.525339, '{"operator":"damri","service":"damri_bandara","city":"Kuningan","osm_id":"node/1847844723","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('bdg:damri:DM05', 'DM05', 'Terminal Sindang Indramayu (DAMRI)', 'damri', 'bandung_raya', -6.353594, 108.309919, '{"operator":"damri","service":"damri_bandara","city":"Indramayu","osm_id":"way/234844853","distance_source":"haversine_osm"}'::jsonb, TRUE)
ON CONFLICT (external_id) DO UPDATE SET
  code        = EXCLUDED.code,
  name        = EXCLUDED.name,
  mode        = EXCLUDED.mode,
  region_code = EXCLUDED.region_code,
  latitude    = EXCLUDED.latitude,
  longitude   = EXCLUDED.longitude,
  metadata    = EXCLUDED.metadata,
  is_active   = EXCLUDED.is_active,
  updated_at  = NOW();

-- ---------------------------------------------------------------------------
-- 4. Routes: 4 bidirectional DAMRI Kertajati routes
-- ---------------------------------------------------------------------------
INSERT INTO routes (external_id, code, name, mode, region_code, color_hex, avg_headway_minutes, avg_stop_minutes, is_active) VALUES
  ('bdg:damri:bdg', 'DM-BDG', 'DAMRI Bandara Kertajati – Bandung (Leuwipanjang)', 'damri', 'bandung_raya', '#1E3A8A', 60.0, 80.0, TRUE),
  ('bdg:damri:crb', 'DM-CRB', 'DAMRI Bandara Kertajati – Cirebon (Harjamukti)', 'damri', 'bandung_raya', '#1E3A8A', 60.0, 60.0, TRUE),
  ('bdg:damri:kng', 'DM-KNG', 'DAMRI Bandara Kertajati – Kuningan (Kertawangunan)', 'damri', 'bandung_raya', '#1E3A8A', 60.0, 90.0, TRUE),
  ('bdg:damri:idm', 'DM-IDM', 'DAMRI Bandara Kertajati – Indramayu (Sindang)', 'damri', 'bandung_raya', '#1E3A8A', 60.0, 75.0, TRUE)
ON CONFLICT (external_id) DO UPDATE SET
  code                = EXCLUDED.code,
  name                = EXCLUDED.name,
  mode                = EXCLUDED.mode,
  region_code         = EXCLUDED.region_code,
  color_hex           = EXCLUDED.color_hex,
  avg_headway_minutes = EXCLUDED.avg_headway_minutes,
  avg_stop_minutes    = EXCLUDED.avg_stop_minutes,
  is_active           = EXCLUDED.is_active,
  updated_at          = NOW();

-- ---------------------------------------------------------------------------
-- 5. Route stops (idempotent replace for DM-BDG, DM-CRB, DM-KNG, DM-IDM)
-- ---------------------------------------------------------------------------
DELETE FROM route_stops
WHERE route_id IN (
  SELECT id FROM routes WHERE external_id IN ('bdg:damri:bdg', 'bdg:damri:crb', 'bdg:damri:kng', 'bdg:damri:idm')
);

WITH rs_data(route_ext, stop_ext, dir_id, seq, dist_prev, cum_dist, est_min) AS (
  VALUES
    -- DM-BDG: Terminal Leuwipanjang <-> Bandara Kertajati (70.28 km straight, ~80 min via Tol Cisumdawu)
    ('bdg:damri:bdg', 'bdg:damri:DM02', 0, 1,  0.00,  0.00,  0.00),
    ('bdg:damri:bdg', 'bdg:damri:DM01', 0, 2, 70.28, 70.28, 80.00),
    ('bdg:damri:bdg', 'bdg:damri:DM01', 1, 1,  0.00,  0.00,  0.00),
    ('bdg:damri:bdg', 'bdg:damri:DM02', 1, 2, 70.28, 70.28, 80.00),
    -- DM-CRB: Terminal Harjamukti <-> Bandara Kertajati (44.71 km straight, ~60 min)
    ('bdg:damri:crb', 'bdg:damri:DM03', 0, 1,  0.00,  0.00,  0.00),
    ('bdg:damri:crb', 'bdg:damri:DM01', 0, 2, 44.71, 44.71, 60.00),
    ('bdg:damri:crb', 'bdg:damri:DM01', 1, 1,  0.00,  0.00,  0.00),
    ('bdg:damri:crb', 'bdg:damri:DM03', 1, 2, 44.71, 44.71, 60.00),
    -- DM-KNG: Terminal Kertawangunan <-> Bandara Kertajati (54.02 km straight, ~90 min)
    ('bdg:damri:kng', 'bdg:damri:DM04', 0, 1,  0.00,  0.00,  0.00),
    ('bdg:damri:kng', 'bdg:damri:DM01', 0, 2, 54.02, 54.02, 90.00),
    ('bdg:damri:kng', 'bdg:damri:DM01', 1, 1,  0.00,  0.00,  0.00),
    ('bdg:damri:kng', 'bdg:damri:DM04', 1, 2, 54.02, 54.02, 90.00),
    -- DM-IDM: Terminal Sindang Indramayu <-> Bandara Kertajati (37.19 km straight, ~75 min)
    ('bdg:damri:idm', 'bdg:damri:DM05', 0, 1,  0.00,  0.00,  0.00),
    ('bdg:damri:idm', 'bdg:damri:DM01', 0, 2, 37.19, 37.19, 75.00),
    ('bdg:damri:idm', 'bdg:damri:DM01', 1, 1,  0.00,  0.00,  0.00),
    ('bdg:damri:idm', 'bdg:damri:DM05', 1, 2, 37.19, 37.19, 75.00)
)
INSERT INTO route_stops (route_id, stop_id, direction_id, stop_sequence, distance_from_prev_km, cumulative_distance_km, est_minutes_from_prev)
SELECT r.id, s.id, d.dir_id, d.seq, d.dist_prev, d.cum_dist, d.est_min
FROM rs_data d
JOIN routes r ON r.external_id = d.route_ext
JOIN stops  s ON s.external_id = d.stop_ext;

-- ---------------------------------------------------------------------------
-- 6. Service windows (03:00-21:00 WIB / UTC+7)
-- ---------------------------------------------------------------------------
INSERT INTO route_service_windows (
  route_id, day_type, start_minute, end_minute, headway_minutes,
  is_assumed, source_name, source_url, verified_at, notes
)
SELECT r.id, 'all', 180, 1260, 60.0,
       TRUE,
       'Perum DAMRI (DAMRI Apps) & BIJB Kertajati',
       'https://www.damri.co.id/',
       DATE '2026-12-07',
       w.notes
FROM (
  VALUES
    ('bdg:damri:bdg', 'Layanan DAMRI Bandara Kertajati – Terminal Leuwipanjang Bandung (03:00–21:00 WIB; jadwal mengikuti penerbangan di DAMRI Apps).'),
    ('bdg:damri:crb', 'Layanan DAMRI Bandara Kertajati – Terminal Harjamukti Cirebon (03:00–21:00 WIB; jadwal mengikuti penerbangan di DAMRI Apps).'),
    ('bdg:damri:kng', 'Layanan DAMRI Bandara Kertajati – Terminal Kertawangunan Kuningan (03:00–21:00 WIB; jadwal mengikuti penerbangan di DAMRI Apps).'),
    ('bdg:damri:idm', 'Layanan DAMRI Bandara Kertajati – Terminal Sindang Indramayu (03:00–21:00 WIB; jadwal mengikuti penerbangan di DAMRI Apps).')
) AS w(route_ext, notes)
JOIN routes r ON r.external_id = w.route_ext
ON CONFLICT (route_id, day_type, start_minute, end_minute) DO UPDATE SET
  headway_minutes = EXCLUDED.headway_minutes,
  is_assumed      = EXCLUDED.is_assumed,
  source_name     = EXCLUDED.source_name,
  source_url      = EXCLUDED.source_url,
  verified_at     = EXCLUDED.verified_at,
  notes           = EXCLUDED.notes;

-- ---------------------------------------------------------------------------
-- 7. Verified walking transfers (strictly <= 450 m in PostGIS; none for Kuningan/Indramayu/BIJB)
-- ---------------------------------------------------------------------------
WITH tx(from_ext, to_ext, walk_m, walk_min, notes) AS (
  VALUES
    -- DM02 Terminal Leuwipanjang <-> MJT K1/K4/K6 Terminal Leuwipanjang (108m) & Leuwipanjang Soekarno Hatta (162m)
    ('bdg:damri:DM02', 'bdg:mjt:node:11953687683', 108, 2.0, 'Jalan kaki ~108 m antara area DAMRI Terminal Leuwipanjang dan Halte MJT Terminal Leuwipanjang'),
    ('bdg:damri:DM02', 'bdg:mjt:node:3384018115', 162, 3.0, 'Jalan kaki ~162 m antara area DAMRI Terminal Leuwipanjang dan Halte MJT Leuwipanjang Soekarno Hatta'),
    -- DM03 Terminal Harjamukti <-> BRT Trans Cirebon Koridor 2 Terminal Harjamukti (85m)
    ('bdg:damri:DM03', 'bdg:tc:node:13098046327', 85, 2.0, 'Jalan kaki ~85 m antara area DAMRI Terminal Harjamukti dan Halte BRT Trans Cirebon Terminal Harjamukti')
)
INSERT INTO transfers (from_stop_id, to_stop_id, walk_distance_m, walk_minutes, is_bidirectional, notes)
SELECT sf.id, st.id, tx.walk_m, tx.walk_min, TRUE, tx.notes
FROM tx
JOIN stops sf ON sf.external_id = tx.from_ext
JOIN stops st ON st.external_id = tx.to_ext
ON CONFLICT (from_stop_id, to_stop_id) DO UPDATE SET
  walk_distance_m  = EXCLUDED.walk_distance_m,
  walk_minutes     = EXCLUDED.walk_minutes,
  is_bidirectional = EXCLUDED.is_bidirectional,
  notes            = EXCLUDED.notes;

-- ---------------------------------------------------------------------------
-- 8. Data sources attribution (/tentang)
-- ---------------------------------------------------------------------------
INSERT INTO data_sources (
  code, mode, region_code, service_label, source_name, source_url,
  license, verified_at, coverage_notes, doc_path, status
) VALUES
  (
    'jbr-damri-kertajati', 'damri', 'bandung_raya',
    'DAMRI Bandara Kertajati (BIJB, Majalengka)',
    'Perum DAMRI (DAMRI Apps), BIJB Kertajati, & OpenStreetMap (Overpass/Nominatim)',
    'https://www.damri.co.id/',
    'ODbL 1.0 (OSM) / Public Transit Information (Perum DAMRI)',
    DATE '2026-12-07',
    '4 rute bandara dari BIJB Kertajati ke Bandung Leuwipanjang (Rp80.000), Cirebon Harjamukti (Rp80.000), Kuningan Kertawangunan (Rp100.000), dan Indramayu Sindang (Rp60.000); estimasi tarif & jadwal 03:00–21:00 WIB (cek jadwal & pesan tiket di DAMRI Apps).',
    'data/damri_kertajati_sources.md',
    'partial'
  )
ON CONFLICT (code) DO UPDATE SET
  mode           = EXCLUDED.mode,
  region_code    = EXCLUDED.region_code,
  service_label  = EXCLUDED.service_label,
  source_name    = EXCLUDED.source_name,
  source_url     = EXCLUDED.source_url,
  license        = EXCLUDED.license,
  verified_at    = EXCLUDED.verified_at,
  coverage_notes = EXCLUDED.coverage_notes,
  doc_path       = EXCLUDED.doc_path,
  status         = EXCLUDED.status,
  updated_at     = NOW();

COMMIT;

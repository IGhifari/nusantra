-- Migration 035: Suroboyo Bus and regular Trans Jatim in Surabaya Raya.
-- OpenStreetMap contributors, ODbL 1.0. See data/surabaya_bus_sources.md.
BEGIN;

-- Keep constraints that already accept both modes when older migrations are reapplied.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'stops'::regclass
      AND conname = 'stops_mode_check'
      AND pg_get_constraintdef(oid) LIKE '%''suroboyo_bus''%'
      AND pg_get_constraintdef(oid) LIKE '%''trans_jatim''%'
  ) THEN
    ALTER TABLE stops DROP CONSTRAINT IF EXISTS stops_mode_check;
    ALTER TABLE stops ADD CONSTRAINT stops_mode_check
      CHECK (mode IN ('krl', 'transjakarta', 'mrt', 'lrt', 'ka_lokal', 'mjt', 'krl_diy', 'ka_yia', 'trans_jogja', 'bus_bodetabek', 'whoosh', 'trans_cirebon', 'damri', 'tmb', 'trans_semarang', 'trans_jateng', 'batik_solo_trans', 'trans_banyumas', 'suroboyo_bus', 'trans_jatim'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'routes'::regclass
      AND conname = 'routes_mode_check'
      AND pg_get_constraintdef(oid) LIKE '%''suroboyo_bus''%'
      AND pg_get_constraintdef(oid) LIKE '%''trans_jatim''%'
  ) THEN
    ALTER TABLE routes DROP CONSTRAINT IF EXISTS routes_mode_check;
    ALTER TABLE routes ADD CONSTRAINT routes_mode_check
      CHECK (mode IN ('krl', 'transjakarta', 'mrt', 'lrt', 'ka_lokal', 'mjt', 'krl_diy', 'ka_yia', 'trans_jogja', 'bus_bodetabek', 'whoosh', 'trans_cirebon', 'damri', 'tmb', 'trans_semarang', 'trans_jateng', 'batik_solo_trans', 'trans_banyumas', 'suroboyo_bus', 'trans_jatim'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'fares'::regclass
      AND conname = 'fares_mode_check'
      AND pg_get_constraintdef(oid) LIKE '%''suroboyo_bus''%'
      AND pg_get_constraintdef(oid) LIKE '%''trans_jatim''%'
  ) THEN
    ALTER TABLE fares DROP CONSTRAINT IF EXISTS fares_mode_check;
    ALTER TABLE fares ADD CONSTRAINT fares_mode_check
      CHECK (mode IN ('krl', 'transjakarta', 'mrt', 'lrt', 'ka_lokal', 'mjt', 'krl_diy', 'ka_yia', 'trans_jogja', 'bus_bodetabek', 'whoosh', 'trans_cirebon', 'damri', 'tmb', 'trans_semarang', 'trans_jateng', 'batik_solo_trans', 'trans_banyumas', 'suroboyo_bus', 'trans_jatim', 'all'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'data_sources'::regclass
      AND conname = 'data_sources_mode_check'
      AND pg_get_constraintdef(oid) LIKE '%''suroboyo_bus''%'
      AND pg_get_constraintdef(oid) LIKE '%''trans_jatim''%'
  ) THEN
    ALTER TABLE data_sources DROP CONSTRAINT IF EXISTS data_sources_mode_check;
    ALTER TABLE data_sources ADD CONSTRAINT data_sources_mode_check
      CHECK (mode IN ('krl', 'transjakarta', 'mrt', 'lrt', 'ka_lokal', 'mjt', 'krl_diy', 'ka_yia', 'trans_jogja', 'bus_bodetabek', 'whoosh', 'trans_cirebon', 'damri', 'tmb', 'trans_semarang', 'trans_jateng', 'batik_solo_trans', 'trans_banyumas', 'suroboyo_bus', 'trans_jatim', 'all'));
  END IF;
END $$;

INSERT INTO fares (
  code, mode, region_code, service_name, scheme, base_fare_idr, step_fare_idr,
  max_fare_idr, valid_from, valid_to, is_active, notes
) VALUES
  ('SBY-SUROBOYO-BUS', 'suroboyo_bus', 'surabaya_raya', 'Suroboyo Bus', 'flat', 5000, 0,
   5000, DATE '2023-02-28', NULL, TRUE, 'Tarif umum Perwali Surabaya 22/2023. Pelajar dan mahasiswa Rp2.500.'),
  ('JTM-TRANS-JATIM', 'trans_jatim', 'surabaya_raya', 'Trans Jatim reguler', 'flat', 5000, 0,
   5000, DATE '2023-11-01', NULL, TRUE, 'Tarif umum reguler. Pelajar dan santri Rp2.500.')
ON CONFLICT (code) DO UPDATE SET
  mode = EXCLUDED.mode,
  region_code = EXCLUDED.region_code,
  service_name = EXCLUDED.service_name,
  scheme = EXCLUDED.scheme,
  base_fare_idr = EXCLUDED.base_fare_idr,
  base_distance_km = EXCLUDED.base_distance_km,
  step_fare_idr = EXCLUDED.step_fare_idr,
  step_distance_km = EXCLUDED.step_distance_km,
  max_fare_idr = EXCLUDED.max_fare_idr,
  active_hours = EXCLUDED.active_hours,
  valid_from = EXCLUDED.valid_from,
  valid_to = EXCLUDED.valid_to,
  is_active = EXCLUDED.is_active,
  notes = EXCLUDED.notes,
  updated_at = NOW();

WITH platforms(operator_code, osm_node, name, lat, lon) AS (
  VALUES
  ('sb', 11126772859, 'Terminal Purabaya', -7.3520631, 112.7244465),
  ('sb', 10792819340, 'Dukuh Menanggal', -7.3432891, 112.728933),
  ('sb', 10792819550, 'Siwalankerto', -7.3365913, 112.7291453),
  ('sb', 10792813580, 'Taman Pelangi', -7.3291701, 112.73082),
  ('sb', 10792840866, 'RS Bhayangkara', -7.3249436, 112.7317763),
  ('sb', 10792833466, 'UBHARA', -7.3213209, 112.7325409),
  ('sb', 10792864873, 'Pusvetma', -7.3165639, 112.7335252),
  ('sb', 10792878889, 'Ketintang', -7.3084858, 112.7352129),
  ('sb', 11041529539, 'Terminal Intermoda Joyoboyo', -7.2989511, 112.7362394),
  ('sb', 10792844281, 'Museum BI', -7.2943985, 112.739021),
  ('sb', 10792883749, 'RS Darmo', -7.2869871, 112.7393517),
  ('sb', 10792834157, 'Gozco', -7.2838208, 112.7399403),
  ('sb', 10790919671, 'Pandegiling', -7.2778697, 112.7410512),
  ('sb', 10790914490, 'Urip Sumoharjo 1', -7.2740239, 112.7419307),
  ('sb', 11112354365, 'Basra', -7.2718007, 112.7416187),
  ('sb', 10792609426, 'Kaliasin', -7.264731, 112.7409658),
  ('sb', 10785035905, 'Embong Malang', -7.260373, 112.7374193),
  ('sb', 10794187372, 'Blauran', -7.2552015, 112.7340732),
  ('sb', 10794218184, 'Pirngadi', -7.2523079, 112.7350273),
  ('sb', 10794162751, 'Pasar Turi', -7.2459292, 112.7370262),
  ('sb', 10794193868, 'Masjid Kemayoran', -7.2434526, 112.7352334),
  ('sb', 10794215206, 'Indrapura', -7.2406577, 112.7319004),
  ('sb', 10794188297, 'Rajawali', -7.2345788, 112.7321174),
  ('sb', 10794191977, 'Jembatan Merah', -7.2356908, 112.7354869),
  ('sb', 10794196216, 'Veteran', -7.2391615, 112.7374868),
  ('sb', 10794201900, 'Tugu Pahlawan', -7.244176, 112.738376),
  ('sb', 10794129979, 'Alun-alun Contong', -7.2517577, 112.736777),
  ('sb', 10794207187, 'Siola', -7.2571601, 112.7377436),
  ('sb', 10794190181, 'Tunjungan', -7.2598045, 112.7392244),
  ('sb', 10792637113, 'Simpang Dukuh', -7.2629472, 112.7417455),
  ('sb', 10790774851, 'Gubernur Suryo', -7.2638268, 112.744101),
  ('sb', 6464946983, 'Pangsud', -7.2663587, 112.7450297),
  ('sb', 6464946984, 'Sonokembang', -7.2695157, 112.7439063),
  ('sb', 10791136112, 'Urip Sumoharjo 2', -7.2740799, 112.742127),
  ('sb', 10790921003, 'Pandegiling 2', -7.2779533, 112.7413279),
  ('sb', 10792889970, 'Santa Maria', -7.2834786, 112.7402998),
  ('sb', 10792874923, 'Darmo', -7.2891268, 112.7392729),
  ('sb', 10791331595, 'Marmoyo', -7.296246, 112.7394561),
  ('sb', 10785187905, 'Joyoboyo 2', -7.2987484, 112.7378508),
  ('sb', 10792860277, 'RSAL', -7.3081871, 112.7360531),
  ('sb', 10792834239, 'Margorejo', -7.3133951, 112.734927),
  ('sb', 10792833467, 'Wonocolo', -7.3181133, 112.7339504),
  ('sb', 10792833465, 'UINSA', -7.3217924, 112.733166),
  ('sb', 10792809251, 'Jemur Ngawinan', -7.328595, 112.7317107),
  ('sb', 10792838407, 'Siwalankerto 2', -7.3370086, 112.7295249),
  ('sb', 10792804101, 'Kertomenanggal', -7.3432811, 112.7294272),
  ('tj', 10965719738, 'Terminal Porong', -7.5384579, 112.6957845),
  ('tj', 10965713695, 'Gedang', -7.5348557, 112.7010631),
  ('tj', 10965716193, 'Tanggulangin', -7.5070814, 112.7083491),
  ('tj', 10965701411, 'Keramean', -7.4922516, 112.7109416),
  ('tj', 3710151973, 'Terminal Larangan', -7.466635, 112.7124738),
  ('tj', 10965693723, 'Lemah Putro', -7.4525615, 112.7149053),
  ('tj', 10965647555, 'Alun-alun Sidoarjo I', -7.4470797, 112.7171999),
  ('tj', 10965608032, 'Sun City I', -7.4500766, 112.7103484),
  ('tj', 9824221438, 'Pondok Mutiara', -7.4484193, 112.7023383),
  ('tj', 11126772859, 'Terminal Purabaya', -7.3520631, 112.7244465),
  ('tj', 10792813748, 'Bungurasih', -7.3498131, 112.7290805),
  ('tj', 10965595328, 'Segoromadu I', -7.1937045, 112.6453254),
  ('tj', 10965586989, 'Joko Samudro I', -7.1848017, 112.648117),
  ('tj', 10965552962, 'BNI Sentolang I', -7.1708477, 112.652388),
  ('tj', 10965574445, 'RS Semen Gresik I', -7.1667915, 112.6413663),
  ('tj', 10965552219, 'Universitas Muhammadiyah Gresik I', -7.1614241, 112.6162481),
  ('tj', 10965543540, 'Kantor Bupati Gresik I', -7.1678275, 112.5995113),
  ('tj', 10841176385, 'Terminal Bunder', -7.1698026, 112.5851548),
  ('tj', 11125102997, 'Terminal Kertajaya', -7.4902949, 112.4491616),
  ('tj', 11125139817, 'Gunung Gedangan 1', -7.4707302, 112.459113),
  ('tj', 11125130213, 'Sekarputih 1', -7.4619756, 112.4599543),
  ('tj', 11125119318, 'Mertex 1', -7.452311, 112.4596034),
  ('tj', 11125124014, 'Mlirip 1', -7.4392475, 112.4599622),
  ('tj', 11125104940, 'Singkalan 1', -7.4276254, 112.4747632),
  ('tj', 11125106614, 'Ciro 1', -7.4187231, 112.4925151),
  ('tj', 11125068951, 'Bakung Temenggungan 1', -7.4158475, 112.50193),
  ('tj', 11125077297, 'Balongbendo 1', -7.4148869, 112.508174),
  ('tj', 11125071179, 'Bakalan 1', -7.4094727, 112.5301739),
  ('tj', 11125064495, 'Bypass Barat 1', -7.4146691, 112.5472108),
  ('tj', 11125076065, 'Jabaran 1', -7.4142095, 112.5549747),
  ('tj', 11127831552, 'Terminal Krian', -7.4111884, 112.5824717),
  ('tj', 11125010376, 'Bypass Timur 1', -7.3887862, 112.6068548),
  ('tj', 13449350241, 'Trosobo Pos 1', -7.3760996, 112.6339064),
  ('tj', 11124951387, 'Kemendung 1', -7.3701522, 112.6504333),
  ('tj', 10792819340, 'Dukuh Menanggal', -7.3432891, 112.728933),
  ('tj', 11260111006, 'Pahlawan 1', -7.480193, 112.4396403),
  ('tj', 11260157085, 'Cokroaminoto 1', -7.4685255, 112.4394668),
  ('tj', 11260158799, 'Mlirip 1', -7.4562354, 112.4375421),
  ('tj', 11260161566, 'Lespadangan 1', -7.4593159, 112.4323546),
  ('tj', 11260104568, 'Terusan 1', -7.4571909, 112.4305406),
  ('tj', 11260146006, 'Sidoharjo 1', -7.4483219, 112.4309568),
  ('tj', 11260124348, 'SDN Ngabar 1', -7.4199986, 112.4311887),
  ('tj', 11260124350, 'Kupang 1', -7.4026221, 112.4274521),
  ('tj', 11260129276, 'Bukit Kayoe Putih 1', -7.3907831, 112.4312933),
  ('tj', 11260174947, 'Desa Suru 1', -7.3727185, 112.4237641),
  ('tj', 11263701885, 'Kemuning 1', -7.3513576, 112.4215206),
  ('tj', 11260169002, 'Madureso 1', -7.3458309, 112.4246662),
  ('tj', 11260191838, 'Pulorejo 1', -7.3281766, 112.4249478),
  ('tj', 11260191174, 'Beru 1', -7.3197527, 112.426299),
  ('tj', 11260196946, 'Dapet 1', -7.3076946, 112.4290151),
  ('tj', 11260175505, 'Wonorejo 1', -7.2905782, 112.4357979),
  ('tj', 11260189748, 'Wahas 1', -7.2863877, 112.437649),
  ('tj', 11260175506, 'Wates 1', -7.2751359, 112.4422897),
  ('tj', 11260210198, 'Pasar Balongpanggang 1', -7.2677984, 112.4477008),
  ('tj', 11260214683, 'Pasar Hewan Balongpanggang', -7.2670308, 112.4525602)
)
INSERT INTO stops (external_id, code, name, mode, region_code, latitude, longitude, metadata, is_active)
SELECT 'sby:' || operator_code || ':' || osm_node,
       UPPER(operator_code) || '-' || osm_node,
       name,
       CASE operator_code WHEN 'sb' THEN 'suroboyo_bus' ELSE 'trans_jatim' END,
       'surabaya_raya', lat, lon,
       jsonb_build_object('osm_id', 'node/' || osm_node, 'operator', operator_code,
                          'distance_source', 'haversine_osm')
         || CASE WHEN osm_node = 10841176385
                 THEN '{"osm_station_id": "way/1577402297"}'::jsonb ELSE '{}'::jsonb END,
       TRUE
FROM platforms
ON CONFLICT (external_id) DO UPDATE SET
  code = EXCLUDED.code,
  name = EXCLUDED.name,
  mode = EXCLUDED.mode,
  region_code = EXCLUDED.region_code,
  latitude = EXCLUDED.latitude,
  longitude = EXCLUDED.longitude,
  metadata = EXCLUDED.metadata,
  is_active = EXCLUDED.is_active,
  updated_at = NOW();

INSERT INTO routes (
  external_id, code, name, mode, region_code, color_hex, avg_headway_minutes, avg_stop_minutes, is_active
) VALUES
  ('sby:sb', 'SB-R1', 'Suroboyo Bus R1 Purabaya – Rajawali', 'suroboyo_bus', 'surabaya_raya', '#962E36', 15, 3, TRUE),
  ('sby:tj:k1', 'TJ-K1', 'Trans Jatim K1 Porong – Bunder', 'trans_jatim', 'surabaya_raya', '#365B12', 15, 4, TRUE),
  ('sby:tj:k2', 'TJ-K2', 'Trans Jatim K2 Kertajaya – Dukuh Menanggal', 'trans_jatim', 'surabaya_raya', '#365B12', 20, 4, TRUE),
  ('sby:tj:k3', 'TJ-K3', 'Trans Jatim K3 Kertajaya – Bunder', 'trans_jatim', 'surabaya_raya', '#365B12', 20, 4, TRUE)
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

DELETE FROM route_stops
WHERE route_id IN (SELECT id FROM routes WHERE external_id IN ('sby:sb', 'sby:tj:k1', 'sby:tj:k2', 'sby:tj:k3'));

-- Platform membership and sequence come from each direction's own OSM relation.
WITH directions(route_ext, direction_id, osm_relation, osm_nodes) AS (
  VALUES
  ('sby:sb', 0, 9788759, ARRAY[
    11126772859, 10792819340, 10792819550, 10792813580, 10792840866, 10792833466,
    10792864873, 10792878889, 11041529539, 10792844281, 10792883749, 10792834157,
    10790919671, 10790914490, 11112354365, 10792609426, 10785035905, 10794187372,
    10794218184, 10794162751, 10794193868, 10794215206, 10794188297
  ]::bigint[]),
  ('sby:sb', 1, 9788760, ARRAY[
    10794188297, 10794191977, 10794196216, 10794201900, 10794129979, 10794207187,
    10794190181, 10792637113, 10790774851, 6464946983, 6464946984, 10791136112,
    10790921003, 10792889970, 10792874923, 10791331595, 10785187905, 10792860277,
    10792834239, 10792833467, 10792833465, 10792809251, 10792838407, 10792804101,
    11126772859
  ]::bigint[]),
  ('sby:tj:k1', 0, 17520665, ARRAY[
    10965719738, 10965713695, 10965716193, 10965701411, 3710151973, 10965693723,
    10965647555, 10965608032, 9824221438, 11126772859, 10792813748, 10965595328,
    10965586989, 10965552962, 10965574445, 10965552219, 10965543540, 10841176385
  ]::bigint[]),
  ('sby:tj:k2', 0, 17519350, ARRAY[
    11125102997, 11125139817, 11125130213, 11125119318, 11125124014, 11125104940,
    11125106614, 11125068951, 11125077297, 11125071179, 11125064495, 11125076065,
    11127831552, 11125010376, 13449350241, 11124951387, 10792819340
  ]::bigint[]),
  ('sby:tj:k3', 0, 17518647, ARRAY[
    11125102997, 11260111006, 11260157085, 11260158799, 11260161566, 11260104568,
    11260146006, 11260124348, 11260124350, 11260129276, 11260174947, 11263701885,
    11260169002, 11260191838, 11260191174, 11260196946, 11260175505, 11260189748,
    11260175506, 11260210198, 11260214683, 10841176385
  ]::bigint[])
), ordered AS (
  SELECT r.id AS route_id, d.direction_id, n.seq, s.id AS stop_id, s.latitude, s.longitude,
         LAG(s.latitude) OVER platform_order AS prev_lat,
         LAG(s.longitude) OVER platform_order AS prev_lon,
         CASE r.mode WHEN 'suroboyo_bus' THEN 22 ELSE 35 END AS speed_kmh
  FROM directions d
  JOIN routes r ON r.external_id = d.route_ext
  CROSS JOIN LATERAL unnest(d.osm_nodes) WITH ORDINALITY AS n(osm_node, seq)
  JOIN stops s ON s.external_id = CASE r.mode WHEN 'suroboyo_bus' THEN 'sby:sb:' ELSE 'sby:tj:' END || n.osm_node
  WINDOW platform_order AS (PARTITION BY d.osm_relation ORDER BY n.seq)
), distances AS (
  SELECT *,
         CASE WHEN prev_lat IS NULL THEN 0 ELSE 2 * 6371 * ASIN(LEAST(1.0, SQRT(
           POWER(SIN(RADIANS(latitude - prev_lat) / 2), 2)
           + COS(RADIANS(prev_lat)) * COS(RADIANS(latitude))
             * POWER(SIN(RADIANS(longitude - prev_lon) / 2), 2)
         ))) END AS km
  FROM ordered
)
INSERT INTO route_stops (
  route_id, stop_id, direction_id, stop_sequence, distance_from_prev_km,
  cumulative_distance_km, est_minutes_from_prev
)
SELECT route_id, stop_id, direction_id, seq, ROUND(km::numeric, 2),
       ROUND(SUM(km) OVER (PARTITION BY route_id, direction_id ORDER BY seq)::numeric, 2),
       CASE WHEN seq = 1 THEN 0 ELSE ROUND(GREATEST(1, km * 60 / speed_kmh)::numeric, 2) END
FROM distances;

WITH windows(route_ext, start_minute, end_minute, source_name, source_url) AS (
  VALUES
  ('sby:sb', 330, 1260, 'Panduan transportasi Pemkot Surabaya', 'https://tourism.surabaya.go.id/api/helper/show-file/ebook-files/76cf9bc8-fe76-426a-8fa3-efb3808354a4'),
  ('sby:tj:k1', 300, 1260, 'OpenStreetMap K1 dan Pemprov Jawa Timur', 'https://www.openstreetmap.org/relation/17520665'),
  ('sby:tj:k2', 240, 1260, 'OpenStreetMap K2', 'https://www.openstreetmap.org/relation/17519350'),
  ('sby:tj:k3', 300, 1260, 'OpenStreetMap K3', 'https://www.openstreetmap.org/relation/17518647')
)
INSERT INTO route_service_windows (
  route_id, day_type, start_minute, end_minute, headway_minutes, is_assumed,
  source_name, source_url, verified_at, notes
)
SELECT r.id, 'all', w.start_minute, w.end_minute, r.avg_headway_minutes, TRUE,
       w.source_name, w.source_url, DATE '2026-12-08',
       'Jendela layanan WIB. Headway dan waktu antarhalte merupakan perkiraan.'
FROM windows w
JOIN routes r ON r.external_id = w.route_ext
ON CONFLICT (route_id, day_type, start_minute, end_minute) DO UPDATE SET
  headway_minutes = EXCLUDED.headway_minutes,
  is_assumed = EXCLUDED.is_assumed,
  source_name = EXCLUDED.source_name,
  source_url = EXCLUDED.source_url,
  verified_at = EXCLUDED.verified_at,
  notes = EXCLUDED.notes;

-- Curated transfers use the actual stored points. K2's platform at Dukuh Menanggal
-- only receives Trans Jatim passengers in the mapped direction.
WITH pairs(from_ext, to_ext, limit_m, bidirectional) AS (
  VALUES
  ('sby:ka:PN01', 'sby:sb:10794201900', 450, TRUE),
  ('sby:ka:PN03', 'sby:sb:10785187905', 450, TRUE),
  ('sby:ka:JG03', 'sby:sb:10785187905', 450, TRUE),
  ('sby:ka:PN04', 'sby:tj:10792813748', 450, TRUE),
  ('sby:ka:PN06', 'sby:tj:10965713695', 450, TRUE),
  ('sby:sb:11126772859', 'sby:tj:11126772859', 300, TRUE),
  ('sby:tj:10792819340', 'sby:sb:10792819340', 300, FALSE),
  ('sby:tj:10792819340', 'sby:sb:10792804101', 300, FALSE)
), verified AS (
  SELECT f.id AS from_id, t.id AS to_id, f.name AS from_name, t.name AS to_name,
         p.bidirectional, ST_Distance(f.geom, t.geom) AS distance_m
  FROM pairs p
  JOIN stops f ON f.external_id = p.from_ext
  JOIN stops t ON t.external_id = p.to_ext
  WHERE f.is_active AND t.is_active
    AND f.region_code = 'surabaya_raya' AND t.region_code = 'surabaya_raya'
    AND ST_DWithin(f.geom, t.geom, p.limit_m)
)
INSERT INTO transfers (
  from_stop_id, to_stop_id, walk_distance_m, walk_minutes, is_bidirectional, notes
)
SELECT from_id, to_id, ROUND(distance_m)::int,
       ROUND(GREATEST(2, distance_m / 75)::numeric, 1), bidirectional,
       'Transfer ' || from_name || ' → ' || to_name || ' (jarak antartitik PostGIS)'
FROM verified
ON CONFLICT (from_stop_id, to_stop_id) DO UPDATE SET
  walk_distance_m = EXCLUDED.walk_distance_m,
  walk_minutes = EXCLUDED.walk_minutes,
  is_bidirectional = EXCLUDED.is_bidirectional,
  notes = EXCLUDED.notes;

INSERT INTO data_sources (
  code, mode, region_code, service_label, source_name, source_url,
  license, verified_at, coverage_notes, doc_path, status
) VALUES
  ('sby-suroboyo-bus', 'suroboyo_bus', 'surabaya_raya', 'Suroboyo Bus',
   'OpenStreetMap contributors dan Pemerintah Kota Surabaya', 'https://www.openstreetmap.org/relation/9788759',
   'ODbL 1.0 (OSM)', DATE '2026-12-08',
   '46 halte unik dalam dua arah Purabaya–Rajawali. Perpanjangan ke Tanjung Perak dan koridor lain belum tercakup.',
   'data/surabaya_bus_sources.md', 'partial'),
  ('jtm-trans-jatim', 'trans_jatim', 'surabaya_raya', 'Trans Jatim reguler',
   'OpenStreetMap contributors dan Pemerintah Provinsi Jawa Timur', 'https://www.openstreetmap.org/relation/17520665',
   'ODbL 1.0 (OSM)', DATE '2026-12-08',
   '55 halte unik pada K1, K2, dan K3. Satu arah terpetakan per koridor. K4–K7 belum tercakup.',
   'data/surabaya_bus_sources.md', 'partial')
ON CONFLICT (code) DO UPDATE SET
  mode = EXCLUDED.mode,
  region_code = EXCLUDED.region_code,
  service_label = EXCLUDED.service_label,
  source_name = EXCLUDED.source_name,
  source_url = EXCLUDED.source_url,
  license = EXCLUDED.license,
  verified_at = EXCLUDED.verified_at,
  coverage_notes = EXCLUDED.coverage_notes,
  doc_path = EXCLUDED.doc_path,
  status = EXCLUDED.status,
  updated_at = NOW();

COMMIT;

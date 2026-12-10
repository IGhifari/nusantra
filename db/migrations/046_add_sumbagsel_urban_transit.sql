-- Transit perkotaan Sumbagsel (Palembang): LRT Sumatera Selatan DJKA <-> Bandara SMB II.
-- Sumber: OpenStreetMap relation/9732461 & relation/9732463 (ODbL 1.0), tarif KAI/BPKARSS.
-- Idempoten: ON CONFLICT + DELETE route_stops per rute. Mode eksisting 'lrt' (tanpa mode baru).
-- Coverage gap (tanpa relasi bus OSM): Trans Musi Jaya/Teman Bus, Feeder LRT Musi Emas, Trans Lampung.
-- Tidak ada transfer baru: Stasiun Kertapati berjarak >= 3,3 km dari stasiun LRT terdekat (Ampera).
-- Lihat data/sumbagsel_urban_sources.md.
BEGIN;

-- 1. Stops: 13 stasiun LRT Sumsel (node stop relasi arah DJKA -> Bandara)
INSERT INTO stops (external_id, code, name, mode, region_code, latitude, longitude, metadata, is_active) VALUES
  ('sumbagsel:lrt:DJKA', 'DJKA', 'LRT DJKA', 'lrt', 'sumbagsel', -3.0315276, 104.7902294, '{"operator":"kai","service":"lrt_sumsel","code":"DJKA","osm_node_id":8072001339,"distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('sumbagsel:lrt:JKB', 'JKB', 'LRT Jakabaring', 'lrt', 'sumbagsel', -3.0231378, 104.7846081, '{"operator":"kai","service":"lrt_sumsel","code":"JKB","osm_node_id":8072002037,"distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('sumbagsel:lrt:PLR', 'PLR', 'LRT Polresta', 'lrt', 'sumbagsel', -3.0050709, 104.7724922, '{"operator":"kai","service":"lrt_sumsel","code":"PLR","osm_node_id":8072001338,"distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('sumbagsel:lrt:AMP', 'AMP', 'LRT Ampera', 'lrt', 'sumbagsel', -2.9890068, 104.7619798, '{"operator":"kai","service":"lrt_sumsel","code":"AMP","osm_node_id":8072002035,"distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('sumbagsel:lrt:CND', 'CND', 'LRT Cinde', 'lrt', 'sumbagsel', -2.9807267, 104.7561163, '{"operator":"kai","service":"lrt_sumsel","code":"CND","osm_node_id":8072001335,"distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('sumbagsel:lrt:DSH', 'DSH', 'LRT Dishub', 'lrt', 'sumbagsel', -2.9785019, 104.7489425, '{"operator":"kai","service":"lrt_sumsel","code":"DSH","osm_node_id":8072001226,"distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('sumbagsel:lrt:BMS', 'BMS', 'LRT Bumi Sriwijaya', 'lrt', 'sumbagsel', -2.9770963, 104.7449555, '{"operator":"kai","service":"lrt_sumsel","code":"BMS","osm_node_id":8072002034,"distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('sumbagsel:lrt:DMG', 'DMG', 'LRT Demang', 'lrt', 'sumbagsel', -2.9644575, 104.7358018, '{"operator":"kai","service":"lrt_sumsel","code":"DMG","osm_node_id":8072002132,"distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('sumbagsel:lrt:GRD', 'GRD', 'LRT Garuda Dempo', 'lrt', 'sumbagsel', -2.9562892, 104.7358067, '{"operator":"kai","service":"lrt_sumsel","code":"GRD","osm_node_id":8072001918,"distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('sumbagsel:lrt:RSD', 'RSD', 'LRT RSUD', 'lrt', 'sumbagsel', -2.9477025, 104.7324495, '{"operator":"kai","service":"lrt_sumsel","code":"RSD","osm_node_id":8072001334,"distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('sumbagsel:lrt:PTK', 'PTK', 'LRT Punti Kayu', 'lrt', 'sumbagsel', -2.9405114, 104.7240034, '{"operator":"kai","service":"lrt_sumsel","code":"PTK","osm_node_id":8072001125,"distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('sumbagsel:lrt:AHJ', 'AHJ', 'LRT Asrama Haji', 'lrt', 'sumbagsel', -2.9196364, 104.7117493, '{"operator":"kai","service":"lrt_sumsel","code":"AHJ","osm_node_id":8072002130,"distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('sumbagsel:lrt:BDR', 'BDR', 'LRT Bandara SMB II', 'lrt', 'sumbagsel', -2.8941487, 104.7059637, '{"operator":"kai","service":"lrt_sumsel","code":"BDR","osm_node_id":8068427185,"distance_source":"haversine_osm","airport":true}'::jsonb, TRUE)
ON CONFLICT (external_id) DO UPDATE SET
  code = EXCLUDED.code, name = EXCLUDED.name, mode = EXCLUDED.mode, region_code = EXCLUDED.region_code,
  latitude = EXCLUDED.latitude, longitude = EXCLUDED.longitude, metadata = EXCLUDED.metadata,
  is_active = TRUE, updated_at = NOW();

-- 2. Route: 1 rute LRT Sumsel
INSERT INTO routes (external_id, code, name, mode, region_code, color_hex, avg_headway_minutes, avg_stop_minutes, is_active) VALUES
  ('sumbagsel:lrt:sumsel', 'LRT-SS', 'LRT Sumatera Selatan (DJKA - Bandara SMB II)', 'lrt', 'sumbagsel', '#C2410C', 15, 4, TRUE)
ON CONFLICT (external_id) DO UPDATE SET
  code = EXCLUDED.code, name = EXCLUDED.name, mode = EXCLUDED.mode, region_code = EXCLUDED.region_code,
  color_hex = EXCLUDED.color_hex, avg_headway_minutes = EXCLUDED.avg_headway_minutes,
  avg_stop_minutes = EXCLUDED.avg_stop_minutes, is_active = TRUE, updated_at = NOW();

-- 3. Route stops: 26 baris (13 per arah); 4 menit per segmen, tempuh 48 menit (estimasi)
DELETE FROM route_stops WHERE route_id IN (SELECT id FROM routes WHERE external_id = 'sumbagsel:lrt:sumsel');
WITH ordered(route_ext, direction_id, stop_ext, seq, minutes) AS (VALUES
  ('sumbagsel:lrt:sumsel', 0, 'sumbagsel:lrt:DJKA', 1, 0),
  ('sumbagsel:lrt:sumsel', 0, 'sumbagsel:lrt:JKB', 2, 4),
  ('sumbagsel:lrt:sumsel', 0, 'sumbagsel:lrt:PLR', 3, 4),
  ('sumbagsel:lrt:sumsel', 0, 'sumbagsel:lrt:AMP', 4, 4),
  ('sumbagsel:lrt:sumsel', 0, 'sumbagsel:lrt:CND', 5, 4),
  ('sumbagsel:lrt:sumsel', 0, 'sumbagsel:lrt:DSH', 6, 4),
  ('sumbagsel:lrt:sumsel', 0, 'sumbagsel:lrt:BMS', 7, 4),
  ('sumbagsel:lrt:sumsel', 0, 'sumbagsel:lrt:DMG', 8, 4),
  ('sumbagsel:lrt:sumsel', 0, 'sumbagsel:lrt:GRD', 9, 4),
  ('sumbagsel:lrt:sumsel', 0, 'sumbagsel:lrt:RSD', 10, 4),
  ('sumbagsel:lrt:sumsel', 0, 'sumbagsel:lrt:PTK', 11, 4),
  ('sumbagsel:lrt:sumsel', 0, 'sumbagsel:lrt:AHJ', 12, 4),
  ('sumbagsel:lrt:sumsel', 0, 'sumbagsel:lrt:BDR', 13, 4),
  ('sumbagsel:lrt:sumsel', 1, 'sumbagsel:lrt:BDR', 1, 0),
  ('sumbagsel:lrt:sumsel', 1, 'sumbagsel:lrt:AHJ', 2, 4),
  ('sumbagsel:lrt:sumsel', 1, 'sumbagsel:lrt:PTK', 3, 4),
  ('sumbagsel:lrt:sumsel', 1, 'sumbagsel:lrt:RSD', 4, 4),
  ('sumbagsel:lrt:sumsel', 1, 'sumbagsel:lrt:GRD', 5, 4),
  ('sumbagsel:lrt:sumsel', 1, 'sumbagsel:lrt:DMG', 6, 4),
  ('sumbagsel:lrt:sumsel', 1, 'sumbagsel:lrt:BMS', 7, 4),
  ('sumbagsel:lrt:sumsel', 1, 'sumbagsel:lrt:DSH', 8, 4),
  ('sumbagsel:lrt:sumsel', 1, 'sumbagsel:lrt:CND', 9, 4),
  ('sumbagsel:lrt:sumsel', 1, 'sumbagsel:lrt:AMP', 10, 4),
  ('sumbagsel:lrt:sumsel', 1, 'sumbagsel:lrt:PLR', 11, 4),
  ('sumbagsel:lrt:sumsel', 1, 'sumbagsel:lrt:JKB', 12, 4),
  ('sumbagsel:lrt:sumsel', 1, 'sumbagsel:lrt:DJKA', 13, 4)
), points AS (
  SELECT r.id AS route_id, s.id AS stop_id, o.direction_id, o.seq, o.minutes, s.geom,
         LAG(s.geom) OVER (PARTITION BY r.id, o.direction_id ORDER BY o.seq) AS prev_geom
  FROM ordered o
  JOIN routes r ON r.external_id = o.route_ext
  JOIN stops s ON s.external_id = o.stop_ext
), distances AS (
  SELECT *, COALESCE(ROUND((ST_DistanceSphere(prev_geom::geometry, geom::geometry) / 1000.0)::numeric, 2), 0) AS km
  FROM points
)
INSERT INTO route_stops (route_id, stop_id, direction_id, stop_sequence, distance_from_prev_km, cumulative_distance_km, est_minutes_from_prev)
SELECT route_id, stop_id, direction_id, seq, km,
       SUM(km) OVER (PARTITION BY route_id, direction_id ORDER BY seq), minutes
FROM distances
ON CONFLICT (route_id, direction_id, stop_sequence) DO UPDATE SET
  stop_id = EXCLUDED.stop_id, distance_from_prev_km = EXCLUDED.distance_from_prev_km,
  cumulative_distance_km = EXCLUDED.cumulative_distance_km, est_minutes_from_prev = EXCLUDED.est_minutes_from_prev;

-- 4. Service window (WIB): 05:05-20:43, headway 15-18 menit (dimodelkan 15, asumsi)
INSERT INTO route_service_windows (route_id, day_type, start_minute, end_minute, headway_minutes, is_assumed, source_name, source_url, verified_at, notes)
SELECT id, 'all', 305, 1243, 15, TRUE, 'KAI Divre III / BPKARSS', 'https://www.kai.id/', DATE '2026-12-10',
       'Operasional 05:05-20:43 WIB; headway 15-18 menit; tempuh Bandara-DJKA 47-49 menit (estimasi).'
FROM routes WHERE external_id = 'sumbagsel:lrt:sumsel'
ON CONFLICT (route_id, day_type, start_minute, end_minute) DO UPDATE SET
  headway_minutes = EXCLUDED.headway_minutes, is_assumed = EXCLUDED.is_assumed,
  notes = EXCLUDED.notes, verified_at = EXCLUDED.verified_at;

-- 5. Fares: 2-tier, khusus region sumbagsel (bukan JakLingko / LRT Jabodebek / LRT Jakarta)
INSERT INTO fares (code, mode, region_code, service_name, scheme, base_fare_idr, step_fare_idr, max_fare_idr, active_hours, valid_from, is_active, notes) VALUES
  ('SMB-LRT-REG', 'lrt', 'sumbagsel', 'LRT Sumsel antar-stasiun non-bandara', 'flat', 5000, 0, 5000, '05:05-20:43', DATE '2026-01-01', TRUE,
   'Tarif bersubsidi Rp5.000 untuk perjalanan yang tidak naik/turun di Stasiun Bandara SMB II.'),
  ('SMB-LRT-BANDARA', 'lrt', 'sumbagsel', 'LRT Sumsel ke/dari Bandara SMB II', 'flat', 10000, 0, 10000, '05:05-20:43', DATE '2026-01-01', TRUE,
   'Tarif Rp10.000 bila naik atau turun di Stasiun Bandara Sultan Mahmud Badaruddin II.')
ON CONFLICT (code) DO UPDATE SET
  base_fare_idr = EXCLUDED.base_fare_idr, max_fare_idr = EXCLUDED.max_fare_idr,
  service_name = EXCLUDED.service_name, notes = EXCLUDED.notes, is_active = TRUE, updated_at = NOW();

-- 6. Data sources
INSERT INTO data_sources (code, mode, region_code, service_label, source_name, source_url, license, verified_at, coverage_notes, doc_path, status) VALUES
  ('sumbagsel-lrt-osm', 'lrt', 'sumbagsel', 'LRT Sumatera Selatan', 'OpenStreetMap contributors', 'https://www.openstreetmap.org/relation/9732461', 'ODbL 1.0', DATE '2026-12-10',
   '13 stasiun dan 2 arah relasi light_rail (9732461, 9732463); waktu tempuh per segmen estimasi.', 'data/sumbagsel_urban_sources.md', 'verified'),
  ('sumbagsel-lrt-fare', 'lrt', 'sumbagsel', 'Tarif LRT Sumatera Selatan', 'KAI Divre III / BPKARSS', 'https://www.kai.id/', NULL, DATE '2026-12-10',
   'Rp5.000 antar-stasiun non-bandara; Rp10.000 ke/dari Bandara SMB II.', 'data/sumbagsel_urban_sources.md', 'partial')
ON CONFLICT (code) DO UPDATE SET
  coverage_notes = EXCLUDED.coverage_notes, verified_at = EXCLUDED.verified_at,
  source_url = EXCLUDED.source_url, doc_path = EXCLUDED.doc_path, status = EXCLUDED.status, updated_at = NOW();


-- 7. Route shapes (batch 6): 2 arah rel LRT Sumsel, OSM ODbL 1.0.
INSERT INTO route_shapes (route_id, direction_id, geom, source_type, source_ref, source_url, license, original_vertices, simplified_vertices, verified_at)
SELECT r.id, 0, ST_GeomFromText('LINESTRING(104.7910447 -3.0327431,104.7842302 -3.0225731,104.7838575 -3.0210221,104.7825438 -3.0200658,104.7717921 -3.0040235,104.7701480 -3.0012218,104.7661835 -2.9954574,104.7614501 -2.9881989,104.7605355 -2.9873037,104.7552764 -2.9794786,104.7546999 -2.9785729,104.7541810 -2.9773091,104.7538578 -2.9771198,104.7534528 -2.9771123,104.7502012 -2.9778496,104.7473966 -2.9794018,104.7467792 -2.9794511,104.7464042 -2.9791184,104.7459980 -2.9777532,104.7416123 -2.9748748,104.7400593 -2.9732142,104.7386776 -2.9712624,104.7339084 -2.9694744,104.7336086 -2.9692420,104.7334732 -2.9688629,104.7335191 -2.9685457,104.7343363 -2.9673942,104.7365574 -2.9629819,104.7376667 -2.9610209,104.7377644 -2.9605049,104.7375972 -2.9600318,104.7367596 -2.9587873,104.7320287 -2.9467612,104.7306093 -2.9447429,104.7290443 -2.9433034,104.7220969 -2.9394772,104.7203215 -2.9379592,104.7190481 -2.9358854,104.7170392 -2.9304989,104.7154748 -2.9276705,104.7146173 -2.9265445,104.7114853 -2.9234353,104.7113623 -2.9231121,104.7124187 -2.9140503,104.7127436 -2.9128941,104.7133607 -2.9119226,104.7143744 -2.9110721,104.7161237 -2.9102178,104.7208850 -2.9089796,104.7256228 -2.9074355,104.7264052 -2.9069204,104.7270241 -2.9062360,104.7275885 -2.9051724,104.7276016 -2.9043547,104.7272310 -2.9039777,104.7243501 -2.9031450,104.7149327 -2.8993863,104.7141422 -2.8988896,104.7132732 -2.8978757,104.7125611 -2.8973013,104.7080715 -2.8953722,104.7068693 -2.8945427,104.7052382 -2.8938342)', 4326), 'osm_relation', 'relation/9732461',
       'https://api.openstreetmap.org/api/0.6/relation/9732461/full.json', 'ODbL 1.0', 387, 63, DATE '2026-12-10'
FROM routes r WHERE r.external_id = 'sumbagsel:lrt:sumsel'
ON CONFLICT (route_id, direction_id) DO UPDATE SET
  geom = EXCLUDED.geom, source_type = EXCLUDED.source_type, source_ref = EXCLUDED.source_ref,
  source_url = EXCLUDED.source_url, license = EXCLUDED.license,
  original_vertices = EXCLUDED.original_vertices, simplified_vertices = EXCLUDED.simplified_vertices,
  verified_at = EXCLUDED.verified_at;
INSERT INTO route_shapes (route_id, direction_id, geom, source_type, source_ref, source_url, license, original_vertices, simplified_vertices, verified_at)
SELECT r.id, 1, ST_GeomFromText('LINESTRING(104.7052230 -2.8938675,104.7068524 -2.8945747,104.7079293 -2.8953448,104.7125427 -2.8973325,104.7132468 -2.8979004,104.7141185 -2.8989170,104.7149178 -2.8994192,104.7243378 -2.9031789,104.7272158 -2.9040106,104.7275685 -2.9043696,104.7275537 -2.9051625,104.7269945 -2.9062153,104.7263816 -2.9068930,104.7256064 -2.9074033,104.7208750 -2.9089449,104.7161114 -2.9101838,104.7143559 -2.9110410,104.7133340 -2.9118982,104.7127104 -2.9128800,104.7123831 -2.9140439,104.7113213 -2.9231020,104.7115330 -2.9235390,104.7147933 -2.9267968,104.7158230 -2.9283236,104.7170053 -2.9305024,104.7190153 -2.9359041,104.7202932 -2.9379884,104.7220809 -2.9395007,104.7283731 -2.9428992,104.7292598 -2.9435146,104.7303419 -2.9444798,104.7309302 -2.9451720,104.7321589 -2.9470937,104.7367326 -2.9588049,104.7375680 -2.9600558,104.7377277 -2.9605047,104.7376335 -2.9610066,104.7365257 -2.9629647,104.7343048 -2.9673764,104.7334854 -2.9685322,104.7334371 -2.9688657,104.7335793 -2.9692635,104.7338931 -2.9695072,104.7386527 -2.9712952,104.7400314 -2.9732372,104.7415884 -2.9749019,104.7443658 -2.9768010,104.7458893 -2.9776957,104.7460744 -2.9779515,104.7463721 -2.9791354,104.7467664 -2.9794850,104.7474128 -2.9794341,104.7502103 -2.9778845,104.7534585 -2.9771479,104.7538474 -2.9771546,104.7541545 -2.9773341,104.7546682 -2.9785903,104.7552462 -2.9794984,104.7605073 -2.9873265,104.7614206 -2.9882198,104.7661534 -2.9954773,104.7701177 -3.0012415,104.7717619 -3.0040433,104.7825149 -3.0200875,104.7838265 -3.0210411,104.7841993 -3.0225919,104.7909880 -3.0327152)', 4326), 'osm_relation', 'relation/9732463',
       'https://api.openstreetmap.org/api/0.6/relation/9732463/full.json', 'ODbL 1.0', 389, 67, DATE '2026-12-10'
FROM routes r WHERE r.external_id = 'sumbagsel:lrt:sumsel'
ON CONFLICT (route_id, direction_id) DO UPDATE SET
  geom = EXCLUDED.geom, source_type = EXCLUDED.source_type, source_ref = EXCLUDED.source_ref,
  source_url = EXCLUDED.source_url, license = EXCLUDED.license,
  original_vertices = EXCLUDED.original_vertices, simplified_vertices = EXCLUDED.simplified_vertices,
  verified_at = EXCLUDED.verified_at;
INSERT INTO data_sources (code, mode, region_code, service_label, source_name, source_url, license, verified_at, coverage_notes, doc_path, status)
VALUES ('osm-route-shapes-batch6', 'all', 'jabodetabek', 'Geometri jalur peta Batch 6',
        'OpenStreetMap contributors / OSM API v0.6', 'https://www.openstreetmap.org/copyright',
        'ODbL 1.0', DATE '2026-12-10', '2 arah pada 1 rute; relasi way terhubung dan disederhanakan 8 m.',
        'data/route_shapes_sources.md', 'verified')
ON CONFLICT (code) DO UPDATE SET coverage_notes = EXCLUDED.coverage_notes,
    doc_path = EXCLUDED.doc_path, verified_at = EXCLUDED.verified_at;
COMMIT;

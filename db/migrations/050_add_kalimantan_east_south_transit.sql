-- Kalimantan Timur & Selatan: Bacitra, Trans Banjarbakula, DAMRI antarkota.
-- Keputusan 8A-8D (11 Des 2026): mode baru bacitra & trans_banjarbakula; WITA Asia/Makassar;
-- kaltim/kalsel terisolasi (tanpa transfer lintas region); tanpa mengarang halte/shape.
-- Sumber: arusbawah.co, kaltimpost, temanbus, redBus, Nominatim; rincian di data/kalimantan_east_south_sources.md.
-- Idempoten: DO block CHECK + ON CONFLICT + DELETE route_stops per rute.

BEGIN;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='stops'::regclass
    AND conname='stops_mode_check' AND pg_get_constraintdef(oid) LIKE '%''bacitra''%') THEN
    ALTER TABLE stops DROP CONSTRAINT IF EXISTS stops_mode_check;
    ALTER TABLE stops ADD CONSTRAINT stops_mode_check CHECK (mode IN ('krl', 'transjakarta', 'mrt', 'lrt', 'ka_lokal', 'mjt', 'krl_diy', 'ka_yia', 'trans_jogja', 'bus_bodetabek', 'whoosh', 'trans_cirebon', 'damri', 'tmb', 'trans_semarang', 'trans_jateng', 'batik_solo_trans', 'trans_banyumas', 'suroboyo_bus', 'trans_jatim', 'trans_metro_dewata', 'trans_sarbagita', 'kapal_feri', 'bus_antarkota', 'trans_metro_pekanbaru', 'ka_bandara', 'bacitra', 'trans_banjarbakula'));
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='routes'::regclass
    AND conname='routes_mode_check' AND pg_get_constraintdef(oid) LIKE '%''bacitra''%') THEN
    ALTER TABLE routes DROP CONSTRAINT IF EXISTS routes_mode_check;
    ALTER TABLE routes ADD CONSTRAINT routes_mode_check CHECK (mode IN ('krl', 'transjakarta', 'mrt', 'lrt', 'ka_lokal', 'mjt', 'krl_diy', 'ka_yia', 'trans_jogja', 'bus_bodetabek', 'whoosh', 'trans_cirebon', 'damri', 'tmb', 'trans_semarang', 'trans_jateng', 'batik_solo_trans', 'trans_banyumas', 'suroboyo_bus', 'trans_jatim', 'trans_metro_dewata', 'trans_sarbagita', 'kapal_feri', 'bus_antarkota', 'trans_metro_pekanbaru', 'ka_bandara', 'bacitra', 'trans_banjarbakula'));
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='fares'::regclass
    AND conname='fares_mode_check' AND pg_get_constraintdef(oid) LIKE '%''bacitra''%') THEN
    ALTER TABLE fares DROP CONSTRAINT IF EXISTS fares_mode_check;
    ALTER TABLE fares ADD CONSTRAINT fares_mode_check CHECK (mode IN ('krl', 'transjakarta', 'mrt', 'lrt', 'ka_lokal', 'mjt', 'krl_diy', 'ka_yia', 'trans_jogja', 'bus_bodetabek', 'whoosh', 'trans_cirebon', 'damri', 'tmb', 'trans_semarang', 'trans_jateng', 'batik_solo_trans', 'trans_banyumas', 'suroboyo_bus', 'trans_jatim', 'trans_metro_dewata', 'trans_sarbagita', 'kapal_feri', 'bus_antarkota', 'trans_metro_pekanbaru', 'ka_bandara', 'bacitra', 'trans_banjarbakula'));
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='data_sources'::regclass
    AND conname='data_sources_mode_check' AND pg_get_constraintdef(oid) LIKE '%''bacitra''%') THEN
    ALTER TABLE data_sources DROP CONSTRAINT IF EXISTS data_sources_mode_check;
    ALTER TABLE data_sources ADD CONSTRAINT data_sources_mode_check CHECK (mode IN ('krl', 'transjakarta', 'mrt', 'lrt', 'ka_lokal', 'mjt', 'krl_diy', 'ka_yia', 'trans_jogja', 'bus_bodetabek', 'whoosh', 'trans_cirebon', 'damri', 'tmb', 'trans_semarang', 'trans_jateng', 'batik_solo_trans', 'trans_banyumas', 'suroboyo_bus', 'trans_jatim', 'trans_metro_dewata', 'trans_sarbagita', 'kapal_feri', 'bus_antarkota', 'trans_metro_pekanbaru', 'ka_bandara', 'bacitra', 'trans_banjarbakula', 'all'));
  END IF;
END $$;

INSERT INTO regions (code, name, island, timezone, center_lat, center_lng, default_zoom, status) VALUES
  ('kaltim', 'Kalimantan Timur', 'Kalimantan', 'Asia/Makassar', -1.27, 116.86, 10, 'active'),
  ('kalsel', 'Kalimantan Selatan', 'Kalimantan', 'Asia/Makassar', -3.32, 114.59, 10, 'active')
ON CONFLICT (code) DO UPDATE SET
  name = EXCLUDED.name, timezone = EXCLUDED.timezone,
  center_lat = EXCLUDED.center_lat, center_lng = EXCLUDED.center_lng,
  status = EXCLUDED.status;

INSERT INTO stops (external_id, code, name, mode, region_code, latitude, longitude, metadata, is_active) VALUES
  -- Bacitra (Nominatim/OSM 11 Des 2026)
  ('kaltim:bacitra:semayang', 'BTR-SMG', 'Pelabuhan Semayang', 'bacitra', 'kaltim', -1.2734299, 116.8054346,
   '{"source":"Nominatim","operator":"Bacitra","corridor":"K1"}'::jsonb, TRUE),
  ('kaltim:bacitra:sepinggan', 'BTR-SPG', 'Bandara Sepinggan', 'bacitra', 'kaltim', -1.2613485, 116.8980451,
   '{"source":"Nominatim","operator":"Bacitra","corridor":"K1"}'::jsonb, TRUE),
  ('kaltim:bacitra:klandasan', 'BTR-KLD', 'Gedung Parkir Klandasan', 'bacitra', 'kaltim', -1.2767492, 116.8329836,
   '{"source":"Nominatim","operator":"Bacitra"}'::jsonb, TRUE),
  ('kaltim:bacitra:lapangan-merdeka', 'BTR-LMD', 'Lapangan Merdeka', 'bacitra', 'kaltim', -1.2798950, 116.8130509,
   '{"source":"Nominatim","operator":"Bacitra"}'::jsonb, TRUE),
  ('kaltim:bacitra:simpang-plaza', 'BTR-SPB', 'Simpang Plaza Balikpapan', 'bacitra', 'kaltim', -1.2772064, 116.8378511,
   '{"source":"Nominatim","operator":"Bacitra"}'::jsonb, TRUE),
  ('kaltim:bacitra:markoni', 'BTR-MRK', 'SAMSAT Markoni', 'bacitra', 'kaltim', -1.2745007, 116.8475980,
   '{"source":"Nominatim","operator":"Bacitra"}'::jsonb, TRUE),
  ('kaltim:bacitra:bca', 'BTR-BCA', 'Halte BCA Balikpapan', 'bacitra', 'kaltim', -1.2765167, 116.8411705,
   '{"source":"Nominatim","operator":"Bacitra"}'::jsonb, TRUE),
  ('kaltim:bacitra:al-aqsha', 'BTR-AQS', 'Masjid Al-Aqsha', 'bacitra', 'kaltim', -1.2648228, 116.8857640,
   '{"source":"Nominatim","operator":"Bacitra"}'::jsonb, TRUE),
  ('kaltim:bacitra:sdn-007', 'BTR-S07', 'SDN 007 Balikpapan Selatan', 'bacitra', 'kaltim', -1.2610587, 116.8949158,
   '{"source":"Nominatim","operator":"Bacitra"}'::jsonb, TRUE),
  ('kaltim:bacitra:terminal-rasa', 'BTR-RSA', 'Terminal Rasa', 'bacitra', 'kaltim', -1.2771067, 116.8312151,
   '{"source":"Nominatim","operator":"Bacitra"}'::jsonb, TRUE),
  ('kaltim:bacitra:rs-pertamina', 'BTR-RSP', 'RS Pertamina Balikpapan', 'bacitra', 'kaltim', -1.2788470, 116.8185484,
   '{"source":"Nominatim","operator":"Bacitra"}'::jsonb, TRUE),
  ('kaltim:bacitra:melawai', 'BTR-MLW', 'Melawai Balikpapan', 'bacitra', 'kaltim', -1.2440714, 116.8983048,
   '{"source":"Nominatim","operator":"Bacitra"}'::jsonb, TRUE),
  ('kaltim:bacitra:batu-ampar', 'BTR-BTA', 'Terminal Batu Ampar', 'bacitra', 'kaltim', -1.2202593, 116.8568074,
   '{"source":"Nominatim","operator":"Bacitra","corridor":"K2"}'::jsonb, TRUE),
  ('kaltim:bacitra:simpang-batu-ampar', 'BTR-SBA', 'Simpang Batu Ampar', 'bacitra', 'kaltim', -1.2146841, 116.8572740,
   '{"source":"Nominatim","operator":"Bacitra"}'::jsonb, TRUE),
  ('kaltim:bacitra:pasar-butun', 'BTR-PBT', 'Pasar Butun', 'bacitra', 'kaltim', -1.2167517, 116.8594673,
   '{"source":"Nominatim","operator":"Bacitra"}'::jsonb, TRUE),
  ('kaltim:bacitra:grand-city', 'BTR-GCT', 'Grand City Balikpapan', 'bacitra', 'kaltim', -1.2182154, 116.8822254,
   '{"source":"Nominatim","operator":"Bacitra"}'::jsonb, TRUE),
  ('kaltim:bacitra:pln-mt-haryono', 'BTR-PLN', 'PLN MT Haryono', 'bacitra', 'kaltim', -1.2442459, 116.8720067,
   '{"source":"Nominatim","operator":"Bacitra"}'::jsonb, TRUE),
  ('kaltim:bacitra:siloam', 'BTR-SLM', 'RS Siloam Balikpapan', 'bacitra', 'kaltim', -1.2516623, 116.8699426,
   '{"source":"Nominatim","operator":"Bacitra"}'::jsonb, TRUE),
  ('kaltim:bacitra:setia-budi', 'BTR-SKB', 'SMK Setia Budi', 'bacitra', 'kaltim', -1.2275155, 116.8410784,
   '{"source":"Nominatim","operator":"Bacitra"}'::jsonb, TRUE),
  ('kaltim:bacitra:damai', 'BTR-DMB', 'Terminal Damai', 'bacitra', 'kaltim', -1.2720647, 116.8552765,
   '{"source":"Nominatim","operator":"Bacitra"}'::jsonb, TRUE),
  ('kaltim:bacitra:po-pulau-indah', 'BTR-PPI', 'PO Pulau Indah', 'bacitra', 'kaltim', -1.2242393, 116.8443681,
   '{"source":"Nominatim","operator":"Bacitra"}'::jsonb, TRUE),
  -- Trans Banjarbakula (Nominatim 11 Des 2026)
  ('kalsel:bbk:gambut-barakat', 'BBK-GMB', 'Terminal Gambut Barakat KM17', 'trans_banjarbakula', 'kalsel', -3.4306420, 114.6805429,
   '{"source":"Nominatim","operator":"Trans Banjarbakula","corridor":"1B"}'::jsonb, TRUE),
  ('kalsel:bbk:taman-siring', 'BBK-TSR', 'Taman Siring 0 Km', 'trans_banjarbakula', 'kalsel', -3.3150739, 114.5925353,
   '{"source":"Nominatim","operator":"Trans Banjarbakula","corridor":"1B"}'::jsonb, TRUE),
  ('kalsel:bbk:km6', 'BBK-KM6', 'Terminal Induk KM6', 'trans_banjarbakula', 'kalsel', -3.3477434, 114.6269663,
   '{"source":"Nominatim","operator":"Trans Banjarbakula","corridor":"3"}'::jsonb, TRUE),
  ('kalsel:bbk:karang-jati', 'BBK-KRJ', 'Karang Jati', 'trans_banjarbakula', 'kalsel', -3.3283965, 114.6044869,
   '{"source":"Nominatim","operator":"Trans Banjarbakula"}'::jsonb, TRUE),
  ('kalsel:bbk:syamsudin-noor', 'BBK-SNO', 'Bandara Syamsudin Noor', 'trans_banjarbakula', 'kalsel', -3.4412117, 114.7572252,
   '{"source":"Nominatim","operator":"Trans Banjarbakula"}'::jsonb, TRUE),
  ('kalsel:bbk:simpang-empat', 'BBK-SEP', 'Simpang Empat Banjarbaru', 'trans_banjarbakula', 'kalsel', -3.4446421, 114.8480755,
   '{"source":"Nominatim","operator":"Trans Banjarbakula"}'::jsonb, TRUE),
  -- DAMRI antarkota (terminal terverifikasi; mode damri)
  ('kaltim:damri:ikn', 'DMR-IKN', 'IKN Nusantara (DAMRI)', 'damri', 'kaltim', -0.9730669, 116.7087104,
   '{"source":"Nominatim","operator":"DAMRI","route":"Batu Ampar-IKN"}'::jsonb, TRUE),
  ('kaltim:damri:samarinda', 'DMR-SMQ', 'Terminal Sungai Kunjang Samarinda', 'damri', 'kaltim', -0.5295965, 117.1106732,
   '{"source":"Nominatim","operator":"DAMRI","route":"Batu Ampar-Samarinda"}'::jsonb, TRUE),
  ('kalsel:damri:gambut', 'DMR-GMB', 'DAMRI Gambut Barakat', 'damri', 'kalsel', -3.4306420, 114.6805429,
   '{"source":"Nominatim","operator":"DAMRI","route":"Batu Ampar-Banjarmasin"}'::jsonb, TRUE)
ON CONFLICT (external_id) DO UPDATE SET
  code = EXCLUDED.code, name = EXCLUDED.name, mode = EXCLUDED.mode, region_code = EXCLUDED.region_code,
  latitude = EXCLUDED.latitude, longitude = EXCLUDED.longitude, metadata = EXCLUDED.metadata,
  is_active = TRUE, updated_at = NOW();

INSERT INTO routes (external_id, code, name, mode, region_code, color_hex, avg_headway_minutes, avg_stop_minutes, is_active) VALUES
  ('kaltim:bacitra:k1', 'K1', 'Bacitra K1 Semayang–Sepinggan', 'bacitra', 'kaltim', '#92400E', 15, 2, TRUE),
  ('kaltim:bacitra:k2a', 'K2A', 'Bacitra K2A Batu Ampar–MT Haryono', 'bacitra', 'kaltim', '#92400E', 15, 2, TRUE),
  ('kaltim:bacitra:k2b', 'K2B', 'Bacitra K2B Batu Ampar–Ahmad Yani', 'bacitra', 'kaltim', '#92400E', 15, 2, TRUE),
  ('kalsel:bbk:1b', '1B', 'Trans Banjarbakula 1B Gambut–Taman Siring', 'trans_banjarbakula', 'kalsel', '#5B21B6', 20, 3, TRUE),
  ('kalsel:bbk:3', '3', 'Trans Banjarbakula 3 Terminal KM6', 'trans_banjarbakula', 'kalsel', '#5B21B6', 20, 3, TRUE),
  ('kaltim:damri:ikn', 'DM-IKN', 'DAMRI Batu Ampar–IKN', 'damri', 'kaltim', '#1E3A8A', 60, 45, TRUE),
  ('kaltim:damri:samarinda', 'DM-SMQ', 'DAMRI Batu Ampar–Samarinda', 'damri', 'kaltim', '#1E3A8A', 60, 120, TRUE),
  ('kalsel:damri:banjarmasin', 'DM-BJM', 'DAMRI Batu Ampar–Banjarmasin', 'damri', 'kalsel', '#1E3A8A', 90, 180, TRUE)
ON CONFLICT (external_id) DO UPDATE SET
  code = EXCLUDED.code, name = EXCLUDED.name, mode = EXCLUDED.mode, region_code = EXCLUDED.region_code,
  color_hex = EXCLUDED.color_hex, avg_headway_minutes = EXCLUDED.avg_headway_minutes,
  avg_stop_minutes = EXCLUDED.avg_stop_minutes, is_active = TRUE, updated_at = NOW();

DELETE FROM route_stops WHERE route_id IN (
  SELECT id FROM routes WHERE external_id IN (
    'kaltim:bacitra:k1', 'kaltim:bacitra:k2a', 'kaltim:bacitra:k2b',
    'kalsel:bbk:1b', 'kalsel:bbk:3',
    'kaltim:damri:ikn', 'kaltim:damri:samarinda', 'kalsel:damri:banjarmasin'
  )
);

WITH ordered(route_ext, direction_id, stop_ext, seq, minutes) AS (VALUES
  -- K1 Semayang → Sepinggan (urutan geografis utara–timur)
  ('kaltim:bacitra:k1', 0, 'kaltim:bacitra:semayang', 1, 0),
  ('kaltim:bacitra:k1', 0, 'kaltim:bacitra:rs-pertamina', 2, 6),
  ('kaltim:bacitra:k1', 0, 'kaltim:bacitra:lapangan-merdeka', 3, 4),
  ('kaltim:bacitra:k1', 0, 'kaltim:bacitra:terminal-rasa', 4, 3),
  ('kaltim:bacitra:k1', 0, 'kaltim:bacitra:klandasan', 5, 2),
  ('kaltim:bacitra:k1', 0, 'kaltim:bacitra:simpang-plaza', 6, 2),
  ('kaltim:bacitra:k1', 0, 'kaltim:bacitra:bca', 7, 2),
  ('kaltim:bacitra:k1', 0, 'kaltim:bacitra:markoni', 8, 2),
  ('kaltim:bacitra:k1', 0, 'kaltim:bacitra:damai', 9, 3),
  ('kaltim:bacitra:k1', 0, 'kaltim:bacitra:al-aqsha', 10, 6),
  ('kaltim:bacitra:k1', 0, 'kaltim:bacitra:sdn-007', 11, 2),
  ('kaltim:bacitra:k1', 0, 'kaltim:bacitra:sepinggan', 12, 3),
  ('kaltim:bacitra:k1', 1, 'kaltim:bacitra:sepinggan', 1, 0),
  ('kaltim:bacitra:k1', 1, 'kaltim:bacitra:sdn-007', 2, 3),
  ('kaltim:bacitra:k1', 1, 'kaltim:bacitra:al-aqsha', 3, 2),
  ('kaltim:bacitra:k1', 1, 'kaltim:bacitra:damai', 4, 6),
  ('kaltim:bacitra:k1', 1, 'kaltim:bacitra:markoni', 5, 3),
  ('kaltim:bacitra:k1', 1, 'kaltim:bacitra:bca', 6, 2),
  ('kaltim:bacitra:k1', 1, 'kaltim:bacitra:simpang-plaza', 7, 2),
  ('kaltim:bacitra:k1', 1, 'kaltim:bacitra:klandasan', 8, 2),
  ('kaltim:bacitra:k1', 1, 'kaltim:bacitra:terminal-rasa', 9, 2),
  ('kaltim:bacitra:k1', 1, 'kaltim:bacitra:lapangan-merdeka', 10, 3),
  ('kaltim:bacitra:k1', 1, 'kaltim:bacitra:rs-pertamina', 11, 4),
  ('kaltim:bacitra:k1', 1, 'kaltim:bacitra:semayang', 12, 6),
  -- K2A Batu Ampar → MT Haryono (subset)
  ('kaltim:bacitra:k2a', 0, 'kaltim:bacitra:batu-ampar', 1, 0),
  ('kaltim:bacitra:k2a', 0, 'kaltim:bacitra:po-pulau-indah', 2, 2),
  ('kaltim:bacitra:k2a', 0, 'kaltim:bacitra:simpang-batu-ampar', 3, 3),
  ('kaltim:bacitra:k2a', 0, 'kaltim:bacitra:pasar-butun', 4, 2),
  ('kaltim:bacitra:k2a', 0, 'kaltim:bacitra:setia-budi', 5, 4),
  ('kaltim:bacitra:k2a', 0, 'kaltim:bacitra:pln-mt-haryono', 6, 8),
  ('kaltim:bacitra:k2a', 0, 'kaltim:bacitra:siloam', 7, 3),
  ('kaltim:bacitra:k2a', 1, 'kaltim:bacitra:siloam', 1, 0),
  ('kaltim:bacitra:k2a', 1, 'kaltim:bacitra:pln-mt-haryono', 2, 3),
  ('kaltim:bacitra:k2a', 1, 'kaltim:bacitra:setia-budi', 3, 8),
  ('kaltim:bacitra:k2a', 1, 'kaltim:bacitra:pasar-butun', 4, 4),
  ('kaltim:bacitra:k2a', 1, 'kaltim:bacitra:simpang-batu-ampar', 5, 2),
  ('kaltim:bacitra:k2a', 1, 'kaltim:bacitra:po-pulau-indah', 6, 3),
  ('kaltim:bacitra:k2a', 1, 'kaltim:bacitra:batu-ampar', 7, 2),
  -- K2B Batu Ampar → Ahmad Yani (subset ujung)
  ('kaltim:bacitra:k2b', 0, 'kaltim:bacitra:batu-ampar', 1, 0),
  ('kaltim:bacitra:k2b', 0, 'kaltim:bacitra:grand-city', 2, 8),
  ('kaltim:bacitra:k2b', 1, 'kaltim:bacitra:grand-city', 1, 0),
  ('kaltim:bacitra:k2b', 1, 'kaltim:bacitra:batu-ampar', 2, 8),
  -- Banjarbakula 1B Gambut → Taman Siring
  ('kalsel:bbk:1b', 0, 'kalsel:bbk:gambut-barakat', 1, 0),
  ('kalsel:bbk:1b', 0, 'kalsel:bbk:karang-jati', 2, 12),
  ('kalsel:bbk:1b', 0, 'kalsel:bbk:km6', 3, 8),
  ('kalsel:bbk:1b', 0, 'kalsel:bbk:taman-siring', 4, 10),
  ('kalsel:bbk:1b', 1, 'kalsel:bbk:taman-siring', 1, 0),
  ('kalsel:bbk:1b', 1, 'kalsel:bbk:km6', 2, 10),
  ('kalsel:bbk:1b', 1, 'kalsel:bbk:karang-jati', 3, 8),
  ('kalsel:bbk:1b', 1, 'kalsel:bbk:gambut-barakat', 4, 12),
  -- Banjarbakula 3 KM6
  ('kalsel:bbk:3', 0, 'kalsel:bbk:km6', 1, 0),
  ('kalsel:bbk:3', 0, 'kalsel:bbk:karang-jati', 2, 6),
  ('kalsel:bbk:3', 1, 'kalsel:bbk:karang-jati', 1, 0),
  ('kalsel:bbk:3', 1, 'kalsel:bbk:km6', 2, 6),
  -- DAMRI Batu Ampar ↔ IKN
  ('kaltim:damri:ikn', 0, 'kaltim:bacitra:batu-ampar', 1, 0),
  ('kaltim:damri:ikn', 0, 'kaltim:damri:ikn', 2, 90),
  ('kaltim:damri:ikn', 1, 'kaltim:damri:ikn', 1, 0),
  ('kaltim:damri:ikn', 1, 'kaltim:bacitra:batu-ampar', 2, 90),
  -- DAMRI Batu Ampar ↔ Samarinda
  ('kaltim:damri:samarinda', 0, 'kaltim:bacitra:batu-ampar', 1, 0),
  ('kaltim:damri:samarinda', 0, 'kaltim:damri:samarinda', 2, 180),
  ('kaltim:damri:samarinda', 1, 'kaltim:damri:samarinda', 1, 0),
  ('kaltim:damri:samarinda', 1, 'kaltim:bacitra:batu-ampar', 2, 180),
  -- DAMRI Batu Ampar ↔ Banjarmasin (Gambut)
  ('kalsel:damri:banjarmasin', 0, 'kaltim:bacitra:batu-ampar', 1, 0),
  ('kalsel:damri:banjarmasin', 0, 'kalsel:damri:gambut', 2, 300),
  ('kalsel:damri:banjarmasin', 1, 'kalsel:damri:gambut', 1, 0),
  ('kalsel:damri:banjarmasin', 1, 'kaltim:bacitra:batu-ampar', 2, 300)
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
SELECT id, 'all', 330, 1220, 15, TRUE, 'Bacitra / arusbawah.co',
  'https://arusbawah.co/', DATE '2026-12-06',
  'Jam 05:30–20:20 WITA; headway perkiraan 15 mnt. Tarif berlaku 6 Des 2026 (PMK 79/2026).'
FROM routes WHERE external_id LIKE 'kaltim:bacitra:%'
UNION ALL
SELECT id, 'all', 285, 1170, 20, TRUE, 'Trans Banjarbakula / temanbus',
  'https://temanbus.com/banjarmasin', DATE '2026-12-11',
  'Koridor 1B/3; headway perkiraan 20 mnt; jam resmi operator (subset).'
FROM routes WHERE external_id LIKE 'kalsel:bbk:%'
UNION ALL
SELECT id, 'all', 360, 1140, 60, TRUE, 'DAMRI / redBus',
  'https://www.redbus.id/', DATE '2026-12-11',
  'Antarkota Kaltim; jadwal harian estimasi; lintas hari → arrival_day_offset +1 bila dijadwalkan.'
FROM routes WHERE external_id LIKE 'kaltim:damri:%' OR external_id = 'kalsel:damri:banjarmasin'
ON CONFLICT (route_id, day_type, start_minute, end_minute) DO UPDATE SET
  headway_minutes = EXCLUDED.headway_minutes, is_assumed = EXCLUDED.is_assumed,
  notes = EXCLUDED.notes, verified_at = EXCLUDED.verified_at;

INSERT INTO fares (code, mode, region_code, service_name, scheme, base_fare_idr, step_fare_idr, max_fare_idr, valid_from, is_active, pricing_details, notes) VALUES
  ('KTI-BACITRA-SHRT', 'bacitra', 'kaltim', 'Bacitra jarak dekat', 'flat',
   2000, 0, 2000, DATE '2026-12-06', TRUE,
   '{"estimated": false}'::jsonb,
   'Tarif jarak dekat Rp2.000 berlaku 6 Des 2026 (PMK 79/2026 / arusbawah).'),
  ('KTI-BACITRA-LONG', 'bacitra', 'kaltim', 'Bacitra jarak jauh', 'flat',
   4500, 0, 4500, DATE '2026-12-06', TRUE,
   '{"estimated": false}'::jsonb,
   'Tarif jarak jauh Rp4.500 berlaku 6 Des 2026 (PMK 79/2026 / arusbawah).'),
  ('KSL-BANJARBAKULA', 'trans_banjarbakula', 'kalsel', 'Trans Banjarbakula', 'flat',
   5000, 0, 5000, DATE '2026-12-10', TRUE,
   '{"estimated": false}'::jsonb,
   'Tarif umum Rp5.000 (Wikipedia/temanbus 2026).'),
  ('KTI-DAMRI-IKN', 'damri', 'kaltim', 'DAMRI Batu Ampar–IKN', 'flat',
   43000, 0, 43000, DATE '2026-12-11', TRUE,
   '{"estimated": true}'::jsonb,
   'redBus Des 2026: Rp43.000; harga dinamis → fare_estimated.'),
  ('KTI-DAMRI-SMQ', 'damri', 'kaltim', 'DAMRI Batu Ampar–Samarinda', 'flat',
   160000, 0, 160000, DATE '2026-12-11', TRUE,
   '{"estimated": true}'::jsonb,
   'redBus Des 2026: Rp160.000; harga dinamis → fare_estimated.'),
  ('KTI-DAMRI-BJM', 'damri', 'kalsel', 'DAMRI Batu Ampar–Banjarmasin', 'flat',
   310000, 0, 310000, DATE '2026-12-11', TRUE,
   '{"estimated": true}'::jsonb,
   'redBus Des 2026: Rp310.000 (~20 jam); harga dinamis → fare_estimated.')
ON CONFLICT (code) DO UPDATE SET
  base_fare_idr = EXCLUDED.base_fare_idr, max_fare_idr = EXCLUDED.max_fare_idr,
  valid_from = EXCLUDED.valid_from,
  pricing_details = EXCLUDED.pricing_details, notes = EXCLUDED.notes,
  is_active = TRUE, updated_at = NOW();

INSERT INTO data_sources (code, mode, region_code, service_label, source_name, source_url, license, verified_at, coverage_notes, doc_path, status) VALUES
  ('kalimantan-bacitra', 'bacitra', 'kaltim', 'Bacitra Balikpapan K1/K2A/K2B', 'arusbawah.co / kaltimpost', 'https://arusbawah.co/', NULL, DATE '2026-12-06',
   'Tarif Rp4.500/Rp2.000 efektif 6 Des 2026; jam 05:30–20:20 WITA; subset halte Nominatim; tanpa OSM shapes.', 'data/kalimantan_east_south_sources.md', 'partial'),
  ('kalimantan-banjarbakula', 'trans_banjarbakula', 'kalsel', 'Trans Banjarbakula subset 1B/3', 'Wikipedia / temanbus / Dishub Kalsel', 'https://temanbus.com/banjarmasin', 'CC BY-SA', DATE '2026-12-11',
   '215 pemberhentian operator; subset terminal terverifikasi; tarif Rp5.000; tanpa shapes.', 'data/kalimantan_east_south_sources.md', 'partial'),
  ('kalimantan-damri-fare', 'damri', 'kaltim', 'DAMRI Balikpapan–IKN/Samarinda/Banjarmasin', 'redBus / DAMRI', 'https://www.redbus.id/', NULL, DATE '2026-12-11',
   'Rp43.000 / Rp160.000 / Rp310.000; fare_estimated=true; terminal terverifikasi Nominatim.', 'data/kalimantan_east_south_sources.md', 'partial')
ON CONFLICT (code) DO UPDATE SET
  coverage_notes = EXCLUDED.coverage_notes, verified_at = EXCLUDED.verified_at,
  status = EXCLUDED.status, updated_at = NOW();

COMMIT;

-- Jembatan bus antarkota Sumatra: Aceh↔Sumut (Batoh–Medan) dan Sumut↔Riau (Medan–Pekanbaru).
-- Opsi A (audit Langkah 0, 11 Des 2026): hanya koridor dengan boarding OSM + transfer PostGIS lolos.
-- Sumber: OpenStreetMap (ODbL 1.0), Nominatim, redBus/traveloka/operator 2026; rincian di data/sumatra_intercity_bridge_sources.md.
-- Gap jujur: tanpa relation route=bus AKAP di OSM (Overpass 502/mirror kosong) → tanpa route_shapes;
--   koridor Padang (sumbar↔riau/sumbagsel) ditunda: kandidat terminal >450 m dari stasiun eksisting.
-- Idempoten: ON CONFLICT + DELETE route_stops per rute. Transfer hanya baris yang lolos ST_DWithin ketat.

BEGIN;

-- 1. Titik naik bus_antarkota terverifikasi OSM (1 putaran survei Opsi B + audit awal)
INSERT INTO stops (external_id, name, mode, region_code, latitude, longitude, metadata, is_active) VALUES
  ('aceh:bus:1301314120', 'Terminal Bus Batoh', 'bus_antarkota', 'aceh', 5.5297499, 95.3288643,
   '{"osm_node_id":1301314120,"source":"OpenStreetMap","amenity":"bus_station","address":"Jl. Teuku Muhammad Hasan, Lamdom, Lueng Bata"}'::jsonb, TRUE),
  ('aceh:bus:4898349321', 'Banda Aceh - Medan (Langsa)', 'bus_antarkota', 'aceh', 4.4672728, 97.9758180,
   '{"osm_node_id":4898349321,"source":"OpenStreetMap","amenity":"bus_station","address":"Jl. Raya Medan Banda Aceh, Langsa Kota"}'::jsonb, TRUE),
  ('sumut:bus:4908742230', 'Medan-Banda Aceh', 'bus_antarkota', 'sumut', 3.5920999, 98.6270549,
   '{"osm_node_id":4908742230,"source":"OpenStreetMap","amenity":"bus_station","address":"Jl. Asrama, Sei Sikambing C II, Medan Helvetia"}'::jsonb, TRUE),
  ('sumut:bus:4310441891', 'Sempati Star', 'bus_antarkota', 'sumut', 3.5924213, 98.6269470,
   '{"osm_node_id":4310441891,"source":"OpenStreetMap","amenity":"bus_station","operator":"Sempati Star"}'::jsonb, TRUE),
  ('sumut:bus:3629165394', 'Terminal Binjai', 'bus_antarkota', 'sumut', 3.6095609, 98.4972656,
   '{"osm_node_id":3629165394,"source":"OpenStreetMap","amenity":"bus_station"}'::jsonb, TRUE),
  ('riau:bus:1290185426', 'Pasar Induk Terminal AKAP', 'bus_antarkota', 'riau', 0.5040973, 101.3885440,
   '{"osm_way_id":1290185426,"source":"OpenStreetMap","position":"way center","address":"Jl. Air Hitam, Bandar Raya, Payung Sekaki"}'::jsonb, TRUE)
ON CONFLICT (external_id) DO UPDATE SET
  name = EXCLUDED.name, mode = EXCLUDED.mode, region_code = EXCLUDED.region_code,
  latitude = EXCLUDED.latitude, longitude = EXCLUDED.longitude,
  metadata = EXCLUDED.metadata, is_active = TRUE, updated_at = NOW();

-- 2. Rute bus antarkota jembatan (tanpa shape: gap OSM AKAP)
INSERT INTO routes (external_id, code, name, mode, region_code, color_hex, avg_headway_minutes, avg_stop_minutes, is_active) VALUES
  ('aceh:bus:banda-aceh-medan', 'BA-M', 'Bus Banda Aceh - Medan (via Langsa)', 'bus_antarkota', 'aceh', '#704519', 120, 90, TRUE),
  ('sumut:bus:medan-pekanbaru', 'MP-B', 'Bus Medan - Pekanbaru (via Binjai)', 'bus_antarkota', 'sumut', '#145A73', 90, 120, TRUE)
ON CONFLICT (external_id) DO UPDATE SET
  code = EXCLUDED.code, name = EXCLUDED.name, mode = EXCLUDED.mode,
  region_code = EXCLUDED.region_code, color_hex = EXCLUDED.color_hex,
  avg_headway_minutes = EXCLUDED.avg_headway_minutes, avg_stop_minutes = EXCLUDED.avg_stop_minutes,
  is_active = TRUE, updated_at = NOW();

-- 3. Urutan pemberhentian (jarak haversine PostGIS; durasi = perkiraan operator)
DELETE FROM route_stops WHERE route_id IN (
  SELECT id FROM routes WHERE external_id IN ('aceh:bus:banda-aceh-medan', 'sumut:bus:medan-pekanbaru')
);
WITH ordered(route_ext, direction_id, stop_ext, seq, minutes) AS (VALUES
  ('aceh:bus:banda-aceh-medan', 0, 'aceh:bus:1301314120', 1, 0),
  ('aceh:bus:banda-aceh-medan', 0, 'aceh:bus:4898349321', 2, 330),
  ('aceh:bus:banda-aceh-medan', 0, 'sumut:bus:4908742230', 3, 130),
  ('aceh:bus:banda-aceh-medan', 1, 'sumut:bus:4908742230', 1, 0),
  ('aceh:bus:banda-aceh-medan', 1, 'aceh:bus:4898349321', 2, 130),
  ('aceh:bus:banda-aceh-medan', 1, 'aceh:bus:1301314120', 3, 330),
  ('sumut:bus:medan-pekanbaru', 0, 'sumut:bus:4310441891', 1, 0),
  ('sumut:bus:medan-pekanbaru', 0, 'sumut:bus:3629165394', 2, 30),
  ('sumut:bus:medan-pekanbaru', 0, 'riau:bus:1290185426', 3, 750),
  ('sumut:bus:medan-pekanbaru', 1, 'riau:bus:1290185426', 1, 0),
  ('sumut:bus:medan-pekanbaru', 1, 'sumut:bus:3629165394', 2, 750),
  ('sumut:bus:medan-pekanbaru', 1, 'sumut:bus:4310441891', 3, 30)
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

-- 4. Jendela layanan (acuan keberangkatan operator 2026; is_assumed di mana headway turunan)
INSERT INTO route_service_windows (route_id, day_type, start_minute, end_minute, headway_minutes, is_assumed, source_name, source_url, verified_at, notes)
SELECT id, 'all', 840, 1320, 120, TRUE, 'Sempati Star / bus AKAP Aceh',
  'https://www.openstreetmap.org/node/1301314120', DATE '2026-12-11',
  'Keberangkatan sore/malam; headway perkiraan. Perjalanan lintas hari → arrival_day_offset +1 pada trip bila dijadwalkan.'
FROM routes WHERE external_id = 'aceh:bus:banda-aceh-medan'
UNION ALL
SELECT id, 'all', 540, 1230, 90, TRUE, 'redBus / Makmur / NPM',
  'https://www.redbus.id/bus-tickets/medan-to-pekanbaru', DATE '2026-12-11',
  'Pertama 09:00, terakhir 20:30 WIB; ~16 trip/hari (redBus Des 2026); headway turunan. Malam → +1 hari.'
FROM routes WHERE external_id = 'sumut:bus:medan-pekanbaru'
ON CONFLICT (route_id, day_type, start_minute, end_minute) DO UPDATE SET
  headway_minutes = EXCLUDED.headway_minutes, is_assumed = EXCLUDED.is_assumed,
  notes = EXCLUDED.notes, verified_at = EXCLUDED.verified_at;

-- 5. Transfer PostGIS ketat: rel↔bus ≤450 m, bus↔bus ≤300 m (hanya baris yang lolos)
WITH pairs(a, b, limit_m) AS (VALUES
  ('sumut:bus:3629165394', 'sumut:ka:BIJ', 450),
  ('sumut:bus:4310441891', 'sumut:bus:4908742230', 300)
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

-- 6. Tarif acuan (fare_estimated di pricing_details; harga dinamis operator)
INSERT INTO fares (code, mode, region_code, service_name, scheme, base_fare_idr, step_fare_idr, max_fare_idr, valid_from, is_active, pricing_details, notes) VALUES
  ('ACEH-BUS-BATOH-MEDAN', 'bus_antarkota', 'aceh', 'Sempati Star / AKAP Banda Aceh - Medan', 'flat',
   170000, 0, 230000, DATE '2026-12-11', TRUE,
   '{"estimated": true, "bands": [[null, 170000], [null, 200000]], "classes": [{"name": "Economy AC", "fare_idr_min": 170000, "fare_idr_max": 200000}, {"name": "Double Decker", "fare_idr": 230000}]}'::jsonb,
   'Acuan Sempati Star 2026: Economy AC Rp170.000-200.000, DD Rp230.000; harga dinamis. Tidak terintegrasi JakLingko.'),
  ('SUMUT-BUS-MEDAN-PEKANBARU', 'bus_antarkota', 'sumut', 'AKAP Medan - Pekanbaru', 'flat',
   195000, 0, 345000, DATE '2026-12-11', TRUE,
   '{"estimated": true, "bands": [[null, 255000]], "range_idr_min": 195000, "range_idr_max": 345000, "operators": ["Makmur", "NPM", "TAM", "SAN", "Handoyo", "PMTOH", "Sempati Star", "Kurnia", "ALS"]}'::jsonb,
   'redBus Des 2026: termurah Rp255.000, rentang Rp195.000-345.000, 16 trip/hari; Makmur 19:30/20:30. Harga per operator berubah. Tidak terintegrasi JakLingko.')
ON CONFLICT (code) DO UPDATE SET
  base_fare_idr = EXCLUDED.base_fare_idr, max_fare_idr = EXCLUDED.max_fare_idr,
  pricing_details = EXCLUDED.pricing_details, notes = EXCLUDED.notes,
  is_active = TRUE, updated_at = NOW();

-- 7. Sumber data
INSERT INTO data_sources (code, mode, region_code, service_label, source_name, source_url, license, verified_at, coverage_notes, doc_path, status) VALUES
  ('sumatra-intercity-bridge-osm', 'bus_antarkota', 'sumut', 'Titik naik bus antarkota Aceh-Medan-Pekanbaru', 'OpenStreetMap contributors', 'https://www.openstreetmap.org/copyright', 'ODbL 1.0', DATE '2026-12-11', '6 titik OSM (Batoh, Langsa, Medan-Banda Aceh, Sempati Star, Terminal Binjai, Pasar Induk AKAP). Overpass tidak mengembalikan relation route=bus AKAP Sumatra → tanpa shape. Transfer: Binjai-BIJ 141 m; Sempati-Star↔Medan-Banda-Aceh 38 m.', 'data/sumatra_intercity_bridge_sources.md', 'partial'),
  ('sumatra-intercity-bridge-fare', 'bus_antarkota', 'sumut', 'Tarif AKAP Medan-Pekanbaru & Banda Aceh-Medan', 'redBus / Sempati Star / traveloka', 'https://www.redbus.id/bus-tickets/medan-to-pekanbaru', NULL, DATE '2026-12-11', 'Medan-Pekanbaru Rp195.000-345.000 (termurah Rp255.000); Banda Aceh-Medan Rp170.000-200.000 (DD 230.000). fare_estimated=true; koridor Padang ditunda (terminal >450 m).', 'data/sumatra_intercity_bridge_sources.md', 'partial')
ON CONFLICT (code) DO UPDATE SET
  coverage_notes = EXCLUDED.coverage_notes, verified_at = EXCLUDED.verified_at,
  status = EXCLUDED.status, updated_at = NOW();

COMMIT;

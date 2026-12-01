-- PostGIS-generated idempotent transfer edges:
-- 1. Intermodal walking transfers between KRL Bogor Line stations and TransJakarta BRT stops (<= 450 m)
-- 2. Intra-hub / platform-to-platform transfers between TransJakarta BRT stops (<= 150 m)

BEGIN;

DELETE FROM transfers;

-- 1. Intermodal KRL <-> TransJakarta walking transfers (within 450 m)
INSERT INTO transfers (from_stop_id, to_stop_id, walk_distance_m, walk_minutes, is_bidirectional, notes)
SELECT
  k.id AS from_stop_id,
  t.id AS to_stop_id,
  ROUND(ST_Distance(k.geom, t.geom))::int AS walk_distance_m,
  GREATEST(2.0, ROUND((ST_Distance(k.geom, t.geom) / 65.0)::numeric, 1)) AS walk_minutes,
  TRUE AS is_bidirectional,
  'Transit antarmoda KRL ' || k.name || ' <-> Halte TJ ' || t.name
FROM stops k
JOIN stops t
  ON k.mode = 'krl'
 AND t.mode = 'transjakarta'
 AND k.is_active = TRUE
 AND t.is_active = TRUE
 AND ST_DWithin(k.geom, t.geom, 450)
ON CONFLICT (from_stop_id, to_stop_id) DO UPDATE SET
  walk_distance_m = EXCLUDED.walk_distance_m,
  walk_minutes = EXCLUDED.walk_minutes,
  notes = EXCLUDED.notes;

-- 2. TransJakarta BRT same-hub / skybridge platform transfers (within 150 m)
INSERT INTO transfers (from_stop_id, to_stop_id, walk_distance_m, walk_minutes, is_bidirectional, notes)
SELECT
  t1.id AS from_stop_id,
  t2.id AS to_stop_id,
  ROUND(ST_Distance(t1.geom, t2.geom))::int AS walk_distance_m,
  GREATEST(1.0, ROUND((ST_Distance(t1.geom, t2.geom) / 70.0)::numeric, 1)) AS walk_minutes,
  TRUE AS is_bidirectional,
  'Transit peron / koridor TransJakarta (' || t1.name || ' <-> ' || t2.name || ')'
FROM stops t1
JOIN stops t2
  ON t1.mode = 'transjakarta'
 AND t2.mode = 'transjakarta'
 AND t1.id < t2.id
 AND t1.is_active = TRUE
 AND t2.is_active = TRUE
 AND ST_DWithin(t1.geom, t2.geom, 150)
ON CONFLICT (from_stop_id, to_stop_id) DO UPDATE SET
  walk_distance_m = EXCLUDED.walk_distance_m,
  walk_minutes = EXCLUDED.walk_minutes,
  notes = EXCLUDED.notes;

COMMIT;

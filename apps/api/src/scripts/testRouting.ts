import type { PgBigInt, PgNumeric } from '../types/db.js';
import type { RoutingSuccess } from '../services/routing/types.js';
import { pool } from '../config/db.js';
import { planRoutes } from '../services/routing.js';

const stats = await pool.query<{ routes: number; krl_stops: number; tj_stops: number; total_transfers: number; krl_tj_transfers: number }>(`
  SELECT
    (SELECT COUNT(*)::int FROM routes) AS routes,
    (SELECT COUNT(*)::int FROM stops WHERE mode = 'krl') AS krl_stops,
    (SELECT COUNT(*)::int FROM stops WHERE mode = 'transjakarta') AS tj_stops,
    (SELECT COUNT(*)::int FROM transfers) AS total_transfers,
    (SELECT COUNT(*)::int FROM transfers tr
       JOIN stops s1 ON s1.id = tr.from_stop_id
       JOIN stops s2 ON s2.id = tr.to_stop_id
       WHERE s1.mode <> s2.mode) AS krl_tj_transfers
`);
console.log('DB Stats:', stats.rows[0]);

const hubs = await pool.query<{ krl_station: string; tj_shelter: string; walk_distance_m: number | null; walk_minutes: PgNumeric }>(`
  SELECT s1.name AS krl_station, s2.name AS tj_shelter, tr.walk_distance_m, tr.walk_minutes
  FROM transfers tr
  JOIN stops s1 ON s1.id = tr.from_stop_id
  JOIN stops s2 ON s2.id = tr.to_stop_id
  WHERE s1.mode = 'krl' AND s2.mode = 'transjakarta'
  ORDER BY s1.code, tr.walk_distance_m
`);
console.log(`KRL <-> TJ Intermodal Hubs (${hubs.rowCount} links):`);
for (const h of hubs.rows) {
  console.log(`  - ${h.krl_station} <-> ${h.tj_shelter} (${h.walk_distance_m} m, ${h.walk_minutes} mnt)`);
}

// Test 2 real multi-modal trips
const pairs = [
  ['Bogor', "s.code = 'B26'", 'Bundaran HI', "s.mode = 'transjakarta' AND LOWER(s.name) LIKE '%bundaran hi%'"],
  ['Depok', "s.code = 'B21'", 'Blok M', "s.mode = 'transjakarta' AND LOWER(s.name) LIKE '%blok m%'"],
];

for (const [labelA, condA, labelB, condB] of pairs) {
  const a = await pool.query<{ id: PgBigInt }>(`SELECT id FROM stops s WHERE ${condA} LIMIT 1`);
  const b = await pool.query(`SELECT id FROM stops s WHERE ${condB} LIMIT 1`);
  if (!a.rowCount || !b.rowCount) continue;
  const t0 = Date.now();
  const res = await planRoutes(Number(a.rows[0].id), Number(b.rows[0].id)) as RoutingSuccess;
  const ms = Date.now() - t0;
  console.log(`\nRoute: ${labelA} -> ${labelB} (${res.routes.length} alternatives in ${ms} ms)`);
  for (const [i, r] of res.routes.entries()) {
    console.log(`  #${i + 1}: ~${r.total_est_minutes} min | Rp${r.total_est_fare_idr} | ${r.total_distance_km} km`);
    for (const l of r.legs) {
      if (l.type === 'ride') {
        console.log(`     - ${l.mode.toUpperCase()}[${l.route_code}] ${l.from_stop.name} -> ${l.to_stop.name} (Rp${l.est_fare_idr})`);
      } else {
        console.log(`     - WALK ${l.from_stop.name} -> ${l.to_stop.name} (${l.est_minutes}m, ${l.walk_distance_m}m)`);
      }
    }
  }
}

await pool.end();

import 'dotenv/config';
import { pool } from '../config/db.js';
import { planRoutes } from '../services/routing.js';

const q = await pool.query(
  "SELECT id, external_id FROM stops WHERE external_id IN ('krl:B26', 'tj:starter-bhi')"
);
const m = Object.fromEntries(q.rows.map((r) => [r.external_id, Number(r.id)]));
const res = await planRoutes(m['krl:B26'], m['tj:starter-bhi']);

console.log('Origin -> Dest:', res.origin.name, '->', res.destination.name);
console.log('Alternatives:', res.routes.length);
for (const [i, r] of res.routes.entries()) {
  console.log(`  #${i + 1}: ~${r.total_est_minutes} min | Rp${r.total_est_fare_idr} | ${r.total_distance_km} km | transfers=${r.transfer_count}`);
  for (const l of r.legs) {
    if (l.type === 'ride') {
      console.log(`     - ${l.mode.toUpperCase()}[${l.route_code}] ${l.from_stop.name} -> ${l.to_stop.name} (Rp${l.est_fare_idr})`);
    } else {
      console.log(`     - WALK ${l.from_stop.name} -> ${l.to_stop.name} (${l.est_minutes}m)`);
    }
  }
}
await pool.end();

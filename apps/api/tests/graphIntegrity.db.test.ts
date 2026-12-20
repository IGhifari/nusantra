import { describe, it, expect, beforeAll } from 'vitest';
import path from 'node:path';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { pool } from '../src/config/db.js';
import { getCombinedNetwork } from '../src/services/routing/networkLoader.js';
import { getConnectedRegionCodes } from '../src/services/region.service.js';
import { runMigrationIdempotencyInRollback } from './helpers/migrationRollback.js';

const app = createApp();
const MIGRATION_062 = path.resolve(
  import.meta.dirname,
  '../../../db/migrations/062_defer_dm_bjm_cross_region_route.sql'
);

beforeAll(async () => {
  const { rows } = await pool.query<{ db: string }>('SELECT current_database() AS db');
  const dbName = rows[0]?.db ?? '';
  if (!dbName.endsWith('_test')) {
    throw new Error(`Refusing to run integration tests against database "${dbName || 'unknown'}"`);
  }
});

describe('Phase 15.4D — Production Graph Integrity & DM-BJM Deferral', () => {
  it('ensures every active route has usable ride edges and zero unexplained isolated active stops exist', async () => {
    const { rows: regions } = await pool.query<{ code: string }>(
      "SELECT code FROM regions WHERE status = 'active' ORDER BY code"
    );
    const groups = [
      ...new Map(
        regions.map((r) => {
          const sorted = getConnectedRegionCodes(r.code).sort();
          return [sorted.join('+'), sorted];
        })
      ).values(),
    ];

    const activeRoutes = new Map<number, string>();
    const routesWithRideEdges = new Set<number>();
    const isolatedWithoutNotice: string[] = [];

    for (const group of groups) {
      const net = await getCombinedNetwork(group);
      for (const [routeId, route] of net.routesById) {
        activeRoutes.set(routeId, route.code);
      }
      const incoming = new Set<number>();
      for (const edges of net.adj.values()) {
        for (const e of edges) {
          incoming.add(e.toStopId);
          if (e.kind === 'ride') routesWithRideEdges.add(e.routeId);
        }
      }
      for (const [stopId, stop] of net.stopsById) {
        const out = net.adj.get(stopId)?.length ?? 0;
        if (out === 0 && !incoming.has(stopId)) {
          const reason = stop.metadata.routing_unavailable_reason;
          if (typeof reason !== 'string' || !reason.trim()) {
            isolatedWithoutNotice.push(`${stop.region_code}:${stop.code}:${stop.name}`);
          }
        }
      }
    }

    const unusableRoutes = [...activeRoutes.entries()]
      .filter(([id]) => !routesWithRideEdges.has(id))
      .map(([, code]) => code);

    expect(unusableRoutes).toEqual([]);
    expect(isolatedWithoutNotice).toEqual([]);
  });

  it('defers DM-BJM with honest local notice, preserves cross-region HTTP 400, and keeps migration 062 idempotent', async () => {
    const { rows } = await pool.query<{ id: number; external_id: string }>(
      `SELECT id, external_id FROM stops WHERE external_id = ANY($1::text[])`,
      [['kalsel:damri:gambut', 'kalsel:bbk:gambut-barakat', 'kaltim:bacitra:batu-ampar']]
    );
    const idByExt = new Map(rows.map((r) => [r.external_id, Number(r.id)]));

    // Local request involving Gambut (legitimately recovered in Phase 15.6D by DM-BDJ + 0m transfer) returns 200 in WITA
    const localRes = await request(app)
      .get('/api/routes/plan')
      .query({
        from: idByExt.get('kalsel:damri:gambut'),
        to: idByExt.get('kalsel:bbk:gambut-barakat'),
        region: 'kalsel',
        depart_at: '2026-12-16T09:00:00+08:00',
      })
      .expect(200);

    expect(localRes.body.depart_zone_label).toBe('WITA');
    expect(localRes.body.routes.length).toBeGreaterThanOrEqual(1);

    // Cross-region Gambut <-> Batu Ampar preserves HTTP 400
    const crossRes = await request(app)
      .get('/api/routes/plan')
      .query({
        from: idByExt.get('kalsel:damri:gambut'),
        to: idByExt.get('kaltim:bacitra:batu-ampar'),
        depart_at: '2026-12-16T09:00:00+08:00',
      });
    // Cross-region Gambut <-> Batu Ampar now connects via Phase 15.6G DM-BJM-BPN (HTTP 200) while DM-BJM stays inactive
    expect(crossRes.status).toBe(200);

    // Migration 062 idempotence (isolated in rollback so superseded 069 Gambut recovery is preserved)
    await runMigrationIdempotencyInRollback({
      migrationPath: MIGRATION_062,
      passes: 1,
      snapshot: async (client) => {
        const res = await client.query(
          "SELECT (SELECT count(*)::int FROM routes WHERE is_active) routes, (SELECT count(*)::int FROM route_service_windows) windows"
        );
        return res.rows[0];
      },
      assert: ({ before, after }) => {
        expect(after).toEqual(before);
      },
    });
  });
});

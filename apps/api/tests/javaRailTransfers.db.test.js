import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { assertTestDatabaseUrl } from './helpers/testDbGuard.js';

const url = process.env.DATABASE_URL_TEST?.trim();

describe.runIf(url)('Java rail passenger transfers (094)', () => {
  let pool;
  let graph;
  let ids;

  beforeAll(async () => {
    assertTestDatabaseUrl(url);
    process.env.DATABASE_URL = url;
    ({ pool } = await import('../src/config/db.js'));
    const { getCombinedNetwork, invalidateNetworkCache } = await import('../src/services/routing/networkLoader.js');
    const { rows } = await pool.query(
      "SELECT id, external_id FROM stops WHERE is_active AND region_code IN ('diy_solo','bandung_raya','surabaya_raya')",
    );
    ids = new Map(rows.map(row => [row.external_id, Number(row.id)]));
    invalidateNetworkCache();
    graph = await getCombinedNetwork(['diy_solo', 'bandung_raya', 'surabaya_raya']);
  });

  afterAll(async () => { await pool?.end(); });

  it.each([
    ['diy:krl:KT', 'sby:ka:SC02', 11],
    ['bdg:ka:FU13', 'sby:ka:SC02', 11],
    ['diy:yia:YIA-YK', 'sby:ka:SC01', 14],
  ])('%s to %s has one walking edge each way', (a, b, distance) => {
    for (const [from, to] of [[a, b], [b, a]]) {
      const edges = graph.adj.get(ids.get(from));
      expect(edges.some(edge => edge.kind === 'ride')).toBe(true);
      expect(edges.filter(edge => edge.kind === 'transfer' && edge.toStopId === ids.get(to)))
        .toEqual([expect.objectContaining({ minutes: 3, walkDistanceM: distance })]);
    }
  });

  it('limits the migration to three bidirectional links and excludes Whoosh', async () => {
    const { rows } = await pool.query(`
      SELECT t.is_bidirectional, a.mode AS origin, b.mode AS destination
      FROM transfers t JOIN stops a ON a.id = t.from_stop_id JOIN stops b ON b.id = t.to_stop_id
      WHERE t.notes LIKE '094:%'
    `);
    expect(rows).toHaveLength(3);
    for (const row of rows) {
      expect(row.is_bidirectional).toBe(true);
      expect([row.origin, row.destination]).not.toContain('whoosh');
    }
  });
});

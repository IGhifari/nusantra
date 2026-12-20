import { describe, it, expect, beforeAll } from 'vitest';
import path from 'node:path';
import { pool } from '../src/config/db.js';
import {
  runMigrationIdempotencyInRollback,
  stripOuterTransactionWrapper,
} from './helpers/migrationRollback.js';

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

describe('Phase 15.8G.3B — Migration Rollback Test Isolation Helper', () => {
  it('strips only outer BEGIN;/COMMIT; and rejects embedded transaction control statements', () => {
    const clean = stripOuterTransactionWrapper('-- header\nBEGIN;\nSELECT 1;\nCOMMIT;\n');
    expect(clean).toContain('SELECT 1;');
    expect(clean).not.toMatch(/BEGIN;|COMMIT;/i);

    expect(() =>
      stripOuterTransactionWrapper('BEGIN;\nSELECT 1;\nCOMMIT;\nBEGIN;\nSELECT 2;\nCOMMIT;\n')
    ).toThrow(/embedded transaction control/i);

    expect(() =>
      stripOuterTransactionWrapper('BEGIN;\nSELECT 1;\n')
    ).toThrow(/unmatched outer/i);
  });

  it('observes replayed migration 062 inside the transaction and leaves zero persistent mutation after success', async () => {
    const pre = await pool.query<{ has_reason: boolean }>(
      `SELECT (metadata ? 'routing_unavailable_reason') AS has_reason
       FROM stops WHERE external_id = 'kalsel:damri:gambut'`
    );
    expect(pre.rows[0]?.has_reason).toBe(false);

    let observedInsideTx = false;
    await runMigrationIdempotencyInRollback({
      migrationPath: MIGRATION_062,
      passes: 1,
      snapshot: async (client) => {
        const res = await client.query<{ has_reason: boolean }>(
          `SELECT (metadata ? 'routing_unavailable_reason') AS has_reason
           FROM stops WHERE external_id = 'kalsel:damri:gambut'`
        );
        return res.rows[0]?.has_reason ?? false;
      },
      assert: ({ before, after }) => {
        expect(before).toBe(false);
        expect(after).toBe(true);
        observedInsideTx = after;
      },
    });

    expect(observedInsideTx).toBe(true);

    const post = await pool.query<{ has_reason: boolean }>(
      `SELECT (metadata ? 'routing_unavailable_reason') AS has_reason
       FROM stops WHERE external_id = 'kalsel:damri:gambut'`
    );
    expect(post.rows[0]?.has_reason).toBe(false);
  });

  it('rolls back cleanly and propagates error when an assertion fails after replay', async () => {
    await expect(
      runMigrationIdempotencyInRollback({
        migrationPath: MIGRATION_062,
        passes: 1,
        snapshot: async (client) => {
          const res = await client.query<{ has_reason: boolean }>(
            `SELECT (metadata ? 'routing_unavailable_reason') AS has_reason
             FROM stops WHERE external_id = 'kalsel:damri:gambut'`
          );
          return res.rows[0]?.has_reason ?? false;
        },
        assert: ({ after }) => {
          expect(after).toBe(true);
          throw new Error('intentional rollback test failure');
        },
      })
    ).rejects.toThrow('intentional rollback test failure');

    const post = await pool.query<{ has_reason: boolean }>(
      `SELECT (metadata ? 'routing_unavailable_reason') AS has_reason
       FROM stops WHERE external_id = 'kalsel:damri:gambut'`
    );
    expect(post.rows[0]?.has_reason).toBe(false);
  });
});

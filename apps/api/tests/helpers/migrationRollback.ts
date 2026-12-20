import { readFile } from 'node:fs/promises';
import type { PoolClient } from 'pg';
import { pool } from '../../src/config/db.js';
import { assertTestDatabaseUrl } from './testDbGuard.js';

const LEADING_BEGIN_RE = /^((?:\s|--[^\r\n]*\r?\n)*)BEGIN;\s*(?:\r?\n|$)/i;
const TRAILING_COMMIT_RE = /(?:\r?\n|^)\s*COMMIT;((?:\s|--[^\r\n]*(?:\r?\n|$))*)$/i;
const EMBEDDED_TX_CONTROL_RE = /^\s*(?:BEGIN|COMMIT|ROLLBACK|END)\s*;/im;

/**
 * Remove only a single outer BEGIN; ... COMMIT; wrapper from a migration file
 * and fail closed if any embedded transaction-control statements remain.
 */
export function stripOuterTransactionWrapper(rawSql: string): string {
  let body = rawSql;
  const hasLeadingBegin = LEADING_BEGIN_RE.test(body);
  const hasTrailingCommit = TRAILING_COMMIT_RE.test(body);

  if (hasLeadingBegin !== hasTrailingCommit) {
    throw new Error('Migration SQL has unmatched outer BEGIN;/COMMIT; transaction wrapper.');
  }

  if (hasLeadingBegin && hasTrailingCommit) {
    body = body.replace(LEADING_BEGIN_RE, '$1').replace(TRAILING_COMMIT_RE, '$1');
  }

  if (EMBEDDED_TX_CONTROL_RE.test(body)) {
    throw new Error(
      'Refusing to execute migration inside rollback helper: embedded transaction control statement detected.'
    );
  }

  return body;
}

export interface MigrationRollbackOptions<T> {
  migrationPath: string | URL;
  passes: number;
  snapshot: (client: PoolClient) => Promise<T>;
  assert?: (context: { before: T; after: T; client: PoolClient }) => Promise<void> | void;
}

/**
 * Replay a historical migration N times inside an outer transaction on a dedicated
 * test client, run snapshots and assertions against the replayed state, and always
 * ROLLBACK in finally so shared test database state is never polluted.
 */
export async function runMigrationIdempotencyInRollback<T>(
  options: MigrationRollbackOptions<T>
): Promise<{ before: T; after: T }> {
  const { migrationPath, passes, snapshot, assert } = options;
  if (!Number.isInteger(passes) || passes < 1) {
    throw new Error(`Expected passes to be a positive integer, received ${String(passes)}.`);
  }

  if (pool.options.connectionString) {
    assertTestDatabaseUrl(pool.options.connectionString);
  }

  const rawSql = await readFile(migrationPath, 'utf8');
  const bodySql = stripOuterTransactionWrapper(rawSql);

  const client = await pool.connect();
  let inTransaction = false;
  try {
    const { rows } = await client.query<{ db: string }>('SELECT current_database() AS db');
    const dbName = rows[0]?.db ?? '';
    if (!dbName.endsWith('_test')) {
      throw new Error(`Refusing to run migration rollback helper against database "${dbName || 'unknown'}"`);
    }

    await client.query('BEGIN');
    inTransaction = true;

    const before = await snapshot(client);
    for (let i = 0; i < passes; i += 1) {
      await client.query(bodySql);
    }
    const after = await snapshot(client);

    if (assert) {
      await assert({ before, after, client });
    }

    return { before, after };
  } finally {
    if (inTransaction) {
      try {
        await client.query('ROLLBACK');
      } finally {
        client.release();
      }
    } else {
      client.release();
    }
  }
}

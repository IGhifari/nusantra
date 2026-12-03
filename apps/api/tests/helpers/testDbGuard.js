/**
 * Safety guard preventing integration tests from ever running against
 * a non-test database. Requires the database name in the URL to contain "test".
 */
export function assertTestDatabaseUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') {
    throw new Error('DATABASE_URL_TEST is missing.');
  }

  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error('DATABASE_URL_TEST is not a valid PostgreSQL connection URL.');
  }

  const dbName = parsed.pathname.replace(/^\//, '').trim();
  if (!dbName || !/test/i.test(dbName)) {
    throw new Error(
      `Refusing to run integration tests against database "${dbName || '(empty)'}": database name must contain "test".`
    );
  }

  return dbName;
}

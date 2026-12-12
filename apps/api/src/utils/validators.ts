const POSITIVE_INT_RE = /^[1-9]\d*$/;

/**
 * Strictly parses a positive integer ID within JavaScript safe integer range
 * (which is also safely within PostgreSQL BIGINT range).
 * Rejects strings like "12abc", "0", "-1", "1.5", or numbers exceeding MAX_SAFE_INTEGER.
 */
export function parsePositiveIntId(raw: unknown): number | null {
  if (typeof raw === 'number') {
    if (!Number.isSafeInteger(raw) || raw < 1) return null;
    return raw;
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!POSITIVE_INT_RE.test(trimmed)) return null;
    const num = Number(trimmed);
    if (!Number.isSafeInteger(num) || num < 1) return null;
    return num;
  }
  return null;
}

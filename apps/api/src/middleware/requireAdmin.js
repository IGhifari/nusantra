import crypto from 'node:crypto';
import { env } from '../config/env.js';

export function isValidAdminKey(provided, expected) {
  if (typeof provided !== 'string' || typeof expected !== 'string') return false;
  if (provided.length === 0 || expected.length === 0) return false;

  const providedHash = crypto.createHash('sha256').update(provided, 'utf8').digest();
  const expectedHash = crypto.createHash('sha256').update(expected, 'utf8').digest();
  return crypto.timingSafeEqual(providedHash, expectedHash);
}

export function createRequireAdmin(getAdminKey = () => env.adminKey) {
  return function requireAdmin(req, res, next) {
    const provided = req.header('x-admin-key');
    const expected = getAdminKey();
    if (!isValidAdminKey(provided, expected)) {
      return res.status(401).json({ error: 'Unauthorized' });
    }
    next();
  };
}

export const requireAdmin = createRequireAdmin();

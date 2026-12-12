import crypto from 'node:crypto';
import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { env } from '../config/env.js';

export type AdminKeyProvider = () => string | undefined;

export function isValidAdminKey(provided: unknown, expected: unknown): boolean {
  if (typeof provided !== 'string' || typeof expected !== 'string') return false;
  if (provided.length === 0 || expected.length === 0) return false;

  const providedHash = crypto.createHash('sha256').update(provided, 'utf8').digest();
  const expectedHash = crypto.createHash('sha256').update(expected, 'utf8').digest();
  return crypto.timingSafeEqual(providedHash, expectedHash);
}

export function createRequireAdmin(
  getAdminKey: AdminKeyProvider = () => env.adminKey
): RequestHandler {
  return function requireAdmin(req: Request, res: Response, next: NextFunction): void {
    const provided = req.header('x-admin-key');
    const expected = getAdminKey();
    if (!isValidAdminKey(provided, expected)) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    next();
  };
}

export const requireAdmin = createRequireAdmin();

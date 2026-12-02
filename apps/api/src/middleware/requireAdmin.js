import { env } from '../config/env.js';

export function requireAdmin(req, res, next) {
  const adminKey = env.adminKey;
  if (!adminKey || req.header('x-admin-key') !== adminKey) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  next();
}

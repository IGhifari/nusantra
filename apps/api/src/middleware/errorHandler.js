import { env } from '../config/env.js';

export function errorHandler(err, _req, res, _next) {
  if (env.nodeEnv === 'production') {
    console.error('Unhandled API error:', err?.message || 'Unknown error');
  } else {
    console.error(err);
  }
  res.status(500).json({ error: 'Internal server error' });
}

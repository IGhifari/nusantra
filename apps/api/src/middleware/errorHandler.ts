import type { NextFunction, Request, Response } from 'express';
import { env } from '../config/env.js';

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction): void {
  let message = 'Unknown error';
  if (err instanceof Error) {
    message = err.message;
  } else if (
    typeof err === 'object' &&
    err !== null &&
    'message' in err &&
    typeof err.message === 'string'
  ) {
    message = err.message;
  }

  if (env.nodeEnv === 'production') {
    console.error('Unhandled API error:', message);
  } else {
    console.error(err);
  }
  res.status(500).json({ error: 'Internal server error' });
}

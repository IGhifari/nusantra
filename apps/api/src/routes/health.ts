import { Router } from 'express';
import { checkDbHealth } from '../config/db.js';

const router = Router();

router.get('/', async (_req, res) => {
  try {
    const dbOk = await checkDbHealth();
    res.json({ status: 'ok', database: dbOk ? 'connected' : 'error' });
  } catch (err) {
    console.error('Database health check failed:', err);
    res.status(503).json({ status: 'error', database: 'disconnected' });
  }
});

export default router;

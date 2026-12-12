import type { ReportCategory } from '@transit/shared';
import type { RateLimiters } from '../middleware/rateLimiters.js';
import type { Broadcasters, BroadcastStopReport } from '../ws/index.js';
import { Router } from 'express';
import { VALID_SEVERITIES } from '@transit/shared';
import { requireAdmin } from '../middleware/requireAdmin.js';
import { parsePositiveIntId } from '../utils/validators.js';
import {
  cancelOwnReport,
  clearReportReview,
  createReport,
  deleteReport,
  flagReport,
  hideReport,
  listAdminReports,
  listModerationLogs,
  reopenReport,
  resolveReport,
  upvoteReport,
} from '../services/report.service.js';

export function createReportsRouter(broadcasters?: Broadcasters | BroadcastStopReport, limiters: Partial<RateLimiters> = {}) {
  const broadcastStopReport =
    typeof broadcasters === 'function' ? broadcasters : broadcasters?.broadcastStopReport;
  const broadcastReportRemoved =
    typeof broadcasters === 'function' ? undefined : broadcasters?.broadcastReportRemoved;

  const router = Router();
  const createLimit = limiters.createReportLimiter ? [limiters.createReportLimiter] : [];
  const voteLimit = limiters.voteLimiter ? [limiters.voteLimiter] : [];
  const resolveLimit = limiters.resolveLimiter ? [limiters.resolveLimiter] : [];
  const adminLimit = limiters.adminLimiter ? [limiters.adminLimiter] : [];

  // FR-9, FR-11, FR-14, FR-15, FR-16: Submit a community report (guest device)
  router.post<Record<string, string>, unknown, Record<string, unknown>>('/', ...createLimit, async (req, res, next) => {
    try {
      const stopId = parsePositiveIntId(req.body?.stop_id);
      const category = String(req.body?.category || '').trim();
      const severity = String(req.body?.severity || '').trim();
      const rawNote = typeof req.body?.note === 'string' ? req.body.note.trim() : '';

      if (stopId === null) {
        return res.status(400).json({ error: 'stop_id harus berupa angka yang valid' });
      }
      if (!VALID_SEVERITIES[category as ReportCategory] || !VALID_SEVERITIES[category as ReportCategory].has(severity)) {
        return res.status(400).json({ error: 'category atau severity tidak valid' });
      }
      if (rawNote.length > 140) {
        return res.status(400).json({ error: 'Catatan maksimal 140 karakter' });
      }

      const result = await createReport({
        stopId,
        category: category as ReportCategory,
        severity,
        note: rawNote,
        rawDeviceId: req.header('x-device-id'),
        clientIp: req.ip,
      });
      if ('error' in result) {
        return res.status(result.status).json({ error: result.error });
      }

      if (typeof broadcastStopReport === 'function') {
        broadcastStopReport(stopId, result.report);
      }

      res.status(201).json(result);
    } catch (err) {
      next(err);
    }
  });

  // FR-12: Upvote a report (1 vote per device per report)
  router.post('/:id/upvote', ...voteLimit, async (req, res, next) => {
    try {
      const reportId = parsePositiveIntId(req.params.id);
      if (reportId === null) {
        return res.status(400).json({ error: 'ID laporan tidak valid' });
      }

      const result = await upvoteReport(reportId, req.header('x-device-id'), req.ip);
      if ('error' in result) {
        return res.status(result.status).json({ error: result.error });
      }

      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  // FR-17: Report abuse on a report (1 flag per device per report; auto-hides on threshold)
  router.post('/:id/flag', ...voteLimit, async (req, res, next) => {
    try {
      const reportId = parsePositiveIntId(req.params.id);
      if (reportId === null) {
        return res.status(400).json({ error: 'ID laporan tidak valid' });
      }

      const result = await flagReport(reportId, req.header('x-device-id'), req.ip);
      if ('error' in result) {
        return res.status(result.status).json({ error: result.error });
      }

      if (result.auto_hidden && typeof broadcastReportRemoved === 'function') {
        broadcastReportRemoved(result.stop_id, result.report.id);
      }

      res.json({
        device_id: result.device_id,
        report: result.report,
        auto_hidden: result.auto_hidden,
      });
    } catch (err) {
      next(err);
    }
  });

  // Community "Sudah normal" confirmation (owner resolves immediately; others need RESOLVE_THRESHOLD)
  router.post('/:id/resolve', ...resolveLimit, ...voteLimit, async (req, res, next) => {
    try {
      const reportId = parsePositiveIntId(req.params.id);
      if (reportId === null) {
        return res.status(400).json({ error: 'ID laporan tidak valid' });
      }

      const result = await resolveReport(reportId, req.header('x-device-id'), req.ip);
      if ('error' in result) {
        return res.status(result.status).json({ error: result.error });
      }

      if (result.resolved && typeof broadcastReportRemoved === 'function') {
        broadcastReportRemoved(result.stop_id, result.report.id, 'resolved');
      }

      res.json({
        device_id: result.device_id,
        report: result.report,
        resolved: result.resolved,
        threshold: result.threshold,
      });
    } catch (err) {
      next(err);
    }
  });

  // Owner self-cancel within REPORT_CANCEL_WINDOW_SEC (soft-hide so hourly quota stays intact)
  router.delete('/:id/own', ...voteLimit, async (req, res, next) => {
    try {
      const reportId = parsePositiveIntId(req.params.id);
      if (reportId === null) {
        return res.status(400).json({ error: 'ID laporan tidak valid' });
      }

      const result = await cancelOwnReport(reportId, req.header('x-device-id'), req.ip);
      if ('error' in result) {
        return res.status(result.status).json({ error: result.error });
      }

      if (typeof broadcastReportRemoved === 'function') {
        broadcastReportRemoved(result.stop_id, result.id, 'cancelled');
      }

      res.json({
        device_id: result.device_id,
        cancelled: true,
        id: result.id,
      });
    } catch (err) {
      next(err);
    }
  });

  // FR-17: List reports for admin moderation (sorted by abuse flags, then newest)
  router.get('/admin', ...adminLimit, requireAdmin, async (_req, res, next) => {
    try {
      const rows = await listAdminReports();
      res.json({ count: rows.length, reports: rows });
    } catch (err) {
      next(err);
    }
  });

  // Audit log moderasi dengan paginasi
  router.get('/admin/log', ...adminLimit, requireAdmin, async (req, res, next) => {
    try {
      const limit = Math.min(Math.max(parseInt(req.query.limit as string, 10) || 50, 1), 200);
      const offset = Math.max(parseInt(req.query.offset as string, 10) || 0, 0);
      const result = await listModerationLogs({ limit, offset });
      res.json({
        count: result.logs.length,
        total: result.total,
        limit: result.limit,
        offset: result.offset,
        logs: result.logs,
      });
    } catch (err) {
      next(err);
    }
  });

  // FR-17: Simple admin moderation endpoint to hide/unhide a report
  router.patch<Record<string, string>, unknown, Record<string, unknown>>('/:id/hide', ...adminLimit, requireAdmin, async (req, res, next) => {
    try {
      const reportId = parsePositiveIntId(req.params.id);
      if (reportId === null) {
        return res.status(400).json({ error: 'ID laporan tidak valid' });
      }

      const isHidden = req.body?.is_hidden !== false;
      const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : 'Moderated by admin';
      const report = await hideReport(reportId, { isHidden, reason });
      if (!report) {
        return res.status(404).json({ error: 'Laporan tidak ditemukan' });
      }

      if (report.is_hidden && typeof broadcastReportRemoved === 'function') {
        broadcastReportRemoved(report.stop_id, report.id);
      }

      res.json({
        report: {
          id: report.id,
          is_hidden: report.is_hidden,
          hidden_reason: report.hidden_reason,
        },
      });
    } catch (err) {
      next(err);
    }
  });

  // Admin reopen a resolved report (clears resolved_at, logs 'reopen', broadcasts new_report if active)
  router.patch<Record<string, string>, unknown, Record<string, unknown>>('/:id/reopen', ...adminLimit, requireAdmin, async (req, res, next) => {
    try {
      const reportId = parsePositiveIntId(req.params.id);
      if (reportId === null) {
        return res.status(400).json({ error: 'ID laporan tidak valid' });
      }

      const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : 'Reopened by admin';
      const result = await reopenReport(reportId, { reason });
      if ('error' in result) {
        return res.status(result.status || 400).json({ error: result.error });
      }

      if (result.is_active && typeof broadcastStopReport === 'function') {
        broadcastStopReport(result.report.stop_id, result.report);
      }

      res.json({
        report: result.report,
        reopened: true,
        broadcasted: result.is_active,
      });
    } catch (err) {
      next(err);
    }
  });

  // Admin clears automated note review flag (logs 'clear_review')
  router.patch<Record<string, string>, unknown, Record<string, unknown>>('/:id/review', ...adminLimit, requireAdmin, async (req, res, next) => {
    try {
      const reportId = parsePositiveIntId(req.params.id);
      if (reportId === null) {
        return res.status(400).json({ error: 'ID laporan tidak valid' });
      }
      const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : 'Ditinjau oleh admin';
      const report = await clearReportReview(reportId, { reason });
      if (!report) {
        return res.status(404).json({ error: 'Laporan tidak ditemukan' });
      }
      res.json({ report, reviewed: true });
    } catch (err) {
      next(err);
    }
  });

  // FR-17: Permanent delete report (admin)
  router.delete('/:id', ...adminLimit, requireAdmin, async (req, res, next) => {
    try {
      const reportId = parsePositiveIntId(req.params.id);
      if (reportId === null) {
        return res.status(400).json({ error: 'ID laporan tidak valid' });
      }

      const deleted = await deleteReport(reportId);
      if (!deleted) {
        return res.status(404).json({ error: 'Laporan tidak ditemukan' });
      }

      if (typeof broadcastReportRemoved === 'function') {
        broadcastReportRemoved(deleted.stop_id, deleted.id);
      }

      res.json({ deleted: true, id: reportId });
    } catch (err) {
      next(err);
    }
  });

  return router;
}

import { isOwnReport } from './contracts';
import type { EntityId, OwnReport } from '../types/transit';

const UPVOTES_KEY = 'tc_upvoted_reports_v1';
const FLAGS_KEY = 'tc_flagged_reports_v1';
const RESOLVES_KEY = 'tc_resolved_reports_v1';
const OWN_REPORTS_KEY = 'tc_own_reports_v1';
const MAX_IDS = 300;
const MAX_OWN_REPORTS = 50;
const OWN_REPORT_MAX_AGE_MS = 4 * 60 * 60 * 1000; // 4 hours

function readJson(key: string, fallback: unknown): unknown {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

function readIdSet(key: string) {
  const arr = readJson(key, []);
  return new Set(Array.isArray(arr) ? arr.map(Number).filter(Number.isFinite) : []);
}

function addIdToSet(key: string, reportId: EntityId) {
  const id = Number(reportId);
  if (!Number.isFinite(id)) return;
  const arr = readJson(key, []);
  const list = Array.isArray(arr) ? arr.map(Number).filter(Number.isFinite) : [];
  if (!list.includes(id)) {
    list.unshift(id);
    writeJson(key, list.slice(0, MAX_IDS));
  }
}

function removeIdFromSet(key: string, reportId: EntityId) {
  const id = Number(reportId);
  const arr = readJson(key, []);
  if (!Array.isArray(arr)) return;
  writeJson(
    key,
    arr.map(Number).filter((x) => Number.isFinite(x) && x !== id)
  );
}

export function getStoredUpvotedIds() {
  return readIdSet(UPVOTES_KEY);
}
export function markReportUpvoted(reportId: EntityId) {
  addIdToSet(UPVOTES_KEY, reportId);
}
export function unmarkReportUpvoted(reportId: EntityId) {
  removeIdFromSet(UPVOTES_KEY, reportId);
}

export function getStoredFlaggedIds() {
  return readIdSet(FLAGS_KEY);
}
export function markReportFlagged(reportId: EntityId) {
  addIdToSet(FLAGS_KEY, reportId);
}
export function unmarkReportFlagged(reportId: EntityId) {
  removeIdFromSet(FLAGS_KEY, reportId);
}

export function getStoredResolvedIds() {
  return readIdSet(RESOLVES_KEY);
}
export function markReportResolved(reportId: EntityId) {
  addIdToSet(RESOLVES_KEY, reportId);
}
export function unmarkReportResolved(reportId: EntityId) {
  removeIdFromSet(RESOLVES_KEY, reportId);
}

export function getOwnReports(): OwnReport[] {
  const arr = readJson(OWN_REPORTS_KEY, []);
  if (!Array.isArray(arr)) return [];
  const cutoff = Date.now() - OWN_REPORT_MAX_AGE_MS;
  return arr.filter(isOwnReport).filter((r) => r && Number.isFinite(Number(r.id)) && new Date(r.createdAt).getTime() >= cutoff);
}

export function recordOwnReport({ id, stopId, category, createdAt }: { id: EntityId; stopId: EntityId; category: string; createdAt?: string }) {
  const existing = getOwnReports().filter((r) => Number(r.id) !== Number(id));
  const next = [
    {
      id: Number(id),
      stopId: Number(stopId),
      category: String(category || ''),
      createdAt: createdAt || new Date().toISOString(),
    },
    ...existing,
  ].slice(0, MAX_OWN_REPORTS);
  writeJson(OWN_REPORTS_KEY, next);
  return next;
}

export function removeOwnReport(reportId: EntityId) {
  const next = getOwnReports().filter((r) => Number(r.id) !== Number(reportId));
  writeJson(OWN_REPORTS_KEY, next);
  return next;
}

export function isOwnReportId(reportId: EntityId) {
  return getOwnReports().some((r) => Number(r.id) === Number(reportId));
}

export function findRecentOwnCategoryReport(stopId: EntityId, category: string, withinMinutes = 10) {
  const cutoff = Date.now() - withinMinutes * 60 * 1000;
  return (
    getOwnReports().find(
      (r) =>
        Number(r.stopId) === Number(stopId) &&
        r.category === category &&
        new Date(r.createdAt).getTime() >= cutoff
    ) || null
  );
}

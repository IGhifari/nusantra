import { isRecord } from '@transit/shared';
import { isRoutePlan, readApiJson } from './contracts';
import {
  buildDisruptionReplanRequest,
  isRouteStillAffectedByStop,
} from './disruptionReplan';
import {
  buildPlanQueryParams,
  isValidDepartAt,
  toFriendlyRouteError,
} from './routePlanHelpers';
import type { PlanOverrides, UrlState } from './routePlanHelpers';
import type { EntityId, RoutePlan } from '../types/transit';

export type RequestKind = 'idle' | 'plan' | 'replan';

export interface PlannerRequestHandle {
  readonly seq: number;
  readonly kind: 'plan' | 'replan';
  readonly controller: AbortController;
  readonly signal: AbortSignal;
}

export interface PlannerRequestLifecycle {
  getSeq(): number;
  getInFlightKind(): RequestKind;
  isInFlight(): boolean;
  activate(): void;
  beginPlan(): PlannerRequestHandle;
  beginReplan(): PlannerRequestHandle | null;
  supersedeWithoutFetch(): number;
  isCurrent(handle: PlannerRequestHandle): boolean;
  finish(handle: PlannerRequestHandle): boolean;
  reset(): number;
  dispose(): number;
}

export type PlanOutcome =
  | { status: 'ok' }
  | { status: 'invalid' }
  | { status: 'error' }
  | { status: 'network_error' }
  | { status: 'superseded' };

export type ReplanOutcome =
  | { status: 'replaced'; stillAffected: false }
  | { status: 'still_affected'; stillAffected: true }
  | { status: 'empty' | 'failed' | 'offline'; message: string }
  | { status: 'ignored' | 'superseded' };

export interface RoutePlanResultState {
  plan: RoutePlan;
  request: Readonly<UrlState> | null;
}

export interface PlannerRequestDeps {
  apiUrl: string;
  fetchImpl?: typeof fetch;
  isOnline: () => boolean;
  isMobileViewport: () => boolean;
  isPlanning: () => boolean;
  setPlanning: (value: boolean) => void;
  setReplanning: (value: boolean) => void;
  setResult: (value: RoutePlanResultState | null) => void;
  setSelectedRouteIdx: (idx: number) => void;
  setPlanError: (message: string) => void;
  setModeHint: (message: string) => void;
  setRevealResults: (value: boolean) => void;
  syncUrl: (state: UrlState) => void;
  onPlanSuccess?: (plan: RoutePlan, request: UrlState) => void;
}

export interface ExecutePlanInput {
  srcId: EntityId;
  dstId: EntityId;
  selectedModes: readonly string[];
  availableModes: readonly string[];
  sortBy: string;
  activeDepartAt: string | null;
  avoidDisruptions: boolean;
  overrides?: PlanOverrides;
}

export interface ExecuteDisruptionReplanInput {
  completed: Readonly<UrlState> | null | undefined;
  availableModes: readonly string[];
  affectedStopId?: EntityId;
}

const REPLAN_UNAVAILABLE_MESSAGE =
  'Alternatif perjalanan belum tersedia. Rute sebelumnya tetap ditampilkan.';

const NETWORK_ERROR_MESSAGE =
  'Tidak dapat terhubung ke layanan rute. Periksa koneksi internet Anda lalu coba lagi.';

export function isAbortError(error: unknown): boolean {
  if (error instanceof Error && error.name === 'AbortError') return true;
  if (
    typeof DOMException !== 'undefined' &&
    error instanceof DOMException &&
    error.name === 'AbortError'
  ) {
    return true;
  }
  return isRecord(error) && error.name === 'AbortError';
}

export function createPlannerRequestLifecycle(): PlannerRequestLifecycle {
  let seq = 0;
  let controller: AbortController | null = null;
  let inFlightKind: RequestKind = 'idle';
  let disposed = false;

  const abortOwnedController = () => {
    if (controller) {
      const owned = controller;
      controller = null;
      owned.abort();
    }
  };

  const resetInternal = () => {
    seq += 1;
    inFlightKind = 'idle';
    abortOwnedController();
    return seq;
  };

  return {
    getSeq: () => seq,
    getInFlightKind: () => inFlightKind,
    isInFlight: () => inFlightKind !== 'idle',
    activate: () => {
      disposed = false;
    },
    beginPlan: () => {
      abortOwnedController();
      seq += 1;
      const nextController = new AbortController();
      controller = nextController;
      inFlightKind = 'plan';
      return {
        seq,
        kind: 'plan',
        controller: nextController,
        signal: nextController.signal,
      };
    },
    beginReplan: () => {
      if (disposed || inFlightKind !== 'idle') {
        return null;
      }
      abortOwnedController();
      seq += 1;
      const nextController = new AbortController();
      controller = nextController;
      inFlightKind = 'replan';
      return {
        seq,
        kind: 'replan',
        controller: nextController,
        signal: nextController.signal,
      };
    },
    supersedeWithoutFetch: () => resetInternal(),
    isCurrent: (handle) => !disposed && handle.seq === seq && !handle.signal.aborted,
    finish: (handle) => {
      if (controller === handle.controller) {
        controller = null;
      }
      if (!disposed && handle.seq === seq) {
        inFlightKind = 'idle';
        return true;
      }
      return false;
    },
    reset: () => resetInternal(),
    dispose: () => {
      disposed = true;
      return resetInternal();
    },
  };
}

export async function executePlanRequest(
  lifecycle: PlannerRequestLifecycle,
  input: ExecutePlanInput,
  deps: PlannerRequestDeps
): Promise<PlanOutcome> {
  const opts = input.overrides ?? {};
  const activeModes =
    Array.isArray(opts.modes) && opts.modes.length > 0 ? opts.modes : input.selectedModes;
  const activeSort = opts.sortBy || input.sortBy;
  const preferredRouteIdx =
    typeof opts.routeIdx === 'number' && Number.isInteger(opts.routeIdx) && opts.routeIdx >= 0
      ? opts.routeIdx
      : 0;
  const effectiveDepartAt =
    opts.departAt !== undefined
      ? isValidDepartAt(opts.departAt)
        ? opts.departAt.trim()
        : null
      : input.activeDepartAt;
  const effectiveAvoidDisruptions =
    opts.avoidDisruptions !== undefined ? Boolean(opts.avoidDisruptions) : input.avoidDisruptions;

  deps.setReplanning(false);
  deps.setRevealResults(Boolean(opts.reveal) && deps.isMobileViewport());
  deps.setPlanError('');
  deps.setModeHint('');
  deps.setResult(null);

  if (!input.srcId || !input.dstId) {
    lifecycle.supersedeWithoutFetch();
    deps.setPlanning(false);
    deps.setPlanError('Pilih stasiun atau halte asal dan tujuan terlebih dahulu.');
    return { status: 'invalid' };
  }
  if (String(input.srcId) === String(input.dstId)) {
    lifecycle.supersedeWithoutFetch();
    deps.setPlanning(false);
    deps.setPlanError('Asal dan tujuan tidak boleh sama. Pilih titik tujuan yang berbeda.');
    return { status: 'invalid' };
  }

  const handle = lifecycle.beginPlan();
  deps.setPlanning(true);
  const fetchFn = deps.fetchImpl ?? fetch;

  try {
    const params = buildPlanQueryParams({
      fromId: input.srcId,
      toId: input.dstId,
      modes: activeModes,
      availableModes: input.availableModes,
      sortBy: activeSort,
      departAt: effectiveDepartAt,
      avoidDisruptions: effectiveAvoidDisruptions,
    });

    const res = await fetchFn(`${deps.apiUrl}/api/routes/plan?${params.toString()}`, {
      signal: handle.signal,
    });
    const { ok, data } = await readApiJson(res, isRoutePlan);
    if (!lifecycle.isCurrent(handle)) {
      return { status: 'superseded' };
    }
    if (!ok) {
      deps.setPlanError(toFriendlyRouteError(res.status, data.error));
      return { status: 'error' };
    }

    const safeIdx =
      data.routes?.length > 0 ? Math.min(preferredRouteIdx, data.routes.length - 1) : 0;
    const request: Readonly<UrlState> = Object.freeze({
      fromId: input.srcId,
      toId: input.dstId,
      modes: Object.freeze([...activeModes]),
      availableModes: input.availableModes,
      sortBy: activeSort,
      departAt: effectiveDepartAt,
      avoidDisruptions: effectiveAvoidDisruptions,
    });
    deps.setResult({ plan: data, request: data.routes.length ? request : null });
    deps.setSelectedRouteIdx(safeIdx);
    deps.syncUrl({ ...request, routeIdx: safeIdx });
    deps.onPlanSuccess?.(data, request);
    return { status: 'ok' };
  } catch (error: unknown) {
    if (!lifecycle.isCurrent(handle) || isAbortError(error)) {
      return { status: 'superseded' };
    }
    deps.setPlanError(NETWORK_ERROR_MESSAGE);
    return { status: 'network_error' };
  } finally {
    if (lifecycle.finish(handle)) {
      deps.setPlanning(false);
    }
  }
}

export async function executeDisruptionReplanRequest(
  lifecycle: PlannerRequestLifecycle,
  input: ExecuteDisruptionReplanInput,
  deps: PlannerRequestDeps
): Promise<ReplanOutcome> {
  if (lifecycle.isInFlight() || deps.isPlanning()) {
    return { status: 'ignored' };
  }
  const replanReq = buildDisruptionReplanRequest(input.completed);
  if (!replanReq) {
    return { status: 'ignored' };
  }
  if (!deps.isOnline()) {
    return {
      status: 'offline',
      message: REPLAN_UNAVAILABLE_MESSAGE,
    };
  }

  const handle = lifecycle.beginReplan();
  if (!handle) {
    return { status: 'ignored' };
  }
  deps.setReplanning(true);

  const effectiveModes = replanReq.modes ?? [...input.availableModes];
  const effectiveAvailableModes = replanReq.availableModes ?? input.availableModes;
  const effectiveSort = replanReq.sortBy || 'fastest';
  const fetchFn = deps.fetchImpl ?? fetch;

  try {
    const params = buildPlanQueryParams({
      fromId: replanReq.fromId,
      toId: replanReq.toId,
      modes: effectiveModes,
      availableModes: effectiveAvailableModes,
      sortBy: effectiveSort,
      departAt: replanReq.departAt,
      avoidDisruptions: true,
    });

    const res = await fetchFn(`${deps.apiUrl}/api/routes/plan?${params.toString()}`, {
      signal: handle.signal,
    });
    const { ok, data } = await readApiJson(res, isRoutePlan);
    if (!lifecycle.isCurrent(handle)) {
      return { status: 'superseded' };
    }
    if (!ok) {
      return {
        status: 'failed',
        message: REPLAN_UNAVAILABLE_MESSAGE,
      };
    }
    if (!data.routes || data.routes.length === 0) {
      return {
        status: 'empty',
        message: REPLAN_UNAVAILABLE_MESSAGE,
      };
    }

    const request: Readonly<UrlState> = Object.freeze({
      fromId: replanReq.fromId,
      toId: replanReq.toId,
      modes: Object.freeze([...effectiveModes]),
      availableModes: effectiveAvailableModes,
      sortBy: effectiveSort,
      departAt: replanReq.departAt,
      avoidDisruptions: true,
    });

    deps.setRevealResults(deps.isMobileViewport());
    deps.setPlanError('');
    deps.setResult({ plan: data, request });
    deps.setSelectedRouteIdx(0);
    deps.syncUrl({ ...request, routeIdx: 0 });
    deps.onPlanSuccess?.(data, request);

    const stillAffected = isRouteStillAffectedByStop(data, 0, input.affectedStopId);
    return stillAffected
      ? { status: 'still_affected', stillAffected: true }
      : { status: 'replaced', stillAffected: false };
  } catch (error: unknown) {
    if (!lifecycle.isCurrent(handle) || isAbortError(error)) {
      return { status: 'superseded' };
    }
    return {
      status: 'failed',
      message: REPLAN_UNAVAILABLE_MESSAGE,
    };
  } finally {
    if (lifecycle.finish(handle)) {
      deps.setReplanning(false);
    }
  }
}

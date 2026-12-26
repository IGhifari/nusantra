import type { UrlState } from './routePlanHelpers';
import type { EntityId, PlannedRoute, RoutePlan } from '../types/transit';

export interface DisruptionReplanRequest {
  fromId: EntityId;
  toId: EntityId;
  modes?: string[];
  availableModes?: readonly string[];
  sortBy?: string;
  departAt: string | null;
  avoidDisruptions: true;
}

/**
 * Builds an avoidance replanning request strictly from the completed journey snapshot,
 * preserving origin, destination, modes, sort, and departure intent while overriding
 * only avoidDisruptions = true.
 */
export function buildDisruptionReplanRequest(
  completed: Readonly<UrlState> | null | undefined
): DisruptionReplanRequest | null {
  if (!completed || !completed.fromId || !completed.toId) return null;
  if (String(completed.fromId) === String(completed.toId)) return null;
  return {
    fromId: completed.fromId,
    toId: completed.toId,
    modes: Array.isArray(completed.modes) && completed.modes.length > 0 ? [...completed.modes] : undefined,
    availableModes: completed.availableModes,
    sortBy: completed.sortBy,
    departAt: completed.departAt ?? null,
    avoidDisruptions: true,
  };
}

export function routeContainsStop(
  route: PlannedRoute | null | undefined,
  stopId: EntityId | null | undefined
): boolean {
  if (!route || stopId == null) return false;
  const target = Number(stopId);
  if (!Number.isFinite(target)) return false;
  for (const leg of route.legs || []) {
    if (Number(leg.from_stop?.id) === target || Number(leg.to_stop?.id) === target) {
      return true;
    }
    for (const st of leg.stops || []) {
      if (Number(st.id) === target) return true;
    }
  }
  return false;
}

/**
 * Returns true if the chosen replacement route still passes through the disrupted stop
 * or is explicitly marked as affected by that stop in disruption_avoidance metadata.
 */
export function isRouteStillAffectedByStop(
  plan: RoutePlan,
  routeIdx: number,
  stopId: EntityId | null | undefined
): boolean {
  if (stopId == null) return false;
  const target = Number(stopId);
  if (!Number.isFinite(target)) return false;
  const route = plan.routes?.[routeIdx];
  if (!route) return false;
  if (routeContainsStop(route, target)) return true;
  if (route.disruption_avoidance?.affected_stops?.some((s) => Number(s.stop_id) === target)) {
    return true;
  }
  if (plan.disruption_avoidance?.affected_stops_on_route?.some((s) => Number(s.stop_id) === target)) {
    return true;
  }
  return false;
}

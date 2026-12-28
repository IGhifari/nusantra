import { BODETABEK_OPERATORS } from './transitMeta';
import type { EntityId, PlannedRoute, Region, Stop } from '../types/transit';

export type StopMarkerState =
  | 'selected'
  | 'origin'
  | 'destination'
  | 'transfer'
  | 'on_route'
  | 'reported'
  | 'nearby'
  | 'normal';

export type RouteStopRole = 'origin' | 'destination' | 'transfer' | 'on_route' | null;

export interface StopMarkerStateInput {
  isSelected?: boolean;
  routeRole?: RouteStopRole;
  hasActiveReport?: boolean;
  isNearby?: boolean;
}

/**
 * Resolves the highest-priority visual state for a transit stop marker.
 * Uses only explicit stop/route/live metadata; never fabricates live state.
 */
export function classifyStopMarkerState({
  isSelected = false,
  routeRole = null,
  hasActiveReport = false,
  isNearby = false,
}: StopMarkerStateInput): StopMarkerState {
  if (isSelected) return 'selected';
  if (routeRole === 'origin') return 'origin';
  if (routeRole === 'destination') return 'destination';
  if (routeRole === 'transfer') return 'transfer';
  if (hasActiveReport) return 'reported';
  if (routeRole === 'on_route') return 'on_route';
  if (isNearby) return 'nearby';
  return 'normal';
}

/**
 * Extracts explicit stop roles (origin, destination, transfer, on_route) from an active PlannedRoute.
 */
export function buildActiveRouteStopRoles(
  activeRoute: PlannedRoute | null | undefined,
): Map<number, RouteStopRole> {
  const roles = new Map<number, RouteStopRole>();
  const legs = activeRoute?.legs;
  if (!Array.isArray(legs) || legs.length === 0) return roles;

  for (const leg of legs) {
    for (const st of leg.stops || []) {
      const id = Number(st.id);
      if (Number.isFinite(id) && !roles.has(id)) {
        roles.set(id, 'on_route');
      }
    }
    const fromId = Number(leg.from_stop?.id);
    const toId = Number(leg.to_stop?.id);
    if (Number.isFinite(fromId) && !roles.has(fromId)) roles.set(fromId, 'on_route');
    if (Number.isFinite(toId) && !roles.has(toId)) roles.set(toId, 'on_route');
  }

  for (let i = 1; i < legs.length; i++) {
    const leg = legs[i];
    const fromId = Number(leg.from_stop?.id);
    if (Number.isFinite(fromId)) roles.set(fromId, 'transfer');
    if (leg.type === 'transfer') {
      const toId = Number(leg.to_stop?.id);
      if (Number.isFinite(toId)) roles.set(toId, 'transfer');
    }
  }

  const originId = Number(legs[0]?.from_stop?.id);
  const destId = Number(legs[legs.length - 1]?.to_stop?.id);
  if (Number.isFinite(originId)) roles.set(originId, 'origin');
  if (Number.isFinite(destId)) roles.set(destId, 'destination');

  return roles;
}

/** Returns true when stop metadata indicates multimodal/bus interchange connections. */
export function hasStopInterchangeMetadata(stop: Pick<Stop, 'metadata'> | null | undefined): boolean {
  const busTransit = stop?.metadata?.bus_transit;
  return typeof busTransit === 'string' && busTransit.trim().length > 0;
}

/** Formats real nearby distance in meters without fabricating values for missing data. */
export function formatStopDistance(distanceM: number | null | undefined): string | null {
  if (typeof distanceM !== 'number' || !Number.isFinite(distanceM) || distanceM < 0) {
    return null;
  }
  const rounded = Math.round(distanceM);
  if (rounded >= 1000) {
    const tenths = Math.round(rounded / 100);
    const km = (tenths / 10).toFixed(1).replace('.', ',');
    return `${km} km`;
  }
  return `${rounded} m`;
}

/** Builds an accessible, non-color-only label for a Leaflet MarkerCluster badge. */
export function describeClusterAccessibility(count: number, hasReport: boolean): string {
  const safeCount = Number.isFinite(count) && count >= 0 ? Math.round(count) : 0;
  return hasReport
    ? `${safeCount} stasiun dan halte (termasuk laporan aktif)`
    : `${safeCount} stasiun dan halte`;
}

/** Resolves a human-readable region name from region_code using loaded Region metadata or safe title-case fallback. */
export function resolveStopRegionLabel(
  regionCode: string | null | undefined,
  regions?: readonly Region[] | null,
): string | null {
  if (!regionCode || typeof regionCode !== 'string') return null;
  const trimmed = regionCode.trim();
  if (!trimmed) return null;
  const found = regions?.find((r) => r.code === trimmed);
  if (found?.name) return found.name;
  return trimmed
    .split('_')
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

export interface StopMetadataFact {
  label: string;
  value: string;
}

/** Extracts real, verified supporting metadata rows from stop.metadata without inventing fields. */
export function extractStopMetadataFacts(stop: Pick<Stop, 'metadata'> | null | undefined): StopMetadataFact[] {
  const meta = stop?.metadata;
  if (!meta) return [];
  const facts: StopMetadataFact[] = [];
  if (typeof meta.operator === 'string' && meta.operator.trim()) {
    const operator = meta.operator.trim();
    const known = Object.entries(BODETABEK_OPERATORS).find(([id]) => id === operator);
    const label = /^[a-zA-Z0-9]+(?:_[a-zA-Z0-9]+)+$/.test(operator)
      ? operator.split('_').map(word => /^(lrt|mrt|kai|krl|brt)$/i.test(word)
        ? word.toUpperCase()
        : word.charAt(0).toUpperCase() + word.slice(1)).join(' ')
      : operator;
    facts.push({ label: 'Operator', value: known?.[1] ?? label });
  }
  if (typeof meta.line === 'string' && meta.line.trim()) {
    facts.push({ label: 'Lintas / Koridor', value: meta.line.trim() });
  }
  if (typeof meta.branch === 'string' && meta.branch.trim()) {
    facts.push({ label: 'Cabang', value: meta.branch.trim() });
  }
  if (typeof meta.service === 'string' && meta.service.trim()) {
    facts.push({ label: 'Layanan', value: meta.service.trim() });
  }
  if (typeof meta.bus_transit === 'string' && meta.bus_transit.trim()) {
    facts.push({ label: 'Integrasi & Transit', value: meta.bus_transit.trim() });
  }
  if (typeof meta.notes === 'string' && meta.notes.trim()) {
    facts.push({ label: 'Catatan Operasional', value: meta.notes.trim() });
  }
  return facts;
}

/** Builds a safe planner deep-link href that pre-fills this stop as origin or destination. */
export function buildStopPlannerHref(stopId: EntityId, role: 'from' | 'to'): string {
  const safeId = encodeURIComponent(String(stopId));
  return `/?${role}=${safeId}`;
}

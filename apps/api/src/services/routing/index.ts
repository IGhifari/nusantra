import { isRecord, isOneOf } from '@transit/shared';
import type { ParseDepartAtError } from '../../utils/wibTime.js';
import type { DepartInfo, NetworkData, NetworkRoute, PathStep, PlanOptions, RoutingError, RoutingSuccess, StopPenalty, RouteSummary, DisruptionContext } from './types.js';
import { pool } from '../../config/db.js';
import { DEFAULT_ROUTING, env } from '../../config/env.js';
import { parseDepartAt } from '../../utils/wibTime.js';
import {
  areRegionsConnected,
  DEFAULT_REGION_CODE,
  getConnectedRegionCodes,
  regionTimeZone,
  SUPPORTED_ROUTING_TIMEZONE,
} from '../region.service.js';
import {
  findCachedRegionForStops,
  getCombinedNetwork,
  getNetwork,
  invalidateNetworkCache,
} from './networkLoader.js';
import {
  extractIntermediateStopIdsFromPath,
  loadActiveStopPenalties,
} from './disruptionPenalties.js';
import { runDijkstra } from './pathfinder.js';
import { findNextServiceInfo } from './serviceInfo.js';
import { compareRoutes, VALID_ROUTE_SORTS } from './sorting.js';
import { summarizePath } from './summarize/index.js';

export { invalidateNetworkCache, VALID_ROUTE_SORTS };
const regionTimeZones = new Map<string | undefined, string>();

const COMMERCIAL_2026_ROUTE_CODES = new Set([
  'ABA', 'ASM', 'AWL', 'ALW', 'TAK', 'GJY', 'PWJ', 'MLB', 'HRN', 'PHY', 'BEX',
]);

export const ROUTING_ASSUMPTIONS_TEXT =
  'Waktu tempuh, jam operasional, dan tarif bersifat estimasi berdasarkan rata-rata waktu antar perhentian, headway per periode, dan aturan tarif statis. Jadwal mengikuti pola hari kerja dan akhir pekan. Jadwal khusus hari libur nasional belum dimodelkan dan dapat berbeda sesuai kebijakan operator.';

function isDepartInfo(value: unknown): value is DepartInfo {
  if (!isRecord(value) || !(value.date instanceof Date)) return false;
  return ['year', 'month', 'day', 'dayOfWeek', 'hour', 'minute', 'minuteOfDay'].every((key) => typeof value[key] === 'number') &&
    ['hhmm', 'isoDate', 'isoWib', 'timeZone'].every((key) => typeof value[key] === 'string') &&
    isOneOf(value.dayType, ['weekday', 'weekend']) && isOneOf(value.zoneLabel, ['WIB', 'WITA', 'WIT']) &&
    (value.explicit === undefined || typeof value.explicit === 'boolean') && value.error === undefined;
}

function resolveDepartInfo(departAt: unknown, timeZone = 'Asia/Jakarta'): DepartInfo | ParseDepartAtError {
  if (isDepartInfo(departAt)) return departAt;
  if (departAt instanceof Date) {
    return parseDepartAt(departAt.toISOString(), new Date(), timeZone);
  }
  return parseDepartAt(departAt, new Date(), timeZone);
}

function collectPathModes(pathEdges: PathStep[] | null, routesById: Map<number, NetworkRoute>) {
  const modes = new Set<string>();
  if (!Array.isArray(pathEdges)) return modes;
  for (const step of pathEdges) {
    if (step?.edge?.kind !== 'ride') continue;
    const route = routesById.get(step.edge.routeId);
    if (route?.mode) modes.add(route.mode);
  }
  return modes;
}

function getEffectiveAllowedModes(network: NetworkData, allowedModes: Set<string> | null) {
  if (allowedModes) return new Set(allowedModes);
  const modes = new Set<string>();
  for (const route of network.routesById.values()) {
    if (route?.mode) modes.add(route.mode);
  }
  return modes;
}

/**
 * Generates single-mode exclusion candidates for sort="cheapest" so combinations
 * (e.g., JakLingko TJ BRT + MRT/LRT without KRL, or KRL-only without MRT) are
 * always evaluated alongside biased and unbiased passes.
 */
function runCheapestModeExclusionPasses(
  fromStopId: number,
  toStopId: number,
  network: NetworkData,
  allowedModes: Set<string> | null,
  departInfo: DepartInfo,
  seedPaths: (PathStep[] | null)[],
  tryPush: (path: PathStep[] | null, penalize: boolean) => boolean,
  stopPenalties: Map<number, StopPenalty> | null = null
) {
  const effectiveModes = getEffectiveAllowedModes(network, allowedModes);
  if (effectiveModes.size < 2) return;

  const modesToExclude = new Set<string>();
  for (const pathEdges of seedPaths) {
    for (const mode of collectPathModes(pathEdges, network.routesById)) {
      if (effectiveModes.has(mode)) modesToExclude.add(mode);
    }
  }
  // Always try excluding KRL when JakLingko-eligible modes are available alongside KRL
  if (
    effectiveModes.has('krl') &&
    effectiveModes.has('transjakarta') &&
    (effectiveModes.has('mrt') || effectiveModes.has('lrt'))
  ) {
    modesToExclude.add('krl');
  }

  let withoutKrlUsedLrt = false;
  for (const excludedMode of modesToExclude) {
    const subModes = new Set([...effectiveModes].filter((m) => m !== excludedMode));
    if (subModes.size === 0) continue;
    const candidate = runDijkstra(fromStopId, toStopId, network, new Map(), {
      allowedModes: subModes,
      departInfo,
      enforceServiceHours: true,
      stopPenalties,
    });
    if (
      excludedMode === 'krl' &&
      candidate &&
      collectPathModes(candidate, network.routesById).has('lrt')
    ) {
      withoutKrlUsedLrt = true;
    }
    tryPush(candidate, false);
  }

  // If excluding KRL still routed via LRT (e.g. expensive LRT Jabodebek), also try TJ + MRT for JakLingko
  if (withoutKrlUsedLrt && effectiveModes.has('transjakarta') && effectiveModes.has('mrt')) {
    const tjMrtCandidate = runDijkstra(fromStopId, toStopId, network, new Map(), {
      allowedModes: new Set(['transjakarta', 'mrt']),
      departInfo,
      enforceServiceHours: true,
      stopPenalties,
    });
    tryPush(tjMrtCandidate, false);
  }

  // Always check low-fare single-mode networks (flat-fare TransJakarta & subsidized KRL) when available
  if (effectiveModes.has('transjakarta')) {
    const tjOnly = runDijkstra(fromStopId, toStopId, network, new Map(), {
      allowedModes: new Set(['transjakarta']),
      departInfo,
      enforceServiceHours: true,
      stopPenalties,
    });
    tryPush(tjOnly, false);
  }
  if (effectiveModes.has('krl')) {
    const krlOnly = runDijkstra(fromStopId, toStopId, network, new Map(), {
      allowedModes: new Set(['krl']),
      preferCheapModes: true,
      departInfo,
      enforceServiceHours: true,
      stopPenalties,
    });
    tryPush(krlOnly, false);
  }
}

/**
 * Derives the transit region from the origin stop and verifies both stops belong to
 * the same active, supported region.
 *
 * Fast path: checks valid regional caches first, then falls back to the default
 * 'jabodetabek' network before issuing an extra DB lookup. This keeps warm-cache
 * routing at 0 DB queries and preserves the exact 6-query contract expected by
 * existing mocked unit tests (routing.test.js, serviceHours.test.js), while
 * producing identical user-visible behavior to querying stops directly:
 * - missing/inactive stop -> 404
 * - origin and destination in different regions (either direction) -> 400
 * - region status 'coming_soon' or timezone outside WIB/WITA/WIT -> 422
 */
async function networkForEndpoints(network: NetworkData, fromStopId: number, toStopId: number) {
  const stopIds = [fromStopId, toStopId];
  if (!network.regionCodes && stopIds.some((id) => network.intercityStopIds?.has(id))) {
    network = await getCombinedNetwork(getConnectedRegionCodes(network.regionCode));
  }
  return { regionCode: network.regionCode, network,
    timeZone: network.stopsById.get(fromStopId)?.timezone
      || (regionTimeZones.get(network.stopsById.get(fromStopId)?.region_code))
      || regionTimeZone((network.stopsById.get(fromStopId)?.region_code)) };
}

async function resolveRegionForStops(fromStopId: number, toStopId: number): Promise<RoutingError | { error?: undefined; regionCode: string; network: NetworkData; timeZone: string }> {
  const cached = findCachedRegionForStops(fromStopId, toStopId);
  if (cached) {
    return networkForEndpoints(cached.network, fromStopId, toStopId);
  }

  const defaultNet = await getNetwork(DEFAULT_REGION_CODE);
  if (defaultNet.stopsById.has(fromStopId) && defaultNet.stopsById.has(toStopId)) {
    return networkForEndpoints(defaultNet, fromStopId, toStopId);
  }

  const lookupIds = fromStopId === toStopId ? [fromStopId] : [fromStopId, toStopId];
  const res = await pool.query<{ id: string; region_code: string; region_status: string; region_timezone: string }>(
    `SELECT s.id, s.region_code, r.status AS region_status, r.timezone AS region_timezone
     FROM stops s
     JOIN regions r ON r.code = s.region_code
     WHERE s.id = ANY($1::bigint[]) AND s.is_active = TRUE`,
    [lookupIds]
  );

  const byId = new Map((res?.rows || []).map((row) => [Number(row.id), row]));
  const fromRow = byId.get(fromStopId);
  const toRow = byId.get(toStopId);

  if (!fromRow || !toRow) {
    return { error: 'Stop not found', status: 404 };
  }

  if (fromRow.region_code !== toRow.region_code) {
    if (!areRegionsConnected(fromRow.region_code, toRow.region_code)) {
      return {
        error:
          'Stasiun asal dan tujuan berada di wilayah berbeda. Perjalanan antarwilayah belum didukung.',
        status: 400,
      };
    }

    if (
      fromRow.region_status === 'coming_soon' ||
      toRow.region_status === 'coming_soon' ||
      ![SUPPORTED_ROUTING_TIMEZONE, 'Asia/Makassar', 'Asia/Jayapura'].includes(fromRow.region_timezone) ||
      ![SUPPORTED_ROUTING_TIMEZONE, 'Asia/Makassar', 'Asia/Jayapura'].includes(toRow.region_timezone)
    ) {
      return {
        error: 'Wilayah belum didukung untuk perencanaan rute saat ini.',
        status: 422,
      };
    }

    const connectedRegions = getConnectedRegionCodes(fromRow.region_code);
    const combinedNetwork = await getCombinedNetwork(connectedRegions);
    regionTimeZones.set(fromRow.region_code, fromRow.region_timezone);
    regionTimeZones.set(toRow.region_code, toRow.region_timezone);
    return { regionCode: combinedNetwork.regionCode, network: combinedNetwork, timeZone: fromRow.region_timezone };
  }

  if (
    fromRow.region_status === 'coming_soon' ||
    ![SUPPORTED_ROUTING_TIMEZONE, 'Asia/Makassar', 'Asia/Jayapura'].includes(fromRow.region_timezone)
  ) {
    return {
      error: 'Wilayah belum didukung untuk perencanaan rute saat ini.',
      status: 422,
    };
  }

  const network = await getNetwork(fromRow.region_code);
  regionTimeZones.set(fromRow.region_code, fromRow.region_timezone);
  return networkForEndpoints(network, fromStopId, toStopId);
}

/**
 * Plans up to 3 distinct routes between fromStopId and toStopId (FR-5..FR-8).
 * Region is automatically derived from the origin stop (no region query parameter).
 * Optional options:
 * - modes?: string[] | null
 * - sort?: 'fastest' | 'cheapest' | 'fewest_transfers'
 * - departAt?: string | Date | parsed departInfo (defaults to now WIB)
 * - avoidDisruptions?: boolean (defaults to false; loads fresh active_reports penalties)
 * - cheapestMaxTimeRatio?: number (overrides CHEAPEST_MAX_TIME_RATIO; 0 = disabled)
 */
export async function planRoutes(fromStopId: number, toStopId: number, options: PlanOptions = {}): Promise<RoutingError | RoutingSuccess> {
  const resolved = await resolveRegionForStops(fromStopId, toStopId);
  if (resolved.error !== undefined) {
    return { error: resolved.error, status: resolved.status };
  }

  const { network } = resolved;
  if (fromStopId === toStopId) {
    return { error: 'Origin and destination must be different', status: 400 };
  }

  const departInfo = resolveDepartInfo(options?.departAt, resolved.timeZone);
  if ('error' in departInfo) {
    return { error: departInfo.error, status: 400 };
  }

  const allowedModes =
    Array.isArray(options?.modes) && options.modes.length > 0
      ? new Set(options.modes)
      : null;
  const sort = typeof options?.sort === 'string' && VALID_ROUTE_SORTS.has(options.sort) ? options.sort : 'fastest';
  const avoidDisruptions = Boolean(options?.avoidDisruptions);

  let stopPenalties: Map<number, StopPenalty> | null = null;
  let disruptionContext: DisruptionContext | null = null;
  if (avoidDisruptions) {
    stopPenalties = await loadActiveStopPenalties(network.stopsById);
    let baselineAffectedIds: number[] = [];
    if (stopPenalties.size > 0) {
      const baselinePath = runDijkstra(fromStopId, toStopId, network, new Map(), {
        allowedModes,
        transferPenalty: sort === 'fewest_transfers' ? 25 : 0,
        preferCheapModes: sort === 'cheapest',
        departInfo,
        enforceServiceHours: true,
      });
      baselineAffectedIds = extractIntermediateStopIdsFromPath(
        baselinePath,
        fromStopId,
        toStopId
      ).filter((id) => stopPenalties!.has(id));
    }
    disruptionContext = {
      enabled: true,
      fromStopId,
      toStopId,
      stopPenalties,
      baselineAffectedIds,
    };
  }

  const results: RouteSummary[] = [];
  const seenSignatures = new Set();
  const penaltyEdgeCounts = new Map<string, number>();

  const tryPush = (pathEdges: PathStep[] | null, penalize = true) => {
    if (!pathEdges) return false;
    const sig = pathEdges.map((p) => p.edgeSig).join('|');
    if (!seenSignatures.has(sig)) {
      seenSignatures.add(sig);
      results.push(summarizePath(pathEdges, network, departInfo, disruptionContext));
    }
    if (penalize) {
      for (const p of pathEdges) {
        penaltyEdgeCounts.set(p.edgeSig, (penaltyEdgeCounts.get(p.edgeSig) || 0) + 1);
      }
    }
    return true;
  };

  let cheapBiasedPath: PathStep[] | null = null;
  if (sort === 'fewest_transfers') {
    const directCandidate = runDijkstra(fromStopId, toStopId, network, new Map(), {
      allowedModes,
      transferPenalty: 25,
      departInfo,
      enforceServiceHours: true,
      stopPenalties,
    });
    tryPush(directCandidate, false);
  } else if (sort === 'cheapest') {
    cheapBiasedPath = runDijkstra(fromStopId, toStopId, network, new Map(), {
      allowedModes,
      preferCheapModes: true,
      departInfo,
      enforceServiceHours: true,
      stopPenalties,
    });
    tryPush(cheapBiasedPath, false);
  }

  let unbiasedPath: PathStep[] | null = null;
  const maxAttempts = sort === 'fastest' ? 3 : 5;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const pathEdges = runDijkstra(fromStopId, toStopId, network, penaltyEdgeCounts, {
      allowedModes,
      departInfo,
      enforceServiceHours: true,
      stopPenalties,
    });
    if (attempt === 0) unbiasedPath = pathEdges;
    if (!tryPush(pathEdges, true)) break;
  }

  // A published through train can tie with an itinerary that leaves and reboards it.
  // Include the direct ride so the requested sort can compare its single ticket.
  const directRoutes = new Set((network.adj.get(fromStopId) || [])
    .filter((edge) => edge.tripCode).map((edge) => edge.routeId));
  for (const directRouteId of directRoutes) {
    tryPush(runDijkstra(fromStopId, toStopId, network, new Map(), {
      allowedModes, departInfo, directRouteId, stopPenalties,
    }), false);
  }

  if (sort === 'cheapest') {
    // Commercial tickets have no fixed amount. Keep a priced local/PSO alternative
    // even if a faster commercial train dominates the time-based graph search.
    const commercialRouteIds = new Set([...network.routesById.entries()]
      .filter(([, route]) => route.code !== null && COMMERCIAL_2026_ROUTE_CODES.has(route.code))
      .map(([id]) => id));
    if (commercialRouteIds.size > 0) {
      tryPush(runDijkstra(fromStopId, toStopId, network, new Map(), {
        allowedModes, excludedRouteIds: commercialRouteIds,
        preferCheapModes: true, departInfo, enforceServiceHours: true, stopPenalties,
      }), false);
    }
    runCheapestModeExclusionPasses(
      fromStopId,
      toStopId,
      network,
      allowedModes,
      departInfo,
      [unbiasedPath, cheapBiasedPath],
      tryPush,
      stopPenalties
    );
  }

  let rankedResults = results;
  if (sort === 'cheapest' && results.length > 0) {
    const maxTimeRatio =
      options?.cheapestMaxTimeRatio !== undefined
        ? Number(options.cheapestMaxTimeRatio)
        : (env.routing?.cheapestMaxTimeRatio ?? DEFAULT_ROUTING.cheapestMaxTimeRatio);
    if (Number.isFinite(maxTimeRatio) && maxTimeRatio > 0) {
      const routeUsesWhoosh = (r: RouteSummary) =>
        Array.isArray(r?.legs) && r.legs.some((l) => l.type === 'ride' && l.mode === 'whoosh');
      const fastestMinutes = Math.min(...results.map((r) => r.total_est_minutes));
      const nonWhooshRoutes = results.filter((r) => !routeUsesWhoosh(r));
      const fastestNonWhooshMinutes =
        nonWhooshRoutes.length > 0
          ? Math.min(...nonWhooshRoutes.map((r) => r.total_est_minutes))
          : fastestMinutes;
      const withinRatio = results.filter((r) => {
        const baseline = routeUsesWhoosh(r) ? fastestMinutes : fastestNonWhooshMinutes;
        return r.total_est_minutes <= baseline * maxTimeRatio;
      });
      const hasAnyPriced = results.some((r) => typeof r.total_est_fare_idr === 'number');
      const withinHasPriced = withinRatio.some((r) => typeof r.total_est_fare_idr === 'number');
      if (withinRatio.length > 0 && (!hasAnyPriced || withinHasPriced)) {
        rankedResults = withinRatio;
      }
    }
  }

  rankedResults.sort((a, b) => compareRoutes(a, b, sort));

  let serviceNotice: string | null = null;
  let nextServiceAt: string | null = null;
  let nextServiceDepartAt: string | null = null;
  if (rankedResults.length === 0) {
    const nextInfo = findNextServiceInfo(fromStopId, toStopId, network, allowedModes, departInfo);
    serviceNotice = nextInfo.service_notice;
    nextServiceAt = nextInfo.next_service_at;
    nextServiceDepartAt = nextInfo.next_service_depart_at;
  }

  const topRoutes = rankedResults.slice(0, 3);
  const primaryDisruptionAvoidance = topRoutes[0]?.disruption_avoidance;
  const disruptionAvoidanceSummary = avoidDisruptions
    ? {
        enabled: true,
        active_disrupted_stops_count: stopPenalties?.size || 0,
        avoided_stops: primaryDisruptionAvoidance?.avoided_stops || [],
        affected_stops_on_route: primaryDisruptionAvoidance?.affected_stops || [],
      }
    : {
        enabled: false,
        active_disrupted_stops_count: 0,
        avoided_stops: [],
        affected_stops_on_route: [],
      };

  return {
    origin: network.stopsById.get(fromStopId),
    destination: network.stopsById.get(toStopId),
    depart_at: departInfo.isoWib,
    depart_time_wib: departInfo.hhmm,
    depart_timezone: departInfo.timeZone,
    depart_zone_label: departInfo.zoneLabel,
    day_type: departInfo.dayType,
    service_notice: serviceNotice,
    next_service_at: nextServiceAt,
    next_service_depart_at: nextServiceDepartAt,
    assumptions: ROUTING_ASSUMPTIONS_TEXT,
    disruption_avoidance: disruptionAvoidanceSummary,
    routes: topRoutes,
  };
}

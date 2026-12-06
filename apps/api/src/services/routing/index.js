import { pool } from '../../config/db.js';
import { parseDepartAt } from '../../utils/wibTime.js';
import { DEFAULT_REGION_CODE, SUPPORTED_ROUTING_TIMEZONE } from '../region.service.js';
import {
  findCachedRegionForStops,
  getNetwork,
  invalidateNetworkCache,
} from './networkLoader.js';
import { runDijkstra } from './pathfinder.js';
import { findNextServiceInfo } from './serviceInfo.js';
import { compareRoutes, VALID_ROUTE_SORTS } from './sorting.js';
import { summarizePath } from './summarize/index.js';

export { invalidateNetworkCache, VALID_ROUTE_SORTS };

const ROUTING_ASSUMPTIONS_TEXT =
  'Waktu tempuh, jam operasional, dan tarif bersifat estimasi berdasarkan rata-rata waktu antar perhentian, headway per periode, dan aturan tarif statis. Hari libur nasional mengikuti pola akhir pekan.';

function resolveDepartInfo(departAt) {
  if (departAt && typeof departAt === 'object' && departAt.date instanceof Date) {
    return departAt;
  }
  if (departAt instanceof Date) {
    return parseDepartAt(departAt.toISOString());
  }
  return parseDepartAt(departAt);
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
 * - region status 'coming_soon' or timezone !== 'Asia/Jakarta' -> 422
 */
async function resolveRegionForStops(fromStopId, toStopId) {
  const cached = findCachedRegionForStops(fromStopId, toStopId);
  if (cached) {
    return { regionCode: cached.regionCode, network: cached.network };
  }

  const defaultNet = await getNetwork(DEFAULT_REGION_CODE);
  if (defaultNet.stopsById.has(fromStopId) && defaultNet.stopsById.has(toStopId)) {
    return { regionCode: DEFAULT_REGION_CODE, network: defaultNet };
  }

  const lookupIds = fromStopId === toStopId ? [fromStopId] : [fromStopId, toStopId];
  const res = await pool.query(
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
    return {
      error:
        'Stasiun asal dan tujuan berada di wilayah berbeda. Perjalanan antarwilayah belum didukung.',
      status: 400,
    };
  }

  if (
    fromRow.region_status === 'coming_soon' ||
    fromRow.region_timezone !== SUPPORTED_ROUTING_TIMEZONE
  ) {
    return {
      error: 'Wilayah belum didukung untuk perencanaan rute saat ini.',
      status: 422,
    };
  }

  const network = await getNetwork(fromRow.region_code);
  return { regionCode: fromRow.region_code, network };
}

/**
 * Plans up to 3 distinct routes between fromStopId and toStopId (FR-5..FR-8).
 * Region is automatically derived from the origin stop (no region query parameter).
 * Optional options:
 * - modes?: string[] | null
 * - sort?: 'fastest' | 'cheapest' | 'fewest_transfers'
 * - departAt?: string | Date | parsed departInfo (defaults to now WIB)
 */
export async function planRoutes(fromStopId, toStopId, options = {}) {
  const resolved = await resolveRegionForStops(fromStopId, toStopId);
  if (resolved.error) {
    return { error: resolved.error, status: resolved.status };
  }

  const { network } = resolved;
  if (fromStopId === toStopId) {
    return { error: 'Origin and destination must be different', status: 400 };
  }

  const departInfo = resolveDepartInfo(options?.departAt);
  if (departInfo?.error) {
    return { error: departInfo.error, status: 400 };
  }

  const allowedModes =
    Array.isArray(options?.modes) && options.modes.length > 0
      ? new Set(options.modes)
      : null;
  const sort = VALID_ROUTE_SORTS.has(options?.sort) ? options.sort : 'fastest';

  const results = [];
  const seenSignatures = new Set();
  const penaltyEdgeCounts = new Map();

  const tryPush = (pathEdges, penalize = true) => {
    if (!pathEdges) return false;
    const sig = pathEdges.map((p) => p.edgeSig).join('|');
    if (!seenSignatures.has(sig)) {
      seenSignatures.add(sig);
      results.push(summarizePath(pathEdges, network, departInfo));
    }
    if (penalize) {
      for (const p of pathEdges) {
        penaltyEdgeCounts.set(p.edgeSig, (penaltyEdgeCounts.get(p.edgeSig) || 0) + 1);
      }
    }
    return true;
  };

  // Extra specialized candidate passes for fewest_transfers / cheapest
  if (sort === 'fewest_transfers') {
    const directCandidate = runDijkstra(fromStopId, toStopId, network, new Map(), {
      allowedModes,
      transferPenalty: 25,
      departInfo,
      enforceServiceHours: true,
    });
    tryPush(directCandidate, false);
  } else if (sort === 'cheapest') {
    const cheapCandidate = runDijkstra(fromStopId, toStopId, network, new Map(), {
      allowedModes,
      preferCheapModes: true,
      departInfo,
      enforceServiceHours: true,
    });
    tryPush(cheapCandidate, false);
  }

  const maxAttempts = sort === 'fastest' ? 3 : 5;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const pathEdges = runDijkstra(fromStopId, toStopId, network, penaltyEdgeCounts, {
      allowedModes,
      departInfo,
      enforceServiceHours: true,
    });
    if (!tryPush(pathEdges, true)) break;
  }

  results.sort((a, b) => compareRoutes(a, b, sort));

  let serviceNotice = null;
  let nextServiceAt = null;
  if (results.length === 0) {
    const nextInfo = findNextServiceInfo(fromStopId, toStopId, network, allowedModes, departInfo);
    serviceNotice = nextInfo.service_notice;
    nextServiceAt = nextInfo.next_service_at;
  }

  return {
    origin: network.stopsById.get(fromStopId),
    destination: network.stopsById.get(toStopId),
    depart_at: departInfo.isoWib,
    depart_time_wib: departInfo.hhmm,
    day_type: departInfo.dayType,
    service_notice: serviceNotice,
    next_service_at: nextServiceAt,
    assumptions: ROUTING_ASSUMPTIONS_TEXT,
    routes: results.slice(0, 3),
  };
}

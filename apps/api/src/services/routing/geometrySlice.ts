import type { GeoJsonGeometry } from '../../types/db.js';

export interface GeoStopPoint {
  latitude: number;
  longitude: number;
}

interface ProjectionCandidate {
  distM: number;
  distanceAlongM: number;
}

const EARTH_RADIUS_M = 6_371_000;
const DEG_TO_RAD = Math.PI / 180;
const COORD_EPS = 1e-7;
const MIN_FORWARD_PROGRESS_M = 1.0;
const BACKWARD_EPS_M = 1e-3;
const MAX_CANDIDATES_PER_STOP = 16;

function haversineMeters(lon1: number, lat1: number, lon2: number, lat2: number): number {
  const dLat = (lat2 - lat1) * DEG_TO_RAD;
  const dLon = (lon2 - lon1) * DEG_TO_RAD;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * DEG_TO_RAD) * Math.cos(lat2 * DEG_TO_RAD) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return EARTH_RADIUS_M * 2 * Math.asin(Math.sqrt(Math.min(1, a)));
}

function projectPointOnSegment(
  pLon: number,
  pLat: number,
  aLon: number,
  aLat: number,
  bLon: number,
  bLat: number
): { t: number; distM: number } {
  const latRef = ((aLat + bLat) / 2) * DEG_TO_RAD;
  const kx = 111_320 * Math.cos(latRef);
  const ky = 110_540;
  const ax = aLon * kx;
  const ay = aLat * ky;
  const bx = bLon * kx;
  const by = bLat * ky;
  const px = pLon * kx;
  const py = pLat * ky;
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  const t = lenSq === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq));
  const projLon = aLon + t * (bLon - aLon);
  const projLat = aLat + t * (bLat - aLat);
  return { t, distM: haversineMeters(pLon, pLat, projLon, projLat) };
}

function computeCumulativeDistances(coords: readonly [number, number][]): number[] | null {
  if (!Array.isArray(coords) || coords.length < 2) return null;
  const cum: number[] = [0];
  for (let i = 0; i < coords.length; i++) {
    const pt = coords[i];
    if (!Array.isArray(pt) || pt.length < 2 || !Number.isFinite(pt[0]) || !Number.isFinite(pt[1])) {
      return null;
    }
    if (i > 0) {
      const prev = coords[i - 1];
      const segLen = haversineMeters(prev[0], prev[1], pt[0], pt[1]);
      cum.push(cum[i - 1] + segLen);
    }
  }
  return cum[cum.length - 1] > 0 ? cum : null;
}

/**
 * Finds all distinct local-minimum passes of a stop within `maxStopDistanceM` along a LineString.
 * Adjacent segments belonging to the same pass are merged into the single closest projection,
 * while separate passes on a loop/racket route remain distinct ordered candidates.
 */
function findStopOccurrencesAlongLine(
  coords: readonly [number, number][],
  cumDist: readonly number[],
  stop: GeoStopPoint,
  maxStopDistanceM: number
): ProjectionCandidate[] {
  if (!Number.isFinite(stop.latitude) || !Number.isFinite(stop.longitude)) return [];

  const rawHits: ProjectionCandidate[] = [];
  for (let i = 0; i < coords.length - 1; i++) {
    const [aLon, aLat] = coords[i];
    const [bLon, bLat] = coords[i + 1];
    const { t, distM } = projectPointOnSegment(stop.longitude, stop.latitude, aLon, aLat, bLon, bLat);
    if (distM <= maxStopDistanceM) {
      const segLen = cumDist[i + 1] - cumDist[i];
      rawHits.push({ distM, distanceAlongM: cumDist[i] + t * segLen });
    }
  }
  if (rawHits.length === 0) return [];

  // Cluster consecutive hits along the same pass (within 2 * maxStopDistanceM along-track)
  const clusterGapM = Math.max(500, maxStopDistanceM * 2);
  const clusters: ProjectionCandidate[][] = [[rawHits[0]]];
  for (let i = 1; i < rawHits.length; i++) {
    const cur = rawHits[i];
    const lastCluster = clusters[clusters.length - 1];
    const lastHit = lastCluster[lastCluster.length - 1];
    if (cur.distanceAlongM - lastHit.distanceAlongM <= clusterGapM) {
      lastCluster.push(cur);
    } else {
      clusters.push([cur]);
    }
  }

  return clusters.map((cluster) =>
    cluster.reduce((best, item) => (item.distM < best.distM ? item : best), cluster[0])
  );
}

function interpolateCoordAtDistance(
  coords: readonly [number, number][],
  cumDist: readonly number[],
  targetDistM: number
): [number, number] {
  if (targetDistM <= 0) return [coords[0][0], coords[0][1]];
  const total = cumDist[cumDist.length - 1];
  if (targetDistM >= total) {
    const last = coords[coords.length - 1];
    return [last[0], last[1]];
  }
  let lo = 0;
  let hi = cumDist.length - 2;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (cumDist[mid] <= targetDistM && targetDistM <= cumDist[mid + 1]) {
      lo = mid;
      break;
    }
    if (cumDist[mid + 1] < targetDistM) lo = mid + 1;
    else hi = mid - 1;
  }
  const segLen = cumDist[lo + 1] - cumDist[lo];
  const t = segLen <= 0 ? 0 : Math.max(0, Math.min(1, (targetDistM - cumDist[lo]) / segLen));
  const [aLon, aLat] = coords[lo];
  const [bLon, bLat] = coords[lo + 1];
  return [aLon + t * (bLon - aLon), aLat + t * (bLat - aLat)];
}

function sameCoord(a: readonly [number, number], b: readonly [number, number]): boolean {
  return Math.abs(a[0] - b[0]) <= COORD_EPS && Math.abs(a[1] - b[1]) <= COORD_EPS;
}

function sliceCoordsByDistance(
  coords: readonly [number, number][],
  cumDist: readonly number[],
  startDistM: number,
  endDistM: number
): [number, number][] | null {
  if (!Number.isFinite(startDistM) || !Number.isFinite(endDistM)) return null;
  if (endDistM - startDistM <= MIN_FORWARD_PROGRESS_M) return null;

  const result: [number, number][] = [];
  const pushUnique = (pt: [number, number]) => {
    if (result.length === 0 || !sameCoord(result[result.length - 1], pt)) {
      result.push(pt);
    }
  };

  pushUnique(interpolateCoordAtDistance(coords, cumDist, startDistM));
  for (let i = 0; i < coords.length; i++) {
    if (cumDist[i] > startDistM + BACKWARD_EPS_M && cumDist[i] < endDistM - BACKWARD_EPS_M) {
      pushUnique([coords[i][0], coords[i][1]]);
    }
  }
  pushUnique(interpolateCoordAtDistance(coords, cumDist, endDistM));
  return result.length >= 2 ? result : null;
}

/**
 * Occurrence-aware, loop-safe LineString slicer for an ordered leg stop sequence.
 *
 * - Finds all within-tolerance passes of each stop along the shape.
 * - Selects the minimal-span monotonically non-decreasing occurrence chain matching `legStops`.
 * - Rejects ambiguous chains (e.g. two distinct passes of the same stop pair with no intermediate
 *   stops to disambiguate) and returns `null` so callers fall back safely to stop-to-stop geometry.
 */
export function sliceLineStringForLegStops(
  coords: readonly [number, number][],
  legStops: readonly GeoStopPoint[],
  maxStopDistanceM = 250
): GeoJsonGeometry | null {
  const cumDist = computeCumulativeDistances(coords);
  if (!cumDist || !Array.isArray(legStops) || legStops.length < 2) return null;

  const candidatesPerStop: ProjectionCandidate[][] = [];
  for (const stop of legStops) {
    const occs = findStopOccurrencesAlongLine(coords, cumDist, stop, maxStopDistanceM);
    if (occs.length === 0 || occs.length > MAX_CANDIDATES_PER_STOP) return null;
    candidatesPerStop.push(occs);
  }

  // Evaluate monotonic chains starting from each occurrence of the first stop
  const firstOccs = candidatesPerStop[0];
  const validSpans: Array<{ startM: number; endM: number; spanM: number; distSumM: number }> = [];

  for (const startCand of firstOccs) {
    // DP across remaining stops: for each candidate at step k, store minimal distSumM reachable from startCand
    let prevReachable = new Map<number, number>([[0, startCand.distM]]);
    let prevCands: ProjectionCandidate[] = [startCand];

    for (let step = 1; step < candidatesPerStop.length; step++) {
      const curCands = candidatesPerStop[step];
      const nextReachable = new Map<number, number>();
      for (let ci = 0; ci < curCands.length; ci++) {
        const cur = curCands[ci];
        let bestDist = Infinity;
        for (const [pi, accDist] of prevReachable.entries()) {
          const prev = prevCands[pi];
          if (cur.distanceAlongM >= prev.distanceAlongM - BACKWARD_EPS_M) {
            const totalDist = accDist + cur.distM;
            if (totalDist < bestDist) bestDist = totalDist;
          }
        }
        if (Number.isFinite(bestDist)) {
          nextReachable.set(ci, bestDist);
        }
      }
      prevReachable = nextReachable;
      prevCands = curCands;
      if (prevReachable.size === 0) break;
    }

    const lastCands = candidatesPerStop[candidatesPerStop.length - 1];
    for (const [li, distSumM] of prevReachable.entries()) {
      const endCand = lastCands[li];
      const spanM = endCand.distanceAlongM - startCand.distanceAlongM;
      if (spanM > MIN_FORWARD_PROGRESS_M) {
        validSpans.push({
          startM: startCand.distanceAlongM,
          endM: endCand.distanceAlongM,
          spanM,
          distSumM,
        });
      }
    }
  }

  if (validSpans.length === 0) return null;

  validSpans.sort((a, b) => a.spanM - b.spanM || a.distSumM - b.distSumM);
  const best = validSpans[0];

  // Ambiguity check: if no intermediate stops exist (length === 2) and another distinct pass
  // produces a different slice with a comparable span (within 10%), refuse to guess.
  if (legStops.length === 2 && validSpans.length > 1) {
    const second = validSpans[1];
    const distinctStart = Math.abs(second.startM - best.startM) > maxStopDistanceM;
    const distinctEnd = Math.abs(second.endM - best.endM) > maxStopDistanceM;
    if ((distinctStart || distinctEnd) && second.spanM <= best.spanM * 1.1) {
      return null;
    }
  }

  const sliced = sliceCoordsByDistance(coords, cumDist, best.startM, best.endM);
  if (!sliced) return null;
  return { type: 'LineString', coordinates: sliced };
}

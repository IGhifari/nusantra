import { readApiJson, isStopsResponse } from './contracts';
import type { Stop } from '../types/transit';

export interface FetchNearbyStopsParams {
  apiUrl: string;
  lat: number;
  lng: number;
  radius: number;
  limit: number;
  regionCodes: readonly string[];
  signal?: AbortSignal;
  fetchImpl?: typeof fetch;
  fallbackError: string;
}

export function buildNearbyStopsUrl({
  apiUrl,
  lat,
  lng,
  radius,
  limit,
  regionCodes,
}: Pick<FetchNearbyStopsParams, 'apiUrl' | 'lat' | 'lng' | 'radius' | 'limit' | 'regionCodes'>): string {
  const uniqueRegions = [...new Set(regionCodes.map((r) => r.trim()).filter(Boolean))];
  const params = new URLSearchParams({
    lat: String(lat),
    lng: String(lng),
    radius: String(radius),
    limit: String(limit),
  });
  if (uniqueRegions.length > 0) {
    params.set('regions', uniqueRegions.join(','));
  }
  return `${apiUrl}/api/stops/nearby?${params.toString()}`;
}

export async function fetchNearbyStops({
  apiUrl,
  lat,
  lng,
  radius,
  limit,
  regionCodes,
  signal,
  fetchImpl = fetch,
  fallbackError,
}: FetchNearbyStopsParams): Promise<Stop[]> {
  const url = buildNearbyStopsUrl({ apiUrl, lat, lng, radius, limit, regionCodes });
  const res = await fetchImpl(url, signal ? { signal } : undefined);
  const { ok, data } = await readApiJson(res, isStopsResponse);
  if (!ok) {
    if (res.status === 429) {
      throw new Error(data.error || 'Terlalu banyak permintaan. Coba lagi sebentar lagi.');
    }
    throw new Error(data.error || fallbackError);
  }
  return [...(data.stops || [])].sort(
    (a, b) => (a.distance_m ?? Number.POSITIVE_INFINITY) - (b.distance_m ?? Number.POSITIVE_INFINITY)
  );
}

export function selectNearestOriginStop(
  stops: readonly Stop[],
  selectedModes: readonly string[]
): Stop | null {
  if (stops.length === 0) return null;
  const modeSet = new Set(selectedModes);
  return stops.find((stop) => modeSet.has(stop.mode)) || stops[0];
}

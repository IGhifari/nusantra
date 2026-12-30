import type { LatLngTuple } from 'leaflet';
import type { PlannedRoute, RouteLeg } from '../../types/transit';

export function getLegMapCoordinates(leg: RouteLeg): LatLngTuple[] {
  const shape = leg.geometry?.type === 'LineString' && Array.isArray(leg.geometry.coordinates)
    ? leg.geometry.coordinates : null;
  if (shape && shape.length >= 2 && shape.every((point) => Array.isArray(point) &&
      point.length >= 2 && Number.isFinite(point[0]) && Number.isFinite(point[1]))) {
    return shape.map<LatLngTuple>(([longitude, latitude]) => [latitude, longitude]);
  }
  return (leg.stops || []).map((stop) => [stop.latitude, stop.longitude]);
}

export function getActiveRouteBoundsCoordinates(
  activeRoute: PlannedRoute | null | undefined,
): LatLngTuple[] {
  const legs = activeRoute?.legs;
  if (!Array.isArray(legs) || legs.length === 0) return [];
  return legs.flatMap(getLegMapCoordinates);
}

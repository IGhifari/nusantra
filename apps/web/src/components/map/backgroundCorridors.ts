import type { LatLngTuple } from 'leaflet';
import type { Stop, RouteShape } from '../../types/transit';

function isCoordinate(point: unknown): point is number[] {
  return Array.isArray(point) && point.length >= 2 &&
    Number.isFinite(point[0]) && Number.isFinite(point[1]);
}

function edgeKey(a: LatLngTuple, b: LatLngTuple) {
  const key = ([latitude, longitude]: LatLngTuple) => `${latitude.toFixed(7)},${longitude.toFixed(7)}`;
  return [key(a), key(b)].sort().join('|');
}

/** Stable membership key for background corridors based on active-route state and sorted unique modes. */
export function buildCorridorMembershipKey(
  stops: Pick<Stop, 'mode'>[],
  hasActiveRoute: boolean,
): string {
  const modes = Array.from(new Set(stops.map((stop) => stop.mode))).sort();
  return `${hasActiveRoute}:${modes.join(',')}`;
}

/** One OSM direction per route, with shared physical edges drawn only once. */
export function buildBackgroundCorridors(stops: Pick<Stop, "mode">[], routeShapes: RouteShape[]) {
  const availableModes = new Set(stops.map((stop) => stop.mode));
  const shapesByRoute = new Map<string, RouteShape>();
  for (const shape of routeShapes) {
    if (!availableModes.has(shape.mode) || !Number.isInteger(Number(shape.route_id)) ||
        shape.geometry?.type !== 'LineString' ||
        !Array.isArray(shape.geometry.coordinates) || shape.geometry.coordinates.length < 2 ||
        !shape.geometry.coordinates.every(isCoordinate)) continue;
    const previous = shapesByRoute.get(String(shape.route_id));
    if (!previous || (Number(previous.direction_id) !== 0 && Number(shape.direction_id) === 0)) {
      shapesByRoute.set(String(shape.route_id), shape);
    }
  }

  const drawnEdges = new Set();
  const shapes: (RouteShape & { runs: LatLngTuple[][] })[] = [];
  for (const shape of shapesByRoute.values()) {
    const coords = shape.geometry.coordinates.map<LatLngTuple>(([longitude, latitude]) => [latitude, longitude]);
    const runs: LatLngTuple[][] = [];
    let run: LatLngTuple[] = [];
    for (let index = 1; index < coords.length; index++) {
      const a = coords[index - 1];
      const b = coords[index];
      const key = edgeKey(a, b);
      if (drawnEdges.has(key) || key === edgeKey(a, a)) {
        if (run.length >= 2) runs.push(run);
        run = [];
        continue;
      }
      drawnEdges.add(key);
      if (run.length === 0) run = [a];
      run.push(b);
    }
    if (run.length >= 2) runs.push(run);
    if (runs.length > 0) shapes.push({ ...shape, runs });
  }
  return shapes;
}

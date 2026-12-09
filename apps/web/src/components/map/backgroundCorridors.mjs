const STOP_MATCH_METERS = 250;

function isCoordinate(point) {
  return Array.isArray(point) && point.length >= 2 &&
    Number.isFinite(Number(point[0])) && Number.isFinite(Number(point[1]));
}

function distanceMeters(a, b) {
  const latitude = ((Number(a[0]) + Number(b[0])) / 2) * Math.PI / 180;
  return Math.hypot(
    (Number(a[0]) - Number(b[0])) * 111_320,
    (Number(a[1]) - Number(b[1])) * 111_320 * Math.cos(latitude)
  );
}

function edgeKey(a, b) {
  const key = (point) => `${Number(point[0]).toFixed(5)},${Number(point[1]).toFixed(5)}`;
  return [key(a), key(b)].sort().join('|');
}

function coveredByShape(a, b, shapes) {
  return shapes.some((shape) => {
    const points = shape.stop_points || [];
    const aIndexes = [];
    const bIndexes = [];
    for (let index = 0; index < points.length; index++) {
      if (distanceMeters(a, points[index]) <= STOP_MATCH_METERS) aIndexes.push(index);
      if (distanceMeters(b, points[index]) <= STOP_MATCH_METERS) bIndexes.push(index);
    }
    return aIndexes.some((aIndex) => bIndexes.some((bIndex) => aIndex !== bIndex));
  });
}

export function buildBackgroundCorridors(stops, routeShapes, railCorridors) {
  const availableModes = new Set(stops.map((stop) => stop.mode));
  const shapesByRoute = new Map();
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

  const shapes = [];
  const coverageShapes = [...shapesByRoute.values()];
  const seenGeometries = new Set();
  for (const shape of shapesByRoute.values()) {
    const coords = shape.geometry.coordinates.map(([longitude, latitude]) => [latitude, longitude]);
    const signature = coords.map((point) => edgeKey(point, point)).join(';');
    const reverseSignature = [...coords].reverse().map((point) => edgeKey(point, point)).join(';');
    if (seenGeometries.has(signature) || seenGeometries.has(reverseSignature)) continue;
    seenGeometries.add(signature);
    shapes.push({ ...shape, coords });
  }

  const byCode = new Map(stops.filter((stop) => stop.code).map((stop) =>
    [`${stop.mode}:${String(stop.code).toUpperCase()}`, stop]));
  const seenFallbackEdges = new Set();
  const fallback = [];
  for (const corridor of railCorridors) {
    const corridorStops = corridor.dynamicPrefix
      ? stops.filter((stop) => stop.mode === corridor.mode &&
          corridor.dynamicPrefix.test(String(stop.code || '')))
        .sort((a, b) => Number(String(a.code).slice(1)) - Number(String(b.code).slice(1)))
      : (corridor.codes || []).map((code) => byCode.get(`${corridor.mode}:${code}`)).filter(Boolean);
    for (let index = 1; index < corridorStops.length; index++) {
      const a = [Number(corridorStops[index - 1].latitude), Number(corridorStops[index - 1].longitude)];
      const b = [Number(corridorStops[index].latitude), Number(corridorStops[index].longitude)];
      if (!isCoordinate(a) || !isCoordinate(b)) continue;
      const key = edgeKey(a, b);
      if (seenFallbackEdges.has(key) || coveredByShape(a, b, coverageShapes)) continue;
      seenFallbackEdges.add(key);
      fallback.push({ corridor, coords: [a, b] });
    }
  }
  return { shapes, fallback };
}

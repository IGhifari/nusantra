-- Two-terminal service. PostGIS geography gives straight-line km, not road mileage.
WITH segment AS (
  SELECT r.id, round((ST_Distance(k.geom, p.geom) / 1000)::numeric, 2) AS km
  FROM routes r
  JOIN stops k ON k.external_id = 'sumut:damri:kno'
  JOIN stops p ON p.external_id = 'sumut:damri:plaza_medan_fair'
  WHERE r.external_id = 'sumut:damri:kno-plaza-medan-fair'
)
UPDATE route_stops rs
SET distance_from_prev_km = segment.km, cumulative_distance_km = segment.km
FROM segment
WHERE rs.route_id = segment.id AND rs.direction_id IN (0, 1) AND rs.stop_sequence = 2
  AND (rs.distance_from_prev_km, rs.cumulative_distance_km) IS DISTINCT FROM (segment.km, segment.km);

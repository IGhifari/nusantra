#!/usr/bin/env python3
"""Build migrations 039-041 from OSM route relation ways (ODbL 1.0).

Run from the repository root: python db/scripts/import_route_shapes.py --output
db/migrations/039_add_route_shapes.sql. For Batch 2 pass --batch 2 and output
db/migrations/040_add_route_shapes_batch_2.sql; for Batch 3 use --batch 3.
Docker/PostGIS validates stops before a migration can be written.
"""

import argparse
from collections import Counter, defaultdict
from functools import lru_cache
import json
import math
import subprocess
import time
import urllib.request
from pathlib import Path


# (route external ID, direction_id, OSM relation ID)
RELATIONS = [
    ("krl:rangkasbitung-line", 0, 15094546),
    ("krl:rangkasbitung-line", 1, 2922215),
    ("krl:tangerang-line", 0, 17193463),
    ("krl:tangerang-line", 1, 2922235),
    ("krl:tanjung-priok-line", 0, 17193008),
    ("krl:tanjung-priok-line", 1, 2922237),
    ("mrt:north-south", 0, 9677669),
    ("mrt:north-south", 1, 9677670),
    ("java:executive-2026:parahyangan", 0, 4808501),
    ("java:executive-2026:parahyangan", 1, 4808500),
    ("sby:sb", 0, 9788759),
    ("sby:sb", 1, 9788760),
    ("sby:tj:k1", 0, 17520665),
    ("sby:tj:k2", 0, 17519350),
    ("sby:tj:k3", 0, 17518647),
    ("smg:ts:k1", 0, 17859436),
    ("smg:ts:k1", 1, 17859437),
    ("smg:tjg:k1", 0, 15622274),
    ("smg:tjg:k1", 1, 17849067),
    ("bdg:mjt:fd1", 0, 19664371),
    ("bdg:mjt:fd1", 1, 19664372),
    ("bdg:mjt:fd2", 0, 19757705),
    ("bdg:mjt:fd2", 1, 19757704),
    ("bdg:tmb:k1", 0, 18768805),
    ("bdg:tmb:k1", 1, 18768804),
]

# (route external ID, direction_id, OSM relation ID). Each entry also passed
# the stop-to-line and monotonicity checks against the current PostGIS data.
BATCH2_RELATIONS = [
    ("bdg:mjt:k1", 0, 14365267), ("bdg:mjt:k1", 1, 18765871),
    ("bdg:mjt:k3", 0, 18766207), ("bdg:mjt:k3", 1, 18766208),
    ("bdg:mjt:k4", 0, 14298213), ("bdg:mjt:k4", 1, 18770906),
    ("bdg:mjt:k5", 0, 15660998), ("bdg:mjt:k5", 1, 14364569),
    ("bdg:mjt:k6", 0, 18771078), ("bdg:mjt:k6", 1, 18771079),
    ("bdg:tmb:k2", 1, 17329177),
    ("bdg:tmb:k3", 0, 17564612), ("bdg:tmb:k3", 1, 17564831),
    ("bdg:tmb:k4", 0, 15555901), ("bdg:tmb:k4", 1, 17770945),
    ("bdg:tmb:k5", 0, 15555900), ("bdg:tmb:k5", 1, 17350725),
    ("bodetabek:ty:k1", 0, 17772209), ("bodetabek:ty:k1", 1, 17772230),
    ("bodetabek:ty:k2", 0, 17776265), ("bodetabek:ty:k2", 1, 17776488),
    ("bodetabek:ty:k3", 0, 17770414),
    ("bodetabek:ty:k4", 0, 17777595), ("bodetabek:ty:k4", 1, 17777726),
    ("krl:bogor-line", 0, 16877210), ("krl:bogor-line", 1, 16877212),
    ("krl:bogor-line-nambo", 0, 16877211), ("krl:bogor-line-nambo", 1, 16877213),
    ("krl:cikarang-line", 0, 15097497), ("krl:cikarang-line", 1, 15097501),
    ("lrt:jakarta-line", 0, 10693160), ("lrt:jakarta-line", 1, 10693119),
    ("smg:ts:k2", 1, 17879137),
    ("tj:2", 1, 6783310),
    ("tj:7", 0, 2932283), ("tj:7", 1, 16035085),
    ("tj:8", 1, 6198078), ("tj:9", 1, 10042521),
    ("tj:11", 0, 6198076), ("tj:11", 1, 17003390),
    ("tj:13", 1, 13251858),
]

# Batch 3: relation direction follows the route_stops direction. Relations
# with branches, disconnected way components, or backward stop projections
# are deliberately absent (see data/route_shapes_sources.md).
BATCH3_RELATIONS = [
    ("bdg:ka:bandung-raya", 0, 17077466), ("bdg:ka:bandung-raya", 1, 17077467),
    ("bdg:ka:lodaya", 0, 17907157), ("bdg:ka:lodaya", 1, 17907156),
    ("jkt:ka:walahar", 0, 17856868), ("jkt:ka:walahar", 1, 17856867),
    ("jkt:ka:merak", 0, 17862248), ("jkt:ka:merak", 1, 17862386),
    ("diy:yia:reguler", 0, 17992375), ("diy:yia:reguler", 1, 17992376),
    ("java:gapeka-2026:prameks", 0, 17990057), ("java:gapeka-2026:prameks", 1, 17990058),
    ("java:executive-2026:malabar", 1, 17877980),
    ("java:executive-2026:gajayana", 0, 17948368), ("java:executive-2026:gajayana", 1, 17948367),
    ("java:executive-2026:argo-lawu", 0, 17999214), ("java:executive-2026:argo-lawu", 1, 17999215),
    ("java:executive-2026:argo-semeru", 0, 18121188), ("java:executive-2026:argo-semeru", 1, 18121189),
    ("java:executive-2026:argo-wilis", 0, 22424942), ("java:executive-2026:argo-wilis", 1, 22424943),
    ("java:executive-2026:taksaka", 0, 17996125), ("java:executive-2026:taksaka", 1, 17996126),
    ("java:pso-2026:airlangga", 0, 18024395), ("java:pso-2026:airlangga", 1, 18024394),
    ("java:pso-2026:kahuripan", 0, 17922484), ("java:pso-2026:kahuripan", 1, 17922483),
    ("java:gapeka-2026:pandanwangi", 0, 17371149), ("java:gapeka-2026:pandanwangi", 1, 17371150),
    ("java:pso-2026:tawangalun", 0, 22568570), ("java:pso-2026:tawangalun", 1, 22568571),
    ("sby:ka:ambarawa-ekspres", 0, 18024341), ("sby:ka:ambarawa-ekspres", 1, 18024340),
    ("sby:ka:sancaka", 0, 17996477), ("sby:ka:sancaka", 1, 17996478),
    ("sby:ka:probowangi", 0, 18320743), ("sby:ka:probowangi", 1, 18078945),
    ("jkt:whoosh:main", 0, 12150230), ("jkt:whoosh:main", 1, 12150229),
    ("bdg:whoosh:feeder", 0, 17571085), ("bdg:whoosh:feeder", 1, 17571086),
    ("diy:krl:jogja-palur", 0, 17996054), ("diy:krl:jogja-palur", 1, 17996053),
    ("java:gapeka-2026:bias", 0, 18255317), ("java:gapeka-2026:bias", 1, 18255316),
    ("lrt:jabodebek-bekasi", 0, 16079479), ("lrt:jabodebek-bekasi", 1, 16079478),
    ("lrt:jabodebek-cibubur", 0, 16036440), ("lrt:jabodebek-cibubur", 1, 16036441),
    ("java:executive-2026:blambangan-ekspres", 0, 18317137),
    ("java:executive-2026:blambangan-ekspres", 1, 18317138),
    ("java:executive-2026:purwojaya", 0, 20591844), ("java:executive-2026:purwojaya", 1, 20591845),
    ("bdg:mjt:k2", 0, 18766205), ("bdg:tmb:k2", 0, 15520324),
]

# Batch 4: only relations with connected original OSM ways and strict endpoint,
# stop-distance, and monotonic-order validation against the local PostGIS network.
BATCH4_RELATIONS = [
    ("jkt:ka:pangrango", 0, 17757678), ("jkt:ka:pangrango", 1, 17757679),
    ("jkt:ka:siliwangi", 0, 17982982), ("jkt:ka:siliwangi", 1, 17982981),
    ("smg:ka:joglosemarkerto", 0, 17979017),
]

# Batch 5: Sumatera Bagian Selatan rail corridors (Sunda Strait backbone).
BATCH5_RELATIONS = [
    ("sumbagsel:ka:rajabasa", 0, 20973793), ("sumbagsel:ka:rajabasa", 1, 20973794),
    ("sumbagsel:ka:kuala-stabas", 0, 21706439), ("sumbagsel:ka:kuala-stabas", 1, 21706440),
    ("sumbagsel:ka:bukit-serelo", 0, 20973799), ("sumbagsel:ka:bukit-serelo", 1, 20973800),
]

# Batch 6: LRT Sumatera Selatan (Palembang), DJKA <-> Bandara SMB II.
BATCH6_RELATIONS = [
    ("sumbagsel:lrt:sumsel", 0, 9732461), ("sumbagsel:lrt:sumsel", 1, 9732463),
]

# Existing OSM platform nodes in relation/5332612. The relation mixes both
# directions and appends later edits out of travel order. These two arcs keep
# the same stops and termini while grouping nearby platforms along the OSM
# road corridor. This is an inferred stop order, not a published timetable.
JOGJA_1A_ORDER = {
    0: [3631487232, 3631487219, 3631487246, 3631487215, 3631487211,
        3631487217, 3631487209, 3631487242, 3628566587, 3631487238,
        3628552773, 3628566583, 3628566585, 3628566581, 3626519569,
        3631487212, 3631487202, 3631487224, 10700969429, 10700991552,
        3631487220, 3631487222, 10700913744, 12401354747],
    1: [10700969429, 3631487204, 13288307505, 12406488985,
        3628552771, 10701058399, 12504192868, 10701103600,
        13389853363, 12916540088, 12916540089, 3625667882,
        3633799349, 3631487206, 13238884631, 12624543500,
        13027776164, 13027776165, 10700995043, 12666306893,
        10701071469, 3631487232],
}


BATCH7_RELATIONS = [
    ('sumbar:ka:pariaman', 0, 21520606), ('sumbar:ka:pariaman', 1, 21520607),
    ('sumbar:ka:pariaman-padang', 0, 21520606), ('sumbar:ka:pariaman-padang', 1, 21520607),
    ('sumbar:ka:lembah-anai', 0, 21522278), ('sumbar:ka:lembah-anai', 1, 21522279),
    ('sumbar:ka:minangkabau', 0, 21522496), ('sumbar:ka:minangkabau', 1, 21522497),
    ('riau:tmp:k1', 0, 19442437),
]


@lru_cache(maxsize=None)
def fetch_osm_elements(relation_id):
    url = f"https://api.openstreetmap.org/api/0.6/relation/{relation_id}/full.json"
    for attempt in range(3):
        try:
            request = urllib.request.Request(url, headers={"User-Agent": "Nusantra-route-shapes/1.0"})
            with urllib.request.urlopen(request, timeout=45) as response:
                return url, json.load(response)["elements"]
        except (TimeoutError, OSError):
            if attempt == 2:
                raise
            time.sleep(2 * (attempt + 1))


def read_relation(relation_id):
    url, elements = fetch_osm_elements(relation_id)
    relation = next(e for e in elements if e["type"] == "relation" and e["id"] == relation_id)
    ways = {e["id"]: e["nodes"] for e in elements if e["type"] == "way"}
    nodes = {e["id"]: (e["lon"], e["lat"]) for e in elements if e["type"] == "node"}
    member_ways = [ways[m["ref"]] for m in relation["members"] if m["type"] == "way"]
    if len(member_ways) < 1:
        raise ValueError(f"Relation {relation_id} has no way members")

    # The relation's ordered members define travel order. Reverse each way when
    # its shared endpoint requires it; never join a disconnected gap by a line.
    first, second = member_ways[0], member_ways[1]
    first = first if first[-1] in (second[0], second[-1]) else list(reversed(first))
    ordered_ids = list(first)
    for way in member_ways[1:]:
        if ordered_ids[-1] == way[0]:
            ordered_ids.extend(way[1:])
        elif ordered_ids[-1] == way[-1]:
            ordered_ids.extend(reversed(way[:-1]))
        else:
            raise ValueError(f"Disconnected way in relation {relation_id}")
    return url, [nodes[node_id] for node_id in ordered_ids]


def stitch_relation(relation_id):
    """Euler-stitch real route ways by shared OSM endpoint node, without gaps.

    Platform ways are not vehicle paths. A single connected component with
    exactly two odd-degree endpoints is required; loops/branches that cannot
    be represented unambiguously as one direction are rejected later by the
    stop-order check.
    """
    url, elements = fetch_osm_elements(relation_id)
    relation = next(e for e in elements if e["type"] == "relation" and e["id"] == relation_id)
    ways = {e["id"]: e["nodes"] for e in elements if e["type"] == "way"}
    nodes = {e["id"]: (e["lon"], e["lat"]) for e in elements if e["type"] == "node"}
    member_ways = [ways[m["ref"]] for m in relation["members"]
                   if m["type"] == "way" and not m.get("role") and m["ref"] in ways]
    if not member_ways:
        raise ValueError(f"Relation {relation_id} has no vehicle-path ways")
    adjacency = defaultdict(list)
    degree = Counter()
    for index, way in enumerate(member_ways):
        adjacency[way[0]].append(index)
        adjacency[way[-1]].append(index)
        degree[way[0]] += 1
        degree[way[-1]] += 1
    endpoints = [node for node, count in degree.items() if count % 2]
    if len(endpoints) != 2:
        raise ValueError(f"Relation {relation_id} has {len(endpoints)} odd way endpoints; needs variant split")

    # Hierholzer's traversal consumes each OSM way exactly once. If any way
    # remains unused, the relation has a disconnected component.
    stack = [(endpoints[0], None)]
    used = set()
    reverse_path = []
    while stack:
        current = stack[-1][0]
        options = [index for index in adjacency[current] if index not in used]
        if options:
            index = options[0]
            used.add(index)
            way = member_ways[index]
            segment = way if way[0] == current else list(reversed(way))
            stack.append((segment[-1], segment))
        else:
            _, segment = stack.pop()
            if segment:
                reverse_path.append(segment)
    if len(used) != len(member_ways):
        raise ValueError(f"Relation {relation_id} has disconnected way components")
    ordered_ids = []
    for segment in reversed(reverse_path):
        if ordered_ids and ordered_ids[-1] != segment[0]:
            raise ValueError(f"Relation {relation_id} has a non-contiguous traversal")
        ordered_ids.extend(segment if not ordered_ids else segment[1:])
    if ordered_ids[0] != endpoints[0] or ordered_ids[-1] != endpoints[1]:
        raise ValueError(f"Relation {relation_id} has mismatched traversal endpoints")
    return url, [nodes[node_id] for node_id in ordered_ids]


def route_endpoints_postgis():
    """Read DB stop endpoints once, to orient an OSM trail for each direction."""
    query = """
SELECT r.external_id, rs.direction_id,
       json_agg(json_build_array(ST_X(s.geom::geometry), ST_Y(s.geom::geometry))
                ORDER BY rs.stop_sequence)
FROM routes r JOIN route_stops rs ON rs.route_id = r.id
JOIN stops s ON s.id = rs.stop_id
GROUP BY r.external_id, rs.direction_id;
"""
    result = subprocess.run(
        ["docker", "exec", "-i", "transit-db", "psql", "-U", "postgres",
         "-d", "transit_companion", "-AtF", "|", "-v", "ON_ERROR_STOP=1"],
        input=query, text=True, capture_output=True, check=True,
    )
    endpoints = {}
    for line in result.stdout.splitlines():
        external_id, direction_id, coordinates = line.split("|", 2)
        points = json.loads(coordinates)
        endpoints[(external_id, int(direction_id))] = (points[0], points[-1])
    return endpoints


def approximate_metres(a, b):
    mean_lat = (a[1] + b[1]) / 2
    return math.hypot((a[0] - b[0]) * 111_320 * math.cos(math.radians(mean_lat)),
                      (a[1] - b[1]) * 110_574)


def perpendicular_metres(point, start, end, mean_lat):
    scale_x = 111_320 * math.cos(math.radians(mean_lat))
    scale_y = 110_574
    px, py = point[0] * scale_x, point[1] * scale_y
    ax, ay = start[0] * scale_x, start[1] * scale_y
    bx, by = end[0] * scale_x, end[1] * scale_y
    dx, dy = bx - ax, by - ay
    fraction = max(0, min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy))) if dx or dy else 0
    return math.hypot(px - ax - fraction * dx, py - ay - fraction * dy)


def simplify(points, tolerance_metres=8):
    if len(points) < 3:
        return points
    mean_lat = sum(point[1] for point in points) / len(points)
    keep = {0, len(points) - 1}
    pending = [(0, len(points) - 1)]
    while pending:
        start, end = pending.pop()
        if end - start < 2:
            continue
        index, distance = max(
            ((i, perpendicular_metres(points[i], points[start], points[end], mean_lat))
             for i in range(start + 1, end)),
            key=lambda item: item[1],
        )
        if distance > tolerance_metres:
            keep.add(index)
            pending.extend(((start, index), (index, end)))
    return [points[index] for index in sorted(keep)]


def jogja_1a_sql():
    _, elements = fetch_osm_elements(5332612)
    relation = next(e for e in elements if e["type"] == "relation" and e["id"] == 5332612)
    platforms = {m["ref"] for m in relation["members"]
                 if m["type"] == "node" and m.get("role", "").startswith("platform")}
    nodes = {e["id"]: (e["lon"], e["lat"]) for e in elements if e["type"] == "node"}
    for direction, ids in JOGJA_1A_ORDER.items():
        if len(ids) != len(set(ids)) or not set(ids) <= platforms:
            raise ValueError(f"1A direction {direction} contains duplicate or non-OSM platforms")
        jumps = [math.hypot((nodes[a][0] - nodes[b][0]) * 110_220,
                            (nodes[a][1] - nodes[b][1]) * 110_574) / 1000
                 for a, b in zip(ids, ids[1:])]
        if max(jumps) > (6 if direction == 0 else 4):
            raise ValueError(f"1A direction {direction} still has a distant stop jump")
        print(f"Trans Jogja 1A/{direction}: {len(ids)} OSM platforms, max chord {max(jumps):.2f} km")

    order_values = ",\n".join(
        f"  ({direction}, ARRAY[{','.join(str(i) for i in ids)}]::BIGINT[])"
        for direction, ids in JOGJA_1A_ORDER.items()
    )
    return f"""
-- Repair the 1A platform order from OSM relation/5332612 node positions.
-- The OSM relation appends platforms out of travel order; no stop is invented.
DO $$ BEGIN
  IF (SELECT COUNT(*) FROM route_stops rs JOIN routes r ON r.id = rs.route_id
      WHERE r.external_id = 'diy:tj:1a') <> 46 THEN
    RAISE EXCEPTION 'Unexpected Trans Jogja 1A stop count';
  END IF;
END $$;
UPDATE route_stops SET stop_sequence = stop_sequence + 1000
WHERE route_id = (SELECT id FROM routes WHERE external_id = 'diy:tj:1a');
WITH ordering(direction_id, osm_nodes) AS (VALUES
{order_values}
), desired AS (
  SELECT o.direction_id, 'diy:tj:node:' || u.node_id::TEXT AS stop_ext,
         u.seq::INTEGER AS stop_sequence
  FROM ordering o CROSS JOIN LATERAL UNNEST(o.osm_nodes)
    WITH ORDINALITY AS u(node_id, seq)
)
UPDATE route_stops rs SET stop_sequence = d.stop_sequence
FROM desired d JOIN stops s ON s.external_id = d.stop_ext
JOIN routes r ON r.external_id = 'diy:tj:1a'
WHERE rs.route_id = r.id AND rs.direction_id = d.direction_id AND rs.stop_id = s.id;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM route_stops rs JOIN routes r ON r.id = rs.route_id
             WHERE r.external_id = 'diy:tj:1a' AND rs.stop_sequence > 1000) THEN
    RAISE EXCEPTION 'Trans Jogja 1A contains an unmatched OSM platform';
  END IF;
END $$;
WITH ordered AS (
  SELECT rs.id, rs.direction_id, rs.stop_sequence, s.geom,
         LAG(s.geom) OVER (PARTITION BY rs.direction_id ORDER BY rs.stop_sequence) AS prev_geom
  FROM route_stops rs JOIN routes r ON r.id = rs.route_id
  JOIN stops s ON s.id = rs.stop_id WHERE r.external_id = 'diy:tj:1a'
), distances AS (
  SELECT id, direction_id, stop_sequence,
         COALESCE(ROUND((ST_Distance(geom, prev_geom) / 1000)::numeric, 2), 0) AS km
  FROM ordered
), calculated AS (
  SELECT id, km, SUM(km) OVER (PARTITION BY direction_id ORDER BY stop_sequence) AS cumulative_km
  FROM distances
)
UPDATE route_stops rs SET distance_from_prev_km = c.km,
  cumulative_distance_km = c.cumulative_km,
  est_minutes_from_prev = CASE WHEN c.km = 0 THEN 0
    ELSE ROUND(GREATEST(1.5, 1.5 + c.km * 3), 2) END
FROM calculated c WHERE rs.id = c.id;
"""


def validate_stops_postgis(rows, strict_endpoints=False):
    """Reject a missing route, a stop >250 m away, or a backward stop projection."""
    values = ",\n".join(
        f"('{external_id}', {direction_id}, {relation_id}, ST_GeomFromText('{wkt}', 4326))"
        for external_id, direction_id, relation_id, _, _, _, wkt in rows
    )
    query = f"""
WITH candidate(external_id, direction_id, relation_id, geom) AS (VALUES {values}),
located AS (
  SELECT c.external_id, c.direction_id, c.relation_id, c.geom,
         rs.stop_sequence,
         ST_Distance(c.geom::geography, s.geom::geography) AS distance_m,
         ST_LineLocatePoint(c.geom, s.geom::geometry) AS fraction,
         ROW_NUMBER() OVER (PARTITION BY c.external_id, c.direction_id
                            ORDER BY rs.stop_sequence) AS first_rank,
         ROW_NUMBER() OVER (PARTITION BY c.external_id, c.direction_id
                            ORDER BY rs.stop_sequence DESC) AS last_rank,
         ST_Distance(ST_StartPoint(c.geom)::geography, s.geom::geography) AS start_distance_m,
         ST_Distance(ST_EndPoint(c.geom)::geography, s.geom::geography) AS end_distance_m
  FROM candidate c JOIN routes r ON r.external_id = c.external_id
  JOIN route_stops rs ON rs.route_id = r.id AND rs.direction_id = c.direction_id
  JOIN stops s ON s.id = rs.stop_id
), ordered AS (
  SELECT *, LAG(fraction) OVER (
    PARTITION BY external_id, direction_id ORDER BY stop_sequence
  ) AS previous_fraction FROM located
)
SELECT external_id, direction_id, relation_id, COUNT(*),
       ROUND(MAX(distance_m)::numeric, 1),
       COUNT(*) FILTER (WHERE fraction < previous_fraction),
       ROUND(MAX(start_distance_m) FILTER (WHERE first_rank = 1)::numeric, 1),
       ROUND(MAX(end_distance_m) FILTER (WHERE last_rank = 1)::numeric, 1)
FROM ordered GROUP BY external_id, direction_id, relation_id
ORDER BY external_id, direction_id;
"""
    result = subprocess.run(
        ["docker", "exec", "-i", "transit-db", "psql", "-U", "postgres",
         "-d", "transit_companion", "-AtF", "|", "-v", "ON_ERROR_STOP=1"],
        input=query, text=True, capture_output=True, check=True,
    )
    observed = {}
    for line in result.stdout.splitlines():
        external_id, direction_id, relation_id, count, max_distance, backtracks, start_m, end_m = line.split("|")
        observed[(external_id, int(direction_id), int(relation_id))] = (
            int(count), float(max_distance), int(backtracks), float(start_m), float(end_m)
        )
    for external_id, direction_id, relation_id, *_ in rows:
        key = external_id, direction_id, relation_id
        if key not in observed:
            raise ValueError(f"Missing DB route stops for {key}")
        count, max_distance, backtracks, start_m, end_m = observed[key]
        if count < 2 or max_distance > 250 or backtracks or (
            strict_endpoints and max(start_m, end_m) > 250
        ):
            raise ValueError(
                f"Stop validation failed for {key}: {count} stops, "
                f"max {max_distance} m, endpoints {start_m}/{end_m} m, "
                f"{backtracks} backward projections"
            )
    print(f"Validated {len(rows)} OSM directions against PostGIS route stops")


def trim_route_points_postgis(points, start, end):
    """Keep the real OSM track between station projections, without adding links."""
    wkt = 'LINESTRING(' + ','.join(f'{x} {y}' for x, y in points) + ')'
    query = f"""
WITH line AS (SELECT ST_GeomFromText('{wkt}',4326) g), bounds AS (
 SELECT g, ST_LineLocatePoint(g,ST_SetSRID(ST_Point({start[0]},{start[1]}),4326)) a,
           ST_LineLocatePoint(g,ST_SetSRID(ST_Point({end[0]},{end[1]}),4326)) b FROM line
) SELECT ST_AsGeoJSON(ST_LineSubstring(g,a,b)) FROM bounds WHERE a < b;
"""
    result = subprocess.run(
        ['docker', 'exec', '-i', 'transit-db', 'psql', '-U', 'postgres',
         '-d', 'transit_companion', '-At', '-v', 'ON_ERROR_STOP=1'],
        input=query, text=True, capture_output=True, check=True,
    )
    if not result.stdout.strip():
        raise ValueError('Route endpoints are reversed or collapse after projection')
    return json.loads(result.stdout)['coordinates']


def make_sql(batch=1):
    rows = []
    verified_date = "2026-12-10" if batch in (4, 5, 6, 7) else "2026-12-09"
    relations = {1: RELATIONS, 2: BATCH2_RELATIONS, 3: BATCH3_RELATIONS,
                 4: BATCH4_RELATIONS, 5: BATCH5_RELATIONS, 6: BATCH6_RELATIONS,
                 7: BATCH7_RELATIONS}[batch]
    endpoints = route_endpoints_postgis() if batch in (3, 4, 5, 6, 7) else None
    for external_id, direction_id, relation_id in relations:
        url, points = stitch_relation(relation_id) if batch in (3, 7) else read_relation(relation_id)
        if batch in (3, 4, 5, 6, 7):
            start, end = endpoints[(external_id, direction_id)]
            reversed_score = approximate_metres(start, points[-1]) + approximate_metres(end, points[0])
            forward_score = approximate_metres(start, points[0]) + approximate_metres(end, points[-1])
            if reversed_score < forward_score:
                points.reverse()
            if batch == 7 and external_id == 'sumbar:ka:pariaman-padang':
                points = trim_route_points_postgis(points, start, end)
        # This OSM relation's way members are listed opposite to its tagged
        # Rangkasbitung -> Tanah Abang direction; match the verified stop order.
        if relation_id == 2922215:
            points.reverse()
        simplified = simplify(points)
        if len(simplified) < 2:
            raise ValueError(f"Collapsed route relation {relation_id}")
        wkt = "LINESTRING(" + ",".join(f"{lon:.7f} {lat:.7f}" for lon, lat in simplified) + ")"
        rows.append((external_id, direction_id, relation_id, url, len(points), len(simplified), wkt))
        print(f"{external_id}/{direction_id}: {len(points)} -> {len(simplified)} vertices (rel/{relation_id})")

    if batch in (2, 3, 4, 5, 6, 7):
        validate_stops_postgis(rows, strict_endpoints=batch in (3, 4, 5, 6, 7))

    statements = [
        f"-- Batch {batch}: OSM API v0.6 route relation ways, ODbL 1.0. Generated by db/scripts/import_route_shapes.py.",
        "-- Only connected OSM ways are accepted; 8 m Douglas-Peucker simplification.",
        "BEGIN;",
    ]
    if batch == 1:
        statements.extend((
            "CREATE TABLE IF NOT EXISTS route_shapes (",
            "  route_id BIGINT NOT NULL REFERENCES routes(id) ON DELETE CASCADE,",
            "  direction_id SMALLINT NOT NULL CHECK (direction_id IN (0, 1)),",
            "  geom geometry(LineString, 4326) NOT NULL,",
            "  source_type TEXT NOT NULL,",
            "  source_ref TEXT NOT NULL,",
            "  source_url TEXT NOT NULL,",
            "  license TEXT NOT NULL,",
            "  original_vertices INTEGER NOT NULL,",
            "  simplified_vertices INTEGER NOT NULL,",
            "  verified_at DATE NOT NULL,",
            "  PRIMARY KEY (route_id, direction_id),",
            "  CHECK (ST_IsValid(geom) AND ST_NPoints(geom) >= 2)",
            ");",
            "CREATE INDEX IF NOT EXISTS idx_route_shapes_geom ON route_shapes USING GIST (geom);",
        ))
    for external_id, direction_id, relation_id, url, original, reduced, wkt in rows:
        statements.extend((
            "INSERT INTO route_shapes (route_id, direction_id, geom, source_type, source_ref, source_url, license, original_vertices, simplified_vertices, verified_at)",
            f"SELECT r.id, {direction_id}, ST_GeomFromText('{wkt}', 4326), 'osm_relation', 'relation/{relation_id}',",
            f"       '{url}', 'ODbL 1.0', {original}, {reduced}, DATE '{verified_date}'",
            f"FROM routes r WHERE r.external_id = '{external_id}'",
            "ON CONFLICT (route_id, direction_id) DO UPDATE SET",
            "  geom = EXCLUDED.geom, source_type = EXCLUDED.source_type, source_ref = EXCLUDED.source_ref,",
            "  source_url = EXCLUDED.source_url, license = EXCLUDED.license,",
            "  original_vertices = EXCLUDED.original_vertices, simplified_vertices = EXCLUDED.simplified_vertices,",
            "  verified_at = EXCLUDED.verified_at;",
        ))
    if batch == 2:
        statements.append(jogja_1a_sql())
    source_code = f"osm-route-shapes-batch{batch}"
    source_label = f"Geometri jalur peta Batch {batch}"
    coverage = {1: "25 arah pada 14 rute", 2: "41 arah pada 24 rute",
                3: "55 arah pada 29 rute", 4: "5 arah pada 3 rute",
                5: "6 arah pada 3 rute", 6: "2 arah pada 1 rute",
                7: "9 arah pada 5 rute; varian pendek Pariaman dipotong pada proyeksi stasiun"}[batch]
    statements.extend((
        "INSERT INTO data_sources (code, mode, region_code, service_label, source_name, source_url, license, verified_at, coverage_notes, doc_path, status)",
        f"VALUES ('{source_code}', 'all', 'jabodetabek', '{source_label}',",
        "        'OpenStreetMap contributors / OSM API v0.6', 'https://www.openstreetmap.org/copyright',",
        f"        'ODbL 1.0', DATE '{verified_date}', '{coverage}; relasi way terhubung dan disederhanakan 8 m.',",
        "        'data/route_shapes_sources.md', 'verified')",
        "ON CONFLICT (code) DO UPDATE SET coverage_notes = EXCLUDED.coverage_notes,",
        "    doc_path = EXCLUDED.doc_path, verified_at = EXCLUDED.verified_at;",
        "COMMIT;",
    ))
    return "\n".join(statements) + "\n"


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--output", required=True, type=Path)
    parser.add_argument("--batch", type=int, choices=(1, 2, 3, 4, 5, 6, 7), default=1)
    args = parser.parse_args()
    args.output.write_text(make_sql(args.batch), encoding="utf-8")

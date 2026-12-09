#!/usr/bin/env python3
"""Generate migration 042 from mapped OSM bus route relations (ODbL 1.0)."""

import json
import importlib.util
import urllib.request
from pathlib import Path


CORRIDORS = {
    "K1": ("tmd", "Trans Metro Dewata K1 Pesiapan - Kuta", [15412461, 15412634], 270, 1110),
    "K2": ("tmd", "Trans Metro Dewata K2 Bandara - Ubung", [15417092, 15417285], 300, 1120),
    "K3": ("tmd", "Trans Metro Dewata K3 Sanur - Ubung", [15421166, 15421213], 300, 1110),
    "K4": ("tmd", "Trans Metro Dewata K4 Ubung - Monkey Forest", [15421343, 17538157], 300, 1100),
    "K5": ("tmd", "Trans Metro Dewata K5 Kuta - Politeknik Negeri Bali", [15421491, 17530739], 300, 1110),
    "TS1": ("ts", "Trans Sarbagita TS1 GOR Ngurah Rai - GWK", [15425938], None, None),
}
SHAPES = {15421343, 17538157, 15421491}
MODES = "'krl', 'transjakarta', 'mrt', 'lrt', 'ka_lokal', 'mjt', 'krl_diy', 'ka_yia', 'trans_jogja', 'bus_bodetabek', 'whoosh', 'trans_cirebon', 'damri', 'tmb', 'trans_semarang', 'trans_jateng', 'batik_solo_trans', 'trans_banyumas', 'suroboyo_bus', 'trans_jatim', 'trans_metro_dewata', 'trans_sarbagita'"


def sql(value):
    return "'" + str(value).replace("'", "''") + "'"


def fetch(relation_id):
    request = urllib.request.Request(
        f"https://api.openstreetmap.org/api/0.6/relation/{relation_id}/full.json",
        headers={"User-Agent": "Nusantra-Bali-import/1.0"},
    )
    with urllib.request.urlopen(request, timeout=60) as response:
        elements = json.load(response)["elements"]
    relation = next(e for e in elements if e["type"] == "relation" and e["id"] == relation_id)
    nodes = {e["id"]: e for e in elements if e["type"] == "node"}
    members = [m["ref"] for m in relation["members"]
               if m["type"] == "node" and m.get("role", "").startswith("platform")]
    if len(members) < 2 or len(members) != len(set(members)):
        raise ValueError(f"Invalid platform sequence in relation/{relation_id}")
    if any(not nodes[node]["tags"].get("name") for node in members):
        raise ValueError(f"Unnamed OSM platform in relation/{relation_id}")
    return members, nodes


def make_migration():
    stop_rows = {}
    directions = []
    for code, (operator, _, relations, _, _) in CORRIDORS.items():
        for direction, relation_id in enumerate(relations):
            members, nodes = fetch(relation_id)
            directions.append((code, direction, relation_id, members))
            for node_id in members:
                stop_rows[(operator, node_id)] = nodes[node_id]

    out = ["-- Bali bus network from OpenStreetMap API v0.6, ODbL 1.0; see data/bali_transit_sources.md.",
           "BEGIN;",
           "INSERT INTO regions (code,name,island,timezone,center_lat,center_lng,default_zoom,status) VALUES ('bali','Bali - Sarbagita','Bali','Asia/Makassar',-8.67,115.21,11,'active') ON CONFLICT (code) DO UPDATE SET name=EXCLUDED.name,island=EXCLUDED.island,timezone=EXCLUDED.timezone,status=EXCLUDED.status;"]
    for table in ("stops", "routes", "fares", "data_sources"):
        modes = MODES + (", 'all'" if table in ("fares", "data_sources") else "")
        out.append(f"DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='{table}'::regclass AND conname='{table}_mode_check' AND pg_get_constraintdef(oid) LIKE '%''trans_metro_dewata''%' AND pg_get_constraintdef(oid) LIKE '%''trans_sarbagita''%') THEN ALTER TABLE {table} DROP CONSTRAINT IF EXISTS {table}_mode_check; ALTER TABLE {table} ADD CONSTRAINT {table}_mode_check CHECK (mode IN ({modes})); END IF; END $$;")

    out.append("INSERT INTO fares (code,mode,region_code,service_name,scheme,base_fare_idr,step_fare_idr,max_fare_idr,valid_from,is_active,notes) VALUES\n"
               "('BALI-TMD','trans_metro_dewata','bali','Trans Metro Dewata','flat',4400,0,4400,DATE '2026-11-03',TRUE,'Tarif umum; Rp2.000 tarif khusus terdaftar; integrasi 180 menit.'),\n"
               "('BALI-TS1','trans_sarbagita','bali','Trans Sarbagita TS1','flat',0,0,0,DATE '2026-11-09',TRUE,'Program gratis resmi mulai 9 Nov 2026, wajib tap e-money. Tarif dasar umum Rp4.400; pelajar Rp2.000.')\n"
               "ON CONFLICT (code) DO UPDATE SET mode=EXCLUDED.mode,region_code=EXCLUDED.region_code,base_fare_idr=EXCLUDED.base_fare_idr,max_fare_idr=EXCLUDED.max_fare_idr,notes=EXCLUDED.notes,updated_at=NOW();")

    values = []
    for (operator, node_id), node in sorted(stop_rows.items()):
        mode = "trans_metro_dewata" if operator == "tmd" else "trans_sarbagita"
        values.append(f"({sql(f'bali:{operator}:{node_id}')},{sql(node['tags']['name'])},{sql(mode)},'bali',{node['lat']},{node['lon']},{sql(json.dumps({'osm_node_id': node_id, 'source': 'OpenStreetMap'}, separators=(',', ':')))}::jsonb,TRUE)")
    out.append("INSERT INTO stops (external_id,name,mode,region_code,latitude,longitude,metadata,is_active) VALUES\n" + ",\n".join(values) + "\nON CONFLICT (external_id) DO UPDATE SET name=EXCLUDED.name,mode=EXCLUDED.mode,region_code=EXCLUDED.region_code,latitude=EXCLUDED.latitude,longitude=EXCLUDED.longitude,metadata=EXCLUDED.metadata,is_active=TRUE,updated_at=NOW();")

    values = []
    for code, (operator, name, _, _, _) in CORRIDORS.items():
        mode = "trans_metro_dewata" if operator == "tmd" else "trans_sarbagita"
        color = "#6B2F73" if operator == "tmd" else "#7A3B0A"
        values.append(f"({sql(f'bali:{operator}:{code.lower()}')},{sql(code)},{sql(name)},{sql(mode)},'bali',{sql(color)},20,3,TRUE)")
    out.append("INSERT INTO routes (external_id,code,name,mode,region_code,color_hex,avg_headway_minutes,avg_stop_minutes,is_active) VALUES\n" + ",\n".join(values) + "\nON CONFLICT (external_id) DO UPDATE SET name=EXCLUDED.name,mode=EXCLUDED.mode,region_code=EXCLUDED.region_code,color_hex=EXCLUDED.color_hex,is_active=TRUE,updated_at=NOW();")
    own_routes = ",".join(sql(f"bali:{item[0]}:{code.lower()}") for code, item in CORRIDORS.items())
    out.append(f"DELETE FROM route_stops WHERE route_id IN (SELECT id FROM routes WHERE external_id IN ({own_routes}));")

    direction_values = []
    for code, direction, relation_id, members in directions:
        operator = CORRIDORS[code][0]
        direction_values.append(f"({sql(f'bali:{operator}:{code.lower()}')},{direction},{relation_id},{sql(operator)},ARRAY[{','.join(map(str,members))}]::bigint[])")
    out.append("""WITH directions(route_ext,direction_id,osm_relation,operator_code,osm_nodes) AS (VALUES
""" + ",\n".join(direction_values) + """), ordered AS (
SELECT r.id route_id,d.direction_id,n.seq,s.id stop_id,s.latitude,s.longitude,
LAG(s.latitude) OVER w prev_lat,LAG(s.longitude) OVER w prev_lon
FROM directions d JOIN routes r ON r.external_id=d.route_ext
CROSS JOIN LATERAL unnest(d.osm_nodes) WITH ORDINALITY n(osm_node,seq)
JOIN stops s ON s.external_id='bali:'||d.operator_code||':'||n.osm_node
WINDOW w AS (PARTITION BY r.id,d.direction_id ORDER BY n.seq)
), distances AS (SELECT *,CASE WHEN prev_lat IS NULL THEN 0 ELSE 2*6371*ASIN(LEAST(1.0,SQRT(
POWER(SIN(RADIANS(latitude-prev_lat)/2),2)+COS(RADIANS(prev_lat))*COS(RADIANS(latitude))*POWER(SIN(RADIANS(longitude-prev_lon)/2),2)))) END km FROM ordered)
INSERT INTO route_stops (route_id,stop_id,direction_id,stop_sequence,distance_from_prev_km,cumulative_distance_km,est_minutes_from_prev)
SELECT route_id,stop_id,direction_id,seq,ROUND(km::numeric,2),ROUND(SUM(km) OVER(PARTITION BY route_id,direction_id ORDER BY seq)::numeric,2),CASE WHEN seq=1 THEN 0 ELSE ROUND(GREATEST(1,km*60/22)::numeric,2) END FROM distances;""")

    windows = []
    for code, (operator, _, _, start, end) in CORRIDORS.items():
        if start is not None:
            windows.append(f"({sql(f'bali:{operator}:{code.lower()}')},{start},{end})")
    out.append("WITH w(route_ext,start_minute,end_minute) AS (VALUES " + ",".join(windows) + ")\n"
               "INSERT INTO route_service_windows (route_id,day_type,start_minute,end_minute,headway_minutes,is_assumed,source_name,source_url,verified_at,notes) "
               "SELECT r.id,'all',w.start_minute,w.end_minute,r.avg_headway_minutes,TRUE,'Trans Metro Dewata via IDN Times','https://bali.idntimes.com/news/bali/daftar-koridor-dan-jadwal-operasional-bus-trans-metro-dewata-2026-00-pfsg1-5q6npn',DATE '2026-12-09','WITA; jam operasi terbit, headway estimasi.' FROM w JOIN routes r ON r.external_id=w.route_ext "
               "ON CONFLICT(route_id,day_type,start_minute,end_minute) DO UPDATE SET headway_minutes=EXCLUDED.headway_minutes,notes=EXCLUDED.notes;")

    out.append("""-- Every transfer is measured against stored OSM points; no cross-island edge.
WITH p AS (SELECT a.id from_id,b.id to_id,ST_Distance(a.geom,b.geom) distance_m
FROM stops a JOIN stops b ON a.id<>b.id AND a.region_code='bali' AND b.region_code='bali'
AND a.mode IN ('trans_metro_dewata','trans_sarbagita') AND b.mode IN ('trans_metro_dewata','trans_sarbagita')
AND ST_DWithin(a.geom,b.geom,300)
WHERE EXISTS (SELECT 1 FROM route_stops x JOIN route_stops y ON x.route_id<>y.route_id AND y.stop_id=b.id WHERE x.stop_id=a.id))
INSERT INTO transfers(from_stop_id,to_stop_id,walk_distance_m,walk_minutes,is_bidirectional,notes)
SELECT from_id,to_id,ROUND(distance_m)::int,ROUND(GREATEST(1,distance_m/75)::numeric,1),FALSE,'Bali bus transfer verified with PostGIS <=300 m' FROM p
ON CONFLICT(from_stop_id,to_stop_id) DO UPDATE SET walk_distance_m=EXCLUDED.walk_distance_m,walk_minutes=EXCLUDED.walk_minutes,notes=EXCLUDED.notes;""")

    # Shape generator is the Batch 3 graph stitcher. Its OSM way endpoint gate
    # and stop geometry checks were independently audited before this migration.
    spec = importlib.util.spec_from_file_location("route_shapes", Path(__file__).with_name("import_route_shapes.py"))
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    for route_code, direction, relation_id, _ in directions:
        if relation_id not in SHAPES:
            continue
        _, points = module.stitch_relation(relation_id)
        simplified = module.simplify(points)
        wkt = "LINESTRING(" + ",".join(f"{lon:.7f} {lat:.7f}" for lon, lat in simplified) + ")"
        operator = CORRIDORS[route_code][0]
        out.append(f"INSERT INTO route_shapes(route_id,direction_id,geom,source_type,source_ref,source_url,license,original_vertices,simplified_vertices,verified_at) SELECT r.id,{direction},ST_GeomFromText('{wkt}',4326),'osm_relation','relation/{relation_id}','https://api.openstreetmap.org/api/0.6/relation/{relation_id}/full.json','ODbL 1.0',{len(points)},{len(simplified)},DATE '2026-12-09' FROM routes r WHERE r.external_id={sql(f'bali:{operator}:{route_code.lower()}')} ON CONFLICT(route_id,direction_id) DO UPDATE SET geom=EXCLUDED.geom,original_vertices=EXCLUDED.original_vertices,simplified_vertices=EXCLUDED.simplified_vertices,verified_at=EXCLUDED.verified_at;")

    out.append("""DO $$ BEGIN
IF EXISTS (WITH p AS (
 SELECT sh.route_id,sh.direction_id,rs.stop_sequence,
 ST_Distance(sh.geom::geography,s.geom::geography) distance_m,
 ST_LineLocatePoint(sh.geom,s.geom::geometry) fraction,
 LAG(ST_LineLocatePoint(sh.geom,s.geom::geometry)) OVER
   (PARTITION BY sh.route_id,sh.direction_id ORDER BY rs.stop_sequence) prev_fraction
 FROM route_shapes sh JOIN routes r ON r.id=sh.route_id
 JOIN route_stops rs ON rs.route_id=sh.route_id AND rs.direction_id=sh.direction_id
 JOIN stops s ON s.id=rs.stop_id
 WHERE r.region_code='bali'
) SELECT 1 FROM p WHERE distance_m>250 OR fraction<prev_fraction) THEN
 RAISE EXCEPTION 'Bali route shape failed 250 m or monotonic stop validation';
END IF;
END $$;""")

    for code, mode, label, rid in (("bali-tmd", "trans_metro_dewata", "Trans Metro Dewata K1-K5", 15412461), ("bali-ts1", "trans_sarbagita", "Trans Sarbagita TS1", 15425938)):
        out.append(f"INSERT INTO data_sources(code,mode,region_code,service_label,source_name,source_url,license,verified_at,coverage_notes,doc_path,status) VALUES ({sql(code)},{sql(mode)},'bali',{sql(label)},'OpenStreetMap contributors', 'https://www.openstreetmap.org/relation/{rid}','ODbL 1.0',DATE '2026-12-09','Mapped OSM directions only; see source documentation','data/bali_transit_sources.md','partial') ON CONFLICT(code) DO UPDATE SET coverage_notes=EXCLUDED.coverage_notes,updated_at=NOW();")
    out.append("COMMIT;")
    target = Path("db/migrations/042_add_bali_transit_network.sql")
    target.write_text("\n\n".join(out) + "\n", encoding="utf-8")
    print(f"{target}: {len(stop_rows)} mode-specific stops, {len(directions)} OSM directions, {target.stat().st_size} bytes")


if __name__ == "__main__":
    make_migration()

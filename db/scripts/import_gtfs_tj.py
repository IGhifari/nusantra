#!/usr/bin/env python3
"""
Idempotent importer for official TransJakarta GTFS dataset (gtfs.transjakarta.co.id / TUMI Data Hub).

Accepts a GTFS .zip archive or extracted directory containing stops.txt,
routes.txt, trips.txt, and stop_times.txt. Picks the canonical (longest) trip
per (route_id, direction_id) to populate stops, routes, and route_stops cleanly.
"""

import argparse
import csv
import io
import json
import math
import subprocess
import sys
import zipfile
from collections import defaultdict
from pathlib import Path


def sql_str(value):
    if value is None:
        return "NULL"
    escaped = str(value).replace("'", "''")
    return f"'{escaped}'"


def sql_json(obj):
    raw = json.dumps(obj, ensure_ascii=False)
    return f"{sql_str(raw)}::jsonb"


def haversine_km(lat1, lon1, lat2, lon2):
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(math.sqrt(a))


def read_gtfs_csv(source: Path, filename: str):
    if source.is_dir():
        target = source / filename
        if not target.exists():
            raise FileNotFoundError(f"Missing {filename} in {source}")
        with target.open("r", encoding="utf-8-sig", newline="") as f:
            return list(csv.DictReader(f))
    with zipfile.ZipFile(source, "r") as zf:
        match = next((n for n in zf.namelist() if n.endswith(filename)), None)
        if not match:
            raise FileNotFoundError(f"Missing {filename} inside {source}")
        with zf.open(match) as raw:
            text = io.TextIOWrapper(raw, encoding="utf-8-sig", newline="")
            return list(csv.DictReader(text))


def load_gtfs(source: Path, route_descs=None):
    stops_rows = read_gtfs_csv(source, "stops.txt")
    routes_rows = read_gtfs_csv(source, "routes.txt")
    trips_rows = read_gtfs_csv(source, "trips.txt")
    stop_times_rows = read_gtfs_csv(source, "stop_times.txt")

    allowed_descs = {d.strip().lower() for d in route_descs} if route_descs else None

    all_stops = {}
    for row in stops_rows:
        sid = row.get("stop_id", "").strip()
        name = row.get("stop_name", "").strip()
        if not sid or not name:
            continue
        try:
            lat = round(float(row["stop_lat"]), 6)
            lon = round(float(row["stop_lon"]), 6)
        except (KeyError, ValueError):
            continue
        all_stops[sid] = {
            "external_id": f"tj:{sid}",
            "code": (row.get("stop_code") or sid).strip(),
            "name": name,
            "lat": lat,
            "lon": lon,
        }

    routes = {}
    for row in routes_rows:
        rid = row.get("route_id", "").strip()
        if not rid:
            continue
        desc = (row.get("route_desc") or "").strip()
        if allowed_descs and desc.lower() not in allowed_descs:
            continue
        short_name = (row.get("route_short_name") or "").strip()
        long_name = (row.get("route_long_name") or "").strip()
        name = f"TJ {short_name} ({long_name})" if short_name and long_name else (long_name or short_name or rid)
        color = (row.get("route_color") or "").strip()
        color_hex = f"#{color}" if color and not color.startswith("#") else (color or "#0055A5")
        routes[rid] = {
            "external_id": f"tj:{rid}",
            "code": short_name or rid,
            "name": name,
            "desc": desc,
            "color_hex": color_hex,
        }

    # Filter trips belonging to selected routes
    valid_trip_meta = {}
    for row in trips_rows:
        rid = row.get("route_id", "").strip()
        tid = row.get("trip_id", "").strip()
        if rid not in routes or not tid:
            continue
        dir_raw = (row.get("direction_id") or "0").strip()
        direction_id = 1 if dir_raw == "1" else 0
        valid_trip_meta[tid] = (rid, direction_id)

    # Group stop_times by valid trip_id
    trip_stops = defaultdict(list)
    for row in stop_times_rows:
        tid = row.get("trip_id", "").strip()
        if tid not in valid_trip_meta:
            continue
        sid = row.get("stop_id", "").strip()
        if sid not in all_stops:
            continue
        try:
            seq = int(row["stop_sequence"])
        except (KeyError, ValueError):
            continue
        trip_stops[tid].append((seq, sid))

    # Pick canonical (longest) trip per (route_id, direction_id)
    best_trip = {}
    for tid, (rid, direction_id) in valid_trip_meta.items():
        seq_list = trip_stops.get(tid)
        if not seq_list:
            continue
        key = (rid, direction_id)
        if key not in best_trip or len(seq_list) > len(best_trip[key]):
            best_trip[key] = seq_list

    # Deduplicate stops per canonical sequence and track used stops
    canonical_sequences = {}
    used_stop_ids = set()
    for key, seq_list in best_trip.items():
        ordered = sorted(seq_list, key=lambda x: x[0])
        seen = set()
        cleaned = []
        for _, sid in ordered:
            if sid in seen:
                continue
            seen.add(sid)
            cleaned.append(sid)
        if len(cleaned) >= 2:
            canonical_sequences[key] = cleaned
            used_stop_ids.update(cleaned)

    used_stops = {sid: all_stops[sid] for sid in used_stop_ids}
    used_route_ids = {rid for (rid, _) in canonical_sequences.keys()}
    used_routes = {rid: routes[rid] for rid in used_route_ids}

    return used_stops, used_routes, canonical_sequences


def build_sql(stops, routes, canonical_sequences) -> str:
    lines = [
        "-- Auto-generated idempotent seed for TransJakarta GTFS",
        "BEGIN;",
        "",
        "-- 0. Remove temporary starter TransJakarta rows if present",
        "DELETE FROM routes WHERE external_id LIKE 'tj:starter-%';",
        "DELETE FROM stops WHERE external_id LIKE 'tj:starter-%';",
        "",
        f"-- 1. Upsert {len(routes)} TransJakarta routes",
    ]
    for r in routes.values():
        lines.append(
            "INSERT INTO routes (external_id, code, name, mode, color_hex, avg_headway_minutes, avg_stop_minutes, is_active) "
            f"VALUES ({sql_str(r['external_id'])}, {sql_str(r['code'])}, {sql_str(r['name'])}, 'transjakarta', "
            f"{sql_str(r['color_hex'])}, 10.0, 3.0, TRUE) "
            "ON CONFLICT (external_id) DO UPDATE SET "
            "code = EXCLUDED.code, name = EXCLUDED.name, color_hex = EXCLUDED.color_hex, "
            "is_active = EXCLUDED.is_active, updated_at = NOW();"
        )

    lines.extend(["", f"-- 2. Upsert {len(stops)} TransJakarta stops"])
    for s in stops.values():
        lines.append(
            "INSERT INTO stops (external_id, code, name, mode, latitude, longitude, metadata, is_active) "
            f"VALUES ({sql_str(s['external_id'])}, {sql_str(s['code'])}, {sql_str(s['name'])}, 'transjakarta', "
            f"{s['lat']:.6f}, {s['lon']:.6f}, {sql_json({'source': 'gtfs_transjakarta'})}, TRUE) "
            "ON CONFLICT (external_id) DO UPDATE SET "
            "code = EXCLUDED.code, name = EXCLUDED.name, latitude = EXCLUDED.latitude, "
            "longitude = EXCLUDED.longitude, is_active = EXCLUDED.is_active, updated_at = NOW();"
        )

    lines.extend([
        "",
        "-- 3. Rebuild route_stops for TransJakarta routes",
        "DELETE FROM route_stops WHERE route_id IN (SELECT id FROM routes WHERE mode = 'transjakarta');",
    ])
    for (rid, direction_id), stop_ids in sorted(canonical_sequences.items()):
        r_ext = routes[rid]["external_id"]
        cum_km = 0.0
        prev_stop = None
        for seq_idx, sid in enumerate(stop_ids, start=1):
            cur = stops[sid]
            seg_km = 0.0 if prev_stop is None else round(haversine_km(prev_stop["lat"], prev_stop["lon"], cur["lat"], cur["lon"]), 2)
            cum_km = round(cum_km + seg_km, 2)
            prev_stop = cur
            lines.append(
                "INSERT INTO route_stops (route_id, stop_id, direction_id, stop_sequence, distance_from_prev_km, cumulative_distance_km) "
                f"SELECT r.id, s.id, {direction_id}, {seq_idx}, {seg_km:.2f}, {cum_km:.2f} "
                f"FROM routes r, stops s WHERE r.external_id = {sql_str(r_ext)} AND s.external_id = {sql_str(cur['external_id'])};"
            )

    lines.extend(["", "COMMIT;", ""])
    return "\n".join(lines)


def main():
    parser = argparse.ArgumentParser(description="Import TransJakarta GTFS (.zip or folder) to PostgreSQL SQL.")
    parser.add_argument("--gtfs", required=True, help="Path to TransJakarta GTFS .zip or extracted folder")
    parser.add_argument("--route-desc", action="append", help="Filter by route_desc (repeatable, e.g. --route-desc BRT)")
    parser.add_argument("--output-sql", default="db/seeds/tj_gtfs_seed.sql", help="Output SQL seed path")
    parser.add_argument("--database-url", help="Optional PostgreSQL connection URL to execute via psql")
    parser.add_argument("--dry-run", action="store_true", help="Validate and print summary without writing files")
    args = parser.parse_args()

    source = Path(args.gtfs)
    if not source.exists():
        print(f"Error: GTFS path not found: {source}", file=sys.stderr)
        sys.exit(1)

    stops, routes, canonical_sequences = load_gtfs(source, route_descs=args.route_desc)
    sql = build_sql(stops, routes, canonical_sequences)
    print(f"Loaded {len(routes)} TJ routes, {len(stops)} TJ stops, {len(canonical_sequences)} directional sequences.")

    if args.dry_run:
        print("Dry-run OK. No files written.")
        return

    out_path = Path(args.output_sql)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(sql, encoding="utf-8")
    print(f"Wrote idempotent seed SQL: {out_path}")

    if args.database_url:
        cmd = ["psql", args.database_url, "-v", "ON_ERROR_STOP=1", "-f", str(out_path)]
        subprocess.run(cmd, check=True)
        print("Executed SQL seed against PostgreSQL successfully.")


if __name__ == "__main__":
    main()

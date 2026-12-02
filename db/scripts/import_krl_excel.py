#!/usr/bin/env python3
"""
Idempotent importer for KRL Bogor Line stations and fare rules from data/stasiun_bogor_line.xlsx.

Generates a re-runnable PostgreSQL SQL seed file (using ON CONFLICT DO UPDATE)
and optionally executes it against a database via psql.
"""

import argparse
import json
import subprocess
import sys
from pathlib import Path

import openpyxl


def sql_str(value):
    if value is None:
        return "NULL"
    escaped = str(value).replace("'", "''")
    return f"'{escaped}'"


def sql_num(value):
    if value is None:
        return "NULL"
    return str(value)


def sql_json(obj):
    raw = json.dumps(obj, ensure_ascii=False)
    return f"{sql_str(raw)}::jsonb"


def load_krl_data(excel_path: Path):
    wb = openpyxl.load_workbook(excel_path, data_only=False)
    ws = wb["Stasiun Bogor Line"]

    stations = []
    cumulative = 0.0
    for row in range(4, 28):
        seq = ws.cell(row, 1).value
        code = ws.cell(row, 2).value
        name = ws.cell(row, 3).value
        seg_km = float(ws.cell(row, 5).value or 0.0)
        bus_transit = ws.cell(row, 6).value
        lat = ws.cell(row, 7).value
        lon = ws.cell(row, 8).value
        notes = ws.cell(row, 9).value

        if not code or not name:
            raise ValueError(f"Missing station code or name at row {row}")
        if lat is None or lon is None:
            raise ValueError(f"Missing coordinates for {name} (row {row})")

        cumulative = round(cumulative + seg_km, 2)
        stations.append({
            "seq": int(seq),
            "external_id": f"krl:{code}",
            "code": str(code).strip(),
            "name": str(name).strip(),
            "seg_km": round(seg_km, 2),
            "cum_km": cumulative,
            "lat": round(float(lat), 6),
            "lon": round(float(lon), 6),
            "bus_transit": str(bus_transit).strip() if bus_transit else None,
            "notes": str(notes).strip() if notes else None,
        })

    fares = []
    if "Tarif" in wb.sheetnames:
        ws_f = wb["Tarif"]
        mode_map = {"KRL": "krl", "TransJakarta": "transjakarta"}
        scheme_map = {"Berbasis jarak": "distance", "Flat": "flat"}
        for row in range(4, 10):
            code = ws_f.cell(row, 1).value
            if not code:
                break
            mode_raw = ws_f.cell(row, 2).value
            service = ws_f.cell(row, 3).value
            scheme_raw = ws_f.cell(row, 4).value
            base_fare = ws_f.cell(row, 5).value
            base_km = ws_f.cell(row, 6).value
            step_fare = ws_f.cell(row, 7).value
            step_km = ws_f.cell(row, 8).value
            max_fare = ws_f.cell(row, 9).value
            hours = ws_f.cell(row, 10).value or "00:00-24:00"
            valid_from = ws_f.cell(row, 11).value
            valid_to = ws_f.cell(row, 12).value
            status = str(ws_f.cell(row, 13).value or "Aktif").strip().lower()
            notes = ws_f.cell(row, 14).value

            fares.append({
                "code": str(code).strip(),
                "mode": mode_map[str(mode_raw).strip()],
                "service_name": str(service).strip(),
                "scheme": scheme_map[str(scheme_raw).strip()],
                "base_fare_idr": int(base_fare),
                "base_distance_km": float(base_km) if base_km is not None else None,
                "step_fare_idr": int(step_fare or 0),
                "step_distance_km": float(step_km) if step_km is not None else None,
                "max_fare_idr": int(max_fare) if max_fare is not None else None,
                "active_hours": "00:00-24:00" if str(hours).strip().lower() == "semua jam" else str(hours).strip(),
                "valid_from": str(valid_from).strip(),
                "valid_to": str(valid_to).strip() if valid_to else None,
                "is_active": status == "aktif",
                "notes": str(notes).strip() if notes else None,
            })

    return stations, fares


def build_sql(stations, fares) -> str:
    lines = [
        "-- Auto-generated idempotent seed for KRL Bogor Line & Fares",
        "-- Source: stasiun_bogor_line.xlsx",
        "BEGIN;",
        "",
        "-- 1. Upsert KRL Bogor Line route",
        (
            "INSERT INTO routes (external_id, code, name, mode, color_hex, avg_headway_minutes, avg_stop_minutes, is_active) "
            "VALUES ('krl:bogor-line', 'B', 'KRL Commuter Line Bogor (Jakarta Kota - Bogor)', 'krl', '#D62828', 10.0, 3.0, TRUE) "
            "ON CONFLICT (external_id) DO UPDATE SET "
            "code = EXCLUDED.code, name = EXCLUDED.name, color_hex = EXCLUDED.color_hex, "
            "avg_headway_minutes = EXCLUDED.avg_headway_minutes, avg_stop_minutes = EXCLUDED.avg_stop_minutes, "
            "is_active = EXCLUDED.is_active, updated_at = NOW();"
        ),
        "",
        "-- 2. Upsert 24 KRL Bogor Line stops",
    ]

    for st in stations:
        meta = {}
        if st["bus_transit"]:
            meta["bus_transit"] = st["bus_transit"]
        if st["notes"]:
            meta["notes"] = st["notes"]
        lines.append(
            f"INSERT INTO stops (external_id, code, name, mode, latitude, longitude, metadata, is_active) "
            f"VALUES ({sql_str(st['external_id'])}, {sql_str(st['code'])}, {sql_str(st['name'])}, 'krl', "
            f"{st['lat']:.6f}, {st['lon']:.6f}, {sql_json(meta)}, TRUE) "
            f"ON CONFLICT (external_id) DO UPDATE SET "
            f"code = EXCLUDED.code, name = EXCLUDED.name, latitude = EXCLUDED.latitude, "
            f"longitude = EXCLUDED.longitude, metadata = EXCLUDED.metadata, "
            f"is_active = EXCLUDED.is_active, updated_at = NOW();"
        )

    lines.extend([
        "",
        "-- 3. Rebuild route_stops for KRL Bogor Line (both directions: 0 = Jakarta Kota->Bogor, 1 = Bogor->Jakarta Kota)",
        "DELETE FROM route_stops WHERE route_id = (SELECT id FROM routes WHERE external_id = 'krl:bogor-line');",
    ])

    # Direction 0: Jakarta Kota -> Bogor
    for st in stations:
        lines.append(
            "INSERT INTO route_stops (route_id, stop_id, direction_id, stop_sequence, distance_from_prev_km, cumulative_distance_km) "
            f"SELECT r.id, s.id, 0, {st['seq']}, {st['seg_km']:.2f}, {st['cum_km']:.2f} "
            f"FROM routes r, stops s WHERE r.external_id = 'krl:bogor-line' AND s.external_id = {sql_str(st['external_id'])};"
        )

    # Direction 1: Bogor -> Jakarta Kota
    rev_cum = 0.0
    total = len(stations)
    for idx, st in enumerate(reversed(stations), start=1):
        if idx == 1:
            rev_seg = 0.0
        else:
            # Segment distance from previous station in reverse is the forward seg_km of the preceding station
            prev_forward = stations[total - idx + 1]
            rev_seg = prev_forward["seg_km"]
        rev_cum = round(rev_cum + rev_seg, 2)
        lines.append(
            "INSERT INTO route_stops (route_id, stop_id, direction_id, stop_sequence, distance_from_prev_km, cumulative_distance_km) "
            f"SELECT r.id, s.id, 1, {idx}, {rev_seg:.2f}, {rev_cum:.2f} "
            f"FROM routes r, stops s WHERE r.external_id = 'krl:bogor-line' AND s.external_id = {sql_str(st['external_id'])};"
        )

    if fares:
        lines.extend(["", "-- 4. Upsert fare rules"])
        for f in fares:
            lines.append(
                "INSERT INTO fares (code, mode, service_name, scheme, base_fare_idr, base_distance_km, "
                "step_fare_idr, step_distance_km, max_fare_idr, active_hours, valid_from, valid_to, is_active, notes) "
                f"VALUES ({sql_str(f['code'])}, {sql_str(f['mode'])}, {sql_str(f['service_name'])}, {sql_str(f['scheme'])}, "
                f"{f['base_fare_idr']}, {sql_num(f['base_distance_km'])}, {f['step_fare_idr']}, {sql_num(f['step_distance_km'])}, "
                f"{sql_num(f['max_fare_idr'])}, {sql_str(f['active_hours'])}, {sql_str(f['valid_from'])}::date, "
                f"{sql_str(f['valid_to']) + '::date' if f['valid_to'] else 'NULL'}, "
                f"{'TRUE' if f['is_active'] else 'FALSE'}, {sql_str(f['notes'])}) "
                "ON CONFLICT (code) DO UPDATE SET "
                "mode = EXCLUDED.mode, service_name = EXCLUDED.service_name, scheme = EXCLUDED.scheme, "
                "base_fare_idr = EXCLUDED.base_fare_idr, base_distance_km = EXCLUDED.base_distance_km, "
                "step_fare_idr = EXCLUDED.step_fare_idr, step_distance_km = EXCLUDED.step_distance_km, "
                "max_fare_idr = EXCLUDED.max_fare_idr, active_hours = EXCLUDED.active_hours, "
                "valid_from = EXCLUDED.valid_from, valid_to = EXCLUDED.valid_to, "
                "is_active = EXCLUDED.is_active, notes = EXCLUDED.notes, updated_at = NOW();"
            )

    lines.extend(["", "COMMIT;", ""])
    return "\n".join(lines)


def main():
    parser = argparse.ArgumentParser(description="Import KRL Bogor Line and Fares from Excel to PostgreSQL SQL.")
    parser.add_argument("--excel", default="data/stasiun_bogor_line.xlsx", help="Path to data/stasiun_bogor_line.xlsx")
    parser.add_argument("--output-sql", default="db/seeds/krl_bogor_seed.sql", help="Output SQL seed path")
    parser.add_argument("--database-url", help="Optional PostgreSQL connection URL to execute via psql")
    parser.add_argument("--dry-run", action="store_true", help="Validate and print summary without writing files")
    args = parser.parse_args()

    excel_path = Path(args.excel)
    if not excel_path.exists():
        print(f"Error: Excel file not found: {excel_path}", file=sys.stderr)
        sys.exit(1)

    stations, fares = load_krl_data(excel_path)
    sql = build_sql(stations, fares)

    print(f"Loaded {len(stations)} KRL stations (total {stations[-1]['cum_km']:.1f} km) and {len(fares)} fare rules.")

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

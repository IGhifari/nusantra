/**
 * Raw PostgreSQL row types.
 *
 * node-postgres is intentionally left with its default parsers:
 * - BIGINT/BIGSERIAL values are returned as strings.
 * - NUMERIC values are returned as strings.
 * - DATE/TIMESTAMPTZ values are returned as Date objects.
 * - JSONB values are returned as already-parsed unknown values.
 * - PostGIS values are represented as strings (WKT/EWKB or ST_AsGeoJSON output).
 */
export type PgBigInt = string;
export type PgNumeric = string;
export type PgTimestamp = Date;
export type PgDate = Date;
export type PgJson = unknown;
export type PgGeometry = string;

export interface HealthCheckRow {
  ok: number;
}

export interface RegionRow {
  code: string;
  name: string;
  island: string;
  timezone: string;
  center_lat: number;
  center_lng: number;
  default_zoom: number;
  status: string;
  created_at: PgTimestamp;
}

export interface StopRow {
  id: PgBigInt;
  external_id: string;
  code: string | null;
  name: string;
  mode: string;
  region_code: string;
  latitude: number;
  longitude: number;
  geom: PgGeometry;
  metadata: PgJson;
  is_active: boolean;
  created_at: PgTimestamp;
  updated_at: PgTimestamp;
}

export interface RouteRow {
  id: PgBigInt;
  external_id: string;
  code: string | null;
  name: string;
  mode: string;
  region_code: string;
  color_hex: string | null;
  avg_headway_minutes: PgNumeric;
  avg_stop_minutes: PgNumeric;
  is_active: boolean;
  created_at: PgTimestamp;
  updated_at: PgTimestamp;
}

export interface RouteServiceWindowRow {
  id: PgBigInt;
  route_id: PgBigInt;
  day_type: string;
  start_minute: number;
  end_minute: number;
  headway_minutes: PgNumeric;
  is_assumed: boolean;
  source_name: string;
  source_url: string | null;
  verified_at: PgDate;
  notes: string | null;
}

export interface DataSourceRow {
  id: PgBigInt;
  code: string;
  mode: string;
  region_code: string;
  service_label: string;
  source_name: string;
  source_url: string | null;
  license: string | null;
  verified_at: PgDate;
  coverage_notes: string | null;
  doc_path: string | null;
  status: string;
  updated_at: PgTimestamp;
}

export interface RouteStopRow {
  id: PgBigInt;
  route_id: PgBigInt;
  stop_id: PgBigInt;
  direction_id: number;
  stop_sequence: number;
  distance_from_prev_km: PgNumeric;
  cumulative_distance_km: PgNumeric;
  est_minutes_from_prev: PgNumeric | null;
}

export interface RouteShapeRow {
  route_id: PgBigInt;
  direction_id: number;
  geom: PgGeometry;
  source_type: string;
  source_ref: string;
  source_url: string;
  license: string;
  original_vertices: number;
  simplified_vertices: number;
  verified_at: PgDate;
}

export interface RouteTripStopRow {
  route_id: PgBigInt;
  direction_id: number;
  trip_code: string;
  stop_id: PgBigInt;
  valid_from: PgDate;
  arrival_minute: PgNumeric;
  departure_minute: PgNumeric;
  time_estimated: boolean;
}

export interface RouteTripCallRow {
  route_id: PgBigInt;
  direction_id: number;
  trip_code: string;
  call_sequence: number;
  stop_id: PgBigInt;
  valid_from: PgDate;
  arrival_minute: PgNumeric;
  departure_minute: PgNumeric;
  cumulative_km: PgNumeric;
  fare_km: PgNumeric | null;
}

export interface TransferRow {
  id: PgBigInt;
  from_stop_id: PgBigInt;
  to_stop_id: PgBigInt;
  walk_distance_m: number | null;
  walk_minutes: PgNumeric;
  is_bidirectional: boolean;
  notes: string | null;
  created_at: PgTimestamp;
}

export interface FareRow {
  id: PgBigInt;
  code: string;
  mode: string;
  region_code: string;
  service_name: string;
  scheme: string;
  base_fare_idr: number;
  base_distance_km: PgNumeric | null;
  step_fare_idr: number;
  step_distance_km: PgNumeric | null;
  max_fare_idr: number | null;
  pricing_details: PgJson;
  active_hours: string;
  valid_from: PgDate;
  valid_to: PgDate | null;
  is_active: boolean;
  notes: string | null;
  created_at: PgTimestamp;
  updated_at: PgTimestamp;
}

export interface DeviceRow {
  id: string;
  fingerprint_hash: string | null;
  is_blocked: boolean;
  created_at: PgTimestamp;
  last_seen_at: PgTimestamp;
}

export interface ReportRow {
  id: PgBigInt;
  stop_id: PgBigInt;
  device_id: string;
  category: string;
  severity: string;
  note: string | null;
  upvote_count: number;
  abuse_flag_count: number;
  resolve_count: number;
  is_hidden: boolean;
  hidden_reason: string | null;
  needs_review: boolean;
  needs_review_reason: string | null;
  resolved_at: PgTimestamp | null;
  created_at: PgTimestamp;
  expires_at: PgTimestamp;
}

export interface ReportVoteRow {
  report_id: PgBigInt;
  device_id: string;
  vote_type: string;
  created_at: PgTimestamp;
}

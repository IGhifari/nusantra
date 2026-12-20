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

export interface FarePricingDetails {
  estimated?: boolean;
  pairs?: Array<[string, string, number]>;
  track_km?: Record<string, number>;
  bands?: Array<[number | null, number]>;
  [key: string]: unknown;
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
  pricing_details: FarePricingDetails;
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

export interface DeviceBasicRow {
  id: string;
  is_blocked: boolean;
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
  admin_reviewed: boolean;
  needs_review: boolean;
  needs_review_reason: string | null;
  resolved_at: PgTimestamp | null;
  created_at: PgTimestamp;
  expires_at: PgTimestamp;
}

export interface StopIdRow {
  id: PgBigInt;
}

export interface LiveStatusRow {
  category: string | null;
  severity: string | null;
  report_count: number;
  latest_at: string;
}

export interface StopListRow {
  id: PgBigInt;
  external_id: string;
  code: string | null;
  name: string;
  mode: string;
  region_code: string;
  latitude: number;
  longitude: number;
  metadata: PgJson;
  live_status: LiveStatusRow | null;
}

export interface StopNearbyRow extends StopListRow {
  distance_m: number;
}

export interface StopDetailRow {
  id: PgBigInt;
  external_id: string;
  code: string | null;
  name: string;
  mode: string;
  region_code: string;
  latitude: number;
  longitude: number;
  metadata: PgJson;
}

export interface StopReportRow {
  id: PgBigInt;
  category: string;
  severity: string;
  note: string | null;
  upvote_count: number;
  abuse_flag_count: number;
  resolve_count: number;
  created_at: PgTimestamp;
  expires_at: PgTimestamp;
}

export interface RegionLookupRow {
  code: string;
  name: string;
  island: string;
  timezone: string;
  status: string;
}

export interface RegionCodeRow {
  code: string;
}

export interface RegionListRow {
  served_active_routes: number;
  served_stops: number;
  inactive_owned_routes: number;
  scheduled_routes: number;
  estimated_time_routes: number;
  strict_window_routes: number;
  assumed_window_routes: number;
  active_fare_rules: number;
  zero_base_fare_rules: number;
  code: string;
  name: string;
  island: string;
  timezone: string;
  center_lat: number;
  center_lng: number;
  default_zoom: number;
  status: string;
  active_routes_count: number;
  active_stops_count: number;
  route_modes: string[];
  stop_modes: string[];
}

export interface DataSourceMetadataRow {
  code: string;
  mode: string;
  region_code: string;
  service_label: string;
  source_name: string;
  source_url: string | null;
  license: string | null;
  verified_at: string;
  coverage_notes: string | null;
  doc_path: string | null;
  status: string;
}

export interface ModeCountRow {
  mode: string;
  count: number;
}

export interface CountRow {
  count: number;
}

export interface ServiceHoursRow {
  routes_with_windows: number;
  assumed_routes: number;
}

export interface GeoJsonGeometry {
  type: string;
  coordinates: unknown;
}

export interface RouteShapeListRow {
  route_id: PgBigInt;
  route_code: string | null;
  mode: string;
  color_hex: string | null;
  direction_id: number;
  source_type: string;
  source_ref: string;
  geometry: GeoJsonGeometry;
  stop_points: Array<[number, number]>;
}

export interface RouteBasicRow {
  id: PgBigInt;
  code: string | null;
  name: string;
  mode: string;
  region_code: string;
  color_hex: string | null;
}

export interface RouteShapeLegRow {
  route_index: number;
  leg_index: number;
  source_type: string;
  geometry: GeoJsonGeometry | null;
}

export interface ReportRateRow {
  cnt: number;
}

export interface ReportCreateRow {
  id: PgBigInt;
  stop_id: PgBigInt;
  category: string;
  severity: string;
  note: string | null;
  upvote_count: number;
  abuse_flag_count: number;
  resolve_count: number;
  needs_review: boolean;
  created_at: PgTimestamp;
  expires_at: PgTimestamp;
}

export interface ReportVoteCreateRow {
  report_id: PgBigInt;
}

export interface ReportVoteStateRow {
  id: PgBigInt;
  is_hidden: boolean;
  resolved_at: PgTimestamp | null;
  is_expired: boolean;
}

export interface ReportFlagStateRow extends ReportVoteStateRow {
  stop_id: PgBigInt;
  admin_reviewed: boolean;
}

export interface ReportResolveStateRow extends ReportVoteStateRow {
  stop_id: PgBigInt;
  device_id: string;
}

export interface ReportCancelStateRow extends ReportResolveStateRow {
  within_window: boolean;
}

export interface ReportReopenStateRow {
  id: PgBigInt;
  stop_id: PgBigInt;
  is_hidden: boolean;
  resolved_at: PgTimestamp | null;
  not_expired: boolean;
}

export interface ReportCountRow {
  cnt: number;
}

export interface ReportUpvoteRow {
  id: PgBigInt;
  stop_id: PgBigInt;
  upvote_count: number;
}

export interface ReportFlagUpdateRow {
  id: PgBigInt;
  abuse_flag_count: number;
}

export interface ReportResolveUpdateRow {
  id: PgBigInt;
  stop_id: PgBigInt;
  resolve_count: number;
  resolved_at: PgTimestamp | null;
}

export interface ReportReopenRow {
  id: PgBigInt;
  stop_id: PgBigInt;
  category: string;
  severity: string;
  note: string | null;
  upvote_count: number;
  abuse_flag_count: number;
  resolve_count: number;
  is_hidden: boolean;
  resolved_at: PgTimestamp | null;
  created_at: PgTimestamp;
  expires_at: PgTimestamp;
}

export interface ReportReviewUpdateRow {
  id: PgBigInt;
  stop_id: PgBigInt;
  needs_review: boolean;
  needs_review_reason: string | null;
  admin_reviewed: boolean;
}

export interface AdminReportRow {
  id: PgBigInt;
  stop_id: PgBigInt;
  stop_name: string;
  stop_mode: string;
  category: string;
  severity: string;
  note: string | null;
  upvote_count: number;
  abuse_flag_count: number;
  resolve_count: number;
  is_hidden: boolean;
  hidden_reason: string | null;
  admin_reviewed: boolean;
  needs_review: boolean;
  needs_review_reason: string | null;
  resolved_at: PgTimestamp | null;
  created_at: PgTimestamp;
  expires_at: PgTimestamp;
}

export interface ReportHideRow {
  id: PgBigInt;
  stop_id: PgBigInt;
  is_hidden: boolean;
  hidden_reason: string | null;
}

export interface ReportDeleteRow {
  id: PgBigInt;
  stop_id: PgBigInt;
}

export interface ModerationLogRow {
  id: PgBigInt;
  report_id: PgBigInt;
  action: string;
  actor: string;
  reason: string | null;
  created_at: PgTimestamp;
}

export interface ModerationLogCountRow {
  total: number;
}

export interface ReportVoteRow {
  report_id: PgBigInt;
  device_id: string;
  vote_type: string;
  created_at: PgTimestamp;
}

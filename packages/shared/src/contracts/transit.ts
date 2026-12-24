import type { ReportCategory, TransitMode } from '../constants/transit.js';

/** JSON identifiers preserve PostgreSQL BIGINT strings and numeric API IDs. */
export type EntityId = string | number;

export interface Coordinates {
  lat: number;
  lng: number;
}

export interface ApiError {
  error: string;
}

export interface LiveStatus {
  category: ReportCategory;
  severity: string;
  report_count: number;
  latest_at: string | null;
}

export interface StopMetadata {
  operator?: string;
  line?: string;
  branch?: string;
  service?: string;
  bus_transit?: string;
  notes?: string;
  [key: string]: unknown;
}

export interface Stop {
  id: EntityId;
  code: string | null;
  name: string;
  mode: TransitMode;
  region_code: string;
  latitude: number;
  longitude: number;
  metadata?: StopMetadata | null;
  live_status?: LiveStatus | null;
  distance_m?: number | null;
}

export type SearchStop = Omit<Stop, 'latitude' | 'longitude'> &
  Partial<Pick<Stop, 'latitude' | 'longitude'>>;

export interface Report {
  id: EntityId;
  stop_id?: EntityId;
  category: ReportCategory;
  severity: string;
  created_at: string;
  expires_at: string;
  upvote_count: number;
  resolve_count?: number;
  note?: string | null;
}

export interface ReportSummary {
  dominant_severity: string;
  recent_count: number;
  total_active_count: number;
  latest_at: string | null;
  window_minutes: number;
}

export interface StopDetail {
  stop: Stop;
  reports: Report[];
  summary: ReportSummary | null;
  resolve_threshold?: number;
  routes?: { id: EntityId; code: string | null; name: string; mode: TransitMode }[];
}

export interface StopsResponse {
  stops?: Stop[];
  count?: number;
  total_count?: number;
  has_more?: boolean;
  truncated?: boolean;
  next_cursor?: string | null;
  cached?: boolean;
  error?: string;
}

export const COVERAGE_CLASSES = ['broader_network', 'partial_network', 'limited_corridor', 'unavailable'] as const;
export type CoverageClass = typeof COVERAGE_CLASSES[number];

export interface RegionCoverage {
  classification: CoverageClass;
  served_active_routes: number;
  served_stops: number;
  inactive_owned_routes: number;
  confidence: {
    scheduled_routes: number;
    estimated_time_routes: number;
    strict_window_routes: number;
    assumed_window_routes: number;
    active_fare_rules: number;
    zero_base_fare_rules: number;
    headway_verification: 'unknown';
    fare_verification: 'unknown';
  };
}

export interface Region {
  coverage?: RegionCoverage;
  timezone?: string;
  code: string;
  name: string;
  status: string;
  available_modes: TransitMode[];
  active_routes_count: number;
  active_stops_count: number;
}

export interface LineGeometry {
  type: 'LineString';
  coordinates: number[][];
}

export interface RouteShape {
  route_id: EntityId;
  route_code: string;
  direction_id: number;
  mode: TransitMode;
  color_hex: string | null;
  geometry: LineGeometry;
}

export interface LegStop {
  mode?: TransitMode;
  id: EntityId;
  code?: string | null;
  name: string;
  latitude: number;
  longitude: number;
}

interface LegBase {
  from_stop: LegStop;
  to_stop: LegStop;
  stops: LegStop[];
  geometry?: LineGeometry;
  geometry_source?: string;
}

export interface RideLeg extends LegBase {
  region_code?: string | null;
  type: 'ride';
  mode: TransitMode;
  route_id: number;
  direction_id: number;
  route_code: string | null;
  route_name: string;
  color_hex: string | null;
  trip_code?: string;
  est_fare_idr?: number | null;
  distance_km: number;
  est_wait_minutes: number;
  est_ride_minutes: number;
  stop_count: number;
  hours_assumed?: boolean | null;
  service_warning?: string | null;
}

export interface TransferLeg extends LegBase {
  type: 'transfer';
  mode: 'walk';
  est_minutes: number;
  walk_distance_m: number | null;
  notes?: string | null;
  transfer_uncertain?: boolean;
}

export type RouteLeg = RideLeg | TransferLeg;

export interface DisruptedStop {
  stop_id: number;
  stop_name: string;
  category: string;
  severity: string;
  report_count: number;
  penalty_minutes: number;
}

export interface PlannedRoute {
  legs: RouteLeg[];
  total_est_minutes: number;
  total_est_fare_idr: number | null;
  transfer_count: number;
  total_distance_km: number;
  normal_est_fare_idr: number | null;
  fare_estimated: boolean;
  fare_unavailable?: boolean;
  warnings: string[];
  est_arrival_local?: string | null;
  arrival_zone_label?: string | null;
  jaklingko: { applied: boolean; savings_idr: number; max_duration_minutes?: number };
  disruption_avoidance?: {
    avoided_stops: DisruptedStop[];
    affected_stops: DisruptedStop[];
    virtual_penalty_minutes: number;
  };
}

export interface RoutePlan {
  origin: Stop;
  destination: Stop;
  routes: PlannedRoute[];
  error?: string;
  assumptions?: string;
  depart_at?: string;
  depart_time_wib?: string;
  depart_zone_label?: string;
  next_service_at?: string | null;
  next_service_depart_at?: string | null;
  service_notice?: string | null;
  disruption_avoidance?: {
    enabled: boolean;
    avoided_stops: DisruptedStop[];
    affected_stops_on_route: DisruptedStop[];
  };
}

/** Wire payloads for live WebSocket report broadcasts. */
export type ReportMessage =
  | { type: 'new_report'; data?: Report }
  | { type: 'report_removed'; stop_id?: EntityId; report_id?: EntityId; reason?: string };

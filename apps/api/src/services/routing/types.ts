import type { FareRow, PgBigInt, PgNumeric, GeoJsonGeometry } from '../../types/db.js';
import type { ParseDepartAtSuccess, ServiceEvaluationResult, ServiceWindowLike } from '../../utils/wibTime.js';
import type { JakLingkoIntegration } from '../fare.service.js';
export type DepartInfo = Omit<ParseDepartAtSuccess, 'explicit'> & {
    explicit?: boolean;
};
export interface NetworkStop {
    timezone?: string;
    id: PgBigInt | number;
    code: string | null;
    name: string;
    mode: string;
    region_code: string;
    latitude: number;
    longitude: number;
    metadata: {
        distance_source?: string;
        [key: string]: unknown;
    };
}
export interface NetworkStopRow extends NetworkStop {
    id: PgBigInt;
    has_intercity_timetable: boolean;
}
export interface NetworkRoute {
    timezone?: string;
    id: PgBigInt | number;
    code: string | null;
    name: string;
    mode: string;
    region_code: string;
    color_hex: string | null;
    avg_headway_minutes: PgNumeric;
    avg_stop_minutes: PgNumeric;
    fare_code?: string | null;
    service_warning?: string | null;
}
export interface NetworkWindow extends ServiceWindowLike {
    route_id: PgBigInt;
    source_name: string;
    notes: string | null;
}
export interface NetworkRouteStopRow {
    service_days: number | null;
    valid_until: string | null;
    route_id: PgBigInt;
    direction_id: number;
    stop_id: PgBigInt;
    distance_from_prev_km: PgNumeric;
    cumulative_distance_km: PgNumeric;
    est_minutes_from_prev: PgNumeric | null;
    trip_code: string | null;
    valid_from: string | null;
    arrival_minute: PgNumeric | null;
    departure_minute: PgNumeric | null;
    time_estimated: boolean | null;
    call_sequence: number | null;
    fare_km: PgNumeric | null;
}
export interface NetworkTransferRow {
    from_stop_id: PgBigInt;
    to_stop_id: PgBigInt;
    walk_distance_m: number | null;
    walk_minutes: PgNumeric;
    is_bidirectional: boolean;
    notes: string | null;
    transfer_uncertain?: boolean | null;
}
interface EdgeBase {
    toStopId: number;
    minutes: number;
}
interface RideBase extends EdgeBase {
    kind: 'ride';
    routeId: number;
    directionId: number;
    distanceKm: number;
    walkDistanceM?: never;
    notes?: never;
}
export interface WindowRideEdge extends RideBase {
    tripCode?: undefined;
    fromCall?: undefined;
    toCall?: undefined;
    validFrom?: undefined;
    validUntil?: undefined;
    serviceDays?: undefined;
    departure?: undefined;
    arrival?: undefined;
    departureEstimated?: undefined;
    arrivalEstimated?: undefined;
    fareDistanceKm?: undefined;
}
export interface ScheduledRideEdge extends RideBase {
    tripCode: string;
    fromCall: number | null;
    toCall: number | null;
    validFrom: string;
    validUntil?: string | null;
    serviceDays?: number | null;
    departure: number;
    arrival: number;
    departureEstimated: boolean | null;
    arrivalEstimated: boolean | null;
    fareDistanceKm: number | null;
}
export type RideEdge = WindowRideEdge | ScheduledRideEdge;
export interface TransferEdge extends EdgeBase {
    kind: 'transfer';
    routeId: null;
    walkDistanceM: number | null;
    notes: string | null;
    transferUncertain?: boolean;
    directionId?: never;
    distanceKm?: never;
    tripCode?: never;
    fromCall?: never;
    toCall?: never;
    validFrom?: never;
    validUntil?: never;
    serviceDays?: never;
    departure?: never;
    arrival?: never;
    departureEstimated?: never;
    arrivalEstimated?: never;
    fareDistanceKm?: never;
}
export type GraphEdge = RideEdge | TransferEdge;
export type AddEdge = (fromId: number, edge: GraphEdge) => void;
export interface NetworkData {
    regionCode: string;
    regionCodes?: string[];
    stopsById: Map<number, NetworkStop>;
    intercityStopIds: Set<number>;
    routesById: Map<number, NetworkRoute>;
    serviceWindowsByRouteId: Map<number, NetworkWindow[]>;
    adj: Map<number, GraphEdge[]>;
    fareRules: FareRow[];
}
export interface NetworkCacheEntry {
    data: NetworkData | null;
    expiresAt: number;
    inFlight: Promise<NetworkData> | null;
}
export interface CostLabel {
    cost: number;
    scheduledBoardings: number;
}
export interface RoutingState extends CostLabel {
    key: string;
    stopId: number;
    routeId: number | null;
    directionId: number | null;
    tripKey: string | null;
    tripDay: number | null;
    tripCall: number | null;
    whooshState: number;
    elapsedMin: number;
    seq: number;
}
export interface PathStep<E extends GraphEdge = GraphEdge> {
    prevKey: string;
    edge: E;
    fromStopId: number;
    edgeSig: string;
    waitMin: number;
    rideMinutes: number;
    boardingRide: boolean;
    serviceEval: ServiceEvaluationResult | null;
}
export interface StopPenalty {
    stopId: number;
    stopName: string;
    category: string;
    severity: string;
    reportCount: number;
    penaltyMinutes: number;
}
export interface DisruptionContext {
    enabled?: boolean;
    fromStopId?: number;
    toStopId?: number;
    stopPenalties?: Map<number, StopPenalty> | null;
    baselineAffectedIds?: number[];
}
export interface PublicDisruptedStop {
    stop_id: number;
    stop_name: string;
    category: string;
    severity: string;
    report_count: number;
    penalty_minutes: number;
}
export interface DisruptionSummary {
    avoided_stops: PublicDisruptedStop[];
    affected_stops: PublicDisruptedStop[];
    virtual_penalty_minutes: number;
}
export interface PathfindingOptions {
    allowedModes?: Set<string> | null;
    transferPenalty?: number;
    preferCheapModes?: boolean;
    departInfo?: DepartInfo | null;
    enforceServiceHours?: boolean;
    stopPenalties?: Map<number, StopPenalty> | null;
    directRouteId?: number | null;
    excludedRouteIds?: Set<number> | null;
}
export interface LegStop {
    id: PgBigInt | number;
    code?: string | null;
    name: string;
    latitude: number;
    longitude: number;
}
interface LegBase {
    from_stop: LegStop;
    to_stop: LegStop;
    stops: LegStop[];
    geometry?: GeoJsonGeometry;
    geometry_source?: string;
    [key: string]: unknown;
}
export interface RideLeg extends LegBase {
    type: 'ride';
    mode: string;
    region_code: string | null;
    route_id: number;
    direction_id: number;
    route_code: string | null;
    route_name: string;
    color_hex: string | null;
    trip_code?: string;
    departure_time_estimated?: boolean | null;
    stop_count: number;
    distance_km: number;
    fare_distance_km?: number;
    est_wait_minutes: number;
    est_ride_minutes: number;
    hours_assumed: boolean | null | undefined;
    service_warning: string | null;
    est_fare_idr?: number | null;
}
export interface TransferLeg extends LegBase {
    type: 'transfer';
    mode: 'walk';
    walk_distance_m: number | null;
    est_minutes: number;
    notes: string | null;
    transfer_uncertain?: boolean;
}
export type RouteLeg = RideLeg | TransferLeg;
export interface RouteSummary {
    label: string;
    total_est_minutes: number;
    total_est_fare_idr: number | null;
    normal_est_fare_idr: number | null;
    jaklingko: JakLingkoIntegration;
    fare_estimated: boolean;
    fare_unavailable?: boolean;
    has_assumed_hours: boolean;
    warnings: string[];
    est_arrival_wib: string | null;
    est_arrival_local: string | null;
    est_arrival_at: string | null;
    arrival_zone_label: string | null;
    total_distance_km: number;
    transfer_count: number;
    disruption_avoidance?: DisruptionSummary;
    legs: RouteLeg[];
}
export interface PlanOptions {
    modes?: string[] | null;
    sort?: string;
    departAt?: unknown;
    avoidDisruptions?: boolean;
    cheapestMaxTimeRatio?: number;
}
export interface RoutingError {
    error: string;
    status: number;
}
export interface RoutingSuccess {
    error?: undefined;
    status?: undefined;
    origin: NetworkStop | undefined;
    destination: NetworkStop | undefined;
    depart_at: string;
    depart_time_wib: string;
    depart_timezone: string;
    depart_zone_label: string;
    day_type: string;
    service_notice: string | null;
    next_service_at: string | null;
    next_service_depart_at: string | null;
    assumptions: string;
    disruption_avoidance: {
        enabled: boolean;
        active_disrupted_stops_count: number;
        avoided_stops: PublicDisruptedStop[];
        affected_stops_on_route: PublicDisruptedStop[];
    };
    routes: RouteSummary[];
    [key: string]: unknown;
}

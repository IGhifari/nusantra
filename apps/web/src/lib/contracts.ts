import { VALID_SORTS_SET } from './routePlanHelpers';
import { COVERAGE_CLASSES, isOneOf, isRecord, TRANSIT_MODES } from '@transit/shared';
import type {
  DisruptedStop, EntityId, LegStop, LineGeometry, LiveStatus, PlannedRoute,
  Region, RegionCoverage, Report, ReportCategory, ReportMessage, RideLeg, RoutePlan, RouteShape,
  SearchStop, Stop, StopDetail, StopMetadata, StopsResponse, TransferLeg, TransitMode,
} from '@transit/shared';
import type { AdminReport, ModerationLog, SourceMetadata } from '../types/pages';
import type { OwnReport, SavedRoute } from '../types/transit';

export { isRecord };

export type Guard<T> = (value: unknown) => value is T;
export const isString: Guard<string> = (v): v is string => typeof v === 'string';
export const isNumber: Guard<number> = (v): v is number => typeof v === 'number' && Number.isFinite(v);
export const isBoolean: Guard<boolean> = (v): v is boolean => typeof v === 'boolean';
export const isId: Guard<EntityId> = (v): v is EntityId => isString(v) || isNumber(v);
export const isCategory: Guard<ReportCategory> = (v): v is ReportCategory => isOneOf(v, ['crowding', 'disruption']);
export const isMode: Guard<TransitMode> = (v): v is TransitMode => isOneOf(v, Object.values(TRANSIT_MODES));
export function optional<T>(guard: Guard<T>): Guard<T | undefined> {
  return (v): v is T | undefined => v === undefined || guard(v);
}
export function nullable<T>(guard: Guard<T>): Guard<T | null> {
  return (v): v is T | null => v === null || guard(v);
}
export function arrayOf<T>(guard: Guard<T>): Guard<T[]> {
  return (v): v is T[] => Array.isArray(v) && v.every(guard);
}
export function objectOf<T extends object>(fields: { [K in keyof T]-?: Guard<T[K]> }): Guard<T> {
  return (v): v is T => {
    if (!isRecord(v)) return false;
    for (const key in fields) if (!fields[key](v[key])) return false;
    return true;
  };
}
function recordOf<T>(guard: Guard<T>): Guard<Record<string, T>> {
  return (v): v is Record<string, T> => isRecord(v) && Object.values(v).every(guard);
}
const textOrNull = nullable(isString);
const numberOrNull = nullable(isNumber);
const optionalText = optional(isString);
const optionalNumber = optional(isNumber);
const optionalBoolean = optional(isBoolean);
const isMetadata: Guard<StopMetadata> = (v): v is StopMetadata => isRecord(v) &&
  ['operator', 'line', 'branch', 'service', 'bus_transit', 'notes'].every((key) => optionalText(v[key]));
const isLiveStatus = objectOf<LiveStatus>({ category: isCategory, severity: isString, report_count: isNumber, latest_at: textOrNull });
const searchFields = {
  id: isId, code: textOrNull, name: isString, mode: isMode, region_code: isString,
  metadata: optional(nullable(isMetadata)), live_status: optional(nullable(isLiveStatus)),
  distance_m: optional(numberOrNull),
};
export const isSearchStop = objectOf<SearchStop>({ ...searchFields, latitude: optionalNumber, longitude: optionalNumber });
export const isStop = objectOf<Stop>({ ...searchFields, latitude: isNumber, longitude: isNumber });
export const isStopsResponse = objectOf<StopsResponse>({
  stops: optional(arrayOf(isStop)),
  count: optionalNumber,
  total_count: optionalNumber,
  has_more: optionalBoolean,
  truncated: optionalBoolean,
  next_cursor: optional(textOrNull),
  cached: optionalBoolean,
  error: optionalText,
});
export const isSearchResponse = objectOf<{ stops?: SearchStop[]; cached?: boolean; error?: string }>({ stops: optional(arrayOf(isSearchStop)), cached: optionalBoolean, error: optionalText });
export const isReport = objectOf<Report>({
  id: isId, stop_id: optional(isId), category: isCategory, severity: isString,
  created_at: isString, expires_at: isString, upvote_count: isNumber,
  resolve_count: optionalNumber, note: optional(textOrNull),
});
const isSummary = objectOf<NonNullable<StopDetail['summary']>>({ dominant_severity: isString, recent_count: isNumber, total_active_count: isNumber, latest_at: textOrNull, window_minutes: isNumber });
export const isStopDetail = objectOf<StopDetail>({
  stop: isStop, reports: arrayOf(isReport), summary: nullable(isSummary), resolve_threshold: optionalNumber,
  routes: optional(arrayOf(objectOf<NonNullable<StopDetail['routes']>[number]>({ id: isId, code: textOrNull, name: isString, mode: isMode }))),
});
const count: Guard<number> = (v): v is number => isNumber(v) && Number.isSafeInteger(v) && v >= 0;
const unknownStatus: Guard<'unknown'> = (v): v is 'unknown' => v === 'unknown';
const isCoverage = objectOf<RegionCoverage>({
  classification: (v): v is RegionCoverage['classification'] =>
    isOneOf(v, COVERAGE_CLASSES),
  served_active_routes: count, served_stops: count, inactive_owned_routes: count,
  confidence: objectOf<RegionCoverage['confidence']>({
    scheduled_routes: count, estimated_time_routes: count, strict_window_routes: count,
    assumed_window_routes: count, active_fare_rules: count, zero_base_fare_rules: count,
    headway_verification: unknownStatus, fare_verification: unknownStatus,
  }),
});
const isRegion = objectOf<Region>({ coverage: optional(isCoverage), code: isString, name: isString, status: isString, timezone: optional(isString), available_modes: arrayOf(isMode), active_routes_count: isNumber, active_stops_count: isNumber });
export const isRegionsResponse = objectOf<{ regions?: Region[]; cached?: boolean }>({ regions: optional(arrayOf(isRegion)), cached: optionalBoolean });
const isGeometry = objectOf<LineGeometry>({ type: (v): v is 'LineString' => v === 'LineString', coordinates: arrayOf(arrayOf(isNumber)) });
const isShape = objectOf<RouteShape>({ route_id: isId, route_code: isString, direction_id: isNumber, mode: isMode, color_hex: textOrNull, geometry: isGeometry });
export const isShapesResponse = objectOf<{ shapes?: RouteShape[] }>({ shapes: optional(arrayOf(isShape)) });
const isLegStop = objectOf<LegStop>({ id: isId, code: optional(textOrNull), name: isString, latitude: isNumber, longitude: isNumber, mode: optional(isMode) });
const legFields = { from_stop: isLegStop, to_stop: isLegStop, stops: arrayOf(isLegStop), geometry: optional(isGeometry), geometry_source: optionalText };
const isRide = objectOf<RideLeg>({
  ...legFields, type: (v): v is 'ride' => v === 'ride', mode: isMode, route_id: isNumber,
  direction_id: isNumber, region_code: optional(textOrNull), route_code: textOrNull, route_name: isString, color_hex: textOrNull,
  trip_code: optionalText, est_fare_idr: optional(numberOrNull), distance_km: isNumber,
  est_wait_minutes: isNumber, est_ride_minutes: isNumber, stop_count: isNumber,
  hours_assumed: optional(nullable(isBoolean)), service_warning: optional(textOrNull),
});
const isTransfer = objectOf<TransferLeg>({ ...legFields, type: (v): v is 'transfer' => v === 'transfer', mode: (v): v is 'walk' => v === 'walk', est_minutes: isNumber, walk_distance_m: numberOrNull, notes: optional(textOrNull), transfer_uncertain: optionalBoolean });
const isDisruptedStop = objectOf<DisruptedStop>({ stop_id: isNumber, stop_name: isString, category: isString, severity: isString, report_count: isNumber, penalty_minutes: isNumber });
const isRoute = objectOf<PlannedRoute>({
  legs: arrayOf((v): v is RideLeg | TransferLeg => isRide(v) || isTransfer(v)),
  total_est_minutes: isNumber, total_est_fare_idr: numberOrNull, transfer_count: isNumber,
  total_distance_km: isNumber, normal_est_fare_idr: numberOrNull, fare_estimated: isBoolean,
  fare_unavailable: optionalBoolean, warnings: arrayOf(isString), est_arrival_local: optional(textOrNull),
  arrival_zone_label: optional(textOrNull),
  jaklingko: objectOf<PlannedRoute['jaklingko']>({ applied: isBoolean, savings_idr: isNumber, max_duration_minutes: optionalNumber }),
  disruption_avoidance: optional(objectOf<NonNullable<PlannedRoute['disruption_avoidance']>>({ avoided_stops: arrayOf(isDisruptedStop), affected_stops: arrayOf(isDisruptedStop), virtual_penalty_minutes: isNumber })),
});
export const isRoutePlan = objectOf<RoutePlan>({
  origin: isStop, destination: isStop, routes: arrayOf(isRoute), error: optionalText,
  assumptions: optionalText, depart_at: optionalText, depart_time_wib: optionalText, depart_zone_label: optionalText,
  next_service_at: optional(textOrNull), next_service_depart_at: optional(textOrNull), service_notice: optional(textOrNull),
  disruption_avoidance: optional(objectOf<NonNullable<RoutePlan['disruption_avoidance']>>({ enabled: isBoolean, avoided_stops: arrayOf(isDisruptedStop), affected_stops_on_route: arrayOf(isDisruptedStop) })),
});
const savedFields = objectOf<SavedRoute>({
  avoidDisruptions: optional(isBoolean),
  key: isString, fromId: isString, toId: isString, regionCode: optionalText,
  fromName: optionalText, fromMode: optionalText, toName: optionalText, toMode: optionalText,
  modes: optional(nullable(arrayOf(isString))), sort: optionalText, estMinutes: optional(numberOrNull),
  estFareIdr: optional(numberOrNull), savedAt: optionalText, searchedAt: optionalText,
});
function validStopId(id: string) {
  return /^[1-9][0-9]{0,15}$/.test(id) && Number.isSafeInteger(Number(id));
}

export function isSavedRoute(value: unknown): value is SavedRoute {
  if (!savedFields(value)) return false;
  const { fromId, toId, key, sort, modes } = value;
  return validStopId(fromId) && validStopId(toId) && fromId !== toId &&
    key === fromId + '->' + toId &&
    (sort === undefined || VALID_SORTS_SET.has(sort)) &&
    (!modes || (modes.length <= Object.keys(TRANSIT_MODES).length && modes.every(isMode))) &&
    [value.fromMode, value.toMode].every(mode => !mode || isMode(mode)) &&
    [value.fromName, value.toName, value.regionCode].every(text => !text || text.length <= 256) &&
    [value.estMinutes, value.estFareIdr].every(n => n == null || n >= 0) &&
    [value.savedAt, value.searchedAt].every(date => date === undefined ||
      (date.length <= 24 && Number.isFinite(Date.parse(date)) &&
        new Date(date).toISOString() === (date.length === 20 ? date.replace(/Z$/, '.000Z') : date)));
}

export const isOwnReport = objectOf<OwnReport>({ id: isId, stopId: isId, category: isString, createdAt: isString });
export function isReportMessage(v: unknown): v is ReportMessage {
  return isRecord(v) && (v.type === 'new_report' ? (v.data === undefined || (isReport(v.data) && isId(v.data.stop_id))) :
    v.type === 'report_removed' && optional(isId)(v.stop_id) && optional(isId)(v.report_id));
}
const isAdminReport = objectOf<AdminReport>({
  id: isId, stop_id: optional(isId), category: isCategory, severity: isString, created_at: isString,
  expires_at: isString, upvote_count: isNumber, resolve_count: optionalNumber, note: optional(textOrNull),
  is_hidden: isBoolean, stop_name: isString, stop_mode: isString, abuse_flag_count: isNumber,
  needs_review: isBoolean, needs_review_reason: textOrNull, resolved_at: textOrNull, hidden_reason: textOrNull,
});
const isLog = objectOf<ModerationLog>({ id: isId, report_id: isId, created_at: isString, action: isString, actor: isString, reason: textOrNull });
export const isAdminResponse = objectOf<{ reports?: AdminReport[]; logs?: ModerationLog[]; count?: number }>({ reports: optional(arrayOf(isAdminReport)), logs: optional(arrayOf(isLog)), count: optionalNumber });
export const isSourceMetadata = objectOf<SourceMetadata>({
  cached: optionalBoolean, error: optionalText, last_verified_at: textOrNull,
  coverage: objectOf<SourceMetadata['coverage']>({ total_routes: isNumber, total_stops: isNumber, total_transfers: isNumber, by_mode: recordOf(objectOf<{ routes: number; stops: number }>({ routes: isNumber, stops: isNumber })) }),
  sources: arrayOf(objectOf<SourceMetadata['sources'][number]>({ code: isString, status: isString, service_label: isString, source_name: isString, source_url: textOrNull, license: textOrNull, verified_at: textOrNull, coverage_notes: textOrNull, doc_path: textOrNull })),
});
export interface ErrorEnvelope { error?: string }
export const isErrorEnvelope = objectOf<ErrorEnvelope>({ error: optionalText });
export const isReportCreated = objectOf<{ report?: Report }>({ report: optional(isReport) });
export const isUpvoteResult = objectOf<{ report: { upvote_count: number } }>({ report: objectOf({ upvote_count: isNumber }) });
export const isFlagResult = objectOf<{ auto_hidden?: boolean }>({ auto_hidden: optionalBoolean });
export const isResolveResult = objectOf<{ report: { resolve_count: number }; resolved?: boolean; threshold?: number }>({ report: objectOf({ resolve_count: isNumber }), resolved: optionalBoolean, threshold: optionalNumber });

/** Valid payload objects are returned unchanged, including forward-compatible extra fields. */
export async function readJson<T>(response: Response, guard: Guard<T>): Promise<T> {
  const value: unknown = await response.json();
  if (!guard(value)) throw new TypeError('Invalid response payload');
  return value;
}
export async function readApiJson<T>(response: Response, guard: Guard<T>): Promise<{ ok: true; data: T } | { ok: false; data: ErrorEnvelope }> {
  return response.ok
    ? { ok: true, data: await readJson(response, guard) }
    : { ok: false, data: await readJson(response, isErrorEnvelope) };
}

export function errorMessage(error: unknown): string | undefined {
  return isRecord(error) && isString(error.message) ? error.message : undefined;
}
export function errorName(error: unknown): string | undefined {
  return isRecord(error) && isString(error.name) ? error.name : undefined;
}

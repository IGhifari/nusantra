import type { Coordinates, EntityId, Region, Report } from '@transit/shared';

export type {
  ApiError,
  Coordinates,
  DisruptedStop,
  EntityId,
  LegStop,
  LineGeometry,
  LiveStatus,
  PlannedRoute,
  Region,
  Report,
  ReportMessage,
  ReportSummary,
  RideLeg,
  RouteLeg,
  RoutePlan,
  RouteShape,
  SearchStop,
  Stop,
  StopDetail,
  StopMetadata,
  StopsResponse,
  TransferLeg,
} from '@transit/shared';

export interface UnifiedNetwork extends Region {
  center: Coordinates;
  default_zoom: number;
  regionCodes: string[];
}

export type LiveEvent =
  | { type: 'new_report'; stopId: number; report: Report; ts: number }
  | { type: 'report_removed'; stopId: number; ts: number };

export interface Toast {
  id: number;
  tone: 'neutral' | 'success' | 'error';
  message: string;
  subtext?: string;
  undoExpiresAt?: number;
  undoBusy?: boolean;
  onUndo?: () => void | Promise<boolean | void>;
}

export interface SavedRouteInput {
  avoidDisruptions?: boolean;
  fromId: EntityId;
  toId: EntityId;
  regionCode?: string;
  fromName?: string;
  fromMode?: string;
  toName?: string;
  toMode?: string;
  modes?: string[] | null;
  sort?: string;
  estMinutes?: number | null;
  estFareIdr?: number | null;
}

export interface SavedRoute extends SavedRouteInput {
  key: string;
  fromId: string;
  toId: string;
  savedAt?: string;
  searchedAt?: string;
}

export interface OwnReport {
  id: EntityId;
  stopId: EntityId;
  category: string;
  createdAt: string;
}

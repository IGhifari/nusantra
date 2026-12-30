import type { FormEventHandler, ReactNode, RefObject } from 'react';
import type { TransitMode } from '@transit/shared';
import type { Coordinates, EntityId, PlannedRoute, Report, ReportSummary, RoutePlan, SavedRoute, SearchStop, Stop, LegStop, LiveEvent, Toast, Region, UnifiedNetwork } from './transit';
import type { SheetSnap } from '../components/shell/sheetState';

export type Action = () => void;
export type ReportAction = (id: EntityId) => void;
export type StopAction = (stop: Stop) => void;
export interface Preset { label: string; sub: string; badge: string; tone: string; from?: Stop; to?: Stop }
export interface RouteAlert {
  stopId: number;
  stopName: string;
  severity: string;
  count: number;
  affectsActiveRoute?: boolean;
}
export interface TransitMapProps {
  lastLiveEvent?: LiveEvent | null;
  activeRegion?: UnifiedNetwork;
  stops: Stop[];
  selectedStop?: Stop | null;
  activeRoute?: PlannedRoute | null;
  sheetSnap?: SheetSnap;
  hasSummaryCard?: boolean;
  locatingNearby?: boolean;
  skipInitialFit?: boolean;
  userLocation?: Coordinates | null;
  onSelectStop?: StopAction;
  onReportStop?: StopAction;
  onNearby?: Action;
  onOpenSearch?: Action;
  onViewportChange?: (viewport: { bbox: string; zoom: number }) => void;
}
export interface StopAutocompleteProps {
  label: string;
  placeholder?: string;
  stops: Stop[];
  valueId: EntityId;
  onSelect: (id: string) => void;
  onSelectStop?: (stop: SearchStop) => void;
  activeRegionCode?: string | null;
  regionCodes?: readonly string[] | null;
  mode?: string | null;
  regions?: readonly Region[];
  showRegionLabels?: boolean;
  markerVariant?: string;
}
export interface ExplorePanelProps {
  availableModes: readonly TransitMode[];
  regions?: readonly Region[];
  searchInputRef: RefObject<HTMLInputElement | null>;
  query: string;
  modeFilter: string;
  onlyReported: boolean;
  reportedCount: number;
  status: string;
  stops: Stop[];
  loading: boolean;
  nearbyLoading?: boolean;
  error: string;
  selectedStop?: Stop | null;
  onQueryChange: (value: string) => void;
  onModeFilterChange: (mode: string) => void;
  onToggleOnlyReported: Action;
  onNearby: Action;
  onSelectStop: StopAction;
  onSetAsOrigin?: StopAction;
  onSetAsDestination?: StopAction;
  onRetry: Action;
  onResetFilters: Action;
}
export interface RoutePlannerProps {
  planning: boolean;
  planError: string;
  onSubmit: FormEventHandler<HTMLFormElement>;
  onRetry: Action;
  endpoints: ReactNode;
  filters: ReactNode;
  coverage?: ReactNode;
  quickPicks?: ReactNode;
  children?: ReactNode;
}
export interface PlannerEndpointsProps {
  activeRegionCode?: string | null;
  regionCodes?: readonly string[] | null;
  regions?: readonly Region[];
  showRegionLabels?: boolean;
  allStops: Stop[];
  fromId: string;
  toId: string;
  isFilteredByMode: boolean;
  locatingOrigin: boolean;
  originLocationHint: string;
  originLocationError: string;
  onSelectFrom: (id: string) => void;
  onSelectTo: (id: string) => void;
  onSelectFromStop?: (stop: SearchStop) => void;
  onSelectToStop?: (stop: SearchStop) => void;
  onUseLocationAsOrigin: Action;
  onSwap: Action;
  onResetModes: Action;
}
export interface PlannerFiltersProps {
  originTimezone?: string;
  originTimezoneResolved?: boolean;
  availableModes: readonly TransitMode[];
  selectedModes: string[];
  modeHint: string;
  sortBy: string;
  departMode?: string;
  departTime?: string;
  departDate?: string;
  departAtIso?: string | null;
  avoidDisruptions?: boolean;
  onToggleMode: (mode: string) => void;
  onToggleModeGroup?: (groupModes: readonly string[]) => void;
  onChangeSort: (sort: string) => void;
  onToggleAvoidDisruptions: Action;
  onChangeDepartMode: (mode: string) => void;
  onChangeDepartTime: (time: string, originOffset?: string) => void;
  onChangeDepartDate?: (dateYmd: string, originOffset?: string) => void;
  onResetFilters?: Action;
}
export interface PlannerQuickPicksProps {
  availableModes: readonly TransitMode[];
  presets: Preset[];
  favorites?: SavedRoute[];
  history?: SavedRoute[];
  onSelectPreset: (preset: Preset) => void;
  onSelectSavedRoute: (entry: SavedRoute) => void;
  onRemoveFavorite: (key: string) => void;
  onRemoveHistoryItem: (key: string) => void;
  onClearHistory: Action;
}
export interface RouteResultsProps {
  planning: boolean;
  planResult: RoutePlan | null;
  selectedRouteIdx: number;
  sortBy: string;
  isFilteredByMode: boolean;
  isCurrentFavorite: boolean;
  shareFeedback: string;
  onSelectRoute: (index: number) => void;
  onResetPlan: Action;
  onResetModes: Action;
  onApplySuggestedTime?: (time: string) => void;
  onToggleFavorite: Action;
  onShareRoute: Action;
  onReportStop: (stop: LegStop) => void;
}
export interface SummaryCardProps {
  activeRegion?: UnifiedNetwork;
  regions?: readonly Region[];
  activeRoute?: PlannedRoute | null;
  planResult: RoutePlan | null;
  activeRouteModes: string;
  selectedStop: Stop | null;
  defaultReportStop?: Stop | null;
  counts: Record<string, number>;
  wsLive: boolean;
  isCurrentFavorite?: boolean;
  shareFeedback?: string;
  onToggleFavorite: Action;
  onShareRoute: Action;
  onReportStop: StopAction;
  onSetAsOrigin?: StopAction;
  onSetAsDestination?: StopAction;
  onClearSelectedStop: Action;
  suspendMobileFocusTrap?: boolean;
}
export interface ReportCardProps {
  report: Report;
  nowMs: number;
  resolveThreshold?: number;
  hasVoted: boolean;
  hasFlagged: boolean;
  hasResolved: boolean;
  isOwnReport: boolean;
  isBusy: boolean;
  onUpvote: ReportAction;
  onRequestFlag: ReportAction;
  onResolve: ReportAction;
  onCancelOwn: ReportAction;
}
export interface ReportListProps extends Omit<ReportCardProps, 'report' | 'hasVoted' | 'hasFlagged' | 'hasResolved' | 'isOwnReport' | 'isBusy'> {
  reports: Report[];
  votedIds: Set<number>;
  flaggedIds: Set<number>;
  resolvedIds: Set<number>;
  ownReportIds: Set<number>;
  busyActionIds: Set<number>;
  onOpenReport: Action;
}
export interface StopHeaderProps {
  stop: Stop;
  summary: ReportSummary | null;
  activeCount?: number;
  latestReportAt?: string | null;
  nowMs: number;
  onOpenReport: Action;
}
export interface ReportSheetProps {
  isOpen: boolean;
  stop: (LegStop & Partial<Stop>) | null;
  onClose?: Action;
  onSubmitted?: (report: Report | undefined, stop: LegStop & Partial<Stop>) => void;
}
export interface ToastStackProps { toast: Toast | null; onDismiss: Action }

import type { SavedRoute } from '../types/transit';
import { formatRupiah, getShortModeBadge } from './transitMeta';

export interface PlannerDefaultsState {
  readonly sortBy: string;
  readonly avoidDisruptions: boolean;
}

export const DEFAULT_PLANNER_PREFERENCES: PlannerDefaultsState = {
  sortBy: 'fastest',
  avoidDisruptions: false,
} as const;

const SORT_LABELS: Readonly<Record<string, string>> = {
  fastest: 'Tercepat',
  cheapest: 'Termurah',
  fewest_transfers: 'Minim transit',
};

const THEME_MODE_LABELS: Readonly<Record<string, string>> = {
  light: 'Terang',
  dark: 'Gelap',
  system: 'Ikuti sistem',
};

export function formatSortPreferenceLabel(sort?: string | null): string | null {
  if (!sort) return null;
  return Object.prototype.hasOwnProperty.call(SORT_LABELS, sort) ? SORT_LABELS[sort] : null;
}

export function describeThemeMode(mode?: string | null): string {
  if (!mode) return THEME_MODE_LABELS.system;
  return Object.prototype.hasOwnProperty.call(THEME_MODE_LABELS, mode)
    ? THEME_MODE_LABELS[mode]
    : THEME_MODE_LABELS.system;
}

export function arePlannerDefaultsCustomized(defaults: PlannerDefaultsState): boolean {
  return (
    defaults.sortBy !== DEFAULT_PLANNER_PREFERENCES.sortBy ||
    defaults.avoidDisruptions !== DEFAULT_PLANNER_PREFERENCES.avoidDisruptions
  );
}

export interface SavedRouteSummary {
  readonly tags: readonly string[];
  readonly modesSummary: string | null;
  readonly sortLabel: string | null;
  readonly avoidDisruptions: boolean;
}

/**
 * Summarizes strictly the persisted fields actually present on a SavedRoute.
 * Never fabricates historical fares, durations, timestamps, or route names.
 */
export function summarizeSavedRoutePreferences(
  route: SavedRoute,
  totalModeCount: number,
): SavedRouteSummary {
  const tags: string[] = [];
  const sortLabel = formatSortPreferenceLabel(route.sort);
  if (sortLabel) tags.push(sortLabel);

  let modesSummary: string | null = null;
  if (Array.isArray(route.modes) && route.modes.length > 0 && route.modes.length < totalModeCount) {
    const badges = route.modes.map((m) => getShortModeBadge(m));
    modesSummary =
      badges.length <= 3 ? badges.join(', ') : `${badges.slice(0, 2).join(', ')} +${badges.length - 2}`;
    tags.push(modesSummary);
  }

  const avoidDisruptions = route.avoidDisruptions === true;
  if (avoidDisruptions) tags.push('Hindari gangguan');

  return {
    tags,
    modesSummary,
    sortLabel,
    avoidDisruptions,
  };
}

/**
 * Formats strictly factual stored metadata for a recent journey entry.
 */
export function summarizeHistoryMetadata(item: SavedRoute): string {
  const parts: string[] = [];
  if (item.estMinutes != null && Number.isFinite(item.estMinutes)) {
    parts.push(`~${item.estMinutes} mnt`);
  }
  if (item.estFareIdr != null && Number.isFinite(item.estFareIdr)) {
    parts.push(formatRupiah(item.estFareIdr));
  }
  if (parts.length > 0) return parts.join(' · ');

  const sortLabel = formatSortPreferenceLabel(item.sort);
  if (sortLabel) return `Pencarian terakhir · ${sortLabel}`;
  return 'Pencarian terakhir';
}

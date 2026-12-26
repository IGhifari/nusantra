import type { Region } from '@transit/shared';

export interface ActiveFilterInput {
  selectedModesCount: number;
  availableModesCount: number;
  sortBy: string;
  avoidDisruptions: boolean;
}

export function computeActiveFilterCount({
  selectedModesCount,
  availableModesCount,
  sortBy,
  avoidDisruptions,
}: ActiveFilterInput): number {
  let count = 0;
  if (availableModesCount > 0 && selectedModesCount < availableModesCount) count += 1;
  if (sortBy !== 'fastest') count += 1;
  if (avoidDisruptions) count += 1;
  return count;
}

export interface RegionalCoverageSummary {
  readonly registeredCount: number;
  readonly modeledServiceCount: number;
  readonly unavailableCount: number;
}

export function summarizeRegionalCoverage(regions: readonly Region[]): RegionalCoverageSummary {
  let modeledServiceCount = 0;
  let unavailableCount = 0;

  for (const region of regions) {
    const classification = region.coverage?.classification;
    if (classification === 'unavailable') {
      unavailableCount += 1;
    } else if (classification) {
      modeledServiceCount += 1;
    } else if ((region.active_routes_count ?? 0) > 0) {
      modeledServiceCount += 1;
    } else {
      unavailableCount += 1;
    }
  }

  return {
    registeredCount: regions.length,
    modeledServiceCount,
    unavailableCount,
  };
}

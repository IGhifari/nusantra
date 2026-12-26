import { lookup, TRANSIT_MODES, type TransitMode } from '@transit/shared';
import { MODE_COLORS, MODE_UI_META } from './transitMeta';

export type ModeGroupId =
  | 'rail_commuter'
  | 'rapid_rail'
  | 'urban_brt'
  | 'feeder_airport'
  | 'intercity_bus'
  | 'maritime';

export type GroupSelectionState = 'all' | 'partial' | 'none';

export interface ModeGroupDefinition {
  readonly id: ModeGroupId;
  readonly label: string;
  readonly modes: readonly TransitMode[];
}

export interface ModeOptionWithColor {
  readonly id: TransitMode;
  readonly label: string;
  readonly exploreLabel: string;
  readonly activeClass: string;
  readonly colorHex: string;
}

export interface ResolvedModeGroup {
  readonly id: ModeGroupId;
  readonly label: string;
  readonly options: readonly ModeOptionWithColor[];
}

/**
 * Conceptual UI transport families covering all 31 backend TransitMode IDs.
 * Never fabricates backend mode IDs; every mode maps 1:1 to TRANSIT_MODES.
 */
export const MODE_GROUP_DEFINITIONS: readonly ModeGroupDefinition[] = Object.freeze([
  {
    id: 'rail_commuter',
    label: 'Kereta & Komuter',
    modes: ['krl', 'krl_diy', 'ka_lokal', 'ka_bandara', 'ka_yia', 'whoosh'] as const,
  },
  {
    id: 'rapid_rail',
    label: 'MRT & LRT',
    modes: ['mrt', 'lrt'] as const,
  },
  {
    id: 'urban_brt',
    label: 'BRT & Bus Kota',
    modes: [
      'transjakarta',
      'mjt',
      'tmb',
      'trans_cirebon',
      'trans_jogja',
      'trans_semarang',
      'trans_jateng',
      'batik_solo_trans',
      'trans_banyumas',
      'suroboyo_bus',
      'trans_jatim',
      'trans_metro_dewata',
      'trans_sarbagita',
      'trans_metro_pekanbaru',
      'bacitra',
      'trans_banjarbakula',
      'trans_sulsel',
      'trans_manado',
      'trans_palu',
    ] as const,
  },
  {
    id: 'feeder_airport',
    label: 'Pengumpan & Bandara',
    modes: ['bus_bodetabek', 'damri'] as const,
  },
  {
    id: 'intercity_bus',
    label: 'Bus Antarkota',
    modes: ['bus_antarkota'] as const,
  },
  {
    id: 'maritime',
    label: 'Feri & Maritim',
    modes: ['kapal_feri'] as const,
  },
]);

export function buildGroupedModeOptions(
  availableModes?: readonly TransitMode[] | null,
): readonly ResolvedModeGroup[] {
  const source: readonly TransitMode[] =
    Array.isArray(availableModes) && availableModes.length > 0
      ? availableModes
      : Object.values(TRANSIT_MODES);
  const allowed = new Set<TransitMode>(source);

  const groups: ResolvedModeGroup[] = [];
  for (const def of MODE_GROUP_DEFINITIONS) {
    const options: ModeOptionWithColor[] = [];
    for (const modeId of def.modes) {
      if (!allowed.has(modeId)) continue;
      const meta = MODE_UI_META[modeId];
      if (!meta) continue;
      options.push({
        id: modeId,
        label: meta.label,
        exploreLabel: meta.exploreLabel,
        activeClass: meta.activeClass,
        colorHex:
          lookup(MODE_COLORS, modeId) ??
          (modeId === 'lrt' ? MODE_COLORS.lrt_cibubur : '#0F2937'),
      });
    }
    if (options.length > 0) {
      groups.push({ id: def.id, label: def.label, options });
    }
  }
  return groups;
}

export function getGroupSelectionState(
  groupModes: readonly string[],
  selectedModes: readonly string[],
): GroupSelectionState {
  if (groupModes.length === 0) return 'none';
  const selectedSet = new Set(selectedModes);
  let count = 0;
  for (const mode of groupModes) {
    if (selectedSet.has(mode)) count += 1;
  }
  if (count === 0) return 'none';
  if (count === groupModes.length) return 'all';
  return 'partial';
}

export function countSelectedInGroup(
  groupModes: readonly string[],
  selectedModes: readonly string[],
): number {
  const selectedSet = new Set(selectedModes);
  let count = 0;
  for (const mode of groupModes) {
    if (selectedSet.has(mode)) count += 1;
  }
  return count;
}

export function toggleModeGroupSelection(
  groupModes: readonly string[],
  selectedModes: readonly string[],
): { nextModes: string[]; blocked: boolean } {
  const state = getGroupSelectionState(groupModes, selectedModes);
  const groupSet = new Set(groupModes);

  if (state === 'all') {
    const remaining = selectedModes.filter((m) => !groupSet.has(m));
    if (remaining.length === 0) {
      return { nextModes: [...selectedModes], blocked: true };
    }
    return { nextModes: remaining, blocked: false };
  }

  const next = [...selectedModes];
  const existing = new Set(selectedModes);
  for (const mode of groupModes) {
    if (!existing.has(mode)) {
      next.push(mode);
      existing.add(mode);
    }
  }
  return { nextModes: next, blocked: false };
}

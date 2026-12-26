'use client';

import { useState } from 'react';
import type { TransitMode } from '@transit/shared';
import {
  buildGroupedModeOptions,
  countSelectedInGroup,
  getGroupSelectionState,
  type ModeGroupId,
} from '../../lib/modeGroups';

interface GroupedModeFilterProps {
  availableModes: readonly TransitMode[];
  selectedModes: string[];
  modeHint: string;
  onToggleMode: (modeId: string) => void;
  onToggleModeGroup?: (groupModes: readonly string[]) => void;
}

export default function GroupedModeFilter({
  availableModes,
  selectedModes,
  modeHint,
  onToggleMode,
  onToggleModeGroup,
}: GroupedModeFilterProps) {
  const groups = buildGroupedModeOptions(availableModes);
  const [collapsed, setCollapsed] = useState<Partial<Record<ModeGroupId, boolean>>>({});

  function toggleCollapsed(groupId: ModeGroupId) {
    setCollapsed((prev) => ({ ...prev, [groupId]: !prev[groupId] }));
  }

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-semibold text-label">Filter moda</span>
        <span className="font-mono text-[10.5px] font-semibold tabular-nums text-muted-foreground">
          {selectedModes.length}/{availableModes.length} dipilih
        </span>
      </div>

      <div
        role="group"
        aria-label="Filter moda transportasi rute"
        className="tc-scroll max-h-[240px] space-y-2 overflow-y-auto rounded-control border border-border bg-subtle/60 p-2 lg:max-h-[120px]"
      >
        {groups.map((group) => {
          const groupModeIds = group.options.map((opt) => opt.id);
          const selectionState = getGroupSelectionState(groupModeIds, selectedModes);
          const selectedCount = countSelectedInGroup(groupModeIds, selectedModes);
          const isCollapsed = Boolean(collapsed[group.id]);
          const panelId = `mode-group-panel-${group.id}`;

          return (
            <div
              key={group.id}
              className="rounded-control border border-border/80 bg-card/80 p-1.5"
            >
              <div className="flex items-center justify-between gap-1.5">
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={
                    selectionState === 'all'
                      ? 'true'
                      : selectionState === 'partial'
                        ? 'mixed'
                        : 'false'
                  }
                  aria-label={`Pilih semua moda ${group.label}`}
                  onClick={() => onToggleModeGroup?.(groupModeIds)}
                  className="flex min-h-[44px] min-w-0 flex-1 items-center gap-2 rounded-lg px-1.5 text-left transition-colors hover:bg-muted lg:min-h-[30px]"
                >
                  <span
                    aria-hidden="true"
                    className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border text-[10px] font-bold transition-colors ${
                      selectionState === 'all'
                        ? 'border-brand bg-brand text-brand-ink'
                        : selectionState === 'partial'
                          ? 'border-accent-selected bg-accent-selected-bg text-accent-selected'
                          : 'border-border-interactive bg-card text-transparent'
                    }`}
                  >
                    {selectionState === 'all' ? '✓' : selectionState === 'partial' ? '−' : ''}
                  </span>
                  <span className="truncate text-[11.5px] font-semibold text-foreground">
                    {group.label}
                  </span>
                  <span className="ml-auto shrink-0 font-mono text-[10.5px] font-semibold tabular-nums text-muted-foreground">
                    {selectedCount}/{group.options.length}
                  </span>
                </button>

                <button
                  type="button"
                  aria-expanded={!isCollapsed}
                  aria-controls={panelId}
                  aria-label={
                    isCollapsed
                      ? `Tampilkan daftar moda ${group.label}`
                      : `Sembunyikan daftar moda ${group.label}`
                  }
                  onClick={() => toggleCollapsed(group.id)}
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-transparent text-muted-foreground transition-colors hover:border-border-interactive hover:bg-muted hover:text-foreground lg:h-7 lg:w-7"
                >
                  <svg
                    aria-hidden="true"
                    width="13"
                    height="13"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className={`transition-transform duration-fast motion-reduce:transition-none ${
                      isCollapsed ? '' : 'rotate-180'
                    }`}
                  >
                    <polyline points="6 9 12 15 18 9" />
                  </svg>
                </button>
              </div>

              {!isCollapsed && (
                <div id={panelId} className="mt-1.5 flex flex-wrap gap-1.5 px-1 pb-0.5">
                  {group.options.map((opt) => {
                    const active = selectedModes.includes(opt.id);
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => onToggleMode(opt.id)}
                        className={`inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-control border px-2.5 text-[11.5px] font-bold transition-colors lg:min-h-[30px] lg:min-w-0 ${
                          active
                            ? opt.activeClass
                            : 'border-border-interactive bg-card text-foreground hover:border-brand hover:bg-muted'
                        }`}
                      >
                        {!active && (
                          <span
                            aria-hidden="true"
                            className="h-2 w-2 shrink-0 rounded-pill"
                            style={{ backgroundColor: opt.colorHex }}
                          />
                        )}
                        <span>{opt.label}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {modeHint && (
        <p role="status" className="text-[11px] font-medium text-muted-foreground">
          {modeHint}
        </p>
      )}
    </div>
  );
}

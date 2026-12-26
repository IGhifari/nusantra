'use client';

import type { ReactNode } from 'react';
import { AppHeader } from './AppHeader';
import { AppNavigation } from './AppNavigation';
import { FloatingPanel } from './FloatingPanel';
import type { HomeSection, SheetSnap } from './sheetState';

interface AppShellProps {
  activeSection: HomeSection;
  sheetSnap: SheetSnap;
  wsLive: boolean;
  reportedCount: number;
  favoritesCount: number;
  peekTitle: string;
  peekSubtitle?: string;
  disableEscapeCollapse?: boolean;
  onSelectSection: (section: HomeSection) => void;
  onChangeSheetSnap: (next: SheetSnap) => void;
  map: ReactNode;
  banners?: ReactNode;
  panelHeader?: ReactNode;
  panelBody: ReactNode;
  overlays?: ReactNode;
}

export function AppShell({
  activeSection,
  sheetSnap,
  wsLive,
  reportedCount,
  favoritesCount,
  peekTitle,
  peekSubtitle,
  disableEscapeCollapse = false,
  onSelectSection,
  onChangeSheetSnap,
  map,
  banners,
  panelHeader,
  panelBody,
  overlays,
}: AppShellProps) {
  return (
    <div className="relative h-screen h-[100dvh] w-full overflow-hidden bg-background">
      {/* Single full-viewport interactive Leaflet map instance across mobile and desktop */}
      <div className="fixed inset-0 h-screen h-[100dvh] w-full">
        {map}
      </div>

      {/* Compact floating brand header (desktop upper-left wordmark + mobile floating bar) */}
      <AppHeader
        wsLive={wsLive}
        onSelectHome={() => onSelectSection('route')}
      />

      {/* Unified responsive navigation: desktop vertical rail below header + mobile bottom bar */}
      <AppNavigation
        activeSection={activeSection}
        reportedCount={reportedCount}
        favoritesCount={favoritesCount}
        onSelectSection={onSelectSection}
      />

      {/* Responsive floating left panel (desktop) / 3-state bottom sheet (mobile) */}
      <FloatingPanel
        sheetSnap={sheetSnap}
        onChangeSheetSnap={onChangeSheetSnap}
        peekTitle={peekTitle}
        peekSubtitle={peekSubtitle}
        disableEscapeCollapse={disableEscapeCollapse}
        banners={banners}
        header={panelHeader}
      >
        {panelBody}
      </FloatingPanel>

      {/* Non-overlapping overlays: SummaryCard, ReportSheet, ToastStack */}
      {overlays}
    </div>
  );
}

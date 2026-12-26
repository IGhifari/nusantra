export type SheetSnap = 'peek' | 'half' | 'full';
export type HomeSection = 'route' | 'explore' | 'saved' | 'settings';

export const SHEET_SNAP_ORDER: readonly SheetSnap[] = ['peek', 'half', 'full'] as const;

export function getNextExpandSnap(current: SheetSnap): SheetSnap {
  if (current === 'peek') return 'half';
  return 'full';
}

export function getNextCollapseSnap(current: SheetSnap): SheetSnap {
  if (current === 'full') return 'half';
  return 'peek';
}

export function getSheetSnapForSectionChange(
  current: SheetSnap,
  nextSection: HomeSection,
  currentSection: HomeSection,
): SheetSnap {
  if (current === 'peek') return 'half';
  if (nextSection === currentSection) return current;
  return current;
}

export function getSheetHeightClass(snap: SheetSnap): string {
  switch (snap) {
    case 'peek':
      return 'h-[76px]';
    case 'full':
      return 'h-[calc(100vh-124px)] h-[calc(100dvh-124px)]';
    case 'half':
    default:
      return 'h-[min(calc(100vh-124px),max(428px,62vh))] h-[min(calc(100dvh-124px),max(428px,62dvh))] sm:max-h-[540px]';
  }
}

export interface MapPaddingInput {
  viewportWidth: number;
  viewportHeight: number;
  sheetSnap?: SheetSnap;
  hasSummaryCard?: boolean;
}

export interface MapPaddingResult {
  paddingTopLeft: [number, number];
  paddingBottomRight: [number, number];
}

export function computeMapPadding({
  viewportWidth,
  viewportHeight,
  sheetSnap = 'half',
  hasSummaryCard = true,
}: MapPaddingInput): MapPaddingResult {
  if (viewportWidth >= 1280) {
    return {
      paddingTopLeft: [512, 56],
      paddingBottomRight: [56, hasSummaryCard ? 168 : 72],
    };
  }
  if (viewportWidth >= 1024) {
    return {
      paddingTopLeft: [492, 56],
      paddingBottomRight: [56, hasSummaryCard ? 168 : 72],
    };
  }

  const topPad = 72;
  const navHeight = 56;
  const rawSheetHeight =
    sheetSnap === 'peek'
      ? 76
      : sheetSnap === 'full'
        ? Math.max(240, viewportHeight - 124)
        : Math.min(viewportHeight - 124, Math.max(428, Math.round(viewportHeight * 0.62)));
  const maxSafeBottom = Math.max(84, viewportHeight - topPad - 136);
  const bottomPad = Math.min(rawSheetHeight + navHeight + 12, maxSafeBottom);

  return {
    paddingTopLeft: [24, topPad],
    paddingBottomRight: [84, bottomPad],
  };
}

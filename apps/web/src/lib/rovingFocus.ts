export type RovingControlMode = 'radiogroup' | 'tablist';

export function resolveRovingIndex(
  currentIndex: number,
  count: number,
  key: string,
  mode: RovingControlMode = 'radiogroup',
): number | null {
  if (count <= 0) return null;
  const safeCurrent = currentIndex >= 0 && currentIndex < count ? currentIndex : 0;

  if (key === 'ArrowRight' || (mode === 'radiogroup' && key === 'ArrowDown')) {
    return (safeCurrent + 1) % count;
  }
  if (key === 'ArrowLeft' || (mode === 'radiogroup' && key === 'ArrowUp')) {
    return (safeCurrent - 1 + count) % count;
  }
  if (key === 'Home') {
    return 0;
  }
  if (key === 'End') {
    return count - 1;
  }
  return null;
}

export function getRovingTabIndex(index: number, activeIndex: number): 0 | -1 {
  const effectiveActive = activeIndex >= 0 ? activeIndex : 0;
  return index === effectiveActive ? 0 : -1;
}

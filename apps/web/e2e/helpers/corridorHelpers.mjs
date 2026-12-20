import { expect } from '@playwright/test';
import { API_BASE_URL } from './testEnv.mjs';

/**
 * Look up a stop by exact display name via the live test API.
 */
export async function findStop(request, { region, mode, q }) {
  const params = new URLSearchParams({ region, q });
  if (mode) params.set('mode', mode);
  const response = await request.get(`${API_BASE_URL}/api/stops?${params}`);
  expect(response.ok()).toBe(true);
  const { stops } = await response.json();
  const stop = stops.find((s) => s.name === q);
  expect(stop).toBeTruthy();
  return stop;
}

/**
 * Pin the depart_at query parameter for a specific origin/destination pair
 * so tests remain deterministic regardless of host weekday/clock.
 */
export async function pinDepartAt(page, fromId, toId, departAt) {
  await page.route('**/api/routes/plan*', async (route) => {
    const url = new URL(route.request().url());
    if (
      url.searchParams.get('from') === String(fromId) &&
      url.searchParams.get('to') === String(toId)
    ) {
      url.searchParams.set('depart_at', departAt);
      await route.continue({ url: url.toString() });
      return;
    }
    await route.continue();
  });
}

/**
 * Wait for the /api/routes/plan response matching a specific origin/destination pair.
 */
export function waitForPlan(page, fromId, toId, departAtIncludes) {
  return page.waitForResponse((response) => {
    const url = new URL(response.url());
    if (url.pathname !== '/api/routes/plan') return false;
    if (url.searchParams.get('from') !== String(fromId)) return false;
    if (url.searchParams.get('to') !== String(toId)) return false;
    if (departAtIncludes && !url.searchParams.get('depart_at')?.includes(departAtIncludes)) {
      return false;
    }
    return true;
  });
}

/**
 * Assert zero horizontal page overflow at the active viewport width.
 */
export async function expectNoPageHorizontalOverflow(page, label) {
  const overflow = await page.evaluate(() => {
    const el = document.scrollingElement;
    return el.scrollWidth - el.clientWidth;
  });
  expect(overflow, `Overflow horizontal pada ${label}: ${overflow}px`).toBe(0);
}

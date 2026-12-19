import { test, expect } from '@playwright/test';
import { API_BASE_URL } from './helpers/testEnv.mjs';

test.describe('Viewport bbox stop loading and independent stop resolution', () => {
  test('fetches bounded bbox stops on initial map load and resolves URL deep-link itinerary outside viewport', async ({ page, request }) => {
    const bboxRequests = [];
    page.on('response', async (res) => {
      const url = new URL(res.url());
      if (url.pathname === '/api/stops' && url.searchParams.has('bbox') && res.ok()) {
        const body = await res.json().catch(() => null);
        if (body) {
          bboxRequests.push({
            bbox: url.searchParams.get('bbox'),
            limit: url.searchParams.get('limit'),
            count: body.count,
            total: body.total_count,
          });
        }
      }
    });

    // Resolve a Sumbar pair via API (far outside default Java/Jabodetabek viewport)
    const stopsRes = await request.get(`${API_BASE_URL}/api/stops?region=sumbar&mode=damri&limit=10`);
    expect(stopsRes.ok()).toBe(true);
    const { stops } = await stopsRes.json();
    const bim = stops.find((s) => s.code === 'DMR-BIM');
    const bkt = stops.find((s) => s.code === 'DMR-BKT');
    expect(bim && bkt).toBeTruthy();

    await page.goto(`/?from=${bim.id}&to=${bkt.id}&at=08:30`);
    await expect(page.getByText('DM-BIM-BKT').first()).toBeVisible({ timeout: 15000 });

    // Confirm route auto-fit (zoom >= 9) triggers bounded viewport bbox stop request (limit=1500)
    await expect.poll(() => bboxRequests.length, { timeout: 10000 }).toBeGreaterThanOrEqual(1);
    expect(bboxRequests[0].limit).toBe('1500');
    expect(bboxRequests[0].count).toBeLessThanOrEqual(1500);
    expect(bboxRequests[0].count).toBeLessThan(3661);
  });
});

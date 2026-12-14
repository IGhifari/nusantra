import { test, expect } from '@playwright/test';

const INITIAL_STOPS = {
  count: 2,
  stops: [
    {
      id: 1,
      code: 'B09',
      name: 'Manggarai',
      mode: 'krl',
      region_code: 'jabodetabek',
      latitude: -6.2099,
      longitude: 106.8502,
      live_status: null,
    },
    {
      id: 2,
      code: 'B26',
      name: 'Bogor',
      mode: 'krl',
      region_code: 'jabodetabek',
      latitude: -6.5956,
      longitude: 106.7905,
      live_status: null,
    },
  ],
};

test.describe('Phase 14.4: Explore Stop Search Debouncing', () => {
  test.use({ serviceWorkers: 'block' });

  test('rapid typing in Explore search issues one debounced API request and clearing restores full list', async ({
    page,
  }) => {
    const searchQueries = [];

    await page.route(/\/api\/stops\?/, async (route) => {
      const url = new URL(route.request().url());
      const q = url.searchParams.get('q') || '';
      if (q) {
        searchQueries.push(q);
        const filtered = INITIAL_STOPS.stops.filter((s) =>
          s.name.toLowerCase().includes(q.toLowerCase())
        );
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ count: filtered.length, stops: filtered }),
        });
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(INITIAL_STOPS),
      });
    });

    const initialLoad = page.waitForResponse(
      (res) => /\/api\/stops\?/.test(res.url()) && !res.url().includes('q=')
    );
    await page.goto('/');
    await initialLoad;

    await page.getByRole('tab', { name: /Halte/ }).click();
    const searchInput = page.getByPlaceholder(/Cari stasiun atau halte/i);
    await expect(searchInput).toBeVisible();

    const searchResponse = page.waitForResponse(
      (res) => /\/api\/stops\?/.test(res.url()) && res.url().includes('q=Manggarai')
    );
    await searchInput.pressSequentially('Manggarai', { delay: 15 });
    await searchResponse;

    // 9 keystrokes must NOT produce 9 HTTP requests; debouncing collapses them to 1
    expect(searchQueries).toEqual(['Manggarai']);
    await expect(page.getByText('Manggarai').first()).toBeVisible();

    // Clearing search restores the full list immediately
    const restoreResponse = page.waitForResponse(
      (res) => /\/api\/stops\?/.test(res.url()) && !res.url().includes('q=')
    );
    await searchInput.fill('');
    await restoreResponse;
    await expect(page.getByText('Bogor').first()).toBeVisible();
  });
});

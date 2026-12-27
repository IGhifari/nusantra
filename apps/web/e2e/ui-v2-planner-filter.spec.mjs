import { test, expect } from '@playwright/test';
import { API_BASE_URL, findStopsByHelper } from './helpers/testEnv.mjs';

async function openFiltersIfMobile(page) {
  const toggle = page.getByRole('button', { name: /Filter & Opsi/i });
  if (await toggle.isVisible() && (await toggle.getAttribute('aria-expanded')) === 'false') {
    await toggle.click();
  }
}

test.describe('UI-V2.4 Planner, Grouped Mode Filters & Regional Departure', () => {
  test('grouped transport modes, partial group state, active filter count, reset & zero route calls on filter toggle', async ({
    page,
    isMobile,
  }) => {
    const planRequests = [];
    page.on('request', (req) => {
      if (req.url().includes('/api/routes/plan')) planRequests.push(req.url());
    });

    await page.goto('/');
    const origin = page.getByRole('combobox', { name: 'Stasiun atau halte asal' });
    const destination = page.getByRole('combobox', { name: 'Stasiun atau halte tujuan' });
    const cta = page.getByRole('button', { name: 'Cari Rute Gabungan' });
    await expect(origin).not.toHaveValue('');
    await expect(destination).not.toHaveValue('');
    await expect(cta).toBeVisible();

    // Compact planner reading order: origin -> destination -> CTA, and Cakupan wilayah below CTA
    const orderCheck = await page.evaluate(() => {
      const orig = document.querySelector('input[aria-label="Stasiun atau halte asal"]');
      const dest = document.querySelector('input[aria-label="Stasiun atau halte tujuan"]');
      const submit = document.querySelector('form button[type="submit"]');
      const coverage = document.querySelector('[data-testid="region-coverage"]');
      if (!orig || !dest || !submit || !coverage) return false;
      return (
        Boolean(orig.compareDocumentPosition(dest) & Node.DOCUMENT_POSITION_FOLLOWING) &&
        Boolean(dest.compareDocumentPosition(submit) & Node.DOCUMENT_POSITION_FOLLOWING) &&
        Boolean(submit.compareDocumentPosition(coverage) & Node.DOCUMENT_POSITION_FOLLOWING)
      );
    });
    expect(orderCheck).toBe(true);

    // Swap preserves endpoints
    const origBefore = await origin.inputValue();
    await page.getByRole('button', { name: 'Tukar asal dan tujuan' }).click();
    await expect(origin).not.toHaveValue(origBefore);
    await page.getByRole('button', { name: 'Tukar asal dan tujuan' }).click();
    await expect(origin).toHaveValue(origBefore);

    // Open filters (on mobile) -> verify zero route requests from opening/closing
    await openFiltersIfMobile(page);
    const modeGroup = page.getByRole('group', { name: 'Filter moda transportasi rute' });
    await expect(modeGroup).toBeVisible();

    // Verify all 6 transport families appear dynamically
    for (const family of [
      'Kereta & Komuter',
      'MRT & LRT',
      'BRT & Bus Kota',
      'Pengumpan & Bandara',
      'Bus Antarkota',
      'Feri & Maritim',
    ]) {
      await expect(
        modeGroup.getByRole('checkbox', { name: `Pilih semua moda ${family}` }),
      ).toHaveAttribute('aria-checked', 'true');
    }

    // Deselect 1 mode in MRT & LRT -> partial ('mixed') state + active filter count = 1
    await modeGroup.getByRole('button', { name: 'LRT', exact: true }).click();
    const rapidCheck = modeGroup.getByRole('checkbox', { name: 'Pilih semua moda MRT & LRT' });
    await expect(rapidCheck).toHaveAttribute('aria-checked', 'mixed');
    await expect(page.getByTestId('filter-status-label')).toHaveText('1 filter aktif');

    // Also change sort & avoid disruptions -> 3 filter aktif
    await page.getByRole('radiogroup', { name: 'Urutan alternatif rute' }).getByRole('radio', { name: 'Termurah' }).click();
    await page.getByRole('switch', { name: /Hindari gangguan\/padat/i }).click();
    await expect(page.getByTestId('filter-status-label')).toHaveText('3 filter aktif');

    if (isMobile) {
      // Close via Selesai -> restores focus to trigger and shows active count badge on trigger
      await page.getByRole('button', { name: 'Selesai' }).click();
      const filterTrigger = page.getByRole('button', { name: /Filter & Opsi/i });
      await expect(filterTrigger).toBeFocused();
      await expect(page.getByTestId('active-filter-count')).toHaveText('3 aktif');

      // Reopen and verify exact values persisted without triggering any route request
      await filterTrigger.click();
      await expect(rapidCheck).toHaveAttribute('aria-checked', 'mixed');
      await expect(
        page.getByRole('radiogroup', { name: 'Urutan alternatif rute' }).getByRole('radio', { name: 'Termurah' }),
      ).toHaveAttribute('aria-checked', 'true');

      // Escape closes filter panel and restores focus to trigger
      await page.keyboard.press('Escape');
      await expect(filterTrigger).toBeFocused();
      await expect(filterTrigger).toHaveAttribute('aria-expanded', 'false');
      await filterTrigger.click();
    }

    // Still zero route requests from opening, toggling, and closing filters before submission
    expect(planRequests).toHaveLength(0);

    // Reset filter restores defaults cleanly
    await page.getByRole('button', { name: 'Reset filter' }).click();
    await expect(rapidCheck).toHaveAttribute('aria-checked', 'true');
    await expect(page.getByTestId('filter-status-label')).toHaveText('Pengaturan default');

    // Select deterministic daytime departure (08:00 WIB) after verifying default reset so CI is clock-independent
    const timeGroup = page.getByRole('radiogroup', { name: 'Waktu keberangkatan' });
    await timeGroup.getByRole('radio', { name: 'Pilih jam' }).click();
    const timeInput = page.getByLabel('Jam keberangkatan (WIB)');
    await timeInput.fill('08:00');
    const timeMetrics = await timeInput.evaluate((el) => ({
      clientWidth: el.clientWidth,
      scrollWidth: el.scrollWidth,
    }));
    expect(timeMetrics.clientWidth).toBeGreaterThanOrEqual(120);
    expect(timeMetrics.scrollWidth).toBeLessThanOrEqual(timeMetrics.clientWidth + 1);
    expect(planRequests).toHaveLength(0);

    // Submit once -> fires exactly 1 route request with deterministic 08:00 WIB departure
    if (isMobile) {
      await page.getByRole('button', { name: 'Selesai' }).click();
    }
    const planResPromise = page.waitForResponse(
      (r) => r.url().includes('/api/routes/plan') && r.status() === 200,
    );
    await cta.click();
    const planRes = await planResPromise;
    const submittedDepartAt = new URL(planRes.url()).searchParams.get('depart_at') ?? '';
    expect(submittedDepartAt).toMatch(/(?:^|T)08:00(?::00[+-]\d{2}:\d{2})?$/);
    const planBody = await planRes.json();
    expect(Array.isArray(planBody.routes) && planBody.routes.length > 0).toBe(true);
    await expect(page.locator('#route-results-heading')).toBeVisible();
    expect(planRequests).toHaveLength(1);
  });

  test('scheduled date + time departure in WITA, URL hydration, explicit-offset preservation & next-service retry', async ({
    page,
    request,
  }) => {
    // Pick a WITA pair (Bali / Kalsel) via API
    const stopsRes = await request.get(`${API_BASE_URL}/api/stops?region=kalsel&limit=50`);
    const { stops } = await stopsRes.json();
    expect(stops.length).toBeGreaterThan(1);

    await page.goto(`/?from=${stops[0].id}&to=${stops[1].id}&at=2026-12-27T08:00:00%2B08:00`);
    await openFiltersIfMobile(page);

    // Date and time hydrated from URL with WITA timezone
    await expect(page.getByText('Waktu keberangkatan (WITA)')).toBeVisible();
    await expect(page.getByLabel('Tanggal keberangkatan (WITA)')).toHaveValue('2026-12-27');
    await expect(page.getByLabel('Jam keberangkatan (WITA)')).toHaveValue('08:00');

    // Change scheduled date to 2026-12-28 -> sends full ISO with +08:00 offset
    const datedReq = page.waitForRequest(
      (req) =>
        req.url().includes('/api/routes/plan?') &&
        new URL(req.url()).searchParams.get('depart_at') === '2026-12-28T08:00:00+08:00',
    );
    await page.getByLabel('Tanggal keberangkatan (WITA)').fill('2026-12-28');
    await datedReq;

    // Next-service retry on after-hours Jabodetabek journey preserves favorites/snapshots
    const { bogor, bundaranHi } = await findStopsByHelper(request);
    await page.goto(`/?from=${bogor.id}&to=${bundaranHi.id}&at=02:00`);
    const retryBtn = page.getByRole('button', { name: /Coba jam/i }).first();
    await expect(retryBtn).toBeVisible();
    await retryBtn.click();
    await expect(page.locator('#route-results-heading')).toBeVisible();
  });

  test('320x568 compact mobile reachability: CTA fully visible without document scroll and zero overflow', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await page.goto('/');
    await expect(page.getByRole('combobox', { name: 'Stasiun atau halte asal' })).not.toHaveValue('');

    const cta = page.getByRole('button', { name: 'Cari Rute Gabungan' });
    await expect(cta).toBeVisible();
    const box = await cta.boundingBox();
    const navBox = await page.getByRole('navigation', { name: 'Navigasi utama' }).boundingBox();
    expect(box).not.toBeNull();
    expect(navBox).not.toBeNull();
    expect(box.y + box.height).toBeLessThanOrEqual(navBox.y + 1);
    expect(box.height).toBeGreaterThanOrEqual(44);

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });
});

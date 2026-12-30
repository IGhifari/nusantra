import { test, expect } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { API_BASE_URL, resetTestCommunityData } from './helpers/testEnv.mjs';

async function openPlannerOptions(page) {
  if (page.viewportSize().width < 1024) {
    const toggle = page.getByRole('button', { name: /Filter & Opsi/ });
    if ((await toggle.getAttribute('aria-expanded')) !== 'true') {
      await toggle.click();
    }
  }
}

async function selectDeterministicDepartureTime(page, timeHHMM = '08:00') {
  const isMobileViewport = page.viewportSize().width < 1024;
  await openPlannerOptions(page);
  const timeGroup = page.getByRole('radiogroup', { name: 'Waktu keberangkatan' });
  await timeGroup.getByRole('radio', { name: 'Pilih jam' }).click();
  await page.getByLabel('Jam keberangkatan (WIB)').fill(timeHHMM);
  if (isMobileViewport) {
    const toggle = page.getByRole('button', { name: /Filter & Opsi/ });
    if ((await toggle.getAttribute('aria-expanded')) === 'true') {
      await toggle.click();
    }
  }
}

test.describe('UI-V2.3 App Shell, Floating Panel & Mobile Bottom Sheet', () => {
  test.beforeEach(async () => {
    await resetTestCommunityData();
  });

  test.afterEach(async () => {
    await resetTestCommunityData();
  });

  test('shell layout, single map instance, 3 mobile sheet states, input preservation & zero extra network requests', async ({
    page,
    isMobile,
  }) => {
    const routePlanCalls = [];
    const nationalStopCalls = [];
    page.on('request', (req) => {
      const url = req.url();
      if (url.includes('/api/routes/plan')) routePlanCalls.push(url);
      if (url.includes('/api/stops') && !url.includes('bbox=') && !url.includes('q=') && !url.includes('lat=')) {
        nationalStopCalls.push(url);
      }
    });

    await page.goto('/');
    const origin = page.getByRole('combobox', { name: 'Stasiun atau halte asal' });
    const destination = page.getByRole('combobox', { name: 'Stasiun atau halte tujuan' });
    const cta = page.getByRole('button', { name: 'Cari Rute Gabungan' });
    await expect(origin).not.toHaveValue('');
    await expect(destination).not.toHaveValue('');
    await expect(cta).toBeVisible();

    // Exactly one Leaflet map instance (no duplicated mobile/desktop app trees)
    await expect(page.locator('.leaflet-container')).toHaveCount(1);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);

    // UI-04 reading order: origin -> destination -> filters -> primary CTA, zero duplicate submits
    await expect(page.locator('form button[type="submit"]')).toHaveCount(1);
    const orderOk = await page.evaluate(() => {
      const orig = document.querySelector('input[aria-label="Stasiun atau halte asal"]');
      const dest = document.querySelector('input[aria-label="Stasiun atau halte tujuan"]');
      const submit = document.querySelector('form button[type="submit"]');
      if (!orig || !dest || !submit) return false;
      return (
        Boolean(orig.compareDocumentPosition(dest) & Node.DOCUMENT_POSITION_FOLLOWING) &&
        Boolean(dest.compareDocumentPosition(submit) & Node.DOCUMENT_POSITION_FOLLOWING)
      );
    });
    expect(orderOk).toBe(true);

    if (!isMobile) {
      // Desktop floating wordmark, vertical rail, floating panel width ~380-420px, default CTA in viewport
      await expect(page.getByRole('button', { name: 'Nusantra', exact: true })).toBeVisible();
      const panelBox = await page.locator('main#main-content').boundingBox();
      expect(panelBox.width).toBeGreaterThanOrEqual(376);
      expect(panelBox.width).toBeLessThanOrEqual(420);
      const ctaBox = await cta.boundingBox();
      expect(ctaBox.y + ctaBox.height).toBeLessThanOrEqual(page.viewportSize().height);
    }

    // Select deterministic daytime departure (08:00 WIB) before recording baselines so CI stays clock-independent
    await selectDeterministicDepartureTime(page, '08:00');
    await expect(cta).toBeEnabled();

    // Record baseline counts after initial load and time selection settle
    const baselinePlanCount = routePlanCalls.length;
    const baselineNationalStopCount = nationalStopCalls.length;

    // Modify origin text via Swap so we verify planner state survives sheet transitions
    const initialOriginVal = await origin.inputValue();
    await page.getByRole('button', { name: 'Tukar asal dan tujuan' }).click();
    await expect(origin).not.toHaveValue(initialOriginVal);
    const swappedOriginVal = await origin.inputValue();

    if (isMobile) {
      const mainSheet = page.locator('main#main-content');
      await expect(mainSheet).toHaveAttribute('data-sheet-state', 'half');

      // Half -> Full via explicit keyboard-accessible control
      const expandFull = page.getByRole('button', { name: 'Perluas panel ke layar penuh' });
      await expect(expandFull).toBeVisible();
      const expandBox = await expandFull.boundingBox();
      expect(expandBox.width).toBeGreaterThanOrEqual(43.5);
      expect(expandBox.height).toBeGreaterThanOrEqual(43.5);
      await expandFull.focus();
      await page.keyboard.press('Enter');
      await expect(mainSheet).toHaveAttribute('data-sheet-state', 'full');

      // Full -> Half via Escape key (without focus trap)
      await page.keyboard.press('Escape');
      await expect(mainSheet).toHaveAttribute('data-sheet-state', 'half');

      // Half -> Peek via collapse button
      const collapsePeek = page.getByRole('button', { name: 'Perkecil panel ke tampilan peta' });
      await collapsePeek.click();
      await expect(mainSheet).toHaveAttribute('data-sheet-state', 'peek');

      // Map remains visible and unremounted in peek
      await expect(page.locator('.leaflet-container')).toHaveCount(1);
      const peekOpen = page.getByRole('button', { name: 'Perluas panel perjalanan' });
      await expect(peekOpen).toBeVisible();
      await peekOpen.click();
      await expect(mainSheet).toHaveAttribute('data-sheet-state', 'half');

      // Swapped planner origin value survived peek -> half -> full transitions
      await expect(origin).toHaveValue(swappedOriginVal);

      // No duplicate mobile location buttons with identical actions
      await expect(page.getByRole('button', { name: /Lokasi saya — cari/i })).toBeHidden();
    }

    // Layout-only interactions triggered zero extra route API or national stop fetches
    expect(routePlanCalls.length).toBe(baselinePlanCount);
    expect(nationalStopCalls.length).toBe(baselineNationalStopCount);

    // Submitting primary CTA fires exactly 1 route plan request with deterministic 08:00 WIB departure
    const planResPromise = page.waitForResponse(
      (res) => res.url().includes('/api/routes/plan') && res.status() === 200
    );
    await cta.click();
    const planRes = await planResPromise;
    const submittedDepartAt = new URL(planRes.url()).searchParams.get('depart_at') ?? '';
    expect(submittedDepartAt).toMatch(/(?:^|T)08:00(?::00[+-]\d{2}:\d{2})?$/);
    const planBody = await planRes.json();
    expect(Array.isArray(planBody.routes) && planBody.routes.length > 0).toBe(true);

    await expect(page.locator('#route-results-heading')).toBeVisible();
    await expect(page.getByRole('button', { name: /Detail perjalanan/i })).toBeVisible();
    expect(routePlanCalls.length).toBe(baselinePlanCount + 1);
  });

  test('navigation destinations (Rute, Jelajah, Tersimpan, Setelan), saved journeys, theme persistence & offline banner', async ({
    page,
    context,
  }) => {
    await page.goto('/');
    const nav = page.getByRole('navigation', { name: 'Navigasi utama' });
    await expect(nav).toBeVisible();

    const navRute = nav.getByRole('button', { name: 'Rute' });
    const navJelajah = nav.getByRole('button', { name: /^Jelajah/ });
    const navTersimpan = nav.getByRole('button', { name: /^Tersimpan/ });
    const navSetelan = nav.getByRole('button', { name: 'Setelan' });

    await expect(navRute).toHaveAttribute('aria-current', 'page');

    // Plan and save a route at deterministic 08:00 WIB so Tersimpan shows real stored favorite regardless of CI clock
    await expect(page.getByRole('combobox', { name: 'Stasiun atau halte asal' })).not.toHaveValue('');
    await selectDeterministicDepartureTime(page, '08:00');
    const navPlanResPromise = page.waitForResponse(
      (res) => res.url().includes('/api/routes/plan') && res.status() === 200
    );
    await page.getByRole('button', { name: 'Cari Rute Gabungan' }).click();
    const navPlanRes = await navPlanResPromise;
    const navDepartAt = new URL(navPlanRes.url()).searchParams.get('depart_at') ?? '';
    expect(navDepartAt).toMatch(/(?:^|T)08:00(?::00[+-]\d{2}:\d{2})?$/);
    const navPlanBody = await navPlanRes.json();
    expect(Array.isArray(navPlanBody.routes) && navPlanBody.routes.length > 0).toBe(true);
    await expect(page.locator('#route-results-heading')).toBeVisible();
    await page.getByRole('button', { name: 'Simpan ke rute favorit' }).click();

    // Navigate to Tersimpan
    await navTersimpan.click();
    await expect(navTersimpan).toHaveAttribute('aria-current', 'page');
    await expect(page.getByRole('heading', { name: 'Tersimpan' })).toBeVisible();
    await expect(page.getByRole('button', { name: /Rute tersimpan/i }).first()).toBeVisible();

    // Navigate to Setelan -> verify ThemeToggle, /tentang, /admin & reported stops shortcut
    await navSetelan.click();
    await expect(navSetelan).toHaveAttribute('aria-current', 'page');
    await expect(page.getByRole('heading', { name: 'Setelan' })).toBeVisible();
    const main = page.locator('main#main-content');
    const themeGroup = main.getByRole('group', { name: 'Pilih tema tampilan' });
    await expect(themeGroup).toBeVisible();
    await expect(main.getByRole('link', { name: /Tentang dan Data/i })).toHaveAttribute('href', '/tentang');
    await expect(main.getByRole('link', { name: /Panel Moderasi Admin/i })).toHaveAttribute('href', '/admin');

    // Switch to dark theme and confirm persistence across reload
    await themeGroup.getByRole('button', { name: 'Gelap' }).click();
    await expect(page.locator('html')).toHaveClass(/dark/);

    // Navigate to Jelajah via Setelan reported-stops shortcut or nav
    await navJelajah.click();
    await expect(navJelajah).toHaveAttribute('aria-current', 'page');
    await expect(page.getByRole('heading', { name: 'Stasiun & Halte' })).toBeVisible();
    await expect(page.getByRole('tab', { name: /Halte/i })).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByPlaceholder(/Cari stasiun atau halte/i)).toBeVisible();

    // Map zoom control remains clickable and does not remount map
    await page.getByRole('button', { name: 'Perbesar peta' }).click();
    await expect(page.locator('.leaflet-container')).toHaveCount(1);

    // Offline banner renders cleanly inside shell
    await context.setOffline(true);
    await expect(
      page.getByRole('status').filter({ hasText: /Tidak ada koneksi internet|Mode offline/i }).first()
    ).toBeVisible();
    await context.setOffline(false);

    // Theme persists after reload
    await page.reload();
    await expect(page.locator('html')).toHaveClass(/dark/);
  });

  test('deep-link restoration, ReportSheet focus restoration & disruption alert without focus stealing', async ({
    page,
    request,
  }) => {
    const stopsRes = await request.get(`${API_BASE_URL}/api/stops?q=Manggarai&regions=all`);
    const stopsData = await stopsRes.json();
    const manggarai = stopsData.stops.find((s) => /Manggarai/i.test(s.name));
    const bogorRes = await request.get(`${API_BASE_URL}/api/stops?q=Bogor&regions=all`);
    const bogor = (await bogorRes.json()).stops.find((s) => /^Bogor$/i.test(s.name));
    expect(manggarai && bogor).toBeTruthy();

    await page.goto(`/?from=${bogor.id}&to=${manggarai.id}&at=08:00`);
    await expect(page.locator('#route-results-heading')).toBeVisible();

    // Open ReportSheet from a leg button, press Escape, verify focus restores to trigger button
    const reportBtn = page.getByRole('button', { name: `Lapor kondisi di ${bogor.name}`, exact: true });
    await reportBtn.scrollIntoViewIfNeeded();
    await reportBtn.click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(reportBtn).toBeFocused();

    // Focus origin combobox, emit a live disruption on the active route, confirm alert does NOT steal focus
    const origin = page.getByRole('combobox', { name: 'Stasiun atau halte asal' });
    await origin.focus();
    await expect(origin).toBeFocused();

    const postRes = await request.post(`${API_BASE_URL}/api/reports`, {
      headers: { 'X-Device-Id': randomUUID() },
      data: {
        stop_id: manggarai.id,
        category: 'disruption',
        severity: 'jalur_terganggu',
        note: 'Uji alert non-steal focus app shell',
      },
    });
    expect(postRes.status()).toBe(201);

    await expect(page.getByText(new RegExp(`TERGANGGU di ${manggarai.name}`, 'i'))).toBeVisible({ timeout: 8000 });
    await expect(origin).toBeFocused();
  });
});

import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { resetTestCommunityData } from './helpers/testEnv.mjs';

async function setTheme(page, mode) {
  await page.evaluate((nextMode) => {
    localStorage.setItem('tc_theme', nextMode);
    document.documentElement.classList.toggle('dark', nextMode === 'dark');
    document.documentElement.dataset.themeMode = nextMode;
  }, mode);
}

async function expectNoSeriousA11yViolations(page, label) {
  await page
    .waitForFunction(
      () =>
        !document.querySelector('.leaflet-zoom-anim') &&
        [...document.querySelectorAll('.leaflet-marker-icon')].every(
          (el) => Number(getComputedStyle(el).opacity) >= 0.99
        ),
      { timeout: 3000 }
    )
    .catch(() => {});

  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa'])
    .exclude('.leaflet-tile-pane')
    .analyze();

  const serious = results.violations.filter(
    (v) => v.impact === 'serious' || v.impact === 'critical'
  );

  const details = serious
    .map((v) => `[${v.impact}] ${v.id}: ${v.help} (${v.nodes.map((n) => n.html).join(' | ')})`)
    .join('\n');

  expect(serious, `Pelanggaran a11y pada ${label}:\n${details}`).toEqual([]);
}

test.describe('StopAutocomplete Server-Side Search, Anti Race-Condition, Offline Fallback, dan WCAG', () => {
  test.beforeEach(async () => {
    await resetTestCommunityData();
  });

  test('memicu query server-side ter-debounce (?q=&regions=&limit=25) saat >= 2 karakter, mendukung pencarian kode stasiun, dan keyboard selection', async ({
    page,
  }) => {
    const searchUrls = [];
    page.on('request', (req) => {
      const url = req.url();
      if (url.includes('/api/stops') && url.includes('q=')) {
        searchUrls.push(url);
      }
    });

    await page.goto('/');
    const originInput = page.getByRole('combobox', { name: 'Stasiun atau halte asal' });
    await expect(originInput).toBeVisible();
    await expect(page.getByRole('tab', { name: /Halte \(\d+\)/ })).toBeVisible();
    await expect(page.getByRole('tab', { name: /Halte \(\d+\)/ })).toBeVisible();

    // 1 karakter tidak memicu pencarian server-side
    await originInput.focus();
    await originInput.fill('P');
    await page.waitForTimeout(300);
    expect(searchUrls.length).toBe(0);

    // >= 2 karakter memicu GET /api/stops?q=Padalarang&limit=25&regions=jabodetabek,bandung_raya
    const searchRespPromise = page.waitForResponse(
      (res) =>
        res.url().includes('/api/stops') &&
        res.url().includes('q=Padalarang') &&
        res.url().includes('limit=25') &&
        res.status() === 200
    );
    await originInput.fill('Padalarang');
    const searchResp = await searchRespPromise;
    const reqUrl = new URL(searchResp.url());
    expect(reqUrl.searchParams.get('q')).toBe('Padalarang');
    expect(reqUrl.searchParams.get('limit')).toBe('25');
    expect(reqUrl.searchParams.get('regions')).toBe(
      'jabodetabek,bandung_raya,semarang_raya,diy_solo,surabaya_raya,bali,sumbagsel,sumbar,riau,sumut,aceh,kalbar,kalteng,kaltim,kalsel,sulsel,sulut,sulteng,sultra,lombok,sumbawa,kaltara,jambi,timor,malut,maluku,sorong,cenderawasih'
    );

    const listbox = page.getByRole('listbox', { name: /Stasiun atau halte asal/i });
    await expect(listbox).toBeVisible();
    await expect(listbox.getByRole('option').first()).toContainText(/Padalarang/i);

    // Pilih opsi pertama via keyboard Enter
    await page.keyboard.press('Enter');
    await expect(originInput).toHaveAttribute('aria-expanded', 'false');
    await expect(originInput).toHaveValue(/Padalarang/i);

    // Pencarian kode stasiun (BD -> Bandung)
    const codeRespPromise = page.waitForResponse(
      (res) =>
        res.url().includes('/api/stops') &&
        res.url().includes('q=BD') &&
        res.url().includes('limit=25') &&
        res.status() === 200
    );
    const destInput = page.getByRole('combobox', { name: 'Stasiun atau halte tujuan' });
    await destInput.focus();
    await destInput.fill('BD');
    await codeRespPromise;

    const destListbox = page.getByRole('listbox', { name: /Stasiun atau halte tujuan/i });
    await expect(destListbox.getByRole('option').first()).toContainText(/Bandung/i);
    await expect(destListbox.getByRole('option').first()).toContainText('BD');
    await page.keyboard.press('Escape');
    await expect(destInput).toHaveAttribute('aria-expanded', 'false');
  });

  test('anti race-condition: respons pencarian lama yang lambat tidak pernah menimpa ketikan terbaru', async ({
    page,
  }) => {
    let slowStarted = false;
    await page.route('**/api/stops**', async (route) => {
      const url = new URL(route.request().url());
      const q = url.searchParams.get('q');
      if (q === 'Manggarai') {
        slowStarted = true;
        await new Promise((resolve) => setTimeout(resolve, 450));
        await route.fulfill({
          status: 200,
          headers: { 'access-control-allow-origin': '*' },
          contentType: 'application/json',
          body: JSON.stringify({
            count: 1,
            stops: [
              {
                id: 999901,
                code: 'STALE',
                name: 'Stasiun Lama Manggarai',
                mode: 'krl',
                region_code: 'jabodetabek',
              },
            ],
          }),
        });
        return;
      }
      if (q === 'Depok') {
        await route.fulfill({
          status: 200,
          headers: { 'access-control-allow-origin': '*' },
          contentType: 'application/json',
          body: JSON.stringify({
            count: 1,
            stops: [
              {
                id: 999902,
                code: 'FRESH',
                name: 'Stasiun Baru Depok Server',
                mode: 'krl',
                region_code: 'jabodetabek',
              },
            ],
          }),
        });
        return;
      }
      await route.continue();
    });

    await page.goto('/');
    const originInput = page.getByRole('combobox', { name: 'Stasiun atau halte asal' });
    await expect(originInput).toBeVisible();
    await expect(page.getByRole('tab', { name: /Halte \(\d+\)/ })).toBeVisible();

    await originInput.focus();
    await originInput.fill('Manggarai');
    // Tunggu debounce (200ms) agar request lambat pertama benar-benar terkirim
    await expect.poll(() => slowStarted, { timeout: 2000 }).toBe(true);

    // Ganti ketikan ke 'Depok' sebelum request pertama selesai
    await originInput.fill('Depok');
    const listbox = page.getByRole('listbox', { name: /Stasiun atau halte asal/i });
    await expect(listbox).toContainText('Stasiun Baru Depok Server');

    // Tunggu lebih lama dari delay request lama (450ms) untuk memastikan hasil lama tidak menimpa
    await page.waitForTimeout(550);
    await expect(listbox).toContainText('Stasiun Baru Depok Server');
    await expect(listbox).not.toContainText('Stasiun Lama Manggarai');
  });

  test('offline-safe: fallback mulus ke cache lokal saat server 500 maupun saat offline tanpa error UI', async ({
    page,
    context,
  }) => {
    await page.goto('/');
    await expect(page.getByRole('tab', { name: /Halte \(\d+\)/ })).toBeVisible();

    // 1. Simulasi error 500 khusus request pencarian ?q=
    await page.route('**/api/stops**', async (route) => {
      const url = new URL(route.request().url());
      if (url.searchParams.has('q')) {
        await route.fulfill({
          status: 500,
          headers: { 'access-control-allow-origin': '*' },
          contentType: 'application/json',
          body: JSON.stringify({ error: 'Search temporarily unavailable' }),
        });
        return;
      }
      await route.continue();
    });

    const originInput = page.getByRole('combobox', { name: 'Stasiun atau halte asal' });
    await originInput.focus();
    await originInput.fill('Bogor');
    await page.waitForTimeout(350);

    const originListbox = page.getByRole('listbox', { name: /Stasiun atau halte asal/i });
    await expect(originListbox).toContainText('Bogor');
    await expect(page.locator('main')).not.toContainText(/Search temporarily unavailable|Gagal memuat/i);
    await originListbox.getByRole('option').filter({ hasText: /Bogor/i }).first().click();
    await expect(originInput).toHaveValue(/Bogor/i);

    // 2. Mode offline penuh -> autocomplete tetap bekerja dari cache lokal
    await context.setOffline(true);
    await page.evaluate(() => window.dispatchEvent(new Event('offline')));

    const destInput = page.getByRole('combobox', { name: 'Stasiun atau halte tujuan' });
    await destInput.focus();
    await destInput.fill('Bundaran HI');
    await page.waitForTimeout(300);

    const destListbox = page.getByRole('listbox', { name: /Stasiun atau halte tujuan/i });
    await expect(destListbox).toBeVisible();
    await expect(destListbox).toContainText(/Bundaran HI/i);
    await destListbox.getByRole('option').filter({ hasText: /Bundaran HI/i }).first().click();
    await expect(destInput).toHaveValue(/Bundaran HI/i);

    await context.setOffline(false);
  });

  test('mencari stasiun Batara Kresna dengan kode dari jaringan Jawa', async ({ page }) => {
    await page.goto('/');
    const origin = page.getByRole('combobox', { name: 'Stasiun atau halte asal' });
    await origin.fill('WNG');
    const listbox = page.getByRole('listbox', { name: /Stasiun atau halte asal/i });
    const station = listbox.getByRole('option', { name: /Wonogiri/i });
    await expect(station).toContainText('KA Lokal');
    await expect(station).toContainText('Yogyakarta–Solo');
    await station.click();
    await expect(origin).toHaveValue(/Wonogiri/);
  });

  test('mencari Cirebon Prujakan untuk rute KA Ekonomi PSO', async ({ page }) => {
    await page.goto('/');
    const origin = page.getByRole('combobox', { name: 'Stasiun atau halte asal' });
    await origin.fill('CNP');
    const listbox = page.getByRole('listbox', { name: /Stasiun atau halte asal/i });
    const station = listbox.getByRole('option', { name: /Cirebon Prujakan/i });
    await expect(station).toContainText('KA Lokal');
    await station.click();
    await expect(origin).toHaveValue(/Cirebon Prujakan/);
  });

  test('mencari tiga stasiun OSM cabang Cilacap untuk KA Purwojaya', async ({ page }) => {
    await page.goto('/');
    const origin = page.getByRole('combobox', { name: 'Stasiun atau halte asal' });
    const listbox = page.getByRole('listbox', { name: /Stasiun atau halte asal/i });
    for (const name of ['Cilacap', 'Gumilir', 'Kasugihan']) {
      await origin.fill(name);
      await expect(listbox.getByRole('option', { name: new RegExp(name, 'i') }).first()).toContainText('KA Lokal');
    }
  });

  for (const theme of ['light', 'dark']) {
    test(`audit Axe WCAG 2A/2AA saat dropdown StopAutocomplete server-side terbuka (tema ${theme})`, async ({
      page,
    }) => {
      await page.addInitScript((nextMode) => {
        localStorage.setItem('tc_theme', nextMode);
      }, theme);

      await page.goto('/');
      await setTheme(page, theme);
      await expect(page.getByRole('tab', { name: /Halte \(\d+\)/ })).toBeVisible();

      const respPromise = page.waitForResponse(
        (res) =>
          res.url().includes('/api/stops') &&
          new URL(res.url()).searchParams.get('q') === 'Dukuh Menanggal' &&
          res.status() === 200
      );
      const originInput = page.getByRole('combobox', { name: 'Stasiun atau halte asal' });
      await originInput.focus();
      await originInput.fill('Dukuh Menanggal');
      await respPromise;

      await expect(originInput).toHaveAttribute('aria-expanded', 'true');
      const listbox = page.getByRole('listbox', { name: /Stasiun atau halte asal/i });
      await expect(listbox).toContainText('Dukuh Menanggal');
      await expect(listbox).toContainText('Surabaya Raya');
      await expect(listbox.getByRole('option', { name: /Suroboyo Bus/i })).toBeVisible();
      await expect(listbox.getByRole('option', { name: /Trans Jatim/i })).toBeVisible();

      await expectNoSeriousA11yViolations(page, `StopAutocomplete untuk bus Surabaya (${theme})`);
    });
  }
});

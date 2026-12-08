import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { API_BASE_URL, resetTestCommunityData } from './helpers/testEnv.mjs';

const JAVA_REGION_CODES = ['jabodetabek', 'bandung_raya', 'semarang_raya', 'diy_solo', 'surabaya_raya'];
const UNIFIED_REGIONS_PARAM = JAVA_REGION_CODES.join(',');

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
        !document.querySelector('.leaflet-cluster-anim') &&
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

async function expectNoPageHorizontalOverflow(page, label) {
  const overflow = await page.evaluate(() => {
    const el = document.scrollingElement;
    return el.scrollWidth - el.clientWidth;
  });
  expect(overflow, `Overflow horizontal pada ${label}: ${overflow}px`).toBeLessThanOrEqual(1);
}

async function fetchUnifiedStopCount(request) {
  const res = await request.get(
    `${API_BASE_URL}/api/stops?regions=${UNIFIED_REGIONS_PARAM}&limit=5000`
  );
  expect(res.ok()).toBe(true);
  const json = await res.json();
  return json.count;
}

test.describe('Jaringan terpadu Pulau Jawa tanpa RegionSwitcher', () => {
  test.beforeEach(async () => {
    await resetTestCommunityData();
  });

  test('tanpa pemilih wilayah: 5 wilayah digabung, filter moda 18 tombol, dan URL ?region= lama dibersihkan', async ({
    page,
    request,
  }) => {
    const totalStops = await fetchUnifiedStopCount(request);
    await page.goto('/');

    await expect(page.getByRole('group', { name: 'Pilih wilayah layanan' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /Jabodetabek – Jawa Barat/ })).toHaveCount(0);
    await expect(page).not.toHaveURL(/[?&]region=/);
    await expect(
      page.getByRole('tab', { name: new RegExp(`Halte \\(${totalStops}\\)`) })
    ).toBeVisible();

    const routeModeGroup = page.getByRole('group', { name: 'Filter moda transportasi rute' });
    await expect(routeModeGroup.getByRole('button')).toHaveCount(18);
    for (const label of ['KRL', 'TJ', 'Whoosh', 'Trans Semarang', 'Trans Banyumas', 'Batik Solo', 'KA YIA', 'KA Lokal']) {
      await expect(routeModeGroup.getByRole('button', { name: label, exact: true })).toBeVisible();
    }

    await page.getByRole('tab', { name: /Halte \(\d+\)/ }).click();
    const exploreModeGroup = page.getByRole('group', { name: 'Filter moda dan laporan' });
    await expect(exploreModeGroup.getByRole('button', { name: 'Trans Jateng' })).toBeVisible();
    await expect(exploreModeGroup.getByRole('button', { name: 'Trans Banyumas' })).toBeVisible();

    await page.goto('/?region=bandung_raya');
    await expect(page).not.toHaveURL(/[?&]region=/);
    await expect(page.getByRole('tab', { name: /Halte \(\d+\)/ })).toBeVisible();
  });

  test('ExplorePanel menampilkan 40 perhentian pertama dan tombol "Muat lebih banyak" menambah daftar', async ({
    page,
    request,
  }) => {
    const totalStops = await fetchUnifiedStopCount(request);
    expect(totalStops).toBeGreaterThan(80);

    await page.goto('/');
    await page.getByRole('tab', { name: /Halte \(\d+\)/ }).click();

    const listItems = page.locator('main ul > li');
    await expect(listItems).toHaveCount(40);

    const loadMore = page.getByRole('button', { name: /Muat lebih banyak/ });
    await expect(loadMore).toBeVisible();
    await loadMore.click();
    await expect(listItems).toHaveCount(80);
  });

  test('pencarian lintas Jawa menemukan perhentian dari beberapa wilayah dalam satu jaringan', async ({
    page,
  }) => {
    await page.goto('/');
    await page.getByRole('tab', { name: /Halte \(\d+\)/ }).click();

    const search = page.getByPlaceholder(/Cari stasiun atau halte/i);
    await search.fill('Padalarang');
    await expect(page.locator('main')).toContainText('Padalarang');

    await search.fill('Tawang');
    await expect(page.locator('main')).toContainText('Tawang');
  });

  test('rute lintas Jawa Manggarai -> Semarang Tawang ditemukan tanpa berpindah wilayah', async ({
    page,
  }) => {
    await page.goto('/');

    const originInput = page.getByRole('combobox', { name: 'Stasiun atau halte asal' });
    await originInput.click();
    await originInput.fill('Manggarai');
    const originOption = page
      .getByRole('listbox', { name: /Stasiun atau halte asal/i })
      .getByRole('option')
      .filter({ hasText: /Manggarai/i })
      .first();
    await expect(originOption).toBeVisible();
    await originOption.click();

    const destInput = page.getByRole('combobox', { name: 'Stasiun atau halte tujuan' });
    await destInput.click();
    await destInput.fill('Semarang Tawang');
    const destOption = page
      .getByRole('listbox', { name: /Stasiun atau halte tujuan/i })
      .getByRole('option')
      .filter({ hasText: /Semarang Tawang/i })
      .first();
    await expect(destOption).toBeVisible();
    await destOption.click();

    const timeGroup = page.getByRole('radiogroup', { name: 'Waktu keberangkatan' });
    await timeGroup.getByRole('radio', { name: 'Pilih jam' }).click();
    await page.getByLabel('Jam keberangkatan (WIB)').fill('08:00');

    await page.getByRole('button', { name: 'Cari Rute Gabungan' }).click();
    await expect(page.getByText(/\d+ alternatif ditemukan/)).toBeVisible();
    await expect(page.locator('main')).toContainText('Semarang Tawang');
  });

  test('tidak ada overflow horizontal halaman pada tab Rute maupun Halte', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('combobox', { name: 'Stasiun atau halte asal' })).toBeVisible();
    await expectNoPageHorizontalOverflow(page, 'tab Rute');

    await page.getByRole('tab', { name: /Halte \(\d+\)/ }).click();
    await expect(page.getByPlaceholder(/Cari stasiun atau halte/i)).toBeVisible();
    await expectNoPageHorizontalOverflow(page, 'tab Halte');
  });

  for (const theme of ['light', 'dark']) {
    test(`audit Axe WCAG 2A/2AA jaringan terpadu (tema ${theme})`, async ({ page }) => {
      await page.goto('/');
      await setTheme(page, theme);
      await page.getByRole('tab', { name: /Halte \(\d+\)/ }).click();
      await expect(page.getByPlaceholder(/Cari stasiun atau halte/i)).toBeVisible();
      await expectNoSeriousA11yViolations(page, `jaringan terpadu ${theme}`);
    });
  }
});

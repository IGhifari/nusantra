import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {
  API_BASE_URL,
  findStopsByHelper,
  resetTestCommunityData,
} from './helpers/testEnv.mjs';

async function setTheme(page, mode) {
  await page.evaluate((nextMode) => {
    localStorage.setItem('tc_theme', nextMode);
    document.documentElement.classList.toggle('dark', nextMode === 'dark');
    document.documentElement.dataset.themeMode = nextMode;
  }, mode);
}

async function expectNoSeriousA11yViolations(page, label) {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa'])
    .exclude('.leaflet-tile-pane')
    .analyze();

  const serious = results.violations.filter(
    (v) => v.impact === 'serious' || v.impact === 'critical'
  );

  expect(
    serious,
    `Pelanggaran aksesibilitas serious/critical pada ${label}: ${JSON.stringify(
      serious.map((v) => ({ id: v.id, impact: v.impact, help: v.help, nodes: v.nodes.length })),
      null,
      2
    )}`
  ).toEqual([]);
}

async function findLoopStopsAndSeedManggarai(request) {
  const { stops, manggarai } = await findStopsByHelper(request);
  const tanahAbang = stops.find((s) => s.code === 'C10' && s.mode === 'krl');
  const jatinegara = stops.find((s) => s.code === 'C15' && s.mode === 'krl');
  expect(tanahAbang).toBeTruthy();
  expect(jatinegara).toBeTruthy();
  expect(manggarai).toBeTruthy();

  const seedRes = await request.post(`${API_BASE_URL}/api/reports`, {
    headers: { 'X-Device-Id': '77777777-7777-4777-8777-777777777777' },
    data: {
      stop_id: manggarai.id,
      category: 'disruption',
      severity: 'jalur_terganggu',
      note: 'Gangguan wesel uji E2E congestion-aware routing',
    },
  });
  expect(seedRes.ok()).toBe(true);

  return { tanahAbang, jatinegara, manggarai };
}

test.describe('Congestion-Aware Routing (Hindari gangguan/padat)', () => {
  test.beforeEach(async () => {
    await resetTestCommunityData();
  });

  test('desktop: toggle Hindari gangguan/padat menyinkronkan URL, memanggil API, dan menampilkan info stasiun yang dihindari', async ({
    page,
    request,
  }) => {
    const { tanahAbang, jatinegara, manggarai } = await findLoopStopsAndSeedManggarai(request);

    await page.goto(
      `/?from=${tanahAbang.id}&to=${jatinegara.id}&modes=krl&at=08:00`
    );
    await expect(page.getByText(/\d+ alternatif ditemukan/)).toBeVisible();

    const toggle = page.getByRole('switch', { name: /Hindari gangguan\/padat/i });
    await expect(toggle).toBeVisible();
    await expect(toggle).toHaveAttribute('aria-checked', 'false');
    await expect(page.getByTestId('disruption-avoidance-banner')).toHaveCount(0);

    // Aktifkan toggle dan pantau pemanggilan API &avoid_disruptions=true
    const [planReq] = await Promise.all([
      page.waitForRequest(
        (req) =>
          req.url().includes('/api/routes/plan') &&
          req.url().includes('avoid_disruptions=true')
      ),
      toggle.click(),
    ]);

    expect(planReq.url()).toContain('avoid_disruptions=true');
    await expect(toggle).toHaveAttribute('aria-checked', 'true');
    await expect(page).toHaveURL(/avoid_disruptions=1/);

    const banner = page.getByTestId('disruption-avoidance-banner');
    await expect(banner).toBeVisible();
    await expect(banner).toContainText(/Menghindari/i);
    await expect(banner).toContainText(new RegExp(manggarai.name, 'i'));

    // Muat ulang URL dengan ?avoid_disruptions=1 dan pastikan state pulih otomatis
    await page.reload();
    await expect(page.getByRole('switch', { name: /Hindari gangguan\/padat/i })).toHaveAttribute(
      'aria-checked',
      'true'
    );
    await expect(page.getByTestId('disruption-avoidance-banner')).toContainText(
      new RegExp(manggarai.name, 'i')
    );

    // Matikan kembali toggle -> parameter URL & banner hilang
    await page.getByRole('switch', { name: /Hindari gangguan\/padat/i }).click();
    await expect(page.getByRole('switch', { name: /Hindari gangguan\/padat/i })).toHaveAttribute(
      'aria-checked',
      'false'
    );
    await expect(page).not.toHaveURL(/avoid_disruptions=1/);
    await expect(page.getByTestId('disruption-avoidance-banner')).toHaveCount(0);
  });

  test('mobile 390px: target ketuk toggle >= 44px, tanpa overflow horizontal, dan bekerja end-to-end', async ({
    page,
    request,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const { tanahAbang, jatinegara, manggarai } = await findLoopStopsAndSeedManggarai(request);

    await page.goto(
      `/?from=${tanahAbang.id}&to=${jatinegara.id}&modes=krl&at=08:00`
    );
    await expect(page.getByText(/\d+ alternatif ditemukan/)).toBeVisible();

    await page.getByRole('button', { name: /Filter & Opsi/ }).click();
    const toggle = page.getByRole('switch', { name: /Hindari gangguan\/padat/i });
    await toggle.scrollIntoViewIfNeeded();
    await expect(toggle).toBeVisible();

    const box = await toggle.boundingBox();
    expect(box).toBeTruthy();
    expect(box.height).toBeGreaterThanOrEqual(44);
    expect(box.width).toBeGreaterThanOrEqual(44);

    // Tidak ada overflow horizontal pada viewport 390px
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth
    );
    expect(overflow).toBeLessThanOrEqual(1);

    await Promise.all([
      page.waitForRequest(
        (req) =>
          req.url().includes('/api/routes/plan') &&
          req.url().includes('avoid_disruptions=true')
      ),
      toggle.click(),
    ]);

    await expect(toggle).toHaveAttribute('aria-checked', 'true');
    await expect(page).toHaveURL(/avoid_disruptions=1/);
    await expect(page.getByTestId('disruption-avoidance-banner')).toContainText(
      new RegExp(manggarai.name, 'i')
    );
  });

  for (const theme of ['light', 'dark']) {
    test(`audit Axe WCAG 2A/2AA saat mode Hindari gangguan/padat aktif (tema ${theme})`, async ({
      page,
      request,
    }) => {
      const { tanahAbang, jatinegara } = await findLoopStopsAndSeedManggarai(request);

      await page.addInitScript((nextMode) => {
        localStorage.setItem('tc_theme', nextMode);
      }, theme);

      await page.goto(
        `/?from=${tanahAbang.id}&to=${jatinegara.id}&modes=krl&at=08:00&avoid_disruptions=1`
      );
      await setTheme(page, theme);
      await expect(page.getByTestId('disruption-avoidance-banner')).toBeVisible();

      await expectNoSeriousA11yViolations(page, `congestion-routing (${theme})`);
    });
  }
});

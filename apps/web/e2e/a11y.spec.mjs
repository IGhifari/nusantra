import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {
  API_BASE_URL,
  E2E_ADMIN_KEY,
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

function extractContrastData(node) {
  const checks = [...(node.any || []), ...(node.all || []), ...(node.none || [])];
  const contrastCheck = checks.find((c) => c.data && c.data.contrastRatio != null);
  if (!contrastCheck) return undefined;
  const { fgColor, bgColor, contrastRatio, expectedContrastRatio, fontSize, fontWeight } =
    contrastCheck.data;
  return { fgColor, bgColor, contrastRatio, expectedContrastRatio, fontSize, fontWeight };
}

function formatA11yViolations(violations) {
  return violations
    .map((v, idx) => {
      const nodesText = v.nodes
        .map((n) => {
          const contrast = extractContrastData(n);
          const contrastLine = contrast
            ? `\n      kontras: ${contrast.contrastRatio}:1 (min ${contrast.expectedContrastRatio}) fg=${contrast.fgColor} bg=${contrast.bgColor} font=${contrast.fontSize}/${contrast.fontWeight}`
            : '';
          const summary = (n.failureSummary || '').replace(/\s+/g, ' ').trim();
          return `    - target: ${JSON.stringify(n.target)}\n      html: ${n.html}\n      ringkasan: ${summary}${contrastLine}`;
        })
        .join('\n');
      return `${idx + 1}. [${v.impact}] ${v.id} — ${v.help}\n${nodesText}`;
    })
    .join('\n\n');
}

async function expectNoSeriousA11yViolations(page, label) {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa'])
    // Leaflet tile canvas / third-party attribution pane occasionally injects unlabelled tiles
    .exclude('.leaflet-tile-pane')
    .analyze();

  const serious = results.violations.filter(
    (v) => v.impact === 'serious' || v.impact === 'critical'
  );

  expect(
    serious,
    `Pelanggaran aksesibilitas serious/critical pada ${label} (${serious.length} aturan):\n${formatA11yViolations(serious)}`
  ).toEqual([]);
}

test.describe('Uji Aksesibilitas Otomatis (WCAG 2A/2AA) & Navigasi Keyboard', () => {
  test.beforeEach(async () => {
    await resetTestCommunityData();
  });

  for (const theme of ['light', 'dark']) {
    test(`nol pelanggaran serious/critical di seluruh halaman utama (tema ${theme})`, async ({
      page,
      request,
    }) => {
      const { bogor, bundaranHi, manggarai } = await findStopsByHelper(request);

      // Seed 1 laporan aktif agar /stops/:id dan /admin diaudit dalam kondisi berisi data
      const seedRes = await request.post(`${API_BASE_URL}/api/reports`, {
        headers: { 'X-Device-Id': '55555555-5555-4555-8555-555555555555' },
        data: {
          stop_id: manggarai.id,
          category: 'crowding',
          severity: 'ramai',
          note: 'Audit aksesibilitas laporan aktif',
        },
      });
      expect(seedRes.ok()).toBe(true);

      // Pastikan preferensi tema terpasang sejak awal sebelum render tiap halaman
      await page.addInitScript((nextMode) => {
        localStorage.setItem('tc_theme', nextMode);
      }, theme);

      // 1. Beranda (/)
      await page.goto('/');
      await setTheme(page, theme);
      await expect(page.getByRole('heading', { name: 'Perjalanan' })).toBeVisible();
      await expect(
        page.getByRole('combobox', { name: 'Stasiun atau halte asal' })
      ).not.toHaveValue('');
      await expectNoSeriousA11yViolations(page, `/ (${theme})`);

      // 2. Hasil rute aktif (eksplisit 08:00 WIB agar deterministik di segala jam)
      await page.goto(`/?from=${bogor.id}&to=${bundaranHi.id}&at=08:00`);
      await setTheme(page, theme);
      await expect(page.getByText(/\d+ alternatif ditemukan/)).toBeVisible();
      await expectNoSeriousA11yViolations(page, `hasil rute (${theme})`);

      // 2b. Hasil rute dengan badge Tarif Integrasi JakLingko (TJ BRT + MRT)
      const { stops } = await findStopsByHelper(request);
      const tjBalaiKota = stops.find(
        (s) => s.mode === 'transjakarta' && /balai kota/i.test(s.name)
      );
      const mrtLebakBulus = stops.find((s) => s.code === 'M01');
      if (tjBalaiKota && mrtLebakBulus) {
        await page.goto(
          `/?from=${tjBalaiKota.id}&to=${mrtLebakBulus.id}&modes=transjakarta,mrt&at=08:00`
        );
        await setTheme(page, theme);
        await expect(
          page.locator('main').getByText('Tarif Integrasi JakLingko').first()
        ).toBeVisible();
        await expectNoSeriousA11yViolations(page, `hasil rute JakLingko (${theme})`);
      }

      // 3. Detail stasiun/halte (/stops/:id)
      await page.goto(`/stops/${manggarai.id}`);
      await setTheme(page, theme);
      await expect(page.getByRole('heading', { name: manggarai.name })).toBeVisible();
      await expect(page.getByText('Audit aksesibilitas laporan aktif')).toBeVisible();
      await expectNoSeriousA11yViolations(page, `/stops/${manggarai.id} (${theme})`);

      // 4. Tentang & Data (/tentang) — tunggu tabel sumber data dari /api/meta/sources selesai dimuat
      await page.goto('/tentang');
      await setTheme(page, theme);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await expect(page.getByText('data/service_hours_sources.md')).toBeVisible();
      await expect(
        page
          .getByRole('group', { name: 'Pilih tema tampilan' })
          .getByRole('button', { name: theme === 'dark' ? 'Gelap' : 'Terang' })
      ).toHaveAttribute('aria-pressed', 'true');
      await expectNoSeriousA11yViolations(page, `/tentang (${theme})`);

      // 5. Panel Admin (/admin) dalam keadaan sudah memuat laporan
      await page.goto('/admin');
      await setTheme(page, theme);
      await page.getByLabel('Admin Key').fill(E2E_ADMIN_KEY);
      await page.getByRole('button', { name: 'Muat Laporan' }).click();
      await expect(page.getByText('1 laporan dimuat.')).toBeVisible();
      await expectNoSeriousA11yViolations(page, `/admin (${theme})`);
    });
  }

  test('navigasi keyboard pada StopAutocomplete, ReportSheet, dan FlagConfirmDialog', async ({
    page,
    request,
  }) => {
    const { manggarai } = await findStopsByHelper(request);

    // 1. StopAutocomplete combobox: ArrowDown -> Enter memilih opsi, Escape menutup daftar
    await page.goto('/');
    const originInput = page.getByRole('combobox', { name: 'Stasiun atau halte asal' });
    await expect(originInput).toBeVisible();
    await originInput.focus();
    await originInput.fill('Manggarai');
    await expect(originInput).toHaveAttribute('aria-expanded', 'true');
    await expect(page.getByRole('listbox', { name: 'Stasiun atau halte asal' })
      .getByRole('option', { name: /Manggarai/i }).first()).toBeVisible();

    await originInput.press('ArrowDown');
    await expect(originInput).toHaveAttribute('aria-activedescendant', /-opt-/);
    await originInput.press('Enter');
    await expect(originInput).toHaveAttribute('aria-expanded', 'false');
    await expect(originInput).toHaveValue(/Manggarai/i);

    await originInput.focus();
    await originInput.fill('Depok');
    await expect(originInput).toHaveAttribute('aria-expanded', 'true');
    await page.keyboard.press('Escape');
    await expect(originInput).toHaveAttribute('aria-expanded', 'false');

    // 2. ReportSheet & FlagConfirmDialog: fokus masuk dialog, Tab terjebak di dalam, Escape menutup
    const seedRes = await request.post(`${API_BASE_URL}/api/reports`, {
      headers: { 'X-Device-Id': '66666666-6666-4666-8666-666666666666' },
      data: {
        stop_id: manggarai.id,
        category: 'crowding',
        severity: 'penuh_sesak',
        note: 'Uji fokus keyboard dialog',
      },
    });
    expect(seedRes.ok()).toBe(true);

    await page.goto(`/stops/${manggarai.id}`);
    await expect(page.getByText('Uji fokus keyboard dialog')).toBeVisible();

    // Buka ReportSheet lewat keyboard
    const openSheetBtn = page.getByRole('button', { name: 'Laporkan kondisi' });
    await openSheetBtn.focus();
    await page.keyboard.press('Enter');

    const reportDialog = page.getByRole('dialog');
    await expect(reportDialog).toBeVisible();

    // Tab beberapa kali dan pastikan fokus tetap di dalam dialog
    for (let i = 0; i < 4; i += 1) {
      await page.keyboard.press('Tab');
      const focusInside = await reportDialog.evaluate((el) => el.contains(document.activeElement));
      expect(focusInside).toBe(true);
    }

    await page.keyboard.press('Escape');
    await expect(reportDialog).toBeHidden();

    // Buka FlagConfirmDialog lewat keyboard -> fokus di dalam -> Escape menutup
    const flagBtn = page.getByRole('button', { name: 'Laporkan penyalahgunaan' });
    await flagBtn.focus();
    await page.keyboard.press('Enter');

    const flagDialog = page.getByRole('alertdialog');
    await expect(flagDialog).toBeVisible();
    await page.keyboard.press('Tab');
    const focusInsideFlag = await flagDialog.evaluate((el) => el.contains(document.activeElement));
    expect(focusInsideFlag).toBe(true);

    await page.keyboard.press('Escape');
    await expect(flagDialog).toBeHidden();
  });
});

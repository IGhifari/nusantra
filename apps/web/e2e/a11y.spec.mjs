import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {
  API_BASE_URL,
  E2E_ADMIN_KEY,
  findStopsByHelper,
  resetTestCommunityData,
} from './helpers/testEnv.mjs';

async function setTheme(page, mode) {
  await page.evaluate(async (nextMode) => {
    localStorage.setItem('tc_theme', nextMode);
    document.documentElement.classList.toggle('dark', nextMode === 'dark');
    document.documentElement.dataset.themeMode = nextMode;
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    if (typeof document.getAnimations === 'function') {
      const transitions = document.getAnimations().filter((anim) => anim.playState === 'running');
      await Promise.allSettled(transitions.map((anim) => anim.finished));
    }
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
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
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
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
      const originCombo = page.getByRole('combobox', { name: 'Stasiun atau halte asal' });
      await expect(originCombo).not.toHaveValue('');
      await expectNoSeriousA11yViolations(page, `/ (${theme})`);

      // 1b. Filter mobile terbuka (bila pada viewport mobile)
      const filterToggle = page.getByRole('button', { name: /Filter & Opsi/i });
      if (await filterToggle.isVisible()) {
        await filterToggle.click();
        await expect(filterToggle).toHaveAttribute('aria-expanded', 'true');
        await expectNoSeriousA11yViolations(page, `/ filter terbuka (${theme})`);
        await filterToggle.click();
      }

      // 1c. Dropdown autocomplete terbuka
      await originCombo.click();
      await originCombo.fill('Manggarai');
      await expect(originCombo).toHaveAttribute('aria-expanded', 'true');
      await expectNoSeriousA11yViolations(page, `/ autocomplete (${theme})`);
      await page.keyboard.press('Escape');

      // 1d. Panel Jelajah (Halte)
      await page.getByRole('tab', { name: /Halte/i }).click();
      await expect(page.getByRole('heading', { name: 'Stasiun & Halte' })).toBeVisible();
      await expectNoSeriousA11yViolations(page, `/ explore (${theme})`);
      await page.getByRole('tab', { name: 'Rute' }).click();

      // 2. Hasil rute aktif (eksplisit 08:00 WIB agar deterministik di segala jam)
      await page.goto(`/?from=${bogor.id}&to=${bundaranHi.id}&at=08:00`);
      await setTheme(page, theme);
      await expect(page.getByText(/\d+ alternatif ditemukan/)).toBeVisible();
      await expectNoSeriousA11yViolations(page, `hasil rute (${theme})`);

      // 2b. Hasil rute dengan badge Tarif Integrasi JakLingko (TJ BRT + MRT, tanggal 2026 sebelum transisi tarif TJ 2027)
      const { stops } = await findStopsByHelper(request);
      const tjBalaiKota = stops.find(
        (s) => s.mode === 'transjakarta' && /balai kota/i.test(s.name)
      );
      const mrtLebakBulus = stops.find((s) => s.code === 'M01');
      if (tjBalaiKota && mrtLebakBulus) {
        const jaklingkoDepartAt = '2026-12-16T08:00:00+07:00';
        const jaklingkoPlan = page.waitForResponse(
          (r) => r.url().includes('/api/routes/plan?') && r.status() === 200
        );
        await page.goto(
          '/?' +
            new URLSearchParams({
              from: String(tjBalaiKota.id),
              to: String(mrtLebakBulus.id),
              modes: 'transjakarta,mrt',
              at: jaklingkoDepartAt,
            })
        );
        expect(new URL((await jaklingkoPlan).url()).searchParams.get('depart_at')).toBe(
          jaklingkoDepartAt
        );
        await setTheme(page, theme);
        await expect(
          page.locator('main').getByText('Tarif Integrasi JakLingko').first()
        ).toBeVisible();
        await expectNoSeriousA11yViolations(page, `hasil rute JakLingko (${theme})`);
      }

      // 3. Detail stasiun/halte (/stops/:id) + dialog ReportSheet terbuka
      await page.goto(`/stops/${manggarai.id}`);
      await setTheme(page, theme);
      await expect(page.getByRole('heading', { name: manggarai.name })).toBeVisible();
      await expect(page.getByText('Audit aksesibilitas laporan aktif')).toBeVisible();
      await expectNoSeriousA11yViolations(page, `/stops/${manggarai.id} (${theme})`);

      await page.getByRole('button', { name: 'Laporkan kondisi' }).click();
      await expect(page.getByRole('dialog')).toBeVisible();
      await expectNoSeriousA11yViolations(page, `/stops/${manggarai.id} ReportSheet (${theme})`);
      await page.keyboard.press('Escape');
      await expect(page.getByRole('dialog')).toBeHidden();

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

  test('skip link memindahkan fokus ke konten utama di halaman publik', async ({
    page,
    request,
  }) => {
    const { manggarai } = await findStopsByHelper(request);
    for (const url of ['/', '/tentang', `/stops/${manggarai.id}`]) {
      await page.goto(url);
      await expect(page.locator('#main-content')).toBeVisible();
      await page.keyboard.press('Tab');
      const skipLink = page.getByRole('link', { name: 'Lewati ke konten utama' });
      await expect(skipLink).toBeFocused();
      await page.keyboard.press('Enter');
      const activeId = await page.evaluate(() => document.activeElement?.id || '');
      expect(activeId).toBe('main-content');
    }
  });

  test('tab Rute/Halte menerapkan WAI-ARIA tablist, roving tabindex, dan navigasi panah', async ({
    page,
  }) => {
    await page.goto('/');
    const routeTab = page.getByRole('tab', { name: 'Rute' });
    const exploreTab = page.getByRole('tab', { name: /Halte/i });
    await expect(routeTab).toBeVisible();

    await expect(routeTab).toHaveAttribute('aria-selected', 'true');
    await expect(routeTab).toHaveAttribute('aria-controls', 'home-tabpanel-route');
    await expect(routeTab).toHaveAttribute('tabindex', '0');
    await expect(exploreTab).toHaveAttribute('aria-selected', 'false');
    await expect(exploreTab).toHaveAttribute('aria-controls', 'home-tabpanel-explore');
    await expect(exploreTab).toHaveAttribute('tabindex', '-1');

    const routePanel = page.locator('#home-tabpanel-route[role="tabpanel"]');
    const explorePanel = page.locator('#home-tabpanel-explore[role="tabpanel"]');
    await expect(routePanel).toHaveAttribute('aria-labelledby', 'home-tab-route');
    await expect(explorePanel).toHaveAttribute('aria-labelledby', 'home-tab-explore');

    // Kedua target aria-controls selalu ada di DOM; panel tidak aktif tersembunyi tanpa elemen fokus
    const checkPanelDom = async (expectedActiveId, expectedHiddenId) => {
      const state = await page.evaluate(({ activeId, hiddenId }) => {
        const tabs = Array.from(document.querySelectorAll('[role="tab"]')).map((t) => ({
          id: t.id,
          ctrl: t.getAttribute('aria-controls'),
          exists: Boolean(document.getElementById(t.getAttribute('aria-controls') || '')),
        }));
        const activeEl = document.getElementById(activeId);
        const hiddenEl = document.getElementById(hiddenId);
        return {
          allTargetsExist: tabs.every((t) => t.exists),
          activeHidden: activeEl?.hidden ?? true,
          hiddenPanelIsHidden: hiddenEl?.hidden ?? false,
          hiddenFocusableCount: hiddenEl
            ? hiddenEl.querySelectorAll('a,button,input,select,textarea,[tabindex]').length
            : -1,
        };
      }, { activeId: expectedActiveId, hiddenId: expectedHiddenId });
      expect(state.allTargetsExist).toBe(true);
      expect(state.activeHidden).toBe(false);
      expect(state.hiddenPanelIsHidden).toBe(true);
      expect(state.hiddenFocusableCount).toBe(0);
    };
    await checkPanelDom('home-tabpanel-route', 'home-tabpanel-explore');

    // ArrowRight berpindah ke tab Halte + panel Jelajah
    await routeTab.focus();
    await page.keyboard.press('ArrowRight');
    await expect(exploreTab).toBeFocused();
    await expect(exploreTab).toHaveAttribute('aria-selected', 'true');
    await expect(exploreTab).toHaveAttribute('tabindex', '0');
    await expect(routeTab).toHaveAttribute('tabindex', '-1');
    await checkPanelDom('home-tabpanel-explore', 'home-tabpanel-route');

    // Tab dari tab aktif memindahkan fokus ke dalam tabpanel aktif
    await page.keyboard.press('Tab');
    const focusInsideExplore = await explorePanel.evaluate((el) => el.contains(document.activeElement));
    expect(focusInsideExplore).toBe(true);

    // Home / End kembali ke tab Rute dan Halte
    await exploreTab.focus();
    await page.keyboard.press('Home');
    await expect(routeTab).toBeFocused();
    await expect(routeTab).toHaveAttribute('aria-selected', 'true');
    await page.keyboard.press('End');
    await expect(exploreTab).toBeFocused();
    await expect(exploreTab).toHaveAttribute('aria-selected', 'true');
  });

  test('target sentuh mobile (>=44px), densitas desktop, dan visibilitas CTA tetap terjaga', async ({
    page,
    request,
    isMobile,
  }) => {
    const { bogor, bundaranHi } = await findStopsByHelper(request);

    // 1. Beranda: CTA tetap penuh di viewport awal (390x844 mobile / 1280x800 desktop) & Label in Name
    await page.goto('/');
    await expect(page.getByRole('button', { name: 'Lokasi saya sebagai asal', exact: true })).toBeVisible();
    const cta = page.getByRole('button', { name: 'Cari Rute Gabungan' });
    await expect(cta).toBeVisible();
    const ctaBox = await cta.boundingBox();
    expect(ctaBox).not.toBeNull();
    const viewportHeight = page.viewportSize().height;
    expect(ctaBox.y + ctaBox.height).toBeLessThanOrEqual(viewportHeight);

    if (!isMobile) {
      // Desktop: kontrol filter langsung tampil tanpa perlu disclosure mobile
      await expect(page.getByRole('group', { name: 'Filter moda transportasi rute' })).toBeVisible();
      await page.goto('/tentang');
      const box = await page.getByRole('group', { name: 'Pilih tema tampilan' }).getByRole('button', { name: 'Terang' }).boundingBox();
      expect(box).not.toBeNull();
      expect(box.height).toBeGreaterThanOrEqual(36);
      return;
    }

    // 2. Filter moda saat dibuka: semua chip minimal 44x44px
    const filterToggle = page.getByRole('button', { name: /Filter & Opsi/i });
    await filterToggle.click();
    for (const label of ['KRL', 'MRT', 'LRT', 'TJ']) {
      const box = await page.getByRole('button', { name: label, exact: true }).boundingBox();
      expect(box).not.toBeNull();
      expect(box.width).toBeGreaterThanOrEqual(43.5);
      expect(box.height).toBeGreaterThanOrEqual(43.5);
    }

    // 3. Simpan favorit + riwayat, cek nama aksesibel tombol Bagikan (WCAG 2.1 SC 2.5.3), lalu cek tombol hapus & bersihkan >= 44px
    await page.goto(`/?from=${bogor.id}&to=${bundaranHi.id}&at=08:00`);
    await expect(page.getByText(/\d+ alternatif ditemukan/)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Bagikan tautan rute', exact: true })).toBeVisible();
    // Cek toggle perhentian antara di timeline
    const stopToggle = page.getByRole('button', { name: /Lewati \d+ perhentian/i }).first();
    if (await stopToggle.isVisible()) {
      const box = await stopToggle.boundingBox();
      expect(box.height).toBeGreaterThanOrEqual(43.5);
    }

    await page.getByRole('button', { name: 'Simpan ke rute favorit' }).click();
    await page.getByRole('button', { name: 'Reset' }).click();
    const removeFavBox = await page.getByRole('button', { name: /Hapus rute favorit/i }).first().boundingBox();
    expect(removeFavBox.width).toBeGreaterThanOrEqual(43.5);
    expect(removeFavBox.height).toBeGreaterThanOrEqual(43.5);
    await page.getByRole('button', { name: /Hapus rute favorit/i }).first().click();
    const clearHistBox = await page.getByRole('button', { name: 'Bersihkan' }).boundingBox();
    expect(clearHistBox.height).toBeGreaterThanOrEqual(43.5);

    // 4. /tentang: ThemeToggle segmented dan summary statistik >= 44px
    await page.goto('/tentang');
    for (const label of ['Terang', 'Gelap', 'Sistem']) {
      const box = await page.getByRole('group', { name: 'Pilih tema tampilan' }).getByRole('button', { name: label }).boundingBox();
      expect(box.width).toBeGreaterThanOrEqual(43.5);
      expect(box.height).toBeGreaterThanOrEqual(43.5);
    }
    const summaryBox = await page.getByText('Statistik nasional per moda').boundingBox();
    expect(summaryBox.height).toBeGreaterThanOrEqual(43.5);
  });

  test('Phase 20.2G: keyboard navigation on PlannerFilters, SettingsPanel, ReportSheet & ReportList radio/tab controls', async ({
    page,
    request,
    isMobile,
  }) => {
    const { manggarai } = await findStopsByHelper(request);

    // 1. PlannerFilters radiogroups (Urutan alternatif rute + Waktu keberangkatan)
    await page.goto('/');
    await expect(page.getByRole('combobox', { name: 'Stasiun atau halte asal' })).toBeVisible();
    if (isMobile) {
      await page.getByRole('button', { name: /Filter & Opsi/i }).click();
    }

    const sortGroup = page.getByRole('radiogroup', { name: 'Urutan alternatif rute' });
    const sortRadios = sortGroup.getByRole('radio');
    await expect(sortRadios.nth(0)).toHaveAttribute('aria-checked', 'true');
    await expect(sortRadios.nth(0)).toHaveAttribute('tabindex', '0');
    await expect(sortRadios.nth(1)).toHaveAttribute('tabindex', '-1');

    await sortRadios.nth(0).focus();
    await page.keyboard.press('ArrowRight');
    await expect(sortRadios.nth(1)).toBeFocused();
    await expect(sortRadios.nth(1)).toHaveAttribute('aria-checked', 'true');
    await expect(sortRadios.nth(1)).toHaveAttribute('tabindex', '0');
    await expect(sortRadios.nth(0)).toHaveAttribute('tabindex', '-1');

    await page.keyboard.press('End');
    await expect(sortRadios.nth(2)).toBeFocused();
    await expect(sortRadios.nth(2)).toHaveAttribute('aria-checked', 'true');

    await page.keyboard.press('Home');
    await expect(sortRadios.nth(0)).toBeFocused();
    await expect(sortRadios.nth(0)).toHaveAttribute('aria-checked', 'true');

    const departGroup = page.getByRole('radiogroup', { name: 'Waktu keberangkatan' });
    const departRadios = departGroup.getByRole('radio');
    await departRadios.nth(0).focus();
    await page.keyboard.press('ArrowRight');
    await expect(departRadios.nth(1)).toBeFocused();
    await expect(departRadios.nth(1)).toHaveAttribute('aria-checked', 'true');

    // 2. SettingsPanel radiogroup + zero orphaned tabpanels when switching to saved/settings
    await page.getByRole('button', { name: /Tersimpan/i }).first().click();
    await expect(page.locator('[role="tabpanel"]')).toHaveCount(0);

    await page.getByRole('button', { name: /Setelan/i }).first().click();
    await expect(page.locator('[role="tabpanel"]')).toHaveCount(0);

    const settingsSortGroup = page.getByRole('radiogroup', { name: 'Prioritas rute bawaan' });
    const settingsRadios = settingsSortGroup.getByRole('radio');
    await settingsRadios.nth(0).focus();
    await page.keyboard.press('ArrowRight');
    await expect(settingsRadios.nth(1)).toBeFocused();
    await expect(settingsRadios.nth(1)).toHaveAttribute('aria-checked', 'true');
    await expect(settingsRadios.nth(1)).toHaveAttribute('tabindex', '0');

    // 3. Stop detail: ReportList radiogroup + ReportSheet tablist & radiogroup
    for (let i = 0; i < 2; i += 1) {
      const res = await request.post(`${API_BASE_URL}/api/reports`, {
        headers: { 'X-Device-Id': `77777777-7777-4777-8777-77777777777${i}` },
        data: {
          stop_id: manggarai.id,
          category: 'crowding',
          severity: i === 0 ? 'ramai' : 'lengang',
          note: `Uji keyboard report list ${i + 1}`,
        },
      });
      expect(res.ok()).toBe(true);
    }

    await page.goto(`/stops/${manggarai.id}`);
    const listSortGroup = page.getByRole('radiogroup', { name: 'Urutan daftar laporan' });
    const listSortRadios = listSortGroup.getByRole('radio');
    await expect(listSortRadios.nth(0)).toHaveAttribute('aria-checked', 'true');
    await expect(listSortRadios.nth(0)).toHaveAttribute('tabindex', '0');
    await listSortRadios.nth(0).focus();
    await page.keyboard.press('ArrowRight');
    await expect(listSortRadios.nth(1)).toBeFocused();
    await expect(listSortRadios.nth(1)).toHaveAttribute('aria-checked', 'true');

    await page.getByRole('button', { name: 'Laporkan kondisi' }).click();
    const categoryTabs = page.getByRole('tablist', { name: 'Kategori laporan' }).getByRole('tab');
    await expect(categoryTabs.nth(0)).toHaveAttribute('aria-selected', 'true');
    await expect(categoryTabs.nth(0)).toHaveAttribute('tabindex', '0');
    await expect(categoryTabs.nth(1)).toHaveAttribute('tabindex', '-1');
    await categoryTabs.nth(0).focus();
    await page.keyboard.press('ArrowRight');
    await expect(categoryTabs.nth(1)).toBeFocused();
    await expect(categoryTabs.nth(1)).toHaveAttribute('aria-selected', 'true');

    const severityRadios = page.getByRole('radiogroup', { name: 'Tingkat kondisi' }).getByRole('radio');
    await expect(severityRadios.nth(0)).toHaveAttribute('aria-checked', 'true');
    await expect(severityRadios.nth(0)).toHaveAttribute('tabindex', '0');
    await severityRadios.nth(0).focus();
    await page.keyboard.press('ArrowRight');
    await expect(severityRadios.nth(1)).toBeFocused();
    await expect(severityRadios.nth(1)).toHaveAttribute('aria-checked', 'true');
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toBeHidden();
  });

  test('Phase 20.2G: SummaryCard responsive focus trap adapts across mobile/desktop resize without orphaned modal', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    await page.getByRole('tab', { name: /Halte \(/ }).click();
    const firstStopBtn = page.locator('main ul[aria-label="Daftar stasiun dan halte"] li button').first();
    await expect(firstStopBtn).toBeVisible();
    await firstStopBtn.click();

    // On mobile (<1024px), SummaryCard opens a modal dialog with focus trap
    const mobileDialog = page.getByRole('dialog', { name: /Ringkasan / });
    await expect(mobileDialog).toBeVisible();
    const focusInsideMobile = await mobileDialog.evaluate((el) => el.contains(document.activeElement));
    expect(focusInsideMobile).toBe(true);

    // Resize to desktop (>=1024px) while selectedStop stays open -> modal dialog unmounts, desktop summary section renders non-modally
    await page.setViewportSize({ width: 1280, height: 800 });
    await expect(mobileDialog).toHaveCount(0);
    await expect(page.getByRole('region', { name: 'Ringkasan perhentian aktif' })).toBeVisible();

    // Resize back to mobile (<1024px) while selectedStop is still open -> mobile dialog mounts and traps focus again
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(mobileDialog).toBeVisible();
    const focusInsideMobileAgain = await mobileDialog.evaluate((el) => el.contains(document.activeElement));
    expect(focusInsideMobileAgain).toBe(true);
    await page.keyboard.press('Escape');
    await expect(mobileDialog).toHaveCount(0);
  });
});

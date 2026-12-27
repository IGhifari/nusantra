import { test, expect } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import {
  API_BASE_URL,
  findStopsByHelper,
  resetTestCommunityData,
} from './helpers/testEnv.mjs';

const PREFS_KEY = 'tc_planner_prefs_v1';
const FAV_KEY = 'tc_route_favorites_v1';
const HIST_KEY = 'tc_route_history_v1';
const DEVICE_KEY = 'tc_device_id';

test.describe('UI-V2.8 Personalization, Settings & About Redesign', () => {
  test.beforeEach(async () => {
    await resetTestCommunityData();
  });

  test.afterEach(async () => {
    await resetTestCommunityData();
  });

  test('saved empty state, favorite snapshot lifecycle, replay, duplicate toggle, history confirmation, zero extra plan requests & privacy boundary', async ({
    page,
    request,
  }) => {
    const { bogor, bundaranHi, manggarai } = await findStopsByHelper(request);
    const planRequests = [];
    page.on('request', (req) => {
      if (req.url().includes('/api/routes/plan')) {
        planRequests.push({
          url: req.url(),
          hasDeviceId: 'x-device-id' in req.headers(),
        });
      }
    });

    // 1. Seed a community device ID to verify local-data cleanup NEVER wipes tc_device_id
    await page.goto('/');
    await page.evaluate((key) => {
      localStorage.setItem(key, '88888888-8888-4888-8888-888888888888');
    }, DEVICE_KEY);

    const nav = page.getByRole('navigation', { name: 'Navigasi utama' });
    const navTersimpan = nav.getByRole('button', { name: /^Tersimpan/ });
    const navSetelan = nav.getByRole('button', { name: 'Setelan' });
    const navRute = nav.getByRole('button', { name: 'Rute' });

    // Empty saved state + zero planning requests from opening Tersimpan/Setelan
    const planCountBeforeBrowse = planRequests.length;
    await navTersimpan.click();
    await expect(navTersimpan).toHaveAttribute('aria-current', 'page');
    await expect(page.getByText('Belum ada rute tersimpan')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Buka perencana rute' })).toBeVisible();
    await navSetelan.click();
    await expect(navSetelan).toHaveAttribute('aria-current', 'page');
    await expect(page.getByRole('heading', { name: 'Preferensi perjalanan' })).toBeVisible();
    expect(planRequests.length).toBe(planCountBeforeBrowse);

    // 2. Plan two deterministic 08:00 WIB journeys -> save #1 as favorite, keep #2 in recent history
    const plan1ResPromise = page.waitForResponse(
      (r) => r.url().includes('/api/routes/plan') && r.status() === 200,
    );
    await page.goto(`/?from=${bogor.id}&to=${bundaranHi.id}&at=08:00&sort=cheapest&avoid_disruptions=1`);
    const plan1Body = await (await plan1ResPromise).json();
    expect(Array.isArray(plan1Body.routes) && plan1Body.routes.length > 0).toBe(true);
    await expect(page.locator('#route-results-heading')).toBeVisible();

    // Save favorite (snapshot includes sort=cheapest, avoidDisruptions=true) & verify duplicate toggle does not create 2 entries
    await page.getByRole('button', { name: 'Simpan ke rute favorit' }).click();
    await expect(page.getByRole('button', { name: 'Hapus dari rute favorit' })).toBeVisible();
    await page.getByRole('button', { name: 'Hapus dari rute favorit' }).click();
    await page.getByRole('button', { name: 'Simpan ke rute favorit' }).click();
    const favsAfterToggle = await page.evaluate((k) => JSON.parse(localStorage.getItem(k) || '[]'), FAV_KEY);
    expect(favsAfterToggle).toHaveLength(1);
    expect(favsAfterToggle[0]).toMatchObject({
      fromId: String(bogor.id),
      toId: String(bundaranHi.id),
      sort: 'cheapest',
      avoidDisruptions: true,
    });

    // Plan second journey (Bogor -> Manggarai) so recent history has a distinct item
    const plan2ResPromise = page.waitForResponse(
      (r) => r.url().includes('/api/routes/plan') && r.status() === 200,
    );
    await page.goto(`/?from=${bogor.id}&to=${manggarai.id}&at=08:00`);
    const plan2Body = await (await plan2ResPromise).json();
    expect(Array.isArray(plan2Body.routes) && plan2Body.routes.length > 0).toBe(true);
    await expect(page.locator('#route-results-heading')).toBeVisible();

    // Reload and verify persistence in Tersimpan
    await page.goto('/');
    await navTersimpan.click();
    await expect(page.getByRole('heading', { name: /Rute favorit/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /Rute tersimpan/i })).toContainText(bogor.name);
    await expect(page.getByRole('button', { name: /Rute tersimpan/i })).toContainText(bundaranHi.name);
    await expect(page.getByRole('button', { name: /Rute tersimpan/i })).toContainText('Termurah');
    await expect(page.getByRole('button', { name: /Rute tersimpan/i })).toContainText('Hindari gangguan');
    await expect(page.getByRole('heading', { name: /Riwayat pencarian/i })).toBeVisible();
    const historyReplayBtn = page.getByRole('button', {
      name: new RegExp(`^${bogor.name}.*${manggarai.name}`),
    });
    await expect(historyReplayBtn).toBeVisible();

    // Replay recent history item -> fires fresh /api/routes/plan without X-Device-Id
    const beforeHistoryReplay = planRequests.length;
    const historyReplayPromise = page.waitForResponse(
      (r) => r.url().includes('/api/routes/plan') && r.status() === 200,
    );
    await historyReplayBtn.click();
    await historyReplayPromise;
    expect(planRequests.length).toBe(beforeHistoryReplay + 1);
    expect(planRequests.every((r) => r.hasDeviceId === false)).toBe(true);
    await expect(navRute).toHaveAttribute('aria-current', 'page');

    // Replay saved favorite -> preserves saved sort=cheapest & avoid_disruptions=true
    await navTersimpan.click();
    const favReplayReqPromise = page.waitForRequest((r) => r.url().includes('/api/routes/plan'));
    await page.getByRole('button', { name: /Rute tersimpan/i }).click();
    const favReplayReq = await favReplayReqPromise;
    const favReplayParams = new URL(favReplayReq.url()).searchParams;
    expect(favReplayParams.get('from')).toBe(String(bogor.id));
    expect(favReplayParams.get('to')).toBe(String(bundaranHi.id));
    expect(favReplayParams.get('sort')).toBe('cheapest');
    expect(favReplayParams.get('avoid_disruptions')).toBe('true');

    // Clear history confirmation dialog: Escape cancels & preserves history; confirm clears ONLY history
    await navTersimpan.click();
    const beforeCleanupPlans = planRequests.length;
    const clearBtn = page.getByRole('button', { name: 'Bersihkan' });
    await clearBtn.click();
    const confirmDialog = page.getByRole('alertdialog', { name: 'Hapus semua riwayat pencarian?' });
    await expect(confirmDialog).toBeVisible();
    const cancelBtn = confirmDialog.getByRole('button', { name: 'Batal' });
    const cancelBox = await cancelBtn.boundingBox();
    expect(cancelBox && cancelBox.height >= 40).toBe(true);
    // Portal renders above AppNavigation so cancel button is directly hit-testable (not covered by bottom nav)
    const cancelHitOk = await cancelBtn.evaluate((el) => {
      const r = el.getBoundingClientRect();
      const topEl = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return Boolean(topEl && (topEl === el || el.contains(topEl)));
    });
    expect(cancelHitOk).toBe(true);
    await page.keyboard.press('Escape');
    await expect(confirmDialog).toBeHidden();
    await expect(clearBtn).toBeFocused();
    expect(await page.evaluate((k) => JSON.parse(localStorage.getItem(k) || '[]').length, HIST_KEY)).toBeGreaterThan(0);

    await clearBtn.click();
    await expect(confirmDialog).toBeVisible();
    await confirmDialog.getByRole('button', { name: 'Ya, hapus riwayat' }).click();
    await expect(confirmDialog).toBeHidden();
    expect(await page.evaluate((k) => localStorage.getItem(k), HIST_KEY)).toBeNull();
    // Favorite and community device ID MUST remain intact
    expect(await page.evaluate((k) => JSON.parse(localStorage.getItem(k) || '[]').length, FAV_KEY)).toBe(1);
    expect(await page.evaluate((k) => localStorage.getItem(k), DEVICE_KEY)).toBe(
      '88888888-8888-4888-8888-888888888888',
    );

    // Remove favorite triggers zero planning requests and restores empty state
    await page.getByRole('button', { name: `Hapus rute favorit ${bogor.name} ke ${bundaranHi.name}` }).click();
    await expect(page.getByText('Belum ada rute tersimpan')).toBeVisible();
    expect(planRequests.length).toBe(beforeCleanupPlans);
  });

  test('SettingsPanel preferences, cross-tab sync, URL/snapshot integrity, theme persistence, reset confirmation & zero auto-replan', async ({
    page,
    context,
    request,
  }) => {
    const { bogor, bundaranHi } = await findStopsByHelper(request);
    const planUrls = [];
    page.on('request', (req) => {
      if (req.url().includes('/api/routes/plan')) planUrls.push(req.url());
    });

    // Load active deterministic route with explicit URL override (sort=cheapest, avoid_disruptions=0)
    const initialPlanRes = page.waitForResponse(
      (r) => r.url().includes('/api/routes/plan') && r.status() === 200,
    );
    await page.goto(`/?from=${bogor.id}&to=${bundaranHi.id}&at=08:00&sort=cheapest&avoid_disruptions=0`);
    const initialBody = await (await initialPlanRes).json();
    expect(Array.isArray(initialBody.routes) && initialBody.routes.length > 0).toBe(true);
    await expect(page.locator('#route-results-heading')).toBeVisible();
    await page.evaluate((key) => {
      localStorage.setItem(key, '99999999-9999-4999-8999-999999999999');
    }, DEVICE_KEY);

    // Save favorite snapshot before changing SettingsPanel preferences
    await page.getByRole('button', { name: 'Simpan ke rute favorit' }).click();
    const activeUrlBeforeSettings = page.url();
    const planCountBeforeSettings = planUrls.length;

    // Open Setelan -> change default sort & avoidDisruptions + theme -> ZERO automatic replanning!
    const nav = page.getByRole('navigation', { name: 'Navigasi utama' });
    await nav.getByRole('button', { name: 'Setelan' }).click();
    const main = page.locator('main#main-content');
    await main.getByRole('radiogroup', { name: 'Prioritas rute bawaan' }).getByRole('radio', { name: 'Minim transit' }).click();
    await main.getByRole('switch', { name: 'Hindari gangguan aktif sebagai bawaan' }).click();
    await main.getByRole('group', { name: 'Pilih tema tampilan' }).getByRole('button', { name: 'Gelap' }).click();

    await expect(page.locator('html')).toHaveClass(/dark/);
    expect(planUrls.length).toBe(planCountBeforeSettings);
    expect(page.url()).toBe(activeUrlBeforeSettings);
    expect(await page.evaluate((k) => JSON.parse(localStorage.getItem(k)), PREFS_KEY)).toEqual({
      sortBy: 'fewest_transfers',
      avoidDisruptions: true,
    });

    // Existing favorite snapshot MUST remain untouched (sort=cheapest, avoidDisruptions=false)
    const favAfterPrefChange = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)), FAV_KEY);
    expect(favAfterPrefChange[0]).toMatchObject({ sort: 'cheapest', avoidDisruptions: false });

    // Cross-tab synchronization: peer tab updates tc_planner_prefs_v1 -> SettingsPanel reflects it without replanning
    const peer = await context.newPage();
    await peer.goto('/');
    await peer.evaluate((k) => {
      localStorage.setItem(k, JSON.stringify({ sortBy: 'termurah_invalid', avoidDisruptions: false }));
      localStorage.setItem(k, JSON.stringify({ sortBy: 'cheapest', avoidDisruptions: false }));
    }, PREFS_KEY);
    await expect(
      main.getByRole('radiogroup', { name: 'Prioritas rute bawaan' }).getByRole('radio', { name: 'Termurah' }),
    ).toHaveAttribute('aria-checked', 'true');
    await expect(
      main.getByRole('switch', { name: 'Hindari gangguan aktif sebagai bawaan' }),
    ).toHaveAttribute('aria-checked', 'false');
    expect(planUrls.length).toBe(planCountBeforeSettings);
    await peer.close();

    // Reset preferences confirmation dialog clears tc_planner_prefs_v1 ONLY, preserving favorites, theme, and tc_device_id
    await main.getByRole('button', { name: /Reset preferensi perjalanan/i }).click();
    const resetDialog = page.getByRole('alertdialog', { name: 'Reset preferensi perjalanan?' });
    await expect(resetDialog).toBeVisible();
    await resetDialog.getByRole('button', { name: 'Ya, reset preferensi' }).click();
    await expect(resetDialog).toBeHidden();
    expect(await page.evaluate((k) => localStorage.getItem(k), PREFS_KEY)).toBeNull();
    expect(await page.evaluate((k) => localStorage.getItem(k), DEVICE_KEY)).toBe(
      '99999999-9999-4999-8999-999999999999',
    );
    expect(await page.evaluate((k) => JSON.parse(localStorage.getItem(k)).length, FAV_KEY)).toBe(1);
    expect(planUrls.length).toBe(planCountBeforeSettings);

    // Reload -> dark theme persists, single map instance, navigation state switches cleanly
    await page.reload();
    await expect(page.locator('html')).toHaveClass(/dark/);
    await expect(page.locator('.leaflet-container')).toHaveCount(1);
  });

  test('failed disruption replanning preserves active itinerary, favorites & history; /tentang dynamic & unavailable metadata', async ({
    page,
    request,
  }) => {
    const { bogor, bundaranHi } = await findStopsByHelper(request);

    const planResPromise = page.waitForResponse(
      (r) => r.url().includes('/api/routes/plan') && r.status() === 200,
    );
    await page.goto(`/?from=${bogor.id}&to=${bundaranHi.id}&at=08:00`);
    const planBody = await (await planResPromise).json();
    expect(Array.isArray(planBody.routes) && planBody.routes.length > 0).toBe(true);
    await expect(page.locator('#route-results-heading')).toBeVisible();
    await page.getByRole('button', { name: 'Simpan ke rute favorit' }).click();

    const favBefore = await page.evaluate((k) => localStorage.getItem(k), FAV_KEY);
    const histBefore = await page.evaluate((k) => localStorage.getItem(k), HIST_KEY);

    // Seed disruption on Bogor -> alert appears -> fail replanning request -> route, favorite & history preserved
    const seedRes = await request.post(`${API_BASE_URL}/api/reports`, {
      headers: { 'X-Device-Id': randomUUID() },
      data: {
        stop_id: bogor.id,
        category: 'disruption',
        severity: 'jalur_terganggu',
        note: 'Uji replan gagal UI-V2.8',
      },
    });
    expect(seedRes.ok()).toBe(true);
    const replanBtn = page.getByRole('button', { name: 'Cari alternatif' });
    await expect(replanBtn).toBeVisible({ timeout: 8000 });

    await page.route('**/api/routes/plan**', (route) => route.fulfill({ status: 500, json: { error: 'test' } }), {
      times: 1,
    });
    await replanBtn.click();
    await expect(page.locator('#route-results-heading')).toBeVisible();
    expect(await page.evaluate((k) => localStorage.getItem(k), FAV_KEY)).toBe(favBefore);
    expect(await page.evaluate((k) => localStorage.getItem(k), HIST_KEY)).toBe(histBefore);

    // About page dynamic coverage + unavailable metadata disclosure
    await page.goto('/tentang');
    await expect(page.getByRole('heading', { level: 1, name: 'Nusantra' })).toBeVisible();
    await expect(page.getByText(/31 wilayah aktif terdaftar.*30 wilayah/)).toBeVisible();
    await expect(page.getByText(/Permintaan perencanaan rute tidak menyertakan ID perangkat komunitas/i)).toBeVisible();

    await page.route('**/api/regions', (route) => route.abort());
    await page.reload();
    await expect(page.getByText('Rincian cakupan wilayah belum tersedia.')).toBeVisible();
  });

  test('320x568 UI-04 planner CTA reachability and long saved journey names wrap with 0px overflow', async ({
    browser,
  }) => {
    const ctx = await browser.newContext({
      baseURL: 'http://localhost:3100',
      viewport: { width: 320, height: 568 },
      isMobile: true,
      hasTouch: true,
      reducedMotion: 'reduce',
    });
    const page = await ctx.newPage();
    try {
      await page.goto('/');
      await expect(page.getByRole('combobox', { name: 'Stasiun atau halte asal' })).not.toHaveValue('');

      // Verify UI-04 preserved at 320x568 without scrolling
      const metrics = await page.evaluate(() => {
        const nav = document.querySelector('nav[aria-label="Navigasi utama"]');
        const cta = document.querySelector('form button[type="submit"]');
        const navRect = nav?.getBoundingClientRect();
        const ctaRect = cta?.getBoundingClientRect();
        return {
          overflow: document.documentElement.scrollWidth - window.innerWidth,
          ctaHeight: ctaRect ? Math.round(ctaRect.height) : 0,
          ctaBottom: ctaRect ? Math.round(ctaRect.bottom) : 9999,
          navTop: navRect ? Math.round(navRect.top) : 0,
        };
      });
      expect(metrics.overflow).toBeLessThanOrEqual(0);
      expect(metrics.ctaHeight).toBeGreaterThanOrEqual(44);
      expect(metrics.ctaBottom).toBeLessThanOrEqual(metrics.navTop + 1);

      // Seed long favorite journey name and verify 0px overflow in Tersimpan at 320px
      await page.evaluate((k) => {
        localStorage.setItem(
          k,
          JSON.stringify([
            {
              key: '8->626',
              regionCode: 'jabodetabek',
              fromId: '8',
              toId: '626',
              fromName: 'Stasiun Sentral Manggarai Integrasi Antarmoda Selatan',
              toName: 'Halte Bundaran Hotel Indonesia Astra Bank DKI Koridor Utama',
              modes: ['krl', 'mrt', 'transjakarta'],
              sort: 'fewest_transfers',
              avoidDisruptions: true,
              savedAt: new Date().toISOString(),
            },
          ]),
        );
      }, FAV_KEY);
      await page.reload();
      await page.getByRole('navigation', { name: 'Navigasi utama' }).getByRole('button', { name: /^Tersimpan/ }).click();
      await expect(page.getByText('Stasiun Sentral Manggarai Integrasi Antarmoda Selatan')).toBeVisible();
      const savedOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      expect(savedOverflow).toBeLessThanOrEqual(0);
    } finally {
      await ctx.close();
    }
  });
});

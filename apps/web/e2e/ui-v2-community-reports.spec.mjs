import { test, expect } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import {
  API_BASE_URL,
  E2E_ADMIN_KEY,
  findStopsByHelper,
  resetTestCommunityData,
} from './helpers/testEnv.mjs';

test.describe('UI-V2.7 Community Reporting, Live Status & Moderation', () => {
  test.beforeEach(async () => {
    await resetTestCommunityData();
  });

  test.afterEach(async () => {
    await resetTestCommunityData();
  });

  test('ReportSheet entry points (timeline, SummaryCard, /stops/[id]), 3-tap flow, duplicate guard, error/offline handling, focus restore & privacy boundary', async ({
    page,
    context,
    request,
    isMobile,
  }) => {
    const { bogor, bundaranHi, manggarai } = await findStopsByHelper(request);
    const planDeviceHeaders = [];
    page.on('request', (req) => {
      if (req.url().includes('/api/routes/plan')) {
        planDeviceHeaders.push('x-device-id' in req.headers());
      }
    });

    // 1. Entry point from active journey timeline (deterministic 08:00 WIB) -> open, Escape restores focus, zero X-Device-Id on /api/routes/plan
    const planResPromise = page.waitForResponse(
      (r) => r.url().includes('/api/routes/plan') && r.status() === 200,
    );
    await page.goto(`/?from=${bogor.id}&to=${bundaranHi.id}&at=08:00`);
    const planRes = await planResPromise;
    const planJson = await planRes.json();
    expect(Array.isArray(planJson.routes) && planJson.routes.length > 0).toBe(true);
    expect(planDeviceHeaders.every((hasId) => hasId === false)).toBe(true);
    await expect(page.locator('#route-results-heading')).toBeVisible();

    const legReportBtn = page.getByRole('button', { name: `Lapor kondisi di ${bogor.name}`, exact: true });
    await legReportBtn.scrollIntoViewIfNeeded();
    await legReportBtn.click();
    const sheet = page.getByRole('dialog');
    await expect(sheet).toBeVisible();
    await expect(sheet).toHaveAttribute('aria-modal', 'true');
    await page.keyboard.press('Escape');
    await expect(sheet).toBeHidden();
    await expect(legReportBtn).toBeFocused();

    // 2. Entry point from selected-stop SummaryCard (fresh home without active route covering desktop stop card)
    await page.goto('/');
    await page.getByRole('tab', { name: /Halte/i }).click();
    const searchInput = page.getByPlaceholder(/Cari stasiun atau halte/i);
    await searchInput.fill('Manggarai');
    const stopRow = page
      .locator('main ul[aria-label="Daftar stasiun dan halte"] li button')
      .filter({ hasText: manggarai.name })
      .first();
    await expect(stopRow).toBeVisible({ timeout: 10000 });
    await stopRow.click();

    const summarySurface = isMobile
      ? page.getByRole('dialog', { name: new RegExp(`Ringkasan ${manggarai.name}`) })
      : page.getByRole('region', { name: 'Ringkasan perhentian aktif' });
    await expect(summarySurface).toBeVisible();
    await summarySurface.getByRole('button', { name: 'Laporkan kondisi' }).click();
    const reportDialog = page.getByRole('dialog', { name: new RegExp(`Laporkan kondisi.*${manggarai.name}`) });
    await expect(reportDialog).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(reportDialog).toBeHidden();
    await expect(summarySurface).toBeVisible();

    // 3. Dedicated /stops/[id]: offline blocks submit, network failure recovers, duplicate submit prevented, 3-tap flow succeeds
    await page.goto(`/stops/${manggarai.id}`);
    await expect(page.getByRole('heading', { level: 1, name: manggarai.name })).toBeVisible();
    await expect(page.getByText('BELUM ADA LAPORAN', { exact: true })).toBeVisible();

    // Offline disables submission with honest disclosure
    await page.getByRole('button', { name: 'Laporkan kondisi' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await context.setOffline(true);
    await expect(dialog.getByText(/Mode offline/i)).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Kirim Laporan' })).toBeDisabled();
    await context.setOffline(false);
    await expect(dialog.getByRole('button', { name: 'Kirim Laporan' })).toBeEnabled();

    // Network failure shows role="alert" without closing or simulating success
    await page.route('**/api/reports', async (route) => {
      if (route.request().method() === 'POST') {
        await route.fulfill({
          status: 429,
          contentType: 'application/json',
          headers: { 'access-control-allow-origin': '*' },
          body: JSON.stringify({ error: 'Rate limited' }),
        });
        return;
      }
      await route.continue();
    }, { times: 1 });

    await dialog.getByRole('radio', { name: 'Penuh Sesak' }).click();
    await dialog.getByRole('button', { name: 'Kirim Laporan' }).click();
    await expect(dialog.getByRole('alert')).toContainText(/maks 5 laporan per jam/i);
    await expect(dialog).toBeVisible();

    // Escape closes and restores focus to trigger button
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();

    // Real 3-tap submission with duplicate-submit protection (delayed first POST, rapid second click ignored)
    let postCount = 0;
    await page.route('**/api/reports', async (route) => {
      if (route.request().method() === 'POST') {
        postCount += 1;
        await new Promise((resolve) => setTimeout(resolve, 200));
        await route.continue();
        return;
      }
      await route.continue();
    }, { times: 2 });

    // Tap 1: open
    await page.getByRole('button', { name: 'Laporkan kondisi' }).click();
    const d2 = page.getByRole('dialog');
    // Tap 2: select severity (category defaults to Kepadatan)
    await d2.getByRole('radio', { name: 'Lengang' }).click();
    // Optional note enforces maxLength=140
    const noteInput = d2.getByLabel('Catatan singkat (opsional)');
    await expect(noteInput).toHaveAttribute('maxlength', '140');
    await noteInput.fill('<b>Peron 4 aman</b>');
    // Tap 3: submit (verify button disables and immediate re-entry submit is ignored -> only 1 POST sent)
    const submitBtn = d2.locator('button[type="submit"]');
    await submitBtn.click();
    await expect(submitBtn).toBeDisabled();
    await d2.locator('form').evaluate((form) => {
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });
    await expect(d2).toBeHidden({ timeout: 8000 });
    expect(postCount).toBe(1);

    // Note rendered safely as escaped text (not raw HTML element)
    await expect(page.getByText('<b>Peron 4 aman</b>')).toBeVisible();
    await expect(page.locator('main b', { hasText: 'Peron 4 aman' })).toHaveCount(0);
  });

  test('two-context realtime sync, chronological order, FlagConfirmDialog focus restore, report expiration & 320px StopHeaderCard wrapping', async ({
    browser,
    request,
  }) => {
    const { manggarai } = await findStopsByHelper(request);
    const ctxA = await browser.newContext({ locale: 'id-ID', viewport: { width: 320, height: 568 } });
    const ctxB = await browser.newContext({ locale: 'id-ID', viewport: { width: 1280, height: 800 } });
    const pageA = await ctxA.newPage();
    const pageB = await ctxB.newPage();

    try {
      await Promise.all([
        pageA.goto(`/stops/${manggarai.id}`),
        pageB.goto(`/stops/${manggarai.id}`),
      ]);
      await expect(pageA.getByText('Pembaruan langsung')).toBeVisible();
      await expect(pageB.getByText('Pembaruan langsung')).toBeVisible();

      // 320px StopHeaderCard check: heading sits above stacked CTA (not squeezed side-by-side) and 0px overflow
      const h1Box = await pageA.getByRole('heading', { level: 1, name: manggarai.name }).boundingBox();
      const ctaBox = await pageA.getByRole('button', { name: 'Laporkan kondisi' }).boundingBox();
      expect(h1Box && ctaBox).toBeTruthy();
      expect(h1Box.width).toBeGreaterThanOrEqual(220);
      expect(ctaBox.y).toBeGreaterThanOrEqual(h1Box.y + h1Box.height);
      expect(ctaBox.height).toBeGreaterThanOrEqual(44);
      const overflow320 = await pageA.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      expect(overflow320).toBeLessThanOrEqual(0);

      // Submit report from B with long unbroken note -> syncs live to A at 320px without overflow
      const longNote = 'AntreanPanjangDiPintuSelatanStasiunManggaraiMenujuPeronEnamTujuhDelapanTanpaSpasi';
      await pageB.getByRole('button', { name: 'Laporkan kondisi' }).click();
      const dB = pageB.getByRole('dialog');
      await dB.getByRole('tab', { name: 'Gangguan' }).click();
      await dB.getByRole('radio', { name: 'Keterlambatan' }).click();
      await dB.getByLabel('Catatan singkat (opsional)').fill(longNote);
      await dB.getByRole('button', { name: 'Kirim Laporan' }).click();

      await expect(pageA.getByText(longNote)).toBeVisible({ timeout: 8000 });
      await expect(pageB.getByText(longNote)).toBeVisible();
      const overflowAfterLongNote = await pageA.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      expect(overflowAfterLongNote).toBeLessThanOrEqual(0);

      // FlagConfirmDialog on A: open -> Escape cancels & restores focus -> reopen -> confirm flags report
      const flagTrigger = pageA.getByRole('button', { name: 'Laporkan penyalahgunaan' }).first();
      await flagTrigger.click();
      const alertDialog = pageA.getByRole('alertdialog');
      await expect(alertDialog).toBeVisible();
      await pageA.keyboard.press('Escape');
      await expect(alertDialog).toBeHidden();
      await expect(flagTrigger).toBeFocused();

      await flagTrigger.click();
      await expect(alertDialog).toBeVisible();
      await alertDialog.getByRole('button', { name: 'Ya, laporkan penyalahgunaan' }).click();
      await expect(alertDialog).toBeHidden();
      await expect(pageA.getByRole('button', { name: 'Laporan sudah ditandai' }).first()).toBeDisabled();

      // Deterministic expiration reverts to neutral zero-report copy
      const soonIso = new Date(Date.now() + 900).toISOString();
      await pageB.route(`**/api/stops/${manggarai.id}`, async (route) => {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          headers: { 'access-control-allow-origin': '*' },
          body: JSON.stringify({
            stop: manggarai,
            summary: {
              dominant_severity: 'ramai',
              recent_count: 1,
              total_active_count: 1,
              latest_at: new Date().toISOString(),
              window_minutes: 30,
            },
            reports: [
              {
                id: 777123,
                stop_id: manggarai.id,
                category: 'crowding',
                severity: 'ramai',
                note: 'Kedaluwarsa uji UI-V2.7',
                upvote_count: 0,
                resolve_count: 0,
                created_at: new Date().toISOString(),
                expires_at: soonIso,
              },
            ],
            resolve_threshold: 2,
          }),
        });
      }, { times: 1 });

      await pageB.goto(`/stops/${manggarai.id}`);
      await expect(pageB.getByText('Kedaluwarsa uji UI-V2.7')).toBeVisible();
      await expect(pageB.getByText('Kedaluwarsa uji UI-V2.7')).toBeHidden({ timeout: 4000 });
      await expect(pageB.getByText('BELUM ADA LAPORAN', { exact: true })).toBeVisible();
      await expect(pageB.getByText(/bukan jaminan kondisi lengang/i).first()).toBeVisible();
    } finally {
      await ctxA.close();
      await ctxB.close();
    }
  });

  test('unrelated report removal preserves urgent active-route alert and passenger-controlled Cari alternatif replans deterministically', async ({
    page,
    request,
  }) => {
    const { bogor, bundaranHi, manggarai } = await findStopsByHelper(request);
    const planRequests = [];
    const deletedReportIds = [];
    page.on('request', (req) => {
      if (req.url().includes('/api/routes/plan')) planRequests.push(req.url());
    });
    page.on('websocket', (ws) => {
      ws.on('framereceived', ({ payload }) => {
        try {
          const parsed = JSON.parse(String(payload));
          if (parsed?.type === 'report_removed' && parsed?.report_id != null) {
            deletedReportIds.push(Number(parsed.report_id));
          }
        } catch {
          // Ignore non-JSON frames
        }
      });
    });

    await page.goto(`/?from=${bogor.id}&to=${bundaranHi.id}&at=08:00`);
    await expect(page.locator('#route-results-heading')).toBeVisible();
    expect(planRequests.length).toBe(1);

    // Post urgent disruption on origin stop (Bogor) + unrelated crowding report on Manggarai
    const urgentRes = await request.post(`${API_BASE_URL}/api/reports`, {
      headers: { 'X-Device-Id': randomUUID() },
      data: {
        stop_id: bogor.id,
        category: 'disruption',
        severity: 'jalur_terganggu',
        note: 'Gangguan sinyal Bogor UI-V2.7',
      },
    });
    expect(urgentRes.status()).toBe(201);

    const otherDev = randomUUID();
    const otherRes = await request.post(`${API_BASE_URL}/api/reports`, {
      headers: { 'X-Device-Id': otherDev },
      data: {
        stop_id: manggarai.id,
        category: 'crowding',
        severity: 'ramai',
        note: 'Ramai sementara',
      },
    });
    expect(otherRes.status()).toBe(201);
    const otherJson = await otherRes.json();

    const replanBtn = page.getByRole('button', { name: 'Cari alternatif' });
    await expect(replanBtn).toBeVisible({ timeout: 8000 });
    // No automatic replan occurred
    expect(planRequests.length).toBe(1);

    // Remove the unrelated report -> wait for WS report_removed delivery -> urgent Bogor alert MUST remain visible
    const delOther = await request.delete(`${API_BASE_URL}/api/reports/${otherJson.report.id}/own`, {
      headers: { 'X-Device-Id': otherDev },
    });
    expect(delOther.ok()).toBe(true);
    await expect.poll(() => deletedReportIds.includes(Number(otherJson.report.id)), { timeout: 5000 }).toBe(true);
    await expect(replanBtn).toBeVisible();

    // Passenger explicitly triggers Cari alternatif -> fires avoid_disruptions=true with deterministic 08:00
    const replanResPromise = page.waitForResponse(
      (r) => r.url().includes('/api/routes/plan') && r.url().includes('avoid_disruptions=true'),
    );
    await replanBtn.click();
    const replanRes = await replanResPromise;
    expect(replanRes.status()).toBe(200);
    expect(new URL(replanRes.url()).searchParams.get('depart_at')).toMatch(/(?:^|T)08:00/);
  });

  test('/admin access boundary, no credential storage, filter chips & accessible DeleteConfirmDialog', async ({
    page,
    request,
  }) => {
    const { manggarai } = await findStopsByHelper(request);
    const post = await request.post(`${API_BASE_URL}/api/reports`, {
      headers: { 'X-Device-Id': randomUUID() },
      data: {
        stop_id: manggarai.id,
        category: 'crowding',
        severity: 'ramai',
        note: 'Uji hapus dengan dialog konfirmasi admin',
      },
    });
    expect(post.status()).toBe(201);

    await page.goto('/admin');

    // Wrong key rejected without loading reports or storing key; HTTP 401 renders Indonesian error copy
    await page.getByLabel('Admin Key').fill('wrong-key-invalid');
    await page.getByRole('button', { name: 'Muat Laporan' }).click();
    await expect(page.getByText('Gagal memuat panel moderasi')).toBeVisible();
    await expect(page.getByText(/Kunci admin tidak valid/i)).toBeVisible();
    await expect(page.getByText('Unauthorized', { exact: true })).toHaveCount(0);

    // Valid key loads report, summary counts, and filter chips without persisting key in browser storage
    await page.getByLabel('Admin Key').fill(E2E_ADMIN_KEY);
    await page.getByRole('button', { name: 'Muat Laporan' }).click();
    await expect(page.getByText('1 laporan dimuat.')).toBeVisible();

    const storedLeak = await page.evaluate((secret) => {
      const all = [...Object.values(localStorage), ...Object.values(sessionStorage)].join(' ');
      return all.includes(secret);
    }, E2E_ADMIN_KEY);
    expect(storedLeak).toBe(false);

    // Delete button opens accessible alertdialog; Escape cancels; confirm deletes cleanly
    const deleteBtn = page.locator('ul li').first().getByRole('button', { name: 'Hapus' });
    await deleteBtn.click();
    const delDialog = page.getByRole('alertdialog');
    await expect(delDialog).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(delDialog).toBeHidden();
    await expect(deleteBtn).toBeFocused();

    await deleteBtn.click();
    await expect(delDialog).toBeVisible();
    await delDialog.getByRole('button', { name: 'Ya, hapus permanen' }).click();
    await expect(delDialog).toBeHidden();
    await expect(page.getByText('Tidak ada laporan untuk dimoderasi')).toBeVisible();
  });
});

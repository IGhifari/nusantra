import { test, expect } from '@playwright/test';
import { API_BASE_URL } from './helpers/testEnv.mjs';
import {
  expectNoPageHorizontalOverflow,
  pinDepartAt,
  waitForPlan,
} from './helpers/corridorHelpers.mjs';

async function findStopByExternalId(request, q, externalId) {
  const res = await request.get(API_BASE_URL + '/api/stops?' + new URLSearchParams({ regions: 'jabodetabek', q, limit: '20' }));
  expect(res.ok()).toBe(true);
  const { stops } = await res.json();
  const found = stops.find((s) => s.external_id === externalId);
  expect(found, `Stop ${externalId} not found`).toBeTruthy();
  return found;
}

test.describe('Phase 16.3D.1 (JT-03): Jakarta 2027 tariff transition & Nataru Rp1 browser disclosure', () => {
  test('renders exact Transjakarta fare & Nataru Rp1 promo disclosure across Dec 23-31 2026 and Jan 1-2 2027', async ({ page, request }) => {
    const blokM = await findStopByExternalId(request, 'Blok M', 'tj:P00017');
    const senayan = await findStopByExternalId(request, 'Senayan Bank Jakarta', 'tj:G00016');

    const checkTj = async (departAt, hhmm, { expectFareText, expectPromo, expectUnavailableNotice, expectPagiNotice = false }) => {
      await page.unrouteAll({ behavior: 'ignoreErrors' });
      await pinDepartAt(page, blokM.id, senayan.id, departAt);
      const planned = waitForPlan(page, blokM.id, senayan.id);
      await page.goto('/?' + new URLSearchParams({ from: String(blokM.id), to: String(senayan.id), at: hhmm, modes: 'transjakarta' }));
      const res = await planned;
      expect(res.ok()).toBe(true);
      const body = await res.json();
      const warnings = body.routes[0]?.warnings || [];
      expect(new Set(warnings).size).toBe(warnings.length);

      await expect(page.getByText(expectFareText).first()).toBeVisible();
      const promoLocator = page.getByText(/Total tarif perencana rute tidak memperhitungkan promo ini/i);
      if (expectPromo) {
        await expect(promoLocator.first()).toBeVisible();
        await expect(page.getByText(/Mikrotrans tetap Rp0/i).first()).toBeVisible();
      } else {
        await expect(promoLocator).toHaveCount(0);
      }

      const unavailableNotice = page.getByText(/Tarif reguler Transjakarta & Transjabodetabek mulai 1 Jan 2027 belum tersedia/i);
      if (expectUnavailableNotice) {
        await expect(unavailableNotice.first()).toBeVisible();
        expect(body.routes[0].total_est_fare_idr).toBeNull();
        expect(body.routes[0].fare_unavailable).toBe(true);
      } else {
        await expect(unavailableNotice).toHaveCount(0);
      }

      const pagiNotice = page.getByText(/Tarif pagi Transjakarta Rp2\.000 \(05\.00–07\.00 WIB\) mulai 1 Jan 2027 bersifat perkiraan/i);
      if (expectPagiNotice) {
        await expect(pagiNotice.first()).toBeVisible();
      } else {
        await expect(pagiNotice).toHaveCount(0);
      }
    };

    // Dec 23, 2026: normal Rp3.500, no promo
    await checkTj('2026-12-23T10:00:00+07:00', '10:00', { expectFareText: /Rp3\.500/, expectPromo: false, expectUnavailableNotice: false });
    // Dec 24 & Dec 25, 2026: Rp3.500 + Nataru Rp1 notice
    await checkTj('2026-12-24T10:00:00+07:00', '10:00', { expectFareText: /Rp3\.500/, expectPromo: true, expectUnavailableNotice: false });
    await checkTj('2026-12-25T10:00:00+07:00', '10:00', { expectFareText: /Rp3\.500/, expectPromo: true, expectUnavailableNotice: false });
    // Dec 26, 2026: Rp3.500, no promo
    await checkTj('2026-12-26T10:00:00+07:00', '10:00', { expectFareText: /Rp3\.500/, expectPromo: false, expectUnavailableNotice: false });
    // Dec 31, 2026: Rp3.500 + Nataru Rp1 notice
    await checkTj('2026-12-31T10:00:00+07:00', '10:00', { expectFareText: /Rp3\.500/, expectPromo: true, expectUnavailableNotice: false });
    // Jan 1, 2027 (10:00 WIB): unavailable + transition notice + Nataru Rp1 notice
    await checkTj('2027-01-01T10:00:00+07:00', '10:00', { expectFareText: /Rp1|Tarif belum tersedia/i, expectPromo: true, expectUnavailableNotice: true });
    // Jan 2, 2027 (10:00 WIB): Pergub 31/2026 Rp5.000 active, NO unavailable notice, NO Nataru Rp1 notice
    await checkTj('2027-01-02T10:00:00+07:00', '10:00', { expectFareText: /Rp5\.000/, expectPromo: false, expectUnavailableNotice: false });
    // Jan 2, 2027 (06:00 WIB): Pergub 31/2026 Pasal 12 abolished TJ-PAGI -> flat Rp5.000, NO pagi uncertainty notice, NO promo
    await checkTj('2027-01-02T06:00:00+07:00', '06:00', { expectFareText: /Rp5\.000/, expectPromo: false, expectUnavailableNotice: false, expectPagiNotice: false });

    await expectNoPageHorizontalOverflow(page, 'jakarta-2027-tj');
  });

  test('renders unaffected MRT Jakarta, LRT Jakarta, and KRL fares with accurate Nataru Rp1 scoping on Jan 1 vs Jan 2', async ({ page, request }) => {
    const mrtFrom = await findStopByExternalId(request, 'Lebak Bulus', 'mrt:M01');
    const mrtTo = await findStopByExternalId(request, 'Blok A', 'mrt:M05');
    const ljFrom = await findStopByExternalId(request, 'Pegangsaan Dua', 'lrt:LJ01');
    const ljTo = await findStopByExternalId(request, 'Equestrian', 'lrt:LJ05');
    const krlFrom = await findStopByExternalId(request, 'Jakarta Kota', 'krl:B01');
    const krlTo = await findStopByExternalId(request, 'Juanda', 'krl:B05');

    const checkMode = async (fromStop, toStop, mode, departAt, fareRegex, expectPromo) => {
      await page.unrouteAll({ behavior: 'ignoreErrors' });
      await pinDepartAt(page, fromStop.id, toStop.id, departAt);
      const planned = waitForPlan(page, fromStop.id, toStop.id);
      await page.goto('/?' + new URLSearchParams({ from: String(fromStop.id), to: String(toStop.id), at: '10:00', modes: mode }));
      const res = await planned;
      expect(res.ok()).toBe(true);
      await expect(page.getByText(fareRegex).first()).toBeVisible();
      const promoLocator = page.getByText(/Total tarif perencana rute tidak memperhitungkan promo ini/i);
      if (expectPromo) {
        await expect(promoLocator.first()).toBeVisible();
      } else {
        await expect(promoLocator).toHaveCount(0);
      }
    };

    await checkMode(mrtFrom, mrtTo, 'mrt', '2027-01-01T10:00:00+07:00', /Rp7\.000/, true);
    await checkMode(mrtFrom, mrtTo, 'mrt', '2027-01-02T10:00:00+07:00', /Rp7\.000/, false);
    await checkMode(ljFrom, ljTo, 'lrt', '2027-01-01T10:00:00+07:00', /Rp5\.000/, true);
    await checkMode(ljFrom, ljTo, 'lrt', '2027-01-02T10:00:00+07:00', /Rp5\.000/, false);
    await checkMode(krlFrom, krlTo, 'krl', '2027-01-01T10:00:00+07:00', /Rp3\.000/, false);

    await expectNoPageHorizontalOverflow(page, 'jakarta-2027-rail');
  });
});

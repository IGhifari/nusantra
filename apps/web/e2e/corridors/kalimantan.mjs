import { test, expect } from '@playwright/test';
import {
  expectNoPageHorizontalOverflow,
  findStop,
  waitForPlan,
} from '../helpers/corridorHelpers.mjs';

export function registerKalimantanCorridorTests() {
  test('limited Kalimantan inventory explains unavailable boarding in both directions', async ({ page, request }) => {
    for (const [region, mode, name, reference] of [
      ['kalsel', 'trans_banjarbakula', 'Bandara Syamsudin Noor', 'Terminal Gambut Barakat KM17'],
      ['kalsel', 'trans_banjarbakula', 'Simpang Empat Banjarbaru', 'Terminal Gambut Barakat KM17'],
      ['kaltim', 'bacitra', 'Melawai Balikpapan', 'Pelabuhan Semayang'],
    ]) {
      const a = await findStop(request, { region, mode, q: name });
      const b = await findStop(request, { region, mode, q: reference });
      for (const [from, to] of [[a, b], [b, a]]) {
        const planned = waitForPlan(page, from.id, to.id);
        await page.goto('/?' + new URLSearchParams({ from: from.id, to: to.id, at: '09:00' }));
        const response = await planned;
        expect(response.ok()).toBe(true);
        const data = await response.json();
        expect(data.routes).toEqual([]);
        expect(data.next_service_at).toBeNull();
        expect(data.service_notice).toContain('belum terverifikasi');
        expect(data.depart_zone_label).toBe('WITA');
        await expect(page.getByText(data.service_notice, { exact: true })).toBeVisible();
        await expect(page.getByRole('button', { name: /Coba jam/ })).toHaveCount(0);
        await expectNoPageHorizontalOverflow(page, name);
      }
    }
  });

  test('Kalbar DAMRI Pontianak to Singkawang plans WIB schedule, unavailable fare, missed-service notice, and deferred reverse', async ({ page, request }) => {
    const ambawang = await findStop(request, { region: 'kalbar', mode: 'damri', q: 'ALBN Sei Ambawang (DAMRI)' });
    const singkawang = await findStop(request, { region: 'kalbar', mode: 'damri', q: 'DAMRI Singkawang Grand Mall' });

    // Active outbound 07:30 WIB -> DM-PNK-SKW (240m ride, fare_unavailable)
    const planned = waitForPlan(page, ambawang.id, singkawang.id);
    await page.goto('/?' + new URLSearchParams({ from: ambawang.id, to: singkawang.id, at: '07:30' }));
    const outRes = await planned;
    expect(outRes.ok()).toBe(true);
    const outData = await outRes.json();
    expect(outData.depart_zone_label).toBe('WIB');
    expect(outData.routes.length).toBeGreaterThanOrEqual(1);
    expect(outData.routes[0].legs[0].route_code).toBe('DM-PNK-SKW');
    expect(outData.routes[0].legs[0].est_ride_minutes).toBe(240);
    expect(outData.routes[0].total_est_fare_idr).toBe(110000);
    expect(outData.routes[0].fare_estimated).toBe(true);
    expect(outData.routes[0].fare_unavailable).toBeUndefined();
    await expect(page.getByText('DM-PNK-SKW').first()).toBeVisible();
    await expectNoPageHorizontalOverflow(page, 'kalbar-damri-outbound');

    // Missed 08:05 WIB -> provisional next_service_at 08:00
    const missedWait = waitForPlan(page, ambawang.id, singkawang.id);
    await page.goto('/?' + new URLSearchParams({ from: ambawang.id, to: singkawang.id, at: '08:05' }));
    const missedData = await (await missedWait).json();
    expect(missedData.routes).toEqual([]);
    expect(missedData.next_service_at).toBe('08:00');
    await expect(page.getByRole('button', { name: /Coba jam 08:00/ })).toBeVisible();

    // Deferred reverse Singkawang -> Ambawang
    const revWait = waitForPlan(page, singkawang.id, ambawang.id);
    await page.goto('/?' + new URLSearchParams({ from: singkawang.id, to: ambawang.id, at: '07:30' }));
    const revData = await (await revWait).json();
    expect(revData.routes).toEqual([]);
  });

  test('Kalteng DAMRI Palangka Raya to Pangkalan Bun plans WIB schedule, unavailable fare, and missed-service notice', async ({ page, request }) => {
    const wagara = await findStop(request, { region: 'kalteng', mode: 'damri', q: 'Terminal Tipe A W.A. Gara' });
    const pkb = await findStop(request, { region: 'kalteng', mode: 'damri', q: 'Terminal Natai Suka Pangkalan Bun (DAMRI)' });

    // Outbound 07:30 WIB -> DM-PR-PKB (630m ride, fare_unavailable)
    const planned = waitForPlan(page, wagara.id, pkb.id);
    await page.goto('/?' + new URLSearchParams({ from: wagara.id, to: pkb.id, at: '07:30' }));
    const outRes = await planned;
    expect(outRes.ok()).toBe(true);
    const outData = await outRes.json();
    expect(outData.depart_zone_label).toBe('WIB');
    expect(outData.routes.length).toBeGreaterThanOrEqual(1);
    expect(outData.routes[0].legs[0].route_code).toBe('DM-PR-PKB');
    expect(outData.routes[0].legs[0].est_ride_minutes).toBe(630);
    expect(outData.routes[0].total_est_fare_idr).toBe(220000);
    expect(outData.routes[0].fare_estimated).toBe(true);
    expect(outData.routes[0].fare_unavailable).toBeUndefined();
    await expect(page.getByText('DM-PR-PKB').first()).toBeVisible();
    await expectNoPageHorizontalOverflow(page, 'kalteng-damri-outbound');

    // Missed 20:05 WIB -> provisional next_service_at 08:00
    const missedWait = waitForPlan(page, wagara.id, pkb.id);
    await page.goto('/?' + new URLSearchParams({ from: wagara.id, to: pkb.id, at: '20:05' }));
    const missedData = await (await missedWait).json();
    expect(missedData.routes).toEqual([]);
    expect(missedData.next_service_at).toBe('08:00');
    await expect(page.getByRole('button', { name: /Coba jam 08:00/ })).toBeVisible();
  });

  test('Kalsel Airport DAMRI plans WITA schedule, Rp75.000 estimated fare, and missed-service notice', async ({ page, request }) => {
    const airport = await findStop(request, { region: 'kalsel', mode: 'damri', q: 'Bandara Syamsudin Noor (DAMRI)' });
    const siring = await findStop(request, { region: 'kalsel', mode: 'damri', q: 'Siring Km 0 Banjarmasin (DAMRI)' });

    // Outbound 09:00 WITA -> DM-BDJ (09:30 departure, 60m ride, Rp75.000 estimated)
    const planned = waitForPlan(page, airport.id, siring.id);
    await page.goto('/?' + new URLSearchParams({ from: airport.id, to: siring.id, at: '09:00' }));
    const outRes = await planned;
    expect(outRes.ok()).toBe(true);
    const outData = await outRes.json();
    expect(outData.depart_zone_label).toBe('WITA');
    expect(outData.routes.length).toBeGreaterThanOrEqual(1);
    expect(outData.routes[0].legs[0].route_code).toBe('DM-BDJ');
    expect(outData.routes[0].total_est_fare_idr).toBe(75000);
    await expect(page.getByText('DM-BDJ').first()).toBeVisible();
    await expectNoPageHorizontalOverflow(page, 'kalsel-airport-damri');

    // Missed 19:05 WITA -> provisional next_service_at 09:30
    const missedWait = waitForPlan(page, airport.id, siring.id);
    await page.goto('/?' + new URLSearchParams({ from: airport.id, to: siring.id, at: '19:05' }));
    const missedData = await (await missedWait).json();
    expect(missedData.routes).toEqual([]);
    expect(missedData.next_service_at).toBe('09:30');
    await expect(page.getByRole('button', { name: /Coba jam 09:30/ })).toBeVisible();
  });

  test('Kaltim ASDP Kariangau to Penajam ferry plans 24h WITA service and Rp19.600 estimated foot-passenger fare', async ({ page, request }) => {
    const kariangau = await findStop(request, { region: 'kaltim', mode: 'kapal_feri', q: 'Pelabuhan Ferry Kariangau (ASDP)' });
    const penajam = await findStop(request, { region: 'kaltim', mode: 'kapal_feri', q: 'Pelabuhan Ferry Penajam (ASDP)' });

    const planned = waitForPlan(page, kariangau.id, penajam.id);
    await page.goto('/?' + new URLSearchParams({ from: kariangau.id, to: penajam.id, at: '23:30' }));
    const res = await planned;
    expect(res.ok()).toBe(true);
    const data = await res.json();
    expect(data.depart_zone_label).toBe('WITA');
    expect(data.routes.length).toBeGreaterThanOrEqual(1);
    expect(data.routes[0].legs[0].route_code).toBe('FERI-KPN');
    expect(data.routes[0].legs[0].est_ride_minutes).toBe(60);
    expect(data.routes[0].total_est_fare_idr).toBe(19600);
    await expect(page.getByText('FERI-KPN').first()).toBeVisible();
    await expectNoPageHorizontalOverflow(page, 'kaltim-ferry-kariangau-penajam');
  });

  test('Kaltara Tarakan to Tanjung Selor speedboat plans daytime WITA service, Rp145.000 fare, and after-hours notice', async ({ page, request }) => {
    const tarakan = await findStop(request, { region: 'kaltara', mode: 'kapal_feri', q: 'Pelabuhan Tengkayu I / SDF Tarakan (Speedboat)' });
    const tanjungSelor = await findStop(request, { region: 'kaltara', mode: 'kapal_feri', q: 'Pelabuhan Kayan II Tanjung Selor (Speedboat)' });

    const planned = waitForPlan(page, tarakan.id, tanjungSelor.id);
    await page.goto('/?' + new URLSearchParams({ from: tarakan.id, to: tanjungSelor.id, at: '09:00' }));
    const res = await planned;
    expect(res.ok()).toBe(true);
    const data = await res.json();
    expect(data.depart_zone_label).toBe('WITA');
    expect(data.routes.length).toBeGreaterThanOrEqual(1);
    expect(data.routes[0].legs[0].route_code).toBe('SB-TRK-TJS');
    expect(data.routes[0].legs[0].est_ride_minutes).toBe(80);
    expect(data.routes[0].total_est_fare_idr).toBe(145000);
    await expect(page.getByText(/145\.000/).first()).toBeVisible();
    await expectNoPageHorizontalOverflow(page, 'kaltara-speedboat');

    // Near-closing boundary 16:00 WITA (16:00 + 15m est wait = 16:15 > 16:10 close) -> provisional next_service_at 07:00
    const afterWait = waitForPlan(page, tarakan.id, tanjungSelor.id);
    await page.goto('/?' + new URLSearchParams({ from: tarakan.id, to: tanjungSelor.id, at: '16:00' }));
    const afterData = await (await afterWait).json();
    expect(afterData.routes).toEqual([]);
    expect(afterData.next_service_at).toBe('07:00');
    await expect(page.getByRole('button', { name: /Coba jam 07:00/ })).toBeVisible();
  });

  test('Kalimantan interregional DAMRI Gambut to Batu Ampar plans cross-province WITA journey and Rp310.000 fare', async ({ page, request }) => {
    const gambut = await findStop(request, { region: 'kalsel', q: 'DAMRI Gambut Barakat' });
    const batuAmpar = await findStop(request, { region: 'kaltim', q: 'Terminal Batu Ampar' });

    const planned = waitForPlan(page, gambut.id, batuAmpar.id);
    await page.goto('/?' + new URLSearchParams({ from: gambut.id, to: batuAmpar.id, at: '09:30' }));
    const res = await planned;
    expect(res.ok()).toBe(true);
    const data = await res.json();
    expect(data.depart_zone_label).toBe('WITA');
    expect(data.routes.length).toBeGreaterThanOrEqual(1);
    expect(data.routes[0].legs[0].route_code).toBe('DM-BJM-BPN');
    expect(data.routes[0].total_est_fare_idr).toBe(310000);
    await expect(page.getByText('DM-BJM-BPN').first()).toBeVisible();
    await expectNoPageHorizontalOverflow(page, 'kalimantan-interregional-bjm-bpn');
  });
}

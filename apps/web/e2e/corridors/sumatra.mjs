import { test, expect } from '@playwright/test';
import {
  expectNoPageHorizontalOverflow,
  findStop,
  waitForPlan,
} from '../helpers/corridorHelpers.mjs';

export function registerSumatraCorridorTests() {
  test('Jambi DAMRI Palembang to Alam Barajo plans overnight WIB journey, Rp150.000 fare, and deferred reverse', async ({ page, request }) => {
    const palembang = await findStop(request, { region: 'sumbagsel', mode: 'damri', q: 'Pool DAMRI KM 9 / Alang-Alang Lebar Palembang' });
    const jambi = await findStop(request, { region: 'jambi', mode: 'damri', q: 'Terminal Alam Barajo Jambi (DAMRI)' });

    const planned = waitForPlan(page, palembang.id, jambi.id);
    await page.goto('/?' + new URLSearchParams({ from: palembang.id, to: jambi.id, at: '19:30' }));
    const res = await planned;
    expect(res.ok()).toBe(true);
    const data = await res.json();
    expect(data.depart_zone_label).toBe('WIB');
    expect(data.routes.length).toBeGreaterThanOrEqual(1);
    expect(data.routes[0].legs[0].route_code).toBe('DM-PLM-JMB');
    expect(data.routes[0].total_est_fare_idr).toBe(150000);
    await expect(page.getByText('DM-PLM-JMB').first()).toBeVisible();
    await expectNoPageHorizontalOverflow(page, 'jambi-damri-palembang');

    // Deferred reverse Jambi -> Palembang
    const revWait = waitForPlan(page, jambi.id, palembang.id);
    await page.goto('/?' + new URLSearchParams({ from: jambi.id, to: palembang.id, at: '19:30' }));
    const revData = await (await revWait).json();
    expect(revData.routes).toEqual([]);
  });

  test('Lampung Airport Shuttle plans WIB journey, Rp25.000 fare, and after-closing notice', async ({ page, request }) => {
    const airport = await findStop(request, { region: 'sumbagsel', mode: 'bus_antarkota', q: 'Bandara Radin Inten II (Bus Bandara)' });
    const tkg = await findStop(request, { region: 'sumbagsel', mode: 'damri', q: 'Pool DAMRI Tanjung Karang (Jl. Kota Raja)' });

    const planned = waitForPlan(page, airport.id, tkg.id);
    await page.goto('/?' + new URLSearchParams({ from: airport.id, to: tkg.id, at: '09:00' }));
    const res = await planned;
    expect(res.ok()).toBe(true);
    const data = await res.json();
    expect(data.depart_zone_label).toBe('WIB');
    expect(data.routes.length).toBeGreaterThanOrEqual(1);
    expect(data.routes[0].legs[0].route_code).toBe('TLP-TKG');
    expect(data.routes[0].total_est_fare_idr).toBe(25000);
    await expect(page.getByText(/25\.000/).first()).toBeVisible();
    await expectNoPageHorizontalOverflow(page, 'lampung-airport-shuttle');

    // Near-closing 20:40 WIB (20:40 + 30m wait = 21:10 > 21:00 close) -> next_service_at 04:30
    const closedWait = waitForPlan(page, airport.id, tkg.id);
    await page.goto('/?' + new URLSearchParams({ from: airport.id, to: tkg.id, at: '20:40' }));
    const closedData = await (await closedWait).json();
    expect(closedData.routes).toEqual([]);
    expect(closedData.next_service_at).toBe('04:30');
  });

  test('Aceh Trans Koetaradja 2A plans WIB airport journey, Rp0 subsidized fare, and after-closing notice', async ({ page, request }) => {
    const city = await findStop(request, { region: 'aceh', mode: 'bus_antarkota', q: 'Pusat Kota / Masjid Raya Baiturrahman (Trans Koetaradja)' });
    const sim = await findStop(request, { region: 'aceh', mode: 'bus_antarkota', q: 'Bandara Sultan Iskandar Muda (Trans Koetaradja)' });

    const planned = waitForPlan(page, city.id, sim.id);
    await page.goto('/?' + new URLSearchParams({ from: city.id, to: sim.id, at: '09:00' }));
    const res = await planned;
    expect(res.ok()).toBe(true);
    const data = await res.json();
    expect(data.depart_zone_label).toBe('WIB');
    expect(data.routes.length).toBeGreaterThanOrEqual(1);
    expect(data.routes[0].legs[0].route_code).toBe('TKR-2A');
    expect(data.routes[0].total_est_fare_idr).toBe(0);
    expect(data.routes[0].fare_unavailable).toBeFalsy();
    await expectNoPageHorizontalOverflow(page, 'aceh-airport-shuttle');

    // Near-closing 17:50 WIB (17:50 + 15m wait = 18:05 > 18:00 close) -> next_service_at 06:00
    const closedWait = waitForPlan(page, city.id, sim.id);
    await page.goto('/?' + new URLSearchParams({ from: city.id, to: sim.id, at: '17:50' }));
    const closedData = await (await closedWait).json();
    expect(closedData.routes).toEqual([]);
    expect(closedData.next_service_at).toBe('06:00');
  });

  test('Sumbar DAMRI BIM to Bukittinggi plans WIB journey, Rp25.000 fare, and missed-service notice', async ({ page, request }) => {
    const bim = await findStop(request, { region: 'sumbar', mode: 'damri', q: 'Bandara Internasional Minangkabau (DAMRI)' });
    const bkt = await findStop(request, { region: 'sumbar', mode: 'damri', q: 'Bukittinggi Jam Gadang / Lapangan Kantin (DAMRI)' });

    const planned = waitForPlan(page, bim.id, bkt.id);
    await page.goto('/?' + new URLSearchParams({ from: bim.id, to: bkt.id, at: '08:30' }));
    const res = await planned;
    expect(res.ok()).toBe(true);
    const data = await res.json();
    expect(data.depart_zone_label).toBe('WIB');
    expect(data.routes.length).toBeGreaterThanOrEqual(1);
    expect(data.routes[0].legs[0].route_code).toBe('DM-BIM-BKT');
    expect(data.routes[0].total_est_fare_idr).toBe(25000);
    await expect(page.getByText('DM-BIM-BKT').first()).toBeVisible();
    await expectNoPageHorizontalOverflow(page, 'sumbar-damri-bim-bukittinggi');

    // Missed 09:05 WIB -> next_service_at 09:00
    const missedWait = waitForPlan(page, bim.id, bkt.id);
    await page.goto('/?' + new URLSearchParams({ from: bim.id, to: bkt.id, at: '09:05' }));
    const missedData = await (await missedWait).json();
    expect(missedData.routes).toEqual([]);
    expect(missedData.next_service_at).toBe('09:00');
  });

  test('Sumut DAMRI KNO to Plaza Medan Fair plans WIB journey, Rp40.000 fare, and after-closing notice', async ({ page, request }) => {
    const kno = await findStop(request, { region: 'sumut', mode: 'damri', q: 'Bandara Internasional Kualanamu (DAMRI)' });
    const pmf = await findStop(request, { region: 'sumut', mode: 'damri', q: 'Plaza Medan Fair (DAMRI)' });

    const planned = waitForPlan(page, kno.id, pmf.id);
    await page.goto('/?' + new URLSearchParams({ from: kno.id, to: pmf.id, at: '07:30' }));
    const res = await planned;
    expect(res.ok()).toBe(true);
    const data = await res.json();
    expect(data.depart_zone_label).toBe('WIB');
    expect(data.routes.length).toBeGreaterThanOrEqual(1);
    expect(data.routes[0].legs[0].route_code).toBe('DM-KNO-PMF');
    expect(data.routes[0].total_est_fare_idr).toBe(40000);
    await expect(page.getByText('DM-KNO-PMF').first()).toBeVisible();
    await expect(page.getByText('24.2 km', { exact: true }).first()).toBeVisible();
    await expect(page.getByText(/estimasi garis lurus/).first()).toBeVisible();
    await expectNoPageHorizontalOverflow(page, 'sumut-damri-kno-pmf');

    const midnight = waitForPlan(page, kno.id, pmf.id, '23:59');
    await page.goto('/?' + new URLSearchParams({ from: kno.id, to: pmf.id, at: '23:59' }));
    const late = await (await midnight).json();
    expect(late.routes).toEqual([]);
    expect(late.next_service_at).toBe('08:00');
    await expect(page.getByText(/08:00 WIB/).first()).toBeVisible();

    // Reverse after 19:00 WIB closing -> next_service_at 04:00
    const closedWait = waitForPlan(page, pmf.id, kno.id);
    await page.goto('/?' + new URLSearchParams({ from: pmf.id, to: kno.id, at: '19:30' }));
    const closedData = await (await closedWait).json();
    expect(closedData.routes).toEqual([]);
    expect(closedData.next_service_at).toBe('04:00');
  });
}

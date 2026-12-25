import { test, expect } from '@playwright/test';
import { API_BASE_URL } from '../helpers/testEnv.mjs';
import {
  expectNoPageHorizontalOverflow,
  findStop,
  pinDepartAt,
  waitForPlan,
} from '../helpers/corridorHelpers.mjs';

export function registerMalukuCorridorTests() {
  test('North Maluku KM Express Cantika 08 plans WIT journey, Rp65.000 estimated fare, warning, and Fri-Sun exclusion', async ({ page, request }) => {
    const regionsRes = await request.get(API_BASE_URL + '/api/regions');
    expect(regionsRes.ok()).toBe(true);
    const { regions } = await regionsRes.json();
    const malut = regions.find((r) => r.code === 'malut');
    expect(malut).toBeTruthy();
    expect(malut.timezone).toBe('Asia/Jayapura');
    expect(malut.coverage.classification).toBe('partial_network');

    const ay = await findStop(request, { region: 'malut', mode: 'kapal_feri', q: 'Pelabuhan Ahmad Yani (Ternate)' });
    const gr = await findStop(request, { region: 'malut', mode: 'kapal_feri', q: 'Pelabuhan Guraping (Sofifi)' });

    // Use deterministic Monday 2026-12-21 06:30 WIT against the live backend regardless of host weekday
    await pinDepartAt(page, ay.id, gr.id, '2026-12-21T06:30:00+09:00');

    const planned = waitForPlan(page, ay.id, gr.id);
    await page.goto('/?' + new URLSearchParams({ from: ay.id, to: gr.id, at: '06:30' }));
    const res = await planned;
    expect(res.ok()).toBe(true);
    const data = await res.json();
    expect(data.depart_zone_label).toBe('WIT');
    expect(data.routes).toHaveLength(1);
    expect(data.routes[0].total_est_fare_idr).toBe(65000);
    expect(data.routes[0].fare_estimated).toBe(true);
    expect(data.routes[0].arrival_zone_label).toBe('WIT');
    await expect(page.getByText('EC08-TTE-SOF').first()).toBeVisible();
    await expect(page.getByRole('article', { name: /Rute aktif/ }).getByText(/WIT/).first()).toBeVisible();
    await expect(page.getByText(/65\.000/).first()).toBeVisible();
    await expect(page.getByText(/Februari 2026/).first()).toBeVisible();
    await expectNoPageHorizontalOverflow(page, 'malut-cantika-08');

    // Verify Friday exclusion directly via API
    const friRes = await request.get(API_BASE_URL + '/api/routes/plan?' + new URLSearchParams({
      from: ay.id, to: gr.id, depart_at: '2026-12-25T06:30:00+09:00',
    }));
    expect(friRes.ok()).toBe(true);
    const friData = await friRes.json();
    expect(friData.routes).toEqual([]);
    expect(friData.next_service_at).toBe('07:00');
    expect(friData.depart_zone_label).toBe('WIT');
  });

  test('Maluku ASDP Hunimua to Waipirit plans WIT ferry, Rp27.500 estimated fare, daily regular window, and blocks unverified overnight hours', async ({ page, request }) => {
    const hunimua = await findStop(request, { region: 'maluku', mode: 'kapal_feri', q: 'Pelabuhan Penyeberangan Hunimua (Liang)' });
    const waipirit = await findStop(request, { region: 'maluku', mode: 'kapal_feri', q: 'Pelabuhan Penyeberangan Waipirit' });

    // Use deterministic weekday Monday 2026-12-21 08:00 WIT against the live backend
    await pinDepartAt(page, hunimua.id, waipirit.id, '2026-12-21T08:00:00+09:00');

    const planned = waitForPlan(page, hunimua.id, waipirit.id);
    await page.goto('/?' + new URLSearchParams({ from: hunimua.id, to: waipirit.id, at: '08:00' }));
    const res = await planned;
    expect(res.ok()).toBe(true);
    const data = await res.json();
    expect(data.depart_zone_label).toBe('WIT');
    expect(data.routes).toHaveLength(1);
    expect(data.routes[0].total_est_fare_idr).toBe(27500);
    expect(data.routes[0].fare_estimated).toBe(true);
    expect(data.routes[0].arrival_zone_label).toBe('WIT');
    await expect(page.getByText('FERI-HW').first()).toBeVisible();
    await expect(page.getByRole('article', { name: /Rute aktif/ }).getByText(/WIT/).first()).toBeVisible();
    await expect(page.getByText(/27\.500/).first()).toBeVisible();
    await expect(page.getByText(/Ferizy/).first()).toBeVisible();
    await expectNoPageHorizontalOverflow(page, 'maluku-hunimua-waipirit');

    // Verify after-closing (21:00 WIT) & unverified overnight (Sat 02:00 WIT) blocked, while weekend daytime (Sat 10:00 WIT) operates
    const lateWeekday = await request.get(API_BASE_URL + '/api/routes/plan?' + new URLSearchParams({
      from: hunimua.id, to: waipirit.id, depart_at: '2026-12-21T21:00:00+09:00',
    }));
    expect((await lateWeekday.json()).routes).toEqual([]);

    const satNight = await request.get(API_BASE_URL + '/api/routes/plan?' + new URLSearchParams({
      from: hunimua.id, to: waipirit.id, depart_at: '2026-12-26T02:00:00+09:00',
    }));
    const satNightData = await satNight.json();
    expect(satNightData.routes).toEqual([]);
    expect(satNightData.next_service_at).toBe('05:30');

    const satDay = await request.get(API_BASE_URL + '/api/routes/plan?' + new URLSearchParams({
      from: hunimua.id, to: waipirit.id, depart_at: '2026-12-26T10:00:00+09:00',
    }));
    const satDayData = await satDay.json();
    expect(satDayData.routes).toHaveLength(1);
    expect(satDayData.routes[0].total_est_fare_idr).toBe(27500);
  });

  test('North Maluku KM Express Cantika 08 Ternate to Jailolo plans Fri-Sun WIT journey, Rp100.000 estimated fare, and excludes Mon-Thu', async ({ page, request }) => {
    const ahmadYani = await findStop(request, { region: 'malut', mode: 'kapal_feri', q: 'Pelabuhan Ahmad Yani (Ternate)' });
    const jailolo = await findStop(request, { region: 'malut', mode: 'kapal_feri', q: 'Pelabuhan Jailolo' });

    // Use deterministic Friday 2026-12-25 07:45 WIT against the live backend
    await pinDepartAt(page, ahmadYani.id, jailolo.id, '2026-12-25T07:45:00+09:00');

    const planned = waitForPlan(page, ahmadYani.id, jailolo.id);
    await page.goto('/?' + new URLSearchParams({ from: ahmadYani.id, to: jailolo.id, at: '07:45' }));
    const res = await planned;
    expect(res.ok()).toBe(true);
    const data = await res.json();
    expect(data.depart_zone_label).toBe('WIT');
    expect(data.routes).toHaveLength(1);
    expect(data.routes[0].total_est_fare_idr).toBe(100000);
    expect(data.routes[0].fare_estimated).toBe(true);
    expect(data.routes[0].est_arrival_local).toBe('08:55');
    expect(data.routes[0].arrival_zone_label).toBe('WIT');
    await expect(page.getByText('EC08-TTE-JLO').first()).toBeVisible();
    await expect(page.getByRole('article', { name: /Rute aktif/ }).getByText(/WIT/).first()).toBeVisible();
    await expect(page.getByText(/100\.000/).first()).toBeVisible();
    await expectNoPageHorizontalOverflow(page, 'malut-cantika-08-jailolo');

    // Verify Monday exclusion (vessel serves Sofifi Mon-Thu) via live API
    const monExcluded = await request.get(API_BASE_URL + '/api/routes/plan?' + new URLSearchParams({
      from: ahmadYani.id, to: jailolo.id, depart_at: '2026-12-21T07:30:00+09:00',
    }));
    const monData = await monExcluded.json();
    expect(monData.routes).toEqual([]);
    expect(monData.next_service_at).toBe('08:00');
    expect(monData.depart_zone_label).toBe('WIT');
  });
}

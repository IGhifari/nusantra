import { test, expect } from '@playwright/test';
import { API_BASE_URL } from '../helpers/testEnv.mjs';
import {
  expectNoPageHorizontalOverflow,
  findStop,
  pinDepartAt,
  waitForPlan,
} from '../helpers/corridorHelpers.mjs';

export function registerPapuaCorridorTests() {
  test('Papua Sorong–Waisai Belibis ferry plans bidirectional WIT schedules, Rp175.000 estimated fare, warning, and missed-departure notice', async ({ page, request }) => {
    const regionsRes = await request.get(API_BASE_URL + '/api/regions');
    expect(regionsRes.ok()).toBe(true);
    const { regions } = await regionsRes.json();
    const sorong = regions.find((r) => r.code === 'sorong');
    expect(sorong).toBeTruthy();
    expect(sorong.timezone).toBe('Asia/Jayapura');
    expect(sorong.coverage.classification).toBe('limited_corridor');

    const waisai = await findStop(request, { region: 'sorong', mode: 'kapal_feri', q: 'Pelabuhan Waisai' });
    const rakyat = await findStop(request, { region: 'sorong', mode: 'kapal_feri', q: 'Pelabuhan Rakyat Sorong' });

    // Direction 0: Waisai -> Pelabuhan Rakyat Sorong (14:00 WIT -> est. 16:00 WIT)
    await pinDepartAt(page, waisai.id, rakyat.id, '2026-12-21T13:30:00+09:00');
    const plannedOut = waitForPlan(page, waisai.id, rakyat.id);
    await page.goto('/?' + new URLSearchParams({ from: waisai.id, to: rakyat.id, at: '13:30' }));
    const resOut = await plannedOut;
    expect(resOut.ok()).toBe(true);
    const dataOut = await resOut.json();
    expect(dataOut.depart_zone_label).toBe('WIT');
    expect(dataOut.routes).toHaveLength(1);
    expect(dataOut.routes[0].total_est_fare_idr).toBe(175000);
    expect(dataOut.routes[0].fare_estimated).toBe(true);
    expect(dataOut.routes[0].arrival_zone_label).toBe('WIT');
    await expect(page.getByText('BELIBIS-WAI-SOQ').first()).toBeVisible();
    await expect(page.getByRole('article', { name: /Rute aktif/ }).getByText(/WIT/).first()).toBeVisible();
    await expect(page.getByText(/175\.000/).first()).toBeVisible();
    await expect(page.getByText(/2–3 jam/).first()).toBeVisible();
    await expectNoPageHorizontalOverflow(page, 'sorong-waisai-belibis');

    // Direction 1: Pelabuhan Rakyat Sorong -> Waisai (09:00 WIT -> est. 11:00 WIT) via API
    const revRes = await request.get(API_BASE_URL + '/api/routes/plan?' + new URLSearchParams({
      from: rakyat.id, to: waisai.id, depart_at: '2026-12-21T08:30:00+09:00',
    }));
    expect(revRes.ok()).toBe(true);
    const revData = await revRes.json();
    expect(revData.routes).toHaveLength(1);
    expect(revData.routes[0].est_arrival_local).toBe('11:00');
    expect(revData.routes[0].total_est_fare_idr).toBe(175000);

    // Missed 14:01 WIT -> no route, next service tomorrow 14:00 WIT
    const missedRes = await request.get(API_BASE_URL + '/api/routes/plan?' + new URLSearchParams({
      from: waisai.id, to: rakyat.id, depart_at: '2026-12-21T14:01:00+09:00',
    }));
    expect(missedRes.ok()).toBe(true);
    const missedData = await missedRes.json();
    expect(missedData.routes).toEqual([]);
    expect(missedData.next_service_at).toBe('14:00');
  });

  test('Papua Teluk Cenderawasih ASDP KMP Masirei plans weekly Tuesday WIT overnight service, unavailable fare, warning, and non-Tuesday notice', async ({ page, request }) => {
    const regionsRes = await request.get(API_BASE_URL + '/api/regions');
    expect(regionsRes.ok()).toBe(true);
    const { regions } = await regionsRes.json();
    const cend = regions.find((r) => r.code === 'cenderawasih');
    expect(cend).toBeTruthy();
    expect(cend.timezone).toBe('Asia/Jayapura');
    expect(cend.coverage.classification).toBe('limited_corridor');

    const serui = await findStop(request, { region: 'cenderawasih', mode: 'kapal_feri', q: 'Pelabuhan Serui' });
    const waren = await findStop(request, { region: 'cenderawasih', mode: 'kapal_feri', q: 'Pelabuhan Waren' });
    const nabire = await findStop(request, { region: 'cenderawasih', mode: 'kapal_feri', q: 'Pelabuhan Penyeberangan Nabire' });

    // Tuesday Serui -> Waren -> Nabire through-trip (13:00 WIT -> Wed 06:00 WIT)
    await pinDepartAt(page, serui.id, nabire.id, '2026-12-22T12:30:00+09:00');
    const planned = waitForPlan(page, serui.id, nabire.id);
    await page.goto('/?' + new URLSearchParams({ from: serui.id, to: nabire.id, at: '12:30' }));
    const res = await planned;
    expect(res.ok()).toBe(true);
    const data = await res.json();
    expect(data.depart_zone_label).toBe('WIT');
    expect(data.routes).toHaveLength(1);
    expect(data.routes[0].total_est_fare_idr).toBeNull();
    expect(data.routes[0].fare_unavailable).toBe(true);
    expect(data.routes[0].est_arrival_local).toBe('06:00');
    expect(data.routes[0].arrival_zone_label).toBe('WIT');
    await expect(page.getByText('ASDP-MASIREI').first()).toBeVisible();
    await expect(page.getByRole('article', { name: /Rute aktif/ }).getByText(/WIT/).first()).toBeVisible();
    await expect(page.getByText(/Tarif belum tersedia/i).first()).toBeVisible();
    await expectNoPageHorizontalOverflow(page, 'cenderawasih-asdp-masirei');

    // Non-Tuesday (Monday) -> no route, next Tuesday notice
    const monRes = await request.get(API_BASE_URL + '/api/routes/plan?' + new URLSearchParams({
      from: serui.id, to: waren.id, depart_at: '2026-12-21T12:00:00+09:00',
    }));
    expect(monRes.ok()).toBe(true);
    const monData = await monRes.json();
    expect(monData.routes).toEqual([]);
    expect(monData.next_service_at).toBe('13:00');
  });
}

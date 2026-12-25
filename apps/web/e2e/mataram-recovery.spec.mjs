import { test, expect } from '@playwright/test';
import { API_BASE_URL } from './helpers/testEnv.mjs';

test('Pool Mataram recovery shows WITA catalogue times, estimated fare and no boarding guarantee', async ({ page, request }) => {
  const response = await request.get(`${API_BASE_URL}/api/stops?region=lombok&limit=100`);
  expect(response.ok()).toBeTruthy();
  const body = await response.json();
  const stops = body.stops;
  const from = stops.find(s => s.code === 'DM-MTR');
  const to = stops.find(s => s.code === 'DM-BIZAM');
  expect(from).toBeTruthy();
  expect(to).toBeTruthy();
  await page.goto(`/?from=${from.id}&to=${to.id}&modes=damri&at=08:55`);
  await expect(page.getByText(/\d+ alternatif ditemukan/)).toBeVisible();
  await expect(page.getByText('08:55 WITA', { exact: true })).toBeVisible();
  await expect(page.getByText(/bukan jaminan boarding/).first()).toBeVisible();
  await expect(page.getByText(/35[.]000/).first()).toBeVisible();
  await expect(page.getByText('Jam perkiraan').first()).toBeVisible();
  await expect(page.getByText(/skematis/).first()).toBeVisible();
  await page.goto(`/?from=${from.id}&to=${to.id}&modes=damri&at=15:01`);
  await expect(page.getByText(/Perkiraan perjalanan bus berikutnya menurut katalog operator/)).toBeVisible();
  await expect(page.getByText(/bukan jaminan boarding/).first()).toBeVisible();
});

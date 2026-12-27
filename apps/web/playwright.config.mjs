import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from '@playwright/test';
import {
  API_BASE_URL,
  API_PORT,
  E2E_ADMIN_KEY,
  WEB_BASE_URL,
  WEB_PORT,
  resolveTestDatabaseUrl,
} from './e2e/helpers/testEnv.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const apiDir = path.resolve(__dirname, '..', 'api');
const testDatabaseUrl = resolveTestDatabaseUrl();
const useProdBuild = process.env.E2E_USE_PROD_BUILD === '1';

export default defineConfig({
  testDir: './e2e',
  outputDir: 'test-results',
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  timeout: 45_000,
  expect: {
    timeout: 12_000,
  },
  reporter: [
    ['list'],
    ['html', { outputFolder: 'playwright-report', open: 'never' }],
  ],
  use: {
    baseURL: WEB_BASE_URL,
    locale: 'id-ID',
    timezoneId: 'Asia/Jakarta',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'off',
  },
  projects: [
    {
      name: 'desktop',
      use: {
        browserName: 'chromium',
        viewport: { width: 1280, height: 800 },
      },
    },
    {
      name: 'mobile',
      testMatch: /(a11y|persistence|routes|community|theme-offline-about|sw-update|unified-java|stop-search|regional-coverage|regional-correctness|jakarta-tariff-transition|operating-hours-headway|ui-v2-app-shell|ui-v2-planner-filter|ui-v2-results-timeline|ui-v2-map-stop-detail|ui-v2-community-reports|ui-v2-personalization)\.spec\.mjs/,
      use: {
        browserName: 'chromium',
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
      },
    },
  ],
  webServer: [
    {
      command: useProdBuild ? 'npm run start' : 'npm run build && npm run start',
      cwd: apiDir,
      url: `${API_BASE_URL}/api/health`,
      reuseExistingServer: false,
      timeout: 30_000,
      env: {
        ...process.env,
        NODE_ENV: 'test',
        PORT: API_PORT,
        DATABASE_URL: testDatabaseUrl,
        CORS_ORIGIN: WEB_BASE_URL,
        ADMIN_KEY: E2E_ADMIN_KEY,
        RATE_LIMIT_GLOBAL_PER_MIN: '10000',
        RATE_LIMIT_REPORTS_PER_IP_HOUR: '1000',
        RATE_LIMIT_VOTES_PER_IP_HOUR: '1000',
        RATE_LIMIT_RESOLVE_PER_IP_HOUR: '1000',
        RATE_LIMIT_PLAN_PER_MIN: '1000',
        RATE_LIMIT_NEW_DEVICES_PER_IP_HOUR: '1000',
        RESOLVE_THRESHOLD: '2',
        REPORT_CANCEL_WINDOW_SEC: '30',
      },
    },
    {
      command: useProdBuild
        ? `npm run start -- -p ${WEB_PORT}`
        : `npm run dev -- -p ${WEB_PORT}`,
      cwd: __dirname,
      url: WEB_BASE_URL,
      reuseExistingServer: false,
      timeout: 90_000,
      env: {
        ...process.env,
        NODE_ENV: useProdBuild ? 'production' : 'development',
        NEXT_PUBLIC_API_URL: API_BASE_URL,
      },
    },
  ],
});

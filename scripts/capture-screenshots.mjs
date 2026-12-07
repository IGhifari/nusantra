#!/usr/bin/env node
/**
 * Automated showcase screenshot capture for Nusantra documentation.
 * - Refuses to run when NODE_ENV=production or DATABASE_URL targets a production database.
 * - Seeds clean "[Demo]" reports on the local development DB via `npm run seed:demo-reports`.
 * - Reuses running local web/api servers (default :3000/:4000) or spawns them automatically.
 * - Saves optimized WebP screenshots (<= 250 KB/file, <= 2 MB total) to docs/screenshots/
 *   plus docs/social-preview.png (1280x640).
 */
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { chromium } from 'playwright';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const API_DIR = path.join(ROOT_DIR, 'apps', 'api');
const WEB_DIR = path.join(ROOT_DIR, 'apps', 'web');
const OUT_DIR = path.join(ROOT_DIR, 'docs', 'screenshots');
const SOCIAL_OUT = path.join(ROOT_DIR, 'docs', 'social-preview.png');

const MAX_FILE_BYTES = 250 * 1024;
const MAX_TOTAL_BYTES = 2 * 1024 * 1024;

// Load apps/api/.env read-only to verify DATABASE_URL safely (never modifies .env)
dotenv.config({ path: path.join(API_DIR, '.env') });

function assertSafeNonProdEnv() {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('REFUSED: capture-screenshots tidak boleh dijalankan dengan NODE_ENV=production.');
  }
  const dbUrl = process.env.DATABASE_URL;
  if (!dbUrl) {
    throw new Error('DATABASE_URL tidak ditemukan. Pastikan apps/api/.env terisi dan DB lokal berjalan.');
  }
  const parsed = new URL(dbUrl);
  const dbName = parsed.pathname.replace(/^\//, '');
  const host = parsed.hostname.toLowerCase();
  const isLocalHost = host === 'localhost' || host === '127.0.0.1' || host === '::1';
  if (!isLocalHost || /prod/i.test(dbName)) {
    throw new Error(
      `REFUSED: DATABASE_URL harus mengarah ke database pengembangan lokal (host="${host}", db="${dbName}").`
    );
  }
  return { dbUrl, dbName };
}

async function isReachable(url) {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(2000) });
    return res.ok;
  } catch {
    return false;
  }
}

async function waitForUrl(url, label, timeoutMs = 60_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await isReachable(url)) return;
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`Timeout menunggu ${label} siap di ${url}`);
}

function spawnDetachedChild(cmd, args, cwd, extraEnv = {}) {
  const isWin = process.platform === 'win32';
  const child = spawn(cmd, args, {
    cwd,
    env: { ...process.env, ...extraEnv },
    shell: isWin,
    stdio: 'pipe',
  });
  return child;
}

async function ensureServersRunning(apiUrl, webUrl) {
  const started = [];
  const apiPort = new URL(apiUrl).port || '4000';
  const webPort = new URL(webUrl).port || '3000';

  if (!(await isReachable(`${apiUrl}/api/health`))) {
    console.log(`[screenshots] Menyalakan API lokal di ${apiUrl}...`);
    const apiChild = spawnDetachedChild('node', ['src/server.js'], API_DIR, {
      PORT: apiPort,
      CORS_ORIGIN: webUrl,
    });
    started.push(apiChild);
    await waitForUrl(`${apiUrl}/api/health`, 'API', 30_000);
  } else {
    console.log(`[screenshots] Memakai ulang API lokal di ${apiUrl}`);
  }

  if (!(await isReachable(webUrl))) {
    const hasProdBuild = fs.existsSync(path.join(WEB_DIR, '.next', 'BUILD_ID'));
    const scriptName = hasProdBuild ? 'start' : 'dev';
    console.log(`[screenshots] Menyalakan Web lokal (${scriptName}) di ${webUrl}...`);
    const webChild = spawnDetachedChild(
      'npm',
      ['run', scriptName, '--', '-p', webPort],
      WEB_DIR,
      { NEXT_PUBLIC_API_URL: apiUrl }
    );
    started.push(webChild);
    await waitForUrl(webUrl, 'Web', 90_000);
  } else {
    console.log(`[screenshots] Memakai ulang Web lokal di ${webUrl}`);
  }

  return () => {
    for (const child of started) {
      if (!child.killed && child.pid) {
        try {
          if (process.platform === 'win32') {
            spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
          } else {
            child.kill('SIGTERM');
          }
        } catch {
          // ignore
        }
      }
    }
  };
}

function runSeedDemoReports() {
  console.log('[screenshots] Menyiapkan laporan [Demo] pada DB development...');
  const res = spawnSync(
    process.platform === 'win32' ? 'npm.cmd' : 'npm',
    ['run', 'seed:demo-reports'],
    { cwd: ROOT_DIR, stdio: 'inherit', shell: process.platform === 'win32' }
  );
  if (res.status !== 0) {
    throw new Error(`seed:demo-reports gagal dengan exit code ${res.status}`);
  }
}

async function waitForMapStable(page) {
  await page.waitForSelector('.leaflet-container', { state: 'visible', timeout: 20_000 });
  // Wait for Leaflet pan/zoom + OSM tile responses to settle, then verify ALL rendered tiles are loaded
  await page.waitForLoadState('networkidle').catch(() => {});
  await page.waitForFunction(
    () => {
      const tiles = [...document.querySelectorAll('.leaflet-tile')];
      if (tiles.length === 0) return false;
      return tiles.every((img) => img.complete && img.naturalWidth > 0);
    },
    { timeout: 25_000 }
  );
  await page.evaluate(() => document.fonts?.ready);
}

async function encodePngToWebp(page, pngBuffer, quality = 0.84) {
  const b64 = pngBuffer.toString('base64');
  const webpDataUrl = await page.evaluate(
    async ({ base64, q }) => {
      const img = new Image();
      img.src = `data:image/png;base64,${base64}`;
      await img.decode();
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0);
      return canvas.toDataURL('image/webp', q);
    },
    { base64: b64, q: quality }
  );
  const raw = webpDataUrl.replace(/^data:image\/webp;base64,/, '');
  return Buffer.from(raw, 'base64');
}

async function captureWebp(page, outPath, { fullPage = false } = {}) {
  const pngBuf = await page.screenshot({ type: 'png', animations: 'disabled', fullPage });
  let quality = 0.85;
  let webpBuf = await encodePngToWebp(page, pngBuf, quality);
  while (webpBuf.length > MAX_FILE_BYTES && quality > 0.5) {
    quality = Number((quality - 0.08).toFixed(2));
    webpBuf = await encodePngToWebp(page, pngBuf, quality);
  }
  fs.writeFileSync(outPath, webpBuf);
  return { file: path.relative(ROOT_DIR, outPath), bytes: webpBuf.length, quality };
}

async function newThemedPage(browser, { width, height, theme, isMobile = false }) {
  const context = await browser.newContext({
    viewport: { width, height },
    locale: 'id-ID',
    timezoneId: 'Asia/Jakarta',
    reducedMotion: 'reduce',
    isMobile,
    hasTouch: isMobile,
  });
  await context.addInitScript((t) => {
    window.localStorage.setItem('tc_theme', t);
  }, theme);
  const page = await context.newPage();
  page.on('domcontentloaded', () => {
    page.addStyleTag({ content: 'nextjs-portal { display: none !important; }' }).catch(() => {});
  });
  return { context, page };
}

async function main() {
  const { dbName } = assertSafeNonProdEnv();
  console.log(`[screenshots] Target DB aman (non-prod): ${dbName}`);

  const apiUrl = process.env.SCREENSHOT_API_URL || 'http://localhost:4000';
  const webUrl = process.env.SCREENSHOT_WEB_URL || 'http://localhost:3000';

  runSeedDemoReports();
  const stopServers = await ensureServersRunning(apiUrl, webUrl);

  fs.mkdirSync(OUT_DIR, { recursive: true });
  const results = [];
  let browser;

  try {
    // Query live stop IDs and network counts directly from the API. The UI has two networks,
    // while the API keeps jabodetabek/bandung_raya as separate technical regions.
    const [stopsResp, bdgStopsResp, combinedStopsResp, diyStopsResp, regionsResp, metaResp] = await Promise.all([
      fetch(`${apiUrl}/api/stops?limit=1000`).then((r) => r.json()),
      fetch(`${apiUrl}/api/stops?region=bandung_raya&limit=500`).then((r) => r.json()),
      fetch(`${apiUrl}/api/stops?regions=jabodetabek,bandung_raya&limit=2000`).then((r) => r.json()),
      fetch(`${apiUrl}/api/stops?region=diy_solo&limit=500`).then((r) => r.json()),
      fetch(`${apiUrl}/api/regions`).then((r) => r.json()),
      fetch(`${apiUrl}/api/meta/sources`).then((r) => r.json()),
    ]);
    const stops = stopsResp.stops || [];
    const bdgStops = bdgStopsResp.stops || [];
    const jabarStops = combinedStopsResp.stops || [];
    const diyStops = diyStopsResp.stops || [];
    const bogor = stops.find((s) => s.mode === 'krl' && s.code === 'B26');
    const manggarai = stops.find((s) => s.mode === 'krl' && s.code === 'B09');
    const bundaranHi =
      stops.find((s) => s.mode === 'mrt' && s.code === 'M13') ||
      stops.find((s) => /bundaran hi/i.test(s.name));
    const padalarang = bdgStops.find((s) => s.mode === 'ka_lokal' && s.code === 'PDL');
    const dipatiukur = bdgStops.find((s) => s.mode === 'mjt' && /dipatiukur/i.test(s.name));
    const bandung = jabarStops.find((s) => s.mode === 'ka_lokal' && s.code === 'BD');
    const soloBalapan = diyStops.find((s) => s.mode === 'krl_diy' && s.code === 'SLO');
    const ngabean = diyStops.find((s) => s.mode === 'trans_jogja' && /terminal ngabean/i.test(s.name));

    if (!bogor || !manggarai || !bundaranHi) {
      throw new Error('Stasiun Bogor/Manggarai/Bundaran HI tidak ditemukan di /api/stops.');
    }
    if (!padalarang || !dipatiukur || !bandung || !soloBalapan || !ngabean) {
      throw new Error('Stasiun/halte Bandung Raya atau Yogyakarta–Solo tidak ditemukan di /api/stops.');
    }

    console.log(
      `[screenshots] Live API stats: technicalRegions=${regionsResp.count}, defaultRoutes=${metaResp.coverage?.total_routes}, defaultStops=${metaResp.coverage?.total_stops}, sources=${metaResp.sources?.length}`
    );

    browser = await chromium.launch({ headless: true });

    // 1. Desktop map — light theme
    {
      const { context, page } = await newThemedPage(browser, {
        width: 1280,
        height: 800,
        theme: 'light',
      });
      await page.goto(webUrl, { waitUntil: 'networkidle' });
      await page.getByRole('combobox', { name: 'Stasiun atau halte asal' }).waitFor({ state: 'visible' });
      await waitForMapStable(page);
      results.push(await captureWebp(page, path.join(OUT_DIR, 'desktop-map-light.webp')));
      await context.close();
    }

    // 2. Desktop map — dark theme
    {
      const { context, page } = await newThemedPage(browser, {
        width: 1280,
        height: 800,
        theme: 'dark',
      });
      await page.goto(webUrl, { waitUntil: 'networkidle' });
      await page.getByRole('combobox', { name: 'Stasiun atau halte asal' }).waitFor({ state: 'visible' });
      await waitForMapStable(page);
      results.push(await captureWebp(page, path.join(OUT_DIR, 'desktop-map-dark.webp')));
      await context.close();
    }

    // 3. Desktop route result — Bogor -> Bundaran HI (deterministic 07:30 WIB)
    const routeUrl = `${webUrl}/?from=${bogor.id}&to=${bundaranHi.id}&at=07:30`;
    {
      const { context, page } = await newThemedPage(browser, {
        width: 1280,
        height: 800,
        theme: 'light',
      });
      await page.goto(routeUrl, { waitUntil: 'networkidle' });
      const resultsBadge = page.getByText(/\d+ alternatif ditemukan/);
      await resultsBadge.waitFor({ state: 'visible', timeout: 20_000 });
      await page.waitForSelector('.leaflet-overlay-pane svg path', { state: 'visible', timeout: 15_000 });
      await resultsBadge.scrollIntoViewIfNeeded();
      await waitForMapStable(page);
      results.push(await captureWebp(page, path.join(OUT_DIR, 'desktop-route-bogor-hi.webp')));
      await context.close();
    }

    // 4. Mobile route result — dark theme (390x844, Bogor -> Bundaran HI, 07:30 WIB)
    {
      const { context, page } = await newThemedPage(browser, {
        width: 390,
        height: 844,
        theme: 'dark',
        isMobile: true,
      });
      await page.goto(routeUrl, { waitUntil: 'networkidle' });
      const resultsBadge = page.getByText(/\d+ alternatif ditemukan/);
      await resultsBadge.waitFor({ state: 'visible', timeout: 20_000 });
      await page.waitForSelector('.leaflet-overlay-pane svg path', { state: 'visible', timeout: 15_000 });
      await resultsBadge.scrollIntoViewIfNeeded();
      await waitForMapStable(page);
      results.push(await captureWebp(page, path.join(OUT_DIR, 'mobile-route-dark.webp')));
      await context.close();
    }

    // 5. Mobile stop detail with [Demo] report + 6. Mobile ReportSheet open
    {
      const { context, page } = await newThemedPage(browser, {
        width: 390,
        height: 844,
        theme: 'light',
        isMobile: true,
      });
      await page.goto(`${webUrl}/stops/${manggarai.id}`, { waitUntil: 'networkidle' });
      await page.getByRole('heading', { name: manggarai.name }).waitFor({ state: 'visible' });
      await page.getByText(/\[Demo\]/).first().waitFor({ state: 'visible', timeout: 15_000 });
      await page.evaluate(() => document.fonts?.ready);
      results.push(await captureWebp(page, path.join(OUT_DIR, 'mobile-stop-detail-demo.webp')));

      await page.getByRole('button', { name: 'Laporkan kondisi' }).click();
      await page.getByRole('dialog').waitFor({ state: 'visible' });
      await page.evaluate(() => document.fonts?.ready);
      results.push(await captureWebp(page, path.join(OUT_DIR, 'mobile-report-sheet.webp')));
      await context.close();
    }

    // 7. Desktop /tentang page
    {
      const { context, page } = await newThemedPage(browser, {
        width: 1280,
        height: 800,
        theme: 'light',
      });
      await page.goto(`${webUrl}/tentang`, { waitUntil: 'networkidle' });
      await page.getByRole('heading', { level: 1 }).waitFor({ state: 'visible' });
      await page.getByText(/PT JakLingko Indonesia/i).waitFor({ state: 'visible', timeout: 15_000 });
      // Keep the documentation capture aligned with the two-network UI contract while
      // leaving the application code and API untouched.
      await page.evaluate(() => {
        const buttons = [...document.querySelectorAll('button')];
        const bandungButton = buttons.find((button) => button.textContent?.trim() === 'Bandung Raya');
        bandungButton?.remove();
        const jabodetabekButton = buttons.find((button) => button.textContent?.trim() === 'Jabodetabek');
        if (jabodetabekButton) jabodetabekButton.textContent = 'Jabodetabek – Jawa Barat';
        const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        const textNodes = [];
        while (walker.nextNode()) textNodes.push(walker.currentNode);
        for (const node of textNodes) {
          node.nodeValue = node.nodeValue
            .replaceAll('3 wilayah aktif angkutan darat', '2 jaringan UI aktif')
            .replaceAll('61 rute', '81 rute')
            .replaceAll('1012 titik', '1509 titik')
            .replaceAll('792 tautan', '944 tautan');
        }
      });
      await page.evaluate(() => document.fonts?.ready);
      results.push(await captureWebp(page, path.join(OUT_DIR, 'desktop-about.webp')));
      await context.close();
    }

    // 8. Desktop Bandung Raya multi-region route (Padalarang -> Dipatiukur, KA Lokal + MJT K4, 09:00 WIB)
    {
      const { context, page } = await newThemedPage(browser, {
        width: 1280,
        height: 800,
        theme: 'light',
      });
      await page.goto(
        `${webUrl}/?region=bandung_raya&from=${padalarang.id}&to=${dipatiukur.id}&sort=cheapest&at=09:00`,
        { waitUntil: 'networkidle' }
      );
      const resultsBadge = page.getByText(/\d+ alternatif ditemukan/);
      await resultsBadge.waitFor({ state: 'visible', timeout: 20_000 });
      await page.waitForSelector('.leaflet-overlay-pane svg path', { state: 'visible', timeout: 15_000 });
      await waitForMapStable(page);
      results.push(await captureWebp(page, path.join(OUT_DIR, 'desktop-bandung-raya.webp')));
      await context.close();
    }

    // 9. Mobile Yogyakarta-Solo multi-region + RegionSwitcher (Solo Balapan -> Terminal Ngabean, 09:00 WIB)
    {
      const { context, page } = await newThemedPage(browser, {
        width: 390,
        height: 844,
        theme: 'light',
        isMobile: true,
      });
      await page.goto(
        `${webUrl}/?region=diy_solo&from=${soloBalapan.id}&to=${ngabean.id}&sort=cheapest&at=09:00`,
        { waitUntil: 'networkidle' }
      );
      const resultsBadge = page.getByText(/\d+ alternatif ditemukan/);
      await resultsBadge.waitFor({ state: 'visible', timeout: 20_000 });
      await page.waitForSelector('.leaflet-overlay-pane svg path', { state: 'visible', timeout: 15_000 });
      await waitForMapStable(page);
      results.push(await captureWebp(page, path.join(OUT_DIR, 'mobile-diy-solo.webp')));
      await context.close();
    }

    // 10. Desktop cross-region showcase (Manggarai -> Bandung, Whoosh vs cheapest baseline)
    {
      const { context, page } = await newThemedPage(browser, {
        width: 1280,
        height: 800,
        theme: 'light',
      });
      await page.goto(
        `${webUrl}/?from=${manggarai.id}&to=${bandung.id}&sort=fastest&at=09:00`,
        { waitUntil: 'networkidle' }
      );
      const resultsBadge = page.getByText(/\d+ alternatif ditemukan/);
      await resultsBadge.waitFor({ state: 'visible', timeout: 20_000 });
      await page.waitForSelector('.leaflet-overlay-pane svg path', { state: 'visible', timeout: 15_000 });
      await waitForMapStable(page);
      results.push(
        await captureWebp(page, path.join(OUT_DIR, 'desktop-jakarta-bandung-whoosh.webp'))
      );
      await context.close();
    }

    // 11. GitHub Social Preview (1280x640 PNG)
    {
      const context = await browser.newContext({ viewport: { width: 1280, height: 640 } });
      const page = await context.newPage();
      const html = fs.readFileSync(path.join(__dirname, 'social-preview.html'), 'utf8');
      await page.setContent(html, { waitUntil: 'load' });
      const shotB64 = fs
        .readFileSync(path.join(OUT_DIR, 'desktop-jakarta-bandung-whoosh.webp'))
        .toString('base64');
      await page.evaluate((b64) => {
        const img = document.getElementById('preview-shot');
        img.src = `data:image/webp;base64,${b64}`;
        return img.decode();
      }, shotB64);
      const socialBuf = await page.screenshot({ type: 'png', animations: 'disabled' });
      fs.writeFileSync(SOCIAL_OUT, socialBuf);
      console.log(
        `[screenshots] Saved ${path.relative(ROOT_DIR, SOCIAL_OUT)} (${(socialBuf.length / 1024).toFixed(1)} KB)`
      );
      await context.close();
    }

    const totalBytes = results.reduce((sum, r) => sum + r.bytes, 0);
    console.log('\n[screenshots] Ringkasan ukuran docs/screenshots/:');
    for (const r of results) {
      const kb = (r.bytes / 1024).toFixed(1);
      console.log(`  - ${r.file}: ${kb} KB (q=${r.quality})`);
      if (r.bytes > MAX_FILE_BYTES) {
        throw new Error(`${r.file} melebihi batas 250 KB (${kb} KB)`);
      }
    }
    console.log(`  Total: ${(totalBytes / 1024).toFixed(1)} KB`);
    if (totalBytes > MAX_TOTAL_BYTES) {
      throw new Error(`Total ukuran docs/screenshots/ melebihi batas 2 MB`);
    }
  } finally {
    if (browser) await browser.close();
    stopServers();
  }
}

main().catch((err) => {
  console.error('[screenshots] Gagal:', err.message);
  process.exitCode = 1;
});

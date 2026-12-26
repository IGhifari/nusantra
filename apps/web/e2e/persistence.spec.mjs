import { test, expect } from '@playwright/test';
import { findStopsByHelper } from './helpers/testEnv.mjs';

const prefs = 'tc_planner_prefs_v1';
const fav = 'tc_route_favorites_v1';
const hist = 'tc_route_history_v1';
const read = (page, key) => page.evaluate(k => JSON.parse(localStorage.getItem(k)), key);
const plan = page => page.waitForRequest(r => r.url().includes('/api/routes/plan?'));
const heading = page => page.locator('#route-results-heading');
const button = (page, name) => page.getByRole('button', { name }).first();

async function options(page) {
  const toggle = button(page, /Filter & Opsi/);
  if (await toggle.isVisible() && await toggle.getAttribute('aria-expanded') === 'false') await toggle.click();
}

async function morning(page) {
  await options(page);
  await page.getByRole('radio', { name: 'Pilih jam' }).click();
  await page.getByLabel('Jam keberangkatan (WIB)').fill('08:00');
}

test('saved JakLingko intent replays fresh without changing passenger defaults', async ({ page, request }) => {
  const { stops } = await findStopsByHelper(request);
  const from = stops.find(s => s.mode === 'transjakarta' && /balai kota/i.test(s.name));
  const to = stops.find(s => s.code === 'M01');
  await page.goto('/?from='+from.id+'&to='+to.id+'&at=08:00&modes=transjakarta,mrt&sort=cheapest&avoid_disruptions=1');
  await expect(page.getByText('Tarif Integrasi JakLingko').first()).toBeVisible();
  await button(page, 'Simpan ke rute favorit').click();
  expect(await read(page, prefs)).toBeNull();
  expect((await read(page, hist))[0].avoidDisruptions).toBe(true);
  await page.goto('/');
  await morning(page);
  const sent = plan(page);
  await button(page, /Rute tersimpan/).click();
  const req = await sent;
  expect(req.headers()['x-device-id']).toBeUndefined();
  expect(Object.fromEntries(new URL(req.url()).searchParams)).toMatchObject({
    from:String(from.id), to:String(to.id), sort:'cheapest', modes:'transjakarta,mrt', avoid_disruptions:'true',
  });
  await expect(heading(page)).toBeVisible();
  if (page.viewportSize().width < 1024) await expect(heading(page)).toBeFocused();
  expect(await read(page, prefs)).toBeNull();
});

test('two tabs sync collections, theme and future defaults without changing an active plan', async ({ page, context, request }) => {
  const { bogor, stops } = await findStopsByHelper(request);
  const end = stops.find(s => s.mode === 'krl' && /sudirman/i.test(s.name));
  const peer = await context.newPage();
  await peer.goto('/');
  await page.goto('/?from='+bogor.id+'&to='+end.id+'&at=08:00&avoid_disruptions=0');
  await expect(heading(page)).toBeVisible();
  await button(page, 'Simpan ke rute favorit').click();
  await expect(button(peer, /Rute tersimpan/)).toBeVisible();
  await expect(peer.getByText(/Riwayat pencarian/)).toHaveCount(0);
  await peer.evaluate(() => {
    localStorage.setItem('tc_theme','dark');
    localStorage.setItem('tc_planner_prefs_v1', JSON.stringify({sortBy:'cheapest',avoidDisruptions:true}));
  });
  await expect(page.locator('html')).toHaveClass(/dark/);
  await options(page);
  await expect(page.getByRole('switch', { name:/Hindari/ })).toHaveAttribute('aria-checked','false');
  await page.reload();
  await expect(heading(page)).toBeVisible();
  await options(page);
  await expect(page.getByRole('switch', { name:/Hindari/ })).toHaveAttribute('aria-checked','false');
  await page.getByRole('radio',{name:'Minim transit'}).click();
  await expect(heading(page)).toBeVisible();
  expect(await read(page,prefs)).toEqual({sortBy:'fewest_transfers',avoidDisruptions:true});
  await page.goto('/');
  await button(peer,/Hapus rute favorit/).click();
  await expect(button(page,/Hapus riwayat/)).toBeVisible();
  await button(page,'Bersihkan').click();
  await expect(button(peer,/Hapus riwayat/)).toHaveCount(0);
  await peer.reload();
  expect(await read(peer,fav)).toBeNull();
  expect(await read(peer,hist)).toBeNull();
  expect(await peer.evaluate(() => localStorage.getItem('tc_theme'))).toBe('dark');
  await expect(peer.locator('html')).toHaveClass(/dark/);
});

test('blocked storage preserves a runtime identity across mocked report submissions', async ({ page, request }) => {
  const { bogor,bundaranHi } = await findStopsByHelper(request);
  await page.addInitScript(() => Object.defineProperty(window,'localStorage',{
    get(){ throw new DOMException('blocked','SecurityError'); },
  }));
  await page.route('**/api/reports', route => route.fulfill({status:503,json:{error:'test'}}));
  await page.goto('/?from='+bogor.id+'&to='+bundaranHi.id+'&at=08:00');
  await button(page,'Simpan ke rute favorit').click();
  await expect(page.getByText(/hanya berlaku di halaman ini/)).toBeVisible();
  await button(page,/Lapor kondisi di/).click();
  const ids = [];
  for (let i=0;i<2;i++) {
    const sent = page.waitForRequest(r=>r.method()==='POST' && r.url().endsWith('/api/reports'));
    await button(page,'Kirim Laporan').click();
    ids.push((await sent).headers()['x-device-id']);
  }
  expect(ids[0]).toMatch(/^[a-f0-9-]{36}$/);
  expect(ids[1]).toBe(ids[0]);
});

test('manual scrolling cancels preset reveal while a search is pending', async ({ page }) => {
  await page.setViewportSize({width:390,height:844});
  await page.goto('/');
  await morning(page);
  let release;
  const pending = new Promise(resolve => { release = resolve; });
  await page.route('**/api/routes/plan**',async route => { await pending; await route.continue(); });
  const sent = plan(page);
  await button(page,/Bogor .*Bundaran HI/).click();
  await sent;
  await page.mouse.wheel(0,-900);
  await expect.poll(()=>page.evaluate(()=>scrollY)).toBeLessThan(100);
  release();
  await expect(heading(page)).toBeVisible();
  await expect(heading(page)).not.toBeFocused();
});

test('bounded legacy collections retain valid pairs and inherit updated defaults', async ({ page, request, context }) => {
  const { bogor, stops } = await findStopsByHelper(request);
  const end = stops.find(s => s.mode === 'krl' && /sudirman/i.test(s.name));
  const pair = {fromId:String(bogor.id), toId:String(end.id), key:bogor.id+'->'+end.id,
    fromName:bogor.name, toName:end.name, sort:'cheapest'};
  await page.goto('/');
  await page.evaluate(({pair,fav,hist,prefs}) => {
    const rows = [null, {}, pair, pair, ...Array.from({length:20},(_,i)=>({
      fromId:String(8000+i),toId:'1',key:(8000+i)+'->1',fromName:'Test '+i,toName:'Stop',
    }))];
    localStorage.setItem(fav,JSON.stringify(rows));
    localStorage.setItem(hist,JSON.stringify(rows.slice(14)));
    localStorage.setItem(prefs,'{invalid');
  },{pair,fav,hist,prefs});
  await page.reload();
  await expect(page.getByRole('button',{name:/Hapus rute favorit/})).toHaveCount(10);
  await expect(page.getByRole('button',{name:/Hapus riwayat/})).toHaveCount(6);
  const peer = await context.newPage();
  await peer.goto('/');
  await button(page,/Hapus riwayat/).click();
  await expect(peer.getByRole('button',{name:/Hapus riwayat/})).toHaveCount(5);
  await peer.evaluate(k=>localStorage.setItem(k,JSON.stringify({sortBy:'fastest',avoidDisruptions:true})),prefs);
  await morning(page);
  const sent = plan(page);
  await button(page,/Rute tersimpan/).click();
  const params = new URL((await sent).url()).searchParams;
  expect(params.get('avoid_disruptions')).toBe('true');
  expect(params.get('from')).toBe(pair.fromId);
  expect(params.get('to')).toBe(pair.toId);
  await expect(heading(page)).toBeVisible();
  await page.goto('/');
  await peer.evaluate(()=>localStorage.clear());
  await expect(button(page,/Hapus rute favorit/)).toHaveCount(0);
  await expect(button(page,/Hapus riwayat/)).toHaveCount(0);
});

test('closed, failed and superseded plans do not create history', async ({ page, request }) => {
  const { stops } = await findStopsByHelper(request);
  const path = '/?from='+stops.find(s=>s.code==='M01').id+'&to='+stops.find(s=>s.code==='M13').id+'&modes=mrt&at=';
  await page.goto(path+'02:00');
  await expect(page.getByText('Belum ada layanan beroperasi')).toBeVisible();
  expect(await read(page,hist)).toBeNull();
  await page.route('**/api/routes/plan**',route=>route.fulfill({status:500,json:{error:'test'}}));
  await page.goto(path+'08:00');
  await expect(button(page,'Coba cari lagi')).toBeVisible();
  expect(await read(page,hist)).toBeNull();
  await page.unroute('**/api/routes/plan**');
  let release;
  const pending = new Promise(resolve=>{ release=resolve; });
  let first = true;
  await page.route('**/api/routes/plan**',async route=>{
    if (!first) return route.fulfill({status:500,json:{error:'test'}});
    first = false;
    const response = await route.fetch();
    await pending;
    await route.fulfill({response});
  });
  const sent = plan(page);
  await page.goto(path+'08:00',{waitUntil:'domcontentloaded'});
  await sent;
  await page.locator('main form').first().evaluate(form=>form.requestSubmit());
  await expect(button(page,'Coba cari lagi')).toBeVisible();
  const stale = page.waitForResponse(r=>r.url().includes('/api/routes/plan?'),{timeout:5000});
  release();
  await stale;
  await page.waitForLoadState('networkidle');
  await expect(button(page,'Coba cari lagi')).toBeVisible();
  expect(await read(page,hist)).toBeNull();
});

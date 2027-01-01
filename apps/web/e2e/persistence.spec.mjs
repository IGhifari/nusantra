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
  const jaklingkoDepartAt = '2026-12-16T08:00:00+07:00';
  const initialPlan = plan(page);
  await page.goto('/?' + new URLSearchParams({
    from: String(from.id),
    to: String(to.id),
    at: jaklingkoDepartAt,
    modes: 'transjakarta,mrt',
    sort: 'cheapest',
    avoid_disruptions: '1',
  }));
  expect(new URL((await initialPlan).url()).searchParams.get('depart_at')).toBe(jaklingkoDepartAt);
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
  const staleAborted = page.waitForEvent('requestfailed', r => r.url().includes('/api/routes/plan?'));
  await page.locator('main form').first().evaluate(form=>form.requestSubmit());
  await expect(button(page,'Coba cari lagi')).toBeVisible();
  await staleAborted;
  release();
  await page.waitForLoadState('networkidle');
  await expect(button(page,'Coba cari lagi')).toBeVisible();
  expect(await read(page,hist)).toBeNull();
});

test('near-limit v1 favorites and history survive rejected writes, reload and recovery', async ({ page, context, request }) => {
  const { bogor, stops } = await findStopsByHelper(request);
  const end = stops.find(s => s.mode === 'krl' && /sudirman/i.test(s.name));
  const path = '/?from='+bogor.id+'&to='+end.id+'&at=08:00';
  const seed = [{ key:'1->2', fromId:'1', toId:'2', fromName:'Legacy', toName:'Example', legacyExtension:'x'.repeat(65350) }];
  const raw = JSON.stringify(seed);
  const peer = await context.newPage();
  await peer.goto('/');
  await peer.evaluate(([fav,hist,raw]) => {
    localStorage.setItem(fav, raw);
    localStorage.setItem(hist, raw);
  }, [fav,hist,raw]);
  await peer.reload();
  const warning = page.getByText(/hanya berlaku di halaman ini/);
  for (let attempt=0; attempt<2; attempt++) {
    await page.goto(path);
    await button(page,'Simpan ke rute favorit').click();
    await expect(warning).toBeVisible();
    await expect(button(page,'Hapus dari rute favorit')).toBeVisible();
    for (const key of [fav,hist]) expect(await page.evaluate(k=>localStorage.getItem(k),key)).toBe(raw);
    await expect(peer.getByRole('button',{name:/Hapus rute favorit/})).toHaveCount(1);
    await page.goto('/');
    await expect(page.getByRole('button',{name:/Hapus rute favorit/})).toHaveCount(1);
  }
  await button(page,/Hapus rute favorit Legacy/).click();
  await button(page,/Hapus riwayat Legacy/).click();
  await expect(button(peer,/Hapus rute favorit/)).toHaveCount(0);
  await page.goto(path);
  await button(page,'Simpan ke rute favorit').click();
  await expect(warning).toHaveCount(0);
  for (const key of [fav,hist]) expect((await read(page,key))[0].fromId).toBe(String(bogor.id));
  await expect(button(peer,/Hapus rute favorit/)).toBeVisible();
});

test('unreadable storage is protected even after runtime deletion, except explicit clear', async ({page,request})=>{
  const {bogor,bundaranHi} = await findStopsByHelper(request);
  await page.goto('/');
  const oversized = '[]'.padEnd(65537);
  for (const raw of [oversized,'{','{}']) {
    await page.evaluate(([fav,hist,raw])=>{
      localStorage.setItem(fav,raw);
      localStorage.setItem(hist,raw);
    },[fav,hist,raw]);
    await page.goto('/?from='+bogor.id+'&to='+bundaranHi.id+'&at=08:00');
    await button(page,'Simpan ke rute favorit').click();
    await button(page,'Hapus dari rute favorit').click();
    await button(page,'Reset').click();
    for(const key of [fav,hist]) expect(await page.evaluate(k=>localStorage.getItem(k),key)).toBe(raw);
    await button(page,'Bersihkan').click();
    expect(await read(page,hist)).toBeNull();
    expect(await page.evaluate(k=>localStorage.getItem(k),fav)).toBe(raw);
  }
});

test('completed request owns favorite, history, URL and sharing across pending edits', async ({page,context,request})=>{
  await context.grantPermissions(['clipboard-read','clipboard-write']);
  const { bogor,stops } = await findStopsByHelper(request);
  const end = stops.find(s=>s.mode==='krl' && /sudirman/i.test(s.name));
  let release;
  const pending = new Promise(resolve=>{release=resolve});
  await page.route('**/api/routes/plan**',async route=>{
    const response=await route.fetch();
    await pending;
    await route.fulfill({response});
  },{times:1});
  const sent=plan(page);
  await page.goto('/?from='+bogor.id+'&to='+end.id+'&sort=cheapest&modes=krl&at=08:00&avoid_disruptions=1',{waitUntil:'domcontentloaded'});
  const original = new URL((await sent).url()).searchParams;
  await options(page);
  await page.getByRole('radio',{name:'Minim transit'}).click();
  await page.getByRole('switch',{name:/Hindari/}).click();
  await page.getByRole('group',{name:'Filter moda transportasi rute'}).getByRole('button',{name:'Suroboyo Bus',exact:true}).click();
  await button(page,/Tukar asal dan tujuan/).click();
  release();
  await expect(heading(page)).toBeVisible();
  await button(page,'Simpan ke rute favorit').click();
  const expected={fromId:String(bogor.id),toId:String(end.id),fromName:bogor.name,toName:end.name,
    modes:['krl'],sort:'cheapest',avoidDisruptions:true};
  for(const key of [hist,fav]) expect((await read(page,key))[0]).toMatchObject(expected);
  await button(page,'Bagikan tautan rute').click();
  await expect(page.locator('main').getByText(/Tautan rute disalin/i)).toBeVisible();
  const shared=await page.evaluate(()=>navigator.clipboard.readText());
  for(const url of [shared,page.url()]) expect(Object.fromEntries(new URL(url).searchParams)).toMatchObject({
    from:expected.fromId,to:expected.toId,modes:'krl',sort:'cheapest',avoid_disruptions:'1',at:'08:00',
  });
  await page.goto('/');
  await morning(page);
  const restored=plan(page);
  await button(page,/Rute tersimpan/).click();
  expect(Object.fromEntries(new URL((await restored).url()).searchParams)).toEqual(Object.fromEntries(original));
  expect(await read(page,prefs)).toEqual({sortBy:'fewest_transfers',avoidDisruptions:false});
});

test('aborted requests do not expose a saveable result',async({page,request})=>{
  const {bogor,bundaranHi}=await findStopsByHelper(request);
  await page.route('**/api/routes/plan**',route=>route.abort());
  await page.goto('/?from='+bogor.id+'&to='+bundaranHi.id+'&at=08:00');
  await expect(button(page,'Coba cari lagi')).toBeVisible();
  await expect(button(page,'Simpan ke rute favorit')).toHaveCount(0);
  expect(await read(page,hist)).toBeNull();
});

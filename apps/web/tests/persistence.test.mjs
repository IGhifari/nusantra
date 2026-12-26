import test from 'node:test';
import assert from 'node:assert/strict';
import { isSavedRoute } from '../src/lib/contracts.ts';

const uuid = '12345678-1234-1234-1234-123456789abc';
for (const scenario of ['valid','missing','invalid','blocked','quota','ssr']) {
  test('device identity ' + scenario, async t => {
    const { createDeviceIdReader } = await import('../src/lib/deviceId.ts');
    const getOrCreateDeviceId = createDeviceIdReader();
    let stored = scenario === 'invalid' ? 'bad' : scenario === 'valid' ? uuid : null;
    let writes = 0;
    if (scenario !== 'ssr') globalThis.window = {
      get localStorage() {
        if (scenario === 'blocked') throw new DOMException('', 'SecurityError');
        return {
          getItem: () => stored,
          setItem: (_, value) => {
            writes++;
            if (scenario === 'quota') throw new DOMException('', 'QuotaExceededError');
            stored = value;
          },
        };
      },
    };
    t.after(() => { delete globalThis.window; });
    const id = getOrCreateDeviceId();
    if (scenario === 'ssr') return assert.equal(id, '');
    assert.match(id, /^[a-f0-9-]{36}$/);
    assert.equal(getOrCreateDeviceId(), id);
    if (scenario === 'valid') assert.equal(id, uuid);
    assert.equal(writes, ['valid','blocked'].includes(scenario) ? 0 : 1);
  });
}

test('saved journey validates intent and accepts v1', () => {
  const legacy = { key:'1->2', fromId:'1', toId:'2', modes:['krl'], sort:'fastest' };
  assert.ok(isSavedRoute(legacy));
  for (const patch of [{key:'other'}, {fromId:''}, {toId:'1',key:'1->1'}, {toId:'9007199254740992',key:'1->9007199254740992'}, {modes:['bad']}, {sort:'bad'}, {avoidDisruptions:1}, {fromName:'x'.repeat(600)}, {savedAt:'invalid'}])
    assert.equal(isSavedRoute({...legacy,...patch}), false);
});

test('explicit false and fastest override defaults, absent or invalid fields inherit', async () => {
  const { initialPreferences, readPreferences } = await import('../src/lib/routePlanHelpers.ts');
  const defaults = {sortBy:'cheapest',avoidDisruptions:true};
  assert.deepEqual(initialPreferences(new URLSearchParams('sort=fastest&avoid_disruptions=false'), defaults), readPreferences());
  for (const query of ['', 'sort=bad&avoid_disruptions=bad']) {
    assert.deepEqual(initialPreferences(new URLSearchParams(query), defaults), defaults);
  }
});

test('journey storage measures serialized UTF-16 length and preserves legacy fields', async () => {
  const { decodeJourneys, encodeJourneys } = await import('../src/hooks/useSavedRoutes.ts');
  const item = { key:'1->2', fromId:'1', toId:'2', legacyExtension:'"\n🚉' };
  item.legacyExtension += 'x'.repeat(65536 - JSON.stringify([item]).length);
  const raw = JSON.stringify([item]);
  assert.equal(raw.length,65536);
  for (const cap of [6,10]) {
    assert.equal(encodeJourneys([item]), raw);
    assert.deepEqual(decodeJourneys(raw,cap), [item]);
    assert.equal(decodeJourneys(raw+' ',cap), undefined);
    assert.equal(encodeJourneys([{...item,legacyExtension:item.legacyExtension+'!'}]), undefined);
    for (const bad of ['{','null','{}','',undefined]) assert.equal(decodeJourneys(bad,cap),undefined);
    for (const empty of [null,'[]']) assert.deepEqual(decodeJourneys(empty,cap),[]);
  }
});

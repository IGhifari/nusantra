import test from 'node:test';
import assert from 'node:assert/strict';
import {
  escapeHtml,
  safeCssColor,
  safeStopHref,
  formatSafeEndpointLabel,
} from '../src/components/map/mapHtmlSafety.ts';

test('escapeHtml neutralizes HTML tags, quotes, apostrophes, and ampersands', () => {
  const payload = `<img src="x" onerror='alert(1)'> & "quoted"`;
  const escaped = escapeHtml(payload);
  assert.equal(
    escaped,
    '&lt;img src=&quot;x&quot; onerror=&#39;alert(1)&#39;&gt; &amp; &quot;quoted&quot;'
  );
  assert.equal(escaped.includes('<'), false);
  assert.equal(escaped.includes('>'), false);
});

test('safeCssColor allows valid hex and CSS variable tokens and rejects injection strings', () => {
  assert.equal(safeCssColor('#0F2937'), '#0F2937');
  assert.equal(safeCssColor('#fff'), '#fff');
  assert.equal(safeCssColor('var(--mode-krl)'), 'var(--mode-krl)');
  assert.equal(safeCssColor('red;background:url(javascript:alert(1))'), '#0F2937');
  assert.equal(safeCssColor('"><script>alert(1)</script>'), '#0F2937');
});

test('safeStopHref keeps stop links within relative /stops/ path', () => {
  assert.equal(safeStopHref(42), '/stops/42');
  assert.equal(safeStopHref('12" onclick="alert(1)'), '/stops/12%22%20onclick%3D%22alert(1)');
  assert.equal(safeStopHref('javascript:alert(1)').startsWith('/stops/'), true);
});

test('formatSafeEndpointLabel escapes untrusted stop code/name while preserving normal stops', () => {
  const normal = formatSafeEndpointLabel({ code: 'MRI', name: 'Manggarai' });
  assert.ok(normal.includes('>MRI</span>Manggarai'));

  const untrusted = formatSafeEndpointLabel({
    code: '<script>x</script>',
    name: `Stasiun "A" & 'B' <svg onload=alert(1)>`,
  });
  assert.equal(untrusted.includes('<script>'), false);
  assert.equal(untrusted.includes('<svg'), false);
  assert.ok(untrusted.includes('&lt;script&gt;x&lt;/script&gt;'));
  assert.ok(untrusted.includes('Stasiun &quot;A&quot; &amp; &#39;B&#39; &lt;svg onload=alert(1)&gt;'));
});

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.resolve(__dirname, '../../..');
const require = createRequire(import.meta.url);

const tokensJsonPath = path.join(repoRoot, 'design-system/transit-companion/tokens.json');
const tokensCssPath = path.join(repoRoot, 'design-system/transit-companion/tokens.css');
const globalsCssPath = path.join(repoRoot, 'apps/web/src/app/globals.css');
const tailwindConfigPath = path.join(repoRoot, 'apps/web/tailwind.config.js');

const tokensJson = JSON.parse(fs.readFileSync(tokensJsonPath, 'utf8'));
const tokensCss = fs.readFileSync(tokensCssPath, 'utf8');
const globalsCss = fs.readFileSync(globalsCssPath, 'utf8');
const tailwindConfig = require(tailwindConfigPath);

function extractCssBlock(css, selector) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = css.match(new RegExp(`${escaped}\\s*\\{([\\s\\S]*?)\\n\\}`));
  assert.ok(match, `Expected CSS block for selector "${selector}"`);
  return match[1];
}

function parseCssVars(block) {
  const vars = new Map();
  for (const rawLine of block.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line.startsWith('--')) continue;
    const match = line.match(/^(--[a-z0-9-]+)\s*:\s*([^;]+);$/i);
    assert.ok(match, `Could not parse CSS custom property line: "${line}"`);
    vars.set(match[1], match[2].trim());
  }
  return vars;
}

function resolveCssColor(varName, scopeMap, fallbackMap) {
  let value = scopeMap.get(varName) ?? fallbackMap?.get(varName);
  let hops = 0;
  while (value && value.startsWith('var(') && hops < 5) {
    const inner = value.slice(4, -1).trim();
    value = scopeMap.get(inner) ?? fallbackMap?.get(inner);
    hops += 1;
  }
  return value;
}

function hexToRgb(hex) {
  const clean = hex.replace('#', '');
  assert.match(clean, /^[0-9a-f]{6}$/i, `Expected 6-digit hex color, got "${hex}"`);
  return [
    Number.parseInt(clean.slice(0, 2), 16),
    Number.parseInt(clean.slice(2, 4), 16),
    Number.parseInt(clean.slice(4, 6), 16),
  ];
}

function relativeLuminance(hex) {
  const [r, g, b] = hexToRgb(hex).map((channel) => {
    const srgb = channel / 255;
    return srgb <= 0.03928 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(hexA, hexB) {
  const lumA = relativeLuminance(hexA);
  const lumB = relativeLuminance(hexB);
  const lighter = Math.max(lumA, lumB);
  const darker = Math.min(lumA, lumB);
  return (lighter + 0.05) / (darker + 0.05);
}

const tokensRootVars = parseCssVars(extractCssBlock(tokensCss, ':root'));
const tokensDarkVars = parseCssVars(extractCssBlock(tokensCss, '.dark'));
const globalsRootVars = parseCssVars(extractCssBlock(globalsCss, ':root'));
const globalsDarkVars = parseCssVars(extractCssBlock(globalsCss, '.dark'));

test('tokens.css and apps/web/src/app/globals.css have exact 1:1 :root and .dark token parity', () => {
  assert.deepEqual(
    Object.fromEntries(globalsRootVars),
    Object.fromEntries(tokensRootVars),
    ':root CSS custom properties drifted between tokens.css and globals.css',
  );
  assert.deepEqual(
    Object.fromEntries(globalsDarkVars),
    Object.fromEntries(tokensDarkVars),
    '.dark CSS custom properties drifted between tokens.css and globals.css',
  );
});

test('tokens.json light and dark semantic/transit values match CSS custom properties', () => {
  const directColorKeys = new Set([
    'bg',
    'surface',
    'surface-subtle',
    'ink',
    'ink-muted',
    'border',
    'border-interactive',
    'brand',
    'brand-hover',
    'brand-ink',
    'accent-selected',
    'accent-selected-bg',
    'info',
    'info-bg',
    'violet',
    'violet-bg',
  ]);

  for (const [key, entry] of Object.entries(tokensJson.color)) {
    const cssVar = directColorKeys.has(key) ? `--${key}` : `--color-${key}`;
    const resolved = resolveCssColor(cssVar, tokensRootVars);
    assert.equal(
      resolved?.toLowerCase(),
      entry.$value.toLowerCase(),
      `Light token "${key}" (${cssVar}) drifted from tokens.json`,
    );
  }

  for (const [key, entry] of Object.entries(tokensJson.dark.color)) {
    const cssVar = directColorKeys.has(key) ? `--${key}` : `--color-${key}`;
    const resolved = resolveCssColor(cssVar, tokensDarkVars, tokensRootVars);
    assert.equal(
      resolved?.toLowerCase(),
      entry.$value.toLowerCase(),
      `Dark token "${key}" (${cssVar}) drifted from tokens.json`,
    );
  }

  assert.equal(tokensRootVars.get('--font-sans'), tokensJson.font.sans.$value);
  assert.equal(tokensRootVars.get('--font-mono'), tokensJson.font.mono.$value);

  for (const [key, entry] of Object.entries(tokensJson.typography)) {
    assert.equal(tokensRootVars.get(`--text-${key}`), entry.$value);
  }
  for (const [key, entry] of Object.entries(tokensJson.space)) {
    assert.equal(resolveCssColor(`--space-${key}`, tokensRootVars), entry.$value);
  }
  for (const [key, entry] of Object.entries(tokensJson.radius)) {
    assert.equal(tokensRootVars.get(`--radius-${key}`), entry.$value);
  }
  for (const [key, entry] of Object.entries(tokensJson.interaction)) {
    assert.equal(tokensRootVars.get(`--${key}`), entry.$value);
  }
  for (const [key, entry] of Object.entries(tokensJson.motion)) {
    assert.equal(tokensRootVars.get(`--motion-${key}`), entry.$value);
  }
  for (const [key, entry] of Object.entries(tokensJson.shadow)) {
    assert.equal(tokensRootVars.get(`--shadow-${key}`), entry.$value);
  }
});

test('tailwind.config.js exposes required UI V2 semantic, spacing, radius, and motion tokens', () => {
  const extend = tailwindConfig.theme.extend;
  for (const colorKey of [
    'border-interactive',
    'accent-selected',
    'accent-selected-bg',
    'info',
    'info-bg',
    'violet',
    'violet-bg',
    'brand',
    'brand-hover',
    'brand-ink',
    'destructive',
    'on-destructive',
  ]) {
    assert.ok(extend.colors[colorKey], `Missing Tailwind color mapping "${colorKey}"`);
  }

  for (const radiusKey of ['control', 'card', 'sheet', 'pill']) {
    assert.ok(extend.borderRadius[radiusKey], `Missing Tailwind borderRadius "${radiusKey}"`);
  }

  for (const spaceKey of ['ds-1', 'ds-2', 'ds-3', 'ds-4', 'ds-5', 'ds-6', 'ds-8', 'ds-10', 'touch']) {
    assert.ok(extend.spacing[spaceKey], `Missing Tailwind spacing "${spaceKey}"`);
  }

  for (const durationKey of ['fast', 'base', 'slow']) {
    assert.ok(extend.transitionDuration[durationKey], `Missing Tailwind duration "${durationKey}"`);
  }
  assert.ok(extend.transitionTimingFunction.transit, 'Missing Tailwind easing "transit"');

  const transitKeys = Object.keys(tokensJson.color).filter((key) => key.startsWith('transit-'));
  assert.equal(transitKeys.length, 38, 'Expected 38 primary transit color tokens in tokens.json');
  for (const transitKey of transitKeys) {
    assert.ok(extend.colors[transitKey], `Missing Tailwind transit color "${transitKey}"`);
  }
});

test('light and dark UI V2 semantic palettes meet WCAG AA text (>= 4.5:1) and non-text (>= 3.0:1) contrast', () => {
  const textPairs = [
    ['--ink', '--bg'],
    ['--ink', '--surface'],
    ['--ink', '--surface-subtle'],
    ['--ink-muted', '--bg'],
    ['--ink-muted', '--surface'],
    ['--ink-muted', '--surface-subtle'],
    ['--brand-ink', '--brand'],
    ['--brand-ink', '--brand-hover'],
    ['--accent-selected', '--accent-selected-bg'],
    ['--info', '--info-bg'],
    ['--violet', '--violet-bg'],
    ['--color-status-success-fg', '--color-status-success-bg'],
    ['--color-status-warning-fg', '--color-status-warning-bg'],
    ['--color-status-danger-fg', '--color-status-danger-bg'],
    ['--color-on-destructive', '--color-destructive'],
  ];

  const interactiveBorderPairs = [
    ['--border-interactive', '--surface'],
    ['--border-interactive', '--bg'],
  ];

  for (const [themeName, vars, fallback] of [
    ['light', tokensRootVars, null],
    ['dark', tokensDarkVars, tokensRootVars],
  ]) {
    for (const [fgVar, bgVar] of textPairs) {
      const fg = resolveCssColor(fgVar, vars, fallback);
      const bg = resolveCssColor(bgVar, vars, fallback);
      const ratio = contrastRatio(fg, bg);
      assert.ok(
        ratio >= 4.5,
        `${themeName} text contrast ${fgVar} (${fg}) on ${bgVar} (${bg}) is ${ratio.toFixed(2)}:1 (< 4.5:1)`,
      );
    }

    for (const [borderVar, bgVar] of interactiveBorderPairs) {
      const border = resolveCssColor(borderVar, vars, fallback);
      const bg = resolveCssColor(bgVar, vars, fallback);
      const ratio = contrastRatio(border, bg);
      assert.ok(
        ratio >= 3.0,
        `${themeName} interactive border contrast ${borderVar} (${border}) on ${bgVar} (${bg}) is ${ratio.toFixed(2)}:1 (< 3.0:1)`,
      );
    }
  }
});

test('all transit badge tokens preserve >= 4.5:1 contrast with white label ink', () => {
  for (const [key, entry] of Object.entries(tokensJson.color)) {
    if (!key.startsWith('transit-')) continue;
    const ratio = contrastRatio('#FFFFFF', entry.$value);
    assert.ok(
      ratio >= 4.5,
      `Transit badge token "${key}" (${entry.$value}) has ${ratio.toFixed(2)}:1 contrast vs #FFFFFF (< 4.5:1)`,
    );
  }
});

const HTML_ESCAPE_MAP: Readonly<Record<string, string>> = Object.freeze({
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
});

const SAFE_HEX_COLOR_RE = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;
const SAFE_CSS_VAR_RE = /^var\(--[a-z0-9-]+\)$/i;

/** Escapes HTML special characters for safe interpolation in HTML text and quoted attributes. */
export function escapeHtml(value: unknown): string {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => HTML_ESCAPE_MAP[ch] ?? ch);
}

/** Validates CSS color tokens (hex or CSS custom property) before inline style interpolation. */
export function safeCssColor(value: unknown, fallback = '#0F2937'): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  if (SAFE_HEX_COLOR_RE.test(trimmed) || SAFE_CSS_VAR_RE.test(trimmed)) {
    return trimmed;
  }
  return fallback;
}

/** Builds a safe relative stop detail URL path, preventing scheme or attribute injection. */
export function safeStopHref(stopId: unknown): string {
  return `/stops/${encodeURIComponent(String(stopId ?? ''))}`;
}

/** Formats a route endpoint tooltip with HTML-escaped stop code and name. */
export function formatSafeEndpointLabel(
  stop: { code?: string | null; name: string } | null | undefined
): string {
  if (!stop) return '';
  const code = stop.code
    ? `<span style="font-family:var(--font-mono),monospace;font-size:10.5px;font-weight:700;color:var(--ink-muted);margin-right:5px;">${escapeHtml(stop.code)}</span>`
    : '';
  return `${code}${escapeHtml(stop.name)}`;
}

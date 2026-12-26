import { isBusMode, isTransitModeValue } from '@transit/shared';
import type { TransitMode } from '@transit/shared';
import type { Stop } from '../../types/transit';
import type { StopCluster } from '../../types/map';
import type { getStatusMeta } from '../../lib/statusStyles';
type StatusMeta = ReturnType<typeof getStatusMeta>;
import L from 'leaflet';
import { getStopColor, getStopPopupModeLabel } from '../../lib/transitMeta';
import { escapeHtml, safeCssColor, safeStopHref } from './mapHtmlSafety';
import { computeMapPadding, type SheetSnap } from '../shell/sheetState';

export const JABODETABEK_CENTER: L.LatLngTuple = [-6.26, 106.82];
export const JABODETABEK_ZOOM = 11;
export const INDONESIA_BOUNDS: L.LatLngBoundsExpression = [
  [-11.5, 94.5],
  [6.5, 141.5],
];

// Public, keyless basemap. Keep the map usable without a Google/Mapbox/CARTO key.
// The monochrome and dark presentation is applied in globals.css.
export const OSM_TILE_URL =
  'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
export const OSM_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

export function prefersReducedMotion() {
  return (
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

export function getDesktopPadding(
  sheetSnap: SheetSnap = 'half',
  hasSummaryCard = true,
): L.FitBoundsOptions {
  if (typeof window === 'undefined') {
    return computeMapPadding({
      viewportWidth: 390,
      viewportHeight: 844,
      sheetSnap,
      hasSummaryCard,
    });
  }
  return computeMapPadding({
    viewportWidth: window.innerWidth,
    viewportHeight: window.innerHeight,
    sheetSnap,
    hasSummaryCard,
  });
}

function getStatusBadgeSvg(statusMeta: StatusMeta) {
  if (!statusMeta) return '';
  let glyph = '<path d="M12 7v5m0 4h.01" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/>';
  if (statusMeta.icon === 'check') {
    glyph = '<polyline points="6 12 10 16 18 8" fill="none" stroke="#fff" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>';
  } else if (statusMeta.icon === 'users') {
    glyph = '<circle cx="9.5" cy="10" r="2.1" fill="#fff"/><circle cx="15" cy="10.5" r="1.8" fill="#fff"/><path d="M6.5 16c.6-1.8 2-2.6 3.5-2.6s2.9.8 3.5 2.6" fill="none" stroke="#fff" stroke-width="1.9" stroke-linecap="round"/>';
  } else if (statusMeta.icon === 'clock') {
    glyph = '<circle cx="12" cy="12" r="5" fill="none" stroke="#fff" stroke-width="2"/><path d="M12 9.5V12l2 1.5" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round"/>';
  }
  const safeBadgeHex = safeCssColor(statusMeta.hex, '#475569');
  return `<span style="position:absolute;top:-5px;right:-5px;width:15px;height:15px;border-radius:9999px;background:${safeBadgeHex};border:1.5px solid var(--surface);display:flex;align-items:center;justify-content:center;box-shadow:0 1px 3px rgba(0,0,0,0.35);">
    <svg width="10" height="10" viewBox="0 0 24 24">${glyph}</svg>
  </span>`;
}

export interface StopMarkerVisual {
  shape: 'square' | 'diamond' | 'pentagon' | 'hexagon' | 'rounded' | 'circle';
  glyph: string;
  fontSize: number;
  textY: number;
  shortCode: string;
}

export const STOP_MARKER_VISUAL: Readonly<Record<TransitMode, StopMarkerVisual>> = Object.freeze({
  krl: { shape: 'square', glyph: 'K', fontSize: 10.5, textY: 15.5, shortCode: 'KRL' },
  transjakarta: { shape: 'circle', glyph: 'T', fontSize: 9.5, textY: 15.3, shortCode: 'TJ' },
  mrt: { shape: 'diamond', glyph: 'M', fontSize: 9.5, textY: 15.3, shortCode: 'MRT' },
  lrt: { shape: 'hexagon', glyph: 'L', fontSize: 10, textY: 15.5, shortCode: 'LRT' },
  bus_bodetabek: { shape: 'circle', glyph: 'B', fontSize: 9.5, textY: 15.3, shortCode: 'BUS' },
  ka_lokal: { shape: 'square', glyph: 'KA', fontSize: 8.2, textY: 15.2, shortCode: 'KA' },
  ka_bandara: { shape: 'diamond', glyph: 'KB', fontSize: 8.2, textY: 15.3, shortCode: 'KA' },
  mjt: { shape: 'circle', glyph: 'M', fontSize: 9.2, textY: 15.3, shortCode: 'MJT' },
  tmb: { shape: 'circle', glyph: 'TMB', fontSize: 7.5, textY: 15, shortCode: 'TMB' },
  whoosh: { shape: 'pentagon', glyph: 'W', fontSize: 9.5, textY: 16, shortCode: 'WH' },
  trans_cirebon: { shape: 'circle', glyph: 'TC', fontSize: 8, textY: 15, shortCode: 'TC' },
  damri: { shape: 'rounded', glyph: 'D', fontSize: 10.5, textY: 15.5, shortCode: 'DM' },
  krl_diy: { shape: 'square', glyph: 'K', fontSize: 10.5, textY: 15.5, shortCode: 'KRL' },
  ka_yia: { shape: 'diamond', glyph: 'Y', fontSize: 9.5, textY: 15.3, shortCode: 'YIA' },
  trans_jogja: { shape: 'circle', glyph: 'TJ', fontSize: 8, textY: 15, shortCode: 'TJY' },
  trans_semarang: { shape: 'circle', glyph: 'TS', fontSize: 8, textY: 15, shortCode: 'TS' },
  trans_jateng: { shape: 'circle', glyph: 'TJG', fontSize: 7.2, textY: 14.9, shortCode: 'TJG' },
  batik_solo_trans: { shape: 'circle', glyph: 'BST', fontSize: 7.2, textY: 14.9, shortCode: 'BST' },
  trans_banyumas: { shape: 'circle', glyph: 'TBM', fontSize: 7.2, textY: 14.9, shortCode: 'TBM' },
  suroboyo_bus: { shape: 'circle', glyph: 'SB', fontSize: 7.2, textY: 14.9, shortCode: 'SB' },
  trans_jatim: { shape: 'circle', glyph: 'TJM', fontSize: 7.2, textY: 14.9, shortCode: 'TJM' },
  trans_metro_dewata: { shape: 'circle', glyph: 'TMD', fontSize: 7.2, textY: 14.9, shortCode: 'TMD' },
  trans_sarbagita: { shape: 'circle', glyph: 'SBG', fontSize: 7.2, textY: 14.9, shortCode: 'SBG' },
  kapal_feri: { shape: 'hexagon', glyph: 'F', fontSize: 10, textY: 15.5, shortCode: 'FERI' },
  bus_antarkota: { shape: 'circle', glyph: 'AK', fontSize: 8, textY: 15, shortCode: 'AK' },
  trans_metro_pekanbaru: { shape: 'circle', glyph: 'TMP', fontSize: 7.2, textY: 14.9, shortCode: 'TMP' },
  bacitra: { shape: 'circle', glyph: 'BCA', fontSize: 7.2, textY: 14.9, shortCode: 'BCA' },
  trans_banjarbakula: { shape: 'circle', glyph: 'BBK', fontSize: 7.2, textY: 14.9, shortCode: 'BBK' },
  trans_sulsel: { shape: 'circle', glyph: 'TSS', fontSize: 7.2, textY: 14.9, shortCode: 'TSS' },
  trans_manado: { shape: 'circle', glyph: 'TMN', fontSize: 7.2, textY: 14.9, shortCode: 'TMN' },
  trans_palu: { shape: 'circle', glyph: 'TPL', fontSize: 7.2, textY: 14.9, shortCode: 'TPL' },
});

const FALLBACK_MARKER_VISUAL: StopMarkerVisual = {
  shape: 'circle',
  glyph: 'ST',
  fontSize: 8,
  textY: 15,
  shortCode: 'ST',
};

export function getStopMarkerVisual(mode: unknown): StopMarkerVisual {
  return isTransitModeValue(mode) ? STOP_MARKER_VISUAL[mode] : FALLBACK_MARKER_VISUAL;
}

function getShortStopCode(stop: Stop) {
  if (stop?.mode === 'suroboyo_bus') return 'SB';
  if (stop?.mode === 'trans_jatim') return 'TJM';
  if (stop?.code) return String(stop.code).slice(0, 6).toUpperCase();
  return getStopMarkerVisual(stop?.mode).shortCode;
}

function buildMarkerShapeSvg(visual: StopMarkerVisual, color: string): string {
  const stroke = '#ffffff';
  const strokeWidth = 2;
  const label = escapeHtml(visual.glyph);
  const textEl = `<text x="12" y="${visual.textY}" text-anchor="middle" fill="#ffffff" font-size="${visual.fontSize}" font-weight="800" font-family="var(--font-mono),monospace">${label}</text>`;

  if (visual.shape === 'square') {
    return `<rect x="2" y="2" width="20" height="20" rx="5" fill="${color}" stroke="${stroke}" stroke-width="${strokeWidth}"/>${textEl}`;
  }
  if (visual.shape === 'rounded') {
    return `<rect x="2" y="2" width="20" height="20" rx="7" fill="${color}" stroke="${stroke}" stroke-width="${strokeWidth}"/>${textEl}`;
  }
  if (visual.shape === 'diamond') {
    return `<polygon points="12,1.5 22.5,12 12,22.5 1.5,12" fill="${color}" stroke="${stroke}" stroke-width="${strokeWidth}" stroke-linejoin="round"/>${textEl}`;
  }
  if (visual.shape === 'pentagon') {
    return `<polygon points="12,1.5 21.5,7.5 19.5,21.5 4.5,21.5 2.5,7.5" fill="${color}" stroke="${stroke}" stroke-width="${strokeWidth}" stroke-linejoin="round"/>${textEl}`;
  }
  if (visual.shape === 'hexagon') {
    return `<polygon points="12,1.5 21,6.7 21,17.3 12,22.5 3,17.3 3,6.7" fill="${color}" stroke="${stroke}" stroke-width="${strokeWidth}" stroke-linejoin="round"/>${textEl}`;
  }
  return `<circle cx="12" cy="12" r="9.5" fill="${color}" stroke="${stroke}" stroke-width="${strokeWidth}"/>${textEl}`;
}

/**
 * Wayfinding Signage stop markers:
 * - Active / selected stops: high-contrast ringed dot + monospace short station code tag
 * - Idle stops: crisp mode-distinct ringed wayfinding marker
 */
export function createStopMarkerIcon(
  stop: Stop,
  statusMeta: StatusMeta,
  { isSelected = false, isOnRoute = false, dimmed = false } = {}
) {
  const color = safeCssColor(getStopColor(stop));
  const isBus = isBusMode(stop.mode);
  const isActive = isSelected || isOnRoute;
  const size = isSelected ? 28 : isOnRoute ? 24 : statusMeta ? 24 : isBus ? 18 : 22;
  const opacity = dimmed ? 0.28 : 1;
  const badgeHtml = getStatusBadgeSvg(statusMeta);

  if (isActive) {
    const shortCode = escapeHtml(getShortStopCode(stop));
    const codeTagHtml = isSelected
      ? `<span aria-hidden="true" style="position:absolute;left:${size + 4}px;top:50%;transform:translateY(-50%);white-space:nowrap;padding:1.5px 6px;border-radius:6px;background:var(--surface);color:var(--ink);border:1.5px solid ${color};font-family:var(--font-mono),monospace;font-size:10.5px;font-weight:700;letter-spacing:0.02em;box-shadow:var(--shadow-control);pointer-events:none;">${shortCode}</span>`
      : '';

    const ringSvg = `<circle cx="12" cy="12" r="10.2" fill="var(--surface)" stroke="${isSelected ? 'var(--brand)' : color}" stroke-width="${isSelected ? '2.4' : '2'}"/>
      <circle cx="12" cy="12" r="6.2" fill="${color}"/>
      <circle cx="12" cy="12" r="2.5" fill="#ffffff"/>`;

    return L.divIcon({
      className: 'tc-stop-marker',
      iconSize: [size, size],
      iconAnchor: [size / 2, size / 2],
      popupAnchor: [0, -size / 2],
      html: `<div style="position:relative;width:${size}px;height:${size}px;opacity:${opacity};display:flex;align-items:center;justify-content:center;" class="tc-dot-shadow">
        <svg width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true">${ringSvg}</svg>
        ${badgeHtml}
        ${codeTagHtml}
      </div>`,
    });
  }

  const shapeSvg = buildMarkerShapeSvg(getStopMarkerVisual(stop.mode), color);

  return L.divIcon({
    className: 'tc-stop-marker',
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    popupAnchor: [0, -size / 2],
    html: `<div style="position:relative;width:${size}px;height:${size}px;opacity:${opacity};display:flex;align-items:center;justify-content:center;" class="${dimmed ? '' : 'tc-dot-shadow'}">
      <svg width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true">${shapeSvg}</svg>
      ${badgeHtml}
    </div>`,
  });
}

export function createClusterIcon(cluster: StopCluster) {
  const count = cluster.getChildCount();
  const hasReport = cluster.getAllChildMarkers().some((m) => Boolean(m.options?.tcHasReport));
  const size = count >= 100 ? 42 : count >= 20 ? 36 : 32;
  const cls = hasReport ? 'tc-cluster-badge tc-cluster-badge--reported' : 'tc-cluster-badge';

  return L.divIcon({
    html: `<div class="${cls}" style="width:${size}px;height:${size}px;" aria-label="${count} stasiun dan halte">${count}</div>`,
    className: 'tc-cluster-icon',
    iconSize: [size, size],
  });
}

export function createPulseIcon(color: string, size = 34) {
  const safeColor = safeCssColor(color);
  return L.divIcon({
    className: '',
    iconSize: [0, 0],
    html: `<div class="tc-pulse-wrapper">
      <span class="tc-pulse-ring" style="width:${size}px;height:${size}px;background:${safeColor};"></span>
    </div>`,
  });
}

export function createPinIcon(accentColor = '#0F2937') {
  const safeAccent = safeCssColor(accentColor);
  return L.divIcon({
    className: '',
    iconSize: [24, 30],
    iconAnchor: [12, 28],
    html: `<svg width="24" height="30" viewBox="0 0 24 30" fill="none" xmlns="http://www.w3.org/2000/svg" style="filter:drop-shadow(0 3px 6px rgba(15,23,42,0.32));" aria-hidden="true">
      <path d="M12 0C5.373 0 0 5.373 0 12C0 20.25 12 30 12 30C12 30 24 20.25 24 12C24 5.373 18.627 0 12 0Z" fill="${safeAccent}" stroke="#ffffff" stroke-width="1.8"/>
      <circle cx="12" cy="11.5" r="4.3" fill="#ffffff"/>
    </svg>`,
  });
}

export function createHubIcon(accentColor = '#0F2937') {
  const safeAccent = safeCssColor(accentColor);
  return L.divIcon({
    className: '',
    iconSize: [22, 22],
    iconAnchor: [11, 11],
    html: `<div style="width:22px;height:22px;border-radius:9999px;background:var(--surface);border:2.5px solid ${safeAccent};display:flex;align-items:center;justify-content:center;box-shadow:var(--shadow-control);">
      <div style="width:8px;height:8px;border-radius:9999px;background:${safeAccent};"></div>
    </div>`,
  });
}

export function buildPopupHtml(stop: Stop, statusMeta: StatusMeta) {
  const modeLabel = escapeHtml(getStopPopupModeLabel(stop));
  const badgeBg = safeCssColor(getStopColor(stop));
  const safeStopIdAttr = escapeHtml(stop.id);
  const safeHref = escapeHtml(safeStopHref(stop.id));
  const reportCount = Number.isFinite(Number(stop.live_status?.report_count))
    ? String(Number(stop.live_status?.report_count))
    : '0';

  const statusHtml = statusMeta
    ? `<div style="margin-top:8px;display:inline-flex;align-items:center;gap:5px;padding:3px 9px;border-radius:999px;background:${safeCssColor(statusMeta.hex, '#475569')};color:#ffffff;font-size:11px;font-weight:700;letter-spacing:0.02em;">
         ${escapeHtml(statusMeta.label)} · <span style="font-family:var(--font-mono),monospace;font-variant-numeric:tabular-nums;">${reportCount}</span> laporan
       </div>`
    : '';

  const transitHtml = stop.metadata?.bus_transit
    ? `<div style="margin-top:6px;font-size:11px;color:var(--ink-muted);">Transit: ${escapeHtml(stop.metadata.bus_transit)}</div>`
    : '';

  const distHtml =
    typeof stop.distance_m === 'number' && Number.isFinite(stop.distance_m)
      ? `<div style="margin-top:4px;font-size:11px;font-weight:600;color:var(--ink);font-variant-numeric:tabular-nums;">Jarak <span style="font-family:var(--font-mono),monospace;">${stop.distance_m}</span> m dari Anda</div>`
      : '';

  return `
    <div style="min-width:214px;max-width:260px;padding:14px 15px 13px;background:var(--surface);color:var(--ink);">
      <div style="display:flex;align-items:center;gap:6px;padding-right:24px;">
        <span style="display:inline-flex;align-items:center;padding:2px 7px;border-radius:5px;background:${badgeBg};color:#ffffff;font-size:10.5px;font-weight:700;letter-spacing:0.04em;">
          ${modeLabel}
        </span>
        ${stop.code ? `<span style="font-family:var(--font-mono),monospace;font-size:11px;font-weight:700;color:var(--ink-muted);font-variant-numeric:tabular-nums;">${escapeHtml(stop.code)}</span>` : ''}
      </div>
      <div style="margin-top:6px;font-weight:700;font-size:14px;line-height:1.25;color:var(--ink);">${escapeHtml(stop.name)}</div>
      ${statusHtml}
      ${distHtml}
      ${transitHtml}
      <div style="margin-top:10px;padding-top:9px;border-top:1px solid var(--border);display:flex;align-items:center;justify-content:space-between;gap:8px;">
        <button type="button" data-report-stop-id="${safeStopIdAttr}" style="display:inline-flex;align-items:center;gap:4px;padding:6px 10px;border-radius:9999px;border:none;background:var(--brand);color:var(--brand-ink);font-size:11.5px;font-weight:700;cursor:pointer;">
          + Laporkan kondisi
        </button>
        <a href="${safeHref}" style="display:inline-flex;align-items:center;gap:4px;color:var(--ink);font-size:11.5px;font-weight:600;text-decoration:none;">
          Detail &rarr;
        </a>
      </div>
    </div>
  `;
}

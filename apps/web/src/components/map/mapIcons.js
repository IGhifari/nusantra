import L from 'leaflet';
import { getStopColor, getStopPopupModeLabel } from '../../lib/transitMeta';

export const JABODETABEK_CENTER = [-6.26, 106.82];
export const JABODETABEK_ZOOM = 11;
export const JABODETABEK_BOUNDS = [
  [-6.85, 106.2],
  [-5.9, 107.4],
];
export const INDONESIA_BOUNDS = [
  [-11.5, 94.5],
  [6.5, 141.5],
];
export const OSM_TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';

export function prefersReducedMotion() {
  return (
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

export function getDesktopPadding() {
  if (typeof window !== 'undefined' && window.innerWidth >= 1024) {
    return {
      paddingTopLeft: [470, 56],
      paddingBottomRight: [56, 178],
    };
  }
  return {
    paddingTopLeft: [28, 28],
    paddingBottomRight: [28, 56],
  };
}

function getStatusBadgeSvg(statusMeta) {
  if (!statusMeta) return '';
  let glyph = '<path d="M12 7v5m0 4h.01" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/>';
  if (statusMeta.icon === 'check') {
    glyph = '<polyline points="6 12 10 16 18 8" fill="none" stroke="#fff" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>';
  } else if (statusMeta.icon === 'users') {
    glyph = '<circle cx="9.5" cy="10" r="2.1" fill="#fff"/><circle cx="15" cy="10.5" r="1.8" fill="#fff"/><path d="M6.5 16c.6-1.8 2-2.6 3.5-2.6s2.9.8 3.5 2.6" fill="none" stroke="#fff" stroke-width="1.9" stroke-linecap="round"/>';
  } else if (statusMeta.icon === 'clock') {
    glyph = '<circle cx="12" cy="12" r="5" fill="none" stroke="#fff" stroke-width="2"/><path d="M12 9.5V12l2 1.5" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round"/>';
  }
  return `<span style="position:absolute;top:-5px;right:-5px;width:15px;height:15px;border-radius:9999px;background:${statusMeta.hex};border:1.5px solid #ffffff;display:flex;align-items:center;justify-content:center;box-shadow:0 1px 3px rgba(0,0,0,0.35);">
    <svg width="10" height="10" viewBox="0 0 24 24">${glyph}</svg>
  </span>`;
}

/**
 * Mode-distinct vector marker icons (distinct shape + glyph, not color alone):
 * - KRL: Rounded square + 'K'
 * - KA Lokal: Rounded square + 'KA'
 * - MRT: Diamond + 'M'
 * - LRT: Hexagon + 'L'
 * - TransJakarta: Circle + 'T'
 * - Metro Jabar Trans (MJT): Circle + 'M'
 */
export function createStopMarkerIcon(stop, statusMeta, { isSelected = false, dimmed = false } = {}) {
  const color = getStopColor(stop);
  const isBus =
    stop.mode === 'transjakarta' ||
    stop.mode === 'bus_bodetabek' ||
    stop.mode === 'mjt' ||
    stop.mode === 'trans_cirebon' ||
    stop.mode === 'trans_jogja';
  const size = isSelected ? 30 : statusMeta ? 26 : isBus ? 20 : 24;
  const opacity = dimmed ? 0.3 : 1;
  const stroke = isSelected ? '#c8f53b' : '#ffffff';
  const strokeWidth = isSelected ? 2.6 : 2;

  let shapeSvg;
  if (stop.mode === 'krl' || stop.mode === 'krl_diy') {
    shapeSvg = `<rect x="2" y="2" width="20" height="20" rx="5" fill="${color}" stroke="${stroke}" stroke-width="${strokeWidth}"/>
      <text x="12" y="15.5" text-anchor="middle" fill="#ffffff" font-size="10.5" font-weight="800" font-family="system-ui,sans-serif">K</text>`;
  } else if (stop.mode === 'ka_lokal') {
    shapeSvg = `<rect x="2" y="2" width="20" height="20" rx="5" fill="${color}" stroke="${stroke}" stroke-width="${strokeWidth}"/>
      <text x="12" y="15.2" text-anchor="middle" fill="#ffffff" font-size="8.2" font-weight="800" font-family="system-ui,sans-serif">KA</text>`;
  } else if (stop.mode === 'whoosh') {
    shapeSvg = `<polygon points="12,1.5 21.5,7.5 19.5,21.5 4.5,21.5 2.5,7.5" fill="${color}" stroke="${stroke}" stroke-width="${strokeWidth}" stroke-linejoin="round"/>
      <text x="12" y="16" text-anchor="middle" fill="#ffffff" font-size="9.5" font-weight="800" font-family="system-ui,sans-serif">W</text>`;
  } else if (stop.mode === 'ka_yia') {
    shapeSvg = `<polygon points="12,1.5 22.5,12 12,22.5 1.5,12" fill="${color}" stroke="${stroke}" stroke-width="${strokeWidth}" stroke-linejoin="round"/>
      <text x="12" y="15.3" text-anchor="middle" fill="#ffffff" font-size="9.5" font-weight="800" font-family="system-ui,sans-serif">Y</text>`;
  } else if (stop.mode === 'mrt') {
    shapeSvg = `<polygon points="12,1.5 22.5,12 12,22.5 1.5,12" fill="${color}" stroke="${stroke}" stroke-width="${strokeWidth}" stroke-linejoin="round"/>
      <text x="12" y="15.3" text-anchor="middle" fill="#ffffff" font-size="9.5" font-weight="800" font-family="system-ui,sans-serif">M</text>`;
  } else if (stop.mode === 'lrt') {
    shapeSvg = `<polygon points="12,1.5 21,6.7 21,17.3 12,22.5 3,17.3 3,6.7" fill="${color}" stroke="${stroke}" stroke-width="${strokeWidth}" stroke-linejoin="round"/>
      <text x="12" y="15.5" text-anchor="middle" fill="#ffffff" font-size="10" font-weight="800" font-family="system-ui,sans-serif">L</text>`;
  } else if (stop.mode === 'bus_bodetabek') {
    shapeSvg = `<circle cx="12" cy="12" r="9.5" fill="${color}" stroke="${stroke}" stroke-width="${strokeWidth}"/>
      <text x="12" y="15.3" text-anchor="middle" fill="#ffffff" font-size="9.5" font-weight="800" font-family="system-ui,sans-serif">B</text>`;
  } else if (stop.mode === 'mjt') {
    shapeSvg = `<circle cx="12" cy="12" r="9.5" fill="${color}" stroke="${stroke}" stroke-width="${strokeWidth}"/>
      <text x="12" y="15.3" text-anchor="middle" fill="#ffffff" font-size="9.2" font-weight="800" font-family="system-ui,sans-serif">M</text>`;
  } else if (stop.mode === 'trans_cirebon') {
    shapeSvg = `<circle cx="12" cy="12" r="9.5" fill="${color}" stroke="${stroke}" stroke-width="${strokeWidth}"/>
      <text x="12" y="15" text-anchor="middle" fill="#ffffff" font-size="8" font-weight="800" font-family="system-ui,sans-serif">TC</text>`;
  } else if (stop.mode === 'damri') {
    shapeSvg = `<rect x="2" y="2" width="20" height="20" rx="7" fill="${color}" stroke="${stroke}" stroke-width="${strokeWidth}"/>
      <text x="12" y="15.5" text-anchor="middle" fill="#ffffff" font-size="10.5" font-weight="800" font-family="system-ui,sans-serif">D</text>`;
  } else if (stop.mode === 'trans_jogja') {
    shapeSvg = `<circle cx="12" cy="12" r="9.5" fill="${color}" stroke="${stroke}" stroke-width="${strokeWidth}"/>
      <text x="12" y="15" text-anchor="middle" fill="#ffffff" font-size="8" font-weight="800" font-family="system-ui,sans-serif">TJ</text>`;
  } else {
    shapeSvg = `<circle cx="12" cy="12" r="9.5" fill="${color}" stroke="${stroke}" stroke-width="${strokeWidth}"/>
      <text x="12" y="15.3" text-anchor="middle" fill="#ffffff" font-size="9.5" font-weight="800" font-family="system-ui,sans-serif">T</text>`;
  }

  const badgeHtml = getStatusBadgeSvg(statusMeta);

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

export function createClusterIcon(cluster) {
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

export function createPulseIcon(color, size = 34) {
  return L.divIcon({
    className: '',
    iconSize: [0, 0],
    html: `<div class="tc-pulse-wrapper">
      <span class="tc-pulse-ring" style="width:${size}px;height:${size}px;background:${color};"></span>
    </div>`,
  });
}

export function createPinIcon() {
  return L.divIcon({
    className: '',
    iconSize: [24, 30],
    iconAnchor: [12, 28],
    html: `<svg width="24" height="30" viewBox="0 0 24 30" fill="none" xmlns="http://www.w3.org/2000/svg" style="filter:drop-shadow(0 3px 6px rgba(0,0,0,0.3));">
      <path d="M12 0C5.373 0 0 5.373 0 12C0 20.25 12 30 12 30C12 30 24 20.25 24 12C24 5.373 18.627 0 12 0Z" fill="#18181b" stroke="#ffffff" stroke-width="1.5"/>
      <circle cx="12" cy="11.5" r="4.2" fill="#c8f53b"/>
    </svg>`,
  });
}

export function createHubIcon() {
  return L.divIcon({
    className: '',
    iconSize: [24, 24],
    iconAnchor: [12, 12],
    html: `<div style="width:24px;height:24px;border-radius:9999px;background:rgba(200,245,59,0.28);display:flex;align-items:center;justify-content:center;">
      <div style="width:10px;height:10px;border-radius:9999px;background:#18181b;border:2px solid #ffffff;"></div>
    </div>`,
  });
}

export function buildPopupHtml(stop, statusMeta) {
  const modeLabel = getStopPopupModeLabel(stop);
  const badgeBg = getStopColor(stop);

  const statusHtml = statusMeta
    ? `<div style="margin-top:8px;display:inline-flex;align-items:center;gap:5px;padding:3px 9px;border-radius:999px;background:${statusMeta.hex};color:#ffffff;font-size:11px;font-weight:700;letter-spacing:0.02em;">
         ${statusMeta.label} · ${stop.live_status.report_count} laporan
       </div>`
    : '';

  const transitHtml = stop.metadata?.bus_transit
    ? `<div style="margin-top:6px;font-size:11px;color:var(--color-muted-foreground);">Transit: ${stop.metadata.bus_transit}</div>`
    : '';

  const distHtml =
    typeof stop.distance_m === 'number'
      ? `<div style="margin-top:4px;font-size:11px;font-weight:600;color:var(--color-foreground);">Jarak ${stop.distance_m} m dari Anda</div>`
      : '';

  return `
    <div style="min-width:210px;max-width:255px;padding:14px 15px 13px;background:var(--color-card);color:var(--color-card-foreground);">
      <div style="display:flex;align-items:center;gap:6px;padding-right:24px;">
        <span style="display:inline-flex;align-items:center;padding:2px 7px;border-radius:6px;background:${badgeBg};color:#ffffff;font-size:11px;font-weight:700;letter-spacing:0.04em;">
          ${modeLabel}
        </span>
        ${stop.code ? `<span style="font-size:11px;font-weight:600;color:var(--color-label);">${stop.code}</span>` : ''}
      </div>
      <div style="margin-top:6px;font-weight:700;font-size:14px;line-height:1.25;color:var(--color-foreground);">${stop.name}</div>
      ${statusHtml}
      ${distHtml}
      ${transitHtml}
      <div style="margin-top:10px;padding-top:9px;border-top:1px solid var(--color-border);display:flex;align-items:center;justify-content:space-between;gap:8px;">
        <button type="button" data-report-stop-id="${stop.id}" style="display:inline-flex;align-items:center;gap:4px;padding:6px 10px;border-radius:9999px;border:none;background:var(--color-primary);color:var(--color-on-primary);font-size:11.5px;font-weight:700;cursor:pointer;">
          + Laporkan kondisi
        </button>
        <a href="/stops/${stop.id}" style="display:inline-flex;align-items:center;gap:4px;color:var(--color-foreground);font-size:11.5px;font-weight:600;text-decoration:none;">
          Detail &rarr;
        </a>
      </div>
    </div>
  `;
}

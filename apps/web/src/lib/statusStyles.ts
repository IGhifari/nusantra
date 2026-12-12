import type { LiveStatus } from '../types/transit';

export const REPORT_CATEGORY_LABELS = Object.freeze({
  crowding: 'Kepadatan',
  disruption: 'Gangguan',
});

export const SEVERITY_OPTIONS = Object.freeze({
  crowding: [
    { value: 'lengang', label: 'Lengang' },
    { value: 'ramai', label: 'Ramai' },
    { value: 'penuh_sesak', label: 'Penuh Sesak' },
  ],
  disruption: [
    { value: 'keterlambatan', label: 'Keterlambatan' },
    { value: 'jalur_terganggu', label: 'Jalur Terganggu' },
    { value: 'lainnya', label: 'Lainnya' },
  ],
});

export const SEVERITY_ORDER = Object.freeze([
  'jalur_terganggu',
  'penuh_sesak',
  'keterlambatan',
  'lainnya',
  'ramai',
  'lengang',
]);

export const STATUS_META = Object.freeze({
  lengang: {
    label: 'LENGANG',
    titleCase: 'Lengang',
    hex: '#15803d',
    icon: 'check',
    badgeClass: 'bg-status-success-bg text-status-success-fg',
  },
  ramai: {
    label: 'RAMAI',
    titleCase: 'Ramai',
    hex: '#b45309',
    icon: 'users',
    badgeClass: 'bg-status-warning-bg text-status-warning-fg',
  },
  penuh_sesak: {
    label: 'PENUH SESAK',
    titleCase: 'Penuh Sesak',
    hex: '#dc2626',
    icon: 'alert',
    badgeClass: 'bg-status-danger-bg text-status-danger-fg',
  },
  keterlambatan: {
    label: 'TERLAMBAT',
    titleCase: 'Keterlambatan',
    hex: '#dc2626',
    icon: 'clock',
    badgeClass: 'bg-status-danger-bg text-status-danger-fg',
  },
  jalur_terganggu: {
    label: 'TERGANGGU',
    titleCase: 'Jalur Terganggu',
    hex: '#dc2626',
    icon: 'alert',
    badgeClass: 'bg-status-danger-bg text-status-danger-fg',
  },
  lainnya: {
    label: 'GANGGUAN',
    titleCase: 'Lainnya',
    hex: '#dc2626',
    icon: 'alert',
    badgeClass: 'bg-status-danger-bg text-status-danger-fg',
  },
});

export function getStatusMeta(liveStatus?: Pick<LiveStatus, 'severity'> | null) {
  if (!liveStatus?.severity) return null;
  return STATUS_META[liveStatus.severity as keyof typeof STATUS_META] || STATUS_META.lainnya;
}

export function getSeverityLabel(key?: string | null) {
  if (!key) return '';
  if (REPORT_CATEGORY_LABELS[key as keyof typeof REPORT_CATEGORY_LABELS]) return REPORT_CATEGORY_LABELS[key as keyof typeof REPORT_CATEGORY_LABELS];
  return STATUS_META[key as keyof typeof STATUS_META]?.titleCase || key;
}

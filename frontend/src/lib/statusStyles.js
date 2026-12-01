export const STATUS_META = {
  lengang: {
    label: 'Lengang',
    hex: '#16a34a',
    badgeClass: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300',
  },
  ramai: {
    label: 'Ramai',
    hex: '#f59e0b',
    badgeClass: 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-300',
  },
  penuh_sesak: {
    label: 'Penuh Sesak',
    hex: '#dc2626',
    badgeClass: 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300',
  },
  keterlambatan: {
    label: 'Terlambat',
    hex: '#dc2626',
    badgeClass: 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300',
  },
  jalur_terganggu: {
    label: 'Jalur Terganggu',
    hex: '#dc2626',
    badgeClass: 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300',
  },
  lainnya: {
    label: 'Gangguan',
    hex: '#dc2626',
    badgeClass: 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300',
  },
};

export function getStatusMeta(liveStatus) {
  if (!liveStatus?.severity) return null;
  return STATUS_META[liveStatus.severity] || STATUS_META.lainnya;
}

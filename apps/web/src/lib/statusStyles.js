export const STATUS_META = {
  lengang: {
    label: 'LENGANG',
    hex: '#a3e635',
    badgeClass: 'bg-[#c8f53b] text-zinc-900',
  },
  ramai: {
    label: 'RAMAI',
    hex: '#a855f7',
    badgeClass: 'bg-[#e9d5ff] text-purple-950',
  },
  penuh_sesak: {
    label: 'PENUH SESAK',
    hex: '#ef4444',
    badgeClass: 'bg-red-100 text-red-900',
  },
  keterlambatan: {
    label: 'TERLAMBAT',
    hex: '#ef4444',
    badgeClass: 'bg-red-100 text-red-900',
  },
  jalur_terganggu: {
    label: 'TERGANGGU',
    hex: '#ef4444',
    badgeClass: 'bg-red-100 text-red-900',
  },
  lainnya: {
    label: 'GANGGUAN',
    hex: '#ef4444',
    badgeClass: 'bg-red-100 text-red-900',
  },
};

export function getStatusMeta(liveStatus) {
  if (!liveStatus?.severity) return null;
  return STATUS_META[liveStatus.severity] || STATUS_META.lainnya;
}

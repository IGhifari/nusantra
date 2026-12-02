export const TRANSIT_MODES = Object.freeze({
  KRL: 'krl',
  TRANSJAKARTA: 'transjakarta',
});

export const REPORT_CATEGORIES = Object.freeze({
  CROWDING: 'crowding',
  DISRUPTION: 'disruption',
});

export const REPORT_SEVERITIES = Object.freeze({
  crowding: Object.freeze(['lengang', 'ramai', 'penuh_sesak']),
  disruption: Object.freeze(['keterlambatan', 'jalur_terganggu', 'lainnya']),
});

export const VALID_SEVERITIES = Object.freeze({
  crowding: new Set(REPORT_SEVERITIES.crowding),
  disruption: new Set(REPORT_SEVERITIES.disruption),
});

export const EXPIRY_MINUTES = Object.freeze({
  crowding: 60,
  disruption: 180,
});

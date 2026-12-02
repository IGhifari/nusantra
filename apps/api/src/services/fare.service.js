export function getCurrentWibHour() {
  const now = new Date();
  const utcHours = now.getUTCHours();
  return (utcHours + 7) % 24;
}

function toIsoDate(val) {
  if (!val) return null;
  if (val instanceof Date) return val.toISOString().slice(0, 10);
  return String(val).slice(0, 10);
}

export function computeFareIdr(mode, distanceKm, fareRules) {
  const today = new Date().toISOString().slice(0, 10);
  const wibHour = getCurrentWibHour();

  const candidates = fareRules.filter((f) => {
    if (!f.is_active || f.mode !== mode) return false;
    const from = toIsoDate(f.valid_from);
    const to = toIsoDate(f.valid_to);
    if (from && from > today) return false;
    if (to && to < today) return false;
    return true;
  });

  if (mode === 'krl') {
    const rule = candidates.find((f) => f.scheme === 'distance') || candidates[0];
    if (!rule) return 3000;
    const baseKm = Number(rule.base_distance_km ?? 25);
    const stepKm = Number(rule.step_distance_km ?? 10);
    const extraKm = Math.max(0, distanceKm - baseKm);
    const steps = extraKm > 0 ? Math.ceil(extraKm / stepKm) : 0;
    const raw = rule.base_fare_idr + steps * rule.step_fare_idr;
    return rule.max_fare_idr ? Math.min(rule.max_fare_idr, raw) : raw;
  }

  // TransJakarta: pick morning fare (05:00-07:00) if active, else regular flat fare
  const morning = wibHour >= 5 && wibHour < 7
    ? candidates.find((f) => f.code === 'TJ-PAGI')
    : null;
  const reg = candidates.find((f) => f.code === 'TJ-REG') || candidates[0];
  return (morning || reg)?.base_fare_idr ?? 3500;
}

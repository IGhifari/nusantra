const ASSUMED_HOURS_WARNING =
  'Sebagian layanan memakai jam perkiraan — cek aplikasi operator sebelum berangkat.';

/**
 * Collects deduplicated service-hour warnings and assumed-hours status from route legs.
 */
export function collectRouteWarnings(legs) {
  const warnings = [];
  const seenWarnings = new Set();
  const pushWarning = (msg) => {
    if (msg && !seenWarnings.has(msg)) {
      seenWarnings.add(msg);
      warnings.push(msg);
    }
  };

  let hasAssumedHours = false;
  for (const leg of legs) {
    if (leg.type !== 'ride') continue;
    if (leg.service_warning) {
      pushWarning(`${leg.route_name}: ${leg.service_warning}`);
    }
    if (leg.hours_assumed) {
      hasAssumedHours = true;
    }
  }
  if (hasAssumedHours) {
    pushWarning(ASSUMED_HOURS_WARNING);
  }

  return { warnings, hasAssumedHours };
}

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyRouteFare,
  formatDurationCompact,
  formatJourneyTimeWindow,
  resolveAlternativeBadge,
  summarizeWalking,
} from '../src/lib/routePresentation.ts';

function makeRoute(overrides = {}) {
  return {
    legs: [
      {
        type: 'ride',
        mode: 'krl',
        route_id: 1,
        direction_id: 0,
        route_code: 'B',
        route_name: 'Bogor Line',
        color_hex: '#D62828',
        est_fare_idr: 5000,
        distance_km: 15,
        est_wait_minutes: 5,
        est_ride_minutes: 30,
        stop_count: 8,
        from_stop: { id: 1, name: 'Bogor', latitude: -6.59, longitude: 106.79 },
        to_stop: { id: 2, name: 'Manggarai', latitude: -6.21, longitude: 106.85 },
        stops: [],
      },
    ],
    total_est_minutes: 35,
    total_est_fare_idr: 5000,
    transfer_count: 0,
    total_distance_km: 15,
    normal_est_fare_idr: 5000,
    fare_estimated: false,
    fare_unavailable: false,
    warnings: [],
    est_arrival_local: '08:35',
    arrival_zone_label: 'WIB',
    jaklingko: { applied: false, savings_idr: 0 },
    ...overrides,
  };
}

test('classifyRouteFare distinguishes unavailable, Rp0, partial, estimated, and confirmed fares without treating null as Rp0', () => {
  const unavailable = classifyRouteFare(
    makeRoute({ total_est_fare_idr: null, fare_unavailable: true }),
  );
  assert.equal(unavailable.kind, 'unavailable');
  assert.equal(unavailable.displayText, 'Tarif belum tersedia');
  assert.equal(unavailable.isConfirmedZero, false);

  const nullWithoutFlag = classifyRouteFare(
    makeRoute({ total_est_fare_idr: null, fare_unavailable: false }),
  );
  assert.equal(nullWithoutFlag.kind, 'unavailable');
  assert.notEqual(nullWithoutFlag.displayText, 'Rp0');

  const zero = classifyRouteFare(
    makeRoute({ total_est_fare_idr: 0, fare_unavailable: false, fare_estimated: false }),
  );
  assert.equal(zero.kind, 'zero_confirmed');
  assert.equal(zero.displayText, 'Rp0');
  assert.equal(zero.badgeLabel, 'Gratis');

  const estimated = classifyRouteFare(
    makeRoute({ total_est_fare_idr: 27000, fare_estimated: true }),
  );
  assert.equal(estimated.kind, 'estimated');
  assert.equal(estimated.badgeLabel, 'perkiraan');

  const partial = classifyRouteFare(
    makeRoute({
      total_est_fare_idr: 5000,
      legs: [
        makeRoute().legs[0],
        { ...makeRoute().legs[0], est_fare_idr: null },
      ],
    }),
  );
  assert.equal(partial.kind, 'partial');
  assert.equal(partial.badgeLabel, 'Sebagian belum tersedia');

  const confirmed = classifyRouteFare(makeRoute({ total_est_fare_idr: 5000, fare_estimated: false }));
  assert.equal(confirmed.kind, 'confirmed');
  assert.equal(confirmed.badgeLabel, null);
});

test('resolveAlternativeBadge assigns comparison labels only when justified by actual route metrics', () => {
  const fastExpensive = makeRoute({ total_est_minutes: 30, total_est_fare_idr: 15000, transfer_count: 1 });
  const slowCheaper = makeRoute({ total_est_minutes: 45, total_est_fare_idr: 5000, transfer_count: 0 });
  const unavailableFare = makeRoute({ total_est_minutes: 25, total_est_fare_idr: null, fare_unavailable: true, transfer_count: 1 });

  assert.equal(resolveAlternativeBadge([fastExpensive, slowCheaper], 0, 'fastest').label, 'TERCEPAT');
  assert.equal(resolveAlternativeBadge([fastExpensive, slowCheaper], 1, 'fastest').label, 'TERMURAH');

  // An unavailable-fare route at index 0 under sortBy='cheapest' must NOT be labeled TERMURAH
  assert.notEqual(
    resolveAlternativeBadge([unavailableFare, slowCheaper], 0, 'cheapest').label,
    'TERMURAH',
  );
  assert.equal(resolveAlternativeBadge([slowCheaper, fastExpensive], 0, 'cheapest').label, 'TERMURAH');
  assert.equal(resolveAlternativeBadge([slowCheaper, fastExpensive], 0, 'fewest_transfers').label, 'LANGSUNG');
});

test('formatJourneyTimeWindow detects same-day, overnight (+1 hari), and cross-timezone (WIB -> WITA / WIT) journeys accurately', () => {
  const sameDay = formatJourneyTimeWindow({
    departAt: '2026-12-27T08:00:00+07:00',
    departTimeLocal: '08:00',
    departZoneLabel: 'WIB',
    arrivalLocal: '08:45',
    arrivalZoneLabel: 'WIB',
    totalEstMinutes: 45,
  });
  assert.equal(sameDay.isOvernight, false);
  assert.equal(sameDay.isCrossTimezone, false);
  assert.equal(sameDay.dayOffset, 0);

  const overnight = formatJourneyTimeWindow({
    departAt: '2026-12-27T23:15:00+07:00',
    departTimeLocal: '23:15',
    departZoneLabel: 'WIB',
    arrivalLocal: '00:45',
    arrivalZoneLabel: 'WIB',
    totalEstMinutes: 90,
  });
  assert.equal(overnight.isOvernight, true);
  assert.equal(overnight.dayOffset, 1);
  assert.match(overnight.arrivalDateLabel, /28/);

  const crossZone = formatJourneyTimeWindow({
    departAt: '2026-12-27T08:00:00+07:00',
    departTimeLocal: '08:00',
    departZoneLabel: 'WIB',
    arrivalLocal: '11:30',
    arrivalZoneLabel: 'WITA',
    totalEstMinutes: 150,
  });
  assert.equal(crossZone.isCrossTimezone, true);
  assert.equal(crossZone.isOvernight, false);
  assert.equal(crossZone.departZone, 'WIB');
  assert.equal(crossZone.arrivalZone, 'WITA');

  const crossZoneOvernight = formatJourneyTimeWindow({
    departAt: '2026-12-27T22:30:00+07:00',
    departTimeLocal: '22:30',
    departZoneLabel: 'WIB',
    arrivalLocal: '01:00',
    arrivalZoneLabel: 'WITA',
    totalEstMinutes: 90,
  });
  assert.equal(crossZoneOvernight.isCrossTimezone, true);
  assert.equal(crossZoneOvernight.isOvernight, true);
  assert.equal(crossZoneOvernight.dayOffset, 1);
});

test('summarizeWalking and formatDurationCompact compute honest walking and duration summaries', () => {
  const walk = summarizeWalking([
    makeRoute().legs[0],
    {
      type: 'transfer',
      mode: 'walk',
      est_minutes: 4,
      walk_distance_m: 260,
      transfer_uncertain: true,
      from_stop: { id: 2, name: 'A', latitude: 0, longitude: 0 },
      to_stop: { id: 3, name: 'B', latitude: 0, longitude: 0 },
      stops: [],
    },
  ]);
  assert.deepEqual(walk, {
    walkLegs: 1,
    totalWalkMinutes: 4,
    totalWalkMeters: 260,
    hasUncertainWalk: true,
  });

  assert.equal(formatDurationCompact(45), '45 mnt');
  assert.equal(formatDurationCompact(60), '1 jam');
  assert.equal(formatDurationCompact(95), '1 j 35 mnt');
});

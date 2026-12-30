import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildScheduledDepartAt,
  formatDepartureSummary,
  getExplicitOffsetMismatch,
  getLocalDateYMD,
  getLocalTimeHHMM,
  resolveOriginTimezone,
  resolveSelectedOriginTimezone,
} from '../src/lib/departureTime.ts';
import { computeActiveFilterCount, summarizeRegionalCoverage } from '../src/lib/plannerFilters.ts';

test('resolveOriginTimezone distinguishes WIB, WITA, WIT, and unresolved fallback honestly', () => {
  assert.deepEqual(resolveOriginTimezone('Asia/Jakarta'), {
    timeZone: 'Asia/Jakarta',
    label: 'WIB',
    offset: '+07:00',
    resolved: true,
  });
  assert.deepEqual(resolveOriginTimezone('Asia/Pontianak'), {
    timeZone: 'Asia/Pontianak',
    label: 'WIB',
    offset: '+07:00',
    resolved: true,
  });
  assert.deepEqual(resolveOriginTimezone('Asia/Makassar'), {
    timeZone: 'Asia/Makassar',
    label: 'WITA',
    offset: '+08:00',
    resolved: true,
  });
  assert.deepEqual(resolveOriginTimezone('Asia/Jayapura'), {
    timeZone: 'Asia/Jayapura',
    label: 'WIT',
    offset: '+09:00',
    resolved: true,
  });
  assert.deepEqual(resolveOriginTimezone(undefined), {
    timeZone: 'Asia/Jakarta',
    label: 'WIB',
    offset: '+07:00',
    resolved: false,
  });
  assert.deepEqual(resolveOriginTimezone('Invalid/Zone'), {
    timeZone: 'Asia/Jakarta',
    label: 'WIB',
    offset: '+07:00',
    resolved: false,
  });
});

test('midnight boundary formatting across UTC, WIB (+07:00), WITA (+08:00), and WIT (+09:00)', () => {
  // 2026-12-26T15:30:00Z -> WIB 22:30 (26th), WITA 23:30 (26th), WIT 00:30 (27th)
  const instantA = new Date('2026-12-26T15:30:00Z');
  assert.equal(getLocalDateYMD('UTC', instantA), '2026-12-26');
  assert.equal(getLocalTimeHHMM('UTC', instantA), '15:30');
  assert.equal(getLocalDateYMD('Asia/Jakarta', instantA), '2026-12-26');
  assert.equal(getLocalTimeHHMM('Asia/Jakarta', instantA), '22:30');
  assert.equal(getLocalDateYMD('Asia/Makassar', instantA), '2026-12-26');
  assert.equal(getLocalTimeHHMM('Asia/Makassar', instantA), '23:30');
  assert.equal(getLocalDateYMD('Asia/Jayapura', instantA), '2026-12-27');
  assert.equal(getLocalTimeHHMM('Asia/Jayapura', instantA), '00:30');

  // 2026-12-26T16:30:00Z -> WIB 23:30 (26th), WITA 00:30 (27th), WIT 01:30 (27th)
  const instantB = new Date('2026-12-26T16:30:00Z');
  assert.equal(getLocalDateYMD('Asia/Jakarta', instantB), '2026-12-26');
  assert.equal(getLocalDateYMD('Asia/Makassar', instantB), '2026-12-27');
  assert.equal(getLocalTimeHHMM('Asia/Makassar', instantB), '00:30');
  assert.equal(getLocalDateYMD('Asia/Jayapura', instantB), '2026-12-27');
  assert.equal(getLocalTimeHHMM('Asia/Jayapura', instantB), '01:30');

  // 2026-12-26T17:05:00Z -> WIB 00:05 (27th)
  const instantC = new Date('2026-12-26T17:05:00Z');
  assert.equal(getLocalDateYMD('Asia/Jakarta', instantC), '2026-12-27');
  assert.equal(getLocalTimeHHMM('Asia/Jakarta', instantC), '00:05');
});

test('scheduled departure builder, offset mismatch disclosure, and concise summary', () => {
  assert.equal(
    buildScheduledDepartAt({ dateYmd: null, timeHHMM: '08:00', offset: '+07:00' }),
    '08:00',
  );
  assert.equal(
    buildScheduledDepartAt({ dateYmd: '2026-12-27', timeHHMM: '08:00', offset: '+08:00' }),
    '2026-12-27T08:00:00+08:00',
  );
  assert.equal(
    buildScheduledDepartAt({ dateYmd: '2026-12-27', timeHHMM: '08:00', offset: '+09:00' }),
    '2026-12-27T08:00:00+09:00',
  );
  assert.equal(
    buildScheduledDepartAt({ dateYmd: '2026-02-31', timeHHMM: '08:00', offset: '+07:00' }),
    '08:00',
  );

  // Explicit WIB timestamp when origin switches to WITA triggers mismatch disclosure instead of silent rewrite
  const witaInfo = resolveOriginTimezone('Asia/Makassar');
  assert.deepEqual(getExplicitOffsetMismatch('2026-12-27T08:00:00+07:00', witaInfo), {
    timestampOffset: '+07:00',
    timestampZoneLabel: 'WIB',
  });
  assert.equal(getExplicitOffsetMismatch('2026-12-27T08:00:00+08:00', witaInfo), null);

  assert.equal(
    formatDepartureSummary({ departMode: 'now', departTime: '08:00', originZoneLabel: 'WIB' }),
    'Sekarang',
  );
  assert.equal(
    formatDepartureSummary({ departMode: 'custom', departTime: '08:00', originZoneLabel: 'WITA' }),
    '08:00 WITA',
  );
  const datedSummary = formatDepartureSummary({
    departMode: 'custom',
    departTime: '08:00',
    departAtIso: '2026-12-27T08:00:00+09:00',
    originZoneLabel: 'WIT',
  });
  assert.match(datedSummary, /27.*08:00 WIT/);
});

test('computeActiveFilterCount and summarizeRegionalCoverage compute counts dynamically', () => {
  assert.equal(
    computeActiveFilterCount({ selectedModesCount: 31, availableModesCount: 31, sortBy: 'fastest', avoidDisruptions: false }),
    0,
  );
  assert.equal(
    computeActiveFilterCount({ selectedModesCount: 28, availableModesCount: 31, sortBy: 'cheapest', avoidDisruptions: true }),
    3,
  );

  const summary = summarizeRegionalCoverage([
    { code: 'a', name: 'A', status: 'active', active_routes_count: 10, active_stops_count: 50, available_modes: [], coverage: { classification: 'broader_network', served_active_routes: 10, served_stops: 50, inactive_owned_routes: 0 } },
    { code: 'b', name: 'B', status: 'active', active_routes_count: 1, active_stops_count: 2, available_modes: [], coverage: { classification: 'limited_corridor', served_active_routes: 1, served_stops: 2, inactive_owned_routes: 0 } },
    { code: 'c', name: 'C', status: 'active', active_routes_count: 0, active_stops_count: 4, available_modes: [], coverage: { classification: 'unavailable', served_active_routes: 0, served_stops: 4, inactive_owned_routes: 2 } },
  ]);
  assert.deepEqual(summary, { registeredCount: 3, modeledServiceCount: 2, unavailableCount: 1 });
});

test('TZ-01..06: resolveSelectedOriginTimezone resolves WITA/WIT/WIB, rejects stale origin mismatch, and discloses unknown metadata honestly', () => {
  const regions = [
    { code: 'jabodetabek', timezone: 'Asia/Jakarta' },
    { code: 'bali', timezone: 'Asia/Makassar' },
    { code: 'sorong', timezone: 'Asia/Jayapura' },
    { code: 'unknown_tz_region', timezone: undefined },
  ];

  // TZ-01: WITA origin outside national list
  assert.deepEqual(
    resolveSelectedOriginTimezone({
      fromId: '9001',
      originStop: { id: 9001, region_code: 'bali' },
      regions,
    }),
    { timeZone: 'Asia/Makassar', label: 'WITA', offset: '+08:00', resolved: true }
  );

  // TZ-02: WIT origin outside national list
  assert.deepEqual(
    resolveSelectedOriginTimezone({
      fromId: '9002',
      originStop: { id: 9002, region_code: 'sorong' },
      regions,
    }),
    { timeZone: 'Asia/Jayapura', label: 'WIT', offset: '+09:00', resolved: true }
  );

  // TZ-03: WIB origin and empty fromId
  assert.deepEqual(
    resolveSelectedOriginTimezone({
      fromId: '10',
      originStop: { id: 10, region_code: 'jabodetabek' },
      regions,
    }),
    { timeZone: 'Asia/Jakarta', label: 'WIB', offset: '+07:00', resolved: true }
  );
  assert.deepEqual(
    resolveSelectedOriginTimezone({ fromId: '', originStop: null, regions }),
    { timeZone: 'Asia/Jakarta', label: 'WIB', offset: '+07:00', resolved: true }
  );

  // TZ-04: stale originStop from a different stop ID must NEVER be reused
  assert.deepEqual(
    resolveSelectedOriginTimezone({
      fromId: '10',
      originStop: { id: 9001, region_code: 'bali' },
      regions,
    }),
    { timeZone: 'Asia/Jakarta', label: 'WIB', offset: '+07:00', resolved: false }
  );

  // TZ-06: unresolved origin stop or unknown region timezone is disclosed honestly
  assert.deepEqual(
    resolveSelectedOriginTimezone({ fromId: '99999', originStop: null, regions }),
    { timeZone: 'Asia/Jakarta', label: 'WIB', offset: '+07:00', resolved: false }
  );
  assert.deepEqual(
    resolveSelectedOriginTimezone({
      fromId: '9003',
      originStop: { id: 9003, region_code: 'unknown_tz_region' },
      regions,
    }),
    { timeZone: 'Asia/Jakarta', label: 'WIB', offset: '+07:00', resolved: false }
  );
});

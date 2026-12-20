import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  evaluateRouteService,
  formatMinuteOfDayWib,
  getWibParts,
  parseDepartAt,
} from '../src/utils/wibTime.js';

vi.mock('../src/config/db.js', () => ({
  pool: {
    query: vi.fn(),
    on: vi.fn(),
  },
}));

import { pool } from '../src/config/db.js';
import { invalidateNetworkCache, planRoutes } from '../src/services/routing.js';

describe('WIB (UTC+7) explicit time utilities & service window rules', () => {
  it('computes WIB components explicitly from UTC timestamps regardless of server timezone', () => {
    // 2026-12-07T00:30:00Z = Monday 2026-12-07 07:30 WIB
    const monMorning = getWibParts(new Date('2026-12-07T00:30:00Z'));
    expect(monMorning.isoDate).toBe('2026-12-07');
    expect(monMorning.hhmm).toBe('07:30');
    expect(monMorning.dayType).toBe('weekday');
    expect(monMorning.minuteOfDay).toBe(450);

    // 2026-12-05T18:30:00Z = Sunday 2026-12-06 01:30 WIB (crosses UTC date boundary)
    const sunMidnight = getWibParts(new Date('2026-12-05T18:30:00Z'));
    expect(sunMidnight.isoDate).toBe('2026-12-06');
    expect(sunMidnight.hhmm).toBe('01:30');
    expect(sunMidnight.dayType).toBe('weekend');
    expect(sunMidnight.minuteOfDay).toBe(90);
  });

  it('parses valid depart_at formats (HH:MM, ISO +07:00, ISO Z, now) and rejects invalid values', () => {
    const ref = new Date('2026-12-07T03:00:00Z'); // Monday 10:00 WIB

    const def = parseDepartAt(undefined, ref);
    expect(def.explicit).toBe(false);
    expect(def.hhmm).toBe('10:00');

    const hhmm = parseDepartAt('07:45', ref);
    expect(hhmm.explicit).toBe(true);
    expect(hhmm.hhmm).toBe('07:45');
    expect(hhmm.isoDate).toBe('2026-12-07');

    const isoZ = parseDepartAt('2026-12-05T01:00:00Z', ref);
    expect(isoZ.hhmm).toBe('08:00');
    expect(isoZ.dayType).toBe('weekend');

    expect(parseDepartAt('25:99', ref).error).toBeTruthy();
    expect(parseDepartAt('2026-02-30T08:00:00+07:00', ref).error).toBeTruthy();
    expect(parseDepartAt('besok-pagi', ref).error).toBeTruthy();
  });

  it('handles overnight AMARI windows (22:00-05:00+1) without false last-service warnings', () => {
    const amariCorridor = [
      { day_type: 'all', start_minute: 300, end_minute: 1320, headway_minutes: 6, is_assumed: false },
      { day_type: 'all', start_minute: 1320, end_minute: 1740, headway_minutes: 30, is_assumed: false },
    ];

    // 21:40 WIB -> transitions continuously into AMARI at 22:00 -> NO last-service warning
    const lateEvening = evaluateRouteService(amariCorridor, { dayOfWeek: 1, minuteOfDay: 21 * 60 + 40 }, 10);
    expect(lateEvening.operating).toBe(true);
    expect(lateEvening.headwayMinutes).toBe(6);
    expect(lateEvening.lastServiceWarning).toBeNull();

    // 02:00 WIB -> served by overnight AMARI window (1320..1740 covers 120+1440=1560)
    const midnight = evaluateRouteService(amariCorridor, { dayOfWeek: 1, minuteOfDay: 120 }, 10);
    expect(midnight.operating).toBe(true);
    expect(midnight.headwayMinutes).toBe(30);
    expect(midnight.lastServiceWarning).toBeNull();
  });

  it('blocks officially closed routes (is_assumed=false), warns near closing, and NEVER blocks is_assumed=true routes', () => {
    const officialMrt = [
      { day_type: 'weekday', start_minute: 300, end_minute: 1440, headway_minutes: 10, is_assumed: false },
      { day_type: 'weekday', start_minute: 420, end_minute: 540, headway_minutes: 5, is_assumed: false },
      { day_type: 'weekend', start_minute: 300, end_minute: 1440, headway_minutes: 10, is_assumed: false },
    ];

    // Weekday peak 07:30 -> 5 min headway
    const peak = evaluateRouteService(officialMrt, { dayOfWeek: 1, minuteOfDay: 450 }, 7.5);
    expect(peak.operating).toBe(true);
    expect(peak.headwayMinutes).toBe(5);

    // Saturday 07:30 -> 10 min headway
    const weekend = evaluateRouteService(officialMrt, { dayOfWeek: 6, minuteOfDay: 450 }, 7.5);
    expect(weekend.operating).toBe(true);
    expect(weekend.headwayMinutes).toBe(10);

    // 23:30 -> within 45 min of 24:00 -> warning with "perkiraan, cek aplikasi operator"
    const closing = evaluateRouteService(officialMrt, { dayOfWeek: 1, minuteOfDay: 23 * 60 + 30 }, 7.5);
    expect(closing.operating).toBe(true);
    expect(closing.lastServiceWarning).toContain('24:00 WIB');
    expect(closing.lastServiceWarning).toContain('perkiraan, cek aplikasi operator');

    // 02:00 -> blocked, next service at 05:00 (300)
    const closed = evaluateRouteService(officialMrt, { dayOfWeek: 1, minuteOfDay: 120 }, 7.5);
    expect(closed.operating).toBe(false);
    expect(closed.nextServiceMinute).toBe(300);
    expect(formatMinuteOfDayWib(closed.nextServiceMinute)).toBe('05:00');

    // Assumed window (is_assumed=true) at 02:00 -> MUST NOT block, attaches "jam perkiraan"
    const assumedKrl = [
      { day_type: 'all', start_minute: 250, end_minute: 1410, headway_minutes: 15, is_assumed: true },
    ];
    const assumedLate = evaluateRouteService(assumedKrl, { dayOfWeek: 1, minuteOfDay: 120 }, 15);
    expect(assumedLate.operating).toBe(true);
    expect(assumedLate.isAssumed).toBe(true);
    expect(assumedLate.assumedWarning.toLowerCase()).toContain('jam perkiraan');
  });

  it('applies KRL tolerance boundary strictly: blocked beyond tolerance, allowed with "jam perkiraan" within tolerance, non-KRL unchanged', () => {
    // Window 04:00 (240) - 23:55 (1435)
    const krlBogor = [
      { day_type: 'all', start_minute: 240, end_minute: 1435, headway_minutes: 10, is_assumed: false },
    ];

    // Default tolerance = 30 min:
    // 03:29 (209 -> 31 min before 04:00) -> blocked
    const at0329 = evaluateRouteService(krlBogor, { dayOfWeek: 1, minuteOfDay: 3 * 60 + 29 }, 10, { toleranceMinutes: 30 });
    expect(at0329.operating).toBe(false);
    expect(at0329.nextServiceMinute).toBe(240);

    // 03:30 (210 -> exactly 30 min before 04:00) -> allowed with "jam perkiraan"
    const at0330 = evaluateRouteService(krlBogor, { dayOfWeek: 1, minuteOfDay: 3 * 60 + 30 }, 10, { toleranceMinutes: 30 });
    expect(at0330.operating).toBe(true);
    expect(at0330.isAssumed).toBe(true);
    expect(at0330.assumedWarning.toLowerCase()).toContain('jam perkiraan');

    // 03:45 (225 -> 15 min before 04:00) -> allowed with "jam perkiraan"
    const at0345 = evaluateRouteService(krlBogor, { dayOfWeek: 1, minuteOfDay: 3 * 60 + 45 }, 10, { toleranceMinutes: 30 });
    expect(at0345.operating).toBe(true);
    expect(at0345.isAssumed).toBe(true);

    // Cross-midnight after 23:55: 00:10 (15 min after 23:55) -> allowed with "jam perkiraan"
    const at0010 = evaluateRouteService(krlBogor, { dayOfWeek: 2, minuteOfDay: 10 }, 10, { toleranceMinutes: 30 });
    expect(at0010.operating).toBe(true);
    expect(at0010.isAssumed).toBe(true);

    // Cross-midnight after 23:55: 00:30 (35 min after 23:55) -> blocked
    const at0030 = evaluateRouteService(krlBogor, { dayOfWeek: 2, minuteOfDay: 30 }, 10, { toleranceMinutes: 30 });
    expect(at0030.operating).toBe(false);

    // Custom tolerance = 20 min: 03:35 (25 min before 04:00) blocked, 03:45 (15 min) allowed with warning
    const customBlocked = evaluateRouteService(krlBogor, { dayOfWeek: 1, minuteOfDay: 3 * 60 + 35 }, 10, { toleranceMinutes: 20 });
    expect(customBlocked.operating).toBe(false);
    const customAllowed = evaluateRouteService(krlBogor, { dayOfWeek: 1, minuteOfDay: 3 * 60 + 45 }, 10, { toleranceMinutes: 20 });
    expect(customAllowed.operating).toBe(true);
    expect(customAllowed.isAssumed).toBe(true);

    // Non-KRL (tolerance = 0): 04:45 (15 min before 05:00) remains strictly blocked
    const mrt = [
      { day_type: 'all', start_minute: 300, end_minute: 1440, headway_minutes: 10, is_assumed: false },
    ];
    const mrtBefore = evaluateRouteService(mrt, { dayOfWeek: 1, minuteOfDay: 4 * 60 + 45 }, 10, { toleranceMinutes: 0 });
    expect(mrtBefore.operating).toBe(false);
  });

  it('HW-01: validates estimated boarding across midnight for weekend-only 24h vs continuous daily 24h and overnight windows', () => {
    // Boundary inclusivity rule: estimated boarding (clockMin + estWaitMin) <= continuousEnd is allowed;
    // > continuousEnd is blocked (strictly closed when next day does not continue at 00:00).
    const weekend24hWeekdayDaytime = [
      { day_type: 'weekday', start_minute: 330, end_minute: 1290, headway_minutes: 75, is_assumed: false },
      { day_type: 'weekend', start_minute: 0, end_minute: 1440, headway_minutes: 90, is_assumed: false },
    ];

    // 1. Saturday -> Sunday continuous 24h: Sat 23:30 & 23:59 WIT continue into Sun 00:00 without warning
    for (const [h, m] of [[23, 30], [23, 59]]) {
      const satLate = evaluateRouteService(
        weekend24hWeekdayDaytime,
        { dayOfWeek: 6, minuteOfDay: h * 60 + m },
        75,
        { zoneLabel: 'WIT' }
      );
      expect(satLate.operating).toBe(true);
      expect(satLate.headwayMinutes).toBe(90);
      expect(satLate.lastServiceWarning).toBeNull();
    }

    // 2. Sunday -> Monday (Monday opens 05:30, NOT 00:00): estWaitMin = 45m, continuousEnd = 1440
    // Sun 23:14 (1394 + 45 = 1439 <= 1440): operating, boards before midnight, >45m remaining -> no warning
    const sun2314 = evaluateRouteService(
      weekend24hWeekdayDaytime,
      { dayOfWeek: 0, minuteOfDay: 23 * 60 + 14 },
      75,
      { zoneLabel: 'WIT' }
    );
    expect(sun2314.operating).toBe(true);
    expect(sun2314.headwayMinutes).toBe(90);
    expect(sun2314.lastServiceWarning).toBeNull();

    // Sun 23:15 (1395 + 45 = 1440 <= 1440): inclusive midnight boundary -> operating with 24:00 WIT last-service warning
    const sun2315 = evaluateRouteService(
      weekend24hWeekdayDaytime,
      { dayOfWeek: 0, minuteOfDay: 23 * 60 + 15 },
      75,
      { zoneLabel: 'WIT' }
    );
    expect(sun2315.operating).toBe(true);
    expect(sun2315.headwayMinutes).toBe(90);
    expect(sun2315.lastServiceWarning).toContain('24:00 WIT');

    // Sun 23:16, 23:30, 23:59 (est boarding > 1440 into closed Monday): blocked -> next service Mon 05:30 (1440 + 330 = 1770)
    for (const [h, m] of [[23, 16], [23, 30], [23, 59]]) {
      const sunBlocked = evaluateRouteService(
        weekend24hWeekdayDaytime,
        { dayOfWeek: 0, minuteOfDay: h * 60 + m },
        75,
        { zoneLabel: 'WIT' }
      );
      expect(sunBlocked.operating).toBe(false);
      expect(sunBlocked.nextServiceMinute).toBe(1770);
      expect(formatMinuteOfDayWib(sunBlocked.nextServiceMinute)).toBe('05:30');
    }

    // 3. Monday 00:00 blocked -> Mon 05:30 (330); Monday 05:30 operating
    const mon0000 = evaluateRouteService(
      weekend24hWeekdayDaytime,
      { dayOfWeek: 1, minuteOfDay: 0 },
      75,
      { zoneLabel: 'WIT' }
    );
    expect(mon0000.operating).toBe(false);
    expect(mon0000.nextServiceMinute).toBe(330);
    expect(formatMinuteOfDayWib(mon0000.nextServiceMinute)).toBe('05:30');

    const mon0530 = evaluateRouteService(
      weekend24hWeekdayDaytime,
      { dayOfWeek: 1, minuteOfDay: 330 },
      75,
      { zoneLabel: 'WIT' }
    );
    expect(mon0530.operating).toBe(true);
    expect(mon0530.headwayMinutes).toBe(75);

    // 4. Genuine daily 24-hour ferry (day_type='all', 0..1440, e.g. Ketapang-Gilimanuk): operates at Sun 23:30 & 23:59
    const daily24hFerry = [
      { day_type: 'all', start_minute: 0, end_minute: 1440, headway_minutes: 60, is_assumed: false },
    ];
    for (const dow of [0, 1, 5, 6]) {
      for (const min of [0, 23 * 60 + 30, 23 * 60 + 59]) {
        const res = evaluateRouteService(daily24hFerry, { dayOfWeek: dow, minuteOfDay: min }, 60, { zoneLabel: 'WIB' });
        expect(res.operating).toBe(true);
        expect(res.lastServiceWarning).toBeNull();
      }
    }

    // 5. Existing strict weekday closing boundary (21:30 = 1290, hw=75 -> estWait=37.5): 20:52 allowed, 20:53 blocked
    expect(evaluateRouteService(weekend24hWeekdayDaytime, { dayOfWeek: 1, minuteOfDay: 20 * 60 + 52 }, 75, { zoneLabel: 'WIT' }).operating).toBe(true);
    const mon2053 = evaluateRouteService(weekend24hWeekdayDaytime, { dayOfWeek: 1, minuteOfDay: 20 * 60 + 53 }, 75, { zoneLabel: 'WIT' });
    expect(mon2053.operating).toBe(false);
    expect(mon2053.nextServiceMinute).toBe(1770);

    // 6. Synthetic overnight window (weekday 22:00-02:00+1 = 1320..1560, hw=30 -> estWait=15)
    const overnightOnly = [
      { day_type: 'weekday', start_minute: 1320, end_minute: 1560, headway_minutes: 30, is_assumed: false },
    ];
    expect(evaluateRouteService(overnightOnly, { dayOfWeek: 5, minuteOfDay: 23 * 60 + 50 }, 30, { zoneLabel: 'WIT' }).operating).toBe(true);
    const sat0145 = evaluateRouteService(overnightOnly, { dayOfWeek: 6, minuteOfDay: 1 * 60 + 45 }, 30, { zoneLabel: 'WIT' });
    expect(sat0145.operating).toBe(true);
    expect(sat0145.lastServiceWarning).toContain('02:00 WIT');
    const sat0146 = evaluateRouteService(overnightOnly, { dayOfWeek: 6, minuteOfDay: 1 * 60 + 46 }, 30, { zoneLabel: 'WIT' });
    expect(sat0146.operating).toBe(false);
  });

  it('HW-01: parses WIT timestamps host-timezone-independently and preserves next_service_at across midnight', () => {
    const sun2330Wit = parseDepartAt('2026-12-27T23:30:00+09:00', new Date('2026-12-20T00:00:00Z'), 'Asia/Jayapura');
    expect('error' in sun2330Wit).toBe(false);
    if (!('error' in sun2330Wit)) {
      expect(sun2330Wit.dayOfWeek).toBe(0);
      expect(sun2330Wit.minuteOfDay).toBe(23 * 60 + 30);
      expect(sun2330Wit.dayType).toBe('weekend');
    }
    const mon0000Wit = parseDepartAt('2026-12-28T00:00:00+09:00', new Date('2026-12-20T00:00:00Z'), 'Asia/Jayapura');
    expect('error' in mon0000Wit).toBe(false);
    if (!('error' in mon0000Wit)) {
      expect(mon0000Wit.dayOfWeek).toBe(1);
      expect(mon0000Wit.minuteOfDay).toBe(0);
      expect(mon0000Wit.dayType).toBe('weekday');
    }
  });

  it('G.3 characterization: ranks overlapping windows (specific day_type > narrower span > shorter headway) and handles fractional waits', () => {
    const overlapping = [
      { day_type: 'all', start_minute: 300, end_minute: 1200, headway_minutes: 5, is_assumed: false },
      { day_type: 'weekday', start_minute: 300, end_minute: 1200, headway_minutes: 15, is_assumed: false },
      { day_type: 'weekday', start_minute: 420, end_minute: 540, headway_minutes: 9, is_assumed: false },
      { day_type: 'weekday', start_minute: 420, end_minute: 540, headway_minutes: 7, is_assumed: false },
    ];
    // At 08:00 Mon (480): weekday beats 'all', narrower 420..540 beats 300..1200, shorter 7m beats 9m
    const peak = evaluateRouteService(overlapping, { dayOfWeek: 1, minuteOfDay: 480 }, 10);
    expect(peak.operating).toBe(true);
    expect(peak.headwayMinutes).toBe(7);

    // At 10:00 Mon (600): weekday 300..1200 (15m) beats 'all' 300..1200 (5m)
    const offPeak = evaluateRouteService(overlapping, { dayOfWeek: 1, minuteOfDay: 600 }, 10);
    expect(offPeak.operating).toBe(true);
    expect(offPeak.headwayMinutes).toBe(15);

    // Fractional wait boundary: hw=7 -> estWait=3.5; at 1196 (1196+3.5=1199.5 <= 1200) allowed; 1197 (1200.5 > 1200) blocked
    const fractional = [{ day_type: 'all', start_minute: 300, end_minute: 1200, headway_minutes: 7, is_assumed: false }];
    expect(evaluateRouteService(fractional, { dayOfWeek: 1, minuteOfDay: 1196 }, 7).operating).toBe(true);
    expect(evaluateRouteService(fractional, { dayOfWeek: 1, minuteOfDay: 1197 }, 7).operating).toBe(false);
  });

  it('G.3 characterization: scans up to 7 days for nextServiceMinute and returns null when no day matches', () => {
    // Weekday-only route at Friday 22:00 (dow=5, min=1320) -> next opening Monday 06:00 (360 + 3*1440 = 4680)
    const weekdayOnly = [{ day_type: 'weekday', start_minute: 360, end_minute: 1200, headway_minutes: 20, is_assumed: false }];
    const friLate = evaluateRouteService(weekdayOnly, { dayOfWeek: 5, minuteOfDay: 1320 }, 20);
    expect(friLate.operating).toBe(false);
    expect(friLate.nextServiceMinute).toBe(360 + 3 * 1440);

    // Weekend-only route at Monday 08:00 (dow=1, min=480) -> next opening Saturday 07:00 (420 + 5*1440 = 7620)
    const weekendOnly = [{ day_type: 'weekend', start_minute: 420, end_minute: 1080, headway_minutes: 30, is_assumed: false }];
    const monMorning = evaluateRouteService(weekendOnly, { dayOfWeek: 1, minuteOfDay: 480 }, 30);
    expect(monMorning.operating).toBe(false);
    expect(monMorning.nextServiceMinute).toBe(420 + 5 * 1440);

    // Non-matching day_type -> operating=false, nextServiceMinute=null
    const impossible = [{ day_type: 'holiday_only', start_minute: 420, end_minute: 1080, headway_minutes: 30, is_assumed: false }];
    const none = evaluateRouteService(impossible, { dayOfWeek: 1, minuteOfDay: 480 }, 30);
    expect(none.operating).toBe(false);
    expect(none.nextServiceMinute).toBeNull();
  });

  it('G.3 characterization: parses offset-less ISO timestamps in WITA/WIT and validates leap dates', () => {
    const ref = new Date('2026-12-20T00:00:00Z');
    const witaLocal = parseDepartAt('2026-12-21T08:15', ref, 'Asia/Makassar');
    expect('error' in witaLocal).toBe(false);
    if (!('error' in witaLocal)) {
      expect(witaLocal.zoneLabel).toBe('WITA');
      expect(witaLocal.isoWib).toBe('2026-12-21T08:15:00+08:00');
    }

    const witLocal = parseDepartAt('2026-12-21T08:15:30', ref, 'Asia/Jayapura');
    expect('error' in witLocal).toBe(false);
    if (!('error' in witLocal)) {
      expect(witLocal.zoneLabel).toBe('WIT');
      expect(witLocal.isoWib).toBe('2026-12-21T08:15:00+09:00');
    }

    expect('error' in parseDepartAt('2026-02-29T08:00:00+07:00', ref, 'Asia/Jakarta')).toBe(true);
    expect('error' in parseDepartAt('2028-02-29T08:00:00+07:00', ref, 'Asia/Jakarta')).toBe(false);
  });
});

describe('Bagian 1 & 2 routing behavior (mocked DB)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    invalidateNetworkCache();
  });

  it('collapses inactive (is_active=FALSE) intermediate stops so routes pass through without boarding/alighting/transferring', async () => {
    // Stop 2 (Matraman) is inactive -> excluded from stopsRes (WHERE is_active=TRUE),
    // still present in route_stops between Stop 1 (Pramuka) and Stop 3 (Manggarai),
    // and referenced in transfers.
    pool.query
      .mockResolvedValueOnce({
        rows: [
          { id: 1, code: 'LJ08', name: 'Pramuka', mode: 'lrt', latitude: -6.19, longitude: 106.87, metadata: {} },
          { id: 3, code: 'LJ11', name: 'Manggarai', mode: 'lrt', latitude: -6.21, longitude: 106.85, metadata: {} },
          { id: 4, code: 'TJ1', name: 'Halte Matraman', mode: 'transjakarta', latitude: -6.20, longitude: 106.86, metadata: {} },
        ],
      })
      .mockResolvedValueOnce({
        rows: [
          { id: 10, code: 'LJ', name: 'LRT Jakarta', mode: 'lrt', color_hex: '#B45309', avg_headway_minutes: 10, avg_stop_minutes: 3 },
        ],
      })
      .mockResolvedValueOnce({
        rows: [
          { route_id: 10, stop_id: 1, direction_id: 0, stop_sequence: 1, distance_from_prev_km: 0, est_minutes_from_prev: 0 },
          { route_id: 10, stop_id: 2, direction_id: 0, stop_sequence: 2, distance_from_prev_km: 1.5, est_minutes_from_prev: 2.5 },
          { route_id: 10, stop_id: 3, direction_id: 0, stop_sequence: 3, distance_from_prev_km: 1.7, est_minutes_from_prev: 3.0 },
        ],
      })
      .mockResolvedValueOnce({
        rows: [
          // Transfer touching inactive stop 2 must be ignored
          { from_stop_id: 2, to_stop_id: 4, walk_distance_m: 120, walk_minutes: 2, is_bidirectional: true, notes: 'Transfer nonaktif' },
        ],
      })
      .mockResolvedValueOnce({
        rows: [
          { code: 'LRT-JKT', mode: 'lrt', scheme: 'flat', base_fare_idr: 5000, valid_from: '2020-01-01', valid_to: null, is_active: true },
        ],
      })
      .mockResolvedValueOnce({ rows: [] });

    // 1. Passing through inactive stop 2 from 1 -> 3 succeeds with summed ride time (5.5m) & distance (3.2km)
    const passThrough = await planRoutes(1, 3, { departAt: '2026-12-07T08:00:00+07:00' });
    expect(passThrough.routes).toHaveLength(1);
    const leg = passThrough.routes[0].legs[0];
    expect(leg.est_ride_minutes).toBe(5.5);
    expect(leg.distance_km).toBe(3.2);
    expect(leg.stops.map((s) => s.id)).toEqual([1, 3]);

    // 2. Boarding or alighting at inactive stop 2 returns 404
    const toInactive = await planRoutes(1, 2, { departAt: '2026-12-07T08:00:00+07:00' });
    expect(toInactive.status).toBe(404);

    // 3. Transferring via inactive stop 2 to stop 4 is not possible (0 routes)
    const viaInactiveTransfer = await planRoutes(1, 4, { departAt: '2026-12-07T08:00:00+07:00' });
    expect(viaInactiveTransfer.routes).toHaveLength(0);
  });

  it('returns service_notice and next_service_at when official services are closed at depart_at', async () => {
    pool.query
      .mockResolvedValueOnce({
        rows: [
          { id: 1, code: 'M01', name: 'Lebak Bulus', mode: 'mrt', latitude: -6.289, longitude: 106.775, metadata: {} },
          { id: 2, code: 'M13', name: 'Bundaran HI', mode: 'mrt', latitude: -6.193, longitude: 106.823, metadata: {} },
        ],
      })
      .mockResolvedValueOnce({
        rows: [
          { id: 10, code: 'M', name: 'MRT Jakarta', mode: 'mrt', color_hex: '#0F766E', avg_headway_minutes: 7.5, avg_stop_minutes: 2.5 },
        ],
      })
      .mockResolvedValueOnce({
        rows: [
          { route_id: 10, stop_id: 1, direction_id: 0, stop_sequence: 1, distance_from_prev_km: 0, est_minutes_from_prev: 0 },
          { route_id: 10, stop_id: 2, direction_id: 0, stop_sequence: 2, distance_from_prev_km: 15.7, est_minutes_from_prev: 30 },
        ],
      })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({
        rows: [
          { code: 'MRT-REG', mode: 'mrt', scheme: 'distance', base_fare_idr: 3000, base_distance_km: 1, step_fare_idr: 1000, step_distance_km: 1.2, max_fare_idr: 14000, valid_from: '2020-01-01', valid_to: null, is_active: true },
        ],
      })
      .mockResolvedValueOnce({
        rows: [
          { route_id: 10, day_type: 'all', start_minute: 300, end_minute: 1440, headway_minutes: 10, is_assumed: false, source_name: 'PT MRT Jakarta' },
        ],
      });

    const closedRes = await planRoutes(1, 2, { departAt: '2026-12-07T02:00:00+07:00' });
    expect(closedRes.routes).toEqual([]);
    expect(closedRes.next_service_at).toBe('05:00');
    expect(closedRes.service_notice).toContain('05:00 WIB');
  });

  it('HW-01 (planRoutes): blocks Sunday 23:30 WIT weekend-only 24h boarding into closed Monday while allowing Sat 23:30 & Sun 23:14 WIT', async () => {
    const setupMock = () => {
      invalidateNetworkCache();
      pool.query
        .mockResolvedValueOnce({
          rows: [
            { id: 1, code: 'P1', name: 'Port A', mode: 'kapal_feri', region_code: 'maluku', latitude: -3.51, longitude: 128.34, metadata: {} },
            { id: 2, code: 'P2', name: 'Port B', mode: 'kapal_feri', region_code: 'maluku', latitude: -3.33, longitude: 128.34, metadata: {} },
          ],
        })
        .mockResolvedValueOnce({
          rows: [
            { id: 10, code: 'F1', name: 'Weekend 24h Ferry', mode: 'kapal_feri', region_code: 'maluku', timezone: 'Asia/Jayapura', color_hex: '#0284C7', avg_headway_minutes: 75, avg_stop_minutes: 90, fare_code: 'TEST-FERI' },
          ],
        })
        .mockResolvedValueOnce({
          rows: [
            { route_id: 10, stop_id: 1, direction_id: 0, stop_sequence: 1, distance_from_prev_km: 0, est_minutes_from_prev: 0 },
            { route_id: 10, stop_id: 2, direction_id: 0, stop_sequence: 2, distance_from_prev_km: 19.17, est_minutes_from_prev: 90 },
          ],
        })
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({
          rows: [
            { code: 'TEST-FERI', mode: 'kapal_feri', region_code: 'maluku', scheme: 'flat', base_fare_idr: 27500, max_fare_idr: 27500, valid_from: '2026-01-01', valid_to: null, is_active: true },
          ],
        })
        .mockResolvedValueOnce({
          rows: [
            { route_id: 10, day_type: 'weekday', start_minute: 330, end_minute: 1290, headway_minutes: 75, is_assumed: false, source_name: 'Test' },
            { route_id: 10, day_type: 'weekend', start_minute: 0, end_minute: 1440, headway_minutes: 90, is_assumed: false, source_name: 'Test' },
          ],
        });
    };

    // Saturday 23:30 WIT -> Sunday is also weekend 24h -> operates, arrives Sun 01:45 WIT
    setupMock();
    const sat2330 = await planRoutes(1, 2, { departAt: '2026-12-26T23:30:00+09:00' });
    expect(sat2330.routes).toHaveLength(1);
    expect(sat2330.routes[0].est_arrival_at).toBe('2026-12-27T01:45:00+09:00');

    // Sunday 23:14 WIT -> est board 23:59 <= 24:00 -> operates, arrives Mon 01:29 WIT (boards before close, arrives after close)
    setupMock();
    const sun2314 = await planRoutes(1, 2, { departAt: '2026-12-27T23:14:00+09:00' });
    expect(sun2314.routes).toHaveLength(1);
    expect(sun2314.routes[0].est_arrival_at).toBe('2026-12-28T01:29:00+09:00');

    // Sunday 23:30 WIT -> est board Mon 00:15 > 24:00 while Mon opens 05:30 -> blocked with next_service_at 05:30 WIT besok
    setupMock();
    const sun2330 = await planRoutes(1, 2, { departAt: '2026-12-27T23:30:00+09:00' });
    expect(sun2330.routes).toEqual([]);
    expect(sun2330.next_service_at).toBe('05:30');
    expect(sun2330.service_notice).toContain('05:30 WIT besok');
  });
});

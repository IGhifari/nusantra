# Lombok land transport — Phase 15.5B research

Verified: **2026-12-17**. Repository baseline: `a73d5d3b3d4721d23f3f79debe54d6c67aba02d0`
(merged calendar persistence, migration `063`). This is research, not an active dataset.
No new service is activated, no migration `064` is created, and no `data_sources` entry is needed.

## Subsequent recovery

Phase 15.5E.1 supersedes this historical deferral only for Pool Mataram→BIZAM.
See [active recovery evidence](mataram_airport_recovery_sources.md). Reverse/Epicentrum remain deferred.

## Decision

**DEFERRED ACTIVATION.** The strongest narrow candidate is **Pool DAMRI Mataram →
Bandara Internasional Lombok (BIZAM)**. Published schedule and fare evidence is useful,
but neither verified passenger boarding coordinates nor a supported journey duration
has been established. The exact service's operating weekdays and validity are also
unresolved. Calendar persistence does not supply missing operational evidence.

`PARTIAL` below means partial operational evidence, not permission to route that service.
Missing evidence does not prove that a service is closed or nonexistent.

## Operational evidence and source dates

All links below were checked on **2026-12-17**. Undated pages do not establish an
effective date, expiry, or that every listed journey operates on the requested day.

1. **DAMRI route catalogue**, publication date absent:
   <https://damri.co.id/id/info-rute/mataram>.
   Route headings distinguish Pool, Epicentrum and other destinations; they must not
   be collapsed into one flat-fare airport route. Relevant observations:
   - Pool → airport: 04:00–15:00 WITA, hourly, Rp35,000.
   - Airport → Pool: 08:00–20:00 WITA, Rp35,000; no departure interval stated.
   - Epicentrum → airport: 09:30–15:00 WITA; reverse 08:00–20:00; Rp40,000.
   - Mandalika → BangkoBangko via Lembar: 07:00, 08:00, 13:30; reverse
     12:00, 09:30, 15:00 WITA; Rp25,000 for the advertised full route.
   - Kayangan appears in through-bus itineraries from Mataram; this does not establish
     a separately bookable Mataram–Kayangan passenger journey.
   Do not convert a range without frequency into headways, infer intermediate call
   times, apply full-route fares to shorter journeys, or reverse the shared itinerary
   text to manufacture direction-specific boarding sequences.
2. **DAMRI counter directory**, publication date absent:
   <https://damri.co.id/id/counter/mataram>.
   Lists Bandara Bizam on Jl. Bypass BIL–Mandalika, Tanak Awu, Pujut, and Kantor Pool
   Mataram at Jl. TGH. Faesal No.10, Mandalika, Sandubaya. These are counter/address
   evidence, not a measured bus bay, accessible entrance or curb coordinate.
3. **ANTARA interview with the DAMRI Mataram general manager**, published
   **2026-11-25 20:33 WIB**:
   <https://mataram.antaranews.com/berita/584911/damri-cabang-mataram-evaluasi-layanan-utamakan-keselamatan-penumpang>.
   Supports recent operation of airport feeder transport in Lombok, including Senggigi.
   Does not resolve individual departures, journey duration, boarding coordinates,
   weekday masks or the exact airport–Pool fare product.
4. **Airport public-transport page**, publication date absent:
   <https://www.lombok-airport.co.id/id/transportasi-publik/index>.
   Lists airport–Mataram DAMRI at Rp25,000 and 07:00–17:00 daily, directing users to
   the counter. This differs from the operator's airport–Pool listing. The endpoints
   may describe different products, or one page may be outdated; neither explanation
   has been verified. Do not select one by assumption or combine this generic daily
   claim with the Pool catalogue's hourly pattern to create a purported daily timetable.
5. **Airport service directory**, publication date absent:
   <https://lombok-airport.co.id/id/direktori-belanja-makanan/index/service-directory>.
   Identifies BUS DAMRI in the public area. It does not establish an exact passenger
   boarding curb, terminal entrance, operating calendar or departure time.

No operator-confirmed arrival times or route-specific journey durations were obtained.
The old migration's assumed minutes are not independent operational evidence.

## Existing inventory and geographic evidence

The following coordinates are **existing migration-059 inventory**, not newly verified
passenger boarding points. No coordinates or stop IDs are changed in this phase.
Direct OSM API v0.6 responses were checked on **2026-12-17**:

- `lombok:damri:bizam`: **-8.7591966, 116.2749897**;
  <https://api.openstreetmap.org/api/0.6/way/404339178.json>.
  Object is tagged `aeroway=aerodrome`: it represents the airport, not a DAMRI curb.
- `lombok:damri:pool-mataram`: **-8.5953404, 116.1469359**;
  <https://api.openstreetmap.org/api/0.6/node/2690663226.json>.
  Object is tagged `office=company`, with survey date `2013-12-10`. Its name and the
  operator's directory support the office identity, not exact present-day boarding access.
- `lombok:damri:epicentrum`: **-8.5934966, 116.1046795**;
  <https://api.openstreetmap.org/api/0.6/way/366649309.json>.
  Object is a mall/building with survey date `2013-12-10`, not a bus stop.
- Existing ferry inventory `lombok:feri:lembar`: **-8.7295122, 116.0729169**;
  <https://api.openstreetmap.org/api/0.6/way/1575959229.json>.
  Object is a Pelindo port area. It does not establish the ASDP passenger entrance or
  a DAMRI boarding point for the catalogue's Lembar call.

Way objects do not return a single boarding coordinate. Existing representative points
must not be described as newly surveyed curbs or moved merely to satisfy a distance rule.
OSM geographic data: **ODbL 1.0**, attribution OpenStreetMap contributors. Operational
sources are separately attributed above; no open redistribution licence for their full
text or artwork was established.

## Candidate classifications

- **Pool → BIZAM: PARTIAL.** Operator and advertised endpoint pattern established.
  Exact boarding/alighting points, weekday applicability, validity and journey duration
  remain unverified. This remains the preferred evidence-closure target.
- **BIZAM → Pool: DEFERRED.** Adds the reverse-departure/frequency gap to those above.
  An operating range is not continuous departure availability.
- **Epicentrum ↔ BIZAM: DEFERRED.** Named endpoint product exists, but exact passenger
  bays, directional stops, departure cadence, calendar and duration are unresolved.
  Do not treat the office and mall as interchangeable Mataram boarding points.
- **Lembar–Mataram: DEFERRED.** The Mandalika–BangkoBangko listing is a useful lead,
  not proof of a direct ferry-terminal–city service. Intermediate boarding rights,
  Lembar call time, exact terminal access, local fare and duration are unresolved.
- **Mataram–Kayangan: DEFERRED.** A through-route place name does not prove local
  boarding rights, intermediate timing, local fare, or an accessible ferry transfer.

No candidate is READY. No new architecture blocker was established for a verified
fixed-trip corridor; the remaining blockers are evidence gaps. Flight-dependent departures without confirmed departure information, and otherwise
unpublished departures, must remain unavailable to routing.

## Architecture and connectivity decision

Reuse the existing calendar and routing modules if evidence later passes the gate.
Migration `063` already persists `service_days` and inclusive `valid_until` for both
timetable representations and loads them into the existing pathfinder. Do not use the
legacy daily default as proof of daily operation, or invent a `valid_from`/expiry date.
No new adapter, scheduling implementation, region, mode or connectivity group is needed
for the narrow airport–Pool candidate.

Preserve the existing deferred `DM-BIZAM` route and its three searchable inventory
records/notices. Do not reuse any of those IDs as a newly verified curb without proving
it is the same physical passenger stop. Preserve existing FERI-PL operation unchanged.
There is no verified walking path, measured walking distance, supported transfer time,
or schedule connection from that ferry to the airport, Pool, mall or Kayangan in this
research. No transfer or schematic route geometry is created. No ferry-inclusive fare,
free interchange, or intermediate tariff is inferred.

## Activation checklist for a future approved implementation

1. Reconcile the operator's Pool product with the airport's generic Mataram listing.
2. Obtain direction-specific passenger bay/entrance coordinates and public accessibility
   evidence, including an exact source URL or dated operator record.
3. Establish the exact corridor's operating weekdays and timetable applicability dates.
4. Obtain supported arrival times or journey duration; do not derive these from a road
   speed, flight schedule, legacy estimate, or straight-line distance.
5. Confirm the exact passenger fare and any intermediate-journey permissions. Unknown
   fares remain unavailable, not zero; estimates require appropriate flags.
6. Implement only the supported direction/scope, with real-loader/API tests for WITA
   departures/arrivals, missed departures, inactive dates, expiry, next-service lookup,
   fares, isolated inventory and graph integrity. Any transfer needs its own access and
   walking evidence.

There are **no dataset changes**. Read-only checks after the fresh API suite on
2026-12-17 confirmed 20 regions, 31 modes, 203 active routes, 3,639 active stops,
1,778 transfers, 164 shapes, 209 service windows and 123 source records. There are
63 migration files, ending at `063`; both timetable tables contain the calendar fields.

The production-equivalent graph, loaded through the existing regional eligibility rules,
retains 3,639 nodes and 10,959 directed edges (2,053 scheduled, 5,550 continuous ride,
3,356 walking/transfer), 28 weak components and 116 strong components. All 14 isolated
nodes have documented reasons; zero active routes lack ride edges. All three deferred
DAMRI inventory points remain searchable. Six local API probes between those points
and Lembar, in both directions with explicit `depart_at=2026-12-17T09:00:00+08:00`,
returned empty itineraries, the existing availability notice and NULL next service.
These are deferral-preservation checks, not newly activated itineraries.

Fresh verification: the affected integration file (including source anti-drift) passed
21/21, the full API suite passed 502/502 across 71 files, and typecheck/lint passed.
Source paths were also checked in both directions after the suite. Production build,
web unit tests, production E2E/Axe and dependency audits were not rerun for this
strictly documentation-only change; previous results remain historical evidence.

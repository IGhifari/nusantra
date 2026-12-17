# Sumbawa and ferry connectivity — Phase 15.5C research

Verification date: **2026-12-17**. Repository baseline:
`26b3e778cdb42e4cab921d3d86e8ead4f6e17593`, aligned with `origin/main`.
This document records deferred research, not an activated dataset.

## Decision and scope

**DEFERRED ACTIVATION.** No new region, route, stop, fare, calendar, transfer or shape
is added. Migration `064` remains available. No `data_sources` entry is created.
Existing FERI-PL, deferred DM-BIZAM and regional connectivity groups are unchanged.

Kayangan–Poto Tano has substantially better evidence than the initial Phase 15.5A
survey: operator-published daily 24-hour operation, approximate duration, a historical
adult foot fare, mapped passenger pier nodes and independent directional relations.
It remains **PARTIAL**, not READY: a current quantified departure/wait pattern or
dated sailings, operational pier assignment, ticket applicability and current complete
fare have not been established sufficiently for safe timed routing. No independently
verified Sumbawa-only land corridor passes the gate either. Lack of evidence is not
proof that these services are closed.

## Operational evidence

All URLs below were checked on **2026-12-17**. Publication dates are distinct from
verification dates and from operational validity dates.

### Kayangan–Poto Tano

1. **ASDP, published 2025-09-28**:
   <https://asdp.id/siaran-pers/asdp-perkuat-konektivitas-kayangan-pototano-dongkrak-wisata-dan-ekonomi-ntb>.
   Lists daily 24-hour regular operation, approximately two hours crossing time,
   adult foot passengers Rp18,800 and infants Rp5,200. Identifies KMP Belida and
   KMP Raja Enggano as ASDP vessels at that date. These are published historical
   service particulars, not a December 2026 direction-specific sailing timetable.
   No numerical departure interval is stated. Two named ships do not establish the
   complete multi-operator fleet, headway or time to the next sailing.
2. **ASDP, published 2026-10-29**:
   <https://www.asdp.id/siaran-pers/dukung-stimulus-pemerintah-asdp-bebaskan-100-tarif-jasa-kepelabuhanan-pada-nataru-20262027>.
   Includes Kayangan–Poto Tano PP in operational crossings eligible for the port-charge
   concession, including foot passengers. Departure eligibility for the programme is
   2026-12-22 through 2027-01-10; that is a concession period, not the ferry's service
   calendar. Removing a port-charge component does not make the complete ticket free.
3. **BPTD NTB Kayangan profile, publication date absent**:
   <https://hubdat.kemenhub.go.id/id/bptd/ntb/satuan-pelayanan/pelabuhan-penyeberangan-kayangan/>.
   Corroborates approximately two hours and 12 nautical miles, two movement-bridge
   berths and multiple operators. Does not publish direction-specific departure times,
   passenger check-in deadlines, current pier allocation or a measured passenger walkway.
4. **NTB provincial government, published 2026-11-04**:
   <https://ntbprov.go.id/post/antrean-penyeberangan-kayangan-poto-tano-jadi-perhatian-pemprov-ntb-segera-evaluasi>.
   Describes vehicle queues reaching two to three hours in some conditions, manifest
   checks before sailing approval, vessel technical problems and extreme weather.
   This is current operation/risk evidence, not a fixed passenger waiting-time estimate
   or proof of a closure at a particular future time. Do not apply vehicle queue figures
   automatically to foot passengers.
5. **ASDP tariff-change announcement, historical 2022 context**:
   <https://asdp.id/siaran-pers/penyesuaian-tarif-lintas-kayangan-poto-tano-berlaku-mulai-besok>.
   Cites NTB Governor decision 550–72/2022 and ASDP decision KD.46/OP.404/ASDP-2022,
   effective 2022-03-01. This supports tariff provenance, not an independently checked
   complete December 2026 payable adult fare or a seasonally discounted ticket.

**Unresolved:** current numeric interval or dated departures in each direction,
complete current adult foot fare, check-in/boarding restrictions, cancellations,
and the passenger pier assigned to the relevant sailing. No reverse schedule is
inferred from outbound service. General 24-hour daily operation is documented;
it does not prove instantaneous boarding or a guaranteed departure at any minute.

### Narrow land-corridor assessment

6. **DAMRI Mataram catalogue, publication date absent**:
   <https://damri.co.id/id/info-rute/mataram>.
   - Mataram–Maluk: advertised 08:30/20:30 WITA; reverse 08:00/20:00; Rp120,000.
     This is a through-bus crossing between islands, not proof of a separately
     bookable Poto Tano–Maluk or Sumbawa Besar land journey.
   - Empang listings repeat endpoint pairs at Rp150,000, Rp160,000 and Rp170,000,
     with overlapping departure times. No verified explanation of ticket class,
     operating period or product distinguishes them. Do not select the lowest fare.
   - Labangka headings repeat the outbound name despite differing origin labels,
     departures and fares. Direction and product identity remain unresolved.
   - Lunyuk and pioneer listings name intermediate towns, including Sumbawa Besar,
     without establishing local boarding rights, intermediate times or local fares.
   No route-specific journey duration, weekdays or validity was verified here.
7. **ANTARA operator interview, published 2026-11-25 20:33 WIB**:
   <https://mataram.antaranews.com/berita/584911/damri-cabang-mataram-evaluasi-layanan-utamakan-keselamatan-penumpang>.
   Corroborates ongoing DAMRI commercial and pioneer activity serving Sumbawa.
   Does not supply the missing passenger endpoints, stop-specific times or calendars.
8. **DAMRI Bandara catalogue, publication date absent**:
   <https://damri.co.id/id/info-rute/bandara>.
   Its Lantung/Leweng times and Mata/Talonang particulars do not fully align with
   the Mataram catalogue. Distances appear under the label “Interval”; kilometre
   values must not be interpreted as minutes. Neither page establishes a Sumbawa
   airport service simply because it lists a through-route on a Bandara page.

No authoritative current operating record sufficient to activate a named Sumbawa Besar
airport/urban, Bima airport/urban, Sumbawa Besar–Bima, or Bima–Sape service was obtained.
Broad regional statistics, old route programmes and terminal existence are not substitutes
for named operators, directional boarding, stop times, calendar and passenger fares.

## Geographic evidence: passenger nodes, not polygon centroids

Direct OpenStreetMap API v0.6 responses checked **2026-12-17**:

- Kayangan area: <https://api.openstreetmap.org/api/0.6/way/323292116.json>.
  Poto Tano area: <https://api.openstreetmap.org/api/0.6/way/611450663.json>.
  These remain port/station areas; no representative polygon coordinate is imported.
- **Kayangan pier 1**, node `3331688319`: **-8.4849392, 116.6745294**.
  <https://api.openstreetmap.org/api/0.6/node/3331688319.json>.
- **Poto Tano pier 1**, node `3939816550`: **-8.5215493, 116.8328237**.
  <https://api.openstreetmap.org/api/0.6/node/3939816550.json>.
- **Kayangan pier 2**, node `5788588015`: **-8.4856186, 116.6737833**.
  <https://api.openstreetmap.org/api/0.6/node/5788588015.json>.
- **Poto Tano pier 2**, node `7514599874`: **-8.5199601, 116.8329884**.
  <https://api.openstreetmap.org/api/0.6/node/7514599874.json>.
  All four are mapped ferry-terminal stop positions. Poto Tano's `24/7` tag is geographic
  metadata, not independent proof of a sailing interval, boarding deadline or current berth.
- **Sape passenger terminal**, node `1818583252`: **-8.5725695, 119.0217790**.
  <https://api.openstreetmap.org/api/0.6/node/1818583252.json>.
  ASDP ferry-terminal stop-position tags support passenger-terminal identity. They do
  not establish a Bima–Sape bus route or a terminal-to-bus transfer.

Independent directional OSM relations were inspected:

- <https://api.openstreetmap.org/api/0.6/relation/15408738.json>:
  Kayangan pier 1 → Poto Tano pier 1, with entry/exit platform roles.
- <https://api.openstreetmap.org/api/0.6/relation/15408739.json>:
  Poto Tano pier 1 → Kayangan pier 1, separately mapped with entry/exit roles.

This is stronger geographic evidence than a polygon centre. However, the relations'
`01:30` duration differs from the operator/BPTD approximate two hours; underlying ferry
ways include an `interval=90` tag without current operator attribution. OSM is not used
as operational proof for those times. Candidate geometry has not been imported or passed
the production shape-validation gate. No sailing track or road line is fabricated.

An API map read was bounded to the Poto Tano vicinity; connected ferry ways also returned
their Kayangan nodes and route relations. Every coordinate above was subsequently checked
through its direct object endpoint. No measured passenger walking path, transfer duration,
or operator-confirmed pier assignment was established. Exact bus boarding coordinates
remain unresolved; no office, airport centroid, village centre or road junction is substituted.

OSM geography is **ODbL 1.0**, attributed to OpenStreetMap contributors. Operational
attribution is separate above; no open licence to redistribute full operator/government
articles or artwork was established.

## Candidate classifications

- **Kayangan–Poto Tano ferry: PARTIAL.** Operating crossing and foot eligibility are
  established, and mapped passenger nodes exist in both directions. Activation remains
  deferred for the specific availability, current ticket and pier-assignment gaps above.
- **Poto Tano–Sumbawa Besar / Sumbawa Besar–Lunyuk: DEFERRED.** Through-route town
  lists do not establish independently usable local passenger journeys.
- **Mataram–Maluk through-bus: PARTIAL evidence, deferred activation.** Endpoint times
  exist, but boarding locations, journey duration, days, validity and ferry inclusion
  remain unresolved. It is not an independently verified Sumbawa-only land corridor.
- **Empang and Labangka products: DEFERRED.** Duplicate fares and inconsistent labels
  remain unresolved; no scope is selected from them.
- **Other pioneer corridors: DEFERRED.** Resolve the operator-catalogue differences,
  reverse service, passenger points, local rights and calendars first.
- **Sumbawa Besar airport/urban, Bima airport/urban, Sumbawa Besar–Bima and Bima–Sape:
  DEFERRED.** No implementation-grade corridor inventory was verified.

No candidate is READY. These classifications do not assert that the physical services
are absent. They limit what the planner can honestly represent with the evidence obtained.

## Architecture and connectivity

Reuse the existing modules and calendar interface from migration `063` for any later
verified explicit trips. No new adapter or parallel scheduling implementation is proposed.
Weekday masks, inclusive validity, originating local service dates, WITA next-service
notices and overnight offsets are already supported. Seven-day lookup and offsets
0–2879 remain the documented limits; the default daily mask is not operational evidence.

For a route described only as “24 hours, regular daily”, the current headway-based
interface still requires a positive numeric headway and calculates estimated waiting
as half that value (`routes.avg_headway_minutes`, `route_service_windows.headway_minutes`,
`evaluateBoardingStep`). There is no unknown-wait representation at that seam. Do not
fill it with a default, fleet-derived figure, vehicle queue delay or OSM interval to
manufacture timed availability. A quantified operator-supported pattern or published
trip times would permit reassessment using existing modules. Any change to represent
unknown waiting requires separate approval, not an engine redesign in this phase.

The Lombok land gap remains: existing FERI-PL does not establish Lembar–Kayangan travel.
Even a future verified Kayangan–Poto Tano edge would not prove a complete Bali–Sumbawa
itinerary. Regional routing eligibility, static connected components and time-dependent
journeys are different checks. Do not expand `CONNECTED_REGION_GROUPS` merely because
islands are adjacent, and do not create synthetic bus/ferry transfers or ferry-inclusive
fares. Pier nodes do not by themselves establish accessible land-side bus connections.

## Reassessment gate

Obtain direction-specific current sailing/departure evidence, applicable days/dates,
current adult ticket components and restrictions, and the assigned passenger pier/access.
For one land corridor, additionally obtain independently confirmed boarding rights,
exact endpoints, stop sequence, intermediate times where used, duration, fare and whether
any crossing is included. Preserve unknown fares as unavailable, not zero. Use verified
geometry only and test actual itinerary timestamps, missed/expired service and disconnected
journeys before any activation. No migration is justified until the gate passes.

## Dataset and verification

No dataset changes are intended. Baseline read-only SQL confirmed 20 active regions,
31 modes, 203 active routes, 3,639 active stops, 1,778 transfers, 164 shapes, 209 service
windows and 14 availability notices; there are 63 migration files, ending at `063`.
Fresh verification and final graph/integrity results are reported in the completion
report; prior 640-test results are historical evidence, not a fresh run for this phase.

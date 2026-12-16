# Sulawesi interregional connectivity — Phase 15.2G

Verified 2026-12-16. **BLOCKED CONNECTIVITY**: no active dataset, region or migration 058 is added. This documents incomplete evidence and concrete scheduling limitations, not a claim that services do not operate. Phase 15.2H is not started.

## P0: Makassar–Mamuju–Palu

[DAMRI route catalogue](https://damri.co.id/id/info-rute/makassar), publication date unavailable, currently lists Pool DAMRI Makassar–Terminal Tipo Palu via Maros, Pangkep, Barru, Parepare, Mamuju and Pasangkayu. It displays 16:00 and 10:00 without explicit direction assignment, and business fare Rp300,000. It supplies no operating days, duration, intermediate boarding addresses/times or pair fares.

[DAMRI PR release carried by ANTARA, 2024-07-12](https://www.antaranews.com/berita/4195395/hubungkan-pulau-sulawesi-damri-hadirkan-rute-makassar-palu-pp) gives daily Makassar 16:00 / Tipo 09:00 WITA, approximately 23 hours, Rp360,000. This historical release conflicts with the current catalogue's second time and fare. Its 23-hour estimate would imply next-day 15:00 from Makassar and next-day 08:00 from Tipo, **if** its departures and duration remained valid; these are arithmetic illustrations, not verified current arrivals.

Minimal endpoint-only implementation was considered: it would avoid unsupported intermediate calls/fares, but still lacks resolved current direction-specific departures, days, duration and exact Makassar pool location. Deferred. The candidate Rp230,000 Makassar–Mamuju fare remains unverified. No full-route fare is assigned to an intermediate journey. Parepare/Mamuju corridor names do not establish exact boarding locations; Majene/Polewali are not listed as stops in the catalogue. No region is activated merely because the road passes through it.

## P0: Palu–Gorontalo

[JawaPos, 2024-09-17](https://www.jawapos.com/berita-daerah/2409170251/damri-rute-palu-gorontalo-dan-sebaliknya-aktif-kembali-berikut-informasi-terkait-jadwal-titik-keberangkatan-dan-tarifnya) attributes to DAMRI's Instagram a Pool DAMRI Palu–Toboli–Kota Raya–Marisa–Dungingi service, listing **each direction separately** at 09:00 WITA Tuesday/Thursday/Saturday. This is historical operational evidence; continued validity and actual trip duration/arrival date were not established. [OtoDriver, 2024-11-08](https://otodriver.com/mobility/bus/2024/damri-kembali-buka-jalur-akap-dengan-rute-palu-gorontalo-dameaeihalo) corroborates the three-day pattern and Rp200,000 at that time. It does not establish a guaranteed December 2026 fare.

[DAMRI Gorontalo counter directory](https://damri.co.id/id/counter/gorontalo), publication date unavailable, lists Terminal Dungingi; it does not verify current Palu departure availability or duration. Pool DAMRI Palu must not be equated with Terminal Tipo without proof. Deferred both for evidence gaps and the missing explicit-trip day-of-week calendar described below. No daily window substitutes for the published non-daily pattern.

## P1: Kendari–Baubau

[redBus DAMRI Kendari](https://www.redbus.id/bis/damri-kendari) advertises a ten-hour service from Rp180,000; [Baubau listing](https://www.redbus.id/agen-bus/damri-baubau-kota) shows 07:00 in both directions, from Rp165,000 reverse and Rp180,000 outbound. These undated catalogue minima do not establish actual dated general fares, operating days or ticket inclusions.

[RRI, 2023-01-09](https://rri.co.id/kendari/regional/132399/pelabuhan-penyeberangan-baubau-terintegrasi-hubungkan-moda-transportasi) describes DAMRI passenger activity around the Baubau ferry terminal and a proposed schedule coordination. It is historical facility/transfer evidence, not proof of the current through-ticket arrangement. Current precise boarding bays, crossing used, onboard versus disembarking passenger procedures and ferry inclusion in the bus ticket remain unverified. Deferred; no extra ferry charge, artificial link to Torobulu/Tampo or Amolengo/Labuan, or new island connection is added.

## P2: Sam Ratulangi–Tomohon and Sam Ratulangi–Bitung

Kept as **two separate candidates**. [Traveloka transport guide](https://www.traveloka.com/id-id/explore/destination/pl-cg-transportasi-di-manado/179652), publication date not established, lists airport–Bitung 07:00/11:00, reverse 03:30/09:00; airport–Tomohon 07:00/14:00, reverse 03:00/09:00, approximately one hour and Rp35,000. This is a secondary guide without verified current operating days or exact boarding points.

[Historical airport guide, 2017-02](https://www.itsyum.my.id/2017/02/info-damri-bandara-sam-ratulangi.html) has similar times but Rp30,000. [JawaPos tourism-route report](https://www.jawapos.com/berita-sekitar-anda/014394303/dari-bandara-sam-ratulangi-ke-taman-bunga-show-window-dan-sebaliknya-bisa-pakai-damri-lho-simak-rute-jadwal-dan-tarifnya) describes a distinct Show Window tourism itinerary; it must not be substituted for the Tomohon candidate. Neither candidate passes current-operation, boarding, day and fare verification. No flight-dependent headway or transfer to Trans Manado is invented. Existing 90-minute Trans Manado pricing is untouched.

## Geography and passenger access

- Existing `sulteng:tp:tipo`: **-0.8618306, 119.8263829**, [OSM way 849664486/full](https://api.openstreetmap.org/api/0.6/way/849664486/full), revalidated as `amenity=bus_station`, name Terminal Tipe C Tipo. This is the existing terminal reference, not newly measured route-specific bay coordinates.
- Existing `sulsel:damri:daya`: **-5.1102236, 119.5080352**, stored OSM way 407491811. This is Terminal Regional Daya, not automatically the catalogue's Pool DAMRI Makassar. No reuse decision is made without location identity evidence.
- [DAMRI Makassar counter directory](https://damri.co.id/id/counter/makassar) and the existing Gorontalo/Sulbar research provide operational location leads, not coordinate proof for all boarding points.
- Bounded Nominatim queries for Pool DAMRI Makassar, Terminal Dungingi Gorontalo and Pool DAMRI Palu yielded no usable OSM identity/coordinates. No invented city-center fallback was used. Precise new boarding inventory accepted for implementation: **zero**. Prior standalone geographic research was reused rather than repeated.

OpenStreetMap contributors provide geographic data under ODbL 1.0; operational articles retain publisher rights. No route shape is imported or drawn as a straight line. No walking distance, accessible transfer or boarding access is claimed solely from proximity.

## Scheduling architecture compatibility gate

Inspected `db/schema.sql`, `networkLoader.ts`, `pathfinder.ts`, `wibTime.ts` and `summarize/index.ts`, with synthetic executable probes in `apps/api/tests/scheduledConnectivity.test.ts` (not real services or dataset fixtures):

- Explicit departures and different direction IDs are represented; no reverse edge means no reverse route. Departures already missed are not automatically offered later the same day.
- `route_trip_stops` and `route_trip_calls` store `valid_from` and minute offsets, **no per-trip weekday/service calendar**. Loader selects all calls; pathfinder computes a daily `tripDay` with only a lower validity date. A synthetic 09:00 trip is offered on both Tuesday and Wednesday. Non-daily Palu–Gorontalo cannot be represented accurately through this path.
- Window day types are limited to `all`, `weekday`, `weekend`. They cannot express Tuesday/Thursday/Saturday, are not direction-specific, and do not supply individual trip calls. Explicit-trip boarding bypasses the window branch; adding a window is not a calendar fix.
- Minute fields accept 0..2879, so next-day offsets and some rides over 24 hours are possible; this is an offset bound, **not unlimited duration support**. A 16:00 departure plus 23 hours arrives at offset 2340 and fits. A 16:00 departure plus 33 hours would exceed the schema limit.
- Synthetic tests exercise 23-hour travel, a 26-hour ride within the minute range, after-midnight boarding on the preceding service date and an overnight connection. Pathfinder restricts `tripDay` to -1..1 relative to the request's local date; general multi-day chains are not guaranteed. Intermediate calls require independently supported times, not geographic interpolation.
- WITA is selected from each route's region. Tests assert actual `summarizePath` duration, `est_arrival_at`, local time and WITA label: the synthetic 23-hour trip requested at 15:59 arrives next day 15:00 (+08:00), the 26-hour ride arrives next day 03:00, and the connecting itinerary arrives next day 02:30. Existing `serviceHours.test.js` checks window behavior. These probes establish limited backend capability, not frontend/E2E acceptance for an unimplemented service.

Any calendar expansion needs a separately approved design covering per-direction running days, exceptions, validity ranges, route loading, next-service behavior and date-aware fare/summary output. No production architecture expansion is made here.

## Connectivity and release decision

`CONNECTED_REGION_GROUPS` is an allow-list for cross-region requests and network loading, not proof of a scheduled itinerary. Before/after groups are unchanged:

- bandung_raya, diy_solo, jabodetabek, semarang_raya, surabaya_raya, bali, sumbagsel
- aceh, sumut, riau
- kalbar, kalteng, kalsel

Sulsel, Sulteng, Sulut and Sultra remain outside all shared groups; Gorontalo and Sulbar remain inactive. The existing graph has no new verified interregional edge. Sultra's two ferry components remain disconnected; provincial co-location is not a connection. No new structural component or unified loading group is established, and no time-dependent interregional itinerary is claimed.

No real API itinerary, fare, arrival date or transfer count for these candidates can be reported because none is imported. Synthetic timing outputs must not be presented as operator journeys. Existing migration 049 bus bridges and 047/048 explicit rail trips were inspected as precedents; their service assumptions do not justify new unsupported Sulawesi schedules.

Baseline and final dataset: **19 active regions, 31 modes, 205 active routes, 3,634 active stops, 1,791 transfers, 164 route shapes, 211 service windows, 57 migrations**. No fake `data_sources` entry is added; `_research.md` deliberately remains outside the active-source anti-drift pattern. README, coverage counts, frontend and source migrations are unchanged. Only research cross-references and capability tests accompany this document.

To unblock: reconcile current Makassar/Palu departures, days, duration and fares; verify endpoint boarding identity; confirm intermediate calls and pair fares independently; obtain current Palu/Gorontalo running days and duration; approve any required calendar expansion separately. P1 additionally needs verified ferry inclusion and boarding procedures. P2 needs current operator evidence and exact endpoints. Research stopped within the bounded candidate searches; no prolonged endpoint loop or production API probing was used.

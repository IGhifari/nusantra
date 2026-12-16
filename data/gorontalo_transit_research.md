# Gorontalo transport evidence — Phase 15.2E

Verified 2026-12-16. Outcome: **BLOCKED for activation**. No service currently passes all boarding-location, direction, duration and schedule checks. This is an evidence gap, not a claim that transport does not operate. No region, migration 058, stops, fares, transfers or geometry are added.

## Airport DAMRI: deferred

[ANTARA, 2014-09-16](https://gorontalo.antaranews.com/berita/8054/damri-gorontalo-resmi-operasikan-bus-bandara) records the launch of one airport–ferry-port service through the city, Rp30,000 per passenger, with departures aligned to flights. It does not justify two separate airport routes. This historical announcement does not establish continued operation, current fares, current boarding points, direction-specific departures, operating days or journey duration in 2026. Three proposed departures must not become a regular headway.

[DAMRI airport catalogue](https://damri.co.id/id/info-rute/bandara) did not provide a Gorontalo service in the retrieved content; publication date unavailable. Absence from that catalogue is not proof of closure. [DAMRI Gorontalo counter directory](https://damri.co.id/id/counter/gorontalo) lists Terminal Dungingi, but a counter address does not establish an airport route or its boarding bay. Publication date unavailable.

No current general passenger fare has been established. Rp30,000 remains historical evidence, not an activated estimated fare. No unknown fare is represented as zero. Airport flight timetables cannot substitute for bus departures.

## Optional local services: deferred

[InfoPublik / MC Provinsi Gorontalo, 2026-01-23](https://infopublik.id/kategori/nusantara/955937/index.html) reports DAMRI cooperation for BRT and pioneer transport. It identifies two urban corridors between UNG Kampus IV and provincial offices, via Citimall or RS Aloe Saboe, plus four pioneer routes, and reports general/student fares of Rp5,000/Rp2,000. These are stronger operational leads than the airport announcement, but not complete import inventories.

[Official UTAEYA portal](https://dishub.gorontaloprov.go.id/utaeya/) has a checkpoint list and [BRT poster](https://dishub.gorontaloprov.go.id/utaeya/template/public/assets/img/jadwal.jpg). The poster gives Monday–Friday service, both corridors, and Rp5,000 general / Rp2,000 student fares. Departures from UNG IV: 06:30, 09:00, 11:00, 13:00, 15:00, 17:00; from provincial offices: 06:30, 08:30, 10:30, 12:30, 14:30, 16:30. Times are WITA. Publication/effective dates are not displayed. These are individual departures, not continuous availability. The portal's numbered checkpoints are not proven direction-specific stop sequences. No verified boarding coordinates, inter-stop times or complete trip duration were established here. Do not reverse the list automatically or estimate duration from straight-line distance.

[SAHABAT provincial route registry](https://sahabat.gorontaloprov.go.id/cek-trayek) lists licensed routes and quotas, not guaranteed running trips, passenger boarding coordinates or complete timetables. Publication date unavailable. It is insufficient to invent further corridors.

DAMRI Palu–Gorontalo was evaluated in [Phase 15.2G](sulawesi_interregional_research.md) and remains deferred: current operational evidence is incomplete and explicit-trip routing lacks a weekday calendar. No daily-service assumption is made.

## Geography, separately from operations

[OSM API v0.6 way 150518540/full](https://api.openstreetmap.org/api/0.6/way/150518540/full) was retrieved successfully. Its tags identify Bandar Udara Djalaluddin, `aeroway=aerodrome`, IATA GTO, ICAO WAMG. It is an airport area, not a DAMRI passenger boarding point. The supplied candidate 0.6378571, 122.8443865 is **not accepted as a boarding coordinate**. No airport bus bay was verified. Web retrieval failed for the OSM endpoints; direct PowerShell retrieval succeeded without further retries.

[BPTD Terminal Dungingi information](https://hubdat.kemenhub.go.id/id/bptd/gorontalo/satuan-pelayanan/terminal-tipe-a-dungingi/) places the passenger terminal on Jl. Beringin, Huangobotu, Dungingi. This confirms the facility, not a particular airport boarding position. Publication date unavailable. City and ferry-port boarding coordinates and direction-specific passenger accessibility remain unverified. Accepted/imported boarding inventory: zero in each direction.

OSM geographic data is ODbL 1.0, attributed to OpenStreetMap contributors. Operational publications retain their publishers' rights; they are cited, not imported as OSM data. No transport shape or walking connection is inferred from geographic proximity.

## Model compatibility and release decision

The existing schema supports individual trip calls (`route_trip_stops` / `route_trip_calls`) and headway-based service windows. Neither creates missing operational evidence. A flight-dependent airport shuttle without verified departures/days/duration cannot safely be made routable by assigning a headway. BRT poster departures alone also lack verified stop calls and journey durations for import.

No Gorontalo API itinerary, crossing-mode transfer, fare output or frontend activation is claimed. There are no accepted services to test for availability or outside-window behavior. Gorontalo remains unsupported and outside all connectivity groups. Existing 31 mode definitions and ordering are untouched; a future verified DAMRI import should reuse `damri`.

Development DB baseline: 19 active regions, 205 active routes, 3,634 active stops, 1,791 transfers, 164 route shapes, 211 service windows, 57 migration files. After this documentation-only assessment, all counts remain unchanged. Existing Sulawesi route counts: sulsel 8, sulut 2, sulteng 2, sultra 2. No merged migration is edited.

To unblock: obtain current operator confirmation of the airport service (or a complete local service), exact direction-specific boarding locations and passenger access, operating days and departures, journey/stop-call durations, and current fare evidence. Do not activate an empty twentieth region to meet a numeric target.

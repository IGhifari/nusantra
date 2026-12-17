# Pool Mataram → BIZAM recovery (Phase 15.5E.1)

Checked 2026-12-17; baseline `98d875088a3f62a6dbe8c2fb64b543c25a913f40`.
Migration 064 recovers one ESTIMATED operational route, not an island-wide expansion.
Registered source: existing `lombok-damri-bizam`. No new region, mode or passenger stop.
Two existing passenger facilities become routable; Epicentrum stays deferred.

## Operational evidence

- Current DAMRI route catalogue, undated, retrieved 2026-12-17:
  <https://damri.co.id/id/info-rute/mataram>. Pool→BIZAM 04:00–15:00 WITA every hour,
  Rp35,000. This supplies twelve catalogue departures, not a boarding guarantee.
  Reverse operating hours do not supply reverse departures; they remain unimplemented.
- Current DAMRI passenger-counter directory, undated:
  <https://damri.co.id/id/counter/mataram>. Identifies Kantor Pool Mataram, Jl. TGH.
  Faesal No.10, and the BIZAM counter. Combined with the named departure origin,
  this establishes the Pool as a passenger facility, not merely an administrative office.
- DAMRI passenger release reported by ANTARA, 2024-07-20:
  <https://www.antaranews.com/berita/4207383/damri-hadirkan-paket-bundling-dari-bandara-lombok-ke-pantai-selong-belanak-hingga-geopark-sembalun-rinjani>.
  Supports daily airport transport with Pool Mataram as transit point. Daily recurrence
  is corroborated by the airport's public-transport page:
  <https://www.lombok-airport.co.id/id/transportasi-publik/index> (undated).
  Those pages do not override current product-specific catalogue prices or hours.
  Daily mask 127 reflects this combined evidence, not an implicit database default.
- Recent operation corroboration, ANTARA interview with DAMRI Mataram manager,
  2026-11-25: <https://mataram.antaranews.com/berita/584911/damri-cabang-mataram-evaluasi-layanan-utamakan-keselamatan-penumpang>.
- AHYAR M., UMMAT field study, 2024; deposited 2024-03-13:
  <https://repository.ummat.ac.id/8630/> and
  <https://repository.ummat.ac.id/8630/3/03%20BAB%20V-LAMPIRAN.pdf>.
  Abstract reports 40 minutes Mataram–BIL. Appendix identifies Pool–airport with the
  same departure pattern and a 40-minute duration. This is a documented journey
  estimate, not straight-line distance divided by speed, or an exact current arrival.

The catalogue is current authoritative evidence despite lacking a publication day.
Daily operation is supported across the airport/Pool passenger evidence; future
changes/holiday exceptions still require operator confirmation. Dataset valid_from
2026-12-17 is a verification floor, not a claimed inauguration. No expiry is invented.
All trip times have time_estimated=true: the timetable is provisional and estimated
arrival must not be interpreted as a guarantee. Fare Rp35,000 remains explicitly estimated.

## Geographic evidence (OSM contributors, ODbL 1.0)

- Existing Pool stop retained: node 2690663226, -8.5953404, 116.1469359:
  <https://api.openstreetmap.org/api/0.6/node/2690663226.json>.
  OSM office/station name also identifies Mataram-to-Lombok-airport use. This is a
  representative passenger-facility point, not a newly surveyed boarding bay.
- Existing BIZAM stop corrected from an aerodrome representative point to the mapped
  DAMRI bus station: node 5029663622, -8.7630645, 116.2738172:
  <https://api.openstreetmap.org/api/0.6/node/5029663622.json>.
  Tagged bus_station/public_transport=station, wheelchair=yes. Airport service directory
  corroborates the public-area DAMRI facility:
  <https://lombok-airport.co.id/id/direktori-belanja-makanan/index/service-directory>.
  This identifies the facility, not a guaranteed bay or aircraft-terminal walking path.

No new stop IDs, transfer edges, distance-based fare, road shape or fake source row.
Unknown road length is represented by a PostGIS geographic-distance estimate, labelled
as straight-line distance rather than road distance. Fare and time do not depend on it.
The UI warns that fallback lines are schematic; no road trace is claimed.
Operational sources have no verified open redistribution licence; factual particulars
are attributed separately from OSM geographic licensing.

## Existing mechanisms and limits

Reuse persisted weekday calendars, explicit trips, originating local service dates,
inclusive validity, seven-day next-service search, WITA and estimated fare flags.
The same real loader/pathfinder drives production and regression tests. No second
engine, confidence schema or unknown-wait substitution is introduced. Forty minutes
is a finite source-supported estimate; pre-departure wait is derived from published
hourly times, including zero only when arriving exactly at the catalogue departure.
No onward service/transfer is implemented, so an estimated arrival cannot manufacture
a timed connection. Reverse-origin notice is metadata read only when no route exists.

## Candidate recovery decisions and precise remaining blockers

- **B Pool→BIZAM: ESTIMATED, activated.** 12 daily catalogue trips; only direction 0.
  Reverse and Epicentrum need their own departure pattern and remain deferred.
- **A Kayangan–Poto Tano: DEFERRED for timed routing.** Operation, terminal identity,
  two-hour crossing and historical fare are sufficient evidence for those attributes.
  Exact bays, exact fare and geometry no longer block it. Unknown current boarding
  wait is the remaining essential gap: the existing pathfinder uses headway/2 and
  all downstream costs/arrival summaries require finite elapsed time.
  Targeted checks found a KNKT report on the 2014 incident describing 30-minute
  departures (<https://knkt.go.id/Repo/Files/Laporan/Pelayaran/2014/KNKT.14.01.01.03%20Munawar%20Ferry.pdf>),
  and a 2026 report of an alleged 35-minute vessel slot, disputed/unconfirmed by
  the official response (<https://gardaasakota.com/penumpang-soroti-sistem-35-menit-di-lintasan-penyeberangan-poto-tano-kayangan-dishub-ntb-janji-koordinasi-dengan-asdp-dan-syahbandar/>).
  Neither establishes a current passenger wait in both directions. A passenger's
  vehicle queue report is not an expected foot-passenger wait.
  Smallest evidence resolution: operator-supported current approximate headway or
  boarding-wait range. Alternative capability requires an untimed direct-journey
  result with null wait/arrival/total, exclusion from fastest comparisons and timed
  connections, plus matching frontend/storage validators. That crosses pathfinder,
  DTO and UI interfaces; it is separate work, not a warning-only patch or zero wait.
- **C Sape–Labuan Bajo: DEFERRED.** Current direction-specific calendar unresolved;
  historical Tuesday conflict and monthly schedule requirement remain. Unknown fare
  or bay precision alone would not prevent activation. Obtain one current dated
  directional sailing series to reuse calendars/overnight offsets safely.
- **D Sape–Waikelo: DEFERRED.** Reopening and directional catalogue do not supply
  current low-frequency departures or an independently supported crossing duration.
  OSM eight-hour tag is not enough. Obtain operator sailing and arrival evidence.
- **Komodo Airport DAMRI: DEFERRED.** Flight-aligned departures have no supported
  current frequency or exact times; an airport operating window does not fill this.
- **Waingapu–Tabundung: DEFERRED.** Passenger facility endpoints and defensible
  journey duration remain unknown; fare unavailability could already be represented.

Other candidate evidence remains in the four existing research documents; no broad
regional survey was repeated. No complete Bali–Sumbawa/Flores/Sumba itinerary is
claimed. Lembar–Kayangan and intervening land gaps persist. No new connected group.

## Dataset effect

20 regions, 31 modes and 3,639 stops unchanged; active routes 203→204. Twelve
catalogue trips connect one ordered passenger-stop pair; zero new transfers/shapes
or service windows. Two previously isolated facilities gain ride connectivity;
14→12 documented isolated nodes. One previously deferred route recovered, not twelve
new routes. Fresh verification and actual itinerary outputs accompany the completion report.

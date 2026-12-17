# Sumba transit network — Phase 15.5E research

Verified **2026-12-17**. Repository baseline:
`e81a96eb68ccfc58c584c2a98ed06279c3e052ad`, aligned with `origin/main`.
This is research, not an active dataset or operational coverage claim.

## Decision and readiness

**DEFERRED ACTIVATION.** No candidate is READY. No region, service, stop,
calendar, fare, shape, transfer, `data_sources` entry or migration `064` is added.
Missing evidence does not establish that a service is closed.

- **Sape–Waikelo: PARTIAL; priority ferry candidate.** Government evidence records
  passenger operations reopening in May 2026 and ASDP lists both directions.
  Current dated departures/weekdays, supported arrival times, complete adult
  foot-passenger ticket prices and precise operational boarding access remain gaps.
- **Labuan Bajo–Waingapu: PARTIAL.** An operator announcement identifies the
  resumption candidate and vessel, but is not a current sailing calendar in both
  directions. Current terminal assignment, fare and crossing times remain unresolved.
- **Other Waingapu–Flores and Sumba–Timor candidates: DEFERRED.** Broad service
  listings and secondary schedules do not establish a sufficiently verified narrow
  corridor. ASDP, PELNI and DLU services must not be combined into one route.
- **DAMRI Waingapu–Tabundung: PARTIAL; the narrow land corridor assessed.** Operator
  historical evidence and government statistical inventory identify the corridor.
  Actual passenger boarding points, direction-specific sequences/departures, days,
  validity, travel duration and current passenger fare remain insufficient.
- **Waingapu/Waikabubak urban, airport, Waingapu–Waikabubak and
  Waikabubak–Tambolaka candidates: DEFERRED.** No qualified operational inventory
  was established in this focused check. Private taxis, hotel shuttles and charters
  are not represented as scheduled public transit. No island-wide network is inferred.

The wording `PARTIAL` describes evidence, not a service approved for activation.
No demonstrated operational service exceeds the scheduling model's limits here;
insufficient evidence alone is not classified as an architectural BLOCKED result.

## Operational sources and dates

All URLs below were checked **2026-12-17**. Publication dates, reopening dates,
programme years and statistical reporting periods are not service validity bounds.

1. **InfoPublik / Media Center Kabupaten Sumba Barat Daya, 2026-05-24 22:24 WIB**:
   <https://infopublik.id/kategori/nusantara/971641/sumba-barat-daya-hidupkan-kembali-jalur-penyeberangan-waikelo-sape>.
   Reports Pemkab and ASDP Cabang Sape reopening Waikelo–Sape, with passengers
   departing Waikelo at the ceremony. This establishes real passenger activity on
   that date, not a December 2026 sailing time, frequency, duration or payable fare.
   No reverse timetable or continuous availability is inferred from the ceremony.
2. **ASDP commercial crossing catalogue, publication date absent**:
   <https://asdp.id/peta-lintasan-komersil>.
   Lists Sape–Waikelo and Waikelo–Sape separately. It supplies no usable dated
   sailings; zero-valued catalogue fields are not interpreted as free fares,
   zero distances or instantaneous travel.
3. **ASDP, 2026-07-19**:
   <https://asdp.id/siaran-pers/jaga-konektivitas-masyarakat-3t-asdp-siap-operasikan-kembali-layanan-perintis-di-ntt>.
   Announces readiness to resume NTT pioneer services from 2026-07-20, including
   KMP Cucut on Labuan Bajo–Waingapu. Also discusses KMP Uma Kalada on Raijua–Sabu
   and Waingapu–Raijua, with extreme-weather constraints. Readiness/assignment is
   not proof of each subsequent actual sailing or a reverse passenger schedule.
   Raijua and Sabu must not be labelled as Timor endpoints.
4. **ASDP, 2025-05-29**, reused from Flores research:
   <https://www.asdp.id/siaran-pers/perkuat-konektivitas-laut-kawasan-timur-indonesia-asdp-dorong-aksesibilitas-dan-distribusi-logistik-antarwilayah>.
   Identifies Labuan Bajo–Waingapu, KMP Cucut and a 105-nautical-mile distance;
   distance does not supply a journey duration. Directs passengers to monthly
   official branch schedule updates. No current dated monthly timetable was verified.
5. **BPTD NTT, programme listing published 2026-09-28**:
   <https://hubdat.kemenhub.go.id/id/bptd/ntt/informasi-berkala/kak-lintas-subsidi-kapal-penyeberangan-perintis-bptd-kelas-ii-ntt-tahun-2026-kegiatan-program-dan-rencana-2026/>.
   Links 2026 technical specifications including Labuan Bajo–Waingapu and
   Sabu–Raijua–Waingapu. Procurement/programme scope is not an operational timetable.
6. **DAMRI operator announcement, page dated 2024-11-29; body dateline 2024-11-15**:
   <https://ast.damri.co.id/berita/damri-pastikan-layanan-berjalan-aman-selama-erupsi-gunung-lewotobi>.
   Names Waingapu–Tabundung among pioneer services operating with schedule/route
   adjustments at that historical date. It does not provide current departures,
   reverse schedules, exact boarding points, fares or travel durations.
7. **DG Land Transportation, PDDA 2025**; precise publication day not established:
   <https://hubdat.kemenhub.go.id/media/documents/Perhubungan_Darat_Dalam_Angka_PDDA_Tahun_2025_0wJVNzx.pdf>.
   PDF page 126 lists Waingapu–Tabundung with 380 km **PP** (return-distance inventory).
   Page 177 lists Sape–Waikelo. Neither table is a live timetable or ticket matrix.
   Do not use the return distance as one-way travel distance or derive bus time
   from distance and assumed road speed.
8. **BPTD-linked road pioneer portal**, publication dates absent:
   <https://www.perintisntt.com/beranda>,
   <https://www.perintisntt.com/rute-tarif>,
   <https://www.perintisntt.com/jadwal-keberangkatan>.
   Direct retrieval succeeded. The latter pages expose 2026 headings, but no readable
   route/price/departure entries were obtained. Reused the prior Flores retrieval
   findings and rechecked the text; this is an evidence-access limitation, not proof
   that no public pioneer service operates.

Secondary travel guides describe Waingapu–Waikabubak/Tambolaka buses and Sumba ferry
links, but do not fill the missing named-operator/current boarding and timetable gates.
Examples: <https://sumba.travel/guide/sumba-public-transport-guide-traveling-around-sumba-the-local-way/>
and <https://thesumbatimes.com/en/getting-here/ferries-to-sumba/>. These are leads only.
Old regulatory tariff extracts and unverified secondary fare tables are not adopted
as complete current adult foot-passenger prices. Unknown fares do not become Rp0.

No operational calendar, expiry, numeric headway, crossing time or airport pickup is
invented. No regular interval is derived from daily/weekly counts or fleet size.
Historical schedules and launch announcements are not treated as current availability.
Route-specific check-in deadlines, ticket eligibility conditions and weather cancellation
rules remain unverified; generic seasonal risk is not an exact departure restriction.

## Geographic evidence: passenger candidates, not port centroids

Direct OSM API v0.6 checked **2026-12-17**, ODbL 1.0:

- **Waikelo**, node **3290988841**, **-9.3845145, 119.2292835**:
  <https://api.openstreetmap.org/api/0.6/node/3290988841.json>.
  ASDP ferry-terminal/stop-position tags. Supports a mapped passenger candidate,
  not independent confirmation of the currently assigned berth or pedestrian access.
- **Sape**, node **1818583252**, **-8.5725695, 119.0217790**:
  <https://api.openstreetmap.org/api/0.6/node/1818583252.json>.
  ASDP ferry-terminal/stop-position tags; belongs to Sumbawa, not Sumba.
- **Waikelo→Sape**, relation **15362156**:
  <https://api.openstreetmap.org/api/0.6/relation/15362156.json>.
- **Sape→Waikelo**, relation **15362157**:
  <https://api.openstreetmap.org/api/0.6/relation/15362157.json>.
  Separate mapped directional stop sequences and entry/exit platform roles connect
  those nodes; Waikelo platform way 322324870, Sape platform way 839127086.
  Both relations carry `duration=08:00`. This is geographic contributor metadata,
  not an independently verified operational crossing duration or arrival timestamp.

No Waingapu ASDP/Pelni/DLU boarding location was independently resolved to an active
sailing, and no airport or land-corridor boarding coordinates passed operational
verification. Do not interchange commercial-port, PELNI, ASDP or general harbour
positions. No port-area centroid, office position or town centre is imported.
Operational source reuse licences were not established; record facts and attribution,
separately from OSM geographic licensing, rather than reproducing articles.

## Calendars, ownership and connectivity

No implementation is justified, so no new module, adapter or scheduling interface is
introduced. Reuse migration `063` and existing production loader/pathfinder if evidence
later qualifies: persisted 7-bit `service_days`, inclusive validity bounds, originating
local service dates, overnight arrival offsets, WITA and mode-appropriate notices.
The default daily mask is backward compatibility, not operational evidence. Seven-day
next-service lookup and 0–2879-minute offsets remain limits; no verified trip requires
an extension in this phase. Actual overnight arrival behavior cannot be asserted from
OSM duration plus an invented departure. No calendar fixtures or operational trips are added.

Waikelo/Waingapu belong to Sumba; Sape to Sumbawa; Labuan Bajo to Flores; Timor
endpoints must remain correctly owned. Any later cross-region ferry activation needs
legitimate endpoint-region registration and evidence-supported routing eligibility;
do not assign foreign endpoints to Sumba or activate deferred land services to bypass it.

Static topology, temporal feasibility and region eligibility are separate questions.
Kayangan–Poto Tano, Sape–Labuan Bajo and Sumbawa land services remain deferred;
Lembar–Kayangan remains unverified. No complete Bali–Sumba, Lombok–Sumba or
Flores–Sumba itinerary is claimed. No airport–port, ferry–bus or urban transfer has
verified walking distance/duration and boarding feasibility. No group expansion,
synthetic road/walk link, ferry-inclusive ticket, free transfer or geometry is created.

## Preservation and reassessment gates

Before/after expectations remain 20 regions, 31 modes, 203 active routes, 3,639 active
stops, 1,778 transfers, 164 shapes, 209 service windows and 63 migrations, with 14
documented isolated nodes and zero unexplained isolated nodes. Fresh verification is
reported in the completion report; previous 640 primary tests are historical evidence.

Reassessment requires current direction-specific sailings or a supported public bus
pattern, applicable operating days/dates, passenger boarding rights and assigned access,
supported duration/arrival times, and applicable adult fare components/restrictions.
For the land corridor, obtain exact endpoints and stop order instead of treating
Tabundung's area name as a precise boarding location. No further broad research loops
are justified without stronger operational evidence.

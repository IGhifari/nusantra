# Sulawesi correctness remediation — 15.2H.1

Baseline: 12f5a2a. Existing Phase 15.2H report/results were reused; no regional research was restarted.

Migration 058 disables ASDP-TRB and ASDP-AML and removes their unsupported service windows. Port inventory remains searchable in the existing sultra region, with explicit unverified-schedule notices and no next departure. This preserves geographic attribution, not a claim of an operating regional network. No new region is activated; Sulbar/Gorontalo and interregional services remain deferred.

Before/after: 19 region records with active status, 31 modes, 205 → 203 active routes, 3,634 active stops, 1,791 transfers, 164 shapes, 211 → 209 windows, 57 → 58 migration files. Four retained Sultra ports now have no active ride edges (four isolated inventory nodes). Historic route-stop records and fares are retained, without promising availability or joining islands. Sulsel/Sulut/Sulteng connectivity is unchanged.

Manado's separate fare state uses estimated boarding-to-boarding intervals, excluding initial waiting and including later waits and walking. Noneligible rides reset that state. The 90-minute boundary is inclusive. Since payment-policy attribution is insufficient, the resulting fare is explicitly estimated; the implementation does not assert an official tap/payment rule. Other regional integration clocks are unchanged, including Banjarbakula and Palu.

Departure controls use timezone metadata from /api/regions. HH:MM query serialization remains unchanged; the API converts it using the selected origin region timezone. Default local clock selection uses that same metadata, without another region mapping. Corrected API tests use fixed dates with explicit offsets and assert actual departure/arrival behavior.

DAMRI warnings now have a neutral operator-confirmation fallback, specific Sulsel WITA notices and preserved Kertajati notices only for actual Kertajati routes. README narrative no longer duplicates coverage counts outside the summary table. Unsupported operational-policy claims are marked as unverified; geographic URLs do not substantiate fares or schedules.

Separate pre-existing technical debt (not corrected): Bogor–Botani Square ~1,918 m, Dukuh Atas BNI–LRT Dukuh Atas ~533 m, LRT Manggarai–Manggarai ~507 m, and LRT Harjamukti 1–Buperta Cibubur ~352 m exceed applicable transfer thresholds. No transfer records or coordinates are changed here.

Limitations retained: assumed windows intentionally remain nonblocking for other supported datasets; weekday calendars are not implemented. In particular, DAMRI Daya–Parepare's stored regular headway is not a verified trip timetable; its new warning explicitly requires confirmation. Any further operational correction or calendar expansion requires a separate scoped decision. No merged migration is edited.

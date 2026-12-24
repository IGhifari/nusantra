# Fare Validity Monitoring

Read-only operational monitoring for upcoming tariff transitions, expired fare rules without replacements, and validity gaps in PostgreSQL (`fares`).

## Commands

Run from the repository root against an initialized database (`DATABASE_URL` or `DATABASE_URL_TEST`):

```powershell
# Default 60-day horizon using each region's current local date (WIB/WITA/WIT)
npm run audit:fares

# Deterministic reference date & custom horizon
npm run audit:fares -- --date=2026-12-24 --horizon=60

# Machine-readable JSON or GitHub Actions Markdown summary
npm run audit:fares -- --date=2026-12-24 --json
npm run audit:fares -- --date=2026-12-24 --markdown
```

Exit code is `0` for normal execution (including validity findings — non-blocking) and `1` only for invalid arguments, DB/runtime errors, or malformed rows (`valid_to < valid_from`).

## Classifications

- **Upcoming expiry (`upcoming_expiry`):** Active rule currently applicable whose inclusive `valid_to` falls within the horizon and has no compatible successor.
- **Expired without replacement (`expired_without_replacement`):** Active rule whose `valid_to < reference_date` with no currently applicable compatible successor.
- **Upcoming tariff (`upcoming_tariff`):** Active future rule whose `valid_from` falls within `(reference_date, reference_date + horizon]`.
- **Covered transition (`covered_transition`):** Expiring rule with a compatible successor starting immediately on `valid_to + 1 day`.
- **Validity gap (`validity_gap`):** Expiring or expired rule whose compatible successor starts after an uncovered interval (`valid_from > valid_to + 1 day`).
- **Overlapping validity (`overlapping_validity`):** Compatible successor whose `valid_from <= valid_to`.

Administrative `is_active = false` rules are counted separately and never treated as date-applicable. Open-ended rules (`valid_to IS NULL`) are counted for visibility and do **not** imply permanent tariff verification.

## Replacement Matching Policy

A successor is considered compatible only when all match:
1. Same `region_code` and `mode`.
2. Same fare family base code (stripping trailing `-YYYY` year suffix, e.g., `BODETABEK-DEPOK` → `BODETABEK-DEPOK-2027`, `TJ-REG` → `TJ-REG-2027`).
3. Same normalized `active_hours` (keeps `TJ-REG` distinct from `TJ-PAGI`, and peak distinct from off-peak).
4. Strictly later `valid_from` extending past the expiring rule's `valid_to`.

Unrelated rules sharing only a region or mode (e.g., `BODETABEK-BEKASI` vs `BODETABEK-BEKASI-TB`, `LRT-JKT` vs `LRT-JB-*`, or regional LRT/DAMRI codes) are never auto-matched.

## CI Schedule & Manual Execution

Workflow: [`.github/workflows/fare-validity-monitor.yml`](../.github/workflows/fare-validity-monitor.yml).
- **Schedule:** Weekly Monday at `01:00 UTC` (`08:00 WIB`).
- **Manual:** `workflow_dispatch` with optional `reference_date` (`YYYY-MM-DD`) and `horizon_days` (default `60`).
- Runs against an isolated PostGIS CI container loaded via `sh db/scripts/load-all.sh` (never uses production credentials) and writes a table to the GitHub Actions Job Summary.

## Current Announced Transitions (as of `2026-12-24`)

- **BisKita Trans Depok (`BODETABEK-DEPOK` → `BODETABEK-DEPOK-2027`):** Covered transition (`Rp0` ends `2026-12-31`, `Rp6.000` starts `2027-01-01`, 0-day gap).
- **Transjakarta Regular (`TJ-REG`):** Upcoming expiry on `2026-12-31` without enacted replacement; becomes `expired_without_replacement` on `2027-01-01` (`fare_unavailable` in planner) until Pemprov DKI enacts the 2027 Pergub nominal.
- **Transjakarta Morning (`TJ-PAGI`):** Remains open-ended (`valid_to IS NULL`, Policy A3) with runtime uncertainty disclosure from `2027-01-01`.

## Adding a Confirmed Replacement Fare

1. Verify the enacted tariff from an official operator, Dishub, Kemenhub, or Pemprov announcement/decree (record direct canonical URL, publication date, effective date, access date, and passenger scope).
2. Add an idempotent SQL migration in `db/migrations/` inserting `<BASE_CODE>-<YYYY>` with `valid_from = <effective_date>` and updating `data_sources` + the relevant `data/*_sources.md` document.
3. Add rollback-isolated DB regression tests covering the boundary date (`valid_to` vs `valid_from`) and run `npm run audit:fares` to confirm the transition is classified as `covered_transition`.

## Known Limitations

- The monitor inspects **persisted dataset validity boundaries only**; it does **not** scrape external operator websites or detect newly announced tariffs until they are recorded in migrations.
- Intentional unavailable fares (e.g., commercial dynamic KAI executive trains) are not flagged as errors.

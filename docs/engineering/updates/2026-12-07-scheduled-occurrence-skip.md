# Guard the scheduled-payment Skip action

Date 2026-12-07. Contributor Codex. Follow-up to draft PR #388.

The schedule screen's Skip action used the schedule ID alone. A device with stale data could set an earlier due date or cancel a recurrence that had moved on. Both advancing and cancelling through Skip now require the selected due date, active status, schedule ID and owner to still match. A stale action reports that the selection is unavailable.

All 15 tests across four focused suites passed. Cases cover recurring schedules, one-time schedules, the last occurrence and a stale action. This change does not edit the migration or apply it to any environment. No new permissions or schema are involved. A revert restores the previous Skip behavior. The draft still needs recurrence handling and combined release verification.

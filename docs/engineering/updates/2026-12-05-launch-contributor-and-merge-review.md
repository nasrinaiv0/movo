# Launch contributor credit and open PR review

Date 2026-12-05. Contributor Codex. Baseline `408b0a3c847c3fd72581fce803df02ca83452a65`.

The owner requested credit for Edwin Mitchell Agayan before merging the open PRs. Added the name first in `src/lib/launchContributors.json`, preserving all existing entries in order. Updated the exact roster assertions in the Settings test and recognition browser fixture. The change adds no contact details, permissions, endpoints, or migrations. Revert these three file edits to remove the entry from the current build.

Settings passed 11 tests. Recognition browser acceptance passed eight profiles covering 320, 390, 768, and 1280 CSS pixels in light and dark modes. The owner confirmed the contributor agreed to public display.

| PR | Head | Exact-head Actions workflows | State at review |
| --- | --- | --- | --- |
| [#378](https://github.com/nasrinaiv0/movo/pull/378) | `cbcb70f` | 7 passed | Draft, conflicting with main, no submitted independent review |
| [#379](https://github.com/nasrinaiv0/movo/pull/379) | `9989113` | 8 passed | Draft, conflicting with main, no submitted independent review |
| [#381](https://github.com/nasrinaiv0/movo/pull/381) | `e5fd19f` | 13 passed | Draft, conflicting with main, no submitted independent review |

A separate local worktree rehearsed the three merges against the current main commit. It preserved the entries in `docs/PR_PROGRESS.md` and both CSS additions, then rebuilt the translations from the source catalogs. These rehearsal commits have no GitHub checks or review disposition.

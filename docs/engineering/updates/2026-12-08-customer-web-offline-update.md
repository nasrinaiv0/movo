# Customer web offline startup and updates

## Scope and reproduction

Codex implemented Workstream C in the isolated `codex/movo-pwa-lifecycle` worktree from `b149d9aab2f8ae6b4b61cc64e037bf9ec06646da`. In the baseline Chromium build, a browser with notification permission denied opened Home without a worker registration, then failed to reload with its connection disabled. Registration had lived inside the notification permission flow. The generated worker also precached the Owner Console chunks, and had no explicit update action.

## Implementation

- Customer web startup registers at the existing root scope after the finance vault opens. It asks for no notification permission. The separate device notification control still asks when selected and uses an active worker when available. The owner route and Capacitor entry points do not register the worker.
- Every generated worker identifies the build by its public resource paths and SHA-256 content hashes, plus the worker source. Installation verifies the HTTP response type, URL and exact body before storage. A failed install removes only its partial candidate shell. Optional public artwork and OCR storage is limited to 40 entries and 24 MiB. Cached shell navigation covers only root and `/index.html` during eligible host outages. APIs, authentication query strings, owner pages and assets, signed resources, range requests, private responses and requests to other origins stay outside the cache policy.
- A verified waiting worker shows **Refresh MOVO** on Home and Settings. The app checks for open sheets, drafts, active saves and sync, and persistence failures. Another open customer tab blocks activation until its work is saved and the tab is closed. This conservative choice protects existing tabs that cannot answer a new message protocol. Only the tab requesting refresh reloads, after it sees the exact worker activate and checks its own state again.
- Activation removes only MOVO Cache Storage names matching the current shell/art formats or the historical hashed shell format. The vault, scoped local records, encrypted pending workspace and all other browser storage stay intact. Root scope can give an owner document a controller in a browser that previously visited the customer app. The controller passes the owner document and its requests through to the network.

## Verification

The production-bundle Chromium harness uses a loopback portable server, refuses external traffic, and seeds fictional balances and one pending encrypted workspace. It checks baseline failure, owner exclusion, first install with notification denial, offline wallet and current balance, status 403 preservation, exact revision waiting, draft protection and retry across tabs, explicit reload, cleanup, intact encrypted workspace and no financial API writes. Screenshot files and SHA-256 checksums are supplied with local verification evidence. The worker regressions also cover response verification, stale cache ownership, authorization and query bypass, bounded optional storage, failure during a candidate install and shell fallback to actual HTTP 402/429/5xx behavior.

Node 26.14.0 passed typecheck, the strict optimized web build, 13 worker/server/QR checks, and both dedicated update-client tests. The generated customer shell contains 273 resources and 10,426,890 bytes of uncompressed assets. The first full Jest run passed 307 of 308 suites and 2,098 of 2,099 tests. Its one failure was a timed owner-switch assertion that still saw the startup splash. Re-running the unchanged preference-isolation suite individually passed all 18 tests on both baseline and candidate. The confirmation run for implementation commit `8d1b03bc104615a726df1bd2cda09ef308f09d40` then passed all 309 suites and 2,101 tests in 120.156 seconds.

Chromium 156 verified in-browser fallback on HTTP 402, 429 and 503, passthrough on 403, a same-tab transaction draft, a draft in another tab, and the update banner on 320 px and 390 px screens. Local artifacts are in `/tmp/movo-pwa-qa`. To repeat the browser checks in a disposable worktree, build the app with its postbuild worker generator, then run `node scripts/ui-qa/pwa-lifecycle.cjs` with Playwright available. Set `MOVO_PWA_BASELINE_BUILD` to the unmodified baseline build to include the original failure. The harness temporarily changes and restores files in the worktree's ignored build output.

Hosted exact-head CI, Vercel response-header behavior and physical Safari/installed-PWA testing remain pending. Default sandbox networking rejected the local loopback listener. Loopback verification ran with task-local network access and a Chromium resolver configuration and routes that prevent external access. A read-only retry with network access confirmed that main still pointed at the baseline SHA and that [#400](https://github.com/nasrinaiv0/movo/pull/400), [#403](https://github.com/nasrinaiv0/movo/pull/403) and [#404](https://github.com/nasrinaiv0/movo/pull/404) were the open PRs. The workstream has no hosted run.

The inspected Chromium artifacts in `/tmp/movo-pwa-qa` have these SHA-256 checksums.

| Artifact | SHA-256 |
| --- | --- |
| `baseline-offline-failure.png` | `80dbf5b146e0d2250fbef714cc6e3e2143e945349467d16ed6a4f3939b97a369` |
| `offline-wallet-390.png` | `779f55124e103040dd3b7d94b47cdb095b24b8be5832c0c86b73f235a02f02b9` |
| `update-ready-320.png` | `893ecb515e7973040dce0991c45c35adef57032f848045123aa346a28a27c05d` |
| `update-ready-390.png` | `c469508053abe7cce1707e8c6523446e8a6dd7532d3f77807da3350e7aeb28fa` |
| `update-blocked-390.png` | `ac799521adc0713904086901f25ed1be5f796e612bbd270cb9c94715d55b32ab` |

For rollback, revert the source changes atomically and preserve customer browser storage. Existing browsers learn about a reverted worker through their normal update cycle. Production deployment, data clearing and migration are outside this local implementation.

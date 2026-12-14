# MOVO Frontend 2.0 — Codex / Claude implementation handover

2026-12-14 · owner-requested · documentation-only initiation · status: NOT STARTED (implementation).

Canonical scope and evidence: [full frontend audit](../../audits/2026-12-14-movo-frontend-2-0.md). Dated record: [engineering update](../updates/2026-12-14-frontend-2-0-handover.md). Baseline main `e672516781a16da35673bfe47f7f0bacc2ba1a02`. This new workstream does not authorize production activation or editing historical frozen staging branches.

## Master instruction for either coding agent

Act as a principal React/Capacitor frontend architect, design engineer and accessibility/performance reviewer. Implement the owner-approved scope in small reviewed slices, not a rewrite. Preserve current MOVO visuals and all existing functionality. Use the highest available reasoning/review effort; do not claim a particular model ran. Read AGENTS.md, CLAUDE.md, README.md, docs/PR_WORKFLOW.md, docs/PR_PROGRESS.md and all relevant nested instructions. Follow the approved existing scope and reconcile historical handovers with current main before editing. Produce an explicit baseline and inventory, reproduce source risks, propose changes with visual evidence, implement only after scope coordination, test and document exact head. Never claim a runtime pass from static source or old CI.

## Branch and concurrent-work coordination

At handover creation nine PRs were open: #428 iOS guest navigation; #429 iPad first-run sheets; #430 automation DB isolation; #431 development advisories; #432 HD clarity; #433 native glass sheets; #434 dock/Quick add capsule; #435 plans comparison/close buttons; #436 staged release verification. Inspect current status, patches, owners and merge base at execution time; the snapshot is not a release decision. Do not duplicate their work or touch their branches without coordination. Specifically reconcile native sheets, dock, close sizes, plan comparison and guest setup before FE-002 and visual polish. Keep all previously approved release gates and exact-head artifact verification. New implementation work belongs on an owner-approved branch/PR, not main or unrelated historical #347. No merge, force push, remote migration, paid provisioning, release flags, production deployment, signing credential use or store submission without separate explicit authorization.

## Responsibility split

Claude (design collaborator / visual frontend lead):
- Lead the visual baseline and owner design brief, shared tokens, spacing, radius, icon rhythm, typography, contrast, compact layout, cards/forms, glass boundaries and motion choreography. Read existing approved designs and preserve identity rather than create another UI layer.
- Own screen visual refinement and before/after screenshots: Home, Wallet, Transactions, NasrinAI, Financial Planning, Scheduled, Subscriptions, Cashback, Markets, Friends, Profile/Settings, Automation, Membership/QR, Scanner, Rewards, Plans, Notices, Auth/Guide, Archive/Help/Legal and owner console. Verify state variants, long data and keyboard. Use one primary visual CTA per group. Coordinate changed primitives with Codex; no finance/API/entitlement changes.
- Lead engagement presentation: daily briefing, optional insights, milestone feedback, mascot personalization without pressure, dismiss/snooze/settings. No changes to ranking/state/notification contracts without Codex review.
- Independently review Codex changes for visual regressions. Report concrete source/route, screenshots and reproduction.

Codex (architecture / engineering / QA lead):
- Own baseline inventory, computed style and runtime reproduction, navigation/overlay orchestration, safe area/keyboard/pane/native integration, state/lifecycle cleanup, security and finance invariants, accessibility behavior, performance and code splitting, shared typed interfaces, tests and CI.
- Implement pure engagement ranking/candidate/reminder logic, scoped preferences, offline/dedupe/consent controls, test harnesses and guarded rollout design. No new backend schema or remote analytics without approval. Preserve the existing financial ledger and all entitlement logic.
- Independently review Claude changes for responsive geometry, semantics, interactions, accounting and performance. Reconcile exact-head CI and device evidence. No self-approval.
- Both agents update PR progress and a dated engineering update BEFORE each commit, record actual test outcomes, maintain a shared audit ID register and request independent review. If only one agent is available, execute both workstreams sequentially and mark independent review outstanding. Do not run two writers against the same files; agree interface/style boundaries or sequentially rebase and hand off.

## Work packages and dependency graph

Phase 0 — Baseline / reproduction (Codex; Claude reviews):
1. Record latest main/head, open PR status, existing visual conventions and runtime/bundle metrics; run clean locked install and current required checks. Preserve previous evidence. Inventory every reachable route, feature, overlay, role/plan/guest/lock state, native companion and customer/owner route.
2. Seed fictional accounts, long labels, negative/large balances, 10k records, locale/currency variation, offline, auth gating and failures in isolated harness. Record route, viewport, theme, scale, keyboard, pane, data state, focus, expected/actual, screenshot, source range, severity and disposition for each issue. Store no secrets or real finance data.
3. Reproduce FE-001–009; retest historical Dec 12–13 findings. Promote to P0 if actual security/financial integrity or critical access failure. Keep a matrix of not-tested/reproduced/fixed/verified/accepted exception; don't silently mark a hypothesis fixed. No unverified numeric claims.

Phase 1 — Semantic design system (Claude lead; Codex contracts/review; FE-001/005/009):
1. Map existing CSS custom properties, component variants and cascade ownership across App.css, AdaptiveLayout.css, DeviceLayout.css, Workspace.css, LiquidGlass.css, screen/component CSS, owner and native mappings. Use approved current tokens as canonical; proposed scale in audit is subject to owner visual approval.
2. Migrate one primitive at a time: Card/Section, Button/IconButton, field, segmented filter/chips, row, header, modal, status/empty/skeleton/error, typography and icon wrappers. Prefer extending existing ui.js/Icon.js or extracting focused primitives; compatibility aliases for current callers. No mass regex replace or global radius override. Intentional flat grouped edges/physical joins exempt.
3. Consolidate only after visual equivalence and new targeted screenshots. Track hardcoded radius/spacing exceptions, computed-style winners, unused selectors, total raw/compressed CSS and cascade regression. Coordinate all design changes; do not simply append another specificity block. No dependencies solely for styling.

Phase 2 — Layer / responsive foundation (Codex lead; FE-002/003/004):
1. Extend shared Sheet, ConfirmDialog, SearchOverlay, backNavigation and nativeChrome to a coordinated overlay registry with top-only focus and dismissal. Model layer states and priorities; handle nested confirmation, lock/setup, pending payment/automation, WebUpdateDialog, AI consent, guide, keyboard, toast and logged effects. Ensure no stale timers, background interaction, double-close, pointer intercept or draft loss. Preserve ConfirmDialog safe default and native fallback. Keep portals theme/RTL aware.
2. Consolidate viewport/keyboard/segment measurement with existing layout.js and device/adaptive styles. Respect safe areas and hinge; preserve one mounted form, scroll/focus, owner/session context. Retest on keyboard height 165/310 CSS px and actual native keyboard. Test drag, pointercancel, resize during close, rapid navigation, hardware/browser/swipe back and native bridge timeout.
3. AutoLog buttons stack/wrap at small widths; verify key-free prompts/review links, separate registered key copy. Profile swatches wrap, no target overlap. Chat near-bottom threshold (e.g. 80px, tune in test) and explicit jump-to-latest; user send follows the latest, busy/new remote messages don't interrupt reading, no smooth motion when reduced motion. Preserve draft, consent, privacy/voice and errors.
4. Regression tests fail before fix and pass afterward. Verify existing native glass/dock/plan PRs before editing them.

Phase 3 — Route-by-route polish (Claude lead, Codex behavior and QA):
Use audit section 3 as minimum inventory. Prioritize core Home/Wallet/Transactions/chat/planning/scheduled/automation/auth/markets, then all secondary routes and owner. Remove redundant visual wrappers, excessive chrome, inconsistent radii, tiny controls and crowded labels; responsive cards, fluid grids, calmer animation and accessible states. Keep user-adjustable card/mascot/scenery, original/approved assets, billing, hidden balances and legal text. Review all states: default/hover/press/focus-visible/disabled/loading/empty/error/offline/stale/success; long translations, text scale and currency. Preserve field labels and explicit safety controls. Owner visual acceptance before broad rollup.

Phase 4 — Performance (Codex lead; FE-006/007/008):
Profile baseline versus candidate. Reuse progressive transaction lists; measure before virtualizing; preserve accurate aggregation and accessible navigation. Lazy-load heavy noncritical routes/modal content/market charts and mascot effects if compatible with offline packaging. Use visibility/idle and lifecycle cancellation; bounded refraction cache and data polling; reduced motion/contrast/transparency. Keep native safe fallback. Document actual measured trade-offs, no fabricated field p75. Do not bypass vault/owner isolation or render fictitious zero balances to make startup look faster.

Phase 5 — Intelligent engagement (Codex logic, Claude presentation):
Implement audit section 7 with deterministic pure scoring; propose an explicit typed candidate shape (id, kind, ownerScope/generation, dueAt?, expiresAt, source, confidence, action, relevance, urgency, benefit, fatigue, explanation, dedupeKey). Never serialize owner secrets or financial detail into telemetry. Candidate pipeline: validate scope/entitlement/preferences/freshness, derive on existing owned records, suppress completed/dismissed/snoozed/repeated, score, stable sort, cap presentation; do not introduce financial mutation. Store only scoped minimal preferences if necessary; use existing prefs/version/merge/deletion policies. Keep no-op and offline paths. Add tests for guest, signed-in owners A/B/A, locale/time zone/DST, no eligible candidates, 0/100/clamp/threshold/tie, stale, dedupe, quiet hours, disable/reset and foreground/reconnect. Extend Briefing/streak/insights/LoggedBurst rather than duplicate; audit current badge semantics first. No pressure, gamified trading/spend, manipulative reminders or monetization change. No new tracking without separate consent/review. Feature staged locally/behind approved default-off flag only if needed; activation separate. Compare task completion/usefulness and opt-out, not time spent alone.

Phase 6 — Integration and acceptance (both, independent reviewer):
Reconcile latest main and overlapping PRs without discarding their changes. Full test, build, browser regression, device QA and independent review at exact final SHA; reconcile data/finance/security, localization, native, offline and asset rights. Document blockers and owner approval separately; leave draft while gates outstanding. Rollback per small source commit or protected prior artifact, never wipe data/reset prefs. No production release action.

## Test matrix and explicit acceptance

Viewport: 320x568, 320x690, 375x812, 390x844, 430x932, 466x678, 674x898, 890x626, 888x780 with 28px book hinge, 700x920 with tabletop hinge, 820x1180, 1024x600, 1280x460, 1440x900, wider desktop/4K; physical supported iPhone/iPad, Android small/midrange/fold/tablet, Duo/native segmented devices when available, watch/wear where relevant. Test continuous/hinged/rotated/split window and keyboard with composer/sheet. Emulate geometry honestly, not as physical certification. Chromium + WebKit; native iOS/Android acceptance and hardware Back; inspect VoiceOver/TalkBack and keyboard-only on desktop. Use light/dark, custom accents incl green, glass/solid, reduced transparency/motion, high contrast, scenery, 100%/130%/system largest supported text, English and Arabic/RTL and representative long locales, long names/numbers, low network/offline, guest/cloud/paid/locked/owner states using fictional data.

Use existing scripts/ui-qa/device-compatibility.cjs, headers-access-audit.cjs, launch-guide.cjs, solid-panels.cjs, friends-workspace.cjs, owner-console.cjs, pwa-lifecycle.cjs, scanner/transaction/automation and relevant focused Jest tests, then extend rather than duplicate. Fix stale test fixtures without changing production legal gates. Re-run repo current commands (Node version from package.json, locked install npm ci, npm run typecheck, npm test -- --runInBand, CI=true npm run build, relevant Node/Python contracts, npm run build:app-store and required native workflows). Run exact-head hosted CI and review manually; do not treat canceled/skipped jobs or old screenshots as current evidence. Do not bypass npm prebuild or localization/security checks.

Required evidence per phase: failing reproduction (where applicable), code path and commit, passing unit and integration tests, before/after visual snapshots with synthetic data, computed bounds and hit tests (elementFromPoint for actionable regions), top overlay focus/Escape/Back and no background hit, keyboard/pane and scroll preservation, contrast and accessible names, absence of document horizontal overflow and internal clipping, absence of JS errors, actual performance trace and bundle comparison, no owner data or accounting change. Use screenshot tolerances appropriate for dynamic content; stop animations only in deterministic fixture, test real motion separately.

Release gates:
- [ ] Every route/state audited with evidence; every P0/P1 closed or explicitly owner-approved exception; no unexplained P2.
- [ ] No unintended sharp standalone corners, arbitrary radius overrides, chunky nested surfaces or inconsistent spacing; approved visual system light/dark/solid/native.
- [ ] Zero unintentional overlap, clipping, offscreen/unreachable actions, blocked touch/keyboard/Back, double dialogs, stale focus or lost drafts.
- [ ] Accessible normal contrast >=4.5:1 (large and applicable non-text >=3:1), target sizes and readable long text, RTL, system text, screen readers and reduced motion/transparency.
- [ ] Actual performance baseline and deltas; no regression on low/mid-tier devices; report proposed web vitals/60fps and CSS targets transparently; 10k transaction stress test.
- [ ] Real financial totals, hidden balances, owner boundaries, encryption, sync, offline, auth, legal setup, payments/plan gates, API and native contracts unchanged.
- [ ] Habit engine correct, useful and user-controlled; no deceptive UX, repeated notifications, new unapproved tracking or financial pressure.
- [ ] Exact-head tests/build/CI, physical/device manual review, screenshots and independent signoff; no production release without separate owner authorization.

## Suggested engineering structure (incremental, not mandatory directory rewrite)

Extend existing src/components/ui.js and CSS tokens first. If extraction improves maintainability, introduce shared design-system tokens/primitives/theme/motion, navigation AdaptiveShell/OverlayManager over existing backNavigation/layout/nativeChrome, feature-domain modules, pure engagement candidate/rank/reminder utilities, accessibility/performance helpers and visual/interaction tests. Prefer typed modules for new complex behavior; no wholesale JavaScript-to-TypeScript conversion or platform framework migration. Existing accounting, owner preferences, API clients and domain code remain authoritative.

## Handoff template per slice

Date / contributor / phase / FE IDs / baseline+head / scope and approved design decisions / exact paths / reproduction and before/after evidence / tests and CI links with pass/fail/skip / data-security impact / compatibility/rollback / remaining blockers and next agent. Update docs/PR_PROGRESS.md and dated docs/engineering/updates/ file in same commit; keep central history append-only. Request independent review before closing.

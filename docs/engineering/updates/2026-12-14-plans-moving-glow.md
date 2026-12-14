# 2026-12-14 — Moving colour glow behind the plans sheet

Owner request: the **Upgrade MOVO** plans sheet background should glow and move, with the colours slowly blending into each other.

## Behaviour

- `components/Plans.css` (`.plan-sky`): the static tinted top band is replaced by four large, soft colour glows that cover the whole sheet. Each one drifts slowly on its own path (19–25 s, ease-in-out, back and forth, transform only). A second layer inside each glow cross-fades to the next colour (9–13 s, opacity only), so the gradient keeps changing hue.
- The colours follow the selected tier: mint for Free, warm gold for Gold, periwinkle, rose and aqua for Platinum. A mask keeps the middle of the sheet (the comparison table) calmer than the top and bottom edges. Dark mode shows the glow at 72% strength.
- `components/PlanOffer.js` (`PlanSky`): renders the four glows plus the existing sparkles. It uses `useDocumentVisible()` and pauses every animation while the page is hidden.
- Calm motion rules hold: no bounce, no pulsing, no vibration. Under `prefers-reduced-motion` or the iOS Reduce Motion setting (`html.ios-reduce-motion`) the glows stay still. The art is drawn in CSS; no images, no new strings.

## Data, security and rollback

- No data, account, network, database or permission change. Purely visual.
- Rollback: revert this commit; the sheet returns to the earlier static backdrop.

## Validation

- `src/components/PlanOffer.test.js`: the backdrop renders four glows and is not paused while visible.
- Playwright at 430×932, dark and light, Platinum selected: frames at 0, 6 and 12 s show the glows moving and changing colour. Computed styles confirm the drift animation is running (transform changes) and the colour layer opacity changes.
- Full suite, typecheck and strict build are listed in the PR for its head.

## Remaining gates

- Vercel preview check on the PR head. The iPhone app shows the change after its next build.

## 2026-12-14 follow-up by Codex on #446

The animation shorthand in Plans.css overrode the hidden-state rule. Chromium reported all eight layers running with is-paused applied. The later pause selectors now match the animation selectors in specificity. PlanOffer.test.js covers initial hidden state and repeated visibility changes. The progress entry sits alongside the other December 14 updates to avoid a register conflict with #442.

All 14 PlanOffer tests, typecheck and the strict Node 26 compile passed. At 430×932 in Chromium, light and dark, all four glows and their colour layers paused on simulated visibility loss and resumed on return. Neither browser reduced motion nor the iOS reduction class allowed animation. No data or permission changes. Revert this follow-up to restore the previous cascade. Fresh hosted checks and physical iPhone verification remain separate.

## 2026-12-14 borderless Upgrade MOVO sheet by Codex

The owner supplied a dark-mode screenshot and asked for the borders to be removed. The common sheet rule in src/App.css accepts a local border override with its previous value as the default. Only the plans sheet sets it to none. In src/components/Plans.css, the active plan uses shading, the referral input uses its surface fill, and the footer uses spacing. The monthly and annual controls now fill the former 3px inset with a 44px target. The backdrop, plan choices, billing behaviour and keyboard focus indication are unchanged.

All 14 PlanOffer tests, typecheck and strict Node 26 compilation passed. Chromium at 430×932 in light and dark showed no borders, inset shadows or resting outlines on the panel, descendants or their rendered pseudo-elements. Checked the screenshots, billing toggle, keyboard focus, hidden state and reduced motion. No data, API or permission changes. Revert this follow-up to restore the borders. Hosted CI and physical devices remain separate checks.

## 2026-12-14 main reconciliation by Codex

Integrated merged #442 at 696613f, recording its successful iOS retry and retaining both branches' CSS and register entries. The local candidate with all three PRs passed 2,272 tests, the strict build and both Chromium themes. On #446 at c25def0 the iPhone test could not clear the previous simulator prompt before launch. That test still needs a fix and fresh hosted verification. No data or API change in this merge.

## 2026-12-14 iOS plans acceptance repair by Codex

[The iPhone test at c25def0](https://github.com/nasrinaiv0/movo/actions/runs/49394368158/job/152040773212) tapped Cancel on the previous synthetic MOVO URL alert. From 3.17 to 8.21 seconds SpringBoard still reported the alert. The preflight assertion failed before the app launched.

In ios/App/UITests/MOVOAcceptance.swift, preflight and late prompt handling now share a bounded helper. It checks that the specific Open in MOVO alert remains before attempting Cancel a second time. An absent prompt needs no tap. A persistent prompt or unavailable Cancel still fails the test. The deliberate deep link, guest consent, plans sheet, Platinum lock and no-posting assertions are unchanged. No product code, signing, data or permissions change in this repair.

Added XCTest cases for absent, dismissed, persistent and non-actionable prompts. The additional scripts/test-ios-simulator-smoke.py check failed on the old code and passed with this change. All 55 smoke tests, 5 toolchain tests, 39 Python discovery tests, 37 Node release checks and iOS release source checks passed locally. Linux cannot run XCTest. Require fresh hosted iPhone, iPad and aggregate results. Reverting this commit restores single-attempt cancellation.

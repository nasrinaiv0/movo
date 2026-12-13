# Centered setup, plan comparison and wallet card previews

Codex · 2026-12-12 · `ui/centered-welcome-and-plans` · based on `6febd31f`

## Owner requests and implementation

- In `src/components/Walkthrough.js` and `Onboarding.css`, the welcome background follows the theme accent. The lines behind the existing card and Aries illustration are decorative SVG. The named Get started section centers the account actions, optional device setup and Skip. The tutorial and import handlers are unchanged.
- In `src/components/PlanOffer.js` and `Plans.css`, the title has equal room on either side for the mascot and close control. Prices and badges align inside the plan choices. The plan comparison scrolls separately from the purchase and subscription controls. Obsolete positioning rules were removed from `src/App.css` and `src/AdaptiveLayout.css`.
- In `src/components/AccountSheet.js` and `CardArt.js`, the preview receives the selected network as soon as it changes. Other uses a translated text label. The credit limit and amount owed inputs draw their own rounded field, eliminating the nested browser field. The decimal keypad, labels, validation and existing balance rules remain in place.
- In `src/screens/Wallet.js` and `src/App.css`, the active orientation has the same accent fill as the active sort option plus a checkmark. The format labels align and the buttons announce their orientation and pressed state. Account details limits portrait width to 24% of the small viewport height, between 144 and 196 CSS pixels. The card keeps its aspect ratio. Landscape and carousel sizes are unchanged. The close button stays above the animated sheet title in both wallet dialogs.

## Evidence and repeatable checks

- `CI=true TZ=UTC npm run build` passed TypeScript, the app build and offline packaging, 14 Node tests and 2,133 Jest tests across 312 suites. The network regression first failed because the preview had no network mark. `src/App.test.js` now checks replacement across all five choices, labeled amount fields, saving and both orientations. `src/components/Walkthrough.test.js` and `PlanOffer.test.js` cover the named setup section and footer placement.
- Inspect Get started, skip to the plan offer, choose Annual, switch tiers, scroll to the terms and expand the subscription links. Chromium and WebKit ran eight local layouts each, including 320 × 568, 390 × 796, 430 × 880, desktop, landscape, larger German text and Arabic right-to-left layout. Neither engine reported horizontal overflow in the measured controls, jumps in panel height on tier changes or collisions with the close control.
- In an isolated guest wallet, open Cards → Add card → Credit. Switch networks, check the bottom right of the preview, then inspect both empty and filled amounts. The fields matched the width of the currency row and used 44-pixel minimum height with equal 12-pixel insets. The live form stayed local and no real account was used.
- In the local app, tapping the middle of the Sort & view close control initially hit the sheet title. After fixing the stacking order, Chromium and WebKit both dismissed the sheet with a tap at the same point.
- Compare Landscape and Portrait in Sort & view, then open View Details. A local React fixture used the real wallet, plan provider and details components with a fictional card and sample plan. On a 390 × 795 viewport, the portrait measured about 191 × 302 and the tabs began 14 pixels below it. At 320 × 568 the card measured about 144 × 228. At 430 × 880 it measured about 196 × 311. The portrait option remains plan-gated.

## Release boundaries

No new data, dependencies, network calls, storage keys, schema, authorization, purchase logic or entitlement changes. No deployment or live purchases. Independent review, exact-commit hosted checks, a physical iPhone with the keyboard open and native store screens remain release checks. Revert the implementation commit to restore the previous UI. No data rollback is required.

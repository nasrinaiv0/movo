# Gold checkout, initial focus and phone layouts

2026-12-15 · Codex · `fix/gold-action-focus-20261215` · base `a770b806ce44b889a91e053d3861a2a8de047e3f`

## Owner request and implementation

- Make Continue with Gold actionable in the annual free-month view. The web fallback of `src/components/PlanOffer.js` had a disabled button with no action. It now reveals App Store and Google Play links in the footer using MOVO’s existing platform download routes. Changing the period, plan or account clears the disclosure and stale errors. The same path covers Platinum. The native action passes the live matching store offer and keeps the selected plan and period fixed during checkout. Missing prices require a refresh and a new tap. The retry explanation is next to the button in `src/components/Plans.css`.
- Remove the preselected blue outline shown on Before you start. In `src/App.css`, noninteractive headings, dialogs and navigation targets with a negative tab index keep programmatic focus without the default ring. Keyboard focus on interactive controls and the agreement’s Tab loop remain in place.
- Improve the screenshot layouts. `src/components/QuickAddSheet.js` gives both actions an icon, title, localized detail and trailing chevron. The sheet aligns the header and close control. `src/screens/FinancialPlanning.js` uses the grid option in `src/components/ui.js` to show all six destinations. The selection follows the button as text wraps. The device-copy message remains an announced status. The layout uses two, three or six columns depending on available width.

## Verification

- Local Node 26 production build passed type checking, locale generation, 15 prebuild checks, 2,277 tests in 325 suites and optimized compilation. The focused rerun passed 170 tests in 13 suites. Tests in `src/components/PlanOffer.test.js`, `src/App.test.js` and `src/screens/FinancialPlanning.test.js` exercise the web disclosure, monthly and annual trial checkout with mocked live products, missing prices, selection locks, failed verification, sign-in, action labels and offline planning access.
- Navigated a fresh isolated production build through setup to Quick add and Chat at 320, 390 and 430 px. Verified the heading receives focus without an outline and Tab moves to a visibly focused link. Rendered the actual plan, agreement, Quick add and planning components with fictional data, blocked external requests and the separate scrollbar stylesheet from #447. Checked tap targets, switches and overflow at 320, 360, 390, 430 and 768 px, including dark, light, German and Arabic layouts. Inspection identified a residual edge fade, close-button alignment and RTL chevron direction for correction.

- After correcting the fade, alignment and chevrons, repeated the full build and all six browser configurations with the bundled Nunito font. All passed. Quick add rows were equal in height, the title and close button aligned within two pixels, and the grid switched between two, three and six columns without a mask or overflow. No network requests left the isolated browser.

## Data, security, release gates and rollback

No schema, store configuration, product IDs, entitlements, authentication, financial data or billing API changes. Store links carry only the platform. No live purchase, real account, store submission or production deployment was performed. The store still verifies and finishes each transaction through the existing flow. Web store resolution depends on the configured MOVO listings. Verify physical-device checkout and cancellation in approved sandbox builds. Hosted CI and independent review are required. Revert this PR as one change to restore the former layouts and plan controls.

# 2026-12-14 — Unfilled Plus, hairline-only edges, AI consent save confirmation

Owner request (screenshot of the NasrinAI chat on movo.nasrinai.com): "why there still a fill background in plus icon? … as much as possible no borders, 0.25px is the max".

## Plus without fill

This supersedes the 2026-11-12 rule that only the Plus keeps its filled circle.

- Web and Android (`src/App.css`, last block): the dock centre `.quick-add-glyph`, the header add actions (`.round-button.accent`, `.header-add-action`, `.wallet-header-add`, `.transaction-header-add`), the chat header buttons (open site, history, new chat) and the composer's attach button have no background, ring or shadow. The glyph uses `--accent-ink`, the accent tuned for contrast on the current theme (the colour the other header icons already use). The Send button stays filled, as the composer's one primary action.
- iPhone app (`src/lib/nativeChrome.js`):
  - The native dock draws the centre Plus with no circle, in `--accent-ink`. `iconMarkup` omits the circle when `orb.fill` is empty.
  - No header action is marked `primary`, so `GlassChrome.swift` draws the Plus like the other icons. The Swift code is unchanged. This takes effect in the next iPhone build.

## Borders

- No edge at all on surfaces that already separate by fill:
  - the chat welcome card;
  - the sign-in note;
  - the composer (its 1px inset ring is removed; the soft drop shadow stays);
  - the dock (the 1px gradient rim drawn by a mask in `LiquidGlass.css` is hidden, on the dock and on its selection pill);
  - the header icons.
- Every other border in `.movo-app`, including buttons and `::before`/`::after`, is capped at `var(--hair)` (0.25px). An earlier global cap excluded buttons and was overridden by more specific 1px rules; this one is more specific and includes buttons.
- Browser difference, measured in headless Chromium: Chromium computes any non-zero border under 1px as 1px at every device scale, so a 0.25px border would show as a full 1px. Outside iOS WebKit (`@supports not (-webkit-touch-callout: none)`), the capped borders are made transparent instead. On iPhone Safari and the iOS app, WebKit draws them one device pixel wide, the finest line the screen can show.
- Kept, because they are functional or artwork rather than edges:
  - loading spinners;
  - the camera scan guides and shutter;
  - the friend-scanner frame;
  - streak-badge medal rims;
  - radio circles;
  - the category badge cut-out ring;
  - the live microphone state;
  - the keyboard focus ring.

## AI consent: "Could not save" after a slow first request

- Production evidence (read-only Supabase edge logs): the consent insert for the owner's account returned 201 at 14:09:20 UTC on 2026-12-14, a few minutes after the new production deployment went live. The dialog still showed "Could not save. Please try again." The app gives up on the request after 15 seconds; a slow first (cold) request can store the consent after that. Vercel runtime logs returned no entries for the period, so the request duration could not be confirmed.
- `components/NasrinAIChat.js` `accept()`: when the save request fails, the app asks the account whether consent is stored (`accountAIConsent(session)`, the existing read). It shows the error only if the account says no. Consent is still only ever recorded through the explicit **I understand** tap. No server, database or policy change.

## Data, security and rollback

- No database, migration, API, RLS or grant change. The consent check reuses the existing read (`GET /api/nasrinai/chat?consent=1`) and never records consent by itself.
- Rollback: revert this commit. The styling lives in one final block of `src/App.css`; the native change is two lines in `src/lib/nativeChrome.js`.
- Remaining release gates:
  - check the Vercel preview on a real iPhone;
  - promote to production;
  - make a new iPhone app build for the native bars.

## Validation

- `src/components/NasrinAIChat.test.js`:
  - a timed-out save that the account confirms closes the dialog without an error;
  - an unconfirmed save still shows the error.
- `src/lib/nativeChrome.test.js`:
  - the unfilled centre Plus markup has no circle and uses the ink colour;
  - no header action is primary.
- Visual check:
  - strict build served locally, Chromium at 430×932, dark and light, on Home, Wallet, Transactions, Menu, Quick add and the NasrinAI chat;
  - a computed-style probe found no border or spread ring above 0.25px on those screens, apart from the streak-badge medal rims.
- Full suite, typecheck and strict build are listed in the PR for its head.
- Not checked: a real iPhone and Android device; the iPhone app's native bars until the next app build.

## 2026-12-14 follow-up by Codex on #445

Two regression tests failed against 008a27a. A late account reply restored local consent after withdrawal, and a failed save initiated a second request after an account switch. NasrinAIChat now checks the chat epoch and a withdrawal counter before confirming a failed save and before recording the result. Failed reads leave the prompt available for retry. No API or database changes.

The global App.css rule hid the film loading indicator, the feature tour highlight and empty AI task boxes. These functional markers now retain their colour. Chromium confirmed the spinner and highlight were transparent before the fix and visible afterward, while ordinary borders stayed transparent. All 89 tests in NasrinAIChat, aiConsent, FeatureTour and nativeChrome passed. The updated PR still needs hosted checks and physical device validation. Revert the follow-up for the original confirmation and hairline behaviour.

The owner also requested that all local changes be committed to their PRs. AGENTS.md and CLAUDE.md now point to the commit, push and remote verification steps in docs/PR_WORKFLOW.md.

## 2026-12-14 rendered Plus checks by Codex

The combined phone build still showed a filled Wallet Add Transaction circle and receipt Plus. Wallet now identifies the Plus by icon instead of action order. App.css gives it and the receipt glyph transparent surfaces and the readable accent. NasrinAIChat uses the same accent for header and attachment controls. Labelled primary buttons and Send retain their fills.

The App, NasrinAIChat and TransactionSheet suites passed 120 tests, including the Wallet quick-action check. The combined candidate with #442 and #446 passed typecheck and strict compilation. Chromium at 430×932 in both themes verified transparent surfaces, no shadows, and matching accent colours on the dock, Wallet action, receipt picker and chat controls. The desktop rail remained available at 1280×900. No data or API changes. Revert this follow-up to restore the prior styling. Hosted checks remain pending.

## 2026-12-14 integration with #442 by Codex

Merged main 696613f into #445. The phone uses #442's transparent artwork and the wide NasrinAI rail keeps its original colour treatment. The header retains #445's unfilled action buttons. Removed the obsolete dock orb overrides in App.css and kept the native icon tests for both stroked and filled SVG shapes. All 148 App, nativeChrome and NasrinAIChat tests passed after resolving the conflicts. A combined candidate including #446 also passed 2,272 tests, a strict build and light/dark Chromium checks. No new data or permission changes. Reverting #445 preserves #442. Hosted checks remain pending.

## 2026-12-14 integration with #446 by Codex

All eight workflows and two Vercel checks passed for da3e5ce after the iPad launch retry. GitHub required three checks against current main. Merged dd8fc7f into #445, including the borderless sheet and the tested stale-prompt repair. The combined app source matches the 2,272-test local build byte for byte. No independent data or permission change. Fresh hosted CI pending. Revert the integration on this branch only if the base changes again.

## 2026-12-15 iPad Appearance navigation by Codex

In [job 152127053218](https://github.com/nasrinaiv0/movo/actions/runs/49412630731/job/152127053218), XCTest dispatched the Theme tap at 725 seconds. The App icon heading never appeared during the subsequent wait. The log could not distinguish a missed navigation from a missing picker.

MOVOAcceptance now checks for All themes or App icon before testing the picker. It permits one additional tap only if the Settings Theme button is still present and both destination controls are absent, with another check immediately before the tap. Separate failure screenshots identify navigation and picker failures. The test still requires a hittable App icon heading, the real Back controls and guest entitlement checks.

The source regression fails on the previous navigation logic and passes on the edited source. Hosted Python and iOS tests are pending. This change affects tests and documentation only. Revert this commit to restore the single tap and original failure reporting. No user data, permissions or release settings change.

# 2026-12-15 — Bottom bar labelled like the iPhone tab bar

## Change

- **Request.** The owner sent the iPhone tab bar as the reference: "this is how the bottom nav bar of movo [should look], but not the icons".
- **`src/App.js`.**
  - Each bottom-bar tab renders `<span class="nav-label" aria-hidden="true">` under its icon. The button keeps its `aria-label` and `title`.
  - Labels: Home, Wallet, Add (the centre Plus, still named Quick add for assistive technology), Transactions, Menu. All are existing strings, already translated in all 11 languages.
- **`src/App.css`** (final block).
  - Bar height 64px, with 4px padding and 56px tabs.
  - Icons are 25px. This overrides an earlier `!important` 29px rule.
  - Labels are 10.5px, weight 600, in the tab's colour (muted; the accent when active), and ellipsize inside the tab.
  - The resting capsule and the lens glide follow the new tab size automatically: the lens map is rebuilt on resize.
- **`CLAUDE.md`.** The dock convention now reads "labelled like the iPhone tab bar with MOVO's own icons".

## Data and security

- None. This is presentation only.

## Validation

- Full suite: 326 suites, 2,283 tests.
- `tsc --noEmit` and the strict build pass.
- Playwright (light and dark):
  - computed icon size 25×25, tab 79×56, bar 402×64;
  - screenshots during the glide and at rest.

## Rollback

- Revert the commit.

## Remaining gates

- Hosted CI and review.
- Production deploy after merge.
- Android shows the change after its next app build. The iPhone app keeps its native tab bar.

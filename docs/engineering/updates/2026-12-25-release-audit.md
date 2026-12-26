# Release audit, 25 December 2026

The owner asked for a fresh audit of the whole app before a live release on iPhone and Android. This records what was looked at, what was wrong and what was changed. It is not store approval.

## Faults fixed

- **Amounts and names that broke in the middle.** On a 320px screen with the largest text, "₱24,131.0 / 0" (transaction balances), the selected account's balance and "Plati / num" in the plans table. In German the converted amount read "58,00 PH / P". On an open fold, company names in the stock list broke letter by letter. All now stay in one piece.
- **Hard to read over the light winter scenery.** "MOVO · FRIENDS" measured 1.89:1 and the green header icons 2.14:1. Both are darker there. Home's header is unchanged.
- **Chat texts in English.** One of the opening suggestions and the six examples in the message field had no translations, and the suggestions ignored the ones that existed. All 11 languages now show them. The iPhone's native buttons compare with the translated text.
- **Help Center** drew Aries and the title far apart on wide panes. **Gemini and Sagittarius** had a grey sky in the light theme. An **opened fold** drew the galaxy mascot larger than its half allows.
- **iPhone privacy file** listed only the device ID. It now lists the nine kinds of data MOVO stores for a signed-in person, and `scripts/check-ios-release-readiness.cjs` checks them. Voice recordings are not listed because they are not kept. The App Store privacy label and Google Play's Data safety form are filled in by the owner and must match.

## Checked without a fault

- `npm audit --omit=dev`: no known vulnerabilities. No runtime errors on the live site in the last 24 hours.
- Supabase: every public table has row security, `anon` has no table rights, no always-true rules, no public file buckets. `movo_check_session()` can be called while signed out on purpose: it only rejects ended sessions.
- Android targets API 36, takes no backup of app data and asks only for billing, biometrics, internet, camera and microphone.
- Main script 611 KB compressed, under 1% more than `main`.
- Screens in six setups: phone light, phone German dark, desktop, tablet dark, open fold Arabic, 320px with the largest text. No sideways scrolling, unnamed buttons, nested buttons or script errors.

## Open, for the owner

- `MOVO_AI_REPORTS_ENABLED`, `MOVO_FRIEND_MESSAGE_REPORTS_ENABLED` and the moderation switches are off, so the app hides "Report". Both stores expect a way to report AI answers or messages from other people. `docs/store-compliance/MODERATION_OPERATIONS.md` lists what must be in place before they are turned on.
- Store evidence in `docs/app-store/submission-evidence.json` and `docs/store-compliance/evidence.json` covers build 1.0.20 only.
- Referral points on Android need two Google values and a new Play build.
- Nothing here was tried on a real phone, foldable or tablet.

## Rollback

Revert the pull request. No data, setting or database change is involved.

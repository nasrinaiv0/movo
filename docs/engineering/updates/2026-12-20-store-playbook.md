# MOVO store review using the App Store Compliance Playbook

20 December 2026 · Codex · [#507](https://github.com/nasrinaiv0/movo/pull/507) · MOVO [cf7a082](https://github.com/nasrinaiv0/movo/commit/cf7a082c414cac23f500d3440e028bf024f45a69)

**Delivery remains blocked.** [Build 1.0.19](https://github.com/nasrinaiv0/movo/actions/runs/50581332114) reached the MOVO evidence gate and stopped before sending the IPA. The code scanner did not cause that hold. No Apple rejection was received in this run.

## Local reference and verification

The owner requested a local install and a durable reference. Cloned [mjmirza/app-store-compliance at ad37ccf](https://github.com/mjmirza/app-store-compliance/tree/ad37ccff08d6aeb3d0eb7eeb8ab4e8145412eade) beside MOVO. Installed the Codex skill and guard in an isolated workspace profile and ran its installer and doctor checks. Both passed, including the synthetic blocked submission and ordinary command cases. The profile has no global hook activation. This documentation change updates `MEMORY.md`, this note and `docs/PR_PROGRESS.md`. No third-party code, metadata credentials, database changes, runtime authorization or production changes enter MOVO.

To reproduce from a clean MOVO source tree, inspect the pinned checkout and run the following with a trusted external Babel parser. Use an isolated export of the revision to avoid scanning build products. The metadata input is a separate Fastlane-style folder with the Apple and Android locale fields copied from [MOVO's draft](../../store-compliance/metadata.json).

```sh
bash ../app-store-compliance/agent-os/hooks/app-store-compliance-guard.sh "$PWD"
python3 ../app-store-compliance/scripts/metadata-audit.py "$LISTINGS"
python3 ../app-store-compliance/scripts/release-audit.py "$SOURCE_EXPORT" --metadata "$LISTINGS"
```

The guard reported “Rule pack. v2.5.7. Its 118 dated sources were verified between 2026-07-13 and 2026-12-04 (newest 16 days ago).” Two sources were over 60 days old. Treat its [patterns](https://github.com/mjmirza/app-store-compliance/blob/ad37ccff08d6aeb3d0eb7eeb8ab4e8145412eade/data/rejection-patterns.json) as review prompts. Check current [Apple guidelines](https://developer.apple.com/app-store/review/guidelines/) and [Play policies](https://play.google.com/about/developer-content-policy/) before decisions.

The combined audit stopped in the playbook's own validation on four past deadlines covering EU software liability, two Australian privacy items and Apple price equalization. Rerun with a reviewed update. The separate guard with Babel reported **0 critical, 15 high and 7 medium** across iOS, Android and web. Without the parser it had classified a URL-matching regular expression in `public/ocr/worker.min.js` as a localhost endpoint. Inspecting that expression and rerunning with the parser resolved the finding. No vendor file was changed. The separate draft metadata scan found one low-priority keyword issue. It did not access the live consoles.

## Findings to verify

The priorities below come from the scanner. Some are matches in tests or heuristics. They do not establish violations.

| Priority | Pattern and platform | Rule or topic | MOVO evidence and action |
| --- | --- | --- | --- |
| High | APPLE-EXPORT-COMPLIANCE-MISSING · iOS | Export compliance | Review the vault encryption and regions with the responsible reviewer. Leave the `Info.plist` answer open until classified. |
| High | APPLE-PRIVACY-NUTRITION-LABELS · iOS | 5.1.1 | The app manifest describes UserDefaults access. Reconcile the signed SDK manifests, actual data flows and App Store Connect answers. |
| High | APPLE-ACCOUNT-DELETION-WEAK · iOS | 5.1.1(v) | `src/App.js` invokes server erasure through `api/account/delete.js` and cleans local records. Test a disposable account, files and old sessions on a signed device. |
| High | BOTH-UNSAFE-DEEPLINK · iOS and Android, two flags | Data security | Review the custom scheme in `Info.plist` and `AndroidManifest.xml`. Verify approved callback hosts and PKCE on device. Evaluate verified HTTPS links with the domain owner. |
| High | IONIC-4.2-THIN-WRAPPER · iOS | 4.2 | Plugin count misses native secure storage, Watch support and offline finance. Demonstrate these features in review notes. |
| High | GOOGLE-ORG-REGISTRATION-REQUIRED · Play | Developer registration | Confirm account type and financial features in Play Console against the money organizer's actual functions. |
| High | GOOGLE-MISSING-PRIVACY-POLICY · Play | User Data | The draft declares the privacy URL and the app links it. Verify the public page and actual console entry. |
| High | GOOGLE-PAYMENTS-DONATION-LINK · Play | Payments | `src/lib/subscriptionAppFavicons.js` lists a Patreon domain for recognition. Check actual purchase routes independently. |
| High | ANDROID-RUNTIME-PERMISSIONS · Android | Permissions and APIs | The hit was an R8 smoke fixture. Exercise grant, denial and retry in the release app. |
| High | BOTH-PLACEHOLDER · both | App completeness | The match is a fixture email in `AuthPanel.test.js`. Verify production screens and listing screenshots. |
| High | BOTH-SUBSCRIPTION-HARD-CANCEL · both | Apple 3.1.2 and cancellation | The match cancels a friend request in `friendsApi.test.js`. Check the real store management links in `SubscriptionLinks`. |
| High | WEB-SESSION-STORAGE · web | Storage and privacy | The hit is in `scripts/i18n-extract.js`. Inspect actual browser sign-out and owner changes separately from native secure storage. |
| High | WEB-INDEXEDDB · web | Storage and privacy | Audit OCR caching in `public/ocr/worker.min.js` and separate financial stores for retention and owner isolation. |
| High | WEB-TRACKING-TECHNOLOGIES · web | Tracking and consent | The hit is in generated OCR code. Verify actual network traffic during offline receipt scans before classifying tracking. |
| Medium | APPLE-5.1.2-AI-NO-CONSENT-MODAL · iOS | 5.1.2(i) | `NasrinAIChat.js` has a separate consent dialog. Verify its provider list, revocation and data transfer timing. |
| Medium | APPLE-2.3-AGE-RATING-2026 · iOS | 2.3.6 | Confirm the age questionnaire and territory settings in App Store Connect. |
| Medium | APPLE-2.3-FUTURE-FUNCTIONALITY · iOS | 2.3.1 | Check localized claims in `src/i18n/catalog/plan-wallet-ui.js` against enabled features. |
| Medium | APPLE-ACCESSIBILITY-HAPTICS · Watch | Accessibility | Test feedback and VoiceOver in `MOVOWatchApp.swift` on hardware. |
| Medium | GOOGLE-PLAY-CHARGEBACK-LIABILITY · Play | Refund handling | Check applicability and notification coverage in `api/purchases/google-notifications.js` with test billing. |
| Medium | ANDROID-RESTORE-CREDENTIALS-REQUIRED · Android | Credential restoration | Confirm applicable dates and account transfer eligibility before changing native authentication. |
| Medium | GOOGLE-12-TESTER-RULE · Play | Closed testing | Check the developer account's actual eligibility in Play Console. |
| Low | APPLE-2.3-KEYWORD-FORMAT · iOS | Metadata | Review repeated budget, expense and spending terms in the draft keyword list. |

## Decisions still required

1. Complete the four [Apple rights and listing records](../../app-store/submission-evidence.json). Verify reviewer access to a working backend, in-use screenshots, payment terms, age and territory eligibility, privacy, export and deletion with the people responsible. Keep confidential originals offline.
2. Freeze the candidate, record the correct source fingerprint and ten real [store reviews](../../store-compliance/evidence.json), then verify all checks on clean main. This audit provides no review signatures or approvals.
3. Request a fresh owner-authorized delivery only after the checks pass. Verify Apple processing, signed-device behavior and the purchase lifecycle separately before submission.

To roll back the reference, revert this documentation change and retire the isolated local installation. No release controls depend on it.

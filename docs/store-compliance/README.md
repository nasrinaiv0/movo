# MOVO dual-store compliance P0–P4 — staging candidate

[Set up the owner or independent reviewer key and sign evidence on iPhone](IPHONE_REVIEW.md)

Baseline: a9688176401aef0fbb3495241f4e7201b0e86c57. The canonical app ID remains com.nasrinai.movo. HOLD: no store submission or signed approval. No production changes. The legal revision date is a proposed staging date, to be confirmed or updated at actual approved publication.

## Solo GitHub releases

Start with the [owner guide](OWNER_RELEASE.md). Both protected release environments allow only the main branch with administrator bypass disabled. Retain existing required reviewers and self-review prevention. The checks accept an environment with a main-only policy and no GitHub reviewer rule. Preserve existing pull request and strict CI rules. The merged main SHA must pass Phase 1, both PostgreSQL versions, iPhone and iPad, and Android.

For a signed download, keep the two reusable records in [build-records.json](build-records.json) current. For delivery and submission, use the signed review package for the exact candidate. The upload checks verify that evidence automatically. GitHub release jobs do not approve a store listing. Only supply redacted evidence for this public repository. Keep signing secrets in the applicable protected environment. The [Apple instructions](../app-store/GITHUB_IPA_RELEASE.md) cover the additional rights record and TestFlight setup.

## P0 — safety and legal
Correct canonical Terms sticker sync and Friends chat/card/avatar disclosures. Require counsel/owner review, actual locale reconciliation and renewed legal acceptance. Verify existing message report capability (currently flag-gated), block/report scope, harmful-content prevention including nonconsensual intimate imagery, moderation queue and response operations. Implement in-app AI response reporting and restricted-content prevention where absent; verify explicit third-party consent, provider retention, voice/receipt processing and revocation. No flag activation. Prove complete disposable-account deletion, including Friends, receipts, cloud/local, billing exceptions, retention, retries and backup lifecycle. No customer data.

Rights: MOVO name conflict remains pending. Confirm actual operator and trademark/asset/license evidence, single record per platform, exact bundled SDK/fonts/media notices. iOS original-only asset policy is a mitigation, not clearance; Android rights remain open. Verify commercial display/redistribution/caching/territory permissions for CoinBeacon, Binance market data fallback, Twelve Data, Frankfurter and ExchangeRate-API. If unlicensed, remove or disable affected features in reviewed candidate. No false endorsement or rights claim.

## P1 — metadata and declarations
metadata.json is draft English-US copy. Finance category, 18+ Terms, Apple age override, Google 18+ target audience separately from IARC calculated rating. Disclose messaging/UGC/AI accurately. Apple new Shared Location and Dating/Relationships descriptors due Jan 12 2027; verify rather than assuming. Confirm legal developer/copyright, actual store record, version/build, category, localization, support URLs, reviewer contacts and demo accounts, accessibility, export/encryption, EU trader status. Never commit credentials. Prepare actual signed-build phone/tablet/watch screenshots, icons, Play feature graphic, and device-specific dimensions. No prototype or unavailable-feature marketing. Confirm metadata with actual signed artifact.

Google financial declaration: other financial services (recordkeeping) candidate yes; rewards if enabled; manual portfolios and AI outputs require assessment of portfolio management/advice. Lending, banking, money movement, payments, credit facilitation, custody, trading, insurance and similar regulated services are proposed no only if implementation confirms no provision. Complete actual console questionnaire.

Privacy/Data Safety: map account email/name/ID; finances; purchases/referral/device integrity; Friends and AI messages/cards; avatars, receipts and artwork; voice; diagnostics/app interactions. Distinguish local-only vs sent, linked vs not, collection/sharing, mandatory/optional, purposes, tracking, retention and deletion by each store's definitions. Review Supabase/auth, Apple/Google billing and device integrity, AI and market providers, all SDKs, actual network traces and final manifests. Do not declare no data collected or no sharing without verification. Confirm privacy URL and deletion URL accessibility.

## P2 — signed acceptance
Physical iPhone, iPad, Android phone/tablet/foldable, Apple Watch and Wear OS pairing/handoff; signed archives, correct signing identities, build/version code, 64-bit/16 KB binary validation including Wear, final merged manifest, R8 and accessibility. Current Apple Xcode/SDK 26+; SDK 27 April 2027. Android target 36, Wear at least 35. Verify purchase/restore, account binding, duplicate callbacks, pending/deferred, grace, expiry, refund, revoke, renewal, cross-device, trial/price/terms, correct subscription product IDs, reward exclusions, cancellation and account deletion. No actual store purchases or signing credentials used by this candidate.

## P3 — territories
All territories remain HOLD until actual per-country review. Philippines DPA/NPC/BSP/SEC; EU GDPR/DSA trader and AI Act applicability; UK GDPR/FCA; US state privacy and subscriptions; Canada federal/provincial privacy; Australia privacy/consumer; Brazil LGPD; Japan APPI; Korea PIPA/subscription consent; Singapore PDPA; India DPDP and financial scope; mainland China AI/security and local distribution; other territories individually. Review legal basis, data transfers, consumer rights, financial scope, sanctions/export, local age, language/tax and availability. No blanket worldwide compliance assertion.

## P4 — store evidence and engineering review
Run node --test scripts/check-store-compliance.test.cjs and node scripts/check-store-compliance.cjs --lint. Run --fingerprint on clean committed checkout. Register the actual fingerprint in evidence.json only when obtaining genuine human reviews; review records require nonempty redacted evidence and matching SHA-256. All 18 items pending. The upload stage is pre-upload configuration and legal review; submission adds per-platform signed and store purchase lifecycle evidence. Existing Apple rights gate remains. The gate verifies structure and integrity, not truth or store approval; manual console actions still need owner authorization. Existing release workflows remain protected/manual/tag-triggered; do not dispatch or tag. No new feature enablement.

Independent Claude/Codex reviewer: inspect exact source diff and source fingerprint, canonical legal regeneration, localization, eligibility re-ack, Friends/AI safety and data disclosure, account erasure, provider contracts, release scripts and all original CI and financial regressions. Review actual signed screenshots, accessible responsive UI, compact padding/typography, reduced motion and privacy controls, without duplicate financial/auth architecture. Report unresolved findings, document before changes, do not self-approve or merge.

Policy references checked 2026-11-28:
- https://developer.apple.com/app-store/review/guidelines/
- https://developer.apple.com/app-store/app-privacy-details/
- https://developer.apple.com/news/upcoming-requirements/
- https://developer.apple.com/help/app-store-connect/release-notes/
- https://support.google.com/googleplay/android-developer/answer/13849271
- https://support.google.com/googleplay/android-developer/answer/10144311
- https://support.google.com/googleplay/android-developer/answer/11926878
- https://support.google.com/googleplay/android-developer/answer/17492799
Recheck live policy and actual console questions before submission.

## AI reporting and consent, December 17

See the [provider and privacy review](PROVIDER_AND_PRIVACY_REVIEW.md), [moderation operations](MODERATION_OPERATIONS.md) and [canonical migration](../../supabase/migrations/20261217164638_movo_ai_reporting_moderation.sql). The migration supersedes the temporary draft used for earlier rehearsals. It is pending approval. Never apply both versions. The finance workflow tests the repository migrations with PostgreSQL 17 and 18, retaining the SQL, checksum and tested revision for PR review.

Keep MOVO_AI_REPORTS_ENABLED inactive until the database, MFA moderator access, retention policy, abuse handling and native user experience have been independently verified. A missing reporting RPC blocks delivery of a reportable turn. Existing history stays unverified. Human language review, adversarial testing and signed-device acceptance remain outstanding. The visual workflow uses synthetic loopback data.

## Current signing policy
All regular and seasonal signed build paths must require the existing upload gate. The gate verifies a detached Ed25519 signature over the exact evidence.json bytes. Use the protected MOVO_OWNER_REVIEW_PUBLIC_KEY for schema 2 or MOVO_COMPLIANCE_REVIEW_PUBLIC_KEY for independent schema 1. This includes any separately configured Codemagic environment. The designated signer controls the private key outside GitHub and signs only after genuine review. Store the base64 signature in docs/store-compliance/evidence/manifest.sig. Do not generate or install a production key in this PR. The attestation authenticates the manifest signer, not the truth of each human review; retain separate qualified evidence. The evidence registry remains pending. The proposed referral disclosures are conditional, not activation or approved legal text. Reconcile legacy rewards language and final revision date with the separate referral implementation before publication. Require independent Claude source and actual native/browser artifact review. No merge, production activation, paid provisioning, signed build or publication.

Rechecked official Apple App Review Guidelines and Google Play AI-generated content and financial declaration policies on 2026-12-01. See REFERRAL_2_REVIEW.md. Proposed canonical legal revision r2 requires renewed acknowledgement; final publication date and text remain subject to qualified approval. Escalation is a candidate workflow improvement, not approval of maximum retention or service levels.

## Store check update · 2026-12-17

See the [test results and owner action register](../engineering/updates/2026-12-17-store-checks.md). The proposed Play signing path checks the main-only GitHub environment with administrator bypass disabled, association with a merged PR, strict required checks and all four exact-main workflows. It repeats these checks before creating the signing file. A solo developer can use a reviewer-free Play environment with a branch restriction and fresh, signed Play history for an eligible manual dispatch. This does not remove the store evidence requirement. Apple accepts the same owner signature after its separate rights checks. Do not use the new support URL in either console until a public GET returns the dedicated page.

## 2026-12-18 consolidation

[Updated source, environment and test evidence](../engineering/updates/2026-12-18-release-stabilization.md) supersedes the earlier missing Apple environment finding. Both store submissions remain on hold. An automatic Android number does not satisfy signing gates. Before enabling AI reporting, verify all seven missing hosted objects, the consent and erasure contracts, staffed moderation, retention, withdrawal and provider disclosures. Require authenticated cross-account, refund and restoration evidence before approval. Retain the existing legal identity, name clearance, licensing, privacy and regional checks.

# MOVO final database hardening — 2026-12-01 (pre-commit)
Base: `1013c2af22f21605b7957fcea3b2c791d63fa47c`. Owner requested separate PR; no production migration/history writes, payouts, publish, merge, credentials or paid resources. Prior acceptance archive SHA-256: `5593712e21dc919b2e18b61b4eb49471e1bf371c7c1f674e225580141a43ced3`; CRC checked in isolated Python container. Prior verified 14 timestamp corrections and 3 validated constraints; 54 remote entries vs 55 local, 17 local unmatched and 16 remote unmatched before this candidate. Live read-only catalog and migration comparisons performed again. No raw customer data copied.

## History disposition (all 17 unmatched repository versions)
No history rows altered this turn. For each alias, keep recorded SQL and metadata. Never rerun historical SQL on production. Six pairs below compare exactly after only CRLF/outer whitespace and removing two known transaction-local timeout lines; review before repair. Ten other historical situations remain unproven, plus the two absent SQL records. Do not fabricate applied rows.
| Repo version | Remote version | Evidence / disposition |
|---|---|---|
|20261028000100|20261027173339|Formatting plus remote DROP POLICY statements; semantic replay pending|
|20261028000200|20261027173359|Index line wrapping/comments; parser/catalog equivalence pending|
|20261105110000|20261105031952|Formatting/index whitespace and comments; parser/catalog equivalence pending|
|20261105120000|20261105032005|Function body formatting/delimiter and index differences; parser/catalog equivalence pending|
|20261110041806|20261110125155|Only transaction-local lock 5s/statement 30s settings; exact remaining text|
|20261110050000|20261110125158|Only transaction-local lock 5s/statement 30s settings; exact remaining text|
|20261111133100|20261123233000|Recorded statements NULL; erasure objects/policies exist; full equivalence pending|
|20261111133200|20261123233100|Recorded statements NULL; retention replay pending|
|20261123131500|20261128021833|Only transaction-local lock 5s/statement 60s settings; exact remaining text|
|20261123170000|20261128021849|Only transaction-local lock 5s/statement 60s settings; exact remaining text|
|20261124030000|20261128021903|Only transaction-local lock 5s/statement 60s settings; exact remaining text|
|20261127114611|20261128022003|Only transaction-local lock 5s/statement 60s settings; exact remaining text|
|20261103020000|none by name|Live trigger function, owner policies and RLS exist; complete index/trigger equivalence pending|
|20261105090000|none by name|Live allocations/events and reversal RPC exist; full historical replay pending|
|20261105152530|20261106125237|Remote store migration lacks two automation search_path changes; live catalog still includes public; forward migration restores narrow path|
|20261108230330|none by name|Live manual grants table and plan-status RPC exist; full historical replay pending|
|20261109153000|none by name|Live referral claim/ledger/challenge functions exist; later plan rewards supersede parts; no replay|
Remote-only extras (other 12 are alias rows above):
- 20261101174508: historical permissive authenticated SELECT storage.objects WHERE bucket_id='premium-stickers'; live restrictive paid and anonymous policies verified. Forward policy retains paid-only behavior explicitly.
- 20261106125237: store entitlement alternate above, do not replay.
- 20261109034822: exact historical SQL `begin; grant select (id, email_confirmed_at, phone_confirmed_at, created_at, last_sign_in_at) on auth.users to service_role; commit;` (comment omitted). Live allowed columns confirmed; encrypted_password and raw_user_meta_data denied. Forward migration restores column-only grant without broadening.
- 20261201124128: validation migration exact SQL synchronized from prior archive; run after staged prerequisites in finance harness; existing live constraints already validated.

## Source inspection of all 18 authenticated SECURITY DEFINER RPCs
All live functions reference auth.uid(), have explicit search_path, deny anon; public schema CREATE denied to anon/authenticated/service_role. These are observations, not independent authorization proof. Keep client entrypoints intact.
| RPC | Ownership boundary reviewed | Existing/added isolated coverage |
|---|---|---|
|allocate_goal_funds|account and goal owner; tx owner|security_definer_tenant_isolation|
|allocate_plan_funds|account owner and owner reservations|security_definer_tenant_isolation|
|apply_movo_sync_operation|JWT owner, payload identity, account/schedule checks, CAS|hybrid_sync_operations|
|claim_movo_trial|verified auth user, own plan lock, own grant|first_time_trial + database_final_hardening|
|create_loan_atomic|expected UID, verified account, owner accounts, idempotency|atomic_loan_disbursement + concurrency|
|delete_transaction_with_reversals|owner row lock and scoped dependent records|security_definer_tenant_isolation|
|ensure_bill_occurrences|owner active bill loop|security_definer_tenant_isolation|
|movo_account_erasure_pending|own auth existence and request only|database_final_hardening, account_erasure_retention|
|movo_import_friend_transaction|JWT/expected user, membership, recipient consent, account mapping|friend_transaction_import + concurrency|
|movo_plan_status|service role or exact JWT UID|plan_access + database_final_hardening|
|record_bill_payment|owner occurrence, account, transaction, idempotency|security_definer_tenant_isolation|
|record_loan_event|owner loan/account/transaction|security_definer_tenant_isolation|
|record_receivable_event|owner receivable/account/transaction|security_definer_tenant_isolation|
|release_goal_allocation|owner active allocation|security_definer_tenant_isolation|
|release_plan_funding_allocation|owner active allocation|security_definer_tenant_isolation|
|restore_transaction_links|owner restored row and scoped reversed links|security_definer_tenant_isolation|
|reverse_allocation_event|owner event and allocation|security_definer_tenant_isolation|
|update_bill_occurrence|owner row lock|security_definer_tenant_isolation|

Additional confirmed gap: active four-argument plan redemption has no account-erasure check after acquiring points lock; withdrawal and code claim do. Add explicit guard under existing shared lock, preserve service-only privilege and trial->points lock order, reject even replay during erasure. Add isolated test for positive funded balance and no debit, and two-session race vs erasure. Existing concurrency tests remain. Trial/other erasure lifecycle review is not complete. Validate automation path and storage policy in full harness; do not apply candidate to live DB.

## Auth warning and acceptance
Leaked-password protection remains disabled (managed Auth setting, not SQL). No connector action for Auth config; owner should review plan eligibility and enable in Supabase Auth configuration, verify with synthetic password rejection in isolated project and re-run advisor. No production config change. Do not substitute local password blocklists or disable OTP/OAuth. See https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection .
Existing 35 deny-by-default RLS informational entries, 18 privileged RPC warnings, 3 unindexed FK and 30 unused-index findings need follow-up; do not blanket revoke/drop. 64/64 live public tables had RLS. No native/UI edits: actual UI acceptance remains required by applicable release gates. No local PG binary, Docker, Supabase CLI or direct git network in sandbox; migration file version for new SQL assigned explicitly after synchronized version. Isolated PostgreSQL execution delegated to existing PG17.11/18 finance and referral CI jobs. Full isolated historical replay and exact-head tests are outstanding until actual successful jobs/artifacts, not inferred. All release gates remain in place.

## Claude review (independent, no self-approval)
Read this update and the previous acceptance package. Independently compare 17 source/history entries and 16 remote unmatched rows, prove catalog equivalence on two disposable replays, preserve historical SQL and metadata; never mark NULL entries applied merely by existence. Review all 18 owner checks including secondary IDs, stale claims, malformed input and dynamic SQL. Test authorized controls and negative cases, especially referral plan/erasure race, owner MFA, QR ciphertext validation and retention, and restore behavior. Check managed Auth password warning, exact-head CI and evidence. Report APPROVE or REQUEST CHANGES with severity/reproduction; no merge, payout, production changes or publish. If UI optimization is needed, keep responsive spacing, button states, keyboard navigation, reduced motion, accessibility and existing app architecture; no UI changes in this database PR.

## Follow-up acceptance — 2026-12-01

## 2026-12-01 — PR #366 exact-head CI remediation (before commit)

Head 9848865d54907f7540e41aaa7f42a2b8d3580716: PG17.11 and PG18 finance tests passed including 18-RPC inventory and erasure guard; IAP and Cloud Run passed. Referral job 142659549304 failed at malformed single-dollar DO delimiter in post-race invariant; both competing requests completed before assertion. Correct to named paired dollar tags, retain all assertions. Phase 1 job 142659548933 failed new critical cross-spawn GHSA-ghv9-86vm-4v8m (artifact 15491040330 verified ZIP; installed 7.0.6, upstream fixed 7.1.0). Registry unreachable from current sandbox; no fabricated integrity or advisory allowlist. iOS job 142659549759 failed Appearance action missing; same Swift/nativeChrome blobs previously passed #365, so inspect actual artifacts and diagnose, do not weaken assertion. Independent reviews empty. Fresh exact-head CI required; no production changes, payouts, merge or publish.


## 2026-12-02 — PR #366 native navigation and registry candidate (before commit)

At f53cbf41b2e3585b606c5090917de22fceb97cad, referral run 46669244505 passed actual two-session redemption/erasure, one-time code and withdrawal contests; both finance matrices, IAP and container passed. Phase 1 still fails cross-spawn GHSA-ghv9-86vm-4v8m; iOS canceled and logs expired. Prior iPad video artifact 15492519955 (CRC verified) shows blank Menu at 61s and Home at 70s after Settings tap; source confirms native replacement CSS omitted tablet side-nav. Hide mirrored side rail only after native activation; label native events, reject obsolete positional/current-target mismatch, use explicit native Settings identifier after asserting actual Menu content, preserve all guest/consent/Appearance/Back/Platinum/no-Log assertions. Add focused native bridge regression. No proof of native resolution until real CI. Add read-only registry candidate workflow in scratch directory using official npm metadata, downloaded tarball SHA-512, minimal lock diff, npm ci and unchanged advisory gate; no hash invented and no candidate integrated before artifact review. Three further historical aliases (20261028000200, 20261105110000, 20261105120000) match token streams ignoring comments/formatting and procedural delimiters; initial foundation differs in DROP POLICY and quoting. Full historical equivalence still pending; no history changes. No payout, production write, merge or publish. Independent review pending.


## 2026-12-02 — PR #366 registry follow-up (before commit)

Candidate run 46704747238 job 142847662632 verified official cross-spawn 7.1.0 tarball SHA-512, npm lockfile minimal diff and npm ci; cross-spawn absent in resulting audit. The unchanged advisory gate then failed newly reported glob GHSA-qxr8-q827-836c. Current exact-head audit artifact 15516758892 CRC verified: only rimraf@6.1.4 nested glob 14.0.3 affected; legacy glob 7.x untouched. Official patched glob 14.0.6 is inside rimraf's existing ^14.0.3 range. Generate both patches with registry tarball checks, exact two-path lock diff, production audit and unchanged advisory gate. Retain diagnostic artifacts even if the gate fails, record explicit acceptance status; no candidate integrated unless provenance and integrity validated. No security baseline exceptions. Native and remaining historical replay pending; no production changes, payout, merge or publish.


## 2026-12-02 — PR #366 differential migration acceptance and registry parser correction (before commit)

Registry run 46705579845 job 142850673570 failed npm install before lock generation with null-property override error; npm pkg set dot-path parsing cannot safely encode version-qualified rimraf@6.1.4 key. Write exact JSON object and verify minimal two-path lock change. Prior cross-spawn candidate independently reached npm ci and excluded cross-spawn advisory; glob remains until fresh candidate accepted. Add 13 read-only historical DDL fixtures (11 source aliases plus two remote-only entries) with exact SQL SHA-256 and original repository blob IDs; no customer rows, no credentials, no live restore. Reuse existing PG17.11/18 disposable harness after snapshot rollback verification; compare full schema-only dumps from repository and substituted histories in the same staged order, retain grants, routine bodies, literals, constraints, indexes, policies and triggers, then run owner isolation, redemption and 18-RPC inventory assertions on alternate database too. Five local lexer tests passed; source and tests transferred byte-identically (Git blobs cc965e63d1228199b809ce4819fc33286cdb4df6 and 679146cf96f0d1c7c2d51208c39839806229a692). Six source migrations lack recorded SQL provenance (four unmatched and two NULL statements); they are not claimed reconciled, nor are real historical execution order or customer-data equivalence. No historical repair or live DDL. Native iPad acceptance remains mandatory. No payout, merge, publish, or production change; independent review pending.


## 2026-12-02 — PR #366 exact-head failures and targeted correction (before commit)

At 53381a2, registry job 142857854896 stopped on six changed lock paths (cross-spawn, rimraf/glob, its minimatch, brace-expansion, balanced-match and @isaacs/nonrecursive-glob-match). Limit permitted changes to this observed dev-only closure; verify every surviving changed dependency's registry metadata and downloaded tarball, preserve required pins and unchanged audit gates. Finance run 46707574969 failed both PG matrices with CHECK parentheses differences: one schema was restored from a pg_dump, the other freshly replayed. Compare two fresh disposable replays using a third generated CI-local database, dropped in finally; retain full schema comparison (no constraint filtering) and original snapshot rollback/owner regression. This tests the round-trip explanation rather than assuming equivalence. No live DDL, payout activation, production deployment, merge, publication or advisory exception. Independent review remains required.


## 2026-12-02 — PR #366 local reference replay guard (before commit)

Static review of 76d505e found the fresh-reference replay calls the existing SQL helper, whose generated database allowlist previously contained only the baseline and rollback names. Allow exactly the deterministic rollback-name plus `_reference` (not arbitrary names or hosts); preserve all existing CI service, loopback, snapshot and restore guards. No production operations or release action.


## 2026-12-02 — PR #366 verified registry candidate integration (before commit)

Accepted artifact 15519822129, run 46708376132, candidate head 76d505e. ZIP SHA-256 0f383a94a6f6b40df59ffa54aa5d839dc2e0ebd214d0989fec5fc3921ad60bed; Python CRC and all three provenance file digests verified. Input package blobs unchanged at dbe3055. Candidate npm ci and unchanged advisory regression gate PASS (exit 0), production audit PASS (exit 0), no cross-spawn/glob advisory remains. Eight existing high development findings remain under the existing baseline; no claim of zero overall vulnerabilities. Exact package.json blob fb25bd8fefd25b632660f0e0507a5a6a16fda713 and package-lock.json blob c3d1e63f15e5eff449793bcd68f88727ec8abf36 match downloaded candidate byte-for-byte. Six registry-verified dev-only entries: cross-spawn 7.1.0, scoped rimraf/glob 14.0.6, minimatch 11.0.10, brace-expansion 5.1.2, balanced-match 4.0.4 (integrity only), @isaacs/nonrecursive-glob-match 1.1.0. Preserve original gate and rerun all exact-head checks. Historical replay and native acceptance remain mandatory. Live catalog read-only sampled 26 expected objects (nine tables RLS-enabled, 17 indexes); retired redemption overload denies anon/authenticated/service_role, current overload service-only. Missing SQL provenance remains unresolved; do not repair history. No production writes, payouts, merge or publish; Claude review still pending.


## 2026-12-03 — Reconcile with main after #368

- `main` now carries #368's complete development-tool override set (cross-spawn 7.1.2, glob 14.0.7 and the others), regenerated with npm 11.19.1. This branch's earlier cross-spawn 7.1.0 / glob 14.0.6 patch is superseded, so `package.json` and `package-lock.json` are taken from `main` unchanged.
- The one-off "cross-spawn registry candidate" workflow and `scripts/security/prepare-cross-spawn-candidate.py` are removed. They only built evidence for that superseded 7.1.0 lockfile and asserted the old override set, which no longer matches. The dependency advisory regression gate in Phase 1 CI is unchanged and still runs on every PR.
- Production already has this PR's three migrations (20261201124128, 20261201130000, 20261201130001), recorded under the same versions. This merge brings the repository in line with production.

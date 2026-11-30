# MOVO rewards codes

A verified account can open Profile → Refer MOVO → Rewards code on web or Android while the campaign feature is enabled. The form accepts a free campaign code and updates the shared referral points balance with the server's result. A campaign can give 1–750 points per account, with a total claim limit and optional expiry. Accounts of any age can claim, including active store subscribers. Existing eligibility still applies when spending points on a plan. The native iOS form follows the existing platform restriction on direct point redemption.

## Implementation

- The referral status endpoint advertises the form only when the existing rewards switch and the new server-side `MOVO_REWARD_CODES_ENABLED` switch are both on.
- The claim endpoint validates the signed-in account and sends only a SHA-256 digest and the server-verified owner ID to PostgreSQL. Credits, campaign limits and dates come from the database.
- A claim is unique per campaign and account. The transaction takes the same account lock as spending, then locks the campaign before consuming a slot. Account deletion removes the account-linked claim and rate-limit records. The already-consumed campaign slot remains counted.
- The request handler is available on the existing Vercel and portable Node transports. Terms and privacy disclosures are shared by the in-app and public legal pages.

## Issue a code for an approved test campaign

After applying `20261130140000_movo_referral_reward_codes.sql` to a disposable or authorized staging database, generate a free code using a cryptographically secure source. Run this locally and keep the clear code in approved operator custody.

```python
from base64 import b32encode
from hashlib import sha256
from secrets import token_bytes

code = "MOVO-" + b32encode(token_bytes(10)).decode("ascii")
digest = sha256(code.encode("ascii")).hexdigest()
print(code, digest)
```

Through the authorized database operator, insert the digest, points, maximum claims and optional expiry into `public.movo_reward_codes`. Share the clear code only with the intended audience. The trade-off with a shared campaign code is easy distribution and a configurable total cap, with no individual recipient binding. Disable a campaign through its `enabled` field. Turning off the feature switch stops new claims while preserving previously credited points. Verify the updated legal effective date against the actual release date before enabling in production.

## Validation and review

- Node 26 TypeScript, strict application compile, offline shell generation and the existing transport tests passed. The full suite passed with 287 suites and 1,936 tests, followed by 50 focused tests after shortening the code's display format without reducing entropy.
- Disposable PostgreSQL 17 verified expired and exhausted codes, retries, an older account, unauthenticated database privileges, rate limits, shared balance spending and account deletion. Parallel requests from two database sessions confirmed that the same account cannot earn twice and two users cannot claim the last campaign slot.
- Chromium rendered the actual referral sheet with fictional API responses at 320, 390 and 430 px. Keyboard submission, readable feedback and the resulting balance were checked.
- Independent Claude review should verify account isolation, concurrency and campaign budget retention. Review the compact form at 320 and 390 px, touch targets, padding, fonts, button states, responsiveness, RTL layouts and reduced motion on installed Android and native iOS. Confirm App Store and Google Play policy treatment before broad rollout.

Local validation uses synthetic data. Hosted checks, installed device verification and the independent review are pending. Production configuration, campaign issuance and store publication require separate approval.

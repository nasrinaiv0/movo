# Referral points on for iPhone, and the test that stopped the deploy

Date: 2026-12-24. Owner request: "qr referral must be live now", followed by the Apple Team ID.

## What happened

- `APPLE_TEAM_ID` was added and `MOVO_REFERRAL_POINTS_ENABLED` was set to `true`, both for production only.
- The redeploy of `d5608321` that should have picked them up failed in its build: 3,358 tests passed and one failed. The site stayed on the previous version.
- Vercel runs the whole test suite with the production settings present. `the server verifier refuses web tokens and unsigned client declarations` expected `attestation_not_configured`, which is only true while no Team ID is set. With one set, the verifier went on and refused the made-up key instead (`invalid_ios_key`), as it should.

## Change

Only `src/lib/referrals.test.js`. The test now clears the three settings it depends on and puts them back afterwards. It also covers what it could not see before: with a Team ID set, a made-up key and a malformed statement are refused. No application or server code changes.

## Checks

- Reproduced with the setting present, then passed both with and without it (see the pull request for the counts).
- An unreadable statement of full length is refused by Apple's verification library. That was checked in Node 26 directly, because this repository's Jest version cannot load the library.

## Status of referral points

- iPhone: on once this is deployed. An invited friend needs iPhone build 28 (23 December) or later.
- Android: still off for new points. It needs the Google Play app-signing certificate, the Google Cloud project number and a new Google Play build. Until then the friend's referral stays waiting; nothing is lost.
- Not yet proven with a real iPhone.

## Rollback

Set `MOVO_REFERRAL_POINTS_ENABLED` to `false` in production and redeploy. Points already earned stay.

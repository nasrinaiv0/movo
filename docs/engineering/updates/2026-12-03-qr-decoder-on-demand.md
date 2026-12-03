# 2026-12-03 — Load the QR decoder on demand

## Why
The production build put jsQR (about 127 KB before compression) in the main bundle that every launch downloads and parses, although it is only used when someone scans a friend QR code with the camera, chooses a QR photo, or uploads a payment QR for a referral withdrawal.

## Change
- New `src/lib/qrDecoder.js`: `loadQrDecoder()` imports `jsqr` on first use and reuses that load; a failed load is not cached, so the next attempt retries.
- `FriendQrScanner` starts loading the decoder when the scanner opens. Camera frames are skipped until it is ready; a chosen photo waits for it.
- `readPaymentQr` (referral withdrawal) validates the file type and size first, then loads the decoder.
- No change to what is decoded, the validation rules or where images go (they still stay on the device).

## Measurement (CRA production build of main at 1ba0de8/effe9ce, gzip sizes from the build report)
| | Before | After |
|---|---|---|
| `main.*.js` | 521.73 kB | 475.38 kB |

The decoder now ships as its own chunk, fetched only when a QR is read.

## Checks
- `src/lib/qrDecoder.test.js` (new) and `src/components/FriendQrScanner.test.js` pass.
- `npx tsc --noEmit` and `CI=true npx react-scripts build` pass.
- Not yet checked on a device: scanning a friend QR with the camera on iPhone and Android (CI native builds cover install and launch only).

## Not changed
- `qrcode.react` (about 25 KB) stays in the main bundle: lazy-loading it would change three test files that read the QR SVG synchronously, for a small gain.
- Supabase realtime (about 59 KB) is unused, but `@supabase/supabase-js` creates it inside `createClient`; removing it needs a different client setup and is left for a separate change.

## Follow-up: referral visual acceptance harness
`MOVO referral v2 visual acceptance` failed on f3f627b3: after an invalid payment QR upload it never showed "Could not read a supported payment QR." The QA fixture (`scripts/ui-qa/build.cjs`) bundles one `qa.js`, and its test server answers every path with that file, so the new decoder chunk request received `qa.js` again, which re-ran the app and reset the sheet. The fixture build now uses `LimitChunkCountPlugin({ maxChunks: 1 })`, so the decoder stays inside `qa.js` there. The server's path allowlist is unchanged. Production builds still split the decoder into its own chunk, which Vercel and the native apps serve like the existing lazy screens.

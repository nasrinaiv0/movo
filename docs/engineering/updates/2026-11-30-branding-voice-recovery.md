# App Branding readiness and short voice dictation

## Findings

- The production deployment points to `f1683240d08164a745cb5ec448a55b65cc446fbc`. Vercel environment metadata contains no `MOVO_BRANDING_ENABLED`, and a read-only check of the MOVO Supabase project returned no `movo-release-branding` bucket. The owner API refuses to proceed without configuration. The old UI showed an unusable file picker and presented unavailable history as an empty history.
- An explicit Stop could discard a final recording shorter than 600 ms. The clip builder used the recorder-wide type and assumed WebM when that type was blank, even when the encoded chunk identified as MP4. The NasrinAI transcription service can report silence as HTTP 422 `empty_transcription`. MOVO previously sent that response into the provider fallback path.

## Changes and validation

- The owner module shows setup, private storage, temporary failure, and loading states, and only shows upload and history after a valid response. The existing owner allowlist, AAL2 verification, server switch and private bucket checks still govern every owner request.
- Explicit Stop forwards a sufficiently sized final clip even if the meter misses short speech. The encoded chunk takes priority for MIME selection and an explicit no-speech response drains the segment without a second provider call. MOVO still requires consent and an active plan. The result stays editable in the composer. No account data, audio retention, store publication or provider-disclosure behavior changed.
- The original code failed the new short clip, MP4 metadata, no-speech response and startup-state regressions. Local Node 26 passed 287 app suites / 1,933 tests, six branding contract tests, TypeScript and the strict production build. The focused set and branding contracts also passed in a disposable Vercel Sandbox. Chromium verified owner setup → missing storage → usable upload at 320, 390, 768 and 1,280 px. It encoded a short fictional spoken sample with real `getUserMedia` and `MediaRecorder` and rendered the simulated transcript in the unsent composer.

## Activation and independent review

- Production enablement requires explicit release approval. Provision the service-only, private `movo-release-branding` bucket with a 2.5 MB limit and `image/png` MIME restriction. Follow `supabase/branding/restrict-storage.sql`, verify that anonymous and authenticated sessions cannot access the bucket, and verify owner AAL2 authorization. Then set `MOVO_BRANDING_ENABLED=true` on the appropriate Vercel deployment and verify the freshly deployed owner view. Keep build dispatch independent until its signing and release prerequisites have passed.
- On an authorized preview or release, use a verified paid test account with consent. In iPhone Safari, say a short phrase, tap Stop and verify it appears as editable text. Repeat in continuous mode with a quiet phrase and a pause, then test silence followed by speech without restarting. Check installed iOS and Android independently. Review the microphone permission and confirm leaving chat releases the active track.
- The independent Claude Opus 5.5 review request returned HTTP 403 because the connected plan excludes this model. Review remains pending. Inspect capture and Stop lifecycle, MIME selection, silence and spending guards, owner/MFA checks, and storage readiness. Review mobile spacing, typography, button hierarchy, keyboard focus, reduced motion and responsive layout at 320–1,280 px. Verify the actual head against the CI and device evidence before release approval.

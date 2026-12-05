# MOVO Shadow Edition — advisory reproduction and exact provenance pin

Prior exact head: 94d4b3dec16276d15f03f0870783a3df90cad3ea.

## Changes
Pin the SHA-256 of the original staged asset-provenance.json (85 files), not just the eight master PNG hashes. Reject rewritten, malformed or empty manifests before resolving image paths. The pin is a reviewed checksum, not a digital signature. The exact original staged manifest is required; independently regenerating with a different encoder may yield different bytes and must not silently update the pin. Add regression tests and retain the existing native and dependency security gates.

## Independent sandbox evidence
Restricted Vercel sandbox `sbx_1uKEpAfJ1ExZNbQJ7LK6bkpVqJjJ` cloned the exact prior head. Node v24.23.0/npm 11.21.3 (not the required release CI runtime), lockfile-only registry audit reproduced 44 affected dependencies (36 moderate, 8 high). The new direct advisory is GHSA-c6wh-w8c3-cv3g, Glob <=14.0.5, affecting dev-only node_modules/glob@7.2.3; the already-pinned nested rimraf Glob is 14.0.7. Legacy Jest, rimraf, Workbox, fork-ts-checker and test-exclude consume 7.x. Isolated installation of 14.0.7 proved the CommonJS module is no longer callable (legacy callback probe fails with "g is not a function"). Do not force the major override or modify the security baseline. A separately reviewed compatibility migration is required. Native icon contracts 6/6 and advisory gate unit tests 15/15 passed in that sandbox; full app/native and exact Node 26 acceptance remain outstanding. Sandbox stopped at its configured timeout.

## Outstanding
Exact PNGs remain in the verified attachment staging runtime, not GitHub. No authorized direct file transfer mechanism is available in this session. No dependency lock changes, no release bypass, no merge/publication or production modification. Full artwork integration, responsive running app, native launchers, Vercel preview and independent Claude review still block release.

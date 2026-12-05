# MOVO Shadow Edition — exact archive staging checkpoint

Prior head: e30a5f55fc0b39d54081b20c5098d1992c4220f9. Original archive SHA-256: 985204df4c518fb926a9bd9d253c64202fd325c59ea448d1011cb3dc532a1dec.

## Evidence
- Isolated attachment runtime verified ZIP CRCs, all 106 PNGs and 114 entries. Staged 85 destination PNGs (52 byte-identical; 25 circular masks; 5 adaptive 432px safe-zone foregrounds; 3 centered iOS splash images). All eight original 1024px masters retained, Christmas as an optional owner-approved seasonal master, not a new entitlement or default.
- Offline asset verifier checked all 85 destination hashes, path allowlist and dimensions, and independently pinned eight master SHA-256 hashes. A corrupted staged PNG was rejected.
- Chromium fixture rendered the exact eight 192px artwork exports at 390x844, 820x1180 (dark), 1440x900; no horizontal overflow and all eight images loaded. Local loopback navigation was blocked by sandbox policy; fixture used embedded image data. This is NOT a running MOVO screenshot.
- Prior-head Phase 1 CI run 47501930451 failed at development advisory regression baseline: new affected dependency @jest/core. Full regression was not reached. Native Android, isolated finance, local branding storage, container and Google Play CI workflow reported success (not a published/signed release). iOS and R8 were still running at inspection. No exact-head Vercel deployment found.

## Import gate
The binary overlay and offline preparation script are generated in the isolated attachment runtime, not checked into this branch: no authorized binary transfer bridge is available and the runtime has no GitHub network connectivity. The verifier is a staged-asset inspection tool; the manifest is not a signature and derived assets need reproducible regeneration from the pinned archive. Do not copy the overlay into a checkout without also reconciling legacy and badge generators/tests, adaptive bitmap resource wiring, seasonal override behavior, web icon selection and documentation. Do not change the advisory baseline or dependency lock as part of the artwork-only PR to hide the failure. The complete app/native preview, exact binary commit, Vercel, and independent Claude review remain blocking. No merge, publication, production change or new dependencies. 

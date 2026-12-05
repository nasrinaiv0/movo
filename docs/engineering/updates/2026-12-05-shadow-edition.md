# MOVO Shadow Edition — staged vector implementation

Base: ed65329d6b73a656552bd8a657b8a07c79b8a5eb. Existing draft PRs #378 and #379 must remain untouched.

## Scope
- Apply opt-in soft shadow to AppIconPreview; preserve default flat mark for QR, ordinary logos and small badges.
- SVG favicon uses bounded shadow filters. Android vector layers use small translucent offsets, no new dependencies.
- Preserve canonical shape, tier IDs, entitlement logic, alternate icon names, adaptive mask sizing, monochrome themed resource, authentication, and seasonal owner branding.
- No production migration, publication or merge.

## Exact artwork acceptance (blocking)
The supplied Shadow Edition ZIP has 114 entries, with original SVGs and eight raster variants (color, mono, white, bronze, silver, gold, platinum, Christmas). SHA-256: 985204df4c518fb926a9bd9d253c64202fd325c59ea448d1011cb3dc532a1dec. The separate 3D concept sheet is not a production asset. Native vectors in this draft approximate the depth; they do not contain the exact supplied PNGs. Binary transfer from the isolated attachment runtime to GitHub is not available in this session.
- Import and validate exact 1024px opaque masters; preserve existing alternate icon names.
- Use existing checksum-verified branding generator in an isolated working tree for standard/Christmas default and store artwork. Do not enable owner flags or upload to production.
- Reconcile Android legacy PNG generation and adaptive assets, iOS alternates, web PNG/PWA assets, and splash assets. Maintain deterministic resource tests rather than disabling them.
- Inspect actual iPhone, iPad, Android launcher masks and browser icon picker at mobile/tablet/desktop widths; test theme and entitlement behavior, owner override and rollback. Verify exact-head CI and Vercel preview. Independent Claude review must check geometry, asset provenance, responsive sizing, accessibility and no regression in release controls.

## Current evidence
Archive integrity verified in an isolated local Python runtime. No app build or browser/native acceptance has been completed. Added regression assertions for depth and existing locks; CI is required. No legal scope or external dependencies changed.

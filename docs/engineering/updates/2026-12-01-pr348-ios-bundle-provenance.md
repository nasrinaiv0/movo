# Native web bundle provenance

## 2026-12-01 — PR #348 native bundle provenance (before commit)

Baseline cb23fa3975a194518e42256aa53ee0ffe9610783. Actual failed iPhone #348 artifact 15432232884 and iPad #363 artifact 15433526566 show Appearance controls beneath a Menu header; no Back control visible. Source Settings.js and ui.js declare a Back button, so a source/bundle/runtime mismatch remains possible. Add identical fail-closed SHA-256 comparison of generated entrypoint, asset manifest and every generated JS/CSS chunk after Capacitor sync, simulator compilation, and XCTest compilation. Local isolated Python fixtures: 5/5 passed (matching, stale, missing, empty generated category, symlink). Capture hashes with checkout/PR head; no user data. Do not change Back, legal, planning, entitlement, simulator screenshot or XCTest assertions. No claim that the navigation defect is fixed, no production changes, no merge. Exact-head native execution and independent review remain required.


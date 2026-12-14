# Reconcile Plans comparison and sheet focus with main

- Purpose: reconcile #435 head `1a253c557f0c484f3f17ededcd41272830e9fa64` with main `1c1850b4a97712ea0593cb3e0375b2713f3e301e`.
- Preserve Plans comparison and visual close-button styles, keyboard focus containment, existing native sheet glass, and seasonal scenery. The original ui.js patch reproduces the prior PR source exactly on its merge base and applies uniquely to main. CSS is append-only on both branches; preserve both sets of blocks.
- Each of eleven generated locale dictionaries contains 3,545 keys. Readback verified every Git blob and reproduced source cache versions `c92bf5b6e5d1` and `8d8f9b95d219`; combined version `4c4eae4e7c1a`.
- Preserve the complete current main progress history and both original #435 progress entries (an exact 908-character prefix of the prior branch). Earlier history remains in the parent commits. Preserve unchanged Git blobs. No new runtime test, physical device acceptance or preview build claimed; fresh hosted exact-head CI is required.
- Security/data: no pricing, schema or production changes. Roll back through normal Git history; no production promotion.

# 2026-11-29 — PR #350 conflict reconciliation

Contributor: ChatGPT. Owner requested conflict repair of existing PR #350. Previous feature head `8fc285578af650369c31b2523d9ffac7e5e30c60`; main `955d554f19f47b4442da8ee8ff2aa41f2315749a`; common base `a9688176401aef0fbb3495241f4e7201b0e86c57`.

## Root cause and resolution
Main incorporated PR #351 branded sign-in loading. A complete non-truncated Git tree comparison found 5 main changes and 62 feature changes, with only one divergent path: docs/PR_PROGRESS.md. Both versions prepend independent progress entries to the identical historical suffix. Preserve both prefixes and the entire common suffix exactly once, and add this reconciliation record. Bring across the four nonconflicting main blobs byte-for-byte (public/index.html, src/App.js, src/AppSignIn.test.js, and the branded loading engineering update). Preserve every feature-side blob other than the reconciled progress file. Use a two-parent branch synchronization commit, no rebase/force push and no PR merge.

## Validation before commit
Exact SHA lease checked against both branches; complete tree union and blob identity validation required before commit, with original progress records retained. No product-code conflict or edits beyond incorporating existing main blobs. No change to entitlements, mascot assets, look-at constraints, auth timing, or iOS acceptance assertion. Local full Node 26 build and native verification not run in this step; fresh exact-head CI remains mandatory.

Preserve PR #352 (stacked on #350) and its current work; its base now advances, so separately reconcile its history before continued integration. No main or production changes, no migration, deployment activation, paid provisioning or store submission.

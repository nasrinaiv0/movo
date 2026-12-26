# Apple · Asset and software rights

> **Snapshot of 18 December 2026.** This describes commit 26d01f9 and is kept as a record. "Pending" below was the state on that day. The current decisions are in the [Apple register](../submission-evidence.json) and the [store register](../../store-compliance/evidence.json).

**Pending review** · MOVO · 18 December 2026 · [Source inspected](https://github.com/nasrinaiv0/movo/commit/26d01f9e0112a7d48a0c75105956e2171c70de2f)

## Findings

On the inspected revision, Node 26.14 built the original-only web package, regenerated third-party notices and passed the pinned-media check. The offline shell included 141 resources. The packaging policy excluded the brands, wallpapers, mascot and tutorial directories. Generated notices reported zero entries without a collected notice or provenance.

| Local output | SHA-256 |
| --- | --- |
| `app-store-assets.json` | `5c0d3ae970f3aee43dacfaf5eb7702db01e53f3478ac9a60e4a02163b414c4c5` |
| `third-party-notices.txt` | `c5c431aa71a380dc75736f3f4a36c108b05c93e51bc71fe60a0e72ca79c73120` |

The existing Christmas illustration record covers two splash files only. The hashes identify local outputs and do not confer a license.

## Source material

- [scripts/build-app-store.cjs](https://github.com/nasrinaiv0/movo/blob/26d01f9e0112a7d48a0c75105956e2171c70de2f/scripts/build-app-store.cjs)
- [scripts/check-app-store-rights.cjs](https://github.com/nasrinaiv0/movo/blob/26d01f9e0112a7d48a0c75105956e2171c70de2f/scripts/check-app-store-rights.cjs)
- [docs/app-store/evidence/christmas-splash-artwork-2026-12-06.md](https://github.com/nasrinaiv0/movo/blob/26d01f9e0112a7d48a0c75105956e2171c70de2f/docs/app-store/evidence/christmas-splash-artwork-2026-12-06.md)
- [public/third-party-notices.txt](https://github.com/nasrinaiv0/movo/blob/26d01f9e0112a7d48a0c75105956e2171c70de2f/public/third-party-notices.txt)

## Evidence still required

Reconcile the final embedded assets, recorded tutorial, icon variants, fonts, native SDKs and bundled software against owner assignments and licenses. Record commercial and distribution scope, attribution, exceptions, and removal of any unlicensed material. Review data-provider rights separately.

Before approval, replace this section with a redacted record of the check, its date, the responsible party, scope, result and remaining limitations. Keep private contracts, personal data and credentials outside this public repository.

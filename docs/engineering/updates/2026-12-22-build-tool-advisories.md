# Build tool security advisories, 22 December 2026

Claude · [#515](https://github.com/nasrinaiv0/movo/pull/515) and [#504](https://github.com/nasrinaiv0/movo/pull/504) · Not merged, deployed or released

The MOVO Phase 1 CI check requires zero known advisories. It passed at 18:00 UTC and failed at 21:05 UTC with the same package list, because five new advisories appeared in between. Every branch with that list fails, `main` included.

- **Affected.** `domutils` ([one](https://github.com/advisories/GHSA-42h4-gpjh-8xhf), [two](https://github.com/advisories/GHSA-f3vc-4w2g-4762), [three](https://github.com/advisories/GHSA-5pwf-qwq7-cwxj), [four](https://github.com/advisories/GHSA-pvqx-4ghw-x6gp)) and [`postcss-selector-parser`](https://github.com/advisories/GHSA-67xj-gfww-g738). A crafted document or selector can make them slow or overflow. npm lists 15 packages because the others depend on these two.
- **Exposure.** Only the tools that build MOVO use them, on MOVO's own files. They are not in the website or the apps. The production audit reports 0.
- **Fix.** `domutils` 4.1.2, `css-select` 7.0.0 and `postcss-selector-parser` 6.1.6 or 7.2.1. `domutils` alone broke the build tool's error printer, so `css-select` moves with it. No check or limit changed.

## Checks

- The advisory gate reports 0 after a clean install.
- SVG clean-up of every SVG in the repository, and a printed build error, are byte for byte the same with the old and new packages.
- On the #504 code, the website was built twice, once with each package set. All 1,754 files match apart from the test folder's own name in the PDF reader and the file names that follow from it.
- On the same code with the new packages: 400 test suites, 3,158 tests and the typecheck passed.

## Rollback

Revert the commit. No data, setting or native code is involved.

# Restore the zero-advisory build

30 December 2026 · Codex · [#545](https://github.com/nasrinaiv0/movo/pull/545)

## Failure

The [required verification job on b0939c9](https://github.com/nasrinaiv0/movo/actions/runs/52661630792/job/162971133813) stopped at the full lockfile audit. A fresh local audit identified five new advisories for Webpack's development dependency `html-minifier-terser@6.1.0` ([1](https://github.com/advisories/GHSA-rhj3-8v7v-9x9v), [2](https://github.com/advisories/GHSA-8hjf-fpv2-qp3w), [3](https://github.com/advisories/GHSA-64vc-xmc6-68xc), [4](https://github.com/advisories/GHSA-w94h-pxwq-2r67), [5](https://github.com/advisories/GHSA-8qm5-hj8f-2jcg)). There was no fixed release of that package. The same guard protects Apple distribution.

## Changes

- Resolve HtmlWebpackPlugin's CommonJS request to a private development adapter. Import the patched `html-minifier@5.7.0` through its published ES module API and translate the two legacy type options. The plugin already awaits the result. Keep the npm 11 lockfile, including Lightning CSS binaries for both Mac architectures.
- Resolve SVGO 4.1.0's CSS parser to the patched `css-what@8.1.0` already in the tree. The first clean install experiment with its default 7.x parser still had advisories. Keep both audit gates and the original asset checks.
- Include the adapter in the Cloud Run build context. When npm stores a local dependency's development flag on the link target, read it there for third-party notice generation. The production install omits the adapter.
- Test the installed module resolution and the actual launch HTML in Phase 1 after the locked install.

## Verification and recovery

The resolution test failed on the old package. With the replacement, clean installs passed with npm 11.19.1, both full and production audits reported zero findings, all 19 dependency checks passed and the minimal production install excluded the build chain. Generated license notices matched the checked-in file byte for byte. Verified the normal build and six local WebKit Home captures with the simulator bridge stubbed, then built the App Store assets, checked rights, matched 70 iOS bundle files and synced Android. No signing credentials were used in these local checks.

Require fresh GitHub iPhone, iPad, combined simulator, both Mobile Safari, test AAB and remaining required checks before merge. Revert the dependency and adapter changes together through review if needed. The old tree fails the audit, so keep distribution blocked until a clean replacement is verified.

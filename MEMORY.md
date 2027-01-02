# Working memory

## Git workflow

- Commit all local changes made for the task, push the branch to the remote, and open or update a pull request.
- Before calling the task complete, verify that the pull request contains the pushed commits and share its link.

## Keeping this file current

- Use this file as a reference when starting future coding tasks.
- Add durable preferences and lessons as they are established.

## Mobile release reviews

- The [mobile handoff](docs/engineering/handovers/2027-01-01-mobile.md) links the signed artifacts to their source commits and explains the widget and store settings.
- On iOS, inspect the scrolled Appearance and Settings captures. A passive UIKit switch can obscure a navigation icon even when its accessibility and tap tests pass. The control overlay belongs immediately above the page scroll view, below the header, dock and side rail.
- Check the runner assignment and step list before diagnosing a cancelled Apple job. A job that received no Mac and ran zero steps gives no test result. Retry the affected job and check both device families for the intended commit.
- The owner uses [mjmirza/app-store-compliance](https://github.com/mjmirza/app-store-compliance) as a supplementary reference for Apple and Google Play. Keep it in a separate checkout next to MOVO. See the [first audit and reproducible checks](docs/engineering/updates/2026-12-20-store-playbook.md). Check the revision and rule dates before relying on it.
- Review code and listing findings against the shipped app. Verify reviewer access, the live backend, privacy disclosures, deletion, subscription flows, rights and export classification separately. Keep unverified items pending.
- Distinguish a saved IPA, permission to deliver, Apple acceptance and public submission. Keep **Download IPA only** as the default. Only **TestFlight Internal Build** uses Xcode’s internal-only flag. **App Store Production Build** requires the public candidate and rights checks and a fresh export. Both uploads deliver the verified IPA through `apple-app-store-release`. Use **Check latest Apple build** to read the processing and audience status without uploading. Use `node scripts/check-store-compliance.cjs apple testflight` for internal source checks. For public distribution run `node scripts/apple-release/preflight.cjs --delivery-readiness` on the clean reviewed candidate and keep the applicable platform evidence gates.

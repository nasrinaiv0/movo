# Working memory

## Git workflow

- Commit all local changes made for the task, push the branch to the remote, and open or update a pull request.
- Before calling the task complete, verify that the pull request contains the pushed commits and share its link.

## Keeping this file current

- Use this file as a reference when starting future coding tasks.
- Add durable preferences and lessons as they are established.

## Mobile release reviews

- The owner uses [mjmirza/app-store-compliance](https://github.com/mjmirza/app-store-compliance) as a supplementary reference for Apple and Google Play. Keep it in a separate checkout next to MOVO. See the [first audit and reproducible checks](docs/engineering/updates/2026-12-20-store-playbook.md). Check the revision and rule dates before relying on it.
- Review code and listing findings against the shipped app. Verify reviewer access, the live backend, privacy disclosures, deletion, subscription flows, rights and export classification separately. Keep unverified items pending.
- Distinguish a saved IPA, permission to deliver, Apple acceptance and public submission. A fresh owner selection on either signed iPhone target uses Xcode’s TestFlight Internal Only export and delivers the same verified IPA through `apple-app-store-release`. Use `node scripts/check-store-compliance.cjs apple testflight` for internal source checks. For public distribution run `node scripts/apple-release/preflight.cjs --delivery-readiness` on the clean reviewed candidate and keep the applicable platform evidence gates.

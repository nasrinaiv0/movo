# Frosted header: iPhone simulator capture (2026-12-14)

## Purpose
The owner asked to check the frosted header (#440) on a simulator. This sandbox cannot run the iOS Simulator, and its
headless Chromium skipped the header blur at 2×. This adds a real iPhone simulator capture on a GitHub macOS runner.

## Paths
- `scripts/ui-qa/frost-header-simulator.sh`:
  - makes QA copies of a base build and a head build;
  - adds one same-origin script to each copy that seeds guest preferences (grey winter scenery, light or dark) before
    the app starts, then scrolls Home;
  - opens each copy in Mobile Safari on the newest available iPhone simulator and takes `simctl io` screenshots (top,
    260px and 330px scrolled; light and dark).
- `.github/workflows/frosted-header-simulator.yml`:
  - `macos-26`; builds the PR head and the base, runs the script and uploads the screenshots (7 days);
  - runs only when the script or the workflow changes, so ordinary App.css edits get no extra macOS job.

## Data and security
- Read-only permissions; no credentials, no network beyond localhost, and no personal data.
- The product build is unchanged; only the QA copies carry the extra script.

## Tests
- Locally the QA copy works in Chromium: it seeds the dark theme with scenery and scrolls Home to 260px.
- The simulator screenshots are evidence from the CI run.

## Rollback
Delete the two files.

## Remaining release gates
None of its own. The simulator shows Safari's rendering of the web build, not the Capacitor shell.

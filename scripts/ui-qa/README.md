# Vercel Sandbox UI checks

After building MOVO, run `node scripts/ui-qa/plan-usage.cjs` with Playwright on `NODE_PATH` and its WebKit and Chromium browsers installed. Set `OWNER_QA_WEBKIT` or `OWNER_QA_CHROME` to use a local executable. It opens Settings with a fictional guest, checks both store destinations without leaving the page, visits View plans, then reopens Plan & Usage and taps Close. Only local static files can load.

For the store support and disclosure pages, run `node scripts/ui-qa/store-pages.cjs` with Playwright on `NODE_PATH` and its WebKit and Chromium browsers installed. Set `OWNER_QA_CHROME` to use local Chromium and `QA_OUTPUT` to keep narrow screenshots. The test serves `public/` on loopback, rejects external and API requests and checks the deletion links and page width at normal and doubled text sizes.

Synthetic data only. Uses the real Cryptocurrency, Financial Planning and reminder React components and application CSS; repository adapters are replaced by local fixtures. No customer account or database is used.

Inside the Vercel Sandbox, install Playwright in a separate tooling prefix, build with `NODE_ENV=development node scripts/ui-qa/build.cjs`, serve `/tmp/movo-ui-qa` on port 3000, then run `scripts/ui-qa/check.cjs` with `NODE_PATH` pointing to the tooling directory and `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` set to the installed Chromium executable.

Covers 320, 390 and 430 CSS-pixel widths, light/dark, green/orange accents, header dimensions and page/dialog overflow. Screenshots and JSON results are written to `/tmp/movo-source-transfer`. This is a component integration check, not a real bank/payment or native StoreKit/Play Billing test.

For the production Home, Wallet, Transactions, Menu, Crypto and Scheduled headers, serve `build/` on port 4174 and run `NODE_PATH=<Playwright installation>/node_modules node scripts/ui-qa/headers.cjs`. Set `QA_URL` to override the local address. This uses the app's local empty state, intercepts crypto responses with deterministic fixtures, and checks 320/390/430px in light/dark mode, utility grouping, separate Plus actions, 45px geometry, dialogs, provider timestamps, failed refresh and reduced motion. Screenshots and results are written to `/tmp/header-*`.

To validate the compact bill payment sheet, build the fixture and serve `/tmp/movo-ui-qa` on port 4175, then run `NODE_PATH=<Playwright installation>/node_modules node scripts/ui-qa/bill-payment.cjs`. It checks six width/theme combinations and adds, edits, removes and records split payments through synthetic repository adapters only.


Solid popup and planning navigation checks: run `NODE_ENV=development node scripts/ui-qa/build.cjs`, then `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=<installed-headless-browser> node scripts/ui-qa/solid-panels.cjs`. The runner serves the fixture itself on 4175 and closes it afterward. Covers 320/390/430/768/1280px, both themes with page glass enabled, opaque theme gradients, no panel blur/overflow, 44px close hit areas and actual dismissal, Menu consolidation and Plans/Limits switching. Blocks all external requests and mocks the entitlement response; saves synthetic screenshots and JSON to `/tmp/movo-solid-panels` (override with `QA_OUTPUT`). This verifies component integration, not native audio or store purchases.

## Holiday wardrobe and returning guests

Use Node 26, a separate Playwright installation on `NODE_PATH`, and Chromium at `OWNER_QA_CHROME`. Run from the repository root with dependencies installed. Both runners use a loopback origin and isolate browser storage. Screenshots contain synthetic data only.

```sh
BABEL_ENV=development MOVO_UI_QA_ENTRY=galaxy node scripts/ui-qa/build.cjs
QA_OUTPUT=/tmp/movo-galaxy node scripts/ui-qa/galaxy.cjs

npm run build
QA_OUTPUT=/tmp/movo-guest-screens node scripts/ui-qa/guest-screens.cjs
```

The Galaxy fixture checks all 12 signs in seven poses across seven holidays, the legacy Christmas switch, and disabled and unknown costumes. It checks one correctly positioned accessory per enabled portrait, including separate frames on shared sprite sheets. The rest of the run exercises motion, reduced motion, subscription gates, feedback and RTL layouts.

The guest run follows the Menu on phones, the list column on tablets and direct sidebar destinations on desktop. It serves `build/`, blocks APIs, writes and external traffic, and opens ten actual screens at 320, 375, 390, 430, 768, 1024, 1280 and 1440 CSS pixels in light and dark mode. It waits for the startup shell and finite transitions to finish before checking horizontal bounds. Expect 160 PNGs and 16 PASS lines in a clean run. On failure, inspect the viewport, screen and diagnostic screenshot. Signed-in flows, provider availability and real devices require separate acceptance.

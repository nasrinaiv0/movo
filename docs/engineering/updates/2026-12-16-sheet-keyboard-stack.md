# Keep Back and keyboard dismissal on the top overlay

Codex · December 16, 2026 · #439 · parent 91f875ce

FE-002 partial. Share Back-layer ownership across sheets, search, guide, walkthrough and confirmation. Clean up stale sheet timers. No visual changes.

Multiple document and window handlers used to react to one key. The confirmation captured keyboard input but never claimed device Back. Sheets could also run a delayed dismiss after unmount. Handlers now check the existing Back registration, retain Cancel-first confirmation and block navigation while a confirmed action is running. A replaced sheet clears its timer and a covered sheet cannot steal focus on unmount. No path invokes a confirmation action on Back.

Node 26, npm test -- --runInBand --runTestsByPath src/components/{SheetLayers,ConfirmDialog,SearchOverlay,MovoGuide,Walkthrough,MovoQrCode}.test.js src/lib/{backNavigation,webAppUpdate}.test.js passed 40/40 in eight suites (exit 0). Initially five assertions failed including nested Tab and Escape, search over edit, stale dismissal, pending action and device cancellation. The first run also named a nonexistent WebUpdateDialog.test.js. Corrected the path to the existing webAppUpdate.test.js. Added coverage for underlying layer re-registration. No screenshots claimed for this event-routing change.

Remaining work includes background inertness and scroll locking across native and web hosts, full overlay collision checks, real gestures and keyboard, and independent review. Coordinate MovoGuide.js with the guide work on #456 before integration. No approval to publish.

## Paths including this record

- docs/PR_PROGRESS.md
- src/components/ConfirmDialog.js
- src/components/ConfirmDialog.test.js
- src/components/MovoGuide.js
- src/components/SearchOverlay.js
- src/components/Walkthrough.js
- src/components/ui.js
- src/lib/backNavigation.js
- src/components/SheetLayers.test.js
- docs/engineering/updates/2026-12-16-sheet-keyboard-stack.md

Independent review, native acceptance and owner approval are outstanding. No production, database, financial write, authentication or entitlement changes. Revert the source change to roll back without resetting user data.

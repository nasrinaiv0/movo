# Adaptive MOVO frontend and private Shortcuts setup

Codex · 12 December 2026 · draft #421 on `ui/centered-welcome-and-plans`. The owner approved the [design](../../superpowers/specs/2026-12-12-adaptive-movo-design.md) and requested redesign across all layouts. This follows the [audit](2026-12-12-adaptive-movo-audit.md).

## First change · secondary navigation

The existing geometry reader in `src/lib/layout.js` now recognizes aligned, usable pairs from browser and Android rectangles. `src/App.js` reuses the same destinations and actions for the other pane. The main screen and form keep their identity. A single navigation surface remains active. Without support for modal-aware CSS, the older single-pane layout remains. `src/DeviceLayout.css` positions the panel and suppresses it under modal or locked states. Empty chat no longer scrolls to a nonexistent message.

Two new geometry assertions failed against the original hook. Then 77 Jest checks passed across layout, native chrome and chat. A local production bundle passed Chromium checks in English and Arabic with largest text. `scripts/ui-qa/device-compatibility.cjs` now reads the current consent fixture and checks modal blocking, book positions and tabletop chat. A first measurement caught the previous position during a rotation. The test now waits for the new rectangle and checks width separately. Each 30-step run saved a single fictional PHP 12.34 expense against PHP 100.25 and retained PHP 87.91 after reload. No real user data or financial request was used.

Physical folds, native chrome and assistive devices still require hardware checks. To roll back, revert the corresponding frontend commits together. No backend, stored preferences or schema change.

## Second change · responsive page layouts

The active pane, measured in CSS pixels, now selects the cover treatment below 360 and expanded-phone treatment at 600–767. `src/Workspace.css` is loaded after existing styles. It addresses shared reading, list, empty, menu, picker, finance and chat views. Home and Wallet keep user-defined widget order via `EditableBoxes` and use the existing editing path. Settings, Menu, Transactions and chat use paired groups when space permits. CSS supports older browsers through the existing single-screen defaults. Stock fallback labels, visible filter labels, AC, preview semantics and trend contrast were checked against the audit.

The layout assertion for 674 px failed before adding the expanded state. The stock row label assertion also failed before including its ticker. Focused layout, Settings, transaction entry and widget tests passed (32), plus six stock tests. Chromium and WebKit rendered all five tabs in nine windows. The first review caught an undersized Wallet card and chat content behind the composer. A second check caught longer Arabic messaging pushing the input below the hinge. Tabletop now reserves the first row beside the thread for input. The revised production bundle passed 32 geometry, draft and save checks in each language at largest type. The harness checks that the composer is visible above the fold, is wider than 402 px in the expanded view and avoids the thread. The Profile accent buttons must fit the narrow cover and retain 44 px targets.

## Third change · automation

Codex separated the device-only Authorization value from generated iPhone and Android instructions. The prompt retains trigger-specific input, one authorized POST, a no-send Skip path for confirmation flows, and response handling without automatic retry. Manual setup is still available. Updated localized notes explain where to paste the key. No API, billing or ledger change.

The new privacy and trigger checks failed before the change. All 21 focused tests passed after it. With fictional data and intercepted clipboard writes, 20 Chromium and WebKit prompt copies showed no fixture secret or conflicting case instruction. An isolated render of the sheet checked 320, 390, 674 and 890 px widths, including stacked copy actions on the narrow cover. Actual Shortcuts execution and device lock behavior have not been tested.

# Adaptive MOVO frontend and private Shortcuts setup

Codex · 12 December 2026 · draft #421 on `ui/centered-welcome-and-plans`. The owner approved the [design](../../superpowers/specs/2026-12-12-adaptive-movo-design.md) and requested redesign across all layouts. This follows the [audit](2026-12-12-adaptive-movo-audit.md).

## First change · secondary navigation

The existing geometry reader in `src/lib/layout.js` now recognizes aligned, usable pairs from browser and Android rectangles. `src/App.js` reuses the same destinations and actions for the other pane. The main screen and form keep their identity. A single navigation surface remains active. Without support for modal-aware CSS, the older single-pane layout remains. `src/DeviceLayout.css` positions the panel and suppresses it under modal or locked states. Empty chat no longer scrolls to a nonexistent message.

Two new geometry assertions failed against the original hook. Then 77 Jest checks passed across layout, native chrome and chat. A local production bundle passed Chromium checks in English and Arabic with largest text. `scripts/ui-qa/device-compatibility.cjs` now reads the current consent fixture and checks modal blocking, book positions and tabletop chat. A first measurement caught the previous position during a rotation. The test now waits for the new rectangle and checks width separately. Each 30-step run saved a single fictional PHP 12.34 expense against PHP 100.25 and retained PHP 87.91 after reload. No real user data or financial request was used.

Physical folds, native chrome and assistive devices still require hardware checks. To roll back, revert the corresponding frontend commits together. No backend, stored preferences or schema change.

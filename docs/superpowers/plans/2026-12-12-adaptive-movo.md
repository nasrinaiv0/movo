# MOVO adaptive frontend implementation plan

> **For agentic workers:** Use superpowers:executing-plans or superpowers:subagent-driven-development. Check off each verified step.

**Goal:** Redesign shared page layouts and navigation across MOVO and make the iPhone setup prompts safe to share with a generator.

**Architecture:** Keep one React screen and form tree mounted. Derive temporary pane positions from the existing geometry hook, reuse current navigation, and style screens by usable space. Use the same key-free iPhone recipe for screen and clipboard.

**Tech Stack:** React, Capacitor, CSS, Jest, Chromium and WebKit.

**Spec:** [Approved adaptive layout and Shortcuts design](../specs/2026-12-12-adaptive-movo-design.md)

## Global constraints

- Keep all five destinations, existing entitlements, financial calculations, user accent and text scaling. Preserve RTL, reduced motion and safe areas.
- No new dependency or persisted posture. No secrets in generated prompts or logs. No production release or device certification.

## Review focus

- Equal book panels in RTL must swap primary and secondary positions.
- Trifolds and unusable rectangles must fall back safely.
- A modal must block navigation on the other pane.
- A large-type cover must fit the accent picker and both copy actions.
- Skip, unregistered devices and unavailable clipboard must not leak keys or report success.

## 1. Fold-aware navigation

Modify `src/lib/layout.js`, `src/App.js`, `src/DeviceLayout.css`, `src/lib/layout.test.js` and `scripts/ui-qa/device-compatibility.cjs`. Consume validated rectangles and expose optional `companion` and `posture` from `useLayout()`.
- [x] Add geometry tests including `expect(seen.posture).toBe('book')`, `expect(seen.companion.x).toBe(0)` in RTL and `expect(seen.companion).toBeUndefined()` for an unusable side. Run `CI=true npm test -- --runInBand src/lib/layout.test.js` for red.
- [x] Choose the larger pane and put the sole navigation in the spare rectangle for book or tabletop. Hide it under modal, lock and setup states. Preserve native chrome.
- [x] Update the outdated consent seed and test draft retention, modal blocking and a single save. Rerun Jest and the device check against a local build, expecting 87.91. Record evidence and commit.

## 2. Layouts across all routes

Modify shared styles in `src/AdaptiveLayout.css`, `src/DeviceLayout.css` and view markup under `src/screens` and `src/components`. Keep phone navigation for continuous expanded phones.
- [x] Use the audited failing 320 px Profile overflow, 674 px chat width and tabletop scroll position as regression cases. Assert `composer.width > 402` in the expanded window.
- [x] Apply common spacing, header, controls and dialog rules. Pair dashboard, wallet, transaction, menu and settings groups when space permits. Preserve readable detail views and editing order.
- [x] Recheck main destinations, secondary routes, overlays, large type and RTL, then record and commit.

## 3. Phone automation

Modify `src/lib/autoLog.js` and `src/components/AutoLogSheet.js` with their existing tests. Keep manual setup compatible.
- [x] Assert `expect(text).not.toContain(KEY)` for all six generated variants and `expect(text).toContain('occurredAt')` for Apple Pay. Check Copy key separately and exercise unavailable clipboard. Run the two Jest suites for red.
- [x] Share placeholder instructions, preserve trigger inputs, restrict the request to Log, and use MOVO's message or notice. Keep the existing API and manual connectors.
- [x] Rerun the suites and render 320 px and expanded samples. Verify a separate Authorization value, then commit with evidence.

## 4. Native right-side navigation

The owner specified a floating physical right menu and edge-to-edge canvas for the native iPhone Duo build. Use the existing UIKit chrome and coordinate its safe area with the active React screen.
- [x] Reproduce the missing placement and pose handling in the layout, interface and native chrome tests.
- [x] Add a capability to the native plugin, listen for vertical-bar poses and reserve the rail width on the same physical edge for both reading directions. Keep the older binary fallback.
- [x] Check the screen, actions, chat input and navigation bounds after resizing. Add a native UI regression check and document which results require Apple hardware or a simulator.

## Delivery

- [x] Run `CI=true TZ=UTC npm run build`, verify browser results with fictional data, review the complete diff, update draft #421 and check hosted results. Keep physical devices and account-gated flows explicit.

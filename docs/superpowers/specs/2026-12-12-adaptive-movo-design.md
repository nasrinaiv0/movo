# MOVO on cover screens, open displays and hinged phones

The owner asked Codex to audit the frontend, adapt MOVO for iPhone Duo and other foldables, and improve the automation prompt for Shortcuts. The goal is to keep the page and any unfinished entry available while the window changes. These decisions are proposals for the existing React and Capacitor app.

## Approaches

Width alone works for continuous displays but can put controls on a hinge. Restricting the whole app to one safe segment protects the form but leaves the second screen empty. Use the reported geometry to combine those approaches. Use extra columns for content on continuous displays, and put navigation and quick actions in the second segment when a separating fold is reported. Avoid device-name detection and speculative hardware sizes. The existing iOS and Android bridges remain the source of native capabilities.

## What changes

- A narrow cover uses a compact single column. Keep readable amounts, touch targets, the five existing destinations and horizontal controls that scroll deliberately.
- An open continuous display such as the 674 × 898 Duo test window gets a denser dashboard, paired sections where they fit, a wider chat composer and controls sized to available space. Short landscapes, tablets and desktops keep appropriate navigation and scrollable dialogs. Native iOS continues to mirror one navigation surface.
- With two suitable segments, the larger one contains the active page, complete edit forms, search, confirmations and chat. Follow reading order on ties. Put the existing destinations and frequent actions in the other segment, as a vertical panel for a book or a horizontal control area for tabletop. Keep the second surface unavailable while a modal, setup or lock covers the app. Keep financial details off the secondary surface. Fall back to one safe area for unusable companion geometry or more than two panels. Preserve the current screen and drafts across resize, rotation and posture changes.
- Reuse MOVO colors, user-selected accent, type scaling and rounded icons. Avoid additional entrance motion, preserve reduced motion, support RTL, and make navigation and sheets reachable with large type. Follow shared layout rules across all routes. Inspect the five primary tabs directly, audit secondary pages and dialogs, and document which cases were simulated or restricted.
- In Settings → Set Up Phone Automation, separate choosing the trigger from adding actions. Offer a prompt with a placeholder for the entire Authorization value. The existing Copy key action supplies the Bearer value directly to the HTTP action. Never include the live key in a prompt sent to a generator. Keep one recipe for screen and copy, specify input variables and exact field casing, and use the returned message or notice. Support automatic and confirmation variants, Skip with no request, Siri, notifications and Apple Pay. Preserve supported manual SMS, issuer and Android instructions. No invented success or silent repeat on timeout.
- Layout choices are ephemeral. Do not change financial calculations, unlocks, entitlements, account permissions, backend endpoints or the user's installed automations. Do not log secrets. No new dependency, production release or device certification.

## Acceptance

Test geometry, navigation, masking and copy behavior with regression tests. Check compact, unfolded, book, tabletop, regular phone, tablet and desktop windows with local sample data and no external payments. Verify the same unsaved expense can be saved once after resizing. Compare actual screenshots, check for clipped controls, run the full build and record remaining physical-device and native Shortcuts checks. Implementation details such as thresholds and spacing are left to the builder using measured results.

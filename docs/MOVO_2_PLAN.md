# MOVO 2.0 · Shared implementation plan

20 December 2026 · Product scope for Codex and Claude · Planning baseline

Either agent can take any phase from design to delivery. Both have equal responsibility for product design, frontend, native clients, backend, migrations, security, financial accuracy, accessibility, testing, documentation and release engineering. Neither agent is a mandatory reviewer for the other. Independent reviews and owner approvals still apply.

## How to continue

Read [AGENTS.md](../AGENTS.md), [CLAUDE.md](../CLAUDE.md), [README](../README.md), [workflow](PR_WORKFLOW.md), [progress](PR_PROGRESS.md) and relevant nested instructions, updates and handovers. Check main and open PRs. Pick the first unblocked item, record the contributor, scope and branch in the PR, and reuse work already underway. When working concurrently, divide by deliverable and agree on shared interfaces before editing the same files. Either agent can resume from the latest tested commit.

Implement working features in small PRs with fictional test data. Continue independent work when a dependency is blocked. Preserve existing records, paid access, saved preferences, authentication, translations, automation, navigation and release protections. Follow the current owner brief when older instructions conflict. The plan itself grants no production, billing, credential, merge or store permissions.

## Delivery tracker

Checked 22 December 2026 against [#504](https://github.com/nasrinaiv0/movo/pull/504). Each row describes a target. Existing features count only after verification against the acceptance criteria. Link PRs, commits and evidence as work proceeds.

| Phase | Deliverable | Acceptance check | Status | Evidence and what is left |
| --- | --- | --- | --- | --- |
| 1 | Baseline and safeguards | Capture existing behavior, accounting fixtures, feature flags and rollback | Implemented and verified | [Record](engineering/updates/2026-12-19-movo-companion.md), [main merge](engineering/updates/2026-12-22-movo2-main-and-duo.md) |
| 2 | Aries and design system | Demonstrate hero sequence and accessible fallback on actual screens | Implemented, device test required | Matte companions lit with Blender and drawn live by three.js, 14 expressions and fallbacks ([record](engineering/updates/2026-12-22-companion-look.md)). Frame rate, memory and battery need real phones |
| 3 | Zodiac collection | Preview all 12, persist eligible selection and restore legacy preferences | Implemented, device test required | All 12 signs in the new look, preview, equip and older choices. Same device checks as phase 2 |
| 4 | Platinum and three sign-ins | Switch without logout, reject a fourth and prove isolation | Implemented, configuration required | Three sign-ins and isolation are tested with stand-ins. Owner: Platinum product IDs, then a store sandbox check |
| 5 | Siri and NasrinAI | Review one accurate draft per utterance and complete a planning conversation | Implemented, configuration required | Siri reviews and on-device voice. The budget migration is applied. Owner: the OpenRouter key limit, [before any merge](engineering/updates/2026-12-22-movo2-finish.md#before-a-merge) |
| 6 | Widgets and controls | Configure all 24, verify redaction, freshness and deep links | Implemented, configuration required | 24 cards, Android widgets and an unsigned Apple extension. Owner: App Group and extension IDs. [Guide](COMPANION_WIDGETS.md) |
| 7 | Forecasting | Reproduce scenario results from inputs without ledger writes | Implemented and verified | Same inputs give the same result and nothing is written to the ledger. [Rules](MONEY_LAB.md) |
| 8 | Garden, monthly review, rescue and goals | Reconcile results with canonical financial records | Implemented, device test required | Garden, monthly review, Rescue and goals map. Printing and sound need real devices |
| 9 | Wearables and platform parity | Exercise native and fallback paths on the supported matrix | In progress | iPhone Duo layout ([evidence](engineering/updates/2026-12-22-iphone-duo.md)) and four fixed watch shortcuts. No money figures, voice drafts or complications on watches: that needs an owner decision |
| 10 | Release readiness | Verify candidate builds, signing requirements and remaining owner actions | In progress | Checks on the final commit, real devices, store records and owner approvals remain |

## 1. Establish the baseline

Inspect React, Capacitor, native bridges, Supabase, NasrinAI, existing billing and automation before changing contracts. Record supported OS versions, data ownership, flags, migration strategy and rollbacks. Retain tracking-only behavior. MOVO never initiates real payments, controls cards or moves bank funds.

Use decimal-safe amounts, currency precision, local dates and explicit time zones. Reconcile transfers, reservations, loan principal, interest and receivables against existing accounting rules. Avoid counting transfers as income or expenses and goal allocations as new assets. Test duplicate imports, retries, offline conflicts, missing rates and mixed currencies. Keep scenarios and demo fixtures outside real ledgers.

## 2. Make Aries the first hero

Build a vertical slice on Home first. Inspect `src/components/AriesMascot.js`, `src/lib/ariesArt.js` and `src/lib/mascotMood.js`. Preserve the cream wool, curled horns, green scarf, small arms, rounded hooves, grounded feet, tap-to-wave message, all 14 expressions, spending thresholds, photo mascots and saved ram preference. Keep sign-in, tour, help, reminders, plan selection and savings placements compatible.

### Character production

Prefer genuine mobile 3D. The minimum full-motion experience is layered 2.5D with independent joints, depth, occlusion, facial controls and secondary motion. A bouncing flat image is insufficient. Supply transparent pre-rendered 3D sequences where appropriate and a lightweight still illustration for reduced motion or incompatible hardware.

Use Blender where available. Retain editable original meshes, rigs, eyelid, mouth and gaze controls, articulated limbs, scarf dynamics, reusable clips, soft wool materials, ambient occlusion, contact shadows, rim lighting and texture sources. For offline hero renders use denoised Cycles at 300–500 samples where appropriate. Use authorized resources within existing budgets. Profile RealityKit, Three.js or React Three Fiber, Rive and pre-rendered options against the actual app. Choose a minimal runtime. Export suitable GLB, glTF, USDZ or skeletal assets with compressed textures and levels of detail. Keep large source files outside production bundles.

### Hero choreography

| Moment | Character and interface |
| --- | --- |
| Home | Enter the balance card, settle feet and shadow, glance at a figure, blink, breathe, sit or lean. Wave on tap. |
| Logging | Acknowledge a confirmed expense, catch an income coin, fill a savings bank or pass a coin between ledger wallets. Warn gently on duplicates. |
| Goal achieved | Reveal a trophy with brief particles, optional sound and haptics. Return to the same dashboard context. |
| Account change | Wave goodbye, clear sensitive fields, switch session atomically, then reveal the new theme and mascot. |
| Platinum | Reveal the emblem, accessories and upgraded lighting after verified purchase. |
| Voice | Animate listening, thinking, speech and interruption in sync with actual microphone and audio state. |

Use anticipation, weight, follow-through, subtle squash and stretch and stable contact shadows. Keep every action interruptible. Cover happy, excited, curious, thinking, concerned, encouraging, sleeping, waving, reading, calculating, celebrating, saving, dancing, surprised and relaxed poses. Include a calendar, plant watering, umbrella, groceries, wallet, protective armor and challenge completion. Favor supportive responses during hardship.

Use shared-element transitions, native materials, restrained transparency, legible type, consistent spacing, shadows and animated charts. Preserve familiar navigation. Test dark and light themes, high contrast, screen readers, Dynamic Type, foldables, landscape, tablets and desktop. Pause offscreen and in background. Respect live reduced-motion changes, user controls and low power. Lazy-load artwork after essential finance UI. Measure startup, memory, energy and frame times. Target 60 fps on supported hardware and higher refresh only when sustainable.

## 3. Complete the original Plush Zodiac collection

| Sign | Character |
| --- | --- |
| Aries | Cream ram with a green scarf |
| Taurus | Gentle bull |
| Gemini | Playful twins |
| Cancer | Friendly crab |
| Leo | Little lion |
| Virgo | Garden guardian |
| Libra | Balance keeper |
| Scorpio | Friendly scorpion |
| Sagittarius | Celestial archer |
| Capricorn | Mountain goat |
| Aquarius | Water guardian |
| Pisces | Twin aquatic companions |

Give each a distinct silhouette, texture, personality, hero entrance, idle, celebration, sleep, finance reactions, widget poses and seasonal accessories. Support naming, preview, equipping, costumes, collectibles, birthdays and evolution. Preview must never change financial state or overwrite actual mood. Verify original asset rights and existing Pro+ access.

## 4. Platinum and independent sessions

Allow a verified Platinum subscriber to keep **three authenticated MOVO accounts total**, including the first, on one device. Personal, Business and Family are example labels. Each account requires its own Apple, Google or email sign-in. Wallets remain separate concepts.

From the avatar and Settings, add, switch, reauthenticate, remove locally, sign out one or sign out all. Show active identity before saves. Preserve individual colors, avatars, mascots, currencies, histories, alerts, widgets, biometric locks and automation settings. Require explicit authorization per account for an optional combined view. Prevent double counting and disclose conversion rates.

Use account-scoped Keychain or Keystore-backed sessions and secure platform equivalents. Separate refresh, caches, queues, database access, deep links and notification routing. Enforce server entitlements and Supabase row-level security. Cancel stale work and reject late callbacks from previous sessions. Clear visible data and widget snapshots before revealing the next account. Test offline use, lock, expiry, revocation, app restart, failed switches and rapid switching. Never transfer a subscription to unrelated accounts. On downgrade, allow active-account selection and preserve all records.

### Proposed benefits

| Tier | Target |
| --- | --- |
| Free | Core tracking, Siri logging, charts, five widgets, Aries, basic garden and Rescue Mode |
| Pro | Fifteen widgets, five eligible mascots, richer charts, standard voice planning, basic scenarios and extended insights |
| Pro+ | Retain all purchased access, including existing Zodiac privileges and identifiers |
| Platinum | All 24 widgets and 12 characters, three sign-ins, premium animations and customization, advanced forecasts, Time Machine, Digital Twin, premium garden and extended AI within budget |

Distinguish the Platinum streak badge from the subscription. Preserve existing benefits where broader. Document exact widget and mascot subsets before rollout. Use real approved product IDs, StoreKit 2 and Google Play verification. Cover restoration, grace periods, refunds, renewals, tier changes, server notifications and synchronization. Leave prices and live products unchanged until authorized.

## 5. Siri and NasrinAI

Extend the seven existing actions. Inspect `ios/App/App/MOVOAppIntents.swift`, `ios/App/App/MovoNativePlugin.swift`, `src/lib/useShortcutInbox.js`, `src/lib/shortcutDraft.js` and [Apple integration notes](APPLE_SDK_INTEGRATION.md). Use public App Intents, App Shortcuts, Spotlight and supported Apple Intelligence features. Check OS, region, device and language availability. Hand extended planning sessions to MOVO voice mode.

| Example utterance | Expected behavior |
| --- | --- |
| “Hey Siri, log 250 pesos for lunch in MOVO.” | Show one PHP 250 expense draft. Ask for ambiguous wallet or account. |
| “I received my salary of 35,000 pesos.” | Review income, date and destination. |
| “Nagbayad ako ng 500 pesos sa Meralco.” | Review a utility expense with merchant and amount. |
| “Magkano ang nagastos ko ngayong buwan?” | Authenticate, then summarize this month's recorded spending. |
| “Open my business account.” | Verify the saved identity and lock before switching. |
| “Show upcoming bills. How much can I spend this week?” | Show commitments and explain the estimate. |
| “Can I afford a new phone?” | Start a purchase scenario and allow follow-up questions. |

Parse amount, currency, merchant, category, account, wallet, date, time, recurrence, type and notes. Support English, Filipino, Taglish and current translations where available. Confirm explicitly before writing. Deduplicate by reference and idempotency key. Test cancellation and retries.

Provide interruptible speech recognition and synthesis, explicit microphone permission, visible listening state, stop and mute, accessible transcripts, history, charts, contextual follow-ups and user-controlled memory. Cover household and business budgets, debt, emergency savings, retirement, travel, cash flow, purchases and financial independence. Use deterministic local calculations. Clearly label estimates, assumptions and unknowns. AI explains results and can propose drafts only.

Prefer supported on-device inference. Obtain explicit consent before sending personal data to external AI. Minimize payloads, isolate caches, sanitize logs and treat imported text as untrusted. Support export, deletion and memory reset. Retain the proposed US$10 monthly OpenRouter ceiling with conservative daily limits, server-side spend tracking and local fallback. No automatic paid expansion.

## 6. Widget gallery and live actions

Use SwiftUI and WidgetKit on Apple, native Android widgets and a shared, versioned snapshot contract. Every widget includes a recognizable selected mascot. Provide real previews, configuration help and authenticated deep links. Use compact rendered poses, timeline reactions and supported interactive transitions. Respect platform refresh budgets and show freshness when relevant.

| # | Widget | Content or action |
| --- | --- | --- |
| 01 | Daily Summary | Today's income and expenses |
| 02 | Money Flow | Inflow and outflow trends |
| 03 | Net Worth | Assets less liabilities |
| 04 | Spending Graph | Daily and weekly trends |
| 05 | Recent Logs | Latest authorized entries |
| 06 | Quick Add | Draft income or expense |
| 07 | Assets | Recorded values and valuation date |
| 08 | Savings Goals | Progress toward a target |
| 09 | Budget Limits | Remaining allowance |
| 10 | Financial Plans | Next milestone |
| 11 | Upcoming Bills | Due dates and amounts |
| 12 | Subscription Renewals | Next recurring charges |
| 13 | Debt Tracker | Outstanding debt |
| 14 | Emergency Fund | Months of coverage |
| 15 | Payday Countdown | Time to expected payday |
| 16 | Safe to Spend | Estimate after commitments and reserves |
| 17 | Investment Overview | Recorded performance and freshness |
| 18 | Financial Calendar | Scheduled events |
| 19 | Category Breakdown | Spending distribution |
| 20 | Spending Heatmap | Daily intensity |
| 21 | No-Spend Challenge | Current streak |
| 22 | NasrinAI Insights | Consented observations |
| 23 | Future Balance | Labeled forecast |
| 24 | Mascot Companion | Encouragement and financial mood |

Offer supported small through extra-large sizes, Lock Screen, StandBy, Home Screen, watch complications and Wear OS surfaces. Configure account, wallet, mascot, currency, period, categories, goal, chart, background, accent and privacy. Support light, dark, tinted and transparent appearances where available. Redact sensitive content by default while locked. Use minimal App Group data, never shared login tokens. Test stale, offline, empty, signed-out and revoked states.

Add Control Center and Action Button shortcuts. Use ActivityKit for user-started shopping, grocery, travel, event and temporary spending or savings challenges. Show remaining amount, progress, mascot and quick logging in compact, minimal, expanded and Lock Screen views where supported. End promptly and respect update limits.

## 7. Financial simulations

- **Time Machine** — Compare resignation, salary change, car, relocation, home, business, extra monthly saving and early retirement. Show current position, editable inflation, income and expenses, monthly and annual timelines and side-by-side conservative, expected and optimistic outcomes with goal impacts and mascot explanations.
- **Money Weather** — Explain 7, 30 and 90 day projections. Pair comfortable cash flow with sun and sunglasses, commitments with clouds, possible pressure with rain and an umbrella, projected deficit with a storm and raincoat, and milestones with a rainbow. Include text equivalents and the underlying numbers.
- **Purchase Impact** — Enter a price or review a scanned label or receipt. Compare working hours, allowance, goal delay, reserves, bills, cash flow, savings alternatives, installment cost and opportunity cost. Request missing pay, hours and financing terms. Show assumptions and avoid guarantees.
- **Digital Twin** — Opt in per account to model income, payment cycles, recurring expenses, volatility, savings habits, lifestyle, runway and possible shortages. Explain uncertainty, allow corrections and support disabling and deleting the profile.

Test insufficient history, negative cash flow, overlapping bills, missing income, zero denominators, currency changes and month boundaries. Never create real transactions from scenarios.

## 8. Financial world and planning

- **Living Garden** — Build a 3D or layered 2.5D world with savings trees, emergency shelters, goal buildings, budgeting flowers, debt restoration and milestone decorations. Include seasons, day and night, water, animated foliage, trophies, mascot interactions, optional ambience and low-power mode. Offer the garden as a Companion widget style. Keep achievements through hardship.
- **Money Autopsy** — Animate an optional narrated monthly review of income, expenses, unusual activity, merchant and weekend patterns, categories, recurring costs, subscription changes, savings rate, net worth, budgets and prior-month comparisons. Export a reconciled accessible PDF.
- **Rescue Mode** — Offer free, optional help with essentials, payment risks, subscription review, revised daily allowance, reserve assessment, debt scenarios and recovery milestones. No automatic payments, cancellations or record changes.
- **Life Goals Map** — Animated paths and dependencies for education, graduation, travel, weddings, family, vehicles, homes, businesses, emergency funds, retirement, independence and custom goals. Show contributions, progress and estimated completion ranges.

## 9. Native integration and parity

Extend Apple Watch and Wear OS with quick entry, voice drafts, pending review, secure account choice, daily summary, remaining budget, bills, savings, weather, complications, reactions and haptics. Verify sync, retries and phone disconnection. Preserve iPhone-only, combined Watch and simulator-only workflows.

Evaluate public Swift Charts, WatchConnectivity, Foundation Models, Vision and VisionKit, Speech, AVFoundation, Core Haptics, LocalAuthentication, UserNotifications, BackgroundTasks, TipKit, share extensions and accessibility APIs. Gate capabilities by actual support and need. Retain Supabase as source of truth. Consider optional CloudKit sync only if ownership, deletion and conflict rules remain consistent. Document platform alternatives for Android, Wear OS and web.

## 10. Release and evidence

Check App Store Connect API access with least privilege. Validate identifiers, profiles, certificates, widget signing, App Groups and Watch entitlements. Prepare protected TestFlight delivery, internal and external testing, introductory and promotional offers, win-back offers, product page experiments, custom pages, in-app events, localized metadata and screenshots, crash and subscription analytics, diagnostics and phased release. Document manual owner steps. Never commit credentials or real financial data.

Run unit, integration, end-to-end, migration, security, entitlement, accessibility, animation lifecycle, visual regression, performance and native build checks as applicable. Verify real device paths separately from simulators. Capture rendered screens and animations with fictional records. Verify Apple and Android workflows on the exact candidate. Preserve independent approvals. Obtain separate authorization for merge, remote migrations, paid provisioning, signing credential use, live flags, deployment, submission and production changes.

For each feature record the contributor, PR, tested SHA, evidence, rollback, next step and one status below. Include source assets, application and extension code, migrations, tests, measured performance, security findings, screenshots, recordings and authorized builds as applicable.

- Planned or not implemented
- In progress
- Blocked, with the dependency and responsible party
- Implemented, device test required
- Implemented, configuration required
- Implemented and verified, with linked evidence

# Round-button hit areas and the billing-cycle select

Date 2026-12-07. Follow-up to the independent review of 2026-12-07 (frontend section), owner-granted.

The review measured visible boxes; the existing 44×44 `::before` hit-area block in `src/App.css` already covers plain icons, chips, links and the wallet arrow. Round header buttons (34–40px) were the only compact control without one. A new block at the end of `src/App.css` gives `.round-button` the same invisible 44×44 target, and the invisible billing-cycle `select` moves from 14.5px to 16px so iOS does not zoom on focus. Nothing visible changes.

Validation: strict build, typecheck and all Jest suites; Playwright at 320 and 375px, default and 130% text: every round button's hit area is 44px, no horizontal overflow, no field under 16px.

No data, API, auth or schema impact. Revert the commit to roll back.

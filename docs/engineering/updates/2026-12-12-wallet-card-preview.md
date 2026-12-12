# Wallet card preview and theme icons

Codex restored the single sample card from the earlier Wallet on top of main 9597e3f5. The example uses MOVO's existing artwork and fictional data. Dark mode uses a plain canvas for the empty Cards tab except when scenery is enabled. The welcome artwork and other pages retain their existing treatment.

Active navigation defaults to the theme. Choosing a preset or custom accent also sets Navigation accent to App accent. Existing explicit plan preferences remain until a new accent is chosen. Eligible subscribers can opt back into the plan finish. Header icons retain the contrast-adjusted theme color.

The optimized build and 107 tests across eight focused suites passed. Chromium showed the expected icons and buttons at 430px (green), 390px (purple) and 320px (blue). Add card opened the account sheet for each. No physical device tests or deployment. Revert this commit to restore the prior preview and defaults.

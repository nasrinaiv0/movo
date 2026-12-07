# Match the current Menu tile edges on Home

Date 2026-12-07. Contributor Codex. Owner screenshot follow-up for PR #379.

Home's ordinary dashboard boxes, including Net worth and Money Flow, use the same flat, rounded edges as the current Menu tiles. Their background colors still follow the current theme. The Home balance feature retains its separate notched design. The rule applies during Home customization and respects the reference in both themes with Glass effect on or off.

The combined build passed with this stylesheet. Chromium compared all nine rendered surfaces with the current Menu tiles in four profiles at 320 and 390 pixels, in light and dark mode with the optional Glass effect enabled. Their border width, corner radius, shadows and blur matched. The change is CSS only and does not alter layout, accounting or stored settings. Revert the commit to restore the previous shared glass styling. Hosted verification remains required.

# Fit Home and tablet navigation labels

Contributor Codex. Based on `4dfdb5ed691aa39751889cbcf021f557779d5ca8`.

At 320 × 568 with the Largest text setting, the Home balance label and Expenses tile used ellipses. The compact Home rules reduce the gap beside the balance visibility button and the horizontal tile padding. Labels can wrap within their available space. The month pill, balance visibility button and card design retain their existing placement.

The tablet web rail cut through words in Transactions and Add transaction. It now sizes to the chosen text scale plus the existing padding. The 820 px viewport uses a 92 px rail at the Default text setting and about 112 px at Largest. Add transaction can wrap at its space. The native chrome rail has its own sizing and was outside this web layout check.

Chromium 156 compared the local production baseline and candidate with fictional records at 320 × 568 and 360 × 640 for Home, and at 768 × 1024 and 820 × 1180 for Transactions. The candidate showed the complete English labels in both themes and at Largest text, kept the balance control clear of the month pill, and had no horizontal document overflow. All measured tablet rail buttons were at least 44 × 44 px. The optimized production bundle and offline shell compiled, and six focused suites passed 47 tests. Hosted and physical device verification remain open.

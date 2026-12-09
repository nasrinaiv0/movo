# Transaction Search keyboard focus

Contributor Codex. Based on `b149d9aab2f8ae6b4b61cc64e037bf9ec06646da`.

Local Chromium with a fictional transaction reproduced two problems. Shift+Tab from the Search input focused Menu behind the dialog. Escape closed the dialog and left focus on the page body. The existing Search dialog now cycles focus through its current controls in both directions and restores the original Search button on close. A result opens the existing transaction details sheet with focus on its close control. Closing that sheet returns focus to Search. Browser Back uses the shared modal stack, and reduced-motion Search skips its animation and close delay.

The focused regression failed on the baseline. After the change, Search, App, Back navigation and translation checks passed all 97 tests across four suites. The production bundle and offline shell compiled successfully. Local Chromium 156 verified the built candidate at 390 × 844, 820 × 1180 and 1440 × 900 with fictional records. The checks exercised both Tab boundaries with and without results, Escape, Cancel, browser Back, focus transfer to transaction details, a visible focus ring and reduced motion. Hosted sign-in, the authenticated Owner Console, screen-reader behavior and physical devices require separate acceptance.

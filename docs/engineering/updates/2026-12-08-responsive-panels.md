# Responsive panels across MOVO window sizes

Date 2026-12-08. Contributor Codex. Based on main `06f7da61`.

Tablet and desktop used the same 480 px regular sheet and 696 px wide sheet, with most horizontal padding shared. The existing phone layout stays the default below 768 px. Tablet sheets use 548 px regular and 720 px wide limits with 22 px horizontal padding. Desktop sheets use 664 px regular and 920 px wide limits with 28 px horizontal padding. Confirmations use smaller limits. Screen gutters respect safe areas, and short windows reduce the top and bottom clearance and scroll the panel content.

Transaction and account composers keep the two-column layout when space permits. Transaction category chips stay inside the fields column. Import and Export use adjacent sections when the panel has enough space, while the import preview still spans both columns. The wide Plans panel uses two feature columns when they fit. The existing iOS visual viewport constrains tablet Search and confirmation dialogs. A separating fold caps a sheet to the selected pane.

Independent review covered cascade priority, scroll limits and foldable geometry. Chromium checked Search, period selection, transaction entry and details, confirmations, backups and Plans using fictional records at 320 × 640, 390 × 844, 820 × 1180, 1024 × 600 and 1280 × 460 with larger text, and 1440 × 900. Resizing a desktop window to tablet width preserved the open draft. A simulated 680 × 960 tabletop fold kept the tested sheets in the top 480 px pane. The strict production build passed all 2,076 tests in 306 suites. Physical device and hosted CI verification remain release checks.

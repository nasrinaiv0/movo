# Every card style on iPhone

Claude · branch `feat/iphone-card-styles-20261222`, to go into [#504](https://github.com/nasrinaiv0/movo/pull/504) · 22 to 23 December 2026 · Not merged, deployed or released

The owner asked for all card styles to be available in the iPhone app. Until now it left out the picture pack, Live and Premium pictures and loyalty card designs, because MOVO holds no licence for most of those pictures. The owner then asked for the One Piece, Demon Slayer and Jujutsu Kaisen pictures. Those belong to their publishers and no licence is on file, so they are not in the iPhone app. MOVO's own art fills every category instead. The web and Android keep what they had, and gain the new art.

## What changed

- **54 new pictures** in all eight categories: Premium (10), Live (6), Scenery (6), Characters (12), Dark (5), Gaming (4), Nature & Space (6) and Minimal (5). [How they are made](../../app-store/evidence/card-art-2026-12-22.md). 5.3 MB in total.
- **Saved choices are kept.** A picture chosen on the web keeps its saved id. iPhone shows a MOVO picture of the same category, always the same one.
- **Premium needs Gold.** On the free plan a Premium tile shows a preview with a lock and the plan's name. A card stops showing it if the plan ends, as with the other paid pictures.
- **Card network marks.** Visa is the whole word on every card, as on the web, because its icon is only a V (owner, 2026-12-23). The word also replaces that icon in account and credit card lists when a bank has no logo. Mastercard and JCB show their own icon from Google's icon service, like the banks. Amex, Discover and UnionPay show their short name. "American Express" in full used to run into the balance.
- **Loyalty cards** use each merchant's colours on iPhone too. 7-Eleven, Mercury Drug and Puregold get a different MOVO pattern there instead of coloured stripes.
- **Sharper on the free plan, every platform.** A full-size card used the 428-pixel tile picture because the plan switch for animation also chose the small file. It now uses the 1284-pixel picture; only the movement needs a plan.
- The trademark notice now shows under every Wallet filter on iPhone.

## Checks

- Full tests before the last small edits: 368 suites, 2,855 tests. The affected suites and typecheck were repeated after them.
- `npm run build:app-store` with its asset check, which compares all 114 files with their recorded hashes.
- Looked at in a browser with the iPhone rules on: every picture, twelve landscape and five upright cards with dark and light text, and the Card Style sheet in light and dark, with and without a plan.

## Not proven here

- A look on a real iPhone. The six Live loops play in Chromium; iPhone's own player has not run them.
- Legal clearance. The rights evidence in the App Review packet stays pending.
- Web and Android still offer the older picture pack and paid pictures of films, series and games without a licence on file. Nothing changed there; the owner has been told.

## Rollback

Revert the commit. Saved style ids are unchanged, except that a card set to one of the new `movo-…` pictures returns to its classic face.

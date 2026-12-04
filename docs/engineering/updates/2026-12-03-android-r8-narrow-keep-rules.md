# 2026-12-03 — Android R8: narrow Capacitor keep rules

## Purpose

The owner asked for Play Console's R8 report to reach 100%. Build 31 showed optimization 84%, obfuscation 86% and shrinking 86%.

100% is not achievable in any Android app. Manifest entry points, the WebView JavaScript bridge and code reached by reflection must stay unrenamed. Libraries (AndroidX, Play Billing, Kotlin) also ship keep rules the app cannot remove.

The largest rule MOVO controls is Capacitor's bundled consumer rule `-keep public class * extends com.getcapacitor.Plugin { *; }`, plus the app's own `-keep @CapacitorPlugin class * { *; }`. Together they keep every field and helper method of every plugin, so R8 can neither optimize, rename nor remove that code. The plugins are `MovoNative`, `MovoWindow`, `MovoSpeech`, App, Browser, Preferences, LocalNotifications and NativePurchases.

## Change

- **`android/build.gradle`** drops Capacitor's bundled consumer rules, through `androidComponents.finalizeDsl` on `:capacitor-android`.
  - `-PmovoCapacitorUpstreamKeepRules=true` keeps them; the experiment's baseline uses this.
- **`android/app/proguard-rules.pro`** keeps exactly what Capacitor reflects on, as read from the Capacitor 8 sources (`PluginManager`, `PluginHandle`, `Plugin`, `Bridge`):
  - **Class name and constructor:** each plugin's class name and public no-argument constructor (`Class.forName` from `capacitor.plugins.json`, then `getDeclaredConstructor().newInstance()`).
  - **Methods called by name:** public `@PluginMethod` methods on plugins and on `com.getcapacitor.Plugin` itself (`addListener`, `checkPermissions`, …), found with `getMethods()` and called by name.
  - **Callbacks:** `@PermissionCallback` / `@ActivityCallback` methods, found by name along the superclass chain.
  - **Annotations:** the annotation types and `RuntimeVisibleAnnotations`/`AnnotationDefault`.
  - Capacitor's rules for Cordova plugins and v2 `@NativePlugin` plugins are left out; MOVO has neither.
- **`-printconfiguration`** writes the merged rules to `android/app/build/outputs/r8-merged-configuration.txt`.
- **`scripts/r8/experiment.py`:**
  - **Baseline:** main `93904cf6` rules plus Capacitor's bundled rules, i.e. exactly what main ships.
  - **Candidate:** this branch. The candidate build fails unless the merged configuration contains the narrow rule and not the bundled `{ *; }` rule, so a Gradle override that silently stops applying cannot pass.
- **`ReleaseBridgeSmokeTest`** now also requires the reflected method names of `MovoSpeech` and `LocalNotifications`, including inherited `checkPermissions`/`requestPermissions`/`addListener`. It already covered MovoNative, MovoWindow, App, Preferences, Browser and NativePurchases, plus real vault, app-icon and window calls, on the minified release build.

`android.r8.strictFullModeForKeepRules` stays `false`. Turning it on is a separate change for the same workflow, as the AGP 9.5 note says.

## Tests

- `python3 -m unittest discover -s scripts/r8`: 68 tests, including new rule-check tests and a check of the committed rules file.
- No Android SDK is reachable from the authoring container (dl.google.com is blocked), so the Gradle override, R8 output, analyzer scores and emulator runs are proven only by the isolated R8 experiment workflow on this PR. Its paired emulator acceptance must pass for both baseline and candidate.

## Data and security

- No data, API or permission change.
- `MovoNativePlugin`'s vault methods remain reachable only through their `@PluginMethod` names. Its private helpers can now be renamed and inlined, which makes them harder to reverse-engineer, not easier to call.

## Rollback

Revert the commit. Alternatively, build with `-PmovoCapacitorUpstreamKeepRules=true` and restore the previous `-keep @CapacitorPlugin class * { *; }` line.

## Remaining release gates

- The R8 experiment workflow must be green on this head: both builds, the analyzer, and both emulator acceptance runs.
- The new Play Console percentages show only after a build with this change is uploaded. The expected gain is a few points, not 100%.
- A store-signed build has not been checked on a physical device.

## Follow-up (2026-12-03)
- Removed 15 `scripts/**/__pycache__/*.pyc` files committed by mistake and added `__pycache__/` and `*.pyc` to `.gitignore`. No behaviour change.
- `build-ios` on this PR failed in the iOS simulator smoke (`simctl launch` timed out after 180 s). This PR changes no iOS file, and the same smoke step also fails on `main` (`93904cf6`, `simctl openurl` timed out), so it is not caused by this change.

# Confirm a completed simulator shutdown

Codex · 2026-12-12 UTC · ci/confirm-simulator-shutdown · base 6febd31f

The [#423 iOS job on 43e2fb0d](https://github.com/nasrinaiv0/movo/actions/runs/49011854996/job/150752793738) passed compilation, iPhone smoke and visual acceptance. During cleanup CoreSimulator reported “Unable to shutdown device in current state: Shutdown” and exited 149. The unconditional second shutdown prevented the required iPad stages from running. This is distinct from the [#422 time limit](https://github.com/nasrinaiv0/movo/actions/runs/49010617616/job/150748629339), for which the affected job was requested again.

- `.github/workflows/ios-build.yml` calls the shutdown command in `scripts/ios-simulator-smoke.py` for the selected iPhone UDID. The helper is also used before the existing recovery boots. After status 149 and the specific already-stopped diagnostic, check the live device inventory. Only one matching available simulator in Shutdown state counts as complete. A missing, ambiguous, running or corrupt result fails. Other exit codes and timeouts propagate.
- No new retry, timeout increase, changed acceptance assertion, credential, app, entitlement or database operation. Roll back by reverting the change. Review the next hosted run for iPhone and iPad evidence. A macOS runner is required to validate the integration.
- `scripts/test-ios-simulator-smoke.py` reproduced missing behavior before implementation. Afterward, `python3 scripts/test-ios-simulator-smoke.py` passed 43 tests, including exact UDID selection and the subprocess status. `python3 -m unittest discover -s scripts -p 'test_*.py'` passed another 39. Both commands and `git diff --check` exited 0. No visual changes. Hosted checks, independent review and signed acceptance are separate.

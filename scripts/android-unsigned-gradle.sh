#!/usr/bin/env bash
# Use from android/ for builds and tests before any signing key is present.
set -euo pipefail
if [[ -n "${ANDROID_KEYSTORE_PATH:-}${ANDROID_KEY_PASSWORD:-}${ANDROID_KEYSTORE_PASSWORD:-}" ]]; then
  echo "::error::The unsigned Gradle runner refuses a signing environment"
  exit 1
fi
logs=$(mktemp -d "$RUNNER_TEMP/movo-gradle.XXXXXXXX")
for attempt in 1 2 3; do
  log="$logs/attempt-$attempt.log"
  if bash gradlew "$@" --no-daemon --stacktrace --max-workers=2 2>&1 | tee "$log"; then
    exit 0
  fi
  if (( attempt == 3 )); then exit 1; fi
  # Match the R8 experiment's 60/120 second backoff for confirmed Maven throttling.
  if grep -Eq "Could not (GET|HEAD) 'https://repo\.maven\.apache\.org/[^']+'\. Received status code 429\b" "$log"; then
    delay=$((attempt * 60))
  elif grep -Eqi 'HTTP response code: (429|502|503|504)|status code (429|502|503|504)|Read timed out|Connection reset' "$log"; then
    delay=$((attempt * 15))
  else
    exit 1
  fi
  echo "::warning::Gradle download failed on attempt $attempt/3. Waiting ${delay}s before retrying."
  sleep "$delay"
done
exit 1

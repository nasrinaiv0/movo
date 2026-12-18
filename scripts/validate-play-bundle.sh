#!/usr/bin/env bash
# Runs only after the temporary signing key has been removed.
set -euo pipefail
test -s "$1"
test "$(git rev-parse HEAD)" = "$GITHUB_SHA"
tool="$RUNNER_TEMP/bundletool.jar"
curl --fail --silent --show-error --location --retry 3 \
  https://github.com/google/bundletool/releases/download/1.18.3/bundletool-all-1.18.3.jar \
  -o "$tool"
# Python checks the pinned SHA-256 before executing the downloaded JAR.
python3 scripts/check_play_bundle.py "$tool" "$1" "$2" "$GITHUB_SHA" "${ARTWORK:-}"

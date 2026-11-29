#!/usr/bin/env bash
set -euo pipefail
# Read-only preflight: the caller supplies the actual AVD filesystem path.
path="${1:?AVD filesystem path required}"
minimum_kib=$((9 * 1024 * 1024))
available_kib=$(df -Pk -- "$path" | awk 'NR == 2 {print $4}')
[[ "$available_kib" =~ ^[0-9]+$ ]]
printf 'R8 emulator storage: %s KiB free; minimum %s KiB at %s\n' "$available_kib" "$minimum_kib" "$path"
if (( available_kib < minimum_kib )); then
  echo '::error::Insufficient disk space for default AVD userdata and boot overhead.' >&2
  exit 1
fi

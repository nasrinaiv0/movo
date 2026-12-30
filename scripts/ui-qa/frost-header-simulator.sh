#!/usr/bin/env bash
# Captures the pinned page header in Mobile Safari on an iPhone simulator (real WebKit, at the device's own scale),
# for a base build and a head build: Home with the grey winter scenery, at the top and scrolled under the header,
# in light and dark. QA copies of each build get one same-origin script that seeds the guest preferences before the
# app starts and then scrolls; the product build itself is not changed. No network access is needed beyond localhost.
# Usage: frost-header-simulator.sh <base-build-dir> <head-build-dir> <output-dir> [base|head|both]
set -euo pipefail
BASE_BUILD="$1"; HEAD_BUILD="$2"; OUT="$3"
VARIANT="${4:-both}"
case "$VARIANT" in base|head|both) ;; *) echo "Expected base, head or both" >&2; exit 2 ;; esac
READY_LIMIT="${READY_LIMIT:-150}"
SETTLE="${SETTLE:-20}"
mkdir -p "$OUT"
WORK="$(mktemp -d)"

qa_copy() { # $1 source build, $2 destination
  cp -R "$1" "$2"
  touch "$2/qa-ready"
  cat > "$2/qa-frost.js" <<'JS'
(function () {
  var q = new URLSearchParams(location.search);
  var theme = q.get('theme') === 'dark' ? 'dark' : 'light';
  var prefs = { theme: theme, scenery: 'snow-gray', onboarded: true, tutorialSeen: true, planWelcomeSeen: true,
    logsSeenAt: Date.now() + 1e9, legalAccepted: '2026-12-26', legalAcceptedRevision: '2026-12-26-r1' };
  localStorage.setItem('movo.preferences.scope.v1.guest', JSON.stringify({ version: 1, ownerId: null, stickers: [], prefs: prefs }));
  // Stay in one Safari tab. The host advances only after saving the previous screenshot.
  var current = location.search;
  function poll() {
    if (document.hidden) return setTimeout(poll, 1000);
    fetch('/qa-next.txt', {cache: 'no-store'}).then(function (res) {
      if (res.ok) return res.text();
    }).then(function (next) {
      if (!next || next === current || !next.startsWith('?theme=')) return setTimeout(poll, 1000);
      var target = new URLSearchParams(next);
      if (target.get('theme') !== theme) return location.replace('/' + next);
      current = next;
      position(target);
    }).catch(function () { setTimeout(poll, 1000); });
  }
  function position(target) {
    scrollTo(0, Number(target.get('y')));
    setTimeout(function () {
      fetch('/qa-ready?run=' + encodeURIComponent(target.get('run')), {cache: 'no-store'}).then(poll, poll);
    }, 2000);
  }
  var drawn = setInterval(function () {
    if (!document.querySelector('main.screen[data-view="Home"]')) return;
    clearInterval(drawn);
    setTimeout(function () { position(q); }, 4000);
  }, 250);
})();
JS
  # Load the seeding script before the app bundle (same origin, so the page's script policy allows it).
  perl -0pi -e 's#<head>#<head><script src="/qa-frost.js"></script>#' "$2/index.html"
  grep -q 'qa-frost.js' "$2/index.html"
}

PIDS=()
cleanup() { for pid in "${PIDS[@]}"; do kill "$pid" 2>/dev/null || true; done; }
start_server() {
  qa_copy "$1" "$WORK/$2"
  python3 -m http.server "$3" --bind 127.0.0.1 --directory "$WORK/$2" >/dev/null 2>>"$WORK/requests.log" &
  PIDS+=("$!")
}
trap cleanup EXIT
if [ "$VARIANT" != head ]; then start_server "$BASE_BUILD" base 8181; fi
if [ "$VARIANT" != base ]; then start_server "$HEAD_BUILD" head 8182; fi

UDID="$(xcrun simctl list devices available --json | python3 -c '
import json, re, sys
data = json.load(sys.stdin)["devices"]
best = None
for runtime, devices in data.items():
    m = re.search(r"iOS-(\d+)-(\d+)", runtime)
    if not m:
        continue
    version = (int(m.group(1)), int(m.group(2)))
    if version < (26, 0):
        continue
    for d in devices:
        name = d.get("name", "")
        if name.startswith("iPhone") and "Duo" not in name and d.get("isAvailable", True):
            rank = (version, "Pro" in name and "Max" not in name)
            if best is None or rank > best[0]:
                best = (rank, d["udid"], name, runtime)
if not best:
    sys.exit("No available iPhone simulator with iOS 26 or newer")
print(best[1]); print(best[2], best[3], file=sys.stderr)
')"
# Let Actions clean up this simulator even when boot or a later capture fails.
if [ -n "${GITHUB_OUTPUT:-}" ]; then
  printf 'device=%s\n' "$UDID" >> "$GITHUB_OUTPUT"
fi
xcrun simctl boot "$UDID" 2>/dev/null || true
xcrun simctl bootstatus "$UDID" -b
sleep "$SETTLE"

# CoreSimulator on the hosted Xcode 27 image can take minutes per command, sometimes times out (POSIX 60) and
# sometimes wedges: one capture once took 38 minutes and used up the job. A normal command needs under five. Stop
# each one at CALL_LIMIT, restart the simulator and try once more; a second failure still fails the job.
# macOS has no `timeout`, so perl arms the alarm and then becomes the command.
CALL_LIMIT="${CALL_LIMIT:-420}"
limited() { perl -e 'alarm shift; exec @ARGV or exit 127' "$CALL_LIMIT" "$@"; }
# A fixed wait photographed blank pages whenever the simulator answered quickly, so each capture waits for its page.
ready_count() { grep -cF "/qa-ready?run=${1##*run=} " "$WORK/requests.log" || true; }
shoot() {
  local before deadline
  before="$(ready_count "$1")"
  # Publish a complete command so Safari never reads a partial query.
  printf '%s' "$1" > "$WORK/$which/qa-next.tmp" || return
  mv "$WORK/$which/qa-next.tmp" "$WORK/$which/qa-next.txt" || return
  if [ "$open_tab" = yes ]; then
    limited xcrun simctl openurl "$UDID" "http://127.0.0.1:$port/$1" || return
    open_tab=no
  fi
  deadline=$((SECONDS + READY_LIMIT))
  until [ "$(ready_count "$1")" -gt "$before" ]; do
    if [ "$SECONDS" -ge "$deadline" ]; then echo "the page was not drawn within ${READY_LIMIT}s"; return 1; fi
    sleep 1
  done
  limited xcrun simctl io "$UDID" screenshot "$2"
}
# After a restart the simulator shows its Home screen, so the retry opens the page again before the screenshot.
capture() {
  shoot "$1" "$2" && return
  echo "restarting the simulator after a failed or stalled call for $(basename "$2")"
  rm -f "$2"
  limited xcrun simctl shutdown "$UDID" || true
  limited xcrun simctl boot "$UDID" || true
  limited xcrun simctl bootstatus "$UDID" -b
  sleep "$SETTLE"
  open_tab=yes
  shoot "$1" "$2"
}

for which in base head; do
  [ "$VARIANT" = both ] || [ "$VARIANT" = "$which" ] || continue
  open_tab=yes
  port=8181; [ "$which" = head ] && port=8182
  for theme in light dark; do
    for y in 0 260 330; do
      capture "?theme=$theme&y=$y&run=$which-$theme-$y" "$OUT/$which-$theme-$y.png"
      test -s "$OUT/$which-$theme-$y.png"
      echo "captured $which-$theme-$y"
    done
  done
done

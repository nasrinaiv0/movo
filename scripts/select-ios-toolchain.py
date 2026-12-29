#!/usr/bin/env python3
"""Select MOVO's stable Xcode and verify its SDKs before exporting DEVELOPER_DIR."""
import argparse
import glob
import os
import plistlib
import re
import subprocess

from ios_toolchain import BUILD, VERSION, matches_xcode


def stable_version(value):
    if not isinstance(value, str) or not re.fullmatch(r"\d+(?:\.\d+){0,2}", value):
        return None
    return tuple((list(map(int, value.split("."))) + [0, 0])[:3])


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--require-duo", action="store_true")
    parser.add_argument("--simulator", action="store_true")
    parser.add_argument("--watch-simulator", action="store_true")
    args = parser.parse_args()
    candidates = set()
    for app in glob.glob("/Applications/Xcode*.app"):
        try:
            # A versioned alias on the runner can resolve to a release candidate.
            actual = os.path.realpath(app)
            # Apple shipped 27C47 as final on Dec 14. The hosted runner retained
            # this directory name. Still require the exact binary and SDKs below.
            final_alias = (VERSION == "27.3" and BUILD == "27C47" and
                           actual == "/Applications/Xcode_27.3_Release_Candidate.app" and
                           app in (actual, "/Applications/Xcode_27.3.app", "/Applications/Xcode_27.3.0.app"))
            if not final_alias and re.search(r"beta|release[\s_.-]*candidate|rc\d*\.app|preview|[\r\n]", app + " " + actual, re.I):
                continue
            with open(os.path.join(app, "Contents", "Info.plist"), "rb") as source:
                value = plistlib.load(source).get("CFBundleShortVersionString")
            if stable_version(value) == stable_version(VERSION):
                candidates.add(os.path.join(actual, "Contents", "Developer"))
        except (OSError, ValueError, plistlib.InvalidFileException):
            continue

    for developer in sorted(candidates):
        env = {**os.environ, "DEVELOPER_DIR": developer}
        result = subprocess.run(["xcodebuild", "-version"], env=env, check=True, text=True, stdout=subprocess.PIPE)
        if matches_xcode(result.stdout):
            break
    else:
        raise SystemExit(f"Stable Xcode {VERSION} ({BUILD}) required. Check the xcode-27 runner image.")

    platforms = ["iphoneos"]
    if args.simulator or args.require_duo:
        platforms.append("iphonesimulator")
    if args.watch_simulator:
        platforms.append("watchsimulator")
    verified = []
    for platform in platforms:
        output = subprocess.run(["xcrun", "--sdk", platform, "--show-sdk-version"], env=env,
                                check=True, text=True, stdout=subprocess.PIPE).stdout.strip()
        if output != VERSION:
            raise SystemExit(f"Expected {platform} {VERSION} in Xcode {VERSION} ({BUILD}).")
        verified.append(f"{platform} {output}")

    summary = f"Selected stable Xcode {VERSION} ({BUILD}) with {', '.join(verified)}."
    print(summary)
    if os.environ.get("GITHUB_ENV"):
        with open(os.environ["GITHUB_ENV"], "a", encoding="utf-8") as target:
            target.write(f"DEVELOPER_DIR={developer}\n")
    if os.environ.get("GITHUB_STEP_SUMMARY"):
        with open(os.environ["GITHUB_STEP_SUMMARY"], "a", encoding="utf-8") as target:
            print(summary, file=target)
            if args.require_duo:
                print("Duo device and pose acceptance are separate.", file=target)


if __name__ == "__main__":
    main()

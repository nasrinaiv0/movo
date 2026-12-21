#!/usr/bin/env python3
"""Require stable Xcode and iOS 27 without changing minimum OS support."""
import argparse
import glob
import os
import plistlib
import re
import subprocess


def stable_version(value):
    if not isinstance(value, str) or not re.fullmatch(r"\d+(?:\.\d+){0,2}", value):
        return None
    return tuple((list(map(int, value.split("."))) + [0, 0])[:3])


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--require-duo", action="store_true")
    parser.add_argument("--simulator", action="store_true")
    args = parser.parse_args()
    candidates = []
    for app in glob.glob("/Applications/Xcode*.app"):
        try:
            with open(os.path.join(app, "Contents", "Info.plist"), "rb") as source:
                value = plistlib.load(source).get("CFBundleShortVersionString")
            version = stable_version(value)
            actual = os.path.realpath(app)
            # A runner alias named Xcode_27.x.app can point to a release candidate.
            if not version or version[0] != 27 or re.search(
                    r"beta|release[\s_.-]*candidate|rc\d*\.app|preview|[\r\n]", app + " " + actual, re.I):
                continue
            candidates.append((version, os.path.join(actual, "Contents", "Developer")))
        except (OSError, ValueError, plistlib.InvalidFileException):
            continue
    minimum = (27, 1, 0) if args.require_duo else (27, 0, 0)
    if not candidates or max(candidates)[0] < minimum:
        if args.require_duo:
            raise SystemExit("Duo acceptance requires Xcode 27.1 or later in the stable 27.x series")
        raise SystemExit("No stable Xcode 27 installation found. Use the xcode-27 runner.")
    version, developer = max(candidates)
    env = {**os.environ, "DEVELOPER_DIR": developer}
    subprocess.run(["xcodebuild", "-version"], env=env, check=True)
    summary = []
    for platform in (["iphoneos", "iphonesimulator"] if args.simulator else ["iphoneos"]):
        output = subprocess.run(["xcrun", "--sdk", platform, "--show-sdk-version"], env=env,
                                check=True, text=True, stdout=subprocess.PIPE).stdout.strip()
        sdk = stable_version(output)
        if not sdk or sdk[0] != 27 or sdk < minimum:
            raise SystemExit(f"Expected a compatible 27.x {platform} SDK. No SDK substitution allowed.")
        summary.append(f"{platform} {output}")
    print("Selected SDKs: " + ", ".join(summary))
    if os.environ.get("GITHUB_ENV"):
        with open(os.environ["GITHUB_ENV"], "a", encoding="utf-8") as target:
            target.write(f"DEVELOPER_DIR={developer}\n")
    if os.environ.get("GITHUB_STEP_SUMMARY"):
        with open(os.environ["GITHUB_STEP_SUMMARY"], "a", encoding="utf-8") as target:
            target.write(f"Selected stable Xcode {'.'.join(map(str,version))} ({', '.join(summary)}). "
                         + ("Duo toolchain available. Device and pose acceptance are separate.\n" if version >= (27,1,0)
                            else "Duo testing requires Xcode 27.1 or later.\n"))


if __name__ == "__main__":
    main()

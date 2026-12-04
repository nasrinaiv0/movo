#!/usr/bin/env python3
"""Isolated build/control + official R8 diagnostic analyzer. Always restores source files."""
import argparse
import hashlib
import json
import re
import os
import signal
from pathlib import Path
import shutil
import subprocess
import sys
import time
import urllib.request

from metrics import build_metrics, compare

# main before Capacitor's bundled keep rules were replaced by the app's narrower ones.
# The baseline build also passes -PmovoCapacitorUpstreamKeepRules=true, so it is
# exactly what main ships; the candidate is this checkout.
BASELINE = "93904cf648a1425f2f20fb7fb4d8c73447077548"
SKILL_COMMIT = "c72942584fff970dac86ced78b367fce0c441e52"
ANALYZER_R8 = "9.4.34"
ROOT = Path(__file__).resolve().parents[2]
ANDROID = ROOT / "android"
RULES = ANDROID / "app/proguard-rules.pro"
SETTINGS = ANDROID / "settings.gradle"
MERGED_RULES = ANDROID / "app/build/outputs/r8-merged-configuration.txt"
PRINT_CONFIGURATION = "-printconfiguration build/outputs/r8-merged-configuration.txt"
# Capacitor's bundled rule that keeps every member of every plugin; the candidate must not contain it.
UPSTREAM_BROAD_RULE = "-keep public class * extends com.getcapacitor.Plugin { *; }"
NARROW_RULE = "-keep public class * extends com.getcapacitor.Plugin { public <init>(); }"


def normalized_rules(text):
    """R8 configuration text with comments removed and whitespace collapsed, one string."""
    lines = [line.split("#", 1)[0] for line in text.splitlines()]
    return " ".join(" ".join(lines).split())


def check_candidate_rules(text):
    """Fail unless the merged R8 configuration has the narrow plugin rule and not Capacitor's broad one."""
    rules = normalized_rules(text)
    if NARROW_RULE not in rules:
        raise RuntimeError("Merged R8 configuration lacks the app's narrow Capacitor plugin rule")
    if UPSTREAM_BROAD_RULE in rules:
        raise RuntimeError("Capacitor's bundled { *; } plugin rule is still merged; the Gradle override did not apply")


def interrupt_experiment(signum, _frame):
    # GitHub sends SIGTERM when cancelling a step; allow finally to restore
    # temporary settings and rules instead of dying with a dirty checkout.
    raise KeyboardInterrupt(f"experiment interrupted by signal {signum}")


def command(args, log, cwd=ANDROID):
    with Path(log).open("w") as output:
        process = subprocess.Popen(args, cwd=cwd, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                                   text=True, start_new_session=True)
        try:
            for line in process.stdout:
                print(line, end="", flush=True)
                output.write(line)
            if process.wait():
                raise subprocess.CalledProcessError(process.returncode, args)
        except BaseException:
            if process.poll() is None:
                try:
                    os.killpg(process.pid, signal.SIGTERM)
                    process.wait(timeout=5)
                except subprocess.TimeoutExpired:
                    os.killpg(process.pid, signal.SIGKILL)
                    process.wait()
                except ProcessLookupError:
                    process.wait()
            raise
        finally:
            process.stdout.close()


MAVEN_CENTRAL_RATE_LIMIT = re.compile(
    r"Could not (?:GET|HEAD) 'https://repo\.maven\.apache\.org/[^']+'\. Received status code 429\b"
)


def build_with_repository_backoff(args, log):
    """Keep each Gradle failure and retry only a confirmed Maven Central rate limit."""
    for delay in (60, 120):
        try:
            command(args, log)
            return
        except subprocess.CalledProcessError:
            if not MAVEN_CENTRAL_RATE_LIMIT.search(log.read_text(errors="replace")):
                raise
            log.rename(log.with_name(f"build-rate-limited-{delay}s.log"))
            print(f"Maven Central returned HTTP 429. Waiting {delay}s before trying the same Gradle build.", flush=True)
            time.sleep(delay)
    command(args, log)


def fetch_skill(destination):
    destination.mkdir(parents=True, exist_ok=True)
    paths = ["SKILL.md", "references/FULL_BUILD_CONFIG_ANALYZER.md", "references/INSPECT-RULES.md",
             "references/REPORT_FORMAT.md", "scripts/convert_pb_to_json.py", "scripts/analyze.py", "scripts/keep_radius_pb2.py"]
    provenance = {"repository": "https://github.com/android/skills", "commit": SKILL_COMMIT, "sha256": {}}
    for path in paths:
        url = f"https://raw.githubusercontent.com/android/skills/{SKILL_COMMIT}/performance/r8-analyzer/{path}"
        with urllib.request.urlopen(url, timeout=60) as response:
            data = response.read()
        target = destination / path
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(data)
        provenance["sha256"][path] = hashlib.sha256(data).hexdigest()
    (destination / "provenance.json").write_text(json.dumps(provenance, indent=2) + "\n")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--mode", choices=["default", "analyzer"], required=True)
    parser.add_argument("--output", type=Path, default=ROOT / "tmp/r8-experiment")
    args = parser.parse_args()
    output = args.output.resolve()
    output.mkdir(parents=True, exist_ok=True)
    original_rules, original_settings = RULES.read_bytes(), SETTINGS.read_bytes()
    baseline = subprocess.check_output(["git", "show", BASELINE + ":android/app/proguard-rules.pro"], cwd=ROOT)
    source = subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=ROOT, text=True).strip()
    # Only the keep rules differ: the baseline uses main's rules plus Capacitor's bundled
    # consumer rules; runtime/test infrastructure is identical in both builds.
    if PRINT_CONFIGURATION not in original_rules.decode():
        raise RuntimeError("Candidate rules must print the merged configuration for verification")
    if b"com.android.tools:r8:" in original_settings:
        raise RuntimeError("Refuse to overwrite an existing R8 override")
    skill = output / "official-skill"
    if args.mode == "analyzer":
        fetch_skill(skill)
    try:
        if args.mode == "analyzer":
            override = ("pluginManagement {\n  buildscript {\n    repositories { google(); mavenCentral() }\n"
                        f"    dependencies {{ classpath('com.android.tools:r8:{ANALYZER_R8}') }}\n  }}\n}}\n")
            SETTINGS.write_bytes(override.encode() + original_settings)
        for label, rules in (("baseline", baseline), ("candidate", original_rules)):
            folder = output / args.mode / label
            if folder.exists():
                shutil.rmtree(folder)
            folder.mkdir(parents=True)
            RULES.write_bytes(rules)
            (folder / "proguard-rules.pro").write_bytes(rules)
            report_dir = ANDROID / "tmp/r8analysis"
            if report_dir.exists():
                shutil.rmtree(report_dir)
            report_dir.mkdir(parents=True)
            tasks = [":app:clean", ":app:assembleRelease", ":app:bundleRelease"]
            if args.mode == "default":
                tasks.append(":app:assembleReleaseAndroidTest")
            gradle = ["bash", "gradlew", *tasks, "--no-daemon", "--stacktrace", "--no-build-cache", "--rerun-tasks", "-PmovoR8ReleaseSmoke=true"]
            if label == "baseline":
                gradle.append("-PmovoCapacitorUpstreamKeepRules=true")
            if args.mode == "analyzer":
                gradle.append("-Dcom.android.tools.r8.dumpkeepradiustodirectory=" + str(report_dir))
            build_with_repository_backoff(gradle, folder / "build.log")
            shutil.copy2(ANDROID / "app/build/outputs/apk/release/app-release.apk", folder)
            shutil.copy2(ANDROID / "app/build/outputs/bundle/release/app-release.aab", folder)
            if args.mode == "default":
                shutil.copy2(ANDROID / "app/build/outputs/apk/androidTest/release/app-release-androidTest.apk", folder)
            shutil.copytree(ANDROID / "app/build/outputs/mapping/release", folder / "r8")
            if label == "candidate":
                if not MERGED_RULES.exists():
                    raise RuntimeError("R8 did not print the merged configuration")
                shutil.copy2(MERGED_RULES, folder / "r8-merged-configuration.txt")
                check_candidate_rules(MERGED_RULES.read_text())
            if args.mode == "analyzer":
                if not list(report_dir.glob("*.pb")):
                    raise RuntimeError("R8 analyzer produced no proto; no placeholder scores permitted")
                shutil.copytree(report_dir, folder / "analysis")
                command([sys.executable, str(skill / "scripts/convert_pb_to_json.py"), str(folder / "analysis"),
                         str(folder / "analysis/keepruleradius.json")], folder / "convert.log", ROOT)
                decoded = json.loads((folder / "analysis/keepruleradius.json").read_text())
                if int(decoded.get("build_info", {}).get("live_class_count", 0)) <= 0 or not decoded.get("keep_rule_blast_radius_table"):
                    raise RuntimeError("Analyzer proto has no live classes/rules; refuse meaningless scores")
                command([sys.executable, str(skill / "scripts/analyze.py"), str(folder / "analysis/keepruleradius.json")], folder / "analyze.log", ROOT)
            metrics = build_metrics(folder, args.mode, label, source, hashlib.sha256(rules).hexdigest())
            if args.mode == "analyzer" and metrics["r8_version"] != ANALYZER_R8:
                raise RuntimeError("Temporary R8 override was not used")
            # Keep measured results reviewable in text logs as well as the ZIP.
            # This includes real analyzer scores/impact and artifact hashes.
            print(json.dumps(metrics, indent=2), flush=True)
        print(json.dumps(compare(output, args.mode), indent=2))
    finally:
        RULES.write_bytes(original_rules)
        SETTINGS.write_bytes(original_settings)
        if RULES.read_bytes() != original_rules or SETTINGS.read_bytes() != original_settings:
            raise RuntimeError("Failed to restore original Gradle settings/keep rules")


if __name__ == "__main__":
    signal.signal(signal.SIGTERM, interrupt_experiment)
    main()

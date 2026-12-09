#!/usr/bin/env python3
"""Run the required MOVO native launch/deep-link smoke test on a GitHub macOS runner.

Linux/Vercel Sandbox can unit-test the orchestration, but only a macOS runner can
execute xcrun and establish that the iOS app actually launched.
"""
import argparse
import json
import os
import re
import subprocess
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from native_evidence import EvidenceError, fresh_capture_destination, require_png


BUNDLE_ID = "com.nasrinai.movo"
SMOKE_LOG_URL = "movo://log?src=siri_shortcut&amount=12.34&merchant=Simulator%20Test"
# Hosted-runner evidence (2026-12-08, 117 launches on macos-26 / Xcode 26.6): 26 of 27
# launch timeouts and every slow (60-177 s) launch started no more than 42 s after
# `bootstatus -b` returned; fast launches had a median gap of 63 s. bootstatus reports
# "booted" while SpringBoard and launch services are still settling, so MOVO waits until
# this many seconds have passed since boot (an install in between counts toward it).
POST_BOOT_SETTLE_SECONDS = 60


class SmokeFailure(Exception):
    def __init__(self, message, *, timed_out=False):
        super().__init__(message)
        self.timed_out = timed_out


def run_command(args, timeout):
    print("+", " ".join(args), flush=True)
    try:
        result = subprocess.run(args, text=True, capture_output=True, timeout=timeout, check=False)
    except subprocess.TimeoutExpired as error:
        raise SmokeFailure(f"{args[0]} {args[1:]} timed out after {timeout}s", timed_out=True) from error
    if result.stdout and args[1:3] != ["simctl", "bootstatus"]:
        print(result.stdout[-3000:], flush=True)
    if result.returncode:
        details = (result.stderr or result.stdout or "").strip()[-3000:]
        raise SmokeFailure(f"{args} exited {result.returncode}: {details}")
    return result.stdout


def choose_iphone(simulator_json, family="iphone"):
    try:
        data = json.loads(simulator_json)
        phones = []
        for runtime, devices in data["devices"].items():
            # Prefer the newest installed iOS runtime. The runner may ship older
            # runtimes that don't match the selected Xcode version.
            match = re.search(r"(?:^|[.])iOS[- ](\d+)[._-](\d+)", runtime)
            version = tuple(map(int, match.groups())) if match else (-1, -1)
            for device in devices:
                name = device.get("name", "")
                matches = ("iPad" in name if family == "ipad" else "iPhone" in name and (family != "duo" or "Duo" in name))
                if (device.get("isAvailable") and matches
                        and device.get("udid")):
                    phones.append({**device, "_runtime": runtime, "_version": version})
    except (ValueError, KeyError, TypeError, AttributeError) as error:
        raise SmokeFailure("Could not parse available CoreSimulator devices") from error
    if not phones:
        label = "iPhone" if family == "iphone" else family
        raise SmokeFailure(f"No available {label} Simulator on the macOS runner")
    return sorted(
        phones,
        key=lambda device: (
            -device["_version"][0],
            -device["_version"][1],
            device.get("state") != "Booted",
            device.get("name", ""),
        ),
    )[0]



def settle_after_boot(booted_at, *, clock=time.monotonic, sleeper=time.sleep,
                      minimum=POST_BOOT_SETTLE_SECONDS):
    """Wait until `minimum` seconds have passed since bootstatus returned; never shorten a launch timeout."""
    if booted_at is None:
        return 0
    remaining = int(minimum - (clock() - booted_at) + 0.999)
    if remaining <= 0:
        return 0
    print(f"Letting the simulator settle {remaining}s after boot before launching MOVO.", flush=True)
    sleeper(remaining)
    return remaining


def recover_stalled_simulator(device_id, *, runner=run_command):
    """Restart the selected disposable simulator without erasing installed data."""
    runner(["xcrun", "simctl", "shutdown", device_id], timeout=90)
    runner(["xcrun", "simctl", "boot", device_id], timeout=90)
    runner(["xcrun", "simctl", "bootstatus", device_id, "-b"], timeout=450)


def report_launch_timeout_context(device_id, attempt):
    """Record bounded registration and process evidence before resetting the simulator."""
    def probe(*args):
        try:
            return subprocess.run(["xcrun", "simctl", *args], text=True, capture_output=True,
                                  errors="replace", timeout=12, check=False)
        except (OSError, subprocess.TimeoutExpired):
            return None

    container = probe("get_app_container", device_id, BUNDLE_ID, "app")
    registration = "confirmed" if container and container.returncode == 0 and container.stdout.strip() else "unconfirmed"
    services = probe("spawn", device_id, "launchctl", "list")
    job_status = "unavailable"
    if services and services.returncode == 0:
        job_status = "not listed"
        for line in services.stdout.splitlines():
            fields = line.split(maxsplit=2)
            if len(fields) != 3:
                continue
            pid, status, label = fields
            if label == BUNDLE_ID or label.startswith(f"application.{BUNDLE_ID}."):
                if pid.isdecimal():
                    job_status = "listed with a PID"
                    break
                job_status = f"listed without a PID (exit status {status})" if re.fullmatch(r"-?\d+", status) else "listed without a PID"
    print(f"MOVO launch timeout attempt {attempt}: app container {registration}, "
          f"simulator launchd job {job_status}.", flush=True)


def launch_with_cold_boot_retry(device_id, *, runner=run_command, sleeper=time.sleep, recovery=None,
                                booted_at=None, clock=time.monotonic, on_timeout=None):
    """Cold restart the disposable CI simulator after one launch timeout.

    A booted simulator can retain stuck launch services after first-boot migration;
    sleeping and repeating the same launch does not reset those services. Preserve
    the installed app, require shutdown/boot/bootstatus to succeed, then retry once.
    Never recover a nonzero launch exit, which may represent an app crash. A second
    timeout still fails CI; deep-link and screenshot checks remain mandatory.

    Both attempts start only after the simulator has settled since its last boot
    (POST_BOOT_SETTLE_SECONDS); launching straight after bootstatus is what hung.
    """
    launch = ["xcrun", "simctl", "launch", device_id, BUNDLE_ID]
    settle_after_boot(booted_at, clock=clock, sleeper=sleeper)
    for attempt in (1, 2):
        try:
            runner(launch, timeout=180)
            return
        except SmokeFailure as error:
            if error.timed_out and on_timeout:
                on_timeout(device_id, attempt)
            if not error.timed_out or attempt == 2:
                raise
            print("::warning::CoreSimulator launch timed out on first attempt; "
                  "cold restarting the disposable simulator before one final launch.", flush=True)
            if recovery is None:
                recover_stalled_simulator(device_id, runner=runner)
            else:
                recovery(device_id)
            # The restart just finished booting: give it the full settle time.
            sleeper(POST_BOOT_SETTLE_SECONDS)
    raise SmokeFailure("Simulator launch did not complete")


def capture_screenshot_with_timeout_retry(device_id, screenshot, *, runner=run_command, sleeper=time.sleep):
    """Retry one CoreSimulator screenshot timeout without masking repeat failures.

    App install, launch and deep-link failures remain hard failures. A second
    screenshot timeout or a non-timeout error still fails the iOS CI gate.
    """
    command = ["xcrun", "simctl", "io", device_id, "screenshot", screenshot]
    for attempt in (1, 2):
        try:
            runner(command, timeout=90)
            return
        except SmokeFailure as error:
            if not error.timed_out or attempt == 2:
                raise
            print("::warning::CoreSimulator screenshot timed out; "
                  "waiting 15 seconds and retrying once.", flush=True)
            sleeper(15)
    raise SmokeFailure("Simulator screenshot failed after bounded retries")


def capture_screenshot_with_one_cold_recovery(device_id, app, screenshot, *,
                                               runner=run_command, sleeper=time.sleep, clock=time.monotonic):
    """Recover from a stuck CoreSimulator screenshot service at most once.

    A successful launch and deep link is never enough on its own: this CI smoke
    requires a screenshot from the same app after the recovery. Non-timeout
    errors, installation failures and failed reboots must still fail the job.
    """
    try:
        capture_screenshot_with_timeout_retry(device_id, screenshot, runner=runner, sleeper=sleeper)
        return
    except SmokeFailure as error:
        if not error.timed_out:
            raise
    print("::warning::CoreSimulator screenshot service stalled twice; "
          "cold restarting the disposable simulator and repeating full native smoke once.", flush=True)
    runner(["xcrun", "simctl", "shutdown", device_id], timeout=90)
    runner(["xcrun", "simctl", "boot", device_id], timeout=90)
    runner(["xcrun", "simctl", "bootstatus", device_id, "-b"], timeout=450)
    booted_at = clock()
    runner(["xcrun", "simctl", "install", device_id, app], timeout=180)
    launch_with_cold_boot_retry(device_id, runner=runner, sleeper=sleeper, booted_at=booted_at, clock=clock)
    sleeper(5)
    runner(["xcrun", "simctl", "openurl", device_id,
            SMOKE_LOG_URL], timeout=90)
    sleeper(3)
    # The screenshot remains mandatory after restart; a second stall fails CI.
    capture_screenshot_with_timeout_retry(device_id, screenshot, runner=runner, sleeper=sleeper)


def open_log_url_with_one_cold_recovery(device_id, app, *,
                                        runner=run_command, sleeper=time.sleep, clock=time.monotonic):
    """Require the native log deep link to complete, with one timeout-only reset.

    A hung CoreSimulator may time out after app launch while processing simctl
    openurl. A *disposable CI simulator* may be cold restarted once. This test
    URL carries no real account or payment; do not use this retry pattern for
    production financial transactions or one-time OAuth codes.

    Non-timeout errors, failed reboot/install/launch, or a second URL timeout
    fail CI. Screenshot verification remains separately mandatory.
    """
    command = ["xcrun", "simctl", "openurl", device_id, SMOKE_LOG_URL]
    try:
        runner(command, timeout=90)
        return
    except SmokeFailure as error:
        if not error.timed_out:
            raise
    print("::warning::CoreSimulator openurl timed out after native launch; "
          "cold restarting this disposable iOS simulator and retrying once.", flush=True)
    runner(["xcrun", "simctl", "shutdown", device_id], timeout=90)
    runner(["xcrun", "simctl", "boot", device_id], timeout=90)
    runner(["xcrun", "simctl", "bootstatus", device_id, "-b"], timeout=450)
    booted_at = clock()
    runner(["xcrun", "simctl", "install", device_id, app], timeout=180)
    launch_with_cold_boot_retry(device_id, runner=runner, sleeper=sleeper, booted_at=booted_at, clock=clock)
    sleeper(5)
    runner(command, timeout=90)


def smoke(app, screenshot, family="iphone"):
    if not os.path.isdir(app):
        raise SmokeFailure(f"Simulator .app is missing: {app}")
    device = choose_iphone(run_command(["xcrun", "simctl", "list", "devices", "available", "--json"], 30), family)
    device_id = device["udid"]
    print(f"Simulator selected: {device['name']} ({device_id}), "
          f"runtime={device.get('_runtime')}, state={device.get('state')}", flush=True)
    if device.get("state") != "Booted":
        run_command(["xcrun", "simctl", "boot", device_id], 90)
    print("Waiting for complete CoreSimulator first boot (up to 10 minutes).", flush=True)
    run_command(["xcrun", "simctl", "bootstatus", device_id, "-b"], 600)
    booted_at = time.monotonic()
    run_command(["xcrun", "simctl", "install", device_id, app], 180)
    launch_with_cold_boot_retry(device_id, booted_at=booted_at, on_timeout=report_launch_timeout_context)
    time.sleep(5)
    open_log_url_with_one_cold_recovery(device_id, app)
    time.sleep(3)
    try:
        fresh_capture_destination(screenshot)
        capture_screenshot_with_one_cold_recovery(device_id, app, screenshot)
        require_png(screenshot)
    except (EvidenceError, OSError) as error:
        raise SmokeFailure(f"Invalid iOS screenshot evidence: {error}") from error
    print("Native iOS app installed, launched, received a deep link, and captured a screenshot.")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--app", required=True)
    parser.add_argument("--screenshot", required=True)
    parser.add_argument("--device-family", choices=["iphone", "ipad", "duo"], default="iphone")
    args = parser.parse_args()
    try:
        smoke(args.app, args.screenshot, args.device_family)
    except SmokeFailure as error:
        print(f"::error::MOVO iOS simulator smoke failed: {error}", file=sys.stderr)
        # A failed screenshot is still a failure; no step is marked successful.
        try:
            diagnostic = run_command(["xcrun", "simctl", "list", "devices"], 20)
            print("CoreSimulator devices at failure:\n" + diagnostic[-2500:], file=sys.stderr)
        except SmokeFailure as diagnostic_error:
            print(f"CoreSimulator diagnostic unavailable: {diagnostic_error}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())

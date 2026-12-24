#!/usr/bin/env python3
"""Run the required MOVO native launch/deep-link smoke test on a GitHub macOS runner.

Linux/Vercel Sandbox can unit-test the orchestration, but only a macOS runner can
execute xcrun and establish that the iOS app actually launched.
"""
import argparse
from collections import deque
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from ios_toolchain import VERSION as SDK_VERSION
from native_evidence import EvidenceError, fresh_capture_destination, require_png


BUNDLE_ID = "com.nasrinai.movo"
SMOKE_LOG_URL = "movo://log?src=siri_shortcut&amount=12.34&merchant=Simulator%20Test"
# Hosted-runner evidence (2026-12-08, 117 launches on macos-26 / Xcode 26.6): 26 of 27
# launch timeouts and every slow (60-177 s) launch started no more than 42 s after
# `bootstatus -b` returned; fast launches had a median gap of 63 s. bootstatus reports
# "booted" while SpringBoard and launch services are still settling, so MOVO waits until
# this many seconds have passed since boot (an install in between counts toward it).
POST_BOOT_SETTLE_SECONDS = 60


# iOS Reduce Motion on the disposable simulator (2026-12-15). With the owner's holiday theme and falling snow on,
# Home runs dozens of never-ending animations; on hosted iPad simulators every XCTest accessibility snapshot then
# took 30-60 s, so the guest admission budget ran out while MOVO was already on Home with Menu enabled. MOVO turns
# that motion off under Reduce Motion (lib/motion.js canAnimate, iosInterface `ios-reduce-motion`), so the acceptance
# test checks the same screens and controls on an idle WebView. Animated rendering stays covered by the web tests.
REDUCE_MOTION_DEFAULTS = ["defaults", "write", "com.apple.Accessibility", "ReduceMotionEnabled", "-bool", "true"]


def enable_reduce_motion(device_id, *, runner=None, sleeper=time.sleep):
    """Turn on Reduce Motion for the booted simulator, before MOVO is installed or launched."""
    runner = runner or run_command
    command = ["xcrun", "simctl", "spawn", device_id, *REDUCE_MOTION_DEFAULTS]
    try:
        runner(command, 60)
    except SmokeFailure as error:
        if not error.timed_out:
            raise
        # Repeating this defaults write is safe even if the first process completed.
        print("::warning::Reduce Motion setup timed out. Restarting the simulator once.", flush=True)
        recover_stalled_simulator(device_id, runner=runner)
        sleeper(POST_BOOT_SETTLE_SECONDS)
        runner(command, 60)


class SmokeFailure(Exception):
    def __init__(self, message, *, timed_out=False, returncode=None):
        super().__init__(message)
        self.timed_out = timed_out
        self.returncode = returncode


def run_command(args, timeout):
    print("+", " ".join(args), flush=True)
    try:
        result = subprocess.run(args, text=True, capture_output=True, timeout=timeout, check=False)
    except subprocess.TimeoutExpired as error:
        raise SmokeFailure(f"{args[0]} {args[1:]} timed out after {timeout}s", timed_out=True) from error
    private_path = args[1:3] == ["simctl", "get_app_container"]
    if result.stdout and not private_path and args[1:3] != ["simctl", "bootstatus"]:
        print(result.stdout[-3000:], flush=True)
    if result.returncode:
        if private_path:
            raise SmokeFailure(f"Simulator app registration check exited {result.returncode}",
                               returncode=result.returncode)
        details = (result.stderr or result.stdout or "").strip()[-3000:]
        raise SmokeFailure(f"{args} exited {result.returncode}: {details}", returncode=result.returncode)
    return result.stdout


def choose_iphone(simulator_json, family="iphone"):
    try:
        data = json.loads(simulator_json)
        phones = []
        for runtime, devices in data["devices"].items():
            match = re.search(r"(?:^|[.])iOS[- ](\d+)[._-](\d+)", runtime)
            version = tuple(map(int, match.groups())) if match else (-1, -1)
            for device in devices:
                name = device.get("name", "")
                if family == "duo":
                    matches = "iPhone Duo" in name and version >= (27, 1)
                elif family == "ipad":
                    matches = "iPad" in name
                else:
                    matches = "iPhone" in name and "Duo" not in name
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
            # Use the matching runtime ahead of any newer previews installed on the host.
            device["_version"] != tuple(map(int, SDK_VERSION.split("."))),
            -device["_version"][0],
            -device["_version"][1],
            device.get("name") != "iPhone 17 Pro Max",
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


# One hosted shutdown can take minutes, both after the tests (ab230f21) and while recovering a simulator that has
# already stopped answering (d5b2e35e: MOVO was never launched). It is still required, and a timeout still fails.
SHUTDOWN_SECONDS = 300


def shutdown_device(device_id, *, runner=run_command, timeout=SHUTDOWN_SECONDS):
    """XCTest can shut down the target before cleanup. Confirm the exact UDID in that case."""
    try:
        runner(["xcrun", "simctl", "shutdown", device_id], timeout=timeout)
    except SmokeFailure as error:
        if error.returncode != 149 or "Unable to shutdown device in current state: Shutdown" not in str(error):
            raise
        raw = runner(["xcrun", "simctl", "list", "devices", "available", "--json"], timeout=30)
        try:
            states = [device["state"] for runtime in json.loads(raw)["devices"].values()
                      for device in runtime if device["udid"] == device_id]
        except (ValueError, KeyError, TypeError, AttributeError) as parse_error:
            raise SmokeFailure("Cannot confirm CoreSimulator shutdown state") from parse_error
        if states != ["Shutdown"]:
            raise
        print(f"Confirmed {device_id} is already shut down.", flush=True)


def recover_stalled_simulator(device_id, *, runner=run_command):
    """Restart the selected disposable simulator without erasing installed data."""
    shutdown_device(device_id, runner=runner)
    runner(["xcrun", "simctl", "boot", device_id], timeout=90)
    runner(["xcrun", "simctl", "bootstatus", device_id, "-b"], timeout=450)


def report_test_failures(log):
    """The printed tail can start after the failure, so repeat every assertion where the checks API can read it."""
    with log.open(errors="replace") as output:
        failures = [line.strip()[:400] for line in output if ": error: -[" in line]
    if failures:
        text = "%0A".join(line.replace("%", "%25") for line in dict.fromkeys(failures[:20]))
        print("::error title=Failed XCTest assertions::" + text, flush=True)


def export_attachments(result, screenshots, *, runner=run_command):
    """Copy the pictures out of a finished result. A loaded Mac can need longer than the first limit (run 51067478193)."""
    export = ["xcrun", "xcresulttool", "export", "attachments", "--path", str(result), "--output-path", str(screenshots)]
    try:
        runner(export, timeout=90)
    except SmokeFailure as error:
        if not error.timed_out:
            raise
        print("::warning::Exporting the XCTest pictures timed out. Trying once more with a longer limit.", flush=True)
        shutil.rmtree(screenshots, ignore_errors=True)
        runner(export, timeout=240)


def run_xctest_with_bootstrap_retry(device_id, derived_data, result_root, evidence, *,
                                   require_duo=False, xcodebuild=subprocess.run, runner=run_command, sleeper=time.sleep):
    """Retry one killed or stalled XCTest runner only during startup, before any suite or case starts."""
    for attempt in (1, 2):
        attempt_dir = evidence / f"attempt-{attempt}"
        attempt_dir.mkdir(parents=True)
        result = result_root / f"attempt-{attempt}.xcresult"
        result.parent.mkdir(parents=True, exist_ok=True)
        log = attempt_dir / "native-visual.log"
        action = "test" if attempt == 1 else "test-without-building"
        with log.open("w") as output:
            status = xcodebuild([
                "xcodebuild", "-project", "ios/App/App.xcodeproj", "-scheme", "MOVOVisualAcceptance",
                "-configuration", "Debug", "-destination", f"platform=iOS Simulator,id={device_id}",
                "-derivedDataPath", str(derived_data), "-resultBundlePath", str(result),
                "-parallel-testing-enabled", "NO", "CODE_SIGNING_ALLOWED=YES",
                "CODE_SIGNING_REQUIRED=NO", "CODE_SIGN_STYLE=Manual", "CODE_SIGN_IDENTITY=-",
                "DEVELOPMENT_TEAM=", "PROVISIONING_PROFILE_SPECIFIER=",
                *(["OTHER_SWIFT_FLAGS=$(inherited) -D MOVO_REQUIRE_DUO"] if require_duo else []),
                action,
            ], stdout=output, stderr=subprocess.STDOUT, check=False).returncode
        with log.open(errors="replace") as output:
            print("".join(deque(output, maxlen=120)), flush=True)
        screenshots = attempt_dir / "native-attachments"
        if result.is_dir():
            try:
                export_attachments(result, screenshots, runner=runner)
            except SmokeFailure as error:
                if status == 0:
                    raise
                print(f"::warning::Could not export failed XCTest attachments: {error}", flush=True)
        if status:
            report_test_failures(log)
        if status == 0:
            for screenshot in screenshots.rglob("*.png"):
                try:
                    require_png(screenshot)
                except EvidenceError as error:
                    print(f"::warning::Invalid XCTest screenshot: {error}", flush=True)
                else:
                    return
            raise SmokeFailure("XCTest did not produce a valid PNG screenshot attachment")
        output = log.read_text(errors="replace")
        retry = (
            attempt == 1
            and status == 65
            and re.search(
                r"^[ \t]*MOVOVisualAcceptance-Runner \(\d+\) encountered an error "
                r"(?:.*Early unexpected exit, operation never finished bootstrapping"
                r".*Test crashed with signal kill (?:before establishing connection|while preparing to run tests)\.\)\)"
                r"|\(The test runner crashed while preparing to run tests: MOVOVisualAcceptance-Runner "
                r"at -\[XCTWaiter\(StallHandling\) handleStalledWait:\]\))\s*$",
                output, re.MULTILINE,
            )
            and not re.search(
                r"\bTest (?:Case|Suite) [^\n]*\b(?:started|passed|failed|skipped)\b"
                r"|\bXCT(?:Assert\w*|Fail)\b|[1-9]\d* tests?, with", output, re.IGNORECASE,
            )
        )
        if not retry:
            raise SmokeFailure(f"XCTest failed on attempt {attempt} with exit status {status}")
        if result.is_dir():
            try:
                summary = runner(["xcrun", "xcresulttool", "get", "test-results", "summary",
                                  "--path", str(result)], timeout=15)
                (attempt_dir / "bootstrap-summary.txt").write_text(summary[:16384])
            except SmokeFailure as error:
                print(f"::warning::Could not read the failed XCTest summary: {error}", flush=True)
        print("::warning::XCTest runner failed during startup. Restarting the selected simulator for one retry.",
              flush=True)
        recover_stalled_simulator(device_id, runner=runner)
        sleeper(POST_BOOT_SETTLE_SECONDS)


def report_launch_timeout_context(device_id, attempt):
    """Classify a stalled simulator separately from a failed app without logging private output."""
    def probe(*args):
        try:
            result = subprocess.run(["xcrun", "simctl", *args], text=True, capture_output=True,
                                    errors="replace", timeout=12, check=False)
        except subprocess.TimeoutExpired:
            return "", "timed out"
        except OSError:
            return "", "unavailable"
        return (result.stdout, None) if result.returncode == 0 else ("", "failed")

    container, error = probe("get_app_container", device_id, BUNDLE_ID, "app")
    registration = error or ("confirmed" if container.strip() else "unconfirmed")
    services, _ = probe("spawn", device_id, "launchctl", "list")
    job_status = "unavailable"
    failed = False
    for line in services.splitlines():
        fields = line.split(maxsplit=2)
        if len(fields) != 3 or not (fields[0].isdecimal() or fields[0] == "-"):
            continue
        pid, status, label = fields
        if job_status == "unavailable":
            job_status = "not listed"
        if label == BUNDLE_ID or label.startswith((f"application.{BUNDLE_ID}.", f"UIKitApplication:{BUNDLE_ID}[")):
            if pid.isdecimal():
                job_status = "listed with a PID"
            elif re.fullmatch(r"-?\d+", status):
                job_status = f"listed without a PID (exit status {status})"
                failed = int(status) != 0
            else:
                job_status = "listed without a PID"
            break
    print(f"MOVO launch timeout attempt {attempt}: app container {registration}, "
          f"simulator launchd job {job_status}.", flush=True)
    if attempt == 2:
        # Runs 1183 and 1186 recorded only the host log query. Ask the guest
        # for a count of relevant service events, never the messages or paths.
        events, error = probe("spawn", device_id, "log", "show", "--last", "6m", "--info",
                              "--style", "compact", "--predicate",
                              f'eventMessage CONTAINS[c] "{BUNDLE_ID}" AND '
                              'process IN {"SpringBoard","runningboardd","lsd","installd"}')
        count = sum(bool(re.search(r"\b(?:SpringBoard|runningboardd|lsd|installd)\[\d+", line))
                    for line in events.splitlines())
        print(f"Simulator launch service events: {error or count}.", flush=True)
    if failed:
        return "process-failed"
    if registration == "timed out" and job_status == "not listed":
        return "services-stalled"
    return None


def launch_with_cold_boot_retry(device_id, app, *, runner=run_command, sleeper=time.sleep, recovery=None,
                                booted_at=None, clock=time.monotonic, on_timeout=None):
    """Cold restart the disposable CI simulator after one launch timeout.

    A booted simulator can retain stuck launch services after first-boot migration;
    sleeping and repeating the same launch does not reset those services. Reinstall
    the exact build in place and verify its registration before the last attempt.
    Never recover a nonzero launch exit, which may represent an app crash. A second
    timeout still fails CI; deep-link and screenshot checks remain mandatory.

    Both attempts start only after the simulator has settled since its last boot
    (POST_BOOT_SETTLE_SECONDS); launching straight after bootstatus is what hung.
    """
    launch = ["xcrun", "simctl", "launch", device_id, BUNDLE_ID]
    settle_after_boot(booted_at, clock=clock, sleeper=sleeper)
    timeout = 180
    for attempt in (1, 2):
        try:
            runner(launch, timeout=timeout)
            return
        except SmokeFailure as error:
            if error.timed_out and on_timeout:
                context = on_timeout(device_id, attempt)
                if context == "process-failed":
                    raise SmokeFailure("MOVO process exited unsuccessfully during simulator launch") from error
                # A successful recovery took 163s in run 1174. Allow extra
                # time only after independent evidence of a service stall.
                if context == "services-stalled" and attempt == 1:
                    timeout = 300
                    print("Simulator registration timed out without a MOVO job. "
                          "Allowing 300s for the single recovery launch.", flush=True)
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
            # In run 1183 neither launch could confirm the app container. Refresh
            # registration on the same UDID without erasing or uninstalling data.
            runner(["xcrun", "simctl", "install", device_id, app], timeout=180)
            registered = runner(["xcrun", "simctl", "get_app_container", device_id, BUNDLE_ID, "app"],
                                timeout=60).strip()
            if (len(registered.splitlines()) != 1 or not Path(registered).is_absolute()
                    or Path(registered).name != Path(app).name):
                raise SmokeFailure("Simulator did not confirm MOVO app registration after reinstall")
            print("Confirmed MOVO registration after the simulator restart.", flush=True)
    raise SmokeFailure("Simulator launch did not complete")


def capture_screenshot_with_timeout_retry(device_id, screenshot, *, display=None, runner=run_command, sleeper=time.sleep):
    """Retry one CoreSimulator screenshot timeout without masking repeat failures.

    App install, launch and deep-link failures remain hard failures. A second
    screenshot timeout or a non-timeout error still fails the iOS CI gate.
    """
    command = ["xcrun", "simctl", "io", device_id, "screenshot"]
    if display is not None:
        command.append(f"--display={display}")
    command.append(screenshot)
    for attempt in (1, 2):
        if display is not None:
            # A timed-out panel capture may already have written its file.
            fresh_capture_destination(screenshot)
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


def capture_duo_screenshots(device_id, screenshot, *, runner, sleeper):
    """Use simctl's two-display diagnostic to identify both panels on this boot.

    The larger image is the main artifact. Only XCTest establishes which panel
    actually hosts the expanded MOVO window.
    """
    try:
        capture_screenshot_with_timeout_retry(device_id, screenshot, runner=runner, sleeper=sleeper)
    except SmokeFailure as error:
        if error.returncode != 22 or "Cannot choose between 2 displays. Specify one with --display:" not in str(error):
            raise
        choices = re.findall(r"^[ \t]*--display=(\d+)[ \t]+.*?\b([1-9]\d*)x([1-9]\d*)[ \t]*$",
                             str(error), re.MULTILINE)
        panels = [(int(key), int(width), int(height)) for key, width, height in choices]
        if len(panels) != 2 or panels[0][0] == panels[1][0]:
            raise
    else:
        raise SmokeFailure("Duo screenshot did not identify both displays")

    panels.sort(key=lambda panel: panel[1] * panel[2], reverse=True)
    if panels[0][1] * panels[0][2] == panels[1][1] * panels[1][2]:
        raise SmokeFailure("Cannot distinguish the Duo displays by pixel area")
    inner = Path(screenshot)
    cover = inner.with_name(f"{inner.stem}-cover{inner.suffix}")
    for (display, width, height), target in zip(panels, (inner, cover)):
        capture_screenshot_with_timeout_retry(device_id, str(target), display=display, runner=runner, sleeper=sleeper)
        dimensions = require_png(target)
        if dimensions not in ((width, height), (height, width)):
            raise EvidenceError(f"{target.name} has size {dimensions}, expected display {display} at {width}x{height}")


def capture_screenshot_with_one_cold_recovery(device_id, app, screenshot, family="iphone", *,
                                               runner=run_command, sleeper=time.sleep, clock=time.monotonic):
    """Recover from a stuck CoreSimulator screenshot service at most once.

    A successful launch and deep link is never enough on its own: this CI smoke
    requires a screenshot from the same app after the recovery. Non-timeout
    errors, installation failures and failed reboots must still fail the job.
    """
    capture = capture_duo_screenshots if family == "duo" else capture_screenshot_with_timeout_retry
    try:
        capture(device_id, screenshot, runner=runner, sleeper=sleeper)
        return
    except SmokeFailure as error:
        if not error.timed_out:
            raise
    print("::warning::CoreSimulator screenshot service stalled twice; "
          "cold restarting the disposable simulator and repeating full native smoke once.", flush=True)
    shutdown_device(device_id, runner=runner)
    runner(["xcrun", "simctl", "boot", device_id], timeout=90)
    runner(["xcrun", "simctl", "bootstatus", device_id, "-b"], timeout=450)
    booted_at = clock()
    runner(["xcrun", "simctl", "install", device_id, app], timeout=180)
    launch_with_cold_boot_retry(device_id, app, runner=runner, sleeper=sleeper, booted_at=booted_at, clock=clock)
    sleeper(5)
    runner(["xcrun", "simctl", "openurl", device_id,
            SMOKE_LOG_URL], timeout=90)
    sleeper(3)
    # The screenshot remains mandatory after restart; a second stall fails CI.
    capture(device_id, screenshot, runner=runner, sleeper=sleeper)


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
    shutdown_device(device_id, runner=runner)
    runner(["xcrun", "simctl", "boot", device_id], timeout=90)
    runner(["xcrun", "simctl", "bootstatus", device_id, "-b"], timeout=450)
    booted_at = clock()
    runner(["xcrun", "simctl", "install", device_id, app], timeout=180)
    launch_with_cold_boot_retry(device_id, app, runner=runner, sleeper=sleeper, booted_at=booted_at, clock=clock)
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
    # Persisted on the device: the XCTest step that follows on the same simulator inherits it, restarts included.
    booted_at = time.monotonic()
    # spawn depends on launch services too. Count this wait toward the launch budget.
    settle_after_boot(booted_at)
    enable_reduce_motion(device_id)
    run_command(["xcrun", "simctl", "install", device_id, app], 180)
    launch_with_cold_boot_retry(device_id, app, booted_at=booted_at, on_timeout=report_launch_timeout_context)
    time.sleep(5)
    open_log_url_with_one_cold_recovery(device_id, app)
    time.sleep(3)
    try:
        fresh_capture_destination(screenshot)
        capture_screenshot_with_one_cold_recovery(device_id, app, screenshot, family)
        require_png(screenshot)
    except (EvidenceError, OSError) as error:
        raise SmokeFailure(f"Invalid iOS screenshot evidence: {error}") from error
    print("Native iOS app installed, launched, received a deep link, and captured a screenshot.")


def report_duo_poses(device_id, *, duo=True, runner=run_command):
    """Publish the geometry a Debug build recorded. Only an iPhone Duo may be given bar placements."""
    try:
        container = runner(["xcrun", "simctl", "get_app_container", device_id, BUNDLE_ID, "data"], timeout=30).strip()
        lines = (Path(container) / "Documents" / "movo-pose.log").read_text(encoding="utf-8").splitlines()
    except (SmokeFailure, OSError, UnicodeError) as error:
        print(f"::warning title=iPhone Duo geometry::Not recorded: {type(error).__name__}", flush=True)
        return
    placed = [line for line in lines if " | bars " in line and " | bars none" not in line]
    # One annotation stays readable through the checks API when the log and artifacts are not.
    unique = [line.replace("%", "%25") for line in dict.fromkeys(lines) if line][:60]
    print("::notice title=iPhone Duo geometry::" + "%0A".join(unique), flush=True)
    if placed and not duo:
        raise SmokeFailure("A device other than iPhone Duo was given the iPhone Duo layout")
    if placed and not side_controls_fit(placed[-1]):
        raise SmokeFailure("MOVO's side controls left the region UIKit gives them")


def side_controls_fit(line):
    """Whether the last recorded side controls lie inside UIKit's own bar region (XCTest cannot see that guide)."""
    def rectangles(name):
        found = re.search(rf" \| {name} \[([^\]]*)\]", line)
        return [tuple(map(int, re.fullmatch(r"(-?\d+),(-?\d+),(\d+)x(\d+)", part).groups()))
                for part in found.group(1).split()] if found else []

    side = re.search(r" \| bars (left|right) ", line)
    controls, guides = rectangles("side"), rectangles("guides")
    if not side or not controls or len(guides) != 2:
        return True
    x, y, width, height = guides[0 if side.group(1) == "left" else 1]
    return all(left >= x - 1 and top >= y - 1 and left + w <= x + width + 1 and top + h <= y + height + 1
               for left, top, w, h in controls)


def report_layout_conflicts(device_id, *, runner=run_command):
    """Name the layout rules UIKit gave up on. Assertions decide the run; this says why a control moved."""
    try:
        log = runner(["xcrun", "simctl", "spawn", device_id, "log", "show", "--last", "30m", "--style", "compact",
                      "--predicate", 'eventMessage CONTAINS "Unable to simultaneously satisfy constraints"'], timeout=60)
    except (SmokeFailure, OSError) as error:
        print(f"::warning title=iPhone Duo layout::Not checked: {type(error).__name__}", flush=True)
        return
    broken = re.findall(r"breaking constraint\s*\n\s*(<[^\n]*)", log)
    # Addresses differ every time and a label's text does not belong in the log.
    rules = dict.fromkeys(re.sub(r"0x[0-9a-f]+|'[^']*'|\"[^\"]*\"", "", rule)[:220] for rule in broken)
    kind = "warning" if rules else "notice"
    detail = "%0A".join(rule.replace("%", "%25") for rule in list(rules)[:12]) or "no conflicting layout rules"
    print(f"::{kind} title=iPhone Duo layout::{detail}", flush=True)


# How far a page got: WebKit's own words for each step, plus MOVO's when it opens the first page again.
WEB_LOADING_EVENTS = (
    "loadRequest", "didFinishLaunching", "didStartProvisionalLoad", "didCommitLoad", "didFinishLoadForFrame",
    "didFailProvisionalLoad", "processDidTerminate", "launchProcessForReload", "opens its first page again",
)


def report_web_loading(device_id, *, runner=run_command):
    """A page that stays white leaves no other trace of why (runs 51580763105 and 51357830144)."""
    wanted = " OR ".join(f'eventMessage CONTAINS "{event}"' for event in WEB_LOADING_EVENTS)
    try:
        log = runner(["xcrun", "simctl", "spawn", device_id, "log", "show", "--last", "30m", "--style", "compact",
                      "--predicate", f'process == "App" AND ({wanted})'], timeout=60)
    except (SmokeFailure, OSError) as error:
        print(f"::warning title=MOVO page loading::Not checked: {type(error).__name__}", flush=True)
        return
    # Compact style: date, time, level, process[pid:thread], (library), [subsystem:category], address, message.
    steps = re.findall(r"^\S+ (\S+) +\w+ +(\w+\[\d+):\w+\] (?:\([^)]*\) )?(?:\[com\.apple\.[^\]]*\] )?"
                       r"(?:0x[0-9a-f]+ - )?(.*)$", log, re.MULTILINE)
    lines = [f"{moment} {process}] {message[:200]}" for moment, process, message in steps][-80:]
    detail = "%0A".join(line.replace("%", "%25") for line in lines) or "nothing recorded"
    print(f"::{'notice' if lines else 'warning'} title=MOVO page loading::{detail}", flush=True)


def report_duo_tools(device_id, *, runner=run_command):
    """Xcode 27.2 documents no way to open the simulated phone. Record what its tools offer."""
    for command in (["xcrun", "simctl", "help"], ["xcrun", "simctl", "io", device_id, "enumerate"]):
        try:
            runner(command, timeout=30)
        except (SmokeFailure, OSError) as error:
            print(f"::warning::Could not list Duo simulator tools: {type(error).__name__}", flush=True)


def main():
    if sys.argv[1:2] == ["shutdown"]:
        parser = argparse.ArgumentParser()
        parser.add_argument("--device", required=True, type=str)
        args = parser.parse_args(sys.argv[2:])
        if not re.fullmatch(r"[a-fA-F0-9]{8}(?:-[a-fA-F0-9]{4}){3}-[a-fA-F0-9]{12}", args.device):
            parser.error("An explicit simulator UDID is required")
        try:
            shutdown_device(args.device, timeout=SHUTDOWN_SECONDS)
        except (SmokeFailure, OSError) as error:
            print(f"::error::{error}", file=sys.stderr)
            return 1
        return 0
    if sys.argv[1:2] == ["xctest"]:
        parser = argparse.ArgumentParser()
        parser.add_argument("--device", required=True)
        parser.add_argument("--require-duo", action="store_true")
        parser.add_argument("--derived-data", type=Path, required=True)
        parser.add_argument("--results", type=Path, required=True)
        parser.add_argument("--evidence", type=Path, required=True)
        args = parser.parse_args(sys.argv[2:])
        try:
            try:
                run_xctest_with_bootstrap_retry(args.device, args.derived_data, args.results, args.evidence, require_duo=args.require_duo)
            finally:
                report_web_loading(args.device)
                report_duo_poses(args.device, duo=args.require_duo)
                if args.require_duo:
                    report_layout_conflicts(args.device)
                    report_duo_tools(args.device)
        except (SmokeFailure, OSError) as error:
            print(f"::error::{error}", file=sys.stderr)
            return 1
        return 0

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

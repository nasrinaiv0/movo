#!/usr/bin/env python3
"""Host-independent tests of macOS CI smoke orchestration; do not claim native smoke."""
import contextlib
import importlib.util
import io
import json
import pathlib
import re
import struct
import subprocess
import tempfile
import unittest
from unittest import mock
import zlib

from test_native_evidence import chunk, tiny_png


SOURCE = pathlib.Path(__file__).with_name("ios-simulator-smoke.py")
spec = importlib.util.spec_from_file_location("ios_simulator_smoke", SOURCE)
smoke = importlib.util.module_from_spec(spec)
spec.loader.exec_module(smoke)


class DuoScreenshotTests(unittest.TestCase):
    # CoreSimulator on iOS 27.2, hosted run 49058555229.
    diagnostic = (
        "An error was encountered processing the command (domain=NSPOSIXErrorDomain, code=22):\n"
        "Cannot choose between 2 displays. Specify one with --display:\n"
        "    --display=3  LCD-1 (primary-1) 2007x2853\n"
        "    --display=1  LCD (primary) 1398x2034\n"
        "Invalid argument"
    )

    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.root = pathlib.Path(directory.name)
        self.inner = self.root / "duo.png"
        self.outer = self.root / "duo-cover.png"

    @staticmethod
    def png(width, height):
        # A 1-bit image keeps the full-size fixture small.
        header = struct.pack(">IIBBBBB", width, height, 1, 0, 0, 0, 0)
        rows = bytes((1 + (width + 7) // 8) * height)
        return (b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", header)
                + chunk(b"IDAT", zlib.compress(rows)) + chunk(b"IEND", b""))

    def run_duo(self, images, message=diagnostic, status=22):
        def simulator(command, **options):
            if command[2] == "list":
                devices = ('{"devices":{"iOS 27.2":[{"name":"iPhone Duo","udid":"duo",'
                           '"isAvailable":true,"state":"Booted"}]}}')
                return subprocess.CompletedProcess(command, 0, devices, "")
            if command[2] == "io":
                self.assertEqual(command[:5], ["xcrun", "simctl", "io", "duo", "screenshot"])
                if len(command) == 6:
                    return subprocess.CompletedProcess(command, status, "", message)
                image = images[command[5]]
                if image is not None:
                    pathlib.Path(command[6]).write_bytes(image)
            return subprocess.CompletedProcess(command, 0, "", "")

        with mock.patch.object(smoke.subprocess, "run", side_effect=simulator), \
                mock.patch.object(smoke, "settle_after_boot"), mock.patch.object(smoke.time, "sleep"):
            smoke.smoke(str(self.root), str(self.inner), "duo")

    def test_duo_records_larger_display_as_main_and_cover_separately(self):
        self.run_duo({"--display=3": self.png(2007, 2853), "--display=1": self.png(1398, 2034)})
        self.assertEqual((2007, 2853), smoke.require_png(self.inner))
        self.assertEqual((1398, 2034), smoke.require_png(self.outer))

    def test_duo_uses_display_area_not_order_id_or_orientation(self):
        message = self.diagnostic.replace("=3 ", "=91 ").replace("2007x2853", "700x900")
        self.run_duo({"--display=91": self.png(900, 700), "--display=1": self.png(1398, 2034)}, message)
        self.assertEqual((1398, 2034), smoke.require_png(self.inner))
        self.assertEqual((900, 700), smoke.require_png(self.outer))

    def test_duo_rejects_stale_cover_and_mismatched_dimensions(self):
        self.outer.write_bytes(self.png(1398, 2034))
        for cover in (None, b"invalid PNG", tiny_png()):
            with self.subTest(cover=cover), self.assertRaisesRegex(smoke.SmokeFailure, "screenshot evidence"):
                self.run_duo({"--display=3": self.png(2007, 2853), "--display=1": cover})

    def test_duo_timeout_cannot_supply_evidence_for_a_noop_retry(self):
        attempts = 0

        def simulator(command, timeout):
            nonlocal attempts
            if len(command) == 6:
                raise smoke.SmokeFailure(self.diagnostic, returncode=22)
            if command[5] == "--display=3":
                self.inner.write_bytes(self.png(2007, 2853))
            else:
                attempts += 1
                if attempts == 1:
                    self.outer.write_bytes(self.png(1398, 2034))
                    raise smoke.SmokeFailure("stalled", timed_out=True)

        with self.assertRaisesRegex(smoke.EvidenceError, "Missing"):
            smoke.capture_screenshot_with_one_cold_recovery(
                "duo", str(self.root), str(self.inner), "duo", runner=simulator, sleeper=lambda _: None)
        self.assertEqual(2, attempts)

    def test_duo_does_not_guess_for_ambiguous_or_unrelated_errors(self):
        for message, status in ((self.diagnostic, 1), ("Invalid argument", 22),
                                (self.diagnostic.replace("=3 ", "=1 "), 22),
                                (self.diagnostic.replace("1398x2034", "unknown"), 22),
                                (self.diagnostic.replace("1398x2034", "2853x2007"), 22)):
            with self.subTest(message=message, status=status), self.assertRaises(smoke.SmokeFailure):
                self.run_duo({}, message, status)


class IosSimulatorSmokeTests(unittest.TestCase):
    def test_cold_link_observer_is_ready_before_first_appearance(self):
        # Capacitor defers cold URLs to the first capacitorViewDidAppear notification.
        scene = (SOURCE.parents[1] / "ios/App/App/SceneDelegate.swift").read_text()
        connect = scene.split("func scene(_ scene: UIScene, willConnectTo", 1)[1].split("func sceneWillResignActive", 1)[0]
        observer = "SceneDelegateProxy.shared.scene(scene, willConnectTo: session, options: connectionOptions)"
        self.assertEqual(connect.count(observer), 1)
        self.assertLess(connect.index(observer), connect.index("window?.makeKeyAndVisible()"))
        self.assertEqual(scene.count("SceneDelegateProxy.shared.scene(scene, openURLContexts: URLContexts)"), 1)

    def test_url_prompt_preflight_precedes_launch_and_keeps_entitlement_checks(self):
        # The first WebView query can time out behind the previous simctl openurl dialog.
        # Actual behavior is exercised by MOVOVisualAcceptance on both macOS runners.
        source = (SOURCE.parents[1] / "ios/App/UITests/MOVOAcceptance.swift").read_text()
        preflight, after_launch = source.split("app.launch()", 1)
        self.assertIn('label BEGINSWITH %@ AND label CONTAINS %@", "Open in", "MOVO"', preflight)
        self.assertIn('movoOpenPrompt.buttons["Cancel"]', preflight)
        self.assertIn('movoOpenPrompt.waitForNonExistence', preflight)
        self.assertNotIn('buttons["Open"]', preflight)
        startup, delivery = after_launch.split('app.open(URL(string: "movo://log?', 1)
        self.assertIn("web.waitForExistence(timeout: 40)", startup)
        self.assertIn('movoOpenPrompt.buttons["Open"]', delivery)
        self.assertNotIn('springboard.alerts.buttons["Open"]', delivery)
        self.assertLess(delivery.index("web.waitForExistence"), delivery.index('web.staticTexts["Unlock with Platinum"]'))
        self.assertIn('XCTAssertFalse(web.buttons["Log"].exists', delivery)

    def test_stale_url_prompt_must_clear_before_launch_and_before_snapshot(self):
        source = (SOURCE.parents[1] / "ios/App/UITests/MOVOAcceptance.swift").read_text()
        preflight = source.split("func testGuestPlanningAndDeepLinkEntitlementGate", 1)[1].split("app.launch()", 1)[0]
        self.assertIn("XCTAssertTrue(clearSmokePrompt(movoOpenPrompt)", preflight)
        polling = source.split("private func nextGuestStep", 1)[1].split("try app.snapshot()", 1)[0]
        self.assertIn("guard clearSmokePrompt(prompt) else { return nil }", polling)
        self.assertIn("func testStalePromptDismissal", source)

    def test_first_run_resolves_visible_sheets_before_guest_navigation(self):
        # Main run 49136198613 reached plans at 210s and never inspected
        # the subsequently displayed agreement. Do not spend an action's
        # entire wait budget on accessibility calls for previous actions.
        source = (SOURCE.parents[1] / "ios/App/UITests/MOVOAcceptance.swift").read_text()
        setup = source.split("// Follow real first-run controls.", 1)[1].split("let menuPlanning", 1)[0]
        self.assertNotIn("while Date() < deadline", setup)
        self.assertIn("try nextGuestStep", setup)
        self.assertIn("try app.snapshot()", source)
        self.assertIn('case .agreement:', setup)
        self.assertIn('age.waitForExistence', setup)
        self.assertIn('if !accept.isEnabled { age.tap() }', setup)
        self.assertIn('tapIfVisible(accept', setup)
        self.assertIn('tapIfVisible(menu', setup)
        self.assertLess(setup.index('case .agreement:'), setup.index('tapIfVisible(menu'))
        self.assertIn('XCTAssertTrue(guestReady', setup)
        self.assertIn('testFirstRunTransitionsOnSlowIPad', source)

    def test_welcome_tap_checks_dismissal_without_retrying_consent(self):
        source = (SOURCE.parents[1] / "ios/App/UITests/MOVOAcceptance.swift").read_text()
        welcome, other_steps = source.split("case .walkthrough:", 1)[1].split("case .plans:", 1)
        self.assertIn("testWelcomeDismissalIsBounded", source)
        self.assertLess(welcome.index("waitForSteadyFrame(skip)"), welcome.index("tapIfVisible(skip"))
        self.assertIn("skip.waitForNonExistence(timeout: 5)", welcome)
        self.assertIn('web.staticTexts["Welcome to MOVO"].exists', welcome)
        self.assertIn("whileCurrent: current", welcome)
        self.assertIn("XCTAssertTrue(dismissed", welcome)
        self.assertNotIn("dismissWelcome(", other_steps)

    def test_plan_close_requires_disappearance_and_cannot_repeat_an_agreement(self):
        source = (SOURCE.parents[1] / "ios/App/UITests/MOVOAcceptance.swift").read_text()
        plans, agreement = source.split("case .plans:", 1)[1].split("case .agreement:", 1)
        self.assertIn("testPlanCloseMustDismissTheSameOffer", source)
        self.assertIn("waitForSteadyFrame(close)", plans)
        self.assertIn("close.waitForNonExistence(timeout: 5)", plans)
        self.assertIn('web.staticTexts["Upgrade MOVO"].exists', plans)
        self.assertIn("whileCurrent: current", plans)
        self.assertIn("XCTAssertTrue(dismissed", plans)
        self.assertNotIn("dismissPlans(", agreement)
        self.assertEqual(agreement.count("tapIfVisible(accept,"), 1)

    def test_guide_controls_are_checked_in_both_sizes_and_reading_mode(self):
        source = (SOURCE.parents[1] / "ios/App/UITests/MOVOAcceptance.swift").read_text()
        guide = source.split("case .guide:", 1)[1].split("case .walkthrough:", 1)[0]
        for label in ("Enlarge video", "Restore video size", "Read the steps", "Watch the video tutorial"):
            self.assertIn('web.buttons["' + label + '"]', guide)
        self.assertLess(guide.index('attach("MOVO-guide-expanded")'), guide.index('attach("MOVO-guide-steps")'))
        self.assertLess(guide.index('attach("MOVO-guide-steps")'), guide.index("tapIfVisible(start"))

    def test_first_guide_frame_must_show_the_button_before_the_first_action(self):
        # On iPad run 50708638760 the WebView announced Get started while
        # the kept screen still showed the launch placeholders.
        source = (SOURCE.parents[1] / "ios/App/UITests/MOVOAcceptance.swift").read_text()
        polling = source.split("private func nextGuestStep", 1)[1].split("func testGuestPlanning", 1)[0]
        self.assertIn("try visibleGuide", polling)
        after_capture = polling.split("try visibleGuide", 1)[1]
        self.assertLess(after_capture.index("systemUptime < wait.deadline"),
                        after_capture.index('attach("MOVO-first-launch-guide", screenshot:'))
        self.assertIn("func testGuideLabelContrast", source)
        self.assertEqual(source.count('attach("MOVO-first-launch-guide"'), 1)

    def test_welcome_inspects_real_buttons_without_sending_any_credentials(self):
        source = (SOURCE.parents[1] / "ios/App/UITests/MOVOAcceptance.swift").read_text()
        welcome = source.split("case .walkthrough:", 1)[1].split("case .plans:", 1)[0]
        self.assertIn("try checkWelcomeTitle", welcome)
        self.assertIn("try checkWelcomeTitles(app, initial: buttons", welcome)
        self.assertIn('let signIn = web.buttons["Sign in"]', welcome)
        check = source.split("private func checkWelcomeTitles(", 1)[1].split("private func tapIfVisible", 1)[0]
        self.assertIn("let shot = XCUIScreen.main.screenshot()", check)
        self.assertIn("shot.image.cgImage", check)
        self.assertIn('attach("MOVO-welcome", screenshot: shot)', check)
        self.assertIn("min(overallDeadline,", check)
        self.assertIn("func testWelcomeTitleContrast", source)
        self.assertIn('attach("MOVO-sign-in")', welcome)
        for name in ("Email me a code", "Continue with Apple", "Continue with Google"):
            self.assertIn('web.buttons["' + name + '"]', welcome)
            self.assertNotIn('tapIfVisible(web.buttons["' + name + '"]', welcome)
        self.assertNotIn("typeText", welcome)
        self.assertIn('web.buttons["Back"]', welcome)
        self.assertIn('attach("MOVO-appearance")', source)

    def test_welcome_uses_the_current_snapshot_then_refreshes_both_frames_together(self):
        # Run 52673081889 spent over 16s resolving four live element queries
        # after finding Skip. The saved screenshot already passed both crops.
        source = (SOURCE.parents[1] / "ios/App/UITests/MOVOAcceptance.swift").read_text()
        polling = source.split("private func nextGuestStep", 1)[1].split("func testGuestPlanning", 1)[0]
        self.assertIn("let buttons = guestButtons(in: snapshot)", polling)
        self.assertIn("return (step, buttons)", polling)
        self.assertIn("func testWelcomeSnapshot", source)
        check = source.split("private func checkWelcomeTitles(", 1)[1].split("private func tapIfVisible", 1)[0]
        self.assertNotIn(".exists", check)
        self.assertNotIn(".frame", check)
        self.assertNotIn(".buttons[", check)
        self.assertIn("min(overallDeadline, ProcessInfo.processInfo.systemUptime + 10)", check)
        self.assertLess(check.index("initial.welcomeFrames"), check.index("XCUIScreen.main.screenshot()"))
        self.assertLess(check.index("systemUptime >= deadline"), check.index("visible.allSatisfy"))
        self.assertLess(check.index("visible.allSatisfy"), check.index("try app.snapshot()"))
        self.assertIn("frames = guestButtons(in: try app.snapshot()).welcomeFrames", check)
        self.assertEqual(check.count("try app.snapshot()"), 1)

    def test_first_run_admission_uses_monotonic_bounded_waits(self):
        source = (SOURCE.parents[1] / "ios/App/UITests/MOVOAcceptance.swift").read_text()
        polling = source.split("private func nextGuestStep", 1)[1].split("func testGuestPlanningAndDeepLinkEntitlementGate", 1)[0]
        self.assertIn("testColdWebViewDoesNotConsumeGuestTransition", source)
        self.assertIn("GuestWait(firstScreen: completed.isEmpty", polling)
        self.assertIn("wait.observeButtons", polling)
        self.assertIn("min(overallDeadline, now + (firstScreen ? 120 : 45))", source)
        self.assertIn("min(deadline, now + 45)", source)
        self.assertIn("while ProcessInfo.processInfo.systemUptime < wait.deadline", polling)
        self.assertIn("guard ProcessInfo.processInfo.systemUptime < wait.deadline", polling.split("try app.snapshot()", 1)[1])
        self.assertNotIn("Date()", polling)
        self.assertIn("let overallDeadline = ProcessInfo.processInfo.systemUptime + 420", source)
        self.assertIn("overallDeadline: overallDeadline", source)

    def test_dock_checks_rendered_icons_on_menu_and_wallet(self):
        source = (SOURCE.parents[1] / "ios/App/UITests/MOVOAcceptance.swift").read_text()
        self.assertIn("private func checkDockIcons(", source)
        self.assertIn("try checkDockIcons(", source.split('attach("MOVO-compact-bottom-dock")', 1)[1].split("let settingsOpened", 1)[0])
        self.assertIn("try checkDockIcons(", source.split('attach("MOVO-wallet-filters")', 1)[1].split("let cardsFrame", 1)[0])

    def test_compact_dock_exercises_system_hit_testing_and_slides_to_wallet(self):
        source = (SOURCE.parents[1] / "ios/App/UITests/MOVOAcceptance.swift").read_text()
        self.assertIn('app.tabBars["movo.chrome.bottom"]', source)
        self.assertIn("nativeMenu.isSelected", source)
        self.assertIn("nativeMenu.press(forDuration:", source)
        self.assertIn("thenDragTo: wallet", source)
        self.assertIn("wallet.isSelected", source)
        self.assertIn("XCTAssertGreaterThanOrEqual(tab.height, 44)", source.split("The bottom dock must", 1)[1])
        self.assertLess(source.index("thenDragTo: wallet"), source.index("Wallet filter missing"))

    def test_wallet_checks_the_pressed_filter_row_and_destination(self):
        # The Wallet chips use aria-pressed. WebKit may export toggle controls
        # outside XCUIElementQuery.buttons. Never tap a balance tile as a fallback.
        source = (SOURCE.parents[1] / "ios/App/UITests/MOVOAcceptance.swift").read_text()
        self.assertIn('let wallet = compact ? nativeBar.buttons["Wallet"]', source)
        self.assertIn('let nativeMenu = compact ? nativeBar.buttons["Menu"]', source)
        wallet = source.split('let wallet = compact ?', 1)[1].split('let planning = web.buttons', 1)[0]
        self.assertIn('web.descendants(matching: .any)', wallet)
        self.assertIn('label == %@', wallet)
        for title in ('"Cards"', '"Banks"', '"E-Wallets"'):
            self.assertIn(title, wallet)
        self.assertLess(wallet.index('XCTAssertLessThanOrEqual'), wallet.index('tapIfVisible(banks'))
        self.assertLess(wallet.index('tapIfVisible(banks'), wallet.index('web.staticTexts["Bank Accounts"]'))
        self.assertIn('attach("MOVO-wallet-filters")', wallet)
        self.assertIn('attach("MOVO-wallet-banks")', wallet)
        self.assertNotIn('coordinate(', wallet)

    def test_theme_navigation_checks_the_destination_before_the_icon_picker(self):
        source = (SOURCE.parents[1] / "ios/App/UITests/MOVOAcceptance.swift").read_text()
        entry = source.split("let settingsTheme =", 1)[1].split('attach("MOVO-app-icon-picker-guest")', 1)[0]
        self.assertIn('web.buttons["All themes"]', entry)
        self.assertIn('web.staticTexts["App icon"]', entry)
        self.assertIn("settingsTheme.exists && !allThemes.exists && !iconHeading.exists", entry)
        self.assertEqual(entry.count("tapIfVisible(settingsTheme,"), 2)
        self.assertLess(entry.index("waitForSteadyFrame(settingsTheme)"), entry.index("tapIfVisible(settingsTheme,"))
        self.assertIn("whileCurrent: stillInSettings", entry.split("if !themeTapped", 1)[0])
        retry = entry.split("if !appearanceOpened {", 1)[1].split("XCTAssertTrue(appearanceOpened", 1)[0]
        self.assertIn("whileCurrent: stillInSettings", retry)
        self.assertLess(retry.index("whileCurrent: stillInSettings"), retry.index("allThemes.waitForExistence"))
        self.assertLess(entry.index("XCTAssertTrue(appearanceOpened"), entry.index("iconHeading.waitForExistence"))
        self.assertIn("XCTAssertTrue(pickerReady", entry)
        self.assertIn("XCTAssertTrue(iconHeading.isHittable", entry)

    def test_expanded_layout_compares_the_real_frames_without_requerying_each_pair(self):
        # A live XCUIElement.frame lookup can trigger an expensive new WebView snapshot.
        source = (SOURCE.parents[1] / "ios/App/UITests/MOVOAcceptance.swift").read_text()
        layout = source.split("let menuRendered", 1)[1].split('attach("MOVO-expanded-right-menu")', 1)[0]
        self.assertIn("filter { $0.isHittable }", layout)
        self.assertIn("map { $0.frame }", layout)
        self.assertEqual(layout.count("menuPlanning.frame"), 1)
        self.assertEqual(layout.count("settings.frame"), 1)
        comparisons = layout.split("in tabFrames.enumerated()", 1)[1]
        self.assertNotIn(".frame", comparisons)
        self.assertIn("tabFrames.dropFirst(index + 1)", comparisons)
        self.assertIn("XCTAssertFalse(tab.intersects(other)", comparisons)
        self.assertIn("XCTAssertGreaterThanOrEqual(tabFrames.count, 5)", layout)
        for side in ("width", "height"):
            self.assertIn(f"XCTAssertGreaterThanOrEqual(tab.{side}, 44)", comparisons)

    def test_shutdown_is_already_complete_only_for_the_selected_stopped_simulator(self):
        already_off = smoke.SmokeFailure('Unable to shutdown device in current state: Shutdown', returncode=149)
        listed = {'devices': {'iOS-26': [{'udid': 'phone', 'state': 'Shutdown'}]}}
        runner = mock.Mock(side_effect=[already_off, json.dumps(listed)])
        smoke.shutdown_device("phone", runner=runner)
        self.assertEqual(runner.call_args_list, [
            mock.call(["xcrun", "simctl", "shutdown", "phone"], timeout=300),
            mock.call(["xcrun", "simctl", "list", "devices", "available", "--json"], timeout=30),
        ])

    def test_shutdown_rejects_missing_running_and_ambiguous_devices(self):
        for raw in ['{}', 'not JSON', '{"devices":[]}', '{"devices":{"iOS":[null]}}',
                    '{"devices":{"iOS":[{"udid":"other","state":"Shutdown"}]}}',
                    '{"devices":{"iOS":[{"udid":"phone","state":"Booted"}]}}',
                    '{"devices":{"iOS":[{"udid":"phone","state":"Shutdown"},{"udid":"phone","state":"Booted"}]}}']:
            with self.subTest(raw=raw), self.assertRaises(smoke.SmokeFailure):
                error = smoke.SmokeFailure('Unable to shutdown device in current state: Shutdown', returncode=149)
                smoke.shutdown_device("phone", runner=mock.Mock(side_effect=[error, raw]))

    def test_shutdown_keeps_all_other_errors_fatal(self):
        for error in (smoke.SmokeFailure('timed out', timed_out=True),
                      smoke.SmokeFailure('Unable to shutdown device in current state: Shutdown', returncode=1),
                      smoke.SmokeFailure('Unavailable', returncode=149)):
            runner = mock.Mock(side_effect=error)
            with self.subTest(error=error), self.assertRaises(smoke.SmokeFailure):
                smoke.shutdown_device("phone", runner=runner)
            runner.assert_called_once()

    def test_shutdown_waits_five_minutes_but_a_timeout_still_fails(self):
        udid = '7A654C94-4A1D-4F23-8C91-662448C37039'
        runner = mock.Mock(side_effect=smoke.SmokeFailure('timed out', timed_out=True))
        with self.assertRaises(smoke.SmokeFailure):
            smoke.shutdown_device(udid, runner=runner, timeout=smoke.SHUTDOWN_SECONDS)
        runner.assert_called_once_with(["xcrun", "simctl", "shutdown", udid], timeout=300)
        with mock.patch.object(smoke, 'shutdown_device', side_effect=smoke.SmokeFailure('timed out', timed_out=True)), \
                mock.patch('sys.argv', ['smoke', 'shutdown', '--device', udid]), mock.patch('sys.stderr'):
            self.assertEqual(smoke.main(), 1)

    def test_shutdown_command_refuses_device_groups_and_passes_exact_udid(self):
        udid = '7A654C94-4A1D-4F23-8C91-662448C37039'
        with mock.patch.object(smoke, 'shutdown_device') as shutdown:
            with mock.patch('sys.argv', ['smoke', 'shutdown', '--device', 'all']), \
                    mock.patch('sys.stderr'), self.assertRaises(SystemExit):
                smoke.main()
            shutdown.assert_not_called()
            with mock.patch('sys.argv', ['smoke', 'shutdown', '--device', udid]):
                self.assertEqual(smoke.main(), 0)
            shutdown.assert_called_once_with(udid, timeout=300)

    def test_shutdown_from_real_command_result_checks_the_selected_device(self):
        stopped = subprocess.CompletedProcess([], 149, '', 'Unable to shutdown device in current state: Shutdown')
        state = subprocess.CompletedProcess([], 0, '{"devices":{"iOS":[{"udid":"phone","state":"Shutdown"}]}}', '')
        with mock.patch.object(subprocess, 'run', side_effect=[stopped, state]) as command:
            smoke.shutdown_device("phone")
        self.assertEqual(command.call_count, 2)

    bootstrap_exit = (
        "Testing failed:\n  MOVOVisualAcceptance-Runner (68094) encountered an error "
        "(Early unexpected exit, operation never finished bootstrapping - no restart will be attempted. "
        "(Underlying Error: Test crashed with signal kill before establishing connection.))\n"
        "** TEST FAILED **\n"
    )

    def run_xctest_attempts(self, first, second=None, screenshot=tiny_png(), require_duo=False):
        outcomes = [first] if second is None else [first, second]
        commands = []
        with tempfile.TemporaryDirectory() as directory:
            root = pathlib.Path(directory)
            artifacts = root / "artifacts"
            results = root / "results"

            def xcodebuild(command, **options):
                commands.append(command)
                status, message = outcomes.pop(0) if outcomes else (0, "** TEST SUCCEEDED **\n")
                bundle = pathlib.Path(command[command.index("-resultBundlePath") + 1])
                bundle.mkdir()
                options["stdout"].write(message)
                return subprocess.CompletedProcess(command, status)

            def simulator(command, timeout):
                commands.append(command)
                if command[1:4] == ["xcresulttool", "export", "attachments"]:
                    destination = pathlib.Path(command[command.index("--output-path") + 1])
                    destination.mkdir()
                    if screenshot is not None:
                        (destination / "acceptance.png").write_bytes(screenshot)
                if command[1:4] == ["xcresulttool", "get", "test-results"]:
                    return "Runner exited before connecting"

            try:
                status = smoke.run_xctest_with_bootstrap_retry(
                    "ipad-test-device", root / "build", results, artifacts,
                    xcodebuild=xcodebuild, runner=simulator, require_duo=require_duo,
                    sleeper=lambda seconds: commands.append(["settle", seconds]),
                )
            except smoke.SmokeFailure as error:
                status = str(error)
            paths = sorted(str(item.relative_to(artifacts)) for item in artifacts.rglob("*"))
        return status, commands, paths

    def test_duo_requires_an_expanded_window_in_the_ui_test(self):
        status, commands, _ = self.run_xctest_attempts((0, "ok"), require_duo=True)
        self.assertIsNone(status)
        self.assertIn("OTHER_SWIFT_FLAGS=$(inherited) -D MOVO_REQUIRE_DUO", commands[0])
        _, regular, _ = self.run_xctest_attempts((0, "ok"))
        self.assertFalse(any("MOVO_REQUIRE_DUO" in value for value in regular[0]))

    def test_duo_geometry_is_published_without_repeats_or_paths(self):
        with tempfile.TemporaryDirectory() as directory:
            documents = pathlib.Path(directory) / "Documents"
            documents.mkdir()
            (documents / "movo-pose.log").write_text("window 1\nwindow 2\nwindow 1\n")
            output = io.StringIO()
            with contextlib.redirect_stdout(output):
                smoke.report_duo_poses("duo", runner=lambda args, timeout: directory + "\n")
            self.assertEqual(output.getvalue(), "::notice title=iPhone Duo geometry::window 1%0Awindow 2\n")
            output = io.StringIO()
            with contextlib.redirect_stdout(output):
                smoke.report_duo_poses("duo", runner=lambda args, timeout: directory + "/missing")
            self.assertIn("::warning title=iPhone Duo geometry::Not recorded", output.getvalue())
            self.assertNotIn(directory, output.getvalue())

    def test_only_a_duo_may_get_bar_placements(self):
        with tempfile.TemporaryDirectory() as directory:
            documents = smoke.Path(directory) / "Documents"
            documents.mkdir()
            log = documents / "movo-pose.log"
            report = lambda duo: smoke.report_duo_poses("device", duo=duo, runner=lambda args, timeout: directory)
            with contextlib.redirect_stdout(io.StringIO()):
                log.write_text("window 1 | bars none | folds []\n")
                report(False)
                log.write_text("window 1 | bars none | folds []\nwindow 2 | bars right 88 | folds []\n")
                report(True)
                with self.assertRaises(smoke.SmokeFailure):
                    report(False)

    def test_side_controls_must_stay_inside_uikits_region(self):
        # Measured on the closed simulator (run 51057378509): the region starts below the camera.
        line = "window 0,0,466x678 | guides [24,17,64x626 378,174,64x470] | bars right 96 | folds [] | side [%s]"
        self.assertTrue(smoke.side_controls_fit(line % "378,388,64x256 378,174,64x196"))
        self.assertFalse(smoke.side_controls_fit(line % "378,144,64x356"))
        self.assertFalse(smoke.side_controls_fit(line % "378,388,64x256 378,100,64x196"))
        self.assertTrue(smoke.side_controls_fit(line % ""))
        self.assertTrue(smoke.side_controls_fit("window 0,0,674x898 | guides [0,0,0x0 0,0,0x0] | bars bottom 0"))
        self.assertTrue(smoke.side_controls_fit(line.replace("bars right", "bars left") % "24,388,64x250"))

    def test_a_slow_picture_export_is_repeated_once_and_never_ignored(self):
        def attempt(*outcomes):
            limits = []
            with tempfile.TemporaryDirectory() as directory:
                pictures = smoke.Path(directory) / "pictures"

                def runner(args, timeout):
                    self.assertFalse(pictures.exists(), "a partial export must not remain")
                    pictures.mkdir()
                    limits.append(timeout)
                    if outcomes[len(limits) - 1]:
                        raise outcomes[len(limits) - 1]
                with contextlib.redirect_stdout(io.StringIO()):
                    try:
                        smoke.export_attachments("result", pictures, runner=runner)
                    except smoke.SmokeFailure as error:
                        return limits, error
            return limits, None

        slow, broken = smoke.SmokeFailure("slow", timed_out=True), smoke.SmokeFailure("broken")
        self.assertEqual(attempt(None), ([90], None))
        self.assertEqual(attempt(slow, None), ([90, 240], None))
        self.assertEqual(attempt(slow, slow), ([90, 240], slow))
        self.assertEqual(attempt(broken), ([90], broken))

    def test_layout_conflicts_name_the_dropped_rule_without_its_text(self):
        def report(answer):
            output = io.StringIO()
            with contextlib.redirect_stdout(output):
                smoke.report_layout_conflicts("duo", runner=answer)
            return output.getvalue()

        conflict = ("Unable to simultaneously satisfy constraints.\n(\n  <a>\n)\n\nWill attempt to recover by breaking "
                    "constraint \n<NSLayoutConstraint:0x60%s MOVO.ChromeButton:0x10 'My bank'.height == 44   (active)>\n")
        self.assertEqual(report(lambda args, timeout: conflict % "1" + conflict % "2"),
                         "::warning title=iPhone Duo layout::<NSLayoutConstraint: MOVO.ChromeButton: .height == 44   (active)>\n")
        self.assertEqual(report(lambda args, timeout: "Timestamp\n"),
                         "::notice title=iPhone Duo layout::no conflicting layout rules\n")

        def unavailable(args, timeout):
            raise smoke.SmokeFailure("private path")
        self.assertEqual(report(unavailable), "::warning title=iPhone Duo layout::Not checked: SmokeFailure\n")

    def test_the_call_that_ends_a_page_never_reaches_a_release_build(self):
        # Apple refuses apps that name private WebKit calls. MOVOAcceptance needs this one to force a white first page.
        app = SOURCE.parents[1] / "ios/App/App"
        found = [(path.name, re.sub(r"(?ms)^ *#if DEBUG && targetEnvironment\(simulator\)$.*?^ *#endif$", "", path.read_text()))
                 for path in sorted(app.glob("*.swift")) if "_killWebContentProcess" in path.read_text()]
        self.assertEqual([name for name, _ in found], ["MainViewController.swift"])
        release = found[0][1]
        self.assertNotIn("_killWebContentProcess", release)
        self.assertNotIn("-MovoEndFirstPage", release)
        self.assertNotIn("_webProcessIdentifier", release)
        self.assertNotIn("movo-pages.log", release)
        # The recovery itself is in every build, and it gives up.
        self.assertIn("guard backForwardList.currentItem == nil, let startURL else", release)
        self.assertIn("guard reopened < 3 else { return nil }", release)
        self.assertIn("startURL = bridge?.config.appStartServerURL", release)
        acceptance = (SOURCE.parents[1] / "ios/App/UITests/MOVOAcceptance.swift").read_text()
        self.assertIn('app.launchArguments = ["-MovoEndFirstPage"]', acceptance)

    def test_web_loading_says_how_far_the_page_got(self):
        with tempfile.TemporaryDirectory() as directory:
            record = smoke.Path(directory) / "Documents" / "movo-pages.log"
            record.parent.mkdir()
            asked = []

            def report(runner=None):
                output = io.StringIO()
                with contextlib.redirect_stdout(output):
                    smoke.report_web_loading("iphone", runner=runner or (
                        lambda args, timeout: asked.append(args) or directory + "\n"))
                return output.getvalue()

            self.assertEqual(report(), "::warning title=MOVO page loading::Not recorded: FileNotFoundError\n")
            self.assertEqual(asked, [["xcrun", "simctl", "get_app_container", "iphone", smoke.BUNDLE_ID, "data"]])
            record.write_text("")
            self.assertEqual(report(), "::warning title=MOVO page loading::nothing recorded\n")
            record.write_text("launch 2026-12-25T02:00:00Z\n0.0s process 0, idle 0%, no page open\n"
                              "0.4s process 41, loading 10%, no page open\n"
                              "launch 2026-12-25T02:01:00Z\n0.0s process 0, idle 0%, no page open\n")
            self.assertEqual(report(), "::notice title=MOVO page loading::"
                             "2026-12-25T02:00:00Z | 0.0s process 0, idle 0%25, no page open | "
                             "0.4s process 41, loading 10%25, no page open%0A"
                             "2026-12-25T02:01:00Z | 0.0s process 0, idle 0%25, no page open\n")
            # The end of a run says which launch failed.
            record.write_text("".join(f"launch {number}\n0.0s process 0\n" for number in range(90)))
            self.assertEqual(report().count("process 0"), 40)
            self.assertIn("89 | 0.0s process 0", report())

            def unavailable(args, timeout):
                raise smoke.SmokeFailure("private path")
            self.assertEqual(report(unavailable), "::warning title=MOVO page loading::Not recorded: SmokeFailure\n")

    def test_failed_assertions_are_repeated_as_one_annotation(self):
        with tempfile.TemporaryDirectory() as directory:
            log = smoke.Path(directory) / "native.log"
            log.write_text("start\n/a/T.swift:9: error: -[S.T testA] : XCTAssertTrue failed - 50% gone\n" + "noise\n" * 300)
            output = io.StringIO()
            with contextlib.redirect_stdout(output):
                smoke.report_test_failures(log)
            self.assertEqual(output.getvalue(), "::error title=Failed XCTest assertions::"
                             "/a/T.swift:9: error: -[S.T testA] : XCTAssertTrue failed - 50%25 gone\n")
            log.write_text("Test Suite passed\n")
            output = io.StringIO()
            with contextlib.redirect_stdout(output):
                smoke.report_test_failures(log)
            self.assertEqual(output.getvalue(), "")

    def test_reduce_motion_is_set_on_the_selected_simulator_only(self):
        calls = []
        smoke.enable_reduce_motion("ipad-test-device", runner=lambda args, timeout: calls.append((args, timeout)))
        self.assertEqual([(["xcrun", "simctl", "spawn", "ipad-test-device", "defaults", "write",
                             "com.apple.Accessibility", "ReduceMotionEnabled", "-bool", "true"], 60)], calls)

    def test_motion_timeout_reboots_and_settles_once(self):
        calls = []
        def run(args, timeout):
            calls.append(args[2:4])
            if len(calls) == 1:
                raise smoke.SmokeFailure("spawn hung", timed_out=True)
        smoke.enable_reduce_motion("ipad", runner=run, sleeper=lambda seconds: calls.append(seconds))
        self.assertEqual(calls, [["spawn", "ipad"], ["shutdown", "ipad"], ["boot", "ipad"],
                                 ["bootstatus", "ipad"], smoke.POST_BOOT_SETTLE_SECONDS, ["spawn", "ipad"]])

    def test_motion_errors_and_repeat_timeout_are_fatal(self):
        for timed_out in (False, True):
            runner = mock.Mock(side_effect=smoke.SmokeFailure("spawn failed", timed_out=timed_out))
            with mock.patch.object(smoke, "recover_stalled_simulator") as restart:
                with self.assertRaises(smoke.SmokeFailure):
                    smoke.enable_reduce_motion("ipad", runner=runner, sleeper=mock.Mock())
                self.assertEqual(restart.call_count, int(timed_out))
                self.assertEqual(runner.call_count, 2 if timed_out else 1)

    def test_reduce_motion_is_set_after_boot_and_before_install(self):
        source = SOURCE.read_text()
        body = source[source.index("def smoke(app, screenshot"):source.index("def main():")]
        boot = body.index('"bootstatus", device_id, "-b"], 600)')
        motion = body.index("enable_reduce_motion(device_id)")
        install = body.index('"install", device_id, app]')
        settle = body.index("settle_after_boot(booted_at)")
        self.assertLess(boot, settle)
        self.assertLess(settle, motion)
        self.assertLess(motion, install)

    def test_xctest_recovers_a_runner_killed_before_connecting(self):
        status, commands, paths = self.run_xctest_attempts(
            (65, self.bootstrap_exit), (0, "** TEST SUCCEEDED **\n"),
        )
        self.assertIsNone(status)
        self.assertEqual(["test", "test-without-building"],
                         [command[-1] for command in commands if command[0] == "xcodebuild"])
        self.assertEqual([
            ["xcrun", "simctl", "shutdown", "ipad-test-device"],
            ["xcrun", "simctl", "boot", "ipad-test-device"],
            ["xcrun", "simctl", "bootstatus", "ipad-test-device", "-b"],
            ["settle", 60],
        ], [command for command in commands if command[0] == "settle" or command[1] == "simctl"])
        self.assertIn("attempt-1/native-visual.log", paths)
        self.assertIn("attempt-1/bootstrap-summary.txt", paths)
        self.assertIn("attempt-2/native-attachments/acceptance.png", paths)

    # iPad job 154927797477. The runner announced startup, but no test case began.
    preparation_exit = (
        "MOVOVisualAcceptance-Runner[31968:94630] [Default] Running tests...\n"
        "Testing failed:\n\tMOVOVisualAcceptance-Runner (31968) encountered an error "
        "(Early unexpected exit, operation never finished bootstrapping - no restart will be attempted. "
        "(Underlying Error: Test crashed with signal kill while preparing to run tests.))\n"
        "** TEST FAILED **\nTesting started\n"
    )

    def test_xctest_recovers_a_runner_killed_while_preparing_tests(self):
        status, commands, paths = self.run_xctest_attempts(
            (65, self.preparation_exit), (0, "** TEST SUCCEEDED **\n"),
        )
        self.assertIsNone(status)
        self.assertEqual(["test", "test-without-building"],
                         [command[-1] for command in commands if command[0] == "xcodebuild"])
        self.assertIn("attempt-1/bootstrap-summary.txt", paths)
        self.assertIn("attempt-2/native-attachments/acceptance.png", paths)

    # iPhone 17 Pro Max, job 156753952051. The XCTest runner's waiter
    # stalled in bootstrap. There was no app test case or suite yet.
    stalled_waiter = (
        "MOVOVisualAcceptance-Runner[24890:73765] [Default] Running tests...\n"
        "Testing failed:\n\tMOVOVisualAcceptance-Runner (24890) encountered an error "
        "(The test runner crashed while preparing to run tests: MOVOVisualAcceptance-Runner "
        "at -[XCTWaiter(StallHandling) handleStalledWait:])\n** TEST FAILED **\nTesting started\n"
    )

    def test_stalled_xctest_waiter_can_reuse_the_same_build_once_before_tests(self):
        status, commands, paths = self.run_xctest_attempts((65, self.stalled_waiter), (0, "** TEST SUCCEEDED **\n"))
        self.assertIsNone(status)
        self.assertEqual(["test", "test-without-building"],
                         [command[-1] for command in commands if command[0] == "xcodebuild"])
        self.assertIn("attempt-1/bootstrap-summary.txt", paths)
        self.assertIn("attempt-2/native-attachments/acceptance.png", paths)
        failed, _, _ = self.run_xctest_attempts((65, self.stalled_waiter), (65, self.stalled_waiter))
        self.assertIn("failed on attempt 2", failed)

    def test_xctest_does_not_retry_after_an_assertion_or_app_crash(self):
        for log in (
            "Test Suite 'Acceptance' started at 05:50:52.\n" + self.preparation_exit,
            "Test Case '-[Acceptance testAppearance]' started.\n" + self.preparation_exit,
            "MOVOAcceptance.swift:92: error: XCTFail failed\n" + self.preparation_exit,
            self.preparation_exit.replace("while preparing to run tests", "while running tests"),
            self.preparation_exit.replace("MOVOVisualAcceptance-Runner", "App"),
            self.preparation_exit.replace("signal kill", "signal abort"),
            "Test Suite 'MOVOAcceptance' started.\n" + self.stalled_waiter,
            "XCTAssertTrue failed\n" + self.stalled_waiter,
            self.stalled_waiter.replace("handleStalledWait:", "otherCrash:"),
            self.stalled_waiter.replace("MOVOVisualAcceptance-Runner (24890)", "App (24890)"),
            self.stalled_waiter.replace("preparing to run tests", "running tests"),
            "Test Case '-[Acceptance testAppearance]' started.\nXCTAssertTrue failed\n" + self.bootstrap_exit,
            "Test case 'Acceptance.testAppearance()' failed on 'iPad'.\n" + self.bootstrap_exit,
            "MOVOAcceptance.swift:92: error: XCTFail failed\n" + self.bootstrap_exit,
            self.bootstrap_exit.replace("MOVOVisualAcceptance-Runner", "OtherTestRunner"),
            "MOVO crashed while running the acceptance test.\n** TEST FAILED **\n",
        ):
            with self.subTest(log=log):
                status, commands, _ = self.run_xctest_attempts((65, log))
                self.assertIsInstance(status, str, "a genuine test failure must not reach a retry")
                self.assertIn("XCTest failed", status)
                self.assertEqual(1, sum(command[0] == "xcodebuild" for command in commands))
                self.assertFalse(any(command[1] == "simctl" for command in commands))

    def test_a_second_bootstrap_failure_fails_and_preserves_both_run_logs(self):
        status, commands, paths = self.run_xctest_attempts(
            (65, self.bootstrap_exit), (65, self.preparation_exit),
        )
        self.assertIn("XCTest failed", status)
        self.assertEqual(2, sum(command[0] == "xcodebuild" for command in commands))
        self.assertIn("attempt-1/native-visual.log", paths)
        self.assertIn("attempt-2/native-visual.log", paths)

    def test_preparation_message_cannot_recover_a_cancelled_build_or_supply_missing_evidence(self):
        status, commands, _ = self.run_xctest_attempts((130, self.preparation_exit))
        self.assertIn("exit status 130", status)
        self.assertEqual(1, sum(command[0] == "xcodebuild" for command in commands))
        status, _, _ = self.run_xctest_attempts(
            (65, self.preparation_exit), (0, "** TEST SUCCEEDED **\n"), screenshot=None,
        )
        self.assertIn("PNG screenshot", status)

    def test_xctest_success_still_requires_an_actual_screenshot_attachment(self):
        for screenshot in (None, b"invalid screenshot"):
            with self.subTest(screenshot=screenshot):
                status, commands, _ = self.run_xctest_attempts(
                    (0, "** TEST SUCCEEDED **\n"), screenshot=screenshot,
                )
                self.assertIsInstance(status, str, "a filename alone does not establish screenshot evidence")
                self.assertIn("PNG screenshot", status)
                self.assertEqual(1, sum(command[0] == "xcodebuild" for command in commands))

    def test_device_family_never_silently_substitutes_a_phone_for_duo_or_ipad(self):
        import json
        devices = json.dumps({"devices": {"iOS 27.1": [
            {"name": "iPhone 18", "udid": "phone", "isAvailable": True},
            {"name": "iPhone Duo", "udid": "duo", "isAvailable": True},
            {"name": "iPad Pro", "udid": "ipad", "isAvailable": True},
        ]}})
        self.assertEqual("duo", smoke.choose_iphone(devices, "duo")["udid"])
        self.assertEqual("ipad", smoke.choose_iphone(devices, "ipad")["udid"])
        with self.assertRaisesRegex(smoke.SmokeFailure, "No available duo"):
            smoke.choose_iphone(json.dumps({"devices": {"iOS 27.1": [
                {"name": "iPhone 18", "udid": "phone", "isAvailable": True}
            ]}}), "duo")

    def test_standard_phone_and_full_display_duo_cannot_be_substituted(self):
        import json
        old_duo = json.dumps({"devices": {"iOS 27.0": [
            {"name": "iPhone Duo", "udid": "duo", "isAvailable": True},
        ]}})
        for family in ("iphone", "duo"):
            with self.assertRaises(smoke.SmokeFailure):
                smoke.choose_iphone(old_duo, family)

    def test_prefers_feedback_model_on_newest_runtime_when_installed(self):
        import json
        devices = {"devices": {"iOS 27.3": [
            {"name": "iPhone 17", "udid": "other", "isAvailable": True, "state": "Booted"},
            {"name": "iPhone 17 Pro Max", "udid": "test", "isAvailable": True},
        ]}}
        self.assertEqual("test", smoke.choose_iphone(json.dumps(devices))["udid"])

    def test_prefers_booted_iphone(self):
        devices = {
            "devices": {
                "iOS 26.5": [
                    {"name": "iPhone 17", "udid": "cold", "isAvailable": True, "state": "Shutdown"},
                    {"name": "iPhone 16", "udid": "warm", "isAvailable": True, "state": "Booted"},
                    {"name": "iPad", "udid": "tablet", "isAvailable": True, "state": "Booted"},
                ]
            }
        }
        import json
        self.assertEqual("warm", smoke.choose_iphone(json.dumps(devices))["udid"])

    def test_recovery_restarts_just_selected_device_without_erasing(self):
        runner = mock.Mock()
        smoke.recover_stalled_simulator("device1", runner=runner)
        self.assertEqual([
            ["xcrun", "simctl", "shutdown", "device1"],
            ["xcrun", "simctl", "boot", "device1"],
            ["xcrun", "simctl", "bootstatus", "device1", "-b"],
        ], [call.args[0] for call in runner.call_args_list])
        self.assertEqual([300, 90, 450], [call.kwargs["timeout"] for call in runner.call_args_list])

    def test_failed_recovery_does_not_hide_a_failed_launch(self):
        runner = mock.Mock(side_effect=smoke.SmokeFailure("launch IPC timeout", timed_out=True))
        recovery = mock.Mock(side_effect=smoke.SmokeFailure("CoreSimulator reboot failed"))
        with self.assertRaisesRegex(smoke.SmokeFailure, "reboot failed"):
            smoke.launch_with_cold_boot_retry("device1", "/tmp/App.app", runner=runner, sleeper=mock.Mock(), recovery=recovery)
        runner.assert_called_once()
        recovery.assert_called_once_with("device1")

    def test_prefers_matching_runtime_over_newer_preview_and_older_default(self):
        devices = {"devices": {
            f"com.apple.CoreSimulator.SimRuntime.iOS-{key}": [
                {"name": "iPhone 17", "udid": key, "isAvailable": True,
                 "state": "Shutdown" if key == "27-3" else "Booted"}
            ] for key in ("27-1", "27-2", "27-3")
        }}
        self.assertEqual("27-3", smoke.choose_iphone(json.dumps(devices))["udid"])

    def test_prefers_newest_ios_runtime_over_booted_older_one(self):
        devices = {"devices": {
            "com.apple.CoreSimulator.SimRuntime.iOS-26-2": [
                {"name": "iPhone 17", "udid": "old", "isAvailable": True, "state": "Booted"}
            ],
            "com.apple.CoreSimulator.SimRuntime.iOS-26-5": [
                {"name": "iPhone 17 Pro", "udid": "new", "isAvailable": True, "state": "Shutdown"}
            ],
        }}
        import json
        selected = smoke.choose_iphone(json.dumps(devices))
        self.assertEqual("new", selected["udid"])
        self.assertEqual((26, 5), selected["_version"])

    def test_prefers_booted_iphone_within_newest_runtime(self):
        devices = {"devices": {
            "iOS 26.5": [
                {"name": "iPhone 17", "udid": "cold", "isAvailable": True, "state": "Shutdown"},
                {"name": "iPhone 16", "udid": "warm", "isAvailable": True, "state": "Booted"},
            ]
        }}
        import json
        self.assertEqual("warm", smoke.choose_iphone(json.dumps(devices))["udid"])

    def test_rejects_missing_iphone(self):
        with self.assertRaisesRegex(smoke.SmokeFailure, "No available iPhone"):
            smoke.choose_iphone('{"devices":{"iOS":[]}}')

    def test_rejects_bad_device_json(self):
        with self.assertRaisesRegex(smoke.SmokeFailure, "Could not parse"):
            smoke.choose_iphone("not json")

    def test_retries_only_transient_launch_timeout(self):
        runner = mock.Mock(side_effect=[smoke.SmokeFailure("slow", timed_out=True), "", "", "", "", "/reinstalled/App.app", ""])
        sleeper = mock.Mock()
        smoke.launch_with_cold_boot_retry("device1", "/tmp/App.app", runner=runner, sleeper=sleeper)
        self.assertEqual([
            mock.call(["xcrun", "simctl", "launch", "device1", smoke.BUNDLE_ID], timeout=180),
            mock.call(["xcrun", "simctl", "shutdown", "device1"], timeout=300),
            mock.call(["xcrun", "simctl", "boot", "device1"], timeout=90),
            mock.call(["xcrun", "simctl", "bootstatus", "device1", "-b"], timeout=450),
            mock.call(["xcrun", "simctl", "install", "device1", "/tmp/App.app"], timeout=180),
            mock.call(["xcrun", "simctl", "get_app_container", "device1", smoke.BUNDLE_ID, "app"], timeout=60),
            mock.call(["xcrun", "simctl", "launch", "device1", smoke.BUNDLE_ID], timeout=180),
        ], runner.call_args_list)
        # The relaunch waits the full post-boot settle time, not a short fixed pause.
        sleeper.assert_called_once_with(smoke.POST_BOOT_SETTLE_SECONDS)

    def test_first_launch_waits_out_the_post_boot_settle_time(self):
        # bootstatus returned at t=100; the install took 22 s, so 38 s remain.
        runner = mock.Mock(return_value="")
        sleeper = mock.Mock()
        smoke.launch_with_cold_boot_retry("device1", "/tmp/App.app", runner=runner, sleeper=sleeper,
                                          booted_at=100.0, clock=lambda: 122.0)
        sleeper.assert_called_once_with(38)
        runner.assert_called_once_with(
            ["xcrun", "simctl", "launch", "device1", smoke.BUNDLE_ID], timeout=180)

    def test_no_extra_wait_once_the_simulator_has_settled(self):
        sleeper = mock.Mock()
        self.assertEqual(0, smoke.settle_after_boot(100.0, clock=lambda: 175.0, sleeper=sleeper))
        self.assertEqual(0, smoke.settle_after_boot(None, clock=lambda: 0.0, sleeper=sleeper))
        sleeper.assert_not_called()

    def test_settle_never_changes_the_launch_timeout_or_retry_budget(self):
        runner = mock.Mock(side_effect=[
            smoke.SmokeFailure("slow", timed_out=True), "", "", "", "", "/reinstalled/App.app",
            smoke.SmokeFailure("still slow", timed_out=True),
        ])
        with self.assertRaisesRegex(smoke.SmokeFailure, "still slow"):
            smoke.launch_with_cold_boot_retry("device1", "/tmp/App.app", runner=runner, sleeper=mock.Mock(),
                                              booted_at=0.0, clock=lambda: 0.0)
        launches = [c for c in runner.call_args_list if c.args[0][1:3] == ["simctl", "launch"]]
        self.assertEqual([180, 180], [c.kwargs["timeout"] for c in launches])

    def test_openurl_recovery_settles_before_relaunch(self):
        events = []
        count = 0
        def runner(args, timeout):
            nonlocal count
            events.append(args[2])
            if args[1:3] == ["simctl", "openurl"]:
                count += 1
                if count == 1:
                    raise smoke.SmokeFailure("CoreSimulator stuck", timed_out=True)
            return ""
        smoke.open_log_url_with_one_cold_recovery(
            "device1", "/tmp/MOVO.app", runner=runner,
            sleeper=lambda seconds: events.append(f"sleep {seconds}"), clock=lambda: 50.0)
        relaunch = events.index("launch")
        self.assertEqual(f"sleep {smoke.POST_BOOT_SETTLE_SECONDS}", events[relaunch - 1])
        self.assertEqual("install", events[relaunch - 2])

    def test_real_launch_error_fails_immediately(self):
        runner = mock.Mock(side_effect=smoke.SmokeFailure("app rejected launch"))
        with self.assertRaisesRegex(smoke.SmokeFailure, "app rejected"):
            smoke.launch_with_cold_boot_retry("device1", "/tmp/App.app", runner=runner, sleeper=mock.Mock())
        runner.assert_called_once()

    def test_second_timeout_remains_failure(self):
        runner = mock.Mock(side_effect=[
            smoke.SmokeFailure("slow", timed_out=True), "", "", "", "", "/reinstalled/App.app",
            smoke.SmokeFailure("still slow", timed_out=True),
        ])
        calls = mock.Mock()
        calls.runner = runner
        with self.assertRaisesRegex(smoke.SmokeFailure, "still slow"):
            smoke.launch_with_cold_boot_retry("device1", "/tmp/App.app", runner=runner, sleeper=mock.Mock(), on_timeout=calls.diagnose)
        self.assertEqual(7, runner.call_count)
        self.assertEqual([
            mock.call.runner(["xcrun", "simctl", "launch", "device1", smoke.BUNDLE_ID], timeout=180),
            mock.call.diagnose("device1", 1),
            mock.call.runner(["xcrun", "simctl", "shutdown", "device1"], timeout=300),
            mock.call.runner(["xcrun", "simctl", "boot", "device1"], timeout=90),
            mock.call.runner(["xcrun", "simctl", "bootstatus", "device1", "-b"], timeout=450),
            mock.call.runner(["xcrun", "simctl", "install", "device1", "/tmp/App.app"], timeout=180),
            mock.call.runner(["xcrun", "simctl", "get_app_container", "device1", smoke.BUNDLE_ID, "app"], timeout=60),
            mock.call.runner(["xcrun", "simctl", "launch", "device1", smoke.BUNDLE_ID], timeout=180),
            mock.call.diagnose("device1", 2),
        ], calls.mock_calls)

    def test_launch_context_reports_only_target_job_status_and_withholds_raw_output(self):
        container = mock.Mock(returncode=0, stdout="/private/synthetic-app-path")
        services = mock.Mock(returncode=0, stdout=f"- 9 application.{smoke.BUNDLE_ID}.fixture\n14 0 other.job\n")
        with mock.patch.object(smoke.subprocess, "run", side_effect=[container, services]) as command:
            with mock.patch("builtins.print") as log:
                smoke.report_launch_timeout_context("device1", 1)
        self.assertEqual([12, 12], [call.kwargs["timeout"] for call in command.call_args_list])
        self.assertEqual(["get_app_container", "spawn"], [call.args[0][2] for call in command.call_args_list])
        log.assert_called_once_with("MOVO launch timeout attempt 1: app container confirmed, "
                                    "simulator launchd job listed without a PID (exit status 9).", flush=True)

    def test_launch_context_tolerates_stalled_or_missing_probe(self):
        with mock.patch.object(smoke.subprocess, "run", side_effect=[subprocess_timeout(), OSError(), OSError()]):
            with mock.patch("builtins.print") as log:
                self.assertIsNone(smoke.report_launch_timeout_context("device1", 2))
        log.assert_any_call("MOVO launch timeout attempt 2: app container timed out, "
                            "simulator launchd job unavailable.", flush=True)
        log.assert_any_call("Simulator launch service events: unavailable.", flush=True)

    def test_only_a_stalled_container_and_absent_job_get_more_recovery_time(self):
        listing = "PID Status Label\n23 0 com.apple.SpringBoard\n"
        for container, services, expected in (
            (subprocess_timeout(), listing, 300),
            (subprocess_timeout(), listing + f"15 0 UIKitApplication:{smoke.BUNDLE_ID}[0x123][rb-legacy]\n", 180),
            (subprocess_timeout(), listing + f"15 0 application.{smoke.BUNDLE_ID}.987\n", 180),
            (subprocess_timeout(), "", 180),
            (subprocess_timeout(), "PID Status Label\n", 180),
            (OSError(), listing, 180),
            (mock.Mock(returncode=1, stdout=""), listing, 180),
            (mock.Mock(returncode=0, stdout="/private/App.app"), listing, 180),
        ):
            with self.subTest(container=container, services=services):
                runner = mock.Mock(side_effect=[
                    smoke.SmokeFailure("stalled", timed_out=True), "", "", "", "", "/private/App.app", ""])
                probes = [container, mock.Mock(returncode=0, stdout=services)]
                with mock.patch.object(smoke.subprocess, "run", side_effect=probes):
                    smoke.launch_with_cold_boot_retry("device1", "/tmp/App.app", runner=runner,
                        sleeper=mock.Mock(), on_timeout=smoke.report_launch_timeout_context)
                self.assertEqual([180, expected], [call.kwargs["timeout"] for call in runner.call_args_list
                                                    if call.args[0][2] == "launch"])
                self.assertEqual(1, sum(call.args[0][2] == "shutdown" for call in runner.call_args_list))

    def test_stalled_simulator_retry_still_fails_and_does_not_log_private_guest_data(self):
        listing = mock.Mock(returncode=0, stdout="23 0 com.apple.SpringBoard\n")
        events = mock.Mock(returncode=0, stdout="SpringBoard[22:1] /private/data\nrunningboardd[58:4] private-content\n")
        probes = [subprocess_timeout(), listing, subprocess_timeout(), listing, events]
        runner = mock.Mock(side_effect=[
            smoke.SmokeFailure("stalled", timed_out=True), "", "", "", "", "/private/App.app",
            smoke.SmokeFailure("recovery exhausted", timed_out=True)])
        with mock.patch.object(smoke.subprocess, "run", side_effect=probes) as command, mock.patch("builtins.print") as log:
            with self.assertRaisesRegex(smoke.SmokeFailure, "recovery exhausted"):
                smoke.launch_with_cold_boot_retry("device1", "/tmp/App.app", runner=runner,
                    sleeper=mock.Mock(), on_timeout=smoke.report_launch_timeout_context)
        self.assertEqual(7, runner.call_count)
        self.assertEqual(300, runner.call_args.kwargs["timeout"])
        self.assertEqual(["xcrun", "simctl", "spawn", "device1", "log", "show"], command.call_args.args[0][:6])
        self.assertIn(smoke.BUNDLE_ID, command.call_args.args[0][-1])
        self.assertEqual(12, command.call_args.kwargs["timeout"])
        log.assert_any_call("Simulator launch service events: 2.", flush=True)
        self.assertNotIn("private", str(log.mock_calls))

    def test_observed_movo_process_failure_is_not_retried_as_an_ipc_timeout(self):
        for label in (f"UIKitApplication:{smoke.BUNDLE_ID}[0x12][rb-legacy]", f"application.{smoke.BUNDLE_ID}.123"):
            runner = mock.Mock(side_effect=smoke.SmokeFailure("timeout", timed_out=True))
            services = mock.Mock(returncode=0, stdout=f"- 9 {label}\n")
            with mock.patch.object(smoke.subprocess, "run", side_effect=[subprocess_timeout(), services]):
                with self.assertRaisesRegex(smoke.SmokeFailure, "MOVO process exited"):
                    smoke.launch_with_cold_boot_retry("device1", "/tmp/App.app", runner=runner,
                        sleeper=mock.Mock(), on_timeout=smoke.report_launch_timeout_context)
            runner.assert_called_once()

    def test_launch_success_does_not_restart_simulator(self):
        runner = mock.Mock(return_value="")
        sleeper = mock.Mock()
        smoke.launch_with_cold_boot_retry("device1", "/tmp/App.app", runner=runner, sleeper=sleeper)
        runner.assert_called_once_with(
            ["xcrun", "simctl", "launch", "device1", smoke.BUNDLE_ID], timeout=180)
        sleeper.assert_not_called()

    def test_timeout_reinstalls_same_build_after_settle_and_requires_registration(self):
        for container in ("", "App.app", "/tmp/Other.app", "/tmp/App.app\n/tmp/App.app"):
            with self.subTest(container=container):
                events = []
                def runner(args, timeout):
                    events.append(args[2])
                    if args[2] == "launch":
                        raise smoke.SmokeFailure("launch stalled", timed_out=True)
                    if args[2] == "get_app_container":
                        return container
                    return ""
                with self.assertRaisesRegex(smoke.SmokeFailure, "registration"):
                    smoke.launch_with_cold_boot_retry(
                        "ipad", "/tmp/App.app", runner=runner, sleeper=events.append)
                self.assertEqual(events, ["launch", "shutdown", "boot", "bootstatus",
                                          smoke.POST_BOOT_SETTLE_SECONDS, "install", "get_app_container"])

    def test_registration_paths_are_not_printed(self):
        args = ["xcrun", "simctl", "get_app_container", "device1", smoke.BUNDLE_ID, "app"]
        for code in (0, 1):
            result = subprocess.CompletedProcess(args, code, "/private/synthetic/App.app\n", "/private/synthetic")
            with mock.patch.object(smoke.subprocess, "run", return_value=result), mock.patch("builtins.print") as log:
                if code:
                    with self.assertRaises(smoke.SmokeFailure) as failure:
                        smoke.run_command(args, 60)
                    self.assertNotIn("/private/synthetic", str(failure.exception))
                else:
                    self.assertEqual(smoke.run_command(args, 60), result.stdout)
                self.assertNotIn("/private/synthetic", str(log.mock_calls))

    def test_launch_recovery_failure_never_retries_launch(self):
        for failed_step in ("shutdown", "boot", "bootstatus", "install", "get_app_container"):
            with self.subTest(failed_step=failed_step):
                commands = []
                def runner(args, timeout):
                    commands.append(args)
                    if args[1:3] == ["simctl", "launch"]:
                        raise smoke.SmokeFailure("launch stuck", timed_out=True)
                    if args[1:3] == ["simctl", failed_step]:
                        raise smoke.SmokeFailure("recovery failed")
                    return ""
                with self.assertRaisesRegex(smoke.SmokeFailure, "recovery failed"):
                    smoke.launch_with_cold_boot_retry(
                        "device1", "/tmp/App.app", runner=runner, sleeper=lambda _: None)
                self.assertEqual(1, sum(cmd[1:3] == ["simctl", "launch"] for cmd in commands))

    def test_launch_recovery_app_error_fails_without_another_reboot(self):
        runner = mock.Mock(side_effect=[
            smoke.SmokeFailure("slow", timed_out=True), "", "", "", "", "/reinstalled/App.app",
            smoke.SmokeFailure("app rejected launch"),
        ])
        with self.assertRaisesRegex(smoke.SmokeFailure, "app rejected"):
            smoke.launch_with_cold_boot_retry("device1", "/tmp/App.app", runner=runner, sleeper=mock.Mock())
        self.assertEqual(7, runner.call_count)

    def test_screenshot_timeout_retries_once(self):
        runner = mock.Mock(side_effect=[smoke.SmokeFailure("slow screenshot", timed_out=True), None])
        sleeper = mock.Mock()
        smoke.capture_screenshot_with_timeout_retry("device1", "/tmp/test.png",
                                                    runner=runner, sleeper=sleeper)
        self.assertEqual(2, runner.call_count)
        self.assertEqual(90, runner.call_args.kwargs["timeout"])
        sleeper.assert_called_once_with(15)

    def test_screenshot_second_timeout_fails_ci(self):
        runner = mock.Mock(side_effect=smoke.SmokeFailure("still stuck", timed_out=True))
        with self.assertRaisesRegex(smoke.SmokeFailure, "still stuck"):
            smoke.capture_screenshot_with_timeout_retry("device1", "/tmp/test.png",
                                                        runner=runner, sleeper=mock.Mock())
        self.assertEqual(2, runner.call_count)

    def test_screenshot_non_timeout_fails_immediately(self):
        runner = mock.Mock(side_effect=smoke.SmokeFailure("device rejected screenshot"))
        with self.assertRaisesRegex(smoke.SmokeFailure, "device rejected screenshot"):
            smoke.capture_screenshot_with_timeout_retry("device1", "/tmp/test.png",
                                                        runner=runner, sleeper=mock.Mock())
        runner.assert_called_once()

    def test_subprocess_timeout_is_not_success(self):
        with mock.patch.object(smoke.subprocess, "run", side_effect=subprocess_timeout()):
            with self.assertRaises(smoke.SmokeFailure) as caught:
                smoke.run_command(["xcrun", "simctl", "launch"], timeout=5)
        self.assertTrue(caught.exception.timed_out)

    def test_subprocess_nonzero_is_not_retryable_timeout(self):
        result = mock.Mock(returncode=1, stdout="", stderr="launch failed")
        with mock.patch.object(smoke.subprocess, "run", return_value=result):
            with self.assertRaisesRegex(smoke.SmokeFailure, "launch failed") as caught:
                smoke.run_command(["xcrun", "simctl", "launch"], timeout=5)
        self.assertFalse(caught.exception.timed_out)


    def test_cold_restart_only_after_double_screenshot_timeout(self):
        calls = []
        screenshot_attempts = [smoke.SmokeFailure("screenshot stuck", timed_out=True),
                               smoke.SmokeFailure("still stuck", timed_out=True), None]
        def runner(args, timeout):
            calls.append((args, timeout))
            if args[1:3] == ["simctl", "io"]:
                result = screenshot_attempts.pop(0)
                if result:
                    raise result
            return ""
        smoke.capture_screenshot_with_one_cold_recovery(
            "device1", "/tmp/movo.app", "/tmp/movo-test.png",
            runner=runner, sleeper=lambda _: None)
        commands = [args for args, _ in calls]
        self.assertEqual(3, sum(cmd[1:3] == ["simctl", "io"] for cmd in commands))
        self.assertIn(["xcrun", "simctl", "shutdown", "device1"], commands)
        self.assertIn(["xcrun", "simctl", "boot", "device1"], commands)
        self.assertIn(["xcrun", "simctl", "install", "device1", "/tmp/movo.app"], commands)
        self.assertIn(["xcrun", "simctl", "launch", "device1", smoke.BUNDLE_ID], commands)
        self.assertTrue(any(cmd[1:3] == ["simctl", "openurl"] for cmd in commands))

    def test_non_timeout_screenshot_failure_never_restarts_simulator(self):
        calls = []
        def runner(args, timeout):
            calls.append(args)
            raise smoke.SmokeFailure("screenshot denied")
        with self.assertRaisesRegex(smoke.SmokeFailure, "denied"):
            smoke.capture_screenshot_with_one_cold_recovery(
                "device1", "/tmp/movo.app", "/tmp/test.png",
                runner=runner, sleeper=lambda _: None)
        self.assertEqual(1, len(calls))

    def test_second_failure_after_cold_restart_fails_the_gate(self):
        calls = []
        def runner(args, timeout):
            calls.append(args)
            if args[1:3] == ["simctl", "io"]:
                raise smoke.SmokeFailure("stalled", timed_out=True)
            return ""
        with self.assertRaisesRegex(smoke.SmokeFailure, "stalled"):
            smoke.capture_screenshot_with_one_cold_recovery(
                "device1", "/tmp/movo.app", "/tmp/test.png",
                runner=runner, sleeper=lambda _: None)
        self.assertEqual(4, sum(cmd[1:3] == ["simctl", "io"] for cmd in calls))

    def test_restart_deep_link_error_still_fails_ci(self):
        def runner(args, timeout):
            if args[1:3] == ["simctl", "io"]:
                raise smoke.SmokeFailure("stalled", timed_out=True)
            if args[1:3] == ["simctl", "openurl"]:
                raise smoke.SmokeFailure("deep link refused")
            return ""
        with self.assertRaisesRegex(smoke.SmokeFailure, "deep link refused"):
            smoke.capture_screenshot_with_one_cold_recovery(
                "device1", "/tmp/movo.app", "/tmp/test.png",
                runner=runner, sleeper=lambda _: None)


    def test_openurl_success_does_not_restart_simulator(self):
        runner = mock.Mock(return_value="")
        sleeper = mock.Mock()
        smoke.open_log_url_with_one_cold_recovery("device1", "/tmp/MOVO.app", runner=runner, sleeper=sleeper)
        runner.assert_called_once_with(
            ["xcrun", "simctl", "openurl", "device1", smoke.SMOKE_LOG_URL], timeout=90)
        sleeper.assert_not_called()

    def test_openurl_timeout_restarts_and_replays_before_success(self):
        calls = []
        count = 0
        def runner(args, timeout):
            nonlocal count
            calls.append((args, timeout))
            if args[1:3] == ["simctl", "openurl"]:
                count += 1
                if count == 1:
                    raise smoke.SmokeFailure("CoreSimulator stuck", timed_out=True)
            return ""
        smoke.open_log_url_with_one_cold_recovery(
            "device1", "/tmp/MOVO.app", runner=runner, sleeper=lambda _: None)
        commands = [args for args, _ in calls]
        self.assertEqual(2, count)
        self.assertEqual(["xcrun", "simctl", "shutdown", "device1"], commands[1])
        self.assertIn(["xcrun", "simctl", "boot", "device1"], commands)
        self.assertIn(["xcrun", "simctl", "install", "device1", "/tmp/MOVO.app"], commands)
        self.assertIn(["xcrun", "simctl", "launch", "device1", smoke.BUNDLE_ID], commands)
        self.assertEqual(["xcrun", "simctl", "openurl", "device1", smoke.SMOKE_LOG_URL], commands[-1])

    def test_second_openurl_timeout_is_a_hard_failure(self):
        commands = []
        def runner(args, timeout):
            commands.append(args)
            if args[1:3] == ["simctl", "openurl"]:
                raise smoke.SmokeFailure("CoreSimulator still stuck", timed_out=True)
            return ""
        with self.assertRaisesRegex(smoke.SmokeFailure, "still stuck"):
            smoke.open_log_url_with_one_cold_recovery(
                "device1", "/tmp/MOVO.app", runner=runner, sleeper=lambda _: None)
        self.assertEqual(2, sum(args[1:3] == ["simctl", "openurl"] for args in commands))

    def test_openurl_non_timeout_failure_is_not_retried(self):
        runner = mock.Mock(side_effect=smoke.SmokeFailure("app refused URL"))
        with self.assertRaisesRegex(smoke.SmokeFailure, "refused"):
            smoke.open_log_url_with_one_cold_recovery(
                "device1", "/tmp/MOVO.app", runner=runner, sleeper=mock.Mock())
        runner.assert_called_once()

    def test_openurl_recovery_reboot_failure_fails_without_false_success(self):
        calls = []
        def runner(args, timeout):
            calls.append(args)
            if args[1:3] == ["simctl", "openurl"]:
                raise smoke.SmokeFailure("timeout", timed_out=True)
            if args[1:3] == ["simctl", "boot"]:
                raise smoke.SmokeFailure("boot unavailable")
            return ""
        with self.assertRaisesRegex(smoke.SmokeFailure, "boot unavailable"):
            smoke.open_log_url_with_one_cold_recovery(
                "device1", "/tmp/MOVO.app", runner=runner, sleeper=lambda _: None)
        self.assertEqual(1, sum(args[1:3] == ["simctl", "openurl"] for args in calls))


def subprocess_timeout():
    import subprocess
    return subprocess.TimeoutExpired(["xcrun"], 5)


if __name__ == "__main__":
    unittest.main()

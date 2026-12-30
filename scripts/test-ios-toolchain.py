#!/usr/bin/env python3
"""Toolchain selection tests; these do not execute Xcode or certify a device."""
import importlib.util
import io
import os
from pathlib import Path
import plistlib
import tempfile
import unittest
from unittest import mock

spec = importlib.util.spec_from_file_location("toolchain", Path(__file__).with_name("select-ios-toolchain.py"))
toolchain = importlib.util.module_from_spec(spec)
spec.loader.exec_module(toolchain)


class ToolchainTests(unittest.TestCase):
    def test_stable_version_rejects_beta_and_malformed_versions(self):
        self.assertEqual((27, 1, 0), toolchain.stable_version("27.1"))
        self.assertEqual((26, 6, 1), toolchain.stable_version("26.6.1"))
        for value in (None, "", "27.1 beta", "27.1.0.1", "latest"):
            self.assertIsNone(toolchain.stable_version(value))

    def execute(self, *args, versions=None, xcode="Xcode 27.3\nBuild version 27C47", sdks=None, links=None):
        versions = versions or {"/Applications/Xcode_26.6.app": "26.6", "/Applications/Xcode.app": "27.1",
                                "/Applications/Xcode_27.3.app": "27.3", "/Applications/Xcode_27.2.app": "27.2",
                                "/Applications/Xcode_28_beta.app": "28.0"}
        sdks = sdks or {}
        # The fake inventory must not follow the host Mac's real Xcode symlinks.
        links = links or {}
        actual_open = open
        def read(path, mode, **kwargs):
            if mode != "rb":
                return actual_open(path, mode, **kwargs)
            app = path.split("/Contents/")[0]
            return io.BytesIO(plistlib.dumps({"CFBundleShortVersionString": versions[app]}))
        def run_tool(cmd, **kwargs):
            return mock.Mock(stdout=xcode if cmd[0] == 'xcodebuild' else sdks.get(cmd[2], '27.3'))
        files = tempfile.TemporaryDirectory()
        self.addCleanup(files.cleanup)
        self.env = Path(files.name) / "env"
        self.summary = Path(files.name) / "summary"
        with mock.patch.object(toolchain.glob, "glob", return_value=list(versions)), \
                mock.patch.object(toolchain.os.path, "realpath", side_effect=lambda path: links.get(path, path)), \
                mock.patch("builtins.open", side_effect=read), \
                mock.patch.dict(os.environ, {"GITHUB_ENV": str(self.env), "GITHUB_STEP_SUMMARY": str(self.summary)}), \
                mock.patch("sys.argv", ["select-ios-toolchain.py", *args]), \
                mock.patch.object(toolchain.subprocess, "run", side_effect=run_tool) as run:
            toolchain.main()
            return run.call_args_list

    def test_uses_exact_stable_version_even_with_newer_installations_and_an_older_default(self):
        calls = self.execute()
        developer = "/Applications/Xcode_27.3.app/Contents/Developer"
        self.assertTrue(all(call.kwargs["env"]["DEVELOPER_DIR"] == developer for call in calls))
        self.assertEqual(["xcrun", "--sdk", "iphoneos", "--show-sdk-version"], calls[1].args[0])
        self.assertEqual(self.env.read_text(), f"DEVELOPER_DIR={developer}\n")
        self.assertIn("27C47", self.summary.read_text())
        self.assertIn("iphoneos 27.3", self.summary.read_text())

    def test_duo_build_uses_capable_runner_and_exercises_the_native_ui(self):
        folder = Path(__file__).resolve().parents[1] / ".github/workflows"
        workflow = (folder / "ios-build.yml").read_text()
        for name, count in [("ios-build", 1), ("apple-app-store-release", 2), ("companion-apple", 1)]:
            source = (folder / (name + ".yml")).read_text()
            if name == "apple-app-store-release":
                source, delivery = source.split("\n  delivery:\n")
                self.assertIn("runs-on: macos-26-intel", delivery)
                self.assertIn("xcrun --find altool", delivery)
                self.assertIn("release.py verify-delivery", delivery)
                self.assertNotIn("scripts/select-ios-toolchain.py", delivery)
            self.assertEqual(count, source.count("runs-on: xcode-27"))
            self.assertEqual(count, source.count("scripts/select-ios-toolchain.py"))
            self.assertNotIn("macos-26", source)
        # Browser-only QA uses a separate pool. Keep every native workflow pinned above.
        browser = (folder / "frosted-header-simulator.yml").read_text()
        self.assertIn("runs-on: macos-26-intel", browser)
        self.assertIn("xcrun --sdk iphonesimulator --show-sdk-version", browser)
        self.assertNotIn("xcodebuild -project", browser)
        self.assertLess(workflow.index("scripts/select-ios-toolchain.py"), workflow.index("npx cap sync ios"))
        self.assertIn("--simulator", workflow)
        self.assertIn("--watch-simulator", (folder / "apple-app-store-release.yml").read_text())
        duo = workflow.split("Install and launch on actual iPhone Duo Simulator")[1].split("- name:")[0]
        self.assertIn("matrix.device == 'Duo' && inputs.require_duo", duo)
        self.assertEqual(workflow.count("--device-family duo"), 1)
        self.assertIn("--device-family duo", duo)
        self.assertIn('family="duo"', duo)
        self.assertIn("ios-simulator-smoke.py xctest --require-duo", duo)

    def test_iphone_runs_the_guarded_test_runner_and_checks_the_same_bundle(self):
        workflow = (Path(__file__).resolve().parents[1] / ".github/workflows/ios-build.yml").read_text()
        step = workflow.split("- name: Assert actual MOVO native screens with XCTest", 1)[1].split("- name:", 1)[0]
        self.assertIn("python3 scripts/ios-simulator-smoke.py xctest", step)
        self.assertIn('--derived-data "$RUNNER_TEMP/movo-derived-data"', step)
        self.assertIn('--evidence "$RUNNER_TEMP/movo-ios-smoke" || STATUS=$?', step)
        self.assertIn('scripts/verify_ios_web_bundle.py --bundle "$RUNNER_TEMP/movo-derived-data/', step)
        self.assertIn('test "$STATUS" -eq 0', step)
        self.assertNotIn("secrets.", step)

    def test_no_substitutions_or_prerelease_symlinks(self):
        for version in ("26.6", "27.1", "27.2", "28", "27.3 beta"):
            with self.subTest(version), self.assertRaisesRegex(SystemExit, "27.3"):
                self.execute("--require-duo", versions={"/Applications/Xcode.app": version})
            self.assertFalse(self.env.exists())
        for name in ("27.3_beta", "27.3_Release_Candidate_2", "27.3_RC2", "27.3_Preview"):
            alias = "/Applications/Xcode_27.3.app"
            with self.subTest(name=name), self.assertRaisesRegex(SystemExit, "27.3"):
                self.execute(versions={alias:"27.3"}, links={alias:f"/Applications/Xcode_{name}.app"})
            self.assertFalse(self.env.exists())

    def test_hosted_release_alias_must_match_apple_published_final_build(self):
        path = "/Applications/Xcode_27.3_Release_Candidate.app"
        alias = "/Applications/Xcode_27.3.app"
        versions = {alias:"27.3", path:"27.3"}
        links = {alias:path}
        calls = self.execute("--simulator", versions=versions, links=links)
        self.assertEqual(sum(call.args[0][0] == "xcodebuild" for call in calls), 1)
        self.assertIn(path + "/Contents/Developer", self.env.read_text())
        for build in ("27C46", "27C48", "27C47a"):
            with self.subTest(build=build), self.assertRaises(SystemExit):
                self.execute(versions=versions, links=links, xcode="Xcode 27.3\nBuild version " + build)
            self.assertFalse(self.env.exists())

    def test_mismatched_binary_and_sdks_fail_before_exporting_developer_dir(self):
        for result in ["Xcode 27.1\nBuild version 27A9275", "Xcode 27.3\nBuild version 27B01a", "", "Xcode 27.3 beta"]:
            with self.subTest(result), self.assertRaisesRegex(SystemExit, "27.3"):
                self.execute(xcode=result)
            self.assertFalse(self.env.exists())
        for arg, sdk in (("--simulator","iphoneos"), ("--simulator","iphonesimulator"),
                         ("--require-duo","iphonesimulator"), ("--watch-simulator","watchsimulator")):
            for value in ("26.5", "27.1", "27.2", "27.3 beta", ""):
                with self.subTest(sdk=sdk, value=value), self.assertRaisesRegex(SystemExit, sdk):
                    self.execute(arg, sdks={sdk:value})
                self.assertFalse(self.env.exists())
                self.assertFalse(self.summary.exists())

    def test_cold_boot_uses_only_local_simulator_identity(self):
        workflow = (Path(__file__).resolve().parents[1] / ".github/workflows/ios-build.yml").read_text()
        smoke, physical = workflow.split("- name: Compile unsigned Release for physical iOS target", 1)
        smoke = smoke.rsplit("- name: Compile for the iOS simulator", 1)[1]
        for marker in ("-sdk iphonesimulator", "CODE_SIGN_IDENTITY=-", "DEVELOPMENT_TEAM= PROVISIONING_PROFILE_SPECIFIER=",
                       "codesign --verify --strict", "Signature=adhoc"):
            self.assertIn(marker, smoke)
        self.assertNotIn("secrets.", smoke)
        self.assertNotIn("-allowProvisioningUpdates", smoke)
        physical = physical.split("- name:", 1)[0]
        self.assertIn("-sdk iphoneos", physical)
        self.assertIn("CODE_SIGNING_ALLOWED=NO", physical)
        self.assertNotIn("CODE_SIGN_IDENTITY", physical)

    def test_selected_simulator_sdk_is_reported(self):
        for arg, sdk in (("--simulator","iphonesimulator"), ("--require-duo","iphonesimulator"),
                         ("--watch-simulator","watchsimulator")):
            self.execute(arg)
            self.assertIn(sdk+" 27.3", self.summary.read_text())


if __name__ == "__main__":
    unittest.main()

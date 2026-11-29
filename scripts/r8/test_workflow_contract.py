"""Guard R8 workflow status-expression and cleanup boundaries (no runner access)."""
from pathlib import Path
import re
import subprocess
import unittest
from unittest.mock import patch

import emulator_shutdown

WORKFLOW = Path(__file__).resolve().parents[2] / ".github/workflows/android-r8-experiment.yml"

class WorkflowContractTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.source = WORKFLOW.read_text()
        cls.steps = re.split(r"(?m)^      - name: ", cls.source)

    def step(self, name):
        matches = [x for x in self.steps if x.startswith(name + "\n")]
        self.assertEqual(len(matches), 1)
        return matches[0]

    def test_status_functions_only_in_if_expressions(self):
        for line in self.source.splitlines():
            if re.search(r"\$\{\{[^}]*\b(?:always|cancelled|failure|success)\(\)", line):
                self.assertTrue(line.lstrip().startswith("if:"), line)

    def test_normal_drift_fails_without_restoring(self):
        step = self.step("Verify temporary configuration restored")
        self.assertIn("always() && !cancelled()", step)
        self.assertIn("git diff --exit-code -- android/settings.gradle android/app/proguard-rules.pro", step)
        self.assertNotIn("git restore", step)

    def test_cancel_cleanup_scoped_to_two_paths(self):
        step = self.step("Restore experiment-owned paths after cancellation only")
        self.assertIn("if: cancelled()", step)
        self.assertIn("git restore --source=HEAD --worktree -- android/settings.gradle android/app/proguard-rules.pro", step)
        self.assertIn("no acceptance credit", step)

    def test_both_variants_use_the_same_supported_renderer(self):
        for variant in ("baseline", "candidate"):
            step = self.step("Offline emulator acceptance on DEFAULT release " + variant)
            self.assertIn("-gpu lavapipe -feature -Vulkan", step)
            self.assertNotIn("swiftshader_indirect", step)
            self.assertIn("force-avd-creation: true", step)

    def test_candidate_runs_independently_but_pair_remains_mandatory(self):
        step = self.step("Offline emulator acceptance on DEFAULT release candidate")
        self.assertIn("id: candidate-acceptance", step)
        self.assertIn("!cancelled() && steps.default-build.outcome == 'success'", step)
        self.assertIn("steps.candidate-storage.outcome == 'success'", step)
        self.assertNotIn("steps.baseline-acceptance.outcome == 'success'", step)
        self.assertNotIn("continue-on-error", step)
        gate = self.step("Require both actual emulator acceptance results")
        self.assertIn('test "$BASELINE_OUTCOME" = success', gate)
        self.assertIn('test "$CANDIDATE_OUTCOME" = success', gate)
        for variant in ("baseline", "candidate"):
            self.assertIn('test -s "$R8_OUTPUT/default/' + variant + '/device/passed.txt"', gate)

    def test_storage_reclaim_is_hosted_and_evidence_preserving(self):
        early = self.step("Reclaim unused hosted runner toolchains")
        self.assertIn('test "$RUNNER_ENVIRONMENT" = github-hosted', early)
        self.assertIn('sudo rm -rf -- "$path"', early)
        self.assertNotIn('/usr/local/lib/android', early)
        reserve = self.step("Reserve emulator storage after compiler evidence is copied")
        self.assertIn('test -s "$R8_OUTPUT/default/$variant/app-release-androidTest.apk"', reserve)
        self.assertIn('test -s "$R8_OUTPUT/analyzer/$variant/app-release.aab"', reserve)
        self.assertIn('rm -rf -- "$GITHUB_WORKSPACE/android/app/build"', reserve)
        self.assertIn("system-images;android-35;google_apis;x86_64", reserve)
        self.assertIn('bash scripts/r8/storage-preflight.sh "$avd_home"', reserve)
        baseline = self.step("Offline emulator acceptance on DEFAULT release baseline")
        self.assertIn("steps.emulator-storage.outcome == 'success'", baseline)
        cleanup = self.step("Reclaim only the stopped baseline AVD and check candidate storage")
        self.assertIn('test "$RUNNER_ENVIRONMENT" = github-hosted', cleanup)
        self.assertIn('python3 scripts/r8/emulator_shutdown.py', cleanup)
        self.assertLess(cleanup.index('python3 scripts/r8/emulator_shutdown.py'), cleanup.index('delete avd -n movo-r8-baseline'))
        self.assertIn('delete avd -n movo-r8-baseline', cleanup)
        self.assertNotIn('steps.baseline-acceptance.outcome', cleanup)
        self.assertIn('bash scripts/r8/storage-preflight.sh "$avd_home"', cleanup)


class EmulatorShutdownTests(unittest.TestCase):
    def setUp(self):
        self.elapsed = 0
        self.polls = iter(())
        self.observed = None

    def run_probe(self, command, **options):
        if command[0] == "adb":
            self.observed = next(self.polls, self.observed)
            attached, _ = self.observed
            output = "List of devices attached\n"
            if attached:
                output += "emulator-5554\toffline\n"
            return subprocess.CompletedProcess(command, 0, stdout=output)
        _, process_code = self.observed
        return subprocess.CompletedProcess(command, process_code)

    def sleep(self, interval):
        self.elapsed += interval

    def wait_for_shutdown(self, *polls):
        self.polls = iter(polls)
        with (
            patch("subprocess.run", side_effect=self.run_probe),
            patch("time.monotonic", side_effect=lambda: self.elapsed),
            patch("time.sleep", side_effect=self.sleep),
        ):
            emulator_shutdown.wait_for_shutdown()

    def test_waits_for_both_adb_and_qemu_to_clear(self):
        self.wait_for_shutdown((True, 0), (False, 0), (False, 1))
        self.assertGreater(self.elapsed, 0)
        self.assertEqual(self.observed, (False, 1))

    def test_does_not_delay_cleanup_when_already_stopped(self):
        self.wait_for_shutdown((False, 1))
        self.assertEqual(self.elapsed, 0)

    def test_refuses_cleanup_if_either_probe_stays_active(self):
        for attached, process_code in ((True, 1), (False, 0)):
            with self.subTest(attached=attached, process_code=process_code):
                self.elapsed = 0
                with self.assertRaises(RuntimeError):
                    self.wait_for_shutdown((attached, process_code))
                self.assertEqual(self.elapsed, 30)

    def test_fails_closed_if_process_probe_fails(self):
        with self.assertRaises(subprocess.CalledProcessError):
            self.wait_for_shutdown((False, 2))

    def test_fails_closed_if_adb_output_cannot_be_verified(self):
        response = subprocess.CompletedProcess(["adb", "devices"], 0, stdout="")
        with patch("subprocess.run", return_value=response):
            with self.assertRaisesRegex(RuntimeError, "Cannot confirm emulator shutdown"):
                emulator_shutdown.wait_for_shutdown()

if __name__ == "__main__":
    unittest.main()

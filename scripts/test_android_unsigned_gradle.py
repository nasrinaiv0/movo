"""Exercise the actual unsigned Gradle retry wrapper with a synthetic process."""
import os
from pathlib import Path
import subprocess
import tempfile
import unittest

WRAPPER = Path(__file__).with_name("android-unsigned-gradle.sh").resolve()
RATE_LIMIT = ("Could not GET 'https://repo.maven.apache.org/maven2/org/example/test.pom'. "
              "Received status code 429 from server: Too Many Requests")


class GradleRetryTests(unittest.TestCase):
    def run_fixture(self, failure, failures=1, **env):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            (root / "gradlew").write_text(
                'echo "$@" >> calls\n'
                'if (( $(wc -l < calls) <= FAILURES )); then echo "$MESSAGE" >&2; exit 1; fi\n')
            (root / "sleep").write_text('#!/bin/bash\necho "$1" >> waits\n')
            (root / "sleep").chmod(0o700)
            result = subprocess.run(["bash", WRAPPER, ":app:testReleaseUnitTest"], cwd=root,
                                    env=dict(PATH=folder + ":" + os.environ["PATH"], MESSAGE=failure,
                                             FAILURES=str(failures), RUNNER_TEMP=folder, **env),
                                    capture_output=True, text=True, timeout=5)
            for file in ["waits", "calls"]:
                (root / file).touch()
            calls = (root / "calls").read_text().splitlines()
            self.assertTrue(all(c.startswith(":app:testReleaseUnitTest ") and "--no-daemon" in c for c in calls))
            return result.returncode, len(calls), (root / "waits").read_text().splitlines()

    def test_rate_limit_waits_and_eventual_failure(self):
        self.assertEqual(self.run_fixture(RATE_LIMIT, 2), (0, 3, ["60", "120"]))
        self.assertEqual(self.run_fixture(RATE_LIMIT, 3), (1, 3, ["60", "120"]))

    def test_transport_recovery(self):
        for message in ["HTTP response code: 503", "Received status code 502", "Read timed out", "Connection reset"]:
            with self.subTest(message=message):
                self.assertEqual(self.run_fixture(message), (0, 2, ["15"]))

    def test_hard_failures_are_not_retried(self):
        for message in ["App.java: error: cannot find symbol", "Missing class", "Bad signature",
                        "Received status code 403", "Duplicate class", "Gradle verification failed"]:
            with self.subTest(message=message):
                self.assertEqual(self.run_fixture(message), (1, 1, []))
        self.assertEqual(self.run_fixture(RATE_LIMIT, ANDROID_KEYSTORE_PATH="fixture"), (1, 0, []))


if __name__ == "__main__":
    unittest.main()

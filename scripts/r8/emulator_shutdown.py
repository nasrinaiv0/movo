"""Check that the baseline emulator has stopped before reclaiming its AVD."""

import subprocess
import time


def wait_for_shutdown(timeout=30):
    deadline = time.monotonic() + timeout
    while True:
        adb = subprocess.run(["adb", "devices"], check=True, capture_output=True, text=True, timeout=5)
        lines = adb.stdout.splitlines()
        if not lines or lines[0].strip() != "List of devices attached":
            raise RuntimeError("Cannot confirm emulator shutdown from ADB output.")
        adb_has_emulator = any(line.startswith("emulator-") for line in lines[1:])

        qemu = subprocess.run(["pgrep", "-f", "[/]qemu-system.*movo-r8-baseline"], capture_output=True, timeout=5)
        if qemu.returncode not in (0, 1):
            qemu.check_returncode()
        baseline_process_running = qemu.returncode == 0

        if not adb_has_emulator and not baseline_process_running:
            return
        remaining = deadline - time.monotonic()
        if remaining <= 0:
            raise RuntimeError(
                "Refusing to remove a potentially active baseline AVD "
                f"(ADB emulator present: {adb_has_emulator}, baseline QEMU running: {baseline_process_running})."
            )
        time.sleep(min(1, remaining))


if __name__ == "__main__":
    wait_for_shutdown()

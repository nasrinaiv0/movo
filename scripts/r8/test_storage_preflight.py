import pathlib, subprocess, tempfile, os, unittest
SCRIPT = pathlib.Path(__file__).with_name('storage-preflight.sh')
class StorageTest(unittest.TestCase):
    def run_case(self, value):
        with tempfile.TemporaryDirectory() as td:
            p=pathlib.Path(td)/'df'; p.write_text('#!/bin/sh\nprintf "Filesystem 1024-blocks Used Available Capacity Mounted on\\n/dev/root 99999999 123 '+value+' 50%% /\\n"\n'); p.chmod(0o755)
            return subprocess.run(['bash',str(SCRIPT),td],env={**os.environ,'PATH':td+':'+os.environ['PATH']},capture_output=True,text=True)
    def test_observed_failure(self): self.assertEqual(self.run_case('3079403').returncode,1)
    def test_boundary(self): self.assertEqual(self.run_case(str(9*1024*1024)).returncode,0)
    def test_below(self): self.assertEqual(self.run_case(str(9*1024*1024-1)).returncode,1)
    def test_malformed(self): self.assertNotEqual(self.run_case('invalid').returncode,0)
    def test_headroom(self): self.assertEqual(self.run_case('12000000').returncode,0)
if __name__=='__main__':unittest.main(verbosity=2)

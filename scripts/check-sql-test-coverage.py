"""Require every SQL regression to be assigned to a disposable finance CI runner."""
import ast
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
workflow = (ROOT / ".github/workflows/finance-tenant-isolation.yml").read_text()
tests = {p.name for p in (ROOT / "supabase/tests").glob("*.test.sql")}
covered = set()
for script in ("test-finance-rpc-isolation-local.py", "test-plan-migration.py", "test-owner-migration.py"):
    path = ROOT / "scripts" / script
    if f"python3 scripts/{script}" not in workflow:
        continue
    tree = ast.parse(path.read_text())
    covered.update(Path(n.value).name for n in ast.walk(tree)
                   if isinstance(n, ast.Constant) and isinstance(n.value, str) and n.value.endswith(".test.sql"))
if not tests or tests != covered:
    raise SystemExit(f"Unassigned SQL tests: {sorted(tests - covered)}. Missing files: {sorted(covered - tests)}")
print(f"All {len(tests)} SQL test files have a finance workflow runner.")

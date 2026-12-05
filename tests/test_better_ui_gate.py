"""better-ui's audit and gate: a hand-built page with no foundation stays red until the full run is recorded."""

import json
import struct
import subprocess
import sys
import tempfile
import unittest
import zlib
from pathlib import Path

SKILL = Path(__file__).resolve().parents[1] / "better-ui"
AUDIT = SKILL / "scripts" / "ui_library_audit.py"
GATE = SKILL / "scripts" / "better_ui_gate.py"


def run(script, *args):
    return subprocess.run([sys.executable, str(script), *map(str, args)], capture_output=True, text=True)


def png(path: Path) -> None:
    raw = b"\x00\xff\xff\xff"
    chunk = lambda t, d: struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d) & 0xFFFFFFFF)
    path.write_bytes(b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", 1, 1, 8, 2, 0, 0, 0))
                     + chunk(b"IDAT", zlib.compress(raw)) + chunk(b"IEND", b""))


def shadcn_project(root: Path) -> None:
    (root / "package.json").write_text(json.dumps({"dependencies": {"react": "19", "radix-ui": "1", "cmdk": "1", "sonner": "2"}}))
    (root / "components.json").write_text(json.dumps({"aliases": {"ui": "@/components/ui"}}))
    ui = root / "src" / "components" / "ui"
    ui.mkdir(parents=True)
    (ui / "command.tsx").write_text("export function CommandDialog() { return null }\n")
    (root / "src" / "Palette.tsx").write_text(
        'import { CommandDialog } from "@/components/ui/command"\nexport function CommandMenu() { return null }\n')


FULL_RECORD = """# Better UI run

## Bar

- Linear: dense rows
- Raycast: command menu

## Foundation

Stack: Vite + React + shadcn

## 1. Library selection

Status: done

| Need | Interaction | Choice | Why |
| --- | --- | --- | --- |
| Jump anywhere | Command menu | cmdk | Over 30 destinations |

## 2. Components to contract

Status: done

Evidence: 0 fail, 0 warn, 10 pass

## 3. Interface guidelines

Status: done

Evidence: 0 fail, 1 warn, 17 pass

## 4. Polish review

Status: done

After:
- PASS focal
- PASS spacing
- PASS type
- FAIL color 9 saturated. Exception: status colours only
- PASS content
- PASS details
- PASS motion

Screenshots:
- desktop-light: shots/dl.png
- desktop-dark: shots/dd.png
- phone-light: shots/pl.png
- phone-dark: shots/pd.png
"""


class AuditTests(unittest.TestCase):
    def test_plain_html_page_needs_a_foundation(self):
        with tempfile.TemporaryDirectory() as tmp:
            Path(tmp, "index.html").write_text("<button onclick=open()>Menu</button><div role=dialog></div>")
            res = run(AUDIT, tmp)
            self.assertEqual(res.returncode, 1, res.stdout)
            findings = json.loads(res.stdout)["findings"]
            self.assertEqual((findings[0]["task"], findings[0]["action"]), ("foundation", "install"))
            self.assertIn("index.html", findings[0]["hand_rolled_evidence"])

    def test_react_project_without_a_foundation_library(self):
        with tempfile.TemporaryDirectory() as tmp:
            Path(tmp, "package.json").write_text(json.dumps({"dependencies": {"react": "19"}}))
            res = run(AUDIT, tmp)
            self.assertEqual(res.returncode, 1)
            self.assertEqual(json.loads(res.stdout)["findings"][0]["task"], "foundation")

    def test_wrapper_that_imports_the_library_is_not_hand_built(self):
        with tempfile.TemporaryDirectory() as tmp:
            shadcn_project(Path(tmp))
            res = run(AUDIT, tmp)
            self.assertEqual(res.returncode, 0, res.stdout)
            self.assertEqual(json.loads(res.stdout)["findings"], [])

    def test_hand_built_command_palette_is_found(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            shadcn_project(root)
            (root / "src" / "Mine.tsx").write_text("export function CommandPalette() { return null }\n")
            res = run(AUDIT, tmp)
            self.assertEqual(res.returncode, 1)
            tasks = {(f["task"], f["action"]) for f in json.loads(res.stdout)["findings"]}
            self.assertIn(("command-menu", "use-installed"), tasks)


class GateTests(unittest.TestCase):
    def test_no_record_is_red(self):
        with tempfile.TemporaryDirectory() as tmp:
            self.assertEqual(run(GATE, tmp).returncode, 2)

    def test_template_alone_is_red_on_every_step(self):
        with tempfile.TemporaryDirectory() as tmp:
            shadcn_project(Path(tmp))
            self.assertEqual(run(GATE, tmp, "--init").returncode, 0)
            res = run(GATE, tmp)
            self.assertEqual(res.returncode, 1)
            for name in ("bar", "step 1 status", "step 2 components checker", "step 3 guidelines checker",
                         "step 4 polish", "step 4 screenshots"):
                self.assertIn(f"RED  {name}", res.stdout)

    def test_hand_built_page_stays_red_even_with_a_full_record(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / "index.html").write_text("<div role=dialog></div>")
            (root / "better-ui-run.md").write_text(FULL_RECORD)
            (root / "shots").mkdir()
            for n in ("dl", "dd", "pl", "pd"):
                png(root / "shots" / f"{n}.png")
            res = run(GATE, tmp)
            self.assertEqual(res.returncode, 1)
            self.assertIn("RED  foundation and libraries", res.stdout)

    def test_full_run_is_green(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            shadcn_project(root)
            (root / "better-ui-run.md").write_text(FULL_RECORD)
            (root / "shots").mkdir()
            for n in ("dl", "dd", "pl", "pd"):
                png(root / "shots" / f"{n}.png")
            res = run(GATE, tmp)
            self.assertEqual(res.returncode, 0, res.stdout)
            self.assertIn("GREEN", res.stdout)

    def test_a_failing_checker_line_keeps_it_red(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            shadcn_project(root)
            (root / "better-ui-run.md").write_text(FULL_RECORD.replace("Evidence: 0 fail, 1 warn, 17 pass", "Evidence: 1 fail, 3 warn, 14 pass"))
            (root / "shots").mkdir()
            for n in ("dl", "dd", "pl", "pd"):
                png(root / "shots" / f"{n}.png")
            res = run(GATE, tmp)
            self.assertEqual(res.returncode, 1)
            self.assertIn("still failing: 1 fail", res.stdout)


if __name__ == "__main__":
    unittest.main()

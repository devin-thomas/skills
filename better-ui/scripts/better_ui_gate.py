#!/usr/bin/env python3
"""The better-ui gate: a UI is finished only when its run record proves the full run.

Standard library only. Reads PROJECT/better-ui-run.md and runs ui_library_audit.py on
PROJECT; never installs, builds or runs project code.

    python better_ui_gate.py PROJECT --init     write the run record template
    python better_ui_gate.py PROJECT            check it

Exit codes: 0 green (every check passes), 1 red, 2 no run record or unreadable project.
"""

from __future__ import annotations

import argparse
import re
import subprocess
import sys
from pathlib import Path

RECORD = "better-ui-run.md"
HERE = Path(__file__).resolve().parent
QUESTIONS = ("focal", "spacing", "type", "color", "content", "details", "motion")
SHOTS = ("desktop-light", "desktop-dark", "phone-light", "phone-dark")

TEMPLATE = """# Better UI run

One file per UI, filled step by step (better-ui SKILL.md). `better_ui_gate.py` reads it.

## Bar

The finished products this UI is judged against, and what it takes from each.

- Product: what to take from it
- Product: what to take from it

## Foundation

Stack:
Audit: (paste the last line of ui_library_audit.py's summary, or "0 open findings")

## 1. Library selection

Status: pending

| Need | Interaction | Choice | Why |
| --- | --- | --- | --- |

Evidence:

## 2. Components to contract

Status: pending

Evidence: (paste each component_check.mjs summary line as printed, the one ending in "pass")

## 3. Interface guidelines

Status: pending

Evidence: (paste each guidelines_check.mjs summary line and the papercuts closed)

## 4. Polish review

Status: pending

Before: (the seven polish_check.mjs lines)

After: (the seven lines again; for a FAIL kept on purpose, add "Exception:" and the reason on that line)

Screenshots:
- desktop-light:
- desktop-dark:
- phone-light:
- phone-dark:
"""


def sections(text: str) -> dict[str, str]:
    out: dict[str, str] = {}
    current = None
    for line in text.splitlines():
        m = re.match(r"^##\s+(.*?)\s*$", line)
        if m:
            current = m.group(1).lower()
            out[current] = ""
        elif current is not None:
            out[current] += line + "\n"
    return out


def find(secs: dict[str, str], prefix: str) -> str:
    for name, body in secs.items():
        if name.startswith(prefix):
            return body
    return ""


def status_ok(body: str) -> tuple[bool, str]:
    m = re.search(r"^Status:\s*(\w+)", body, re.M)
    status = (m.group(1).lower() if m else "missing")
    if status == "done":
        return True, "done"
    if status == "exception":
        return (bool(re.search(r"^Reason:\s*\S", body, re.M)), "exception" + ("" if re.search(r"^Reason:\s*\S", body, re.M) else " without a Reason: line"))
    return False, status


def checker_lines(body: str) -> list[str]:
    return re.findall(r"\b\d+ fail, \d+ warn, \d+ pass\b", body)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("project", type=Path)
    parser.add_argument("--init", action="store_true", help="write the run record template and stop")
    args = parser.parse_args(argv)
    root = args.project.expanduser().resolve()
    record = root / RECORD
    if not root.is_dir():
        print(f"RED  project: {root} is not a folder")
        return 2
    if args.init:
        if record.exists():
            print(f"kept {record} (it already exists)")
        else:
            record.write_text(TEMPLATE, encoding="utf-8")
            print(f"wrote {record}")
        return 0
    if not record.is_file():
        print(f"RED  run record: {record} is missing. Start with: python {Path(__file__).name} {root} --init")
        return 2

    text = record.read_text(encoding="utf-8", errors="replace")
    secs = sections(text)
    results: list[tuple[bool, str, str]] = []

    def check(ok: bool, name: str, detail: str) -> None:
        results.append((ok, name, detail))

    bar = [l for l in find(secs, "bar").splitlines() if re.match(r"^\s*-\s+\S", l) and not l.strip().startswith("- Product:")]
    check(len(bar) >= 2, "bar", f"{len(bar)} product line(s); name at least two finished products and what to take from each")

    proc = subprocess.run([sys.executable, str(HERE / "ui_library_audit.py"), str(root)], capture_output=True, text=True)
    open_findings = re.findall(r'"task": "([^"]+)",\s*"tier": "[^"]+",\s*"action": "(install|use-installed)"', proc.stdout)
    check(proc.returncode == 0, "foundation and libraries",
          "audit clean" if proc.returncode == 0 else
          "open audit findings: " + (", ".join(f"{t} ({a})" for t, a in open_findings) or proc.stdout.strip()[:200]))

    s1 = find(secs, "1.")
    ok, st = status_ok(s1)
    rows = [l for l in s1.splitlines() if l.startswith("|") and not re.match(r"^\|\s*(Need|-+)\s*\|", l)]
    check(ok, "step 1 status", st)
    check(len(rows) >= 1, "step 1 decisions", f"{len(rows)} decision row(s); one per need: task, interaction, choice, why")

    for num, name in (("2.", "step 2 components"), ("3.", "step 3 guidelines")):
        body = find(secs, num)
        ok, st = status_ok(body)
        check(ok, f"{name} status", st)
        lines = checker_lines(body)
        failing = [l for l in lines if not l.startswith("0 fail")]
        check(bool(lines) and not failing and ok, f"{name} checker",
              "no checker summary pasted" if not lines else
              (f"{len(lines)} summary line(s), all 0 fail" if not failing else f"still failing: {failing[-1]}"))

    s4 = find(secs, "4.")
    ok, st = status_ok(s4)
    check(ok, "step 4 status", st)
    after = s4.split("After:", 1)[1] if "After:" in s4 else ""
    after = after.split("Screenshots:", 1)[0]
    missing = []
    for q in QUESTIONS:
        line = next((l for l in after.splitlines() if re.search(rf"\b(PASS|FAIL|UNVERIFIED)\s+{q}\b", l)), None)
        if line is None or (not line.lstrip(" -*	").startswith("PASS") and "Exception:" not in line):
            missing.append(q)
    check(not missing, "step 4 polish", "all seven questions pass or carry an exception" if not missing else
          "not passing and no exception: " + ", ".join(missing))
    shots_body = s4.split("Screenshots:", 1)[1] if "Screenshots:" in s4 else ""
    bad_shots = []
    for shot in SHOTS:
        m = re.search(rf"^\s*-\s*{shot}:\s*(\S.*?)\s*$", shots_body, re.M)
        path = Path(m.group(1)) if m else None
        if path is not None and not path.is_absolute():
            path = root / path
        if path is None or not path.is_file():
            bad_shots.append(shot)
    check(not bad_shots, "step 4 screenshots", "four screenshots on disk" if not bad_shots else "missing: " + ", ".join(bad_shots))

    for ok, name, detail in results:
        print(f"{'ok  ' if ok else 'RED '} {name}: {detail}")
    red = [r for r in results if not r[0]]
    print("GREEN: the full run is recorded." if not red else f"RED: {len(red)} check(s) open. The UI is unfinished.")
    return 0 if not red else 1


if __name__ == "__main__":
    raise SystemExit(main())

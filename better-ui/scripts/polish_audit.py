#!/usr/bin/env python3
"""Static, read-only scan of a frontend source tree for the seven polish problems.

Usage: python polish_audit.py PROJECT_DIR [--json]

It reads .tsx .jsx .ts .js .html .css .vue .svelte files under PROJECT_DIR (skipping
node_modules, dist, build, .git) and reports findings with file:line. It matches text
patterns only, so a clean result means "nothing obvious in source", not "looks good".
The browser probe (polish_probe.mjs) measures the rendered page and is the stronger check.
Python 3.11+, standard library only. Never modifies files.
"""
from __future__ import annotations

import argparse
import json
import re
import sys
from collections import defaultdict
from pathlib import Path

SKIP_DIRS = {"node_modules", "dist", "build", ".git", ".next", ".turbo", "coverage", "__pycache__"}
EXTS = {".tsx", ".jsx", ".ts", ".js", ".html", ".css", ".vue", ".svelte", ".mdx"}
GRID = 4

PLACEHOLDER = re.compile(
    r"lorem ipsum|john doe|jane doe|your ?product|your ?company|feature [1-9]\b|plan name|\$xx\b|sample text|placeholder text|acme (inc|corp)",
    re.I,
)
GRADIENT = re.compile(r"bg-gradient-to-|bg-linear-|linear-gradient\(|radial-gradient\(|conic-gradient\(|bg-clip-text")
SPACING_ARB = re.compile(r"(?<![\w-])-?(?:p|px|py|pt|pr|pb|pl|m|mx|my|mt|mr|mb|ml|gap|gap-x|gap-y|space-x|space-y)-\[(-?\d+(?:\.\d+)?)px\]")
SLOW = re.compile(r"(?<![\w-])duration-(?:\[(\d+)ms\]|(\d+))")
BAD_EASE = re.compile(r"(?<![\w-])ease-linear\b|(?<![\w-])ease-in(?![\w-])|transition-timing-function:\s*(?:linear|ease-in)\b")
HEAVY_BORDER = re.compile(r"(?<![\w-])border(?:-[xytblr])?-(?:2|4|8)(?![\w-])")
HEAVY_SHADOW = re.compile(r"(?<![\w-])shadow-(?:2xl|xl)(?![\w-])")
ROUNDED = re.compile(r"(?<![\w-])rounded(?:-[a-z]{1,2})?-(?:none|xs|sm|md|lg|xl|2xl|3xl|4xl|full|\[[^\]]+\])")
FONT_SIZE = re.compile(r"(?<![\w-])text-(?:xs|sm|base|lg|xl|[2-9]xl|\[\d+(?:\.\d+)?(?:px|rem)\])(?![\w-])")
FONT_FAMILY = re.compile(r"(?<![\w-])font-(?:serif|mono)(?![\w-])")
NAIVE_ORIGIN = re.compile(r"(?<![\w-])origin-center(?![\w-])")
INLINE_ANIM = re.compile(r"style=\{\{[^}]*animation(?:Duration|TimingFunction|Delay)")


def iter_files(root: Path):
    for path in sorted(root.rglob("*")):
        if path.is_file() and path.suffix in EXTS and not (set(path.parts) & SKIP_DIRS):
            yield path


def scan(root: Path) -> dict:
    findings: list[dict] = []
    rounded: dict[str, list[str]] = defaultdict(list)
    sizes: dict[str, list[str]] = defaultdict(list)
    families: set[str] = set()

    def add(question: str, path: Path, line: int, text: str, note: str) -> None:
        findings.append(
            {"question": question, "file": str(path.relative_to(root)), "line": line, "match": text.strip()[:100], "note": note, "action": "flag-only"}
        )

    for path in iter_files(root):
        try:
            lines = path.read_text(encoding="utf-8", errors="replace").splitlines()
        except OSError:
            continue
        for number, line in enumerate(lines, start=1):
            if m := PLACEHOLDER.search(line):
                add("content", path, number, m.group(0), "placeholder wording; ask the owner for real content, never invent claims")
            if m := GRADIENT.search(line):
                add("color", path, number, m.group(0), "gradient; keep one accent only where it matters")
            for m in SPACING_ARB.finditer(line):
                value = float(m.group(1))
                if abs(value / GRID - round(value / GRID)) > 0.01:
                    add("spacing", path, number, m.group(0), f"{m.group(1)}px is off the {GRID}px grid")
            for m in SLOW.finditer(line):
                ms = int(m.group(1) or m.group(2))
                if ms > 300:
                    add("motion", path, number, m.group(0), f"{ms}ms is slow for interface motion (limit 300)")
            if m := BAD_EASE.search(line):
                add("motion", path, number, m.group(0), "linear or ease-in feels sluggish for enter motion; use ease-out")
            if m := NAIVE_ORIGIN.search(line):
                add("motion", path, number, m.group(0), "origin-center on a popover: it should grow from its trigger")
            if m := INLINE_ANIM.search(line):
                add("motion", path, number, m.group(0)[:60], "inline animation longhands can be dropped on Radix popper content; use classes")
            if m := HEAVY_BORDER.search(line):
                add("details", path, number, m.group(0), "border wider than 1px")
            if m := HEAVY_SHADOW.search(line):
                add("details", path, number, m.group(0), "heavy single-layer shadow; use a soft two-layer shadow")
            for m in ROUNDED.finditer(line):
                rounded[m.group(0)].append(f"{path.relative_to(root)}:{number}")
            for m in FONT_SIZE.finditer(line):
                sizes[m.group(0)].append(f"{path.relative_to(root)}:{number}")
            for m in FONT_FAMILY.finditer(line):
                families.add(m.group(0))

    summary = {
        "distinct_radius_classes": sorted(rounded),
        "distinct_font_size_classes": sorted(sizes),
        "extra_font_family_classes": sorted(families),
    }
    if len(rounded) > 5:
        findings.append({"question": "details", "file": "(project)", "line": 0, "match": ", ".join(sorted(rounded)[:8]), "note": f"{len(rounded)} different radius classes; pick a small set and nest smaller", "action": "flag-only"})
    if len(sizes) > 7:
        findings.append({"question": "type", "file": "(project)", "line": 0, "match": ", ".join(sorted(sizes)[:8]), "note": f"{len(sizes)} different font-size classes; hierarchy should come from weight and color", "action": "flag-only"})
    if families:
        findings.append({"question": "type", "file": "(project)", "line": 0, "match": ", ".join(sorted(families)), "note": "font-serif/font-mono utilities add families beyond the sans body font; check the project really uses more than one or two", "action": "flag-only"})
    by_question: dict[str, int] = defaultdict(int)
    for f in findings:
        by_question[f["question"]] += 1
    return {"root": str(root), "findings": findings, "counts": dict(sorted(by_question.items())), "summary": summary}


def main(argv: list[str]) -> int:
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("project")
    parser.add_argument("--json", action="store_true")
    args = parser.parse_args(argv)
    root = Path(args.project).resolve()
    if not root.is_dir():
        print(f"not a directory: {root}", file=sys.stderr)
        return 2
    report = scan(root)
    if args.json:
        print(json.dumps(report, indent=2))
    else:
        for f in report["findings"]:
            print(f"{f['file']}:{f['line']}: [{f['question']}] {f['match']} - {f['note']}")
        print(f"counts: {report['counts'] or 'none'}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))

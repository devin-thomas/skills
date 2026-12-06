#!/usr/bin/env python3
"""Advisory static screens for Claude Code dynamic workflows (stdlib only).

This is intentionally NOT a complete JS parser, runtime conformance test, or
semantic review. It flags design smells and undocumented critical assumptions
for human confirmation. It never executes a supplied workflow.
"""
from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path


def mask_js_strings_comments(source: str) -> str:
    """Replace chars inside strings/comments with spaces, preserving offsets."""
    out = list(source)
    i = 0
    n = len(source)
    while i < n:
        ch = source[i]
        nxt = source[i + 1] if i + 1 < n else ""
        if ch in "'\"`":
            quote = ch
            j = i + 1
            while j < n:
                if source[j] == "\\":
                    j += 2
                    continue
                if source[j] == quote:
                    j += 1
                    break
                j += 1
            for k in range(i, min(j, n)):
                if out[k] != "\n":
                    out[k] = " "
            i = j
        elif ch == "/" and nxt in ("/", "*"):
            j = i + 2
            if nxt == "/":
                while j < n and source[j] != "\n":
                    j += 1
            else:
                end = source.find("*/", j)
                j = n if end < 0 else end + 2
            for k in range(i, min(j, n)):
                if out[k] != "\n":
                    out[k] = " "
            i = j
        else:
            i += 1
    return "".join(out)


def call_arity(masked: str, start: int) -> int | None:
    """Count top-level arguments after opening '('; no JS execution."""
    stack = []
    count = 1
    saw_arg = False
    opens = "([{"
    closes = ")]}"
    for i in range(start, len(masked)):
        c = masked[i]
        if c in opens:
            stack.append(c)
            continue
        if c in closes:
            if not stack or opens.index(stack[-1]) != closes.index(c):
                return None
            stack.pop()
            if not stack:
                return count if saw_arg else 0
            continue
        if not stack:
            continue
        if c == "," and len(stack) == 1:
            count += 1
        elif not c.isspace() and len(stack) == 1:
            saw_arg = True
    return None


def lint(source: str):
    masked = mask_js_strings_comments(source)
    findings = []

    def emit(code: str, level: str, msg: str, offset: int = 0):
        findings.append({"id": code, "severity": level, "line": source.count("\n", 0, offset) + 1, "message": msg})

    if not source.lstrip().startswith("export const meta"):
        emit("LW001", "error", "Start workflow with literal `export const meta` as its first statement.")
    if not re.search(r"^\s*export\s+const\s+meta\s*=\s*\{", source):
        emit("LW002", "warning", "Could not confirm literal meta object at file start.")

    calls = list(re.finditer(r"\bpipeline\s*\(", masked))
    for match in calls:
        opening = masked.find("(", match.start(), match.end())
        arity = call_arity(masked, opening)
        if arity is None:
            emit("LW010", "error", "Cannot balance pipeline() arguments; verify syntax.", match.start())
        elif arity > 2:
            emit("LW011", "warning", f"pipeline() has {arity} arguments; public docs illustrate two. Verify installed-runtime signature or split into explicit phases.", match.start())

    if re.search(r"\.filter\(\s*Boolean\s*\)", masked):
        m = re.search(r"\.filter\(\s*Boolean\s*\)", masked)
        emit("LW020", "warning", "`.filter(Boolean)` risks erasing failed work items; retain index/outcome correspondence.", m.start())
    if re.search(r"\.slice\(\s*0\s*,\s*(?:CLAIM_CAP|\d+)\s*\)", masked):
        m = re.search(r"\.slice\(\s*0\s*,\s*(?:CLAIM_CAP|\d+)\s*\)", masked)
        emit("LW021", "warning", "Top-N slicing risks silently skipping mandatory claims/work items; reconcile full coverage.", m.start())
    if re.search(r"\.filter\(\s*c\s*=>\s*c\.confidence\s*!==\s*'unknown'", source):
        m = re.search(r"\.filter\(\s*c\s*=>\s*c\.confidence\s*!==\s*'unknown'", source)
        emit("LW022", "warning", "Unknown claims excluded from checking; count them explicitly and keep as unresolved.", m.start())

    match = re.search(r"\bphases\s*:\s*\[(.*?)\]\s*,?\s*\}", source, flags=re.S)
    if match:
        titles = set(re.findall(r"\btitle\s*:\s*['\"]([^'\"]+)['\"]", match.group(1)))
        executed = set(re.findall(r"(?<![\w.])phase\s*\(\s*['\"]([^'\"]+)['\"]", source))
        for title in sorted(titles - executed):
            emit("LW030", "warning", f"Declared phase {title!r} has no phase({title!r}) call; inspect flow visibility.", match.start())
        for title in sorted(executed - titles):
            emit("LW031", "note", f"Executed phase {title!r} is not declared in meta; allowed but review intent.", match.start())

    m = re.search(r"\b[A-Za-z]:\\\\", source)
    if m:
        emit("LW040", "warning", "Hard-coded Windows absolute path found; validate current machine permissions/existence or use explicit args.", m.start())
    m = re.search(r"\bmcp__[a-zA-Z0-9_-]{12,}", source)
    if m:
        emit("LW041", "warning", "Specific MCP tool identifier found; verify available tools rather than assuming server IDs.", m.start())

    if not re.search(r"\bphase\s*\(\s*['\"](?:Validate|Validation|Gate outputs|Gate research)", source):
        emit("LW050", "warning", "No explicit validation/gating phase found; a final critic alone may not check artifacts.")
    if not re.search(r"\boutcome\s*:", masked):
        emit("LW051", "warning", "No explicit final `outcome:` status detected; distinguish complete/incomplete/failed/not_executed.")
    if re.search(r"\bconst\s+TRACK_SCHEMA\b", source):
        m = re.search(r"\bconst\s+TRACK_SCHEMA\b(.*?)\bconst\s+VERDICT_SCHEMA\b", source, re.S)
        if m:
            required_entries = re.findall(r"\brequired\s*:\s*\[([^\]]+)\]", m.group(1))
            if required_entries and "sourcesOpened" not in required_entries[-1]:
                emit("LW060", "warning", "TRACK_SCHEMA top-level `required` does not include sourcesOpened; semantics of research coverage are not guaranteed.", m.start())
    if not re.search(r"\bargs\b", masked):
        emit("LW070", "note", "No `args` use detected. Verify whether all hard-coded inputs are intentionally fixed.")

    return findings


def main(argv=None):
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("workflow", type=Path, help="Workflow JS source (never executed)")
    p.add_argument("--json", action="store_true", help="Emit machine-readable findings")
    p.add_argument("--strict", action="store_true", help="Exit nonzero for warning-level findings, too")
    opts = p.parse_args(argv)
    try:
        findings = lint(opts.workflow.read_text(encoding="utf-8-sig"))
    except (OSError, UnicodeError) as e:
        print(f"Cannot read {opts.workflow}: {e}", file=sys.stderr)
        return 2
    if opts.json:
        print(json.dumps({"file": str(opts.workflow), "findings": findings, "note": "heuristic static scan only; inspect code and docs manually"}, indent=2))
    else:
        for f in findings:
            print(f"{f['severity'].upper()} {f['id']} line {f['line']}: {f['message']}")
        print(f"{len(findings)} advisory finding(s). No runtime execution performed.")
    if any(f["severity"] == "error" for f in findings):
        return 2
    if opts.strict and any(f["severity"] == "warning" for f in findings):
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

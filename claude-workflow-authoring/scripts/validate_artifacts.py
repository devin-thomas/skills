#!/usr/bin/env python3
"""Check manifest-listed output files for existence and *basic* format validity.

Run against the REAL output folder after the workflow has produced files. This
cannot verify source quality, semantics, readme coverage, or agent execution.
No workflow script or output code is executed.
"""
from __future__ import annotations

import argparse
import csv
import json
import sys
from pathlib import Path


def check_manifest(root: Path, manifest: dict) -> dict:
    base = root.resolve()
    findings: list[dict] = []
    passed = 0
    expected = manifest.get("files")
    if not isinstance(expected, list) or not expected:
        return {"status": "fail", "checked": 0, "passed": 0, "failures": [{"path": "<manifest>", "reason": "Missing nonempty files array"}]}
    unique = set()
    for spec in expected:
        relative = spec.get("path") if isinstance(spec, dict) else None
        if not isinstance(relative, str) or not relative:
            findings.append({"path": "<manifest>", "reason": "Invalid path specification"})
            continue
        if relative in unique:
            findings.append({"path": relative, "reason": "Duplicate expected path"})
            continue
        unique.add(relative)
        source_path = Path(relative)
        if source_path.is_absolute() or ".." in source_path.parts:
            findings.append({"path": relative, "reason": "Unsafe non-relative path"})
            continue
        path = (base / source_path).resolve()
        if not path.is_relative_to(base):
            findings.append({"path": relative, "reason": "Path resolves outside output root"})
            continue
        if not path.is_file():
            findings.append({"path": relative, "reason": "Missing file"})
            continue
        try:
            contents = path.read_bytes()
            size = len(contents)
            min_bytes = spec.get("min_bytes", 1)
            if not isinstance(min_bytes, int) or min_bytes < 0:
                raise ValueError("Invalid min_bytes in manifest")
            if size < min_bytes:
                raise ValueError(f"Too small: {size} bytes (< {min_bytes})")
            kind = spec.get("type", "text")
            if kind in ("markdown", "text", "json", "csv"):
                decoded = contents.decode("utf-8-sig")
                if not decoded.strip():
                    raise ValueError("Whitespace-only file")
            else:
                raise ValueError(f"Unsupported manifest type {kind!r}")
            if kind == "json":
                value = json.loads(decoded)
                keys = spec.get("required_keys", [])
                if keys:
                    if not isinstance(value, dict):
                        raise ValueError("JSON root is not an object")
                    missing = [k for k in keys if k not in value]
                    if missing:
                        raise ValueError("Missing JSON keys: " + ", ".join(missing))
            elif kind == "csv":
                rows = list(csv.reader(decoded.splitlines()))
                if not rows or not any(rows[0]):
                    raise ValueError("CSV has no header")
                columns = rows[0]
                if len(columns) != len(set(columns)):
                    raise ValueError("Duplicate CSV headers")
                min_rows = spec.get("min_rows", 1)
                if len(rows) < min_rows:
                    raise ValueError(f"CSV has {len(rows)} rows (< {min_rows})")
                if any(len(row) != len(columns) for row in rows):
                    raise ValueError("CSV rows do not match header width")
                required_columns = spec.get("required_columns", [])
                if any(c not in columns for c in required_columns):
                    raise ValueError("Missing required CSV columns")
            elif kind == "markdown":
                for phrase in spec.get("contains", []):
                    if phrase not in decoded:
                        raise ValueError(f"Missing expected Markdown text: {phrase!r}")
            passed += 1
        except (UnicodeError, OSError, ValueError, json.JSONDecodeError, csv.Error) as exc:
            findings.append({"path": relative, "reason": str(exc)})
    return {
        "status": "pass" if not findings else "fail",
        "expected": len(expected),
        "checked": len(unique),
        "passed": passed,
        "failures": findings,
        "limits": "This checks existence and basic format only; semantic and citation checks are mandatory and separate."
    }


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", type=Path, required=True, help="Actual artifact root produced by a workflow")
    parser.add_argument("--manifest", type=Path, required=True, help="JSON artifact manifest")
    parser.add_argument("--json", action="store_true", help="Emit JSON result for CI")
    args = parser.parse_args(argv)
    try:
        manifest = json.loads(args.manifest.read_text(encoding="utf-8"))
        if not isinstance(manifest, dict):
            raise ValueError("Manifest root must be an object")
    except (OSError, ValueError, json.JSONDecodeError) as e:
        print(f"Cannot read manifest: {e}", file=sys.stderr)
        return 2
    result = check_manifest(args.root, manifest)
    if args.json:
        print(json.dumps(result, indent=2))
    else:
        print(f"{result['status'].upper()}: {result.get('passed',0)}/{result.get('expected',0)} artifact checks passed")
        for item in result['failures']:
            print(f"FAIL {item['path']}: {item['reason']}")
        print(result.get("limits", ""))
    return 0 if result["status"] == "pass" else 1


if __name__ == "__main__":
    raise SystemExit(main())

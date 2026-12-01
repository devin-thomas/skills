#!/usr/bin/env python3
"""Validate a click-through plan for artifact_verify.mjs without launching a browser.

    python verify_plan.py PLAN.json

Plan: {"viewports": ["1280x800", "390x844"], "maxContentWidth": 1200, "stubStorage": true,
       "steps": [{"action": "click", "selector": "#export"}, ...]}
Exit codes: 0 valid, 2 missing or invalid.
"""

from __future__ import annotations

import json
import re
import sys
from pathlib import Path
from typing import Any

ACTIONS = {
    "click": ("selector",),
    "fill": ("selector", "text"),
    "press": ("key",),
    "hover": ("selector",),
    "wait": ("ms",),
    "reload": (),
    "scroll": ("selector",),
    "screenshot": ("name",),
    "expectText": ("selector", "text"),
    "expectCount": ("selector", "count"),
    "expectInViewport": ("selector",),
    "expectValueContains": ("selector", "text"),
}
NAME = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._-]{0,60}$")
VIEWPORT = re.compile(r"^\d{3,4}x\d{3,4}$")


def validate_plan(plan: Any) -> list[str]:
    if not isinstance(plan, dict):
        return ["plan must be a JSON object"]
    errors: list[str] = []
    steps = plan.get("steps")
    if not isinstance(steps, list) or not steps:
        errors.append("plan.steps must be a non-empty array")
        steps = []
    for vp in plan.get("viewports", []):
        if not isinstance(vp, str) or not VIEWPORT.match(vp):
            errors.append(f"viewport {vp!r} must look like 1280x800")
    width = plan.get("maxContentWidth", 1200)
    if not isinstance(width, int) or width < 320:
        errors.append("maxContentWidth must be an integer of at least 320")
    for index, step in enumerate(steps):
        if not isinstance(step, dict) or step.get("action") not in ACTIONS:
            errors.append(f"step {index}: action must be one of {', '.join(sorted(ACTIONS))}")
            continue
        for field in ACTIONS[step["action"]]:
            if field not in step:
                errors.append(f"step {index} ({step['action']}): missing '{field}'")
        if step["action"] == "screenshot" and "name" in step and not NAME.match(str(step["name"])):
            errors.append(f"step {index}: screenshot name must be a plain file stem")
    return errors


def main(argv: list[str]) -> int:
    if len(argv) != 2:
        print(__doc__, file=sys.stderr)
        return 2
    try:
        plan = json.loads(Path(argv[1]).read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as err:
        print(f"cannot read plan: {err}", file=sys.stderr)
        return 2
    errors = validate_plan(plan)
    for error in errors:
        print(error, file=sys.stderr)
    return 2 if errors else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))

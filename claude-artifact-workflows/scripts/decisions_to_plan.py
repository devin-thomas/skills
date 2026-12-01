#!/usr/bin/env python3
"""Turn decisions exported from a review artifact into an execution plan, refusing to guess.

Standard library only.

    python decisions_to_plan.py DECISIONS.json [--allow-unreviewed] [--max-item-chars 160]

DECISIONS.json (or the same JSON pasted after a leading instruction line) looks like:
    {"artifact": "review-board", "items": [{"id": "1", "title": "...", "decision": "ship|later|no|null", "note": ""}]}

Output is Markdown with four sections: Execute (ship), Deferred (later), Rejected (no, do not do), and Needs a
decision (null). Items with no decision block execution (exit 3) unless --allow-unreviewed. An item whose title plus
note is longer than --max-item-chars is flagged because the review loop assumes items are decidable in one comment.

Exit codes: 0 plan written, 2 input missing or malformed, 3 undecided items block execution.
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

DECISIONS = {"ship": "Execute", "later": "Deferred", "no": "Rejected"}


def load(text: str) -> dict:
    """Accept pure JSON, or an instruction line followed by JSON (the exported form)."""
    start = text.find("{")
    if start < 0:
        raise ValueError("no JSON object found")
    data = json.loads(text[start:])
    if not isinstance(data, dict) or not isinstance(data.get("items"), list):
        raise ValueError("expected an object with an 'items' list")
    for index, item in enumerate(data["items"]):
        if not isinstance(item, dict) or "id" not in item or "title" not in item:
            raise ValueError(f"item {index} needs 'id' and 'title'")
        decision = item.get("decision")
        if decision not in (None, *DECISIONS):
            raise ValueError(f"item {item['id']}: decision must be one of ship, later, no, null (got {decision!r})")
    return data


def build_plan(data: dict, max_chars: int) -> tuple[str, dict]:
    groups: dict[str, list[dict]] = {"ship": [], "later": [], "no": [], "none": []}
    long_items: list[str] = []
    for item in data["items"]:
        groups[item.get("decision") or "none"].append(item)
        if len(str(item["title"])) + len(str(item.get("note", ""))) > max_chars:
            long_items.append(str(item["id"]))
    lines = [f"# Plan from {data.get('artifact', 'review artifact')}", ""]

    def section(title: str, key: str, hint: str) -> None:
        lines.append(f"## {title} ({len(groups[key])})")
        lines.append(hint)
        for item in groups[key]:
            note = str(item.get("note", "")).strip()
            lines.append(f"- [{item['id']}] {item['title']}" + (f" | note: {note}" if note else ""))
        if not groups[key]:
            lines.append("- none")
        lines.append("")

    section("Execute", "ship", "Do these, applying each note as a constraint.")
    section("Deferred", "later", "Do not do now. Record them so they are not lost.")
    section("Rejected", "no", "Do not do these. Do not reopen without a new request.")
    section("Needs a decision", "none", "Ask the owner. Do not infer a decision from the title.")
    if long_items:
        lines.append(f"Long items (split before sharing): {', '.join(long_items)}")
    summary = {key: len(value) for key, value in groups.items()}
    summary["long"] = len(long_items)
    return "\n".join(lines).rstrip() + "\n", summary


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("decisions", type=Path)
    parser.add_argument("--allow-unreviewed", action="store_true")
    parser.add_argument("--max-item-chars", type=int, default=160)
    args = parser.parse_args(argv)
    try:
        data = load(args.decisions.read_text(encoding="utf-8"))
    except (OSError, ValueError, json.JSONDecodeError) as err:
        print(json.dumps({"error": str(err)}), file=sys.stderr)
        return 2
    plan, summary = build_plan(data, args.max_item_chars)
    print(plan, end="")
    print(json.dumps({"summary": summary}), file=sys.stderr)
    if summary["none"] and not args.allow_unreviewed:
        return 3
    return 0


if __name__ == "__main__":
    sys.exit(main())

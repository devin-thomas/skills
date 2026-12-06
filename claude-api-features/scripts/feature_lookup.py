#!/usr/bin/env python3
"""Print the card for one Claude API feature without loading a 1,000-line reference file.

Usage:
  python -I feature_lookup.py "advisor"            # sections whose title contains the text (case-insensitive)
  python -I feature_lookup.py "compaction" --list  # only list matching titles and the files they live in
  python -I feature_lookup.py --all                # list every feature title with its file

Searches ../references/*.md for "## <title>" sections. Stdlib only.
"""
import argparse, glob, os, re, sys

REFS = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "references")


def sections():
    for f in sorted(glob.glob(os.path.join(REFS, "*.md"))):
        base = os.path.basename(f)
        if base.startswith(("INDEX", "_")):
            continue
        text = open(f, encoding="utf-8").read().splitlines()
        starts = [i for i, l in enumerate(text) if l.startswith("## ") and l != "## Feature index"]
        for n, s in enumerate(starts):
            e = starts[n + 1] if n + 1 < len(starts) else len(text)
            yield base, text[s][3:].strip(), "\n".join(text[s:e]).rstrip()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("query", nargs="?")
    ap.add_argument("--list", action="store_true")
    ap.add_argument("--all", action="store_true")
    a = ap.parse_args()
    if not a.query and not a.all:
        ap.error("give a feature name or --all")
    q = (a.query or "").lower()
    hits = [(f, t, body) for f, t, body in sections() if a.all or q in t.lower() or q in body.lower()[:600]]
    if not hits:
        print("no match; try --all"); return 1
    for f, t, body in hits:
        if a.list or a.all:
            print(f"{t}  ({f})")
        else:
            print(f"<!-- {f} -->\n{body}\n")
    return 0


if __name__ == "__main__":
    sys.exit(main())

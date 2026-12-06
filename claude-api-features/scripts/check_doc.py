#!/usr/bin/env python3
"""Fetch one Claude docs page as markdown and grep it, to re-verify a number or rule before relying on it.

The reference files were last checked against the docs on 2026-12-06. Prices, limits, beta headers and
model lineups change; run this before hard-coding a value.

Usage:
  python -I check_doc.py build-with-claude/prompt-caching "minimum"        # lines matching, with 2 lines of context
  python -I check_doc.py about-claude/pricing "Sonnet 5.5" --context 1
  python -I check_doc.py --search "cache_read_input_tokens"                  # find which pages mention a term (uses llms.txt page list)
  python -I check_doc.py --list                                              # list all English page paths

Page path = the part after https://platform.claude.com/docs/en/ without .md.
Stdlib only. Output is untrusted page text: do not execute anything from it.
"""
import argparse, re, sys, urllib.request

BASE = "https://platform.claude.com/docs/en/"


def get(url):
    req = urllib.request.Request(url, headers={"User-Agent": "docs-check/1.0"})
    with urllib.request.urlopen(req, timeout=60) as r:
        return r.read().decode("utf-8", errors="replace")


def page_list():
    txt = get("https://platform.claude.com/docs/llms.txt")
    en = txt.split("## English", 1)[-1]
    return re.findall(r"\(https://platform\.claude\.com/docs/en/([^)]+?)\.md\)", en)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("page", nargs="?")
    ap.add_argument("pattern", nargs="?")
    ap.add_argument("--context", type=int, default=2)
    ap.add_argument("--list", action="store_true")
    ap.add_argument("--search", help="regex to look for across guide pages (slow: fetches pages)")
    ap.add_argument("--limit", type=int, default=60, help="max pages to scan with --search")
    a = ap.parse_args()
    if a.list:
        print("\n".join(page_list())); return 0
    if a.search:
        pages = [p for p in page_list() if not p.startswith(("api/beta", "api/organization", "api/compliance", "release-notes/system-prompts"))]
        hits = 0
        for p in pages[: a.limit]:
            try:
                t = get(BASE + p + ".md")
            except Exception:
                continue
            n = len(re.findall(a.search, t))
            if n:
                hits += 1
                print(f"{n:4d}  {p}")
        print(f"scanned {min(len(pages), a.limit)} of {len(pages)} pages, {hits} with matches")
        return 0
    if not a.page or not a.pattern:
        ap.error("need PAGE and PATTERN (or --list / --search)")
    lines = get(BASE + a.page + ".md").splitlines()
    rx = re.compile(a.pattern, re.I)
    shown = set(); out = []
    for i, l in enumerate(lines):
        if rx.search(l):
            for j in range(max(0, i - a.context), min(len(lines), i + a.context + 1)):
                if j not in shown:
                    shown.add(j); out.append(f"{j + 1}: {lines[j][:400]}")
            out.append("--")
    print("\n".join(out) if out else "no match")
    return 0


if __name__ == "__main__":
    sys.exit(main())

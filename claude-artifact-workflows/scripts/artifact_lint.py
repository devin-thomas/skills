#!/usr/bin/env python3
"""Static lint for a single-file Claude artifact (HTML), against the documented page constraints.

Standard library only. Does not open a browser; pair it with artifact_verify.mjs.

    python artifact_lint.py PAGE.html [--strict] [--json]

Checks are derived from Claude Code's "Page constraints" documentation (strict CSP: scripts only from a few
public CDNs, no external images, fetch only to the page's own origin, no self-started downloads, UTF-8, 16 MiB)
plus lessons from running real artifacts: window.storage is injected by claude.ai and does not exist elsewhere,
and browser storage APIs are reported as unsupported in artifact sandboxes.

Exit codes: 0 no errors (warnings allowed unless --strict), 1 errors found (or warnings with --strict), 2 usage error.
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlparse

MAX_BYTES = 16 * 1024 * 1024
SCRIPT_HOSTS = frozenset(
    {"cdnjs.cloudflare.com", "unpkg.com", "cdn.tailwindcss.com", "code.jquery.com"}
)
JSDELIVR = "cdn.jsdelivr.net"
JSDELIVR_PATH = "/npm/"
FONT_STYLE_HOST = "fonts.googleapis.com"
FONT_FILE_HOST = "fonts.gstatic.com"


class Finding(dict):
    def __init__(self, code: str, level: str, message: str, line: int | None = None) -> None:
        super().__init__(code=code, level=level, message=message, line=line)


def is_external(url: str) -> bool:
    url = url.strip()
    return url.startswith(("http://", "https://", "//"))


def script_allowed(url: str) -> bool:
    parsed = urlparse("https:" + url if url.startswith("//") else url)
    host = (parsed.hostname or "").lower()
    if host in SCRIPT_HOSTS:
        return True
    return host == JSDELIVR and parsed.path.startswith(JSDELIVR_PATH)


class PageParser(HTMLParser):
    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.findings: list[Finding] = []
        self.has_viewport = False
        self.has_title = False
        self.in_title = False
        self.script_blocks: list[str] = []
        self.style_blocks: list[str] = []
        self._buffer: list[str] | None = None
        self._buffer_tag = ""

    def _add(self, code: str, level: str, message: str) -> None:
        self.findings.append(Finding(code, level, message, self.getpos()[0]))

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        a = {k.lower(): (v or "") for k, v in attrs}
        if tag == "title":
            self.in_title = True
        if tag == "meta" and a.get("name", "").lower() == "viewport":
            self.has_viewport = True
        if tag == "script":
            src = a.get("src", "")
            if src and is_external(src) and not script_allowed(src):
                self._add("E010", "error", f"script from a host the CSP blocks: {src}")
            elif src and not is_external(src):
                self._add("E015", "error", f"relative script file {src}: the page must be one self-contained file")
            if not src:
                self._buffer, self._buffer_tag = [], "script"
        if tag == "style":
            self._buffer, self._buffer_tag = [], "style"
        if tag == "link" and a.get("rel", "").lower() in {"stylesheet", "preload", "icon", "shortcut icon"}:
            href = a.get("href", "")
            if href and is_external(href):
                host = (urlparse("https:" + href if href.startswith("//") else href).hostname or "").lower()
                if host != FONT_STYLE_HOST:
                    self._add("E011", "error", f"external stylesheet or icon blocked by the CSP: {href}")
            elif href and not href.startswith(("data:", "#")):
                self._add("E015", "error", f"relative link file {href}: inline it or use a data URI")
        if tag in {"img", "source", "video", "audio", "iframe", "embed", "object"}:
            src = a.get("src", "") or a.get("data", "")
            if src and is_external(src):
                self._add("E012", "error", f"external {tag} source blocked by the CSP: {src}")
            elif src and not src.startswith(("data:", "#")) and tag == "img":
                self._add("E015", "error", f"relative image {src}: embed it as a data URI or draw it as SVG")
        if tag == "a" and "download" in a:
            self._add("E014", "error", "<a download> is blocked by the artifact viewer; declare the downloads capability instead")
        if tag == "form" and a.get("action", ""):
            self._add("W040", "warn", "form action has nowhere to post: an artifact has no backend")

    def handle_endtag(self, tag: str) -> None:
        if tag == "title":
            self.in_title = False
        if self._buffer is not None and tag == self._buffer_tag:
            text = "".join(self._buffer)
            (self.script_blocks if tag == "script" else self.style_blocks).append(text)
            self._buffer, self._buffer_tag = None, ""

    def handle_data(self, data: str) -> None:
        if self.in_title and data.strip():
            self.has_title = True
        if self._buffer is not None:
            self._buffer.append(data)


def strip_js_comments(code: str) -> str:
    """Drop // and /* */ comments so advice written in comments is not mistaken for code."""
    code = re.sub(r"/\*.*?\*/", "", code, flags=re.S)
    return re.sub(r"(?m)(^|[\s;{}()])//[^\n]*", r"\1", code)


def line_of(text: str, index: int) -> int:
    return text.count("\n", 0, index) + 1


def lint(path: Path) -> list[Finding]:
    findings: list[Finding] = []
    if path.suffix.lower() not in {".html", ".htm", ".md"}:
        findings.append(Finding("E001", "error", f"{path.suffix or 'no extension'}: the published file must be .html, .htm or .md"))
    raw = path.read_bytes()
    if len(raw) > MAX_BYTES:
        findings.append(Finding("E004", "error", f"{len(raw)} bytes exceeds the 16 MiB rendered-size limit"))
    try:
        text = raw.decode("utf-8")
    except UnicodeDecodeError as err:
        findings.append(Finding("E002", "error", f"not valid UTF-8: {err}"))
        return findings
    index = text.find("\ufffd")
    if index >= 0:
        findings.append(Finding("E003", "error", "contains the replacement character U+FFFD, which the publisher refuses", line_of(text, index)))
    if path.suffix.lower() == ".md":
        return findings

    parser = PageParser()
    parser.feed(text)
    findings.extend(parser.findings)
    if not parser.has_viewport:
        findings.append(Finding("W030", "warn", "no <meta name=viewport>: the page will not scale on a phone"))
    if not parser.has_title:
        findings.append(Finding("W032", "warn", "no <title>: the gallery and share link show a generic name"))

    css = "\n".join(parser.style_blocks)
    scripts = strip_js_comments("\n".join(parser.script_blocks))
    if not re.search(r"max-width\s*:", css) and "max-width" not in text:
        findings.append(Finding("W031", "warn", "no max-width anywhere: content will stretch across wide screens (cap the column)"))

    for match in re.finditer(r"url\(\s*['\"]?((?:https?:)?//[^)'\"\s]+)", css, re.I):
        host = (urlparse("https:" + match.group(1) if match.group(1).startswith("//") else match.group(1)).hostname or "").lower()
        if host not in {FONT_FILE_HOST, FONT_STYLE_HOST}:
            findings.append(Finding("E012", "error", f"external CSS url() blocked by the CSP: {match.group(1)}", line_of(text, text.find(match.group(0)))))
    for match in re.finditer(r"@import\s+(?:url\()?['\"]?((?:https?:)?//[^'\")\s;]+)", css, re.I):
        host = (urlparse("https:" + match.group(1) if match.group(1).startswith("//") else match.group(1)).hostname or "").lower()
        if host != FONT_STYLE_HOST:
            findings.append(Finding("E011", "error", f"external @import blocked by the CSP: {match.group(1)}"))

    for match in re.finditer(r"""\b(fetch|XMLHttpRequest|WebSocket|EventSource|sendBeacon)\b[^;\n]{0,80}?['"`]((?:https?|wss?):)?//([^'"`/\s]+)""", scripts):
        host = match.group(3).lower()
        if host not in {FONT_STYLE_HOST, FONT_FILE_HOST}:
            findings.append(Finding("E013", "error", f"{match.group(1)} to {host}: calls may only reach the page's own origin (use a connector or inline the data)"))
    if re.search(r"URL\.createObjectURL|\.download\s*=|setAttribute\(\s*['\"]download", scripts):
        findings.append(Finding("E014", "error", "script-started download is blocked by the viewer (blob: and data: links too); use the downloads capability"))
    if re.search(r"\b(localStorage|sessionStorage)\b|document\.cookie", scripts):
        findings.append(Finding("W020", "warn", "browser storage or cookies reported as unsupported in artifact sandboxes; keep state in memory or use window.storage"))
    if "window.storage" in scripts:
        if not re.search(r"\btry\b", scripts):
            findings.append(Finding("W021", "warn", "window.storage is used without try/catch: it throws for missing keys and does not exist outside claude.ai"))
        if re.search(r"window\.storage\.\w+\([^)]*,\s*true\s*\)", scripts) or re.search(r"\bSHARED\s*=\s*true", scripts):
            findings.append(Finding("I050", "info", "uses shared storage: every viewer can read and change this data"))
    if re.search(r"\.innerHTML\s*=|\.innerHTML\s*\+=", scripts) and not re.search(r"(?:const|let|var|function)\s+(?:esc|escape\w*|sanitize\w*)\b", scripts):
        findings.append(Finding("W041", "warn", "innerHTML with no escape helper: data from chat, calls or files can inject markup"))
    return findings


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("page", type=Path)
    parser.add_argument("--strict", action="store_true", help="treat warnings as errors")
    parser.add_argument("--json", action="store_true", help="print machine-readable output")
    args = parser.parse_args(argv)
    if not args.page.is_file():
        print(json.dumps({"error": f"not a file: {args.page}"}), file=sys.stderr)
        return 2
    findings = lint(args.page)
    errors = [f for f in findings if f["level"] == "error"]
    warns = [f for f in findings if f["level"] == "warn"]
    if args.json:
        print(json.dumps({"file": str(args.page), "errors": len(errors), "warnings": len(warns), "findings": findings}, indent=2))
    else:
        for f in findings:
            where = f":{f['line']}" if f["line"] else ""
            print(f"{f['level'].upper():5} {f['code']} {args.page.name}{where} {f['message']}")
        print(f"{len(errors)} error(s), {len(warns)} warning(s)")
    return 1 if errors or (args.strict and warns) else 0


if __name__ == "__main__":
    sys.exit(main())

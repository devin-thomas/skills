#!/usr/bin/env python3
"""Static scan of a repo (or folder) for Claude API usage and missed efficiency opportunities.

Finds files that call the Claude API / Agent SDK / headless `claude -p` and reports, per file:
  - no prompt caching anywhere in the file
  - calls inside loops / fan-out (candidates for caching seed + Batch API)
  - possible cache busters (timestamps, uuids, request ids interpolated into system prompts)
  - removed parameters (temperature, top_p, top_k are 400 errors on API version 2026-10-21)
  - legacy/old model IDs and the legacy caching client
  - top-tier models used for repetitive work
  - no usage logging (cannot measure cache hit ratio)
  - headless `claude -p` without --model

Heuristic and line-based: it points you at places to look, it does not prove waste.
Stdlib only.

Usage:
  python -I audit_repo.py C:/dev/some-repo
  python -I audit_repo.py . --json > findings.json
"""
import argparse, json, os, re, sys

EXTS = {".py", ".ts", ".tsx", ".js", ".mjs", ".cjs", ".sh", ".ps1", ".psm1", ".yml", ".yaml", ".toml"}
SKIP_DIRS = {".git", "node_modules", ".venv", "venv", "env", "dist", "build", "__pycache__", ".next", ".turbo", "target", "docs-lite", "docs"}

CALL = re.compile(r"(createAnthropic|@ai-sdk/anthropic|anthropic\.messages|messages\.(create|stream|parse)\b|beta\.messages\b|messages\.batches\b|api\.anthropic\.com|new\s+Anthropic\(|Anthropic\(\)|anthropic\.Anthropic\(|AsyncAnthropic|claude_agent_sdk|@anthropic-ai/(sdk|claude-agent-sdk)|\bclaude\s+(-p|--print)\b|tool_runner)")
CACHE = re.compile(r"cache_control|cacheControl|ephemeral")  # SETTING caching; merely reading cache_read_input_tokens does not count
LOOP = re.compile(r"^\s*(for\b|while\b|async\s+for\b)|\.(map|forEach|flatMap)\(|Promise\.all|ThreadPoolExecutor|asyncio\.gather|gather\(|ForEach-Object|foreach\s*\(|xargs\b|parallel\b|Workflow\(|agent\(")
BUSTER = re.compile(r"(datetime\.(now|utcnow)|time\.time\(|uuid|Date\.now|new Date\(|\bnow\(\)|request_id|session_id|random)")
SYSTEM_LINE = re.compile(r"\bsystem\b\s*[=:]|system_prompt|systemPrompt|SYSTEM_PROMPT")
REMOVED_PARAM = re.compile(r"\b(temperature|top_p|top_k)\b\s*[=:]")
OLD_MODEL = re.compile(r"claude-(?:2|instant|3[-.]|3-5|3-7|sonnet-4-[0-9]|sonnet-4\b|opus-4\b|opus-4-[0-9]|haiku-4)")
TOP_TIER = re.compile(r"claude-(?:fable|mythos|opus)")
USAGE_LOG = re.compile(r"\.usage\b|usage\[|usage\?\.|cache_creation_input_tokens|input_tokens|inputTokens|cachedInputTokens")
LEGACY_CACHE = re.compile(r"beta\.prompt_caching|prompt-caching-2024")
HEADLESS = re.compile(r"\bclaude\s+(-p|--print)\b")
MODEL_FLAG = re.compile(r"--model\b")
STREAM = re.compile(r"stream\s*=\s*True|\.stream\(|stream:\s*true")


def scan_file(path, rel):
    try:
        if os.path.getsize(path) > 1_000_000:
            return None
        lines = open(path, encoding="utf-8", errors="replace").read().splitlines()
    except OSError:
        return None
    text = "\n".join(lines)
    call_lines = [i for i, l in enumerate(lines, 1) if CALL.search(l) and not l.lstrip().startswith(("#", "//", "*"))]
    if not call_lines:
        return None
    f = []
    def add(sev, kind, line, msg):
        f.append({"severity": sev, "kind": kind, "file": rel, "line": line, "message": msg})

    first = call_lines[0]
    # Headless `claude -p` caches automatically inside Claude Code; only direct SDK/HTTP use needs cache_control
    direct = [i for i in call_lines if not HEADLESS.search(lines[i - 1])]
    if direct and not CACHE.search(text):
        add("high", "no-caching", first, "API call site(s) and no cache_control/cache usage anywhere in this file. If a system prompt, tools or documents repeat across calls, add cache_control (top-level automatic caching or a block breakpoint) and log cache_read_input_tokens.")
    if LEGACY_CACHE.search(text):
        ln = next(i for i, l in enumerate(lines, 1) if LEGACY_CACHE.search(l))
        add("medium", "legacy-caching-api", ln, "Legacy prompt-caching client/beta header. Caching needs no beta header on the Messages API.")
    # fan-out: a call line within 12 lines after a loop construct
    for cl in call_lines:
        window = lines[max(0, cl - 13):cl]
        if any(LOOP.search(w) for w in window):
            non_stream = not any(STREAM.search(w) for w in lines[max(0, cl - 3):cl + 12])
            if HEADLESS.search(lines[cl - 1]):
                add("low", "fan-out-headless", cl, "Headless claude -p in a loop: each run is a separate session. Pin --model/effort, keep the prompt prefix identical across runs, and avoid per-run changing text at the start of the prompt.")
            else:
                add("medium", "fan-out", cl, "Call inside a loop/parallel construct. Repeated shared prefix: seed the cache once, then fan out. Non-interactive and not latency-bound" + (" (no streaming seen)" if non_stream else "") + ": consider the Batch API (50% cheaper, combine with caching).")
            break
    for i, l in enumerate(lines, 1):
        if SYSTEM_LINE.search(l) and BUSTER.search(l):
            add("high", "cache-buster", i, "Timestamp/uuid/random value near a system prompt definition. Anything that changes per request before a cache breakpoint forces a cache write every time. Move variable content after the breakpoint (user message).")
        if REMOVED_PARAM.search(l) and not l.lstrip().startswith(("#", "//")):
            if re.search(r"(messages|create|stream|params|body|json)", "\n".join(lines[max(0, i - 8):i + 2]), re.I):
                add("medium", "removed-parameter", i, "temperature/top_p/top_k: under API version 2026-10-21 any value returns 400 on every model; on older versions non-default values already return 400 on Claude 4.7+ and 5.x models. Remove them before upgrading the SDK/version or moving to a newer model.")
        if OLD_MODEL.search(l):
            add("medium", "old-model-id", i, "Older model ID. Check the model deprecations page and the migration guide; newer models change cache read prices and parameters.")
        if TOP_TIER.search(l) and any(LOOP.search(w) for w in lines[max(0, i - 15):i + 15]):
            add("low", "top-tier-in-loop", i, "Top-tier model referenced near a loop. For repetitive/mechanical stages consider a cheaper model, effort=low, or the advisor tool pattern.")
        if HEADLESS.search(l) and not MODEL_FLAG.search(l):
            add("medium", "headless-no-model", i, "Headless `claude -p` without --model inherits the default model. Name the model (and effort) explicitly for tests and batch jobs.")
    if direct and not USAGE_LOG.search(text):
        add("low", "no-usage-logging", first, "No reads of response.usage in this file. Without logging cache_read_input_tokens / cache_creation_input_tokens / input_tokens you cannot measure hit ratio or spend.")
    return f


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("root")
    ap.add_argument("--json", action="store_true")
    a = ap.parse_args()
    findings, files = [], 0
    for d, dirs, names in os.walk(a.root):
        dirs[:] = [x for x in dirs if x not in SKIP_DIRS]
        for n in names:
            if os.path.splitext(n)[1].lower() in EXTS:
                p = os.path.join(d, n)
                r = scan_file(p, os.path.relpath(p, a.root))
                if r is not None:
                    files += 1
                    findings += r
    if a.json:
        print(json.dumps({"api_files": files, "findings": findings}, indent=1)); return 0
    order = {"high": 0, "medium": 1, "low": 2}
    findings.sort(key=lambda x: (order[x["severity"]], x["file"], x["line"]))
    print(f"# Claude API audit: {files} file(s) with API call sites, {len(findings)} finding(s)\n")
    for sev in ("high", "medium", "low"):
        group = [x for x in findings if x["severity"] == sev]
        if not group:
            continue
        print(f"## {sev}\n")
        for x in group:
            print(f"- {x['file']}:{x['line']} [{x['kind']}] {x['message']}")
        print()
    return 0


if __name__ == "__main__":
    sys.exit(main())

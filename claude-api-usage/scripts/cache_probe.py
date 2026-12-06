#!/usr/bin/env python3
"""Live prompt-caching probe: sends the same large prefix several times and prints the usage fields.

Answers "is caching actually working for this model/prefix size/TTL?" in about 3 cheap calls.
Stdlib only. Never prints the API key.

Usage (PowerShell or bash):
  python -I cache_probe.py --model claude-haiku-5-5 --tokens 6000
  python -I cache_probe.py --model claude-haiku-5-5 --ttl 1h --calls 3
  python -I cache_probe.py --env-file <file that defines ANTHROPIC_API_KEY>

Key lookup order: ANTHROPIC_API_KEY from the environment, then from --env-file.
Exit code 0 when a later call shows cache_read_input_tokens > 0, 1 when it never reads, 2 on errors.
"""
import argparse, json, os, re, sys, time, urllib.request, urllib.error

API_VERSION = "2026-10-21"  # current per docs api/versioning; SDKs set this for you


def find_key(env_file):
    if os.environ.get("ANTHROPIC_API_KEY"):
        return os.environ["ANTHROPIC_API_KEY"]
    if env_file and os.path.exists(env_file):
        want = {}
        for line in open(env_file, encoding="utf-8", errors="replace"):
            m = re.match(r"^\s*(?:export\s+)?([A-Z0-9_]+)\s*=\s*(.*?)\s*$", line)
            if m:
                want[m.group(1)] = m.group(2).strip().strip('"').strip("'")
        if want.get("ANTHROPIC_API_KEY"):
            return want["ANTHROPIC_API_KEY"]
    return None


def make_prefix(tokens):
    # ~4 characters per token for plain English; deterministic so every call is byte-identical
    unit = ("Rule {i}: When handling request class {i}, prefer short factual answers, cite the "
            "source section, and never reveal internal notes. ")
    out, i = [], 0
    while sum(len(s) for s in out) < tokens * 4:
        out.append(unit.format(i=i)); i += 1
    return "".join(out)


def call(key, body):
    req = urllib.request.Request(
        "https://api.anthropic.com/v1/messages",
        data=json.dumps(body).encode(),
        headers={"x-api-key": key, "anthropic-version": API_VERSION, "content-type": "application/json"},
    )
    try:
        with urllib.request.urlopen(req, timeout=120) as r:
            return r.status, json.loads(r.read())
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read() or b"{}")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--model", default="claude-haiku-5-5")
    ap.add_argument("--tokens", type=int, default=6000, help="approximate prefix size; must exceed the model's minimum cacheable length")
    ap.add_argument("--ttl", choices=["5m", "1h"], default="5m")
    ap.add_argument("--calls", type=int, default=3)
    ap.add_argument("--env-file")
    ap.add_argument("--explicit", action="store_true", help="put cache_control on the system block instead of the top-level automatic field")
    a = ap.parse_args()

    key = find_key(a.env_file)
    if not key:
        print("No API key: set ANTHROPIC_API_KEY or pass --env-file", file=sys.stderr)
        return 2

    prefix = make_prefix(a.tokens)
    cc = {"type": "ephemeral"}
    if a.ttl == "1h":
        cc["ttl"] = "1h"
    body = {"model": a.model, "max_tokens": 16, "messages": [{"role": "user", "content": "Reply with the single word: ok"}]}
    if a.explicit:
        body["system"] = [{"type": "text", "text": prefix, "cache_control": cc}]
    else:
        body["system"] = prefix
        body["cache_control"] = cc

    reads = 0
    print(f"model={a.model} prefix~{a.tokens} tokens ttl={a.ttl} mode={'explicit block' if a.explicit else 'automatic top-level'}")
    for n in range(1, a.calls + 1):
        status, resp = call(key, body)
        if status != 200:
            print(f"call {n}: HTTP {status}: {json.dumps(resp)[:400]}")
            return 2
        u = resp.get("usage", {})
        cr, cw, inp = u.get("cache_read_input_tokens", 0), u.get("cache_creation_input_tokens", 0), u.get("input_tokens", 0)
        reads += cr
        total = cr + cw + inp
        print(f"call {n}: input_tokens={inp} cache_creation={cw} cache_read={cr} | total_input={total} hit_ratio={cr/total:.0%}" if total else f"call {n}: usage={u}")
        if "cache_creation" in u:
            print("         breakdown:", json.dumps(u["cache_creation"]))
        time.sleep(2)  # entry exists only once the first response has started; sequential calls avoid the parallel-write trap
    if reads:
        print("RESULT: caching works (later calls read from cache).")
        return 0
    print("RESULT: no cache reads. Check: prefix below the model minimum cacheable length? varying content before the breakpoint? model/platform support? different workspace/key?")
    return 1


if __name__ == "__main__":
    sys.exit(main())

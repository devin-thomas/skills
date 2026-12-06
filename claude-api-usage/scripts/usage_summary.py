#!/usr/bin/env python3
"""Summarize Claude API token usage, cache efficiency and cost from logs you already have.

Accepted inputs (files or folders, searched recursively for *.json, *.jsonl, *.ndjson):
  - raw API responses or your own logs: any JSON object with a "usage" dict containing input_tokens
  - Claude Code session transcripts (~/.claude/projects/**/*.jsonl): message.usage with message.model
  - Message Batch result files (.jsonl): result.message.usage
Duplicate records of the same message id are counted once.

Prices come from ../references/prices.json (USD per million tokens, verified against the docs pricing
page on 2026-12-06). Models not in the file are reported with tokens only. Cost is an estimate:
it ignores fast mode, data residency, tool/web-search/code-execution charges and tokenizer differences.

Usage:
  python -I usage_summary.py logs/                      # per-model table
  python -I usage_summary.py transcript.jsonl --by day  # also group by day (UTC) when timestamps exist
  python -I usage_summary.py logs/ --json
"""
import argparse, json, os, sys, collections

HERE = os.path.dirname(os.path.abspath(__file__))
PRICES = os.path.join(HERE, "..", "references", "prices.json")


def load_prices():
    try:
        data = json.load(open(PRICES, encoding="utf-8"))
    except Exception as e:
        print(f"warning: cannot read prices.json ({e}); showing tokens only", file=sys.stderr)
        return {}, {}
    models = data.get("models", data)
    if isinstance(models, list):
        models = {m.get("id"): m for m in models if isinstance(m, dict) and m.get("id")}
    return models, data


def find_usage(obj, model=None, ts=None, mid=None):
    """Yield (usage_dict, model, timestamp, message_id) for every usage dict that has input_tokens."""
    if isinstance(obj, dict):
        model = obj.get("model", model) if isinstance(obj.get("model"), str) else model
        ts = obj.get("timestamp", ts) if isinstance(obj.get("timestamp"), str) else ts
        mid = obj.get("id", mid) if isinstance(obj.get("id"), str) and obj.get("id", "").startswith("msg_") else mid
        u = obj.get("usage")
        if isinstance(u, dict) and "input_tokens" in u:
            yield u, model, ts, mid
        for k, v in obj.items():
            if k == "usage":
                continue
            yield from find_usage(v, model, ts, mid)
    elif isinstance(obj, list):
        for v in obj:
            yield from find_usage(v, model, ts, mid)


def read_records(paths):
    files = []
    for p in paths:
        if os.path.isdir(p):
            for d, _, names in os.walk(p):
                files += [os.path.join(d, n) for n in names if n.lower().endswith((".json", ".jsonl", ".ndjson"))]
        else:
            files.append(p)
    seen = set()
    for f in files:
        try:
            raw = open(f, encoding="utf-8", errors="replace").read()
        except OSError:
            continue
        docs = []
        if f.lower().endswith(".json"):
            try:
                docs = [json.loads(raw)]
            except ValueError:
                docs = []
        if not docs:
            for line in raw.splitlines():
                line = line.strip()
                if line.startswith("{"):
                    try:
                        docs.append(json.loads(line))
                    except ValueError:
                        pass
        for d in docs:
            for u, model, ts, mid in find_usage(d):
                key = (mid, u.get("input_tokens"), u.get("output_tokens"), u.get("cache_read_input_tokens")) if mid else None
                if key and key in seen:
                    continue
                if key:
                    seen.add(key)
                yield u, model or "unknown", ts


def cost_of(t, p, batch=False):
    """t = token dict; p = price dict (USD/MTok). Returns (cost, cost_without_caching)."""
    g = lambda k, d=0.0: float(p.get(k, d) or 0)
    inp, out = g("input"), g("output")
    w5, w1, rd = g("cache_write_5m", inp * 1.25), g("cache_write_1h", inp * 2), g("cache_read", inp * 0.1)
    if batch:
        inp, out = g("batch_input", inp / 2), g("batch_output", out / 2)
        w5, w1, rd = w5 / 2, w1 / 2, rd / 2
    cost = (t["input"] * inp + t["w5"] * w5 + t["w1"] * w1 + t["read"] * rd + t["output"] * out) / 1e6
    nocache = ((t["input"] + t["w5"] + t["w1"] + t["read"]) * inp + t["output"] * out) / 1e6
    return cost, nocache


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("paths", nargs="+")
    ap.add_argument("--json", action="store_true")
    ap.add_argument("--by", choices=["day"], help="also group by UTC day when records carry timestamps")
    a = ap.parse_args()
    prices, meta = load_prices()

    agg = collections.defaultdict(lambda: dict(calls=0, input=0, w5=0, w1=0, read=0, output=0))
    # Haiku 5.5 bills a whole request at the higher tier when prompt tokens exceed the threshold
    for tier in (meta.get("tiers") or {}).values():
        if isinstance(tier, dict) and tier.get("model") and tier.get("over_threshold"):
            hi = dict(prices.get(tier["model"], {}), **tier["over_threshold"])
            prices[tier["model"] + ">" + str(tier["threshold_prompt_tokens"] // 1000) + "k"] = hi
    thresholds = {t_["model"]: (t_["threshold_prompt_tokens"], t_["model"] + ">" + str(t_["threshold_prompt_tokens"] // 1000) + "k")
                  for t_ in (meta.get("tiers") or {}).values() if isinstance(t_, dict) and t_.get("model") and t_.get("over_threshold")}
    def expand(records):
        # usage.iterations lists every attempt (message, advisor_message, fallback...). Price each entry at its own
        # model's rates and skip the top-level totals, which would drop advisor/fallback charges.
        for u, model, ts in records:
            its = u.get("iterations")
            if isinstance(its, list) and its and all(isinstance(i, dict) for i in its):
                for i in its:
                    if "input_tokens" in i or "output_tokens" in i:
                        yield i, i.get("model", model), ts
            else:
                yield u, model, ts
    for u, model, ts in expand(read_records(a.paths)):
        if model in thresholds:
            cc0 = u.get("cache_creation_input_tokens", 0) or 0
            if (u.get("input_tokens", 0) or 0) + cc0 + (u.get("cache_read_input_tokens", 0) or 0) > thresholds[model][0]:
                model = thresholds[model][1]
        keys = [model] + ([f"{model} {ts[:10]}"] if a.by and ts else [])
        for k in keys:
            t = agg[k]
            t["calls"] += 1
            t["input"] += u.get("input_tokens", 0) or 0
            t["read"] += u.get("cache_read_input_tokens", 0) or 0
            t["output"] += u.get("output_tokens", 0) or 0
            cc = u.get("cache_creation")
            if isinstance(cc, dict):
                t["w5"] += cc.get("ephemeral_5m_input_tokens", 0) or 0
                t["w1"] += cc.get("ephemeral_1h_input_tokens", 0) or 0
            else:
                t["w5"] += u.get("cache_creation_input_tokens", 0) or 0

    if not agg:
        print("No usage records found.")
        return 1
    rows = []
    for k, t in sorted(agg.items()):
        total_in = t["input"] + t["w5"] + t["w1"] + t["read"]
        ratio = t["read"] / total_in if total_in else 0
        model = k.split(" ")[0]
        row = dict(key=k, **t, total_input=total_in, cache_read_ratio=round(ratio, 4))
        p = prices.get(model)
        if p:
            c, n = cost_of(t, p)
            b, _ = cost_of(t, p, batch=True)
            row.update(cost=round(c, 4), cost_without_caching=round(n, 4), saved_by_caching=round(n - c, 4), cost_if_batch=round(b, 4))
        rows.append(row)
    if a.json:
        print(json.dumps(rows, indent=1)); return 0

    print(f"{'model/group':44} {'calls':>6} {'input':>11} {'cache_w':>11} {'cache_r':>11} {'output':>10} {'read%':>6} {'cost$':>9} {'nocache$':>9}")
    for r in rows:
        print(f"{r['key'][:44]:44} {r['calls']:>6} {r['input']:>11,} {r['w5'] + r['w1']:>11,} {r['read']:>11,} {r['output']:>10,} {r['cache_read_ratio']:>6.0%} "
              + (f"{r['cost']:>9.2f} {r['cost_without_caching']:>9.2f}" if "cost" in r else f"{'n/a':>9} {'n/a':>9}"))
    print()
    for r in rows:
        if " " in r["key"]:
            continue
        notes = []
        if r["total_input"] > 100_000 and r["read"] == 0:
            notes.append("large input, zero cache reads: no caching or caching broken (check minimum length, cache_control, per-request values above the breakpoint)")
        elif r["cache_read_ratio"] < 0.5 and r["total_input"] > 100_000:
            notes.append("cache read ratio under 50 percent on a large volume: look for prefix changes, parallel cold starts, TTL gaps")
        if r["w5"] + r["w1"] > 0 and r["read"] == 0:
            notes.append("cache writes with no reads: paying the write premium for nothing")
        if "cost_if_batch" in r and r["calls"] > 50:
            notes.append(f"if none of this was latency-sensitive, Batch would cost about ${r['cost_if_batch']:.2f} instead of ${r['cost']:.2f}")
        for n in notes:
            print(f"- {r['key']}: {n}")
    print("\nCost is an estimate from references/prices.json; it excludes fast mode, residency, tool and web charges.")
    return 0


if __name__ == "__main__":
    sys.exit(main())

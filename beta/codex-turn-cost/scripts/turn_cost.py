#!/usr/bin/env python3
"""Extract scoped Codex usage without exposing conversation contents."""

import argparse
from datetime import date, datetime
from decimal import Decimal
import json
import os
from pathlib import Path
import sys
from urllib.parse import urlparse

FIELDS = (
    "input_tokens", "cached_input_tokens", "cache_write_input_tokens",
    "output_tokens", "reasoning_output_tokens", "total_tokens",
)
EXCLUDED = frozenset({
    ".git", "node_modules", ".venv", "venv", "__pycache__", ".cache",
    ".hyperframes", ".thumbnails", ".waveform-cache", ".DS_Store",
    ".pytest_cache", ".mypy_cache", ".ruff_cache",
})


class UsageError(ValueError):
    """Measured usage is ambiguous, unavailable, or inconsistent."""


def counter(value):
    if not isinstance(value, dict):
        raise UsageError("Token usage object is unavailable.")
    result = {key: value.get(key) for key in FIELDS}
    for key, amount in result.items():
        if amount is not None and (type(amount) is not int or amount < 0):
            raise UsageError(f"Invalid {key}: expected a nonnegative integer.")
    if result["input_tokens"] is None or result["output_tokens"] is None:
        raise UsageError("Exact input/output counts are unavailable.")
    total = result["input_tokens"] + result["output_tokens"]
    if result["total_tokens"] not in (None, total):
        raise UsageError("Total tokens do not equal input plus output.")
    result["total_tokens"] = total
    cached, written = result["cached_input_tokens"], result["cache_write_input_tokens"]
    if cached is not None and cached > result["input_tokens"]:
        raise UsageError("Cache reads exceed input tokens.")
    if written is not None and written > result["input_tokens"]:
        raise UsageError("Cache writes exceed input tokens.")
    if cached is not None and written is not None and cached + written > result["input_tokens"]:
        raise UsageError("Cache read/write subsets exceed input tokens.")
    reasoning = result["reasoning_output_tokens"]
    if reasoning is not None and reasoning > result["output_tokens"]:
        raise UsageError("Reasoning subset exceeds output tokens.")
    return result


def aggregate(values):
    return {
        key: sum(item[key] for item in values) if all(item[key] is not None for item in values) else None
        for key in FIELDS
    }


def difference(end, start):
    result = {}
    for key in FIELDS:
        result[key] = end[key] - start[key] if end[key] is not None and start[key] is not None else None
        if result[key] is not None and result[key] < 0:
            raise UsageError("Legacy cumulative counters reset; exact turn delta is unavailable.")
    return counter(result)


def same_known(left, right):
    return all(left[key] is None or right[key] is None or left[key] == right[key] for key in FIELDS)


def utc(value):
    try:
        parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
    except (AttributeError, ValueError) as exc:
        raise UsageError("Missing or invalid turn timestamp.") from exc
    if parsed.tzinfo is None:
        raise UsageError("Turn timestamp must contain a timezone.")
    return parsed


def load_records(path):
    with Path(path).open(encoding="utf-8") as source:
        for line_number, line in enumerate(source, 1):
            if not line.strip():
                continue
            try:
                record = json.loads(line)
            except json.JSONDecodeError as exc:
                raise UsageError(f"Invalid JSONL at line {line_number}; contents withheld.") from exc
            if not isinstance(record, dict):
                raise UsageError(f"Expected a record object at line {line_number}.")
            yield record


def extract(records, turn_id, allow_incomplete=False):
    active = None
    started = completed = None
    context = (None, None, None)
    contexts, requests, legacy_samples, rate_samples, warnings = [], [], [], [], []
    seen = {}
    final_cumulative = latest_legacy = baseline = legacy_end = None
    starts_seen = 0
    target_first = target_seen = False

    for record in records:
        payload = record.get("payload", {})
        if not isinstance(payload, dict):
            continue
        kind = record.get("type")
        event = payload.get("type") if kind == "event_msg" else None
        explicit, timestamp = payload.get("turn_id"), record.get("timestamp")
        if event == "task_started":
            active = explicit
            starts_seen += 1
            if active == turn_id:
                if target_seen:
                    raise UsageError("The target turn has multiple start markers.")
                target_seen, started = True, timestamp
                target_first, baseline = starts_seen == 1, latest_legacy
                context = (None, None, None)
            continue
        belongs = explicit == turn_id if explicit is not None else active == turn_id
        if kind == "turn_context" and belongs:
            context = (payload.get("model"), payload.get("effort", payload.get("reasoning_effort")), payload.get("service_tier"))
            if context not in contexts:
                contexts.append(context)
        if kind == "token_usage_record" and explicit == turn_id:
            usage = counter(payload.get("usage"))
            attributed = (payload.get("model", context[0]), payload.get("reasoning_effort", payload.get("effort", context[1])), payload.get("service_tier", context[2]))
            response_id = payload.get("response_id")
            if response_id is None:
                if record.get("ordinal") is None:
                    raise UsageError("Request usage lacks both response ID and record ordinal; exact deduplication is unavailable.")
                response_id = ("ordinal", record["ordinal"])
                if "Some request IDs are absent; duplicates use record ordinal." not in warnings:
                    warnings.append("Some request IDs are absent; duplicates use record ordinal.")
            signature = (usage, attributed)
            if response_id in seen:
                if seen[response_id] != signature:
                    raise UsageError("Conflicting usage or attribution for one response ID.")
                continue
            seen[response_id] = signature
            requests.append({"usage": usage, "model": attributed[0], "reasoning_effort": attributed[1], "service_tier": attributed[2]})
            if payload.get("turn_token_usage") is not None:
                final_cumulative = counter(payload["turn_token_usage"])
        if event == "token_count":
            info = payload.get("info")
            if isinstance(info, dict) and info.get("total_token_usage") is not None:
                latest_legacy = counter(info["total_token_usage"])
                if belongs:
                    legacy_end = latest_legacy
                    last = counter(info["last_token_usage"]) if info.get("last_token_usage") is not None else None
                    legacy_samples.append((latest_legacy, last))
            if belongs and isinstance(payload.get("rate_limits"), dict):
                limits = payload["rate_limits"]
                for window in ("primary", "secondary"):
                    sample = limits.get(window)
                    if not isinstance(sample, dict):
                        continue
                    percent = sample.get("used_percent")
                    if isinstance(percent, (int, float)) and not isinstance(percent, bool):
                        rate_samples.append({"timestamp": timestamp, "limit_id": limits.get("limit_id"), "window": window,
                                             "window_minutes": sample.get("window_minutes"), "resets_at": sample.get("resets_at"), "used_percent": percent})
        if event == "task_complete":
            if belongs:
                completed = timestamp
            if active == explicit or explicit is None:
                active = None

    if not target_seen:
        raise UsageError("Target task start is absent; turn scope is unavailable.")
    if completed is None and not allow_incomplete:
        raise UsageError("Target turn is incomplete; use --allow-incomplete for observed usage.")
    if requests:
        usage = aggregate([item["usage"] for item in requests])
        if final_cumulative is not None and not same_known(usage, final_cumulative):
            raise UsageError("Per-request sum disagrees with turn cumulative usage; exact totals are unavailable.")
        source, count = "per_request_token_usage_record", len(requests)
    elif legacy_end is not None:
        if baseline is None:
            first_total, first_last = legacy_samples[0]
            if not target_first or first_last is None or not same_known(first_total, first_last):
                raise UsageError("Legacy usage lacks a provable pre-turn cumulative baseline.")
            baseline = {key: 0 if first_total[key] is not None else None for key in FIELDS}
            warnings.append("Legacy zero baseline inferred because the first session turn's first total equals its last request.")
        first_total, first_last = legacy_samples[0]
        if first_last is None or not same_known(difference(first_total, baseline), first_last):
            raise UsageError("Legacy baseline cannot be verified against the first target request.")
        usage = difference(legacy_end, baseline)
        source, count = "legacy_cumulative_delta", None
        if len(contexts) == 1:
            model, effort, tier = contexts[0]
            requests = [{"usage": usage, "model": model, "reasoning_effort": effort, "service_tier": tier}]
        warnings.append("Legacy counters provide turn totals; request count and per-request context premiums are unavailable.")
    else:
        raise UsageError("No exact usage records are available for the target turn.")
    groups = {}
    for item in requests:
        key = (item["model"], item["reasoning_effort"], item["service_tier"])
        groups.setdefault(key, []).append(item["usage"])
    attribution = [{"model": key[0], "reasoning_effort": key[1], "service_tier": key[2],
                    "request_count": len(values) if source.startswith("per_request") else None,
                    "usage": aggregate(values)} for key, values in groups.items()]
    for field in ("cached_input_tokens", "cache_write_input_tokens", "reasoning_output_tokens"):
        if usage[field] is None:
            warnings.append(f"{field} is unavailable, not zero.")
    if not attribution or any(group["model"] is None for group in attribution):
        warnings.append("Recorded model attribution is unavailable for some usage.")
    cached, written, reasoning = usage["cached_input_tokens"], usage["cache_write_input_tokens"], usage["reasoning_output_tokens"]
    start_time = utc(started)
    elapsed = (utc(completed) - start_time).total_seconds() if completed else None
    if elapsed is not None and elapsed < 0:
        raise UsageError("Turn completion precedes its start.")
    observations = {}
    for sample in rate_samples:
        key = (sample["limit_id"], sample["window"], sample["window_minutes"], sample["resets_at"])
        observations.setdefault(key, []).append(sample)
    meters = []
    for samples in observations.values():
        first, last = samples[0], samples[-1]
        meters.append({**{key: first[key] for key in ("limit_id", "window", "window_minutes", "resets_at")},
                       "first_used_percent": first["used_percent"], "last_used_percent": last["used_percent"],
                       "observed_change_percentage_points": last["used_percent"] - first["used_percent"], "sample_count": len(samples)})
    return {"scope": "Only the explicitly selected turn; this report and other turns are excluded.",
            "turn_id": turn_id, "status": "complete" if completed else "incomplete_observed", "usage_source": source,
            "model_requests": count, "usage": usage,
            "largest_request_input_tokens": max(item["usage"]["input_tokens"] for item in requests) if source.startswith("per_request") else None,
            "observed_contexts": [{"model": item[0], "reasoning_effort": item[1], "service_tier": item[2]} for item in contexts],
            "uncached_input_tokens": usage["input_tokens"] - cached - written if cached is not None and written is not None else None,
            "non_reasoning_output_tokens": usage["output_tokens"] - reasoning if reasoning is not None else None,
            "input_cache_hit_percentage": cached / usage["input_tokens"] * 100 if cached is not None and usage["input_tokens"] else None,
            "attribution": attribution, "time": {"started_utc": started, "completed_utc": completed, "elapsed_seconds": elapsed},
            "subscription": {"meter_observations": meters, "exact_per_turn_percentage": None, "monthly_plan_percentage": None,
                             "limitations": "Rounded shared account readings; first sample may follow a request. No exact historical per-turn debit or monthly-plan dollar conversion."},
            "warnings": warnings, "_requests": requests}


def rates(value):
    if not isinstance(value, dict):
        raise UsageError("Pricing rate object is unavailable.")
    result = {}
    for key in ("input", "cached_input", "cache_write", "output"):
        try:
            amount = Decimal(str(value[key]))
        except (KeyError, ValueError, ArithmeticError) as exc:
            raise UsageError(f"Invalid/missing pricing rate: {key}.") from exc
        if not amount.is_finite() or amount < 0:
            raise UsageError(f"Invalid pricing rate: {key}.")
        result[key] = amount
    return result


def estimate(report, pricing):
    if not isinstance(pricing, dict):
        raise UsageError("Pricing must be a JSON object.")
    source = pricing.get("official_source_url", "")
    parsed = urlparse(source)
    if parsed.scheme != "https" or parsed.hostname not in {"openai.com", "www.openai.com", "developers.openai.com", "platform.openai.com"}:
        raise UsageError("Pricing requires an official HTTPS OpenAI source URL.")
    try:
        date.fromisoformat(pricing["verified_on"])
    except (KeyError, TypeError, ValueError) as exc:
        raise UsageError("Pricing requires a verification date in YYYY-MM-DD form.") from exc
    assumed = pricing.get("assumed_service_tier")
    components = {key: Decimal(0) for key in ("uncached_input", "cache_reads", "cache_writes", "output")}
    assumptions = []
    for request in report["_requests"]:
        model, tier = request["model"], request["service_tier"] or assumed
        if model is None or tier is None:
            raise UsageError("Pricing needs recorded model attribution and a recorded or explicitly assumed tier.")
        if request["service_tier"] is None:
            note = f"Unrecorded service tier priced as {tier}."
            if note not in assumptions:
                assumptions.append(note)
        try:
            config = pricing["models"][model][tier]
        except (KeyError, TypeError) as exc:
            raise UsageError(f"No supplied rates for recorded model/tier {model}/{tier}.") from exc
        rate, threshold = rates(config), config.get("long_context_threshold")
        if threshold is not None:
            if type(threshold) is not int or threshold < 0:
                raise UsageError("Context threshold must be a nonnegative integer.")
            if report["usage_source"] == "legacy_cumulative_delta":
                raise UsageError("Legacy totals cannot establish per-request context premiums.")
            if request["usage"]["input_tokens"] > threshold:
                rate = rates(config.get("long_context_rates"))
        usage = request["usage"]
        cached, written = usage["cached_input_tokens"], usage["cache_write_input_tokens"]
        if cached is None or written is None:
            raise UsageError("Exact price is unavailable because cache read/write counts are missing.")
        amounts = {"uncached_input": (usage["input_tokens"] - cached - written, "input"), "cache_reads": (cached, "cached_input"),
                   "cache_writes": (written, "cache_write"), "output": (usage["output_tokens"], "output")}
        for name, (tokens, rate_key) in amounts.items():
            components[name] += Decimal(tokens) * rate[rate_key] / Decimal(1_000_000)
    if not report["_requests"]:
        raise UsageError("Pricing is unavailable without unambiguous model attribution.")
    return {"currency": "USD", "official_source_url": source, "verified_on": pricing["verified_on"],
            "basis": "Estimated model-token cost; not an invoice or subscription debit. Excludes hosted tools, taxes, local hardware and electricity.",
            "assumptions": assumptions, "supplied_rates": pricing["models"],
            "components_usd": {key: float(value) for key, value in components.items()}, "total_usd": float(sum(components.values()))}


def inventory(roots, baseline=None, excludes=()):
    paths = set()
    excluded = EXCLUDED | set(excludes)
    directories = [Path(root).resolve() for root in roots]
    for index, directory in enumerate(directories):
        if not directory.is_dir():
            raise UsageError("Inventory roots must be existing directories.")
        for prior in directories[:index]:
            if directory == prior or directory in prior.parents or prior in directory.parents:
                raise UsageError("Inventory roots overlap; supply disjoint roots to avoid double-counting.")

    def unreadable(error):
        raise UsageError("An inventory directory is unreadable; exact file count is unavailable.") from error

    for index, directory in enumerate(directories):
        for current, dirs, files in os.walk(directory, followlinks=False, onerror=unreadable):
            dirs[:] = [name for name in dirs if name not in excluded and not (Path(current) / name).is_symlink()]
            for name in files:
                path = Path(current) / name
                if name not in excluded and not path.is_symlink():
                    paths.add(f"root-{index}/{path.relative_to(directory).as_posix()}")
    if baseline is not None:
        if not isinstance(baseline, list) or not all(isinstance(path, str) for path in baseline):
            raise UsageError("Baseline must be a JSON array of root-N/relative paths.")
        additions = sorted(paths - set(baseline))
    else:
        additions = None
    return {"basis": "Manifest difference of surviving files" if baseline is not None else "Current snapshot; created-file count is unavailable without a pre-task baseline",
            "current_file_count": len(paths), "created_file_count": len(additions) if additions is not None else None,
            "created_files": additions, "manifest": sorted(paths), "excluded_path_components": sorted(excluded)}


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__, epilog='Pricing JSON (synthetic rates): {"official_source_url":"https://developers.openai.com/api/docs/pricing", "verified_on":"2026-01-01", "assumed_service_tier":"standard", "models":{"example-model":{"standard":{"input":1,"cached_input":0.1,"cache_write":1.25,"output":4,"long_context_threshold":200000,"long_context_rates":{"input":2,"cached_input":0.2,"cache_write":2.5,"output":6}}}}}. Rates are per million tokens. Verify actual current rates; this example is not model pricing.')
    parser.add_argument("log", type=Path)
    parser.add_argument("--turn-id", required=True)
    parser.add_argument("--allow-incomplete", action="store_true")
    parser.add_argument("--pricing", type=Path)
    parser.add_argument("--inventory-root", action="append", type=Path, default=[])
    parser.add_argument("--baseline", type=Path, help="Pre-task JSON manifest array; root order must match.")
    parser.add_argument("--exclude", action="append", default=[], help="Exact path component to omit (repeatable).")
    parser.add_argument("--output", type=Path)
    args = parser.parse_args(argv)
    try:
        report = extract(load_records(args.log), args.turn_id, args.allow_incomplete)
        if args.pricing:
            report["api_estimate"] = estimate(report, json.loads(args.pricing.read_text(encoding="utf-8")))
        if args.baseline and not args.inventory_root:
            raise UsageError("--baseline requires an inventory root.")
        if args.inventory_root:
            baseline = json.loads(args.baseline.read_text(encoding="utf-8")) if args.baseline else None
            report["files"] = inventory(args.inventory_root, baseline, args.exclude)
        del report["_requests"]
        serialized = json.dumps(report, indent=2, allow_nan=False) + "\n"
        if args.output:
            args.output.write_text(serialized, encoding="utf-8")
        else:
            print(serialized, end="")
    except (UsageError, OSError, json.JSONDecodeError) as exc:
        print(f"Error: {exc}", file=sys.stderr)
        return 2
    return 0


if __name__ == "__main__":
    sys.exit(main())

"""Synthetic behavior checks; no rollout or personal experiment data."""

import copy
import importlib.util
import json
from pathlib import Path
import tempfile
import unittest

MODULE = Path(__file__).parents[1] / "scripts" / "turn_cost.py"
SPEC = importlib.util.spec_from_file_location("turn_cost", MODULE)
cost = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(cost)


def usage(inputs=100, cached=60, written=0, outputs=20, reasoning=5):
    return dict(zip(cost.FIELDS, (inputs, cached, written, outputs, reasoning, inputs + outputs)))


def event(kind, turn=None, second=0, **values):
    payload = {"type": kind, **values}
    if turn is not None:
        payload["turn_id"] = turn
    return {"type": "event_msg", "timestamp": f"2026-01-01T00:00:{second:02d}Z", "payload": payload}


def context(turn="target", model="model-a", tier=None, effort="high"):
    return {"type": "turn_context", "payload": {"turn_id": turn, "model": model, "effort": effort, "service_tier": tier}}


def request(identifier="r1", turn="target", measured=None, cumulative=None):
    payload = {"turn_id": turn, "response_id": identifier, "usage": measured or usage()}
    if cumulative is not None:
        payload["turn_token_usage"] = cumulative
    return {"type": "token_usage_record", "payload": payload}


def legacy(total, last=None, **values):
    return event("token_count", info={"total_token_usage": total, "last_token_usage": last}, **values)


def run_records(*body):
    return [event("task_started", "target"), context(), *body, event("task_complete", "target", 30)]


def price(model="model-a", tier="standard", **rate_overrides):
    rate = {"input": 2, "cached_input": 0.1, "cache_write": 2.5, "output": 10, **rate_overrides}
    return {"official_source_url": "https://developers.openai.com/api/docs/pricing", "verified_on": "2026-01-01",
            "assumed_service_tier": "standard", "models": {model: {tier: rate}}}


class UsageTests(unittest.TestCase):
    def test_multiple_requests_cumulative_and_legacy_not_double_counted(self):
        first, second = usage(), usage(200, 100, 20, 30, 8)
        summed = cost.aggregate([first, second])
        report = cost.extract(run_records(request(measured=first, cumulative=first), legacy(first, first),
                                         request("r2", measured=second, cumulative=summed), legacy(summed, second)), "target")
        self.assertEqual(report["model_requests"], 2)
        self.assertEqual(report["usage"], summed)
        self.assertEqual(report["uncached_input_tokens"], 120)
        self.assertEqual(report["non_reasoning_output_tokens"], 37)
        self.assertEqual(report["time"]["elapsed_seconds"], 30)

    def test_duplicate_id_is_counted_once_including_late_replay(self):
        first = request(cumulative=usage())
        second_usage = usage(200, 120, outputs=40, reasoning=10)
        second = request("r2", measured=second_usage, cumulative=cost.aggregate([usage(), second_usage]))
        report = cost.extract(run_records(first, second, copy.deepcopy(first)), "target")
        self.assertEqual(report["model_requests"], 2)
        self.assertEqual(report["usage"]["total_tokens"], 360)

    def test_conflicting_duplicate_rejected(self):
        with self.assertRaisesRegex(cost.UsageError, "Conflicting"):
            cost.extract(run_records(request(), request(measured=usage(200))), "target")

    def test_mixed_turns_and_report_turn_are_excluded_without_subtraction(self):
        records = [event("task_started", "before"), context("before"), request(turn="before", measured=usage(800)),
                   event("task_complete", "before", 5), *run_records(request()),
                   event("task_started", "report", 31), context("report"), request(turn="report", measured=usage(900)),
                   event("task_complete", "report", 59)]
        self.assertEqual(cost.extract(records, "target")["usage"], usage())

    def test_cumulative_disagreement_rejected(self):
        with self.assertRaisesRegex(cost.UsageError, "disagrees"):
            cost.extract(run_records(request(cumulative=usage(200))), "target")

    def test_invalid_subsets_rejected(self):
        for invalid in (usage(10, 11), usage(10, 6, 5), usage(reasoning=21)):
            with self.subTest(invalid=invalid), self.assertRaises(cost.UsageError):
                cost.extract(run_records(request(measured=invalid)), "target")

    def test_missing_write_and_reasoning_are_not_zero(self):
        measured = usage()
        del measured["cache_write_input_tokens"]
        del measured["reasoning_output_tokens"]
        report = cost.extract(run_records(request(measured=measured)), "target")
        self.assertIsNone(report["usage"]["cache_write_input_tokens"])
        self.assertIsNone(report["non_reasoning_output_tokens"])
        self.assertIsNone(report["uncached_input_tokens"])
        with self.assertRaisesRegex(cost.UsageError, "cache read/write"):
            cost.estimate(report, price())
        zero = cost.extract(run_records(request()), "target")
        self.assertEqual(zero["usage"]["cache_write_input_tokens"], 0)

    def test_incomplete_turn_requires_explicit_observed_mode(self):
        records = run_records(request())[:-1]
        with self.assertRaisesRegex(cost.UsageError, "incomplete"):
            cost.extract(records, "target")
        report = cost.extract(records, "target", allow_incomplete=True)
        self.assertEqual(report["status"], "incomplete_observed")
        self.assertIsNone(report["time"]["elapsed_seconds"])

    def test_legacy_cumulative_uses_verified_boundary_baseline(self):
        previous = usage(500, 100, 10, 80, 20)
        target = usage(200, 80, 0, 30, 5)
        end = cost.aggregate([previous, target])
        records = [event("task_started", "before"), legacy(previous, previous), event("task_complete", "before", 5),
                   *run_records(legacy(end, target), legacy(end, target))]
        report = cost.extract(records, "target")
        self.assertEqual(report["usage"], target)
        self.assertIsNone(report["model_requests"])
        self.assertEqual(report["usage_source"], "legacy_cumulative_delta")

    def test_legacy_first_turn_zero_baseline_and_unprovable_baseline(self):
        self.assertEqual(cost.extract(run_records(legacy(usage(), usage())), "target")["usage"], usage())
        with self.assertRaisesRegex(cost.UsageError, "provable"):
            cost.extract(run_records(legacy(usage(500), usage())), "target")

    def test_stale_legacy_baseline_rejected(self):
        records = [event("task_started", "before"), legacy(usage(), usage()), event("task_complete", "before", 5),
                   *run_records(legacy(usage(1000), usage()))]
        with self.assertRaisesRegex(cost.UsageError, "baseline cannot"):
            cost.extract(records, "target")

    def test_model_effort_and_tier_changes_remain_attributed(self):
        report = cost.extract(run_records(request(), context(model="model-b", tier="fast", effort="xhigh"), request("r2")), "target")
        groups = report["attribution"]
        self.assertEqual(len(groups), 2)
        self.assertEqual(groups[1]["model"], "model-b")
        self.assertEqual(groups[1]["service_tier"], "fast")
        self.assertEqual(groups[1]["reasoning_effort"], "xhigh")
        pricing = price()
        pricing["models"].update(price("model-b", "fast", input=4, cached_input=0.2, cache_write=5, output=20)["models"])
        result = cost.estimate(report, pricing)
        self.assertAlmostEqual(result["total_usd"], 0.000858)
        self.assertEqual(result["assumptions"], ["Unrecorded service tier priced as standard."])

    def test_rate_limit_resets_are_not_merged(self):
        def meter(percent, reset):
            return legacy(usage(), usage(), rate_limits={"limit_id": "codex", "primary": {"used_percent": percent, "window_minutes": 10080, "resets_at": reset}})
        report = cost.extract(run_records(request(), meter(68, 1), meter(70, 1), meter(2, 2)), "target")
        rows = report["subscription"]["meter_observations"]
        self.assertEqual(len(rows), 2)
        self.assertEqual(rows[0]["observed_change_percentage_points"], 2)
        self.assertIsNone(report["subscription"]["monthly_plan_percentage"])

    def test_no_raw_reasoning_messages_or_account_data_in_output(self):
        records = run_records(request())
        records.insert(2, {"type": "event_msg", "payload": {"type": "agent_reasoning", "text": "SENSITIVE-REASONING"}})
        records.insert(3, {"type": "session_meta", "payload": {"account_id": "SENSITIVE-ACCOUNT", "instructions": "SENSITIVE-PROMPT"}})
        report = cost.extract(records, "target")
        serialized = json.dumps(report)
        self.assertNotIn("SENSITIVE", serialized)


class PricingTests(unittest.TestCase):
    def test_per_request_context_threshold_not_summed_turn(self):
        report = cost.extract(run_records(request(), request("r2")), "target")
        pricing = price(long_context_threshold=150, long_context_rates={"input": 4, "cached_input": 0.2, "cache_write": 5, "output": 20})
        self.assertAlmostEqual(cost.estimate(report, pricing)["total_usd"], 0.000572)
        long = cost.extract(run_records(request(measured=usage(151, 60))), "target")
        self.assertAlmostEqual(cost.estimate(long, pricing)["total_usd"], 0.000776)

    def test_prices_require_official_dated_source_and_matching_tier(self):
        report = cost.extract(run_records(context(tier="fast"), request()), "target")
        with self.assertRaisesRegex(cost.UsageError, "No supplied rates"):
            cost.estimate(report, price())
        for changed in ({"official_source_url": "https://example.org/prices"}, {"verified_on": "yesterday"}):
            with self.subTest(changed=changed), self.assertRaises(cost.UsageError):
                cost.estimate(report, {**price(), **changed})

    def test_unknown_tier_requires_explicit_assumption(self):
        pricing = price()
        del pricing["assumed_service_tier"]
        with self.assertRaisesRegex(cost.UsageError, "assumed tier"):
            cost.estimate(cost.extract(run_records(request()), "target"), pricing)

    def test_legacy_cannot_price_context_threshold(self):
        report = cost.extract(run_records(legacy(usage(), usage())), "target")
        with self.assertRaisesRegex(cost.UsageError, "context premiums"):
            cost.estimate(report, price(long_context_threshold=150))


class InventoryTests(unittest.TestCase):
    def test_overlapping_roots_are_rejected(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            nested = root / "nested"
            nested.mkdir()
            with self.assertRaisesRegex(cost.UsageError, "overlap"):
                cost.inventory([root, nested])

    def test_baseline_exclusions_and_symlinks(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            (root / "old.txt").write_text("old")
            (root / "new.py").write_text("code")
            (root / "report.json").write_text("current report")
            (root / "node_modules").mkdir()
            (root / "node_modules" / "dependency.js").write_text("dependency")
            (root / "linked.txt").symlink_to(root / "new.py")
            snapshot = cost.inventory([root], excludes=["report.json"])
            self.assertEqual(snapshot["current_file_count"], 2)
            self.assertIsNone(snapshot["created_file_count"])
            difference = cost.inventory([root], ["root-0/old.txt"], ["report.json"])
            self.assertEqual(difference["created_file_count"], 1)
            self.assertEqual(difference["created_files"], ["root-0/new.py"])


if __name__ == "__main__":
    unittest.main()

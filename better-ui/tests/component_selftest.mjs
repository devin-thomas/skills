#!/usr/bin/env node
// Proves component_check.mjs bites and does not cry wolf:
//   fixtures/components/bad.html   every rule in fixtures/components/expected-bad.json comes back fail or warn
//   fixtures/components/good.html  no rule comes back fail or warn
//   fixtures/components/destructive-signals.html  each trigger in destructive-cases.json gives the
//     expected alertdialog-initial-focus result, so invalid-state classes are not read as destructive
// Both pages are checked with the dialog triggers listed in expected-bad.json ("open"), so the
// dialog rules run. Run from a folder whose node_modules has playwright or playwright-core:
//   node <skill>/tests/component_selftest.mjs [--chrome PATH]
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const extra = process.argv.slice(2);
const out = fs.mkdtempSync(path.join(os.tmpdir(), "cp-selftest-"));
const expectedFile = JSON.parse(fs.readFileSync(path.join(here, "fixtures", "components", "expected-bad.json"), "utf8"));
const openArgs = (expectedFile.open ?? []).flatMap((sel) => ["--open", sel]);

const run = (name, page = name, opens = openArgs) => {
  const r = spawnSync(process.execPath, [path.join(here, "..", "scripts", "component_check.mjs"), "--url", pathToFileURL(path.join(here, "fixtures", "components", `${page}.html`)).href, "--out", out, "--name", name, ...opens, ...extra], { encoding: "utf8" });
  const file = path.join(out, `${name}.json`);
  if (!fs.existsSync(file)) throw new Error(`the check wrote no report for ${name}.html (exit ${r.status}): ${(r.stderr || r.stdout || "").trim().split("\n").slice(-3).join(" | ")}`);
  return JSON.parse(fs.readFileSync(file, "utf8")).rules;
};

const problems = [];
const bad = run("bad");
for (const rule of expectedFile.rules) {
  const status = bad[rule]?.status ?? "missing";
  if (status !== "fail" && status !== "warn") problems.push(`bad.html: ${rule} came back ${status}, so the check does not catch it`);
}
const good = run("good");
for (const [rule, r] of Object.entries(good)) {
  if (r.status === "fail" || r.status === "warn") problems.push(`good.html: ${rule} came back ${r.status} (false alarm): ${r.notes[0] ?? ""}`);
}
const signals = JSON.parse(fs.readFileSync(path.join(here, "fixtures", "components", "destructive-cases.json"), "utf8"));
signals.cases.forEach((c, i) => {
  const status = run(`signals-${i}`, signals.page, ["--open", c.open])[signals.rule]?.status ?? "missing";
  if (status !== c.expect) problems.push(`${signals.page}.html ${c.open} (${c.why}): ${signals.rule} came back ${status}, expected ${c.expect}`);
});
fs.rmSync(out, { recursive: true, force: true });
if (problems.length) {
  console.error(problems.join("\n"));
  process.exit(1);
}
console.log(`selftest passed: ${expectedFile.rules.length} planted failures caught on bad.html, no false alarm on good.html (${Object.keys(good).length} rules checked), ${signals.cases.length} destructive-signal cases as expected`);

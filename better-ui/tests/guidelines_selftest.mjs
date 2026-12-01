#!/usr/bin/env node
// Proves guidelines_check.mjs bites and does not cry wolf:
//   fixtures/guidelines/bad.html   every rule in fixtures/guidelines/expected-bad.json comes back fail or warn
//   fixtures/guidelines/good.html  no rule comes back fail or warn
// Run from a folder whose node_modules has playwright or playwright-core:
//   node <skill>/tests/guidelines_selftest.mjs [--chrome PATH]
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const extra = process.argv.slice(2);
const out = fs.mkdtempSync(path.join(os.tmpdir(), "gl-selftest-"));
const run = (name) => {
  spawnSync(process.execPath, [path.join(here, "..", "scripts", "guidelines_check.mjs"), "--url", pathToFileURL(path.join(here, "fixtures", "guidelines", `${name}.html`)).href, "--out", out, "--name", name, ...extra], { stdio: "ignore" });
  const file = path.join(out, `${name}.json`);
  if (!fs.existsSync(file)) throw new Error(`the check wrote no report for ${name}.html`);
  return JSON.parse(fs.readFileSync(file, "utf8")).rules;
};

const problems = [];
const bad = run("bad");
const expected = JSON.parse(fs.readFileSync(path.join(here, "fixtures", "guidelines", "expected-bad.json"), "utf8")).rules;
for (const rule of expected) {
  const status = bad[rule]?.status ?? "missing";
  if (status !== "fail" && status !== "warn") problems.push(`bad.html: ${rule} came back ${status}, so the check does not catch it`);
}
const good = run("good");
for (const [rule, r] of Object.entries(good)) {
  if (r.status === "fail" || r.status === "warn") problems.push(`good.html: ${rule} came back ${r.status} (false alarm): ${r.notes[0] ?? ""}`);
}
fs.rmSync(out, { recursive: true, force: true });
if (problems.length) {
  console.error(problems.join("\n"));
  process.exit(1);
}
console.log(`selftest passed: ${expected.length} planted failures caught on bad.html, no false alarm on good.html (${Object.keys(good).length} rules checked)`);

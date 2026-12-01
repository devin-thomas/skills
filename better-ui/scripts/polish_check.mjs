#!/usr/bin/env node
/**
 * Run the seven-question polish probe against a running page and save evidence.
 *
 *   node polish_check.mjs --url URL --out DIR [--name NAME] [--root SELECTOR]
 *        [--viewport 1280x800] [--dark] [--open SELECTOR]... [--click SELECTOR]...
 *        [--chrome PATH] [--strict]
 *
 * --open   click a trigger (menu, popover) and keep it open while probing, so
 *          the motion question can see the overlay. Repeatable.
 * --click  click something first (for example a fix toggle) without waiting for an overlay.
 * --strict exit 1 when any question fails (default: exit 1 only for page errors
 *          or horizontal overflow, so the tool can be used to measure a "before").
 * Writes DIR/NAME.json and DIR/NAME.png. Playwright must be resolvable from the cwd.
 */
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));

// Resolve Playwright from the caller's project first (this script lives in a skill folder
// with no node_modules), then from this folder.
async function loadChromium() {
  try {
    return createRequire(path.join(process.cwd(), "noop.js"))("playwright").chromium;
  } catch {
    return (await import("playwright")).chromium;
  }
}

function usage(msg) {
  if (msg) console.error(msg);
  console.error("Usage: node polish_check.mjs --url URL --out DIR [--name N] [--root SEL] [--viewport WxH] [--dark] [--open SEL]... [--click SEL]... [--chrome PATH] [--strict]");
  process.exit(2);
}

export function parseArgs(argv) {
  const a = { open: [], click: [], viewport: "1280x800", name: "probe", root: "body", dark: false, strict: false };
  for (let i = 0; i < argv.length; i += 1) {
    const t = argv[i];
    const next = () => {
      const v = argv[i + 1];
      if (v === undefined || v.startsWith("--")) usage(`Missing value for ${t}`);
      i += 1;
      return v;
    };
    if (t === "--url") a.url = next();
    else if (t === "--out") a.out = next();
    else if (t === "--name") a.name = next();
    else if (t === "--root") a.root = next();
    else if (t === "--viewport") a.viewport = next();
    else if (t === "--chrome") a.chrome = next();
    else if (t === "--open") a.open.push(next());
    else if (t === "--click") a.click.push(next());
    else if (t === "--dark") a.dark = true;
    else if (t === "--strict") a.strict = true;
    else usage(`Unknown argument: ${t}`);
  }
  if (!a.url || !a.out) usage("--url and --out are required");
  if (!/^\d{3,4}x\d{3,4}$/.test(a.viewport)) usage("--viewport must look like 1280x800");
  return a;
}

async function main() {
  const a = parseArgs(process.argv.slice(2));
  fs.mkdirSync(a.out, { recursive: true });
  const [w, h] = a.viewport.split("x").map(Number);
  const chromium = await loadChromium();
  const browser = await chromium.launch({ headless: true, executablePath: a.chrome });
  const page = await (await browser.newContext({ viewport: { width: w, height: h } })).newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(`console: ${m.text()}`);
  });
  await page.goto(a.url, { waitUntil: "networkidle" });
  if (a.dark) await page.evaluate(() => document.documentElement.classList.add("dark"));
  for (const sel of a.click) await page.click(sel);
  for (const sel of a.open) {
    await page.click(sel);
    await page.waitForTimeout(900);
  }
  // Inject the probe source: strip "export" so it becomes a plain function in page scope.
  const src = fs.readFileSync(path.join(here, "polish_probe.mjs"), "utf8").replace(/^export\s+function/m, "function");
  const result = await page.evaluate(`(() => { ${src}; return polishProbe(document.querySelector(${JSON.stringify(a.root)}) || document.body); })()`);
  await page.screenshot({ path: path.join(a.out, `${a.name}.png`), fullPage: true });
  fs.writeFileSync(path.join(a.out, `${a.name}.json`), JSON.stringify({ args: { ...a }, errors, result }, null, 2));
  await browser.close();

  let fails = 0;
  for (const q of result.questions) {
    if (q.status === "fail") fails += 1;
    console.log(`${q.status.toUpperCase().padEnd(10)} ${q.id.padEnd(8)} ${q.detail}`);
  }
  console.log(`layout: viewport ${result.layout.viewportWidth}px, root ${result.layout.rootWidth}px, horizontal overflow: ${result.layout.horizontalOverflow}`);
  if (errors.length) console.error(`page errors:\n${errors.join("\n")}`);
  if (errors.length || result.layout.horizontalOverflow || (a.strict && fails)) process.exit(1);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((e) => {
    console.error(e);
    process.exit(2);
  });
}

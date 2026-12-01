#!/usr/bin/env node
/**
 * Open a single-file artifact in headless Chrome the way claude.ai would constrain it, click through a plan,
 * and fail on anything a viewer would trip over.
 *
 *   node artifact_verify.mjs --file PAGE.html --out DIR [--plan PLAN.json] [--chrome PATH] [--video]
 *                            [--viewports 1280x800,390x844] [--max-content-width 1200] [--no-stub-storage]
 *
 * Run it from a directory where `playwright` is installed (it is resolved from the current directory, not from
 * this script's folder). Checks:
 *   - pageerror and console.error events (a blank page after a click is the usual symptom)
 *   - requests the artifact CSP would block: external images, external stylesheets (except Google Fonts), scripts
 *     from hosts other than cdnjs, unpkg, cdn.tailwindcss.com, code.jquery.com, jsdelivr /npm/, and any fetch/XHR/WebSocket
 *   - horizontal overflow at every viewport (default 1280x800 and 390x844)
 *   - uncapped content: at 1920x1080 any text, media, table or form element wider than --max-content-width
 *     (mark intentional full-bleed regions with data-fullbleed)
 * It installs a stand-in for claude.ai's window.storage (missing keys throw, as the real one does) unless
 * --no-stub-storage is given. It does not judge appearance: open the PNG files and look at them.
 */
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";

const require = createRequire(path.join(process.cwd(), "noop.js"));
let chromium;
try {
  ({ chromium } = require("playwright"));
} catch {
  console.error("playwright not found from " + process.cwd() + ": cd to a folder where `npm i playwright` was run");
  process.exit(2);
}

const SCRIPT_HOSTS = new Set(["cdnjs.cloudflare.com", "unpkg.com", "cdn.tailwindcss.com", "code.jquery.com"]);
const FONT_STYLE = "fonts.googleapis.com";
const FONT_FILES = "fonts.gstatic.com";

function usage(message) {
  if (message) console.error(message);
  console.error("Usage: node artifact_verify.mjs --file PAGE.html --out DIR [--plan PLAN.json] [--chrome PATH] [--video] [--viewports WxH,WxH] [--max-content-width N] [--no-stub-storage]");
  process.exit(2);
}

function parseArgs(argv) {
  const args = { video: false, stub: true };
  for (let i = 0; i < argv.length; i += 1) {
    const t = argv[i];
    const next = () => {
      const v = argv[i + 1];
      if (!v || v.startsWith("--")) usage(`Missing value for ${t}`);
      i += 1;
      return v;
    };
    if (t === "--file") args.file = next();
    else if (t === "--out") args.out = next();
    else if (t === "--plan") args.plan = next();
    else if (t === "--chrome") args.chrome = next();
    else if (t === "--viewports") args.viewports = next().split(",");
    else if (t === "--max-content-width") args.maxWidth = Number(next());
    else if (t === "--video") args.video = true;
    else if (t === "--no-stub-storage") args.stub = false;
    else usage(`Unknown argument: ${t}`);
  }
  if (!args.file || !args.out) usage();
  return args;
}

const STORAGE_STUB = () => {
  // Backed by sessionStorage of the verifier's own page so values survive a `reload` step, like the real store survives a reopen.
  // The artifact itself must never touch sessionStorage; only this stand-in does.
  const load = () => JSON.parse(window.sessionStorage.getItem("__stub_storage__") || "{}");
  const save = (d) => window.sessionStorage.setItem("__stub_storage__", JSON.stringify(d));
  const key = (k, shared) => `${shared ? "s" : "p"}:${k}`;
  window.storage = {
    async get(k, shared = false) {
      const d = load();
      if (!(key(k, shared) in d)) throw new Error("Key not found: " + k);
      return { key: k, value: d[key(k, shared)], shared };
    },
    async set(k, v, shared = false) {
      if (typeof v !== "string") throw new Error("Invalid payload content");
      const d = load();
      d[key(k, shared)] = v;
      save(d);
      return { key: k, value: v, shared };
    },
    async delete(k, shared = false) {
      const d = load();
      delete d[key(k, shared)];
      save(d);
      return { key: k, deleted: true, shared };
    },
    async list(prefix = "", shared = false) {
      const p = key(prefix, shared);
      return { keys: Object.keys(load()).filter((x) => x.startsWith(p)).map((x) => x.slice(2)), shared };
    },
  };
};

function allowed(url, type) {
  let u;
  try {
    u = new URL(url);
  } catch {
    return true;
  }
  if (u.protocol === "file:" || u.protocol === "data:" || u.protocol === "blob:" || u.protocol === "about:") return true;
  const host = u.hostname.toLowerCase();
  if (type === "script") return SCRIPT_HOSTS.has(host) || (host === "cdn.jsdelivr.net" && u.pathname.startsWith("/npm/"));
  if (type === "stylesheet") return host === FONT_STYLE;
  if (type === "font") return host === FONT_FILES || host === FONT_STYLE;
  return false;
}

const LAYOUT = (maxWidth) => {
  const out = { overflowX: document.documentElement.scrollWidth - window.innerWidth, wide: [] };
  const own = (el) => [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
  const media = new Set(["IMG", "SVG", "CANVAS", "VIDEO", "TABLE", "TEXTAREA", "INPUT", "BUTTON", "PRE"]);
  for (const el of document.body.querySelectorAll("*")) {
    if (["SCRIPT", "STYLE"].includes(el.tagName) || el.closest("svg") && el.tagName.toLowerCase() !== "svg") continue;
    if (el.closest("[data-fullbleed]")) continue;
    const cs = getComputedStyle(el);
    if (cs.display === "none" || cs.visibility === "hidden") continue;
    if (!(own(el) || media.has(el.tagName.toUpperCase()))) continue;
    const w = el.getBoundingClientRect().width;
    if (w > maxWidth) out.wide.push(`${el.tagName.toLowerCase()}${el.id ? "#" + el.id : ""}${el.className && typeof el.className === "string" ? "." + el.className.trim().split(/\s+/)[0] : ""} ${Math.round(w)}px`);
  }
  out.wide = out.wide.slice(0, 8);
  return out;
};

async function runStep(page, step, outDir, report) {
  const loc = () => page.locator(step.selector).first();
  switch (step.action) {
    case "click": await loc().click({ timeout: 8000 }); break;
    case "fill": await loc().fill(step.text, { timeout: 8000 }); break;
    case "press": await page.keyboard.press(step.key); break;
    case "hover": await loc().hover({ timeout: 8000 }); break;
    case "wait": await page.waitForTimeout(step.ms); break;
    case "reload": await page.reload({ waitUntil: "load" }); await page.waitForTimeout(250); break;
    case "scroll": await loc().scrollIntoViewIfNeeded({ timeout: 8000 }); break;
    case "screenshot": {
      const file = path.join(outDir, `${step.name}.png`);
      await page.screenshot({ path: file, fullPage: Boolean(step.fullPage) });
      report.screenshots.push(file);
      break;
    }
    case "expectText": {
      const text = await loc().innerText({ timeout: 8000 });
      if (!text.includes(step.text)) throw new Error(`expectText ${step.selector}: wanted "${step.text}", got "${text.slice(0, 80)}"`);
      break;
    }
    case "expectValueContains": {
      const v = await loc().inputValue({ timeout: 8000 });
      if (!v.includes(step.text)) throw new Error(`expectValueContains ${step.selector}: wanted "${step.text}", got "${v.slice(0, 80)}"`);
      break;
    }
    case "expectInViewport": {
      const box = await loc().evaluate((el) => { const r = el.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, h: window.innerHeight }; });
      if (box.top < -1 || box.bottom > box.h + 1) throw new Error(`expectInViewport ${step.selector}: top ${Math.round(box.top)}, bottom ${Math.round(box.bottom)}, viewport ${box.h}`);
      break;
    }
    case "expectCount": {
      const n = await page.locator(step.selector).count();
      if (n !== step.count) throw new Error(`expectCount ${step.selector}: wanted ${step.count}, got ${n}`);
      break;
    }
    default: throw new Error(`unknown action ${step.action}`);
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const plan = args.plan ? JSON.parse(fs.readFileSync(args.plan, "utf8")) : { steps: [] };
  const viewports = args.viewports || plan.viewports || ["1280x800", "390x844"];
  const maxWidth = args.maxWidth || plan.maxContentWidth || 1200;
  const stub = args.stub && plan.stubStorage !== false;
  fs.mkdirSync(args.out, { recursive: true });
  const url = pathToFileURL(path.resolve(args.file)).href;
  const stem = path.basename(args.file).replace(/\.[^.]+$/, "");
  const browser = await chromium.launch({
    executablePath: args.chrome || undefined,
    args: ["--no-sandbox"],
    headless: true,
  });
  const report = { file: args.file, viewports: [], screenshots: [], problems: [], blocked: [], steps: 0, video: null };
  const all = [...new Set([...viewports, "1920x1080"])];
  let first = true;
  for (const vp of all) {
    const [w, h] = vp.split("x").map(Number);
    const wideOnly = vp === "1920x1080" && !viewports.includes(vp);
    const context = await browser.newContext({
      viewport: { width: w, height: h },
      recordVideo: first && args.video ? { dir: path.join(args.out, "video"), size: { width: w, height: h } } : undefined,
    });
    if (stub) await context.addInitScript(STORAGE_STUB);
    await context.route("**/*", (route) => {
      const req = route.request();
      if (allowed(req.url(), req.resourceType())) return route.continue();
      report.blocked.push(`${req.resourceType()} ${req.url()}`);
      return route.abort();
    });
    const page = await context.newPage();
    const tag = `[${vp}]`;
    page.on("pageerror", (e) => report.problems.push(`${tag} pageerror: ${e.message}`));
    page.on("console", (m) => { if (m.type() === "error") report.problems.push(`${tag} console.error: ${m.text()}`); });
    await page.goto(url, { waitUntil: "load" });
    await page.waitForTimeout(250);
    const layout = await page.evaluate(LAYOUT, maxWidth);
    const entry = { viewport: vp, overflowX: layout.overflowX, wide: layout.wide };
    report.viewports.push(entry);
    if (layout.overflowX > 1) report.problems.push(`${tag} horizontal overflow of ${layout.overflowX}px`);
    if (wideOnly || w > maxWidth) {
      if (layout.wide.length) report.problems.push(`${tag} content wider than ${maxWidth}px: ${layout.wide.join("; ")}`);
    }
    const shot = path.join(args.out, `${stem}-${vp}-load.png`);
    await page.screenshot({ path: shot });
    report.screenshots.push(shot);
    if (first) {
      for (const step of plan.steps || []) {
        try {
          await runStep(page, step, args.out, report);
          report.steps += 1;
        } catch (e) {
          report.problems.push(`${tag} step ${report.steps} (${step.action} ${step.selector || step.name || ""}) failed: ${e.message.split("\n")[0]}`);
          break;
        }
      }
      await page.waitForTimeout(300);
      const after = await page.evaluate(LAYOUT, maxWidth);
      if (after.overflowX > 1) report.problems.push(`${tag} horizontal overflow after clicking: ${after.overflowX}px`);
    }
    await context.close();
    if (first && args.video) {
      const vids = fs.readdirSync(path.join(args.out, "video")).filter((f) => f.endsWith(".webm"));
      report.video = vids.length ? path.join(args.out, "video", vids[vids.length - 1]) : null;
    }
    first = false;
  }
  await browser.close();
  for (const b of report.blocked) report.problems.push(`CSP would block: ${b}`);
  fs.writeFileSync(path.join(args.out, `${stem}-report.json`), JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ ok: report.problems.length === 0, steps: report.steps, problems: report.problems, screenshots: report.screenshots.length, video: report.video }, null, 2));
  process.exit(report.problems.length ? 1 : 0);
}

main().catch((e) => { console.error(e); process.exit(2); });

#!/usr/bin/env node
/**
 * Checks a running page against the scriptable part of the web interface guidelines
 * (references/interface-guidelines.md). Headless, muted, no focus taken.
 *
 *   node guidelines_check.mjs --url URL --out DIR [--name NAME] [--chrome PATH] [--strict]
 *        [--click SELECTOR]... [--max-tabs N]
 *
 * Runs the page at desktop 1280x800 (light and dark) and phone 390x844 (touch).
 * Writes DIR/NAME.json and one screenshot per pass, prints one line per rule:
 *   fail   the rule is broken on this page (exit 1)
 *   warn   likely broken or a judgement call (exit 1 only with --strict)
 *   pass   checked and held
 *   n/a    nothing on the page the rule applies to
 * Rules that need a person (taste, copy, real devices) are listed in references/interface-guidelines.md as manual
 * and never reported here. A clean run means "nothing scriptable is broken", not "good".
 */
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(path.join(process.cwd(), "noop.js"));
function loadChromium() {
  for (const name of ["playwright", "playwright-core"]) {
    try {
      return require(name).chromium;
    } catch {
      // try the next
    }
  }
  console.error("Playwright not found: run from a folder whose node_modules has playwright or playwright-core.");
  process.exit(2);
}

function parseArgs(argv) {
  const args = { name: "guidelines", click: [], strict: false, maxTabs: 60 };
  for (let i = 0; i < argv.length; i += 1) {
    const t = argv[i];
    const next = () => {
      const v = argv[i + 1];
      if (v === undefined || v.startsWith("--")) throw new Error(`Missing value for ${t}`);
      i += 1;
      return v;
    };
    if (t === "--url") args.url = next();
    else if (t === "--out") args.out = next();
    else if (t === "--name") args.name = next();
    else if (t === "--chrome") args.chrome = next();
    else if (t === "--click") args.click.push(next());
    else if (t === "--max-tabs") args.maxTabs = Number(next());
    else if (t === "--strict") args.strict = true;
    else throw new Error(`Unknown argument: ${t}`);
  }
  if (!args.url || !args.out) throw new Error("Usage: --url URL --out DIR [--name NAME] [--chrome PATH] [--strict] [--click SELECTOR]... [--max-tabs N]");
  return args;
}

const results = new Map(); // rule -> { status, notes: [] }
const rank = { "n/a": 0, pass: 1, warn: 2, fail: 3 };
function record(rule, status, note) {
  const r = results.get(rule) ?? { status: "n/a", notes: [] };
  if (rank[status] > rank[r.status]) r.status = status;
  if (note && r.notes.length < 12) r.notes.push(note);
  results.set(rule, r);
}

// ---- checks that run inside the page ---------------------------------------------------
const PAGE = () => {
  const out = [];
  const add = (rule, status, note) => out.push([rule, status, note]);
  const visible = (el) => {
    if (!el || el.closest("[inert],[hidden],[aria-hidden='true']")) return false;
    const s = getComputedStyle(el);
    if (s.visibility === "hidden" || s.display === "none" || Number(s.opacity) === 0) return false;
    const b = el.getBoundingClientRect();
    return b.width > 0 && b.height > 0;
  };
  const describe = (el) => {
    const id = el.id ? `#${el.id}` : "";
    const cls = typeof el.className === "string" ? el.className.trim().split(/\s+/).slice(0, 2).join(".") : "";
    const text = (el.getAttribute("aria-label") || el.textContent || "").trim().replace(/\s+/g, " ").slice(0, 32);
    return `${el.tagName.toLowerCase()}${id}${cls ? "." + cls : ""}${text ? ` "${text}"` : ""}`;
  };
  const nameOf = (el) => {
    const label = el.getAttribute("aria-label")?.trim();
    if (label) return label;
    const by = el.getAttribute("aria-labelledby");
    if (by) return by.split(/\s+/).map((id) => document.getElementById(id)?.textContent ?? "").join(" ").trim();
    if (el.labels && el.labels.length) return [...el.labels].map((l) => l.textContent).join(" ").trim();
    if (el.matches("input,textarea,select")) return (el.getAttribute("title") ?? "").trim();
    // Names that come from inside: an image's alt, an SVG's title or aria-label, a labelled role=img.
    const alt = [...el.querySelectorAll("img[alt],svg title,svg[aria-label],[role=img][aria-label]")]
      .map((n) => n.getAttribute("alt") ?? n.getAttribute("aria-label") ?? n.textContent)
      .join(" ");
    return ((el.textContent ?? "").trim() || alt.trim() || (el.getAttribute("title") ?? "")).trim();
  };

  // respect-zoom
  const vp = document.querySelector('meta[name="viewport"]')?.getAttribute("content") ?? "";
  if (/user-scalable\s*=\s*(no|0)/i.test(vp)) add("respect-zoom", "fail", `viewport: ${vp}`);
  else if (/maximum-scale\s*=\s*(1(\.0+)?|0?\.\d+)\b/i.test(vp)) add("respect-zoom", "warn", `maximum-scale caps zoom on some browsers: ${vp}`);
  else add("respect-zoom", "pass");

  // accurate-page-titles
  add("accurate-page-titles", document.title.trim() ? "pass" : "fail", document.title.trim() ? `"${document.title.trim().slice(0, 60)}"` : "empty <title>");

  // headings-skip-link
  const heads = [...document.querySelectorAll("h1,h2,h3,h4,h5,h6")].filter(visible);
  const h1s = heads.filter((h) => h.tagName === "H1").length;
  if (heads.length) {
    let prev = 0;
    const skips = [];
    for (const h of heads) {
      const lvl = Number(h.tagName[1]);
      if (prev && lvl > prev + 1) skips.push(`h${prev} then h${lvl} "${h.textContent.trim().slice(0, 30)}"`);
      prev = lvl;
    }
    if (h1s !== 1) add("headings-skip-link", "warn", `${h1s} visible h1 elements`);
    skips.forEach((s) => add("headings-skip-link", "warn", `heading level skipped: ${s}`));
    if (h1s === 1 && !skips.length) add("headings-skip-link", "pass");
  }
  const firstLinks = [...document.querySelectorAll("a[href^='#']")].slice(0, 5);
  if (heads.length > 3 && !firstLinks.some((a) => /skip/i.test(a.textContent))) add("headings-skip-link", "warn", "no skip link among the first links");

  // never-transition-all
  const all = new Set();
  for (const el of document.querySelectorAll("body *")) {
    const s = getComputedStyle(el);
    if (s.transitionProperty.split(",").some((p) => p.trim() === "all") && s.transitionDuration.split(",").some((d) => parseFloat(d) > 0)) all.add(describe(el));
  }
  add("never-transition-all", all.size ? "fail" : "pass", all.size ? `${all.size} elements, e.g. ${[...all].slice(0, 4).join("; ")}` : null);

  // no-image-caused-cls
  const imgs = [...document.querySelectorAll("img")].filter(visible);
  const unsized = imgs.filter((img) => !(img.getAttribute("width") && img.getAttribute("height")) && getComputedStyle(img).aspectRatio === "auto");
  if (imgs.length) add("no-image-caused-cls", unsized.length ? "warn" : "pass", unsized.length ? `${unsized.length} images without width and height or aspect-ratio, e.g. ${unsized.slice(0, 3).map((i) => i.currentSrc.split("/").pop()).join(", ")}` : null);

  // labels-everywhere and icon-only-buttons-are-named
  const fields = [...document.querySelectorAll("input:not([type=hidden]),textarea,select")].filter(visible);
  const unlabeled = fields.filter((f) => !nameOf(f) && !(f.type === "submit" || f.type === "button") );
  if (fields.length) add("labels-everywhere", unlabeled.length ? "fail" : "pass", unlabeled.slice(0, 6).map(describe).join("; ") || null);
  const controls = [...document.querySelectorAll("button,[role=button],a[href],[role=link],[role=menuitem],[role=tab]")].filter(visible);
  const unnamed = controls.filter((c) => !nameOf(c));
  if (controls.length) add("icon-only-buttons-are-named", unnamed.length ? "fail" : "pass", unnamed.slice(0, 6).map(describe).join("; ") || null);

  // links-are-links: navigation built from something that is not a link
  const fakeLinks = [...document.querySelectorAll("[role=link]:not(a), a:not([href])")].filter(visible).filter((el) => !el.closest("[role=menu],[role=tablist]"));
  const navButtons = [...document.querySelectorAll("nav button, nav [onclick]:not(a):not(button)")].filter(visible).filter((b) => !b.getAttribute("aria-expanded") && !b.getAttribute("aria-haspopup") && !b.getAttribute("aria-controls"));
  if (fakeLinks.length || navButtons.length) add("links-are-links", "warn", [...fakeLinks, ...navButtons].slice(0, 6).map(describe).join("; "));
  else if (controls.length) add("links-are-links", "pass");

  // dont-block-paste
  const pasteBlocked = [];
  for (const f of fields.filter((f) => f.matches("input,textarea") && !f.readOnly && !f.disabled)) {
    const ev = new ClipboardEvent("paste", { bubbles: true, cancelable: true, clipboardData: new DataTransfer() });
    f.dispatchEvent(ev);
    if (ev.defaultPrevented) pasteBlocked.push(describe(f));
  }
  if (fields.length) add("dont-block-paste", pasteBlocked.length ? "fail" : "pass", pasteBlocked.slice(0, 6).join("; ") || null);

  // autocomplete-names, spellcheck-selectively, correct-types-input-modes
  const hint = (f) => `${f.name} ${f.id} ${f.getAttribute("aria-label") ?? ""} ${nameOf(f)}`.toLowerCase();
  const kinds = [
    [/e-?mail/, "email"],
    [/phone|tel\b|mobile/, "tel"],
    [/\b(username|user name|login)\b/, "username"],
    [/password/, "password"],
    [/\b(otp|one-time|verification code|2fa)\b/, "one-time-code"],
    [/(postal|zip) ?code|address|city|country|first name|last name|full name|\bname\b/, "address-or-name"],
  ];
  for (const f of fields.filter((f) => f.matches("input"))) {
    const k = kinds.find(([re]) => re.test(hint(f)))?.[1];
    if (!k) continue;
    if (!f.getAttribute("autocomplete")) add("autocomplete-names", "warn", `${describe(f)} looks like ${k} but has no autocomplete`);
    else add("autocomplete-names", "pass");
    if (["email", "username", "one-time-code"].includes(k) && f.spellcheck !== false && f.getAttribute("spellcheck") !== "false") add("spellcheck-selectively", "warn", `${describe(f)} (${k}) has spellcheck on`);
    if (k === "email" && f.type !== "email") add("correct-types-input-modes", "warn", `${describe(f)} looks like an e-mail field but is type=${f.type}`);
    if (k === "tel" && f.type !== "tel") add("correct-types-input-modes", "warn", `${describe(f)} looks like a phone field but is type=${f.type}`);
  }

  // dont-pre-disable-submit
  for (const form of document.querySelectorAll("form")) {
    const submit = form.querySelector("button[type=submit],input[type=submit],button:not([type])");
    if (submit && visible(submit) && submit.disabled) add("dont-pre-disable-submit", "warn", `${describe(submit)} is disabled before anything was submitted`);
  }

  // placeholders and the ellipsis character, straight quotes
  const dots = [];
  const quotes = [];
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const el = n.parentElement;
    if (!el || !visible(el) || el.closest("code,pre,kbd,samp,script,style,textarea,[contenteditable]")) continue;
    const t = n.textContent;
    if (/\w\.\.\.(\s|$)/.test(t)) dots.push(`"${t.trim().slice(0, 50)}"`);
    if (/(^|\s)"[^"\n]{2,}"|\b\w+'\w+\b/.test(t) && /["']/.test(t)) quotes.push(`"${t.trim().slice(0, 50)}"`);
  }
  for (const f of fields) if (/\.\.\.$/.test(f.getAttribute("placeholder") ?? "")) dots.push(`placeholder "${f.getAttribute("placeholder")}"`);
  add("use-the-ellipsis-character", dots.length ? "warn" : "pass", dots.slice(0, 6).join("; ") || null);
  add("typographic-quotes", quotes.length ? "warn" : "pass", quotes.slice(0, 6).join("; ") || null);

  // tabular-numbers-for-comparisons
  const cells = [...document.querySelectorAll("td, [role=cell], [role=gridcell]")].filter(visible).filter((c) => /\d/.test(c.textContent));
  const proportional = cells.filter((c) => !/tabular-nums/.test(getComputedStyle(c).fontVariantNumeric) && !/mono/i.test(getComputedStyle(c).fontFamily));
  if (cells.length) add("tabular-numbers-for-comparisons", proportional.length ? "warn" : "pass", proportional.length ? `${proportional.length} of ${cells.length} numeric cells use proportional figures` : null);

  // overscroll-behavior in dialogs
  for (const d of [...document.querySelectorAll("[role=dialog],dialog[open],[aria-modal=true]")].filter(visible)) {
    const scrollers = [d, ...d.querySelectorAll("*")].filter((e) => e.scrollHeight > e.clientHeight + 1 && /(auto|scroll)/.test(getComputedStyle(e).overflowY));
    for (const s of scrollers) add("overscroll-behavior", getComputedStyle(s).overscrollBehaviorY === "contain" || getComputedStyle(s).overscrollBehaviorY === "none" ? "pass" : "warn", `${describe(s)} scrolls inside a dialog without overscroll-behavior: contain`);
  }

  // redundant-status-cues: status-looking dots with no text
  const dotsOnly = [...document.querySelectorAll("[class*=status],[class*=dot],[class*=badge],[class*=indicator]")].filter(visible).filter((e) => e.getBoundingClientRect().width <= 14 && !nameOf(e) && !e.closest("button,a")?.textContent.trim());
  if (dotsOnly.length) add("redundant-status-cues", "warn", `${dotsOnly.length} small status marks with no text or name, e.g. ${dotsOnly.slice(0, 3).map(describe).join("; ")}`);

  // interaction targets
  const small = [];
  for (const c of controls.concat(fields)) {
    if (c.matches("a[href]") && c.closest("p,li,td") && getComputedStyle(c).display === "inline") continue; // inline text links are exempt
    const b = c.getBoundingClientRect();
    if (b.right < 0 || b.bottom < 0 || b.left > innerWidth + scrollX || b.top > document.documentElement.scrollHeight) continue; // parked off-screen (a skip link until focused)
    if (b.width < 24 || b.height < 24) small.push(`${describe(c)} ${Math.round(b.width)}x${Math.round(b.height)}`);
  }
  if (controls.length) add("match-visual-hit-targets", small.length ? "warn" : "pass", small.length ? `${small.length} targets under 24 px, e.g. ${small.slice(0, 5).join("; ")}` : null);

  const metaScheme = document.querySelector('meta[name="color-scheme"]')?.getAttribute("content") ?? "";
  return { checks: out, overflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth, colorScheme: `${getComputedStyle(document.documentElement).colorScheme} ${metaScheme}`.trim(), bg: getComputedStyle(document.body).backgroundColor, themeColor: document.querySelector('meta[name="theme-color"]')?.getAttribute("content") ?? null };
};

// ---- focus walk: every Tab stop changes appearance and is not covered ---------------------
const FOCUS_STEP = () => {
  const el = document.activeElement;
  if (!el || el === document.body) return null;
  const sig = (e) => {
    const s = getComputedStyle(e);
    return [s.outlineStyle, s.outlineWidth, s.outlineColor, s.boxShadow, s.backgroundColor, s.borderColor, s.color, s.textDecorationLine].join("|");
  };
  const now = sig(el);
  el.setAttribute("data-gl-focus-probe", "1");
  const id = el.id ? `#${el.id}` : "";
  const text = (el.getAttribute("aria-label") || el.textContent || "").trim().replace(/\s+/g, " ").slice(0, 30);
  const b = el.getBoundingClientRect();
  const cx = Math.min(innerWidth - 1, Math.max(0, b.left + b.width / 2));
  const cy = Math.min(innerHeight - 1, Math.max(0, b.top + b.height / 2));
  const top = document.elementFromPoint(cx, cy);
  const covered = top && top !== el && !el.contains(top) && !top.contains(el) && (() => {
    for (let n = top; n; n = n.parentElement) if (/fixed|sticky/.test(getComputedStyle(n).position)) return true;
    return false;
  })();
  return { name: `${el.tagName.toLowerCase()}${id}${text ? ` "${text}"` : ""}`, focused: now, covered: Boolean(covered) };
};
const BLURRED_SIG = () => {
  const el = document.querySelector("[data-gl-focus-probe]");
  if (!el) return null;
  el.removeAttribute("data-gl-focus-probe");
  const s = getComputedStyle(el);
  return [s.outlineStyle, s.outlineWidth, s.outlineColor, s.boxShadow, s.backgroundColor, s.borderColor, s.color, s.textDecorationLine].join("|");
};

async function focusWalk(page, maxTabs) {
  await page.mouse.move(0, 0);
  await page.evaluate(() => document.activeElement?.blur?.());
  const seen = new Set();
  let stops = 0;
  for (let i = 0; i < maxTabs; i += 1) {
    await page.keyboard.press("Tab");
    const step = await page.evaluate(FOCUS_STEP);
    if (!step) continue;
    if (seen.has(step.name)) break;
    seen.add(step.name);
    stops += 1;
    // Compare with the same element blurred: focus-visible must change something.
    const handle = await page.evaluateHandle(() => document.querySelector("[data-gl-focus-probe]"));
    await page.evaluate((el) => el.blur(), handle);
    const blurred = await page.evaluate(BLURRED_SIG);
    await page.evaluate((el) => el.focus({ focusVisible: true }), handle).catch(() => {});
    if (blurred === step.focused) record("clear-focus", "fail", `no visible change on focus: ${step.name}`);
    if (step.covered) record("clear-focus", "fail", `focused element covered by a fixed or sticky layer: ${step.name}`);
  }
  if (stops) record("clear-focus", "pass", null);
  record("keyboard-works-everywhere", stops ? "pass" : "fail", stops ? `${stops} Tab stops` : "Tab reached nothing");
}

// ---- reduced motion -------------------------------------------------------------------------
const MOTION = () =>
  document
    .getAnimations()
    .filter((a) => a.playState === "running")
    .map((a) => {
      const frames = a.effect?.getKeyframes?.() ?? [];
      const moves = frames.some((f) => f.transform && f.transform !== "none");
      return { name: a.animationName ?? a.transitionProperty ?? "animation", moves, target: a.effect?.target?.tagName?.toLowerCase() ?? "?" };
    });

async function run() {
  const args = parseArgs(process.argv.slice(2));
  fs.mkdirSync(args.out, { recursive: true });
  const chromium = loadChromium();
  const browser = await chromium.launch(args.chrome ? { executablePath: args.chrome, headless: true, args: ["--mute-audio"] } : { channel: process.env.GL_CHANNEL || undefined, headless: true, args: ["--mute-audio"] });
  const errors = [];
  const passes = [
    { label: "desktop-light", viewport: { width: 1280, height: 800 }, colorScheme: "light" },
    { label: "desktop-dark", viewport: { width: 1280, height: 800 }, colorScheme: "dark" },
    { label: "phone", viewport: { width: 390, height: 844 }, colorScheme: "light", isMobile: true, hasTouch: true, deviceScaleFactor: 3 },
  ];
  const report = { url: args.url, at: new Date().toISOString(), passes: {} };
  for (const p of passes) {
    const context = await browser.newContext({ viewport: p.viewport, colorScheme: p.colorScheme, isMobile: p.isMobile, hasTouch: p.hasTouch, deviceScaleFactor: p.deviceScaleFactor ?? 1, reducedMotion: "no-preference" });
    const page = await context.newPage();
    page.on("pageerror", (e) => errors.push(`${p.label}: ${String(e).split("\n")[0]}`));
    page.on("console", (m) => m.type() === "error" && errors.push(`${p.label}: console: ${m.text().slice(0, 160)}`));
    await page.goto(args.url, { waitUntil: "networkidle", timeout: 60_000 }).catch(async () => page.goto(args.url, { waitUntil: "load", timeout: 60_000 }));
    for (const sel of args.click) await page.locator(sel).first().click().catch((e) => errors.push(`${p.label}: --click ${sel}: ${String(e).split("\n")[0]}`));
    await page.waitForTimeout(400);
    const r = await page.evaluate(PAGE);
    report.passes[p.label] = { overflowX: r.overflowX, colorScheme: r.colorScheme, bg: r.bg, themeColor: r.themeColor };
    for (const [rule, status, note] of r.checks) record(rule, status, note ? `${p.label}: ${note}` : null);

    // responsive-coverage: no sideways scroll at either width
    record("responsive-coverage", r.overflowX > 1 ? "fail" : "pass", r.overflowX > 1 ? `${p.label}: page scrolls sideways by ${r.overflowX}px` : null);

    if (p.label === "desktop-dark") {
      // set-the-appropriate-color-scheme: a dark page tells the browser it is dark
      const lum = (() => {
        const m = r.bg.match(/\d+(\.\d+)?/g);
        return m ? (0.2126 * m[0] + 0.7152 * m[1] + 0.0722 * m[2]) / 255 : 1;
      })();
      if (lum < 0.4) record("set-the-appropriate-color-scheme", /dark/.test(r.colorScheme) ? "pass" : "fail", /dark/.test(r.colorScheme) ? null : `dark background ${r.bg} but color-scheme "${r.colorScheme}"`);
    }
    if (p.label === "desktop-light") {
      record("browser-ui-matches-your-background", r.themeColor ? "pass" : "warn", r.themeColor ? null : "no <meta name=theme-color>");
      await focusWalk(page, args.maxTabs);
    }
    if (p.label === "phone") {
      // mobile-input-size: 16 px or more, unless zoom is capped (which respect-zoom reports)
      const tiny = await page.evaluate(() => [...document.querySelectorAll("input:not([type=hidden]):not([type=checkbox]):not([type=radio]),textarea,select")].filter((f) => f.getBoundingClientRect().width > 0 && parseFloat(getComputedStyle(f).fontSize) < 16).map((f) => `${f.tagName.toLowerCase()}${f.id ? "#" + f.id : ""} ${getComputedStyle(f).fontSize}`));
      const anyField = await page.evaluate(() => document.querySelectorAll("input:not([type=hidden]),textarea,select").length);
      if (anyField) record("mobile-input-size", tiny.length ? "fail" : "pass", tiny.length ? `phone: ${tiny.slice(0, 5).join("; ")}` : null);
    }
    await page.screenshot({ path: path.join(args.out, `${args.name}-${p.label}.png`), fullPage: false });
    await context.close();
  }

  // honor-prefers-reduced-motion: nothing moves by transform with reduce requested
  {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: "reduce" });
    const page = await context.newPage();
    await page.goto(args.url, { waitUntil: "load", timeout: 60_000 });
    await page.waitForTimeout(300);
    const before = await page.evaluate(MOTION);
    const all = await page.evaluate(MOTION);
    const moving = [...before, ...all].filter((a) => a.moves);
    const anyMotion = (await page.evaluate(() => document.getAnimations().length)) > 0;
    record("honor-prefers-reduced-motion", moving.length ? "fail" : anyMotion ? "pass" : "n/a", moving.length ? `${moving.length} transform animations still run with reduced motion, e.g. ${moving.slice(0, 3).map((m) => `${m.name} on ${m.target}`).join("; ")}` : null);
    await context.close();
  }

  await browser.close();
  record("no-page-errors", errors.length ? "fail" : "pass", errors.slice(0, 8).join(" | ") || null);

  const rows = [...results.entries()].sort((a, b) => rank[b[1].status] - rank[a[1].status] || a[0].localeCompare(b[0]));
  report.rules = Object.fromEntries(rows);
  fs.writeFileSync(path.join(args.out, `${args.name}.json`), JSON.stringify(report, null, 2));
  for (const [rule, r] of rows) console.log(`${r.status.padEnd(4)} ${rule}${r.notes.length && r.status !== "pass" ? `: ${r.notes[0]}` : ""}`);
  const fails = rows.filter(([, r]) => r.status === "fail").length;
  const warns = rows.filter(([, r]) => r.status === "warn").length;
  console.log(`\n${fails} fail, ${warns} warn, ${rows.filter(([, r]) => r.status === "pass").length} pass; full notes in ${path.join(args.out, `${args.name}.json`)}`);
  process.exit(fails || (args.strict && warns) ? 1 : 0);
}

run().catch((e) => {
  console.error(e?.stack ?? e);
  process.exit(2);
});

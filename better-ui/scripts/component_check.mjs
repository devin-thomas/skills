#!/usr/bin/env node
/**
 * Checks the scriptable component rules (references/component-patterns.md) on whatever state a running page is in.
 * Headless, muted, no focus taken. Same shape as scripts/guidelines_check.mjs.
 *
 *   node component_check.mjs --url URL --out DIR [--name NAME] [--chrome PATH] [--strict]
 *        [--click SELECTOR]... [--open SELECTOR]...
 *
 * The page is loaded at desktop 1280x800 (light). Each --click is applied in order after load.
 * Each --open SELECTOR is a trigger: the page is reloaded fresh, the --click list is applied, the
 * trigger is clicked, and the dialog that appears is checked (named, focus inside and trapped,
 * Escape closes it, focus returns to the trigger). With no --open only the state on screen is read.
 * Writes DIR/NAME.json and one screenshot per state, prints one line per rule:
 *   fail   the rule is broken on this page (exit 1)
 *   warn   likely broken or a judgement call (exit 1 only with --strict)
 *   pass   checked and held
 *   n/a    nothing on the page the rule applies to
 * A clean run means "nothing scriptable is broken", not "good". Rules that need a person are
 * listed as manual in references/component-patterns.md and are never reported here. Generic rules (labels, zoom, focus
 * rings, motion) live in scripts/guidelines_check.mjs.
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
  const args = { name: "components", click: [], open: [], strict: false };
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
    else if (t === "--open") args.open.push(next());
    else if (t === "--strict") args.strict = true;
    else throw new Error(`Unknown argument: ${t}`);
  }
  if (!args.url || !args.out) throw new Error("Usage: --url URL --out DIR [--name NAME] [--chrome PATH] [--strict] [--click SELECTOR]... [--open SELECTOR]...");
  return args;
}

const RULES = [
  "check-setup",
  "tabs-count",
  "icon-only-buttons-named",
  "button-label-matches-text",
  "progress-value",
  "loading-aria-busy",
  "toast-live-region",
  "dialog-named",
  "dialog-focus-trap",
  "alertdialog-initial-focus",
  "dialog-escape-closes",
  "dialog-focus-return",
  "type-to-confirm-translate",
  "copy-error-tone",
  "copy-successfully",
  "copy-please-validation",
  "table-unknown-values",
  "select-combobox-candidate",
];

const results = new Map(); // rule -> { status, notes: [] }
const rank = { "n/a": 0, pass: 1, warn: 2, fail: 3 };
for (const r of RULES) results.set(r, { status: "n/a", notes: [] });
function record(rule, status, note) {
  const r = results.get(rule) ?? { status: "n/a", notes: [] };
  if (rank[status] > rank[r.status]) r.status = status;
  if (note && r.notes.length < 12) r.notes.push(note);
  results.set(rule, r);
}

// ---- helpers injected into every page before its own scripts run ------------------------------
const HELPERS = () => {
  const shown = (el) => {
    if (!el) return false;
    const s = getComputedStyle(el);
    if (s.visibility === "hidden" || s.display === "none" || Number(s.opacity) === 0) return false;
    const b = el.getBoundingClientRect();
    return b.width > 0 && b.height > 0;
  };
  const visible = (el) => shown(el) && !el.closest("[inert],[hidden],[aria-hidden='true']");
  const describe = (el) => {
    const id = el.id ? `#${el.id}` : "";
    const cls = typeof el.className === "string" ? el.className.trim().split(/\s+/).filter(Boolean).slice(0, 2).join(".") : "";
    const text = (el.getAttribute("aria-label") || el.textContent || "").trim().replace(/\s+/g, " ").slice(0, 32);
    return `${el.tagName.toLowerCase()}${id}${cls ? "." + cls : ""}${text ? ` "${text}"` : ""}`;
  };
  const byIds = (value) =>
    (value || "")
      .split(/\s+/)
      .filter(Boolean)
      .map((id) => document.getElementById(id)?.textContent ?? "")
      .join(" ")
      .replace(/\s+/g, " ")
      .trim();
  const nameOf = (el) => {
    const label = el.getAttribute("aria-label")?.trim();
    if (label) return label;
    const by = byIds(el.getAttribute("aria-labelledby"));
    if (by) return by;
    if (el.labels && el.labels.length) return [...el.labels].map((l) => l.textContent).join(" ").trim();
    const alt = [...el.querySelectorAll("img[alt],svg title,svg[aria-label],[role=img][aria-label]")]
      .map((n) => n.getAttribute("alt") ?? n.getAttribute("aria-label") ?? n.textContent)
      .join(" ");
    return ((el.textContent ?? "").trim() || alt.trim() || (el.getAttribute("title") ?? "")).trim();
  };
  window.__cp = { shown, visible, describe, byIds, nameOf };
};

const DIALOG_SELECTOR = "[role=dialog],[role=alertdialog],dialog[open],[aria-modal=true]";

// Marks the top-most visible dialog with data-cp-dialog; true when there is one.
const TAG_DIALOG = (selector) => {
  const { visible } = window.__cp;
  document.querySelectorAll("[data-cp-dialog]").forEach((e) => e.removeAttribute("data-cp-dialog"));
  const open = [...document.querySelectorAll(selector)].filter(visible);
  if (!open.length) return false;
  open[open.length - 1].setAttribute("data-cp-dialog", "1");
  return true;
};

// ---- checks that read the page as it is -------------------------------------------------------
const PAGE = (dialogSelector) => {
  const { shown, visible, describe, byIds, nameOf } = window.__cp;
  const out = [];
  const add = (rule, status, note) => out.push([rule, status, note]);

  // tabs-count: at most 7 tabs in a row on desktop
  for (const tl of document.querySelectorAll("[role=tablist]")) {
    const tabs = [...tl.querySelectorAll("[role=tab]")].filter(visible);
    if (!tabs.length) continue;
    if (tabs.length > 7) add("tabs-count", "warn", `${describe(tl)} has ${tabs.length} tabs; the cap is 7 on desktop (4 on a phone), move the rest into a menu`);
    else add("tabs-count", "pass");
  }

  // icon-only-buttons-named and button-label-matches-text
  const buttons = [...document.querySelectorAll("button,[role=button]")].filter(visible);
  for (const b of buttons) {
    const text = (b.textContent ?? "").replace(/\s+/g, " ").trim();
    const aria = (b.getAttribute("aria-label") ?? "").trim() || byIds(b.getAttribute("aria-labelledby"));
    if (!text) {
      if (!nameOf(b)) add("icon-only-buttons-named", "fail", `${describe(b)} has no accessible name`);
      else if (!aria) add("icon-only-buttons-named", "warn", `${describe(b)} is named only by a title, alt or svg title; give it an aria-label that names the action and its target`);
      else add("icon-only-buttons-named", "pass");
    } else {
      const label = (b.getAttribute("aria-label") ?? "").trim();
      if (label && !label.toLowerCase().includes(text.toLowerCase())) add("button-label-matches-text", "warn", `${describe(b)} has aria-label "${label}" that does not contain its visible text, so speech and the screen disagree`);
      else add("button-label-matches-text", "pass");
    }
  }

  // progress-value: determinate bars carry now, a real max and a name
  for (const el of document.querySelectorAll("[role=progressbar],[role=meter],progress,meter")) {
    if (!visible(el)) continue;
    const problems = [];
    if (!nameOf(el)) problems.push("no accessible name");
    if (el.matches("[role=progressbar],[role=meter]") && !el.matches("progress,meter")) {
      const now = el.getAttribute("aria-valuenow");
      const max = el.getAttribute("aria-valuemax");
      if (now !== null && now !== "") {
        if (max === null || max === "") problems.push("aria-valuenow without aria-valuemax (pass the real total)");
        else if (Number(now) > Number(max)) problems.push(`aria-valuenow ${now} is above aria-valuemax ${max}`);
      }
    }
    add("progress-value", problems.length ? "fail" : "pass", problems.length ? `${describe(el)}: ${problems.join("; ")}` : null);
  }

  // loading-aria-busy: skeletons and spinners sit in an aria-busy region
  const indicators = [...document.querySelectorAll("[class*=skeleton i],[class*=spinner i],[data-skeleton],[data-spinner]")].filter(shown);
  if (indicators.length) {
    const idle = indicators.filter((e) => !e.closest("[aria-busy='true']"));
    add("loading-aria-busy", idle.length ? "warn" : "pass", idle.length ? `${idle.length} of ${indicators.length} loading indicators are outside an aria-busy="true" region, e.g. ${idle.slice(0, 3).map(describe).join("; ")}` : null);
  }

  // toast-live-region: a toast is announced, so it sits in a live region or is one
  const toasts = [...document.querySelectorAll("[class*=toast i],[data-sonner-toast],[data-toast]")].filter(shown);
  for (const t of toasts.filter((x) => !toasts.some((o) => o !== x && x.contains(o)))) {
    const live = t.closest("[aria-live=polite],[aria-live=assertive],[role=status],[role=alert],[role=log]");
    add("toast-live-region", live ? "pass" : "fail", live ? null : `${describe(t)} is not inside an aria-live, role=status or role=alert region, so it is never announced`);
  }

  // dialog-named and alertdialog-initial-focus (the state as it is on screen, before any key press)
  // A class marks the button itself as destructive (bg-destructive, text-destructive, btn-danger). Two kinds
  // of class only mention the word: ones behind a variant prefix (aria-invalid:border-destructive,
  // focus-visible:ring-destructive/20, dark:aria-invalid:ring-destructive/40), which style another state, and
  // border, ring and outline colours, which shadcn/ui puts on every control for its invalid state.
  const destructiveClass = (cls) =>
    String(cls ?? "")
      .split(/\s+/)
      .some((c) => c && !c.includes(":") && !/^(border|ring|outline)(-[xytrbl])?-(error|danger|destructive)\b/i.test(c) && /(error|danger|destructive)/i.test(c));
  const destructive = (b) =>
    /^(delete|remove|revoke|disconnect|rotate|disable|discard|erase|destroy|terminate)\b/i.test(nameOf(b)) ||
    destructiveClass(b.getAttribute("class")) ||
    /(error|danger|destructive)/i.test(`${b.getAttribute("variant") ?? ""} ${b.getAttribute("data-variant") ?? ""} ${b.getAttribute("data-type") ?? ""}`);
  for (const d of [...document.querySelectorAll(dialogSelector)].filter(visible)) {
    const named = (d.getAttribute("aria-label") ?? "").trim() || byIds(d.getAttribute("aria-labelledby"));
    add("dialog-named", named ? "pass" : "fail", named ? null : `${describe(d)} has no aria-label and no aria-labelledby that resolves to text`);
    const active = document.activeElement;
    if (d.contains(active) && active.matches("button,[role=button]")) {
      add("alertdialog-initial-focus", destructive(active) ? "fail" : "pass", destructive(active) ? `${describe(d)} opens with focus on the destructive action ${describe(active)}; focus Cancel, or the confirmation input` : null);
    }
  }

  // type-to-confirm-translate: the phrase the person must type is shielded from translation
  const confirmRe = /to confirm,?\s+type|\btype\b[^.]{0,80}\bto confirm/i;
  for (const f of [...document.querySelectorAll("input")].filter(visible)) {
    if (!/^(text|search|)$/i.test(f.getAttribute("type") ?? "")) continue;
    const context = [nameOf(f), f.closest("label")?.textContent ?? "", f.parentElement?.textContent ?? "", f.getAttribute("placeholder") ?? ""].join(" ");
    if (!confirmRe.test(context)) continue;
    if (f.translate !== false) add("type-to-confirm-translate", "fail", `${describe(f)} is a type-to-confirm field without translate="no"; browser translation can change the phrase`);
    else if (f.spellcheck !== false || (f.getAttribute("autocomplete") ?? "") !== "off") add("type-to-confirm-translate", "warn", `${describe(f)} has translate="no" but spellcheck or autocomplete is still on`);
    else add("type-to-confirm-translate", "pass");
  }

  // copy checks on visible text
  const skip = "code,pre,kbd,samp,script,style,noscript,textarea,[contenteditable],[translate=no]";
  const tone = [];
  const toneWarn = [];
  const success = [];
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const el = n.parentElement;
    if (!el || !shown(el) || el.closest(skip)) continue;
    const t = n.textContent.replace(/\s+/g, " ").trim();
    if (!t) continue;
    if (/\b(oops|unfortunately|something went wrong)\b|\bwe(?:'|’)re sorry\b/i.test(t)) tone.push(`"${t.slice(0, 60)}"`);
    if (/\bunable to\b/i.test(t)) toneWarn.push(`"${t.slice(0, 60)}"`);
    if (/\bsuccessfully\b/i.test(t)) success.push(`"${t.slice(0, 60)}"`);
  }
  if (tone.length) add("copy-error-tone", "fail", `apologetic or vague copy: ${tone.slice(0, 4).join("; ")}`);
  else if (toneWarn.length) add("copy-error-tone", "warn", `"Unable to" reads stiff; write "Couldn't" or "Can't": ${toneWarn.slice(0, 4).join("; ")}`);
  else add("copy-error-tone", "pass");
  add("copy-successfully", success.length ? "warn" : "pass", success.length ? `"successfully" adds nothing: ${success.slice(0, 4).join("; ")}` : null);

  // copy-please-validation: validation and helper text does not say "please"
  const validation = new Set(document.querySelectorAll("[role=alert],[aria-live=assertive],[class*=error i],[class*=invalid i],[class*=validation i],[class*=helper i],[data-error]"));
  for (const f of document.querySelectorAll("input,textarea,select")) {
    for (const id of (f.getAttribute("aria-describedby") ?? "").split(/\s+/).filter(Boolean)) {
      const el = document.getElementById(id);
      if (el) validation.add(el);
    }
  }
  const polite = [...validation].filter(shown).filter((e) => /\bplease\b/i.test(e.textContent ?? ""));
  if (validation.size) add("copy-please-validation", polite.length ? "warn" : "pass", polite.length ? `validation or helper text says "please": ${polite.slice(0, 3).map(describe).join("; ")}` : null);

  // table-unknown-values: an unknown cell is an em dash, never N/A, null or empty text
  const cells = [...document.querySelectorAll("td,[role=cell],[role=gridcell]")].filter(shown);
  if (cells.length) {
    const broken = [];
    const soft = [];
    for (const c of cells) {
      const t = (c.textContent ?? "").trim();
      if (/^(null|undefined|nan)$/i.test(t)) broken.push(`"${t}"`);
      else if (/^(n\/a|-)$/i.test(t)) soft.push(`"${t}"`);
    }
    if (broken.length) add("table-unknown-values", "fail", `cells showing a code value: ${broken.slice(0, 4).join(", ")}`);
    else if (soft.length) add("table-unknown-values", "warn", `unknown values written as ${soft.slice(0, 4).join(", ")}; use an em dash`);
    else add("table-unknown-values", "pass");
  }

  // select-combobox-candidate: a long flat select is a combobox
  for (const s of [...document.querySelectorAll("select:not([multiple])")].filter(shown)) {
    const count = s.options.length;
    const grouped = s.querySelectorAll("optgroup").length > 0;
    if (count > 40) add("select-combobox-candidate", "warn", `${describe(s)} has ${count} options; filter-as-you-type (a combobox) fits better`);
    else if (count > 10 && !grouped) add("select-combobox-candidate", "warn", `${describe(s)} has ${count} flat options; group them with optgroup or use a combobox`);
    else add("select-combobox-candidate", "pass");
  }

  return out;
};

// ---- key presses against the dialog that --open produced -------------------------------------
async function dialogInteractions(page, trigger, openSel) {
  const info = await page.evaluate(() => {
    const { visible } = window.__cp;
    const d = document.querySelector("[data-cp-dialog]");
    let native = false;
    try {
      native = d.tagName === "DIALOG" && d.matches(":modal");
    } catch {
      native = false;
    }
    const focusable = [...d.querySelectorAll("a[href],button,input:not([type=hidden]),select,textarea,[tabindex]")].filter((e) => !e.disabled && e.getAttribute("tabindex") !== "-1" && visible(e));
    return { native, n: focusable.length, inside: d.contains(document.activeElement) };
  });

  // focus is inside on open and stays inside while tabbing (a native modal dialog does this itself)
  if (!info.native) {
    let leaked = info.inside ? null : "focus was not inside the dialog when it opened";
    for (let i = 0; i < Math.min(info.n + 2, 12) && !leaked; i += 1) {
      await page.keyboard.press("Tab");
      // Focus-trap libraries (Base UI, Floating UI) wrap focus from an off-dialog guard element on the
      // next animation frame; read focus after it has settled, as a person would perceive it.
      await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
      const inside = await page.evaluate(() => {
        const d = document.querySelector("[data-cp-dialog]");
        return Boolean(d) && d.contains(document.activeElement);
      });
      if (!inside) leaked = `Tab ${i + 1} moved focus out of the dialog`;
    }
    record("dialog-focus-trap", leaked ? "fail" : "pass", leaked ? `${openSel}: ${leaked}` : null);
  }

  // Escape closes it, and focus goes back to the trigger
  await page.keyboard.press("Escape");
  await page.waitForTimeout(350);
  const after = await page.evaluate((t) => {
    const { visible, describe } = window.__cp;
    const d = document.querySelector("[data-cp-dialog]");
    const active = document.activeElement;
    return { open: Boolean(d) && d.isConnected && visible(d), onTrigger: active === t, active: active && active !== document.body ? describe(active) : "the page body" };
  }, trigger);
  if (after.open) {
    record("dialog-escape-closes", "fail", `${openSel}: the dialog stayed open after Escape`);
    return;
  }
  record("dialog-escape-closes", "pass");
  record("dialog-focus-return", after.onTrigger ? "pass" : "fail", after.onTrigger ? null : `${openSel}: after closing, focus is on ${after.active} instead of the trigger`);
}

async function runState(browser, args, label, openSel, errors, report) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, colorScheme: "light", reducedMotion: "no-preference" });
  await context.addInitScript(HELPERS);
  const page = await context.newPage();
  page.on("pageerror", (e) => errors.push(`${label}: ${String(e).split("\n")[0]}`));
  await page.goto(args.url, { waitUntil: "networkidle", timeout: 60_000 }).catch(async () => page.goto(args.url, { waitUntil: "load", timeout: 60_000 }));
  for (const sel of args.click) {
    await page.locator(sel).first().click({ timeout: 5000 }).catch((e) => record("check-setup", "fail", `${label}: --click ${sel}: ${String(e).split("\n")[0]}`));
  }
  let trigger = null;
  let opened = false;
  if (openSel) {
    const loc = page.locator(openSel).first();
    if (!(await loc.count())) {
      record("check-setup", "fail", `--open ${openSel}: no element matches`);
      await context.close();
      return;
    }
    trigger = await loc.elementHandle();
    await loc.click({ timeout: 5000 }).catch((e) => record("check-setup", "fail", `--open ${openSel}: ${String(e).split("\n")[0]}`));
    await page.waitForTimeout(400);
    opened = await page.evaluate(TAG_DIALOG, DIALOG_SELECTOR);
    if (!opened) record("check-setup", "warn", `--open ${openSel}: no dialog appeared after the click`);
  } else {
    await page.waitForTimeout(300);
  }
  const checks = await page.evaluate(PAGE, DIALOG_SELECTOR);
  for (const [rule, status, note] of checks) record(rule, status, note ? `${label}: ${note}` : null);
  report.states[label] = { checks: checks.length, opened };
  await page.screenshot({ path: path.join(args.out, `${args.name}-${label}.png`), fullPage: false });
  if (openSel && opened) await dialogInteractions(page, trigger, openSel);
  await context.close();
}

async function run() {
  const args = parseArgs(process.argv.slice(2));
  fs.mkdirSync(args.out, { recursive: true });
  const chromium = loadChromium();
  const browser = await chromium.launch(args.chrome ? { executablePath: args.chrome, headless: true, args: ["--mute-audio"] } : { channel: process.env.CP_CHANNEL || process.env.GL_CHANNEL || undefined, headless: true, args: ["--mute-audio"] });
  const errors = [];
  const report = { url: args.url, at: new Date().toISOString(), states: {} };
  record("check-setup", "pass");
  await runState(browser, args, "base", null, errors, report);
  for (let i = 0; i < args.open.length; i += 1) await runState(browser, args, `open-${i + 1}`, args.open[i], errors, report);
  await browser.close();
  if (errors.length) record("check-setup", "warn", `page errors: ${errors.slice(0, 4).join(" | ")}`);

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

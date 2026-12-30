#!/usr/bin/env node
/**
 * Blocked-resource pass for Surface Sweep.
 *
 * Loads each surface twice, normally and with requests blocked the way content
 * blockers block them, then compares visible text, headline, primary action and
 * forms. Two blocking modes:
 *   - "extension": the real uBlock Origin Lite in a persistent Playwright Chromium
 *     context, after a preflight proves it blocks a known tracker request.
 *   - "patterns": route-abort URLs matching BLOCK_RULES with reason "blockedbyclient".
 * If the extension cannot load or fails its preflight, the run falls back to
 * patterns and records why.
 *
 * Library use: import BLOCK_RULES, blockedRule, routeLikeBlockers, snapshotSurface,
 * compareBlockedRun into an existing harness.
 * CLI: node blocked-resources.mjs <url...> [--mode auto|patterns|extension|both]
 *        [--extension <unpacked uBOL dir>] [--viewports phone,desktop] [--out <dir>]
 *        [--settle <ms>] [--headline <css>] [--primary <css>]
 * Exit status: 1 when any surface breaks when blocked at P0, 2 on a run error.
 * Playwright is imported from the project (playwright or @playwright/test); nothing
 * is installed by this script.
 */
import { mkdirSync, mkdtempSync, writeFileSync, existsSync, readFileSync, rmSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { pathToFileURL } from 'node:url';

/**
 * URL rules blockers apply to analytics, tag managers, session replay, ads and
 * tracking. Host rules match the request host (and its subdomains); path rules match
 * the path of any host, including the site's own first-party chunks.
 */
export const BLOCK_RULES = [
  { id: 'google-tag', kind: 'tag-manager', host: /(^|\.)(googletagmanager\.com|google-analytics\.com|analytics\.google\.com)$/ },
  { id: 'google-ads', kind: 'ads', host: /(^|\.)(doubleclick\.net|googlesyndication\.com|googleadservices\.com|adservice\.google\.com|pagead2\.googlesyndication\.com)$/ },
  { id: 'microsoft-clarity', kind: 'session-replay', host: /(^|\.)clarity\.ms$/ },
  { id: 'hotjar', kind: 'session-replay', host: /(^|\.)(hotjar\.com|hotjar\.io)$/ },
  { id: 'fullstory', kind: 'session-replay', host: /(^|\.)(fullstory\.com)$/ },
  { id: 'logrocket', kind: 'session-replay', host: /(^|\.)(logrocket\.(com|io)|lr-ingest\.(com|io)|lr-in\.com)$/ },
  { id: 'mouseflow-smartlook', kind: 'session-replay', host: /(^|\.)(mouseflow\.com|smartlook\.(com|cloud)|luckyorange\.(com|net)|inspectlet\.com)$/ },
  { id: 'segment', kind: 'analytics', host: /(^|\.)(segment\.(com|io)|segmentapis\.com)$/ },
  { id: 'facebook-pixel', kind: 'tracking-pixel', host: /(^|\.)connect\.facebook\.net$/ },
  { id: 'facebook-pixel-endpoint', kind: 'tracking-pixel', host: /(^|\.)facebook\.com$/, path: /^\/tr\/?/ },
  { id: 'tiktok-pixel', kind: 'tracking-pixel', host: /(^|\.)(analytics\.tiktok\.com|analytics-sg\.tiktok\.com)$/ },
  { id: 'plausible', kind: 'analytics', host: /(^|\.)plausible\.io$/ },
  { id: 'posthog', kind: 'analytics', host: /(^|\.)posthog\.com$/ },
  { id: 'other-analytics', kind: 'analytics', host: /(^|\.)(mixpanel\.com|mxpnl\.com|amplitude\.com|heapanalytics\.com|heap-api\.com|matomo\.cloud|kissmetrics\.(com|io)|quantserve\.com|scorecardresearch\.com|newrelic\.com|nr-data\.net|cloudflareinsights\.com|stats\.wp\.com|usefathom\.com|simpleanalyticscdn\.com)$/ },
  { id: 'other-pixels', kind: 'tracking-pixel', host: /(^|\.)(bat\.bing\.com|snap\.licdn\.com|px\.ads\.linkedin\.com|ct\.pinterest\.com|sc-static\.net|tr\.snapchat\.com|static\.ads-twitter\.com|ads-api\.twitter\.com|analytics\.twitter\.com|t\.co|redditstatic\.com|alb\.reddit\.com)$/ },
  { id: 'ad-networks', kind: 'ads', host: /(^|\.)(amazon-adsystem\.com|adnxs\.com|criteo\.(com|net)|taboola\.com|outbrain\.com|adsrvr\.org|rubiconproject\.com|pubmatic\.com|casalemedia\.com|moatads\.com|adroll\.com)$/ },
  { id: 'error-telemetry', kind: 'telemetry', host: /(^|\.)(sentry\.io|sentry-cdn\.com|bugsnag\.com|datadoghq-browser-agent\.com|browser-intake-datadoghq\.com)$/ },
  // Generic filename rules: blockers block first-party files by name too, so a
  // bundler chunk named after analytics is blocked on the site's own origin. Keep
  // words that frameworks use for their own chunks (segment, layout, events) out.
  { id: 'path-analytics', kind: 'analytics', path: /(^|[/._-])(analytics|gtag|gtm|ga4?|posthog|plausible|clarity|hotjar|mixpanel|amplitude|matomo|piwik)([/._-]|$)/i },
  { id: 'path-tracking', kind: 'tracking', path: /(^|[/._-])(tracking|tracker|track|telemetry|pixel|fbevents|beacon|collect)([/._-]|$)/i },
  { id: 'path-ads', kind: 'ads', path: /(^|[/._-])(ads|adsbygoogle|advert|advertising|adserver|prebid)([/._-]|$)/i },
  { id: 'path-replay', kind: 'session-replay', path: /(^|[/._-])(session-?replay|rrweb|recorder)([/._-]|$)/i },
];

/** The rule that blocks this URL, or null. Only http(s) subresources are considered. */
export function blockedRule(url) {
  let u;
  try { u = new URL(url); } catch { return null; }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
  const host = u.hostname.toLowerCase();
  for (const rule of BLOCK_RULES) {
    if (rule.host && !rule.host.test(host)) continue;
    if (rule.path && !rule.path.test(u.pathname)) continue;
    return rule;
  }
  return null;
}

/**
 * Route-abort every matching subresource on a Playwright page or context with
 * "blockedbyclient", the error a content blocker produces. Main-frame navigations
 * are never blocked. Returns the list of blocked requests, filled as they happen.
 */
export async function routeLikeBlockers(target, { rule = blockedRule } = {}) {
  const blocked = [];
  await target.route('**/*', async (route) => {
    const request = route.request();
    const mainFrameNavigation = request.isNavigationRequest() && !request.frame().parentFrame();
    const hit = mainFrameNavigation ? null : rule(request.url());
    if (hit) {
      blocked.push({ url: request.url(), rule: hit.id, kind: hit.kind, resourceType: request.resourceType() });
      await route.abort('blockedbyclient');
    } else {
      await route.fallback();
    }
  });
  return blocked;
}

/**
 * Browser-context snapshot; pass to page.evaluate. Measures what a visitor can see:
 * visible text length, the headline, the primary action and forms.
 */
export function snapshotSurface({ headline = null, primary = null } = {}) {
  const visible = (el) => {
    if (!el || !el.isConnected) return false;
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) return false;
    if (typeof el.checkVisibility === 'function') {
      return el.checkVisibility({ opacityProperty: true, visibilityProperty: true });
    }
    const s = getComputedStyle(el);
    return s.visibility !== 'hidden' && s.display !== 'none' && Number(s.opacity) > 0;
  };
  const clean = (t) => String(t || '').replace(/\s+/g, ' ').trim();
  const first = (sel) => [...document.querySelectorAll(sel)].find(visible) || null;
  const h = headline ? first(headline) : (first('h1') || first('[role="heading"][aria-level="1"]') || first('h2'));
  const cta = /\b(call|text|contact|book|schedule|get|start|request|apply|buy|order|sign ?up|join|subscribe|download|quote|estimate|valuation|consult|talk|message|email|search|find|see|view|try|shop)\b/i;
  const controls = [...document.querySelectorAll('a[href], button, input[type="submit"], input[type="button"], [role="button"]')].filter(visible);
  let action = primary ? first(primary) : null;
  if (!action) {
    const inMain = controls.filter((el) => !el.closest('nav, footer'));
    action = inMain.find((el) => cta.test(clean(el.innerText || el.value || el.getAttribute('aria-label'))))
      || controls.find((el) => /^(tel|mailto|sms):/i.test(el.getAttribute('href') || ''))
      || inMain[0] || null;
  }
  const fields = [...document.querySelectorAll('input:not([type="hidden"]), textarea, select')].filter(visible);
  const forms = [...document.querySelectorAll('form')].filter(visible);
  return {
    url: location.href,
    title: document.title,
    textLength: clean(document.body?.innerText).length,
    headline: h ? clean(h.innerText).slice(0, 160) : null,
    primaryAction: action ? {
      text: clean(action.innerText || action.value || action.getAttribute('aria-label')).slice(0, 120),
      href: action.getAttribute('href'),
    } : null,
    forms: forms.length,
    fields: fields.length,
    controls: controls.length,
  };
}

/** Browser-context check that an element with this visible text still exists. */
export function hasVisibleText(text) {
  const clean = (t) => String(t || '').replace(/\s+/g, ' ').trim();
  const want = clean(text);
  if (!want) return false;
  return [...document.querySelectorAll('h1, h2, h3, [role="heading"], a, button, input[type="submit"], [role="button"]')].some((el) => {
    const r = el.getBoundingClientRect();
    return r.width >= 1 && r.height >= 1 && clean(el.innerText || el.value || el.getAttribute('aria-label')) === want;
  });
}

/**
 * Classify a normal/blocked pair. Returns { status, severity, reasons }.
 * status "breaks-when-blocked" at P0 when content, the headline, the primary
 * action or a form disappears; P1 for a new uncaught error or a partial text loss.
 */
export function compareBlockedRun(normal, blocked, { p0TextLoss = 0.5, p1TextLoss = 0.15 } = {}) {
  const reasons = [];
  let severity = null;
  const raise = (s, why) => { reasons.push(`${s}: ${why}`); if (!severity || s < severity) severity = s; };
  const n = normal.snapshot;
  const b = blocked.snapshot;
  const loss = n.textLength > 0 ? 1 - b.textLength / n.textLength : 0;
  if (n.textLength > 0 && b.textLength === 0) raise('P0', `page went blank (visible text ${n.textLength} -> 0)`);
  else if (loss >= p0TextLoss) raise('P0', `lost ${Math.round(loss * 100)}% of visible text (${n.textLength} -> ${b.textLength})`);
  else if (loss >= p1TextLoss) raise('P1', `lost ${Math.round(loss * 100)}% of visible text (${n.textLength} -> ${b.textLength})`);
  if (n.headline && !blocked.headlineStillVisible) raise('P0', `headline "${n.headline}" disappeared`);
  if (n.primaryAction?.text && !blocked.primaryStillVisible) raise('P0', `primary action "${n.primaryAction.text}" disappeared`);
  if (n.forms > b.forms || n.fields > b.fields) raise('P0', `forms ${n.forms} -> ${b.forms}, fields ${n.fields} -> ${b.fields}`);
  const seen = new Set(normal.errors.map(firstLine));
  const fresh = blocked.errors.filter((e) => !seen.has(firstLine(e)));
  if (fresh.length) raise('P1', `uncaught error when blocked: ${firstLine(fresh[0])}`);
  return { status: severity ? 'breaks-when-blocked' : 'passed', severity, reasons, textLoss: Number(loss.toFixed(3)) };
}

const firstLine = (e) => String(e).split('\n')[0].slice(0, 240);

export const VIEWPORTS = {
  phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  desktop: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, isMobile: false, hasTouch: false },
};

async function loadPlaywright() {
  for (const name of ['playwright', '@playwright/test']) {
    try { return (await import(name)).chromium; } catch { /* try the next one */ }
  }
  throw new Error('Playwright is not installed in this project (npm i -D playwright, then npx playwright install chromium)');
}

/** Screenshot options for a path: JPEG at quality 90 for .jpg, lossless PNG for .png. */
export const shotOptions = (shotPath) => (/\.jpe?g$/i.test(shotPath)
  ? { path: shotPath, type: 'jpeg', quality: 90 }
  : { path: shotPath, type: 'png' });

/** Visit a URL on a page and collect the snapshot, errors and blocked requests. */
export async function visit(page, url, { settleMs = 4000, headline, primary, shotPath } = {}) {
  const errors = [];
  const consoleErrors = [];
  const blockedByClient = [];
  page.on('pageerror', (e) => errors.push(String(e.stack || e)));
  page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text().slice(0, 300)); });
  page.on('requestfailed', (r) => {
    if (/ERR_BLOCKED_BY_CLIENT/.test(r.failure()?.errorText || '')) blockedByClient.push(r.url());
  });
  const response = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 });
  const atLoad = await page.evaluate(snapshotSurface, { headline, primary });
  await page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(settleMs);
  const snapshot = await page.evaluate(snapshotSurface, { headline, primary });
  if (shotPath) await page.screenshot({ ...shotOptions(shotPath), fullPage: false });
  // Unhandled rejections reach the console as "Uncaught (in promise)" in Chromium.
  for (const c of consoleErrors) if (/^Uncaught/.test(c) && !errors.some((e) => e.includes(c.replace(/^Uncaught (\(in promise\) )?/, '')))) errors.push(c);
  return { status: response?.status() ?? null, atLoad, snapshot, errors, consoleErrors, blockedByClient };
}

/**
 * Tracker URLs that uBlock Origin Lite's default rulesets block in its default
 * (basic) mode. The preflight passes when any of them fails with ERR_BLOCKED_BY_CLIENT.
 * Google's gtag.js is deliberately absent: the default rulesets let it load.
 */
export const PREFLIGHT_URLS = [
  'https://static.cloudflareinsights.com/beacon.min.js',
  'https://www.google-analytics.com/analytics.js',
  'https://connect.facebook.net/en_US/fbevents.js',
  'https://static.hotjar.com/c/hotjar-1.js?sv=6',
];

/** uBlock Origin Lite in a persistent, headless Playwright Chromium context with a blocking preflight. */
export async function launchUbol(chromium, extensionDir, profile) {
  const manifest = JSON.parse(readFileSync(path.join(extensionDir, 'manifest.json'), 'utf8'));
  const userDataDir = mkdtempSync(path.join(os.tmpdir(), 'sweep-ubol-'));
  const context = await chromium.launchPersistentContext(userDataDir, {
    channel: 'chromium', // full Chromium in new headless mode; headless shell cannot load extensions
    headless: true,
    ...profile,
    args: [`--disable-extensions-except=${extensionDir}`, `--load-extension=${extensionDir}`],
  });
  const probeOrigin = 'https://blocked-resources-probe.test';
  await context.route(`${probeOrigin}/**`, (route) => route.fulfill({
    contentType: 'text/html',
    body: `<!doctype html><title>probe</title>${PREFLIGHT_URLS.map((u) => `<script async src="${u}"></script>`).join('')}<p>probe</p>`,
  }));
  let blocked = false;
  for (let i = 0; i < 12 && !blocked; i++) {
    const page = await context.newPage();
    const hit = new Promise((resolve) => {
      page.on('requestfailed', (r) => { if (PREFLIGHT_URLS.includes(r.url()) && /ERR_BLOCKED_BY_CLIENT/.test(r.failure()?.errorText || '')) resolve(r.url()); });
      setTimeout(() => resolve(false), 1500);
    });
    await page.goto(`${probeOrigin}/`).catch(() => {});
    blocked = await hit;
    await page.close();
    if (!blocked) await new Promise((r) => setTimeout(r, 500));
  }
  await context.unroute(`${probeOrigin}/**`);
  const info = { name: 'uBlock Origin Lite', version: manifest.version, browser: context.browser()?.version?.() ?? 'chromium', preflightBlocked: blocked || false };
  if (!blocked) {
    await context.close();
    rmSync(userDataDir, { recursive: true, force: true });
    throw Object.assign(new Error('uBlock Origin Lite did not block any preflight tracker request (not loaded, or rulesets not enabled)'), { info });
  }
  return { context, info, async close() { await context.close(); rmSync(userDataDir, { recursive: true, force: true }); } };
}

function parseArgs(argv) {
  const o = { urls: [], mode: 'auto', viewports: ['phone', 'desktop'], out: 'blocked-resources-run', settle: 4000, extension: process.env.UBOL_EXTENSION_DIR || null };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const next = () => argv[++i];
    if (a === '--mode') o.mode = next();
    else if (a === '--extension') o.extension = next();
    else if (a === '--viewports') o.viewports = next().split(',');
    else if (a === '--out') o.out = next();
    else if (a === '--settle') o.settle = Number(next());
    else if (a === '--headline') o.headline = next();
    else if (a === '--primary') o.primary = next();
    else o.urls.push(a);
  }
  if (!o.urls.length) throw new Error('Pass at least one URL');
  return o;
}

const slug = (url) => (new URL(url).pathname.replace(/^\/|\/$/g, '').replace(/[^a-z0-9]+/gi, '-') || 'home').slice(0, 60);

async function main() {
  const o = parseArgs(process.argv.slice(2));
  const chromium = await loadPlaywright();
  mkdirSync(o.out, { recursive: true });
  const run = { startedAt: new Date().toISOString(), modeRequested: o.mode, modes: [], fallback: null, extension: null, cases: [] };
  const wantExtension = o.mode === 'extension' || o.mode === 'both' || (o.mode === 'auto' && o.extension);
  const modes = [];
  if (wantExtension) {
    if (!o.extension || !existsSync(path.join(o.extension, 'manifest.json'))) run.fallback = 'no unpacked uBlock Origin Lite directory given (--extension or UBOL_EXTENSION_DIR)';
    else modes.push('extension');
  }
  if (o.mode === 'patterns' || o.mode === 'both' || !modes.length) modes.push('patterns');
  const browser = await chromium.launch({ headless: true });
  for (const vpName of o.viewports) {
    const profile = VIEWPORTS[vpName];
    if (!profile) throw new Error(`Unknown viewport ${vpName}`);
    let ubol = null;
    if (modes.includes('extension')) {
      try { ubol = await launchUbol(chromium, path.resolve(o.extension), profile); run.extension = ubol.info; }
      catch (e) { run.fallback = `extension failed on ${vpName}: ${e.message}`; run.extension = e.info ?? null; }
    }
    const activeModes = modes.filter((m) => m !== 'extension' || ubol);
    if (!activeModes.includes('patterns') && !ubol) activeModes.push('patterns');
    for (const url of o.urls) {
      const base = path.join(o.out, `${slug(url)}-${vpName}`);
      mkdirSync(base, { recursive: true });
      const normalCtx = await browser.newContext(profile);
      const normal = await visit(await normalCtx.newPage(), url, { settleMs: o.settle, headline: o.headline, primary: o.primary, shotPath: path.join(base, 'normal.jpg') });
      await normalCtx.close();
      for (const mode of activeModes) {
        let page; let ctx = null; let routed = [];
        if (mode === 'extension') page = await ubol.context.newPage();
        else { ctx = await browser.newContext(profile); page = await ctx.newPage(); routed = await routeLikeBlockers(page); }
        const blocked = await visit(page, url, { settleMs: o.settle, headline: o.headline, primary: o.primary, shotPath: path.join(base, `blocked-${mode}.jpg`) });
        blocked.headlineStillVisible = normal.snapshot.headline ? await page.evaluate(hasVisibleText, normal.snapshot.headline) : true;
        blocked.primaryStillVisible = normal.snapshot.primaryAction?.text ? await page.evaluate(hasVisibleText, normal.snapshot.primaryAction.text) : true;
        blocked.blockedRequests = mode === 'extension' ? blocked.blockedByClient.map((u) => ({ url: u, rule: 'ubol' })) : routed;
        if (mode === 'extension') await page.close(); else await ctx.close();
        const verdict = compareBlockedRun(normal, blocked);
        run.cases.push({ id: `${slug(url)}-${vpName}-blocked-${mode}`, url, viewport: vpName, mode, verdict, normal, blocked,
          screenshots: { normal: path.join(base, 'normal.jpg'), blocked: path.join(base, `blocked-${mode}.jpg`) } });
        if (!run.modes.includes(mode)) run.modes.push(mode);
        console.log([verdict.severity || 'pass', mode.padEnd(9), vpName.padEnd(7), `text ${normal.snapshot.textLength} -> ${blocked.snapshot.textLength}`,
          `blocked ${blocked.blockedRequests.length}`, url, verdict.reasons.join('; ')].join('  '));
      }
    }
    if (ubol) await ubol.close();
  }
  await browser.close();
  run.finishedAt = new Date().toISOString();
  run.p0 = run.cases.filter((c) => c.verdict.severity === 'P0').length;
  writeFileSync(path.join(o.out, 'blocked-resources.json'), JSON.stringify(run, null, 2));
  if (run.fallback) console.log(`fallback: ${run.fallback}`);
  console.log(`modes run: ${run.modes.join(', ')}; P0 surfaces: ${run.p0}; report: ${path.join(o.out, 'blocked-resources.json')}`);
  process.exitCode = run.p0 ? 1 : 0;
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  main().catch((e) => { console.error(e.stack || e); process.exitCode = 2; });
}

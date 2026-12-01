// Browser check: the prerendered pages still become the live app without errors or flashes.
//
//   npx wrangler pages dev dist --port 8788      (serves dist/ the way Cloudflare Pages does; or use the live URL)
//   node scripts/browser-check.mjs [baseUrl]     default http://127.0.0.1:8788
//
// For every route in src/App.tsx, in desktop Chromium and in iPhone 14 WebKit: no console errors or warnings, no page
// overflow, an <h1> and a chart where the page has them. In Chromium on a slow connection (150 ms, 500 KB/s) the page text,
// once shown, never disappears and never gives way to "Loading report…" while the app's JavaScript loads. (That the
// text is in the HTML itself, before any JavaScript, is checked by verify-site.mjs.) An unknown path shows the app's not-found page.
import { chromium, devices, webkit } from "@playwright/test";
import fs from "node:fs";
import { appRoutes } from "./prerender-lib.mjs";

const base = (process.argv[2] ?? "http://127.0.0.1:8788").replace(/\/$/, "");
const routes = appRoutes(fs.readFileSync("src/App.tsx", "utf8"));
const problems = [];

for (const [name, launcher, options] of [["desktop", chromium, { viewport: { width: 1280, height: 900 } }], ["iPhone 14", webkit, devices["iPhone 14"]]]) {
  const browser = await launcher.launch();
  const page = await (await browser.newContext(options)).newPage();
  const issues = [];
  page.on("pageerror", (e) => issues.push(`error: ${e.message.split("\n")[0]}`));
  page.on("console", (m) => { if (["error", "warning"].includes(m.type())) issues.push(`${m.type()}: ${m.text().split("\n")[0]}`); });
  for (const route of [...routes, "/this-page-does-not-exist"]) {
    issues.length = 0;
    const missing = route === "/this-page-does-not-exist";
    await page.goto(base + route, { waitUntil: "networkidle" });
    await page.waitForTimeout(300);
    const got = await page.evaluate(() => ({
      h1: document.querySelector("h1")?.textContent ?? "",
      charts: document.querySelectorAll("figure.chart").length,
      overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
      loading: document.body.innerText.includes("Loading report"),
    }));
    const where = `${name} ${route}`;
    // the not-found fetch itself is a 404 the browser logs once; anything else logged is a problem
    const logged = missing ? issues.filter((i) => !/404/.test(i)) : issues;
    if (logged.length) problems.push(`${where}: console ${logged.slice(0, 2).join(" | ")}`);
    if (!got.h1) problems.push(`${where}: no <h1> after load`);
    if (got.overflow) problems.push(`${where}: page scrolls sideways`);
    if (got.loading) problems.push(`${where}: still on "Loading report…"`);
    if (!missing && route.startsWith("/reports/") && got.charts === 0) problems.push(`${where}: no charts rendered`);
    if (missing && !/lost/i.test(got.h1)) problems.push(`${where}: not the not-found page ("${got.h1}")`);
  }
  await browser.close();
}

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
const page = await context.newPage();
const cdp = await context.newCDPSession(page);
await cdp.send("Network.enable");
await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: 150, downloadThroughput: 500 * 1024, uploadThroughput: 500 * 1024 });
await page.addInitScript(() => {
  window.__frames = [];
  const tick = () => { window.__frames.push([document.querySelector("main")?.innerText.length ?? 0, document.body.innerText.includes("Loading report")]); requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
});
for (const route of routes) {
  await page.goto(base + route, { waitUntil: "networkidle" });
  await page.waitForTimeout(300);
  const frames = await page.evaluate(() => window.__frames);
  const first = frames.findIndex(([n]) => n >= 1000);
  if (first < 0) problems.push(`slow connection ${route}: the page never showed its text`);
  else {
    const dip = Math.min(...frames.slice(first).map(([n]) => n));
    if (dip < 1000) problems.push(`slow connection ${route}: text fell to ${dip} characters while the app loaded (a flash)`);
  }
  if (frames.some(([, loading]) => loading)) problems.push(`slow connection ${route}: showed "Loading report…" while the app loaded`);
}
await browser.close();

if (problems.length) {
  console.error(`browser-check: ${problems.length} problem(s) at ${base}\n- ${problems.join("\n- ")}`);
  process.exit(1);
}
console.log(`browser-check: ${base} ok, ${routes.length} routes in desktop Chromium and iPhone 14 WebKit, no console issues, no flash on a slow connection`);

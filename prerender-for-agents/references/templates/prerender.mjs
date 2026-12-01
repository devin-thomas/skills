// Prerender: readers that do not run JavaScript (search crawlers, AI agents) get the rendered page.
//
// Runs after `vite build` (npm "postbuild"). It reads and writes only dist/, the same files that are already public.
//   1. Serves dist/ with vite preview and crawls from "/" in headless Chromium, following internal links.
//   2. Writes each page's rendered HTML into a copy of the app shell: dist/reports/<slug>.html, and index.html for "/".
//      Pages serves reports/<slug>.html at /reports/<slug>, so the public URLs do not change.
//   3. Writes 404.html (the untouched shell, so unknown paths get a real 404 and the app's own not-found page),
//      sitemap.xml, robots.txt and llms.txt from the pages it found.
// In a browser the app mounts over that HTML; until a route's chunk loads, App.tsx keeps showing it.
// The logic that decides what is written lives in prerender-lib.mjs (unit-tested); verify-site.mjs checks the result.
import { chromium } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";
import { preview } from "vite";
import { appRoutes, internalRoute, llmsTxt, pageFile, robotsTxt, sitemapXml, SITE_ORIGIN, withContent } from "./prerender-lib.mjs";

const SITE = (process.env.SITE_ORIGIN ?? SITE_ORIGIN).replace(/\/$/, "");
const dist = path.resolve("dist");
const shell = fs.readFileSync(path.join(dist, "index.html"), "utf8");

const server = await preview({ root: path.resolve("."), preview: { port: 4173, open: false } });
const base = server.resolvedUrls.local[0].replace(/\/$/, "");
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });

const pages = [];
const queue = ["/"];
const seen = new Set(queue);
while (queue.length) {
  const route = queue.shift();
  await page.goto(base + route, { waitUntil: "networkidle" });
  await page.waitForFunction(() => document.querySelector("h1") && !document.body.innerText.includes("Loading report"));
  const got = await page.evaluate(() => ({
    html: document.getElementById("root").innerHTML,
    title: document.title,
    h1: document.querySelector("h1").textContent.trim(),
    lede: [document.querySelector(".page p.lede"), ...document.querySelectorAll(".page p")].filter(Boolean)
      .map((p) => p.textContent.replace(/\s+/g, " ").trim()).find((t) => t.length >= 60) ?? "",
    hrefs: [...document.querySelectorAll("a[href]")].map((a) => a.href),
  }));
  pages.push({ route, ...got });
  for (const href of got.hrefs) {
    const next = internalRoute(href, base);
    if (next && !seen.has(next)) { seen.add(next); queue.push(next); }
  }
}
await browser.close();
await server.close();

// A route the app declares but nothing links to would ship without a prerendered page or a sitemap entry.
const unreached = appRoutes(fs.readFileSync("src/App.tsx", "utf8")).filter((r) => !seen.has(r));
if (unreached.length) throw new Error(`routes in App.tsx that no page links to, so were not prerendered: ${unreached.join(" ")}`);

fs.writeFileSync(path.join(dist, "404.html"), shell);
for (const p of pages) {
  const file = path.join(dist, pageFile(p.route));
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, withContent(shell, p, SITE));
}
fs.writeFileSync(path.join(dist, "sitemap.xml"), sitemapXml(pages.map((p) => p.route), SITE));
fs.writeFileSync(path.join(dist, "robots.txt"), robotsTxt(SITE));
fs.writeFileSync(path.join(dist, "llms.txt"), llmsTxt(pages, SITE));
console.log(`prerendered ${pages.length} pages: ${pages.map((p) => p.route).join(" ")}`);

import fs from "node:fs";
import { describe, expect, it } from "vitest";
import {
  appRoutes, crawlerProblems, describe as describeLede, esc, FORBIDDEN_FILE, internalRoute, liveSlugs, llmsTxt, MIN_TEXT,
  pageFile, pageProblems, pageUrl, robotsTxt, sitemapXml, withContent,
} from "./prerender-lib.mjs";

const SITE = "https://example.test";
const shell = fs.readFileSync("index.html", "utf8");
const lede = "How many battles did it take to be ready for each boss, and how much did each remake take off the bill?";
const body = `<header><a href="/">JRPG STAT LAB</a></header><main><div class="page"><h1>The Grind Tax</h1><p class="lede">${lede}</p>${"<p>Real report text for a reader without JavaScript. </p>".repeat(40)}</div></main>`;
const grind = { route: "/reports/grind-tax", title: 'The "Grind" Tax · JRPG Stat Lab', h1: "The Grind Tax", lede, html: body };
const served = (page = grind, site = SITE) => withContent(shell, page, site);

describe("prerender helpers", () => {
  it("escapes what can break an attribute", () => {
    expect(esc('a "b" <c> & d')).toBe("a &quot;b&quot; &lt;c> &amp; d");
  });

  it("cuts a long lede at a word, never mid-word, to at most 200 characters", () => {
    const long = "word ".repeat(80).trim();
    const d = describeLede(long);
    expect(d.length).toBeLessThanOrEqual(200);
    expect(d.endsWith("…")).toBe(true);
    expect(d.slice(0, -1).split(" ").every((w) => w === "word")).toBe(true);
    expect(describeLede("short")).toBe("short");
  });

  it("maps routes to the files Cloudflare Pages serves at the same public URL", () => {
    expect(pageFile("/")).toBe("index.html");
    expect(pageFile("/reports/grind-tax")).toBe("reports/grind-tax.html");
    expect(pageFile("/reports/name-drift/heroes")).toBe("reports/name-drift/heroes.html");
    expect(pageUrl("/", SITE)).toBe(`${SITE}/`);
    expect(pageUrl("/reports/grind-tax", SITE)).toBe(`${SITE}/reports/grind-tax`);
  });

  it("follows internal page links only", () => {
    const here = "http://127.0.0.1:4173";
    expect(internalRoute("/reports/grind-tax", here)).toBe("/reports/grind-tax");
    expect(internalRoute("http://127.0.0.1:4173/reports/grind-tax/?a=1#q2", here)).toBe("/reports/grind-tax");
    expect(internalRoute("#q2", `${here}/reports/grind-tax`)).toBe("/reports/grind-tax");
    expect(internalRoute("/shots/ff1-garland-crit.png", here)).toBeNull();
    expect(internalRoute("/sitemap.xml", here)).toBeNull();
    expect(internalRoute("https://example.com/reports/grind-tax", here)).toBeNull();
    expect(internalRoute("/", here)).toBe("/");
  });

  it("reads routes from App.tsx, leaving out the not-found fallback", () => {
    expect(appRoutes('<Route path="/" element={<Home />} />\n<Route path="/a/b" element={<X />} />\n<Route path="*" element={<N />} />')).toEqual(["/", "/a/b"]);
  });

  it("reads live report slugs from the registry source", () => {
    const src = `{ slot: 1, slug: "one", title: "One", live: true, games: "g", hook: "h" },\n{ slot: 2, slug: "two", title: "Two", live: false,\n games: "g", hook: "h" },`;
    expect(liveSlugs(src)).toEqual(["one"]);
  });
});

describe("withContent", () => {
  it("puts rendered HTML, title, description and canonical link into the shell", () => {
    const html = served();
    expect(html).toContain(`<div id="root">${body}</div>`);
    expect(html).toContain("<title>The &quot;Grind&quot; Tax · JRPG Stat Lab</title>");
    expect(html).toContain(`<meta name="description" content="${esc(lede)}" />`);
    expect(html).toContain(`<link rel="canonical" href="${SITE}/reports/grind-tax" />`);
    expect(html).toContain('<script type="module"');
  });

  it("keeps $ sequences in report text literal", () => {
    const html = served({ ...grind, html: body + "<p>costs $& and $1 gold</p>" });
    expect(html).toContain("costs $& and $1 gold");
  });

  it("refuses a shell that already has content, so a stale dist is never prerendered twice", () => {
    expect(() => withContent(served(), grind, SITE)).toThrow(/fresh build/);
  });

  it("the real app shell has the tags it needs", () => {
    expect(shell).toContain('<div id="root"></div>');
    expect(shell).toMatch(/<title>.*?<\/title>/);
    expect(shell).toMatch(/<meta name="description" content=".*?" \/>/);
  });
});

describe("crawler files", () => {
  const routes = ["/", "/reports/grind-tax", "/reports/name-drift/heroes"];
  const files = () => ({
    sitemap: sitemapXml(routes, SITE),
    robots: robotsTxt(SITE),
    llms: llmsTxt([{ route: "/", h1: "JRPG Stat Lab", lede: "Exact numbers." }, { route: "/reports/grind-tax", h1: "The Grind Tax", lede },
      { route: "/reports/name-drift/heroes", h1: "Name Drift: Heroes", lede }], SITE),
  });

  it("are well formed and agree with the routes", () => {
    const f = files();
    expect(f.sitemap).toContain("<loc>https://example.test/</loc>");
    expect(f.sitemap).toContain("<loc>https://example.test/reports/name-drift/heroes</loc>");
    expect(f.robots).toBe("User-agent: *\nAllow: /\n\nSitemap: https://example.test/sitemap.xml\n");
    expect(f.llms).toContain("- [The Grind Tax](https://example.test/reports/grind-tax): How many battles");
    expect(crawlerProblems(routes, f, SITE)).toEqual([]);
  });

  it("report a route the sitemap or llms.txt lacks, and a sitemap entry that is not a route", () => {
    const f = files();
    expect(crawlerProblems([...routes, "/reports/new"], f, SITE)).toEqual([
      "sitemap.xml lacks https://example.test/reports/new", "llms.txt lacks https://example.test/reports/new"]);
    expect(crawlerProblems(routes.slice(0, 2), f, SITE)).toContain("sitemap.xml lists https://example.test/reports/name-drift/heroes, which is not a route");
  });

  it("report robots.txt that blocks agents or hides the sitemap, and missing files", () => {
    const f = files();
    expect(crawlerProblems(routes, { ...f, robots: "User-agent: *\nDisallow: /\n" }, SITE)).toEqual([
      "robots.txt does not allow all agents", "robots.txt does not point at the sitemap"]);
    expect(crawlerProblems(routes, {}, SITE).length).toBeGreaterThan(3);
  });
});

describe("pageProblems: what a reader without JavaScript gets", () => {
  it("accepts a prerendered page", () => {
    expect(pageProblems("/reports/grind-tax", served(), SITE)).toEqual([]);
  });

  it("flags the empty app shell, the state of the site before prerendering", () => {
    const problems = pageProblems("/reports/grind-tax", shell, SITE);
    expect(problems.join("\n")).toMatch(/only 0 characters of text/);
    expect(problems.join("\n")).toMatch(/no <h1>/);
    expect(problems.join("\n")).toMatch(/title is the generic site title/);
    expect(problems.join("\n")).toMatch(/canonical is missing/);
  });

  it("flags a page left on the loading placeholder", () => {
    const stuck = served({ ...grind, html: body.replace("<h1>", '<p role="status">Loading report…</p><h1>') });
    expect(pageProblems("/reports/grind-tax", stuck, SITE)).toEqual(['contains the "Loading report" placeholder']);
  });

  it("flags too little text, a wrong canonical link and a missing description", () => {
    expect(pageProblems("/reports/grind-tax", served({ ...grind, html: "<main><h1>The Grind Tax</h1><p>short</p></main>" }), SITE))
      .toEqual([`only 19 characters of text (need ${MIN_TEXT})`]);
    expect(pageProblems("/reports/other", served(), SITE)).toEqual([`canonical is ${SITE}/reports/grind-tax, expected ${SITE}/reports/other`]);
    expect(pageProblems("/reports/grind-tax", served({ ...grind, lede: "" }), SITE)).toEqual(["meta description missing or too short"]);
  });

  it("lets the home page keep the site title", () => {
    const home = served({ ...grind, route: "/", title: "JRPG Stat Lab" });
    expect(pageProblems("/", home, SITE)).toEqual([]);
  });
});

describe("what must never be published", () => {
  it("rejects databases, ROMs, disassembly, raw data, source maps and source files", () => {
    for (const f of ["x.db", "x.sqlite", "x.nes", "x.gbc", "x.sfc", "x.zip", "x.asm", "x.bin", "x.json", "main.js.map", "x.py", "App.tsx"]) expect(FORBIDDEN_FILE.test(f), f).toBe(true);
    for (const f of ["index.html", "sitemap.xml", "llms.txt", "assets/index-abc.js", "assets/index-abc.css", "shots/ff1.png", "favicon.svg"]) expect(FORBIDDEN_FILE.test(f), f).toBe(false);
  });
});

describe("the site's source keeps the prerender guarantees", () => {
  const app = fs.readFileSync("src/App.tsx", "utf8");
  const registry = fs.readFileSync("src/reports/registry.ts", "utf8");

  it("has a route for every live report, plus the home page and a not-found fallback", () => {
    const routes = appRoutes(app);
    expect(routes).toContain("/");
    for (const slug of liveSlugs(registry)) expect(routes, slug).toContain(`/reports/${slug}`);
    expect(app).toMatch(/<Route path="\*"/);
  });

  it("keeps showing the prerendered page while a route loads, so there is no flash", () => {
    expect(app).toContain('document.querySelector("main")?.innerHTML');
    expect(app).toContain("dangerouslySetInnerHTML");
  });

  it("builds, prerenders and verifies in that order, and has no catch-all redirect", () => {
    const pkg = JSON.parse(fs.readFileSync("package.json", "utf8"));
    expect(pkg.scripts.postbuild).toBe("node scripts/prerender.mjs && node scripts/verify-site.mjs");
    expect(fs.existsSync("public/_redirects")).toBe(false);
  });
});

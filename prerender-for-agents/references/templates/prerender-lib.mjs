// Pure helpers for the prerender step and the checks that guard it. No file, network or browser access here,
// so scripts/prerender-lib.test.mjs can cover all of it and scripts/verify-site.mjs can run it on dist/ or the live site.

// Example values from the site this was built for (JRPG Stat Lab): replace them with your own site's.
export const SITE_ORIGIN = "https://jrpg-stat-lab.pages.dev";
export const DEFAULT_TITLE = "JRPG Stat Lab";
/** A prerendered page carries at least this much text; the empty app shell carries none. */
export const MIN_TEXT = 1500;

export const esc = (s) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

/** Meta description: the lede, cut at a word boundary to at most 200 characters. */
export function describe(lede) {
  return lede.length > 200 ? lede.slice(0, 199).replace(/\s+\S*$/, "") + "…" : lede;
}

/** Where a route is written inside dist/. Cloudflare Pages serves reports/x.html at /reports/x. */
export const pageFile = (route) => (route === "/" ? "index.html" : `${route.slice(1)}.html`);

export const pageUrl = (route, site = SITE_ORIGIN) => site + (route === "/" ? "/" : route);

/** An internal page route from a link, or null for other origins and files (images, the sitemap, ...). */
export function internalRoute(href, origin) {
  const u = new URL(href, origin);
  if (u.origin !== new URL(origin).origin) return null;
  const route = u.pathname.replace(/\/$/, "") || "/";
  return /\.[a-z0-9]+$/i.test(route) ? null : route;
}

/** Routes declared in App.tsx, except the "*" fallback.
 * Example pattern for React Router's `<Route path="...">` JSX: adapt it to how your app declares routes. */
export function appRoutes(appSource) {
  return [...appSource.matchAll(/<Route\s+path="([^"]+)"/g)].map((m) => m[1]).filter((p) => p !== "*");
}

/** Slugs of the reports the registry marks live.
 * Example pattern for one site's registry shape (`slug: "x", ... live: true`): adapt it to your project's
 * own list of pages, or drop it and the test that uses it if every page is linked from the app. */
export function liveSlugs(registrySource) {
  return [...registrySource.matchAll(/slug:\s*"([^"]+)"[^}]*?live:\s*true/g)].map((m) => m[1]);
}

/** The app shell with a page's rendered HTML, title, description and canonical link written in. */
export function withContent(shell, page, site = SITE_ORIGIN) {
  if (!shell.includes('<div id="root"></div>')) throw new Error("shell already has content; run a fresh build");
  if (!/<meta name="description" content=".*?" \/>/.test(shell) || !/<title>.*?<\/title>/.test(shell)) throw new Error("shell lacks a title or description tag");
  return shell
    .replace('<div id="root"></div>', () => `<div id="root">${page.html}</div>`)
    .replace(/<title>.*?<\/title>/, () => `<title>${esc(page.title)}</title>`)
    .replace(/<meta name="description" content=".*?" \/>/, () =>
      `<meta name="description" content="${esc(describe(page.lede))}" />\n    <link rel="canonical" href="${pageUrl(page.route, site)}" />`);
}

export const sitemapXml = (routes, site = SITE_ORIGIN) =>
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${routes.map((r) => `  <url><loc>${pageUrl(r, site)}</loc></url>`).join("\n")}\n</urlset>\n`;

export const robotsTxt = (site = SITE_ORIGIN) => `User-agent: *\nAllow: /\n\nSitemap: ${site}/sitemap.xml\n`;

/** pages: [{ route, h1, lede }], home first. */
export const llmsTxt = (pages, site = SITE_ORIGIN) =>
  `# ${DEFAULT_TITLE}\n\n> ${pages[0].lede}\n\n## Reports\n\n${pages.filter((p) => p.route !== "/")
    .map((p) => `- [${p.h1}](${pageUrl(p.route, site)}): ${describe(p.lede)}`).join("\n")}\n`;

const textOf = (html) => html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, " ").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
const decode = (s) => s.replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&amp;/g, "&");

/** Problems with one served page, as readable strings (empty when it is fine). `html` is what a reader without JavaScript gets. */
export function pageProblems(route, html, site = SITE_ORIGIN) {
  const out = [];
  const title = html.match(/<title>(.*?)<\/title>/)?.[1];
  const root = html.match(/<div id="root">([\s\S]*)<\/div>\s*(?:<script[\s\S]*?<\/script>\s*)*<\/body>/);
  const body = root ? root[1] : "";
  if (!root) out.push("no #root element");
  const text = textOf(body);
  if (text.length < MIN_TEXT) out.push(`only ${text.length} characters of text (need ${MIN_TEXT})`);
  if (!/<h1[ >]/.test(body)) out.push("no <h1>");
  if (/Loading report/.test(body)) out.push('contains the "Loading report" placeholder');
  if (!title) out.push("no <title>");
  else if (route !== "/" && decode(title) === DEFAULT_TITLE) out.push("title is the generic site title");
  const canonical = html.match(/<link rel="canonical" href="([^"]*)"/)?.[1];
  if (canonical !== pageUrl(route, site)) out.push(`canonical is ${canonical ?? "missing"}, expected ${pageUrl(route, site)}`);
  if (!/<meta name="description" content="[^"]{40,}"/.test(html)) out.push("meta description missing or too short");
  return out;
}

/** Problems with the crawler files against the routes the app declares. `files` has sitemap, robots, llms strings. */
export function crawlerProblems(routes, files, site = SITE_ORIGIN) {
  const out = [];
  const locs = [...(files.sitemap ?? "").matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  for (const r of routes) if (!locs.includes(pageUrl(r, site))) out.push(`sitemap.xml lacks ${pageUrl(r, site)}`);
  for (const l of locs) if (!routes.some((r) => pageUrl(r, site) === l)) out.push(`sitemap.xml lists ${l}, which is not a route`);
  if (!/^User-agent: \*$/m.test(files.robots ?? "") || !/^Allow: \/$/m.test(files.robots ?? "")) out.push("robots.txt does not allow all agents");
  if (!(files.robots ?? "").includes(`Sitemap: ${site}/sitemap.xml`)) out.push("robots.txt does not point at the sitemap");
  for (const r of routes.filter((x) => x !== "/")) if (!(files.llms ?? "").includes(`](${pageUrl(r, site)})`)) out.push(`llms.txt lacks ${pageUrl(r, site)}`);
  return out;
}

/** Build output that must never reach the public site (databases, ROMs, disassembly, raw data, source maps). */
export const FORBIDDEN_FILE = /\.(db|sqlite3?|nes|fds|gb|gbc|gba|sfc|smc|nds|zip|7z|asm|inc|bin|json|map|py|ts|tsx)$/i;

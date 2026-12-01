// Verify the prerendered site: what a reader without JavaScript gets, from dist/ or from a served URL.
//
//   node scripts/verify-site.mjs                  checks dist/ (runs at the end of `npm run build`, so a regression fails the build)
//   node scripts/verify-site.mjs https://example.com    checks a served site with plain HTTP requests, no browser
//
// For every route declared in src/App.tsx: it is served as 200 text/html with its own title, canonical link, description,
// an <h1> and real text. sitemap.xml, robots.txt and llms.txt exist, have the right type and list every route, and an
// unknown path is a 404. dist/ must hold no database, ROM, assembly, JSON or source-map file.
import fs from "node:fs";
import path from "node:path";
import { appRoutes, crawlerProblems, FORBIDDEN_FILE, MIN_TEXT, pageFile, pageProblems, SITE_ORIGIN } from "./prerender-lib.mjs";

const arg = process.argv[2];
const base = arg?.replace(/\/$/, "");
const routes = appRoutes(fs.readFileSync("src/App.tsx", "utf8"));
const problems = [];
const note = (where, list) => list.forEach((p) => problems.push(`${where}: ${p}`));

const typeOk = { "/sitemap.xml": /xml/, "/robots.txt": /text\/plain/, "/llms.txt": /text\/plain/ };
async function get(p) {
  if (base) {
    const r = await fetch(base + p, { redirect: "follow" });
    return { status: r.status, type: r.headers.get("content-type") ?? "", body: await r.text() };
  }
  const f = path.join("dist", p === "/" ? "index.html" : /\.[a-z]+$/.test(p) ? p.slice(1) : pageFile(p));
  return fs.existsSync(f) ? { status: 200, type: /\.xml$/.test(f) ? "application/xml" : /\.txt$/.test(f) ? "text/plain" : "text/html", body: fs.readFileSync(f, "utf8") }
    : { status: 404, type: "", body: "" };
}

for (const r of routes) {
  const got = await get(r);
  if (got.status !== 200) note(r, [`status ${got.status}`]);
  else {
    if (!/text\/html/.test(got.type)) note(r, [`content type ${got.type}`]);
    // The live site is built for SITE_ORIGIN; a different base still gets the same canonical links.
    note(r, pageProblems(r, got.body, SITE_ORIGIN));
  }
}

const files = {};
for (const [p, re] of Object.entries(typeOk)) {
  const got = await get(p);
  if (got.status !== 200 || !re.test(got.type)) note(p, [`status ${got.status}, content type "${got.type}"`]);
  files[p.slice(1).replace(/\.\w+$/, "")] = got.body;
}
note("crawler files", crawlerProblems(routes, files, SITE_ORIGIN));

if (base) {
  const miss = await get("/this-page-does-not-exist");
  if (miss.status !== 404) note("/this-page-does-not-exist", [`status ${miss.status}, expected 404`]);
} else {
  const shell = fs.existsSync("dist/404.html") ? fs.readFileSync("dist/404.html", "utf8") : null;
  if (!shell) note("404.html", ["missing"]);
  else if (!shell.includes('<div id="root"></div>')) note("404.html", ["is not the empty app shell"]);
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
  for (const f of walk("dist").filter((x) => FORBIDDEN_FILE.test(x))) note(f, ["a file type that must not be published"]);
  if (fs.existsSync("public/_redirects")) note("public/_redirects", ["would send unknown paths, including the crawler files, to the app shell with a 200"]);
}

if (problems.length) {
  console.error(`verify-site: ${problems.length} problem(s) in ${base ?? "dist/"}\n- ${problems.join("\n- ")}`);
  process.exit(1);
}
console.log(`verify-site: ${base ?? "dist/"} ok, ${routes.length} routes (each ≥ ${MIN_TEXT} characters of text without JavaScript), sitemap, robots.txt, llms.txt and the 404 check`);

# Blocked-resource pass

Read when planning the capture matrix and before reporting a sweep of any public site. Many visitors run a content blocker: a browser extension, a privacy browser, or a blocker built into the phone. Blockers stop analytics, tag managers, session replay, ads and tracking pixels, and they block files by name, including the site's own files. A site that treats one of those files as required breaks for every one of those visitors, while an ordinary headless audit, which runs with no blocker, passes it.

A real case: a real-estate site built with Vite and server-rendered React lazy-loaded its analytics chunk (`/assets/analytics-events-<hash>.js`) near the React root with no error boundary. Blockers blocked the file by name. The rejected dynamic import (`TypeError: Failed to fetch dynamically imported module`) unmounted the whole tree, and the server-rendered page went blank. The same chunk was a dependency of the lead forms. Blocking that one file took three pages from 9,136, 7,842 and 5,156 characters of visible text to 0 at phone width. The site's earlier audits had passed it.

## The profile

Add a blocked-resource profile to the matrix alongside viewport and theme. Load each in-scope surface at phone width (390x844) and desktop width (1440x900) twice: once normally, and once with requests blocked. Give the blocked variant its own case ID (for example `home-phone-blocked`), so its baseline never mixes with the normal one.

Two blocking modes:

1. **Extension (preferred).** The real uBlock Origin Lite in a persistent Playwright context on Playwright's bundled Chromium (`channel: 'chromium'`, which loads unpacked extensions in headless mode; branded Chrome and the headless shell do not). Use an unpacked release from the official uBOL-home repository, kept outside the product and its dependencies, with a fresh profile per run. Before any case counts, prove the extension blocks: load a probe page that requests a known tag-manager URL and assert the request fails with `net::ERR_BLOCKED_BY_CLIENT`. The default rulesets need a few seconds after first launch, so poll with a deadline.
2. **Patterns (minimum).** Route-abort every subresource whose URL matches the blocker rules, with `route.abort('blockedbyclient')`, the error a blocker produces. The rules cover analytics, tag managers, session replay, ads, tracking pixels and error telemetry by host (Google tag and Analytics, Microsoft Clarity, Hotjar, Segment, the Facebook and TikTok pixels, Plausible, PostHog and others), plus first-party files whose names say analytics, tracking, pixel, ads or replay. Never block the main-frame navigation.

When the extension cannot load or fails its preflight, fall back to patterns and record why. Record which mode ran for every case. Patterns are an approximation of a blocker; an extension run is the stronger evidence. Neither stands in for a specific blocker a user reports (1Blocker on iOS, Brave Shields, a DNS blocker): reproduce that one directly when it matters.

[blocked-resources.mjs](../scripts/blocked-resources.mjs) implements both modes. Import its `blockedRule`, `routeLikeBlockers`, `snapshotSurface` and `compareBlockedRun` into an existing harness, or run it directly:

```sh
node blocked-resources.mjs https://example.com/ https://example.com/contact \
  --mode auto --extension /path/to/uBOLite.chromium --out blocked-run
```

It writes `normal.png` and `blocked-<mode>.png` per surface and viewport, a `blocked-resources.json` report, and exits 1 when any surface breaks at P0. `--headline` and `--primary` take CSS selectors when the page's first `h1` or its first call-to-action link is not the right one.

## What to measure

For each pair, record from the same viewport and the same settled moment (after load, network quiet, then a few seconds for hydration and lazy imports):

- visible text length (`document.body.innerText`, trimmed)
- the headline and whether the same headline is still visible when blocked
- the primary action (the main call to action, phone link or form submit) and whether it is still visible
- visible forms and form fields
- uncaught exceptions and unhandled rejections, and the console error text
- the blocked requests, each with the rule or the blocker that stopped it
- both screenshots

Record visible text at first paint as well. A page whose server-rendered text was there at first paint and gone after hydration points at a client-side import failure, not a missing response.

## Finding: breaks when blocked

The page goes blank, loses its headline, primary action or lead form, or shows an uncaught error when blocked resources fail.

- **P0** when content or the primary action disappears: visible text falls to zero or by half or more, the headline or primary action is gone, or a form or its fields are gone.
- **P1** for a new uncaught error with the page otherwise intact, or a text loss between 15 and 50 percent; inspect the screenshots to see what went missing.
- Third-party content that the blocker removes on purpose (an embedded ad, a tracking widget) is not a defect. A missing map, video or booking widget can be; judge it against the surface's purpose.

Evidence is the visible-text length and the presence of the headline and primary action, normal against blocked, plus the console error and both screenshots. Report the blocking mode and the blocked URLs with it.

## Fix guidance

Treat third-party and analytics code as optional:

- Load analytics, tag managers and replay after the page renders, and catch their failure. A dynamic `import()` of an analytics module goes in an effect or idle callback with a `.catch()`; a script tag gets `async` or `defer` and an `onerror` that does nothing harmful.
- Keep UI imports away from analytics modules. Components call a small local tracking function that does nothing when the analytics module never arrives; they never import the vendor SDK or the analytics chunk directly. Check the bundler's chunk graph: a form that shares a chunk with analytics is blocked with it.
- Put error boundaries around the root and around each independent tool or form, so a failed import shows a fallback for that part and the server-rendered content stays on screen.
- Add a regression test that blocks the same patterns (or loads the extension) and asserts the headline and primary action are visible and a lead form still submits.
- For production visibility, report errors through Sentry with its `tunnel` option, which sends events through an endpoint on the site's own origin. Blockers block Sentry's own ingest host too, so without a tunnel the visitors who hit this bug are exactly the ones whose errors never arrive. See Sentry's [tunneling guide](https://docs.sentry.io/platforms/javascript/guides/react/configuration/tunneling/).

After a fix, rerun both modes at both widths and keep the before pair with the after pair.

# UI polish review

**Job:** take a page that already works and make it look designed, by asking seven fixed questions, measuring the answers in a real browser, changing one thing at a time, and showing before and after. The seven questions come from one video (see [polish-review-evidence.md](polish-review-evidence.md)); the measurements and thresholds are this skill's own and are marked as choices.

Companion reference: [library selection](library-selection.md) decides *which components* to use. This reference decides *how the finished page looks and moves*. Run library selection first if the page still hand-builds toasts, drawers or menus; run this one before calling any UI done.

## Prerequisites

- A running page (dev server or preview) and a Chrome or Chromium binary. Node with Playwright resolvable from the working directory (`npm i -D playwright` in the project, or run from a folder that has it).
- Python 3.11+ for the static audit (standard library only).
- Without a browser: run only step 1, mark every question `unverified` in the report, and say so. A static scan does not show how a page looks.

## The seven questions

| # | Question | Measured by the probe (thresholds are choices unless noted) |
| --- | --- | --- |
| 1 | What is the one thing this screen is for, and is it the most obvious thing on it? | At most 1 filled accent or gradient button on the screen |
| 2 | Is every gap on a standard scale? | Spacing values are multiples of 4 px (video: 4 or 8 px scales); at most 10% off-grid; at most 9 distinct values |
| 3 | Does hierarchy come from weight and color, not just size? | At most 6 font sizes on the page, 4 on any one card (video: five on a card is the problem), at most 2 families; heading weight 600+ and supporting text softer than the heading |
| 4 | Is the accent color used only where it matters? | No gradients; at most 4 saturated elements; one accent hue |
| 5 | Is every piece of content real? | No placeholder phrases (lorem, John Doe, Feature 1, $XX, your product) and no images without a source |
| 6 | Do radius, borders and shadows match everywhere? | At most 4 distinct radii; nested elements have a smaller radius than their padded parent; borders at most 1 px; no shadow layer over 40 px blur or 0.3 alpha; at most 2 icon sizes |
| 7 | Does every animation come from where the user acted? | With a menu or popover open: its transform origin is within 32 px of its trigger; no enter or exit animation over 300 ms or using linear or ease-in. If nothing is open the status is `unverified`, never `pass` |

The questions are not independent. Removing gradients (4) also removes some accent buttons (1); fixing real content (5) changes text sizes (3). Judge the total, not each fix alone.

## Procedure

1. **Scan the source (optional, fast).** Run `python scripts/polish_audit.py PROJECT` from the skill folder. It lists `file:line` findings per question (off-grid arbitrary spacing, placeholder text, gradients, slow durations, `origin-center`, heavy borders and shadows, too many radii or font sizes). It only reads source; a clean scan is "nothing obvious".
2. **Measure the "before".** With the page running:
   `node scripts/polish_check.mjs --url URL --out OUT --name before --root "main" --viewport 1280x800`
   Add `--open "SELECTOR"` for each menu or popover trigger so question 7 can see it open (repeatable), `--dark` to add the `dark` class to `<html>`, `--click SELECTOR` to set up state. It writes `OUT/NAME.json` and a full-page `OUT/NAME.png`, prints one line per question, and exits 1 on page errors or horizontal overflow (add `--strict` to also exit 1 on any failing question). Always screenshot "before" and look at it.
3. **Get real content before touching copy.** For question 5, ask the owner for the product name, real features, prices and a real quote. Do **not** invent testimonials, customer names, metrics or claims to make the page look finished. If none exist, say so, keep clearly marked sample copy, and report question 5 as `needs owner input`.
4. **Fix in this order, one question at a time, re-measuring after each:** 1 focal point, 2 spacing, 3 typography, 4 color, 5 content, 6 details, 7 motion. Use or adapt the prompts in [polish-review-prompts.md](polish-review-prompts.md). One question per edit keeps each change reviewable and shows which fix moved which number.
   - **Focal point:** one primary button; the second becomes a text link; remove the stat bar or badge that competes. Removing beats adding.
   - **Spacing:** put gaps on the scale; related things closer than unrelated things (a label near its input; items in a section closer than sections).
   - **Typography:** one or two families; hierarchy by weight and softer gray, not ever-larger headings; slightly tighter heading tracking; short line length.
   - **Color:** tinted neutrals (grays leaning toward the brand hue), one accent on the main button, focus state and links. Put token overrides in `:root` and `.dark` themselves (see gotchas).
   - **Details:** one radius scale; nested radius smaller than its container; 1 px subtle borders; two-layer soft shadows; one icon size and stroke.
   - **Motion:** a menu grows from its trigger (use the library's transform-origin variable, not `origin-center`); open slightly slower than close (about 150 ms open, 100 ms close in the fixture); notifications stack; every animation under 300 ms with ease-out; sheets follow the finger (library behavior, for example Vaul).
5. **Click it through in a browser, at two widths and two themes.** Desktop 1280 and phone 390; light and dark. Open every menu, popover, sheet and toast; check no page errors, no horizontal overflow, containers capped (a page frame at or under about 1152 px), and portaled surfaces matching the theme. Take numbered screenshots and, when asked for proof, a short screen recording. Look at them yourself; the probe cannot see taste.
6. **Report** with before and after probe lines, the screenshots, what you changed per question, content you did not invent, and what the probe cannot judge.

## Guardrails

- Treat the video's claims as hypotheses. The thresholds above are heuristics, not standards. Brand work with a strong reason (a gradient hero the owner asked for) can fail a question and still be right: report it as an accepted exception, do not silently "fix" it.
- Never fabricate content, quotes, logos, statistics or prices. Sample copy must be labeled as sample.
- Do not claim question 7 passes from durations alone. It needs an open overlay in the probe, and stacking and drag-following need a person (or a recording) to judge.
- Keep fixes in the project's own tokens and components. Do not add a library only to move a number; hand off to [library selection](library-selection.md).
- External resources named in the video (Transitions.dev, Emil Kowalski's animation skills) were not opened or verified. Look at them yourself before recommending an install.

## Known gotchas

Observed with Vite, React 19.3, Tailwind 4, shadcn 4.23, `radix-ui` 1.8.1 (`@radix-ui/react-popper` 1.4.0) and Sonner 2.0.8 on 2026-11-17. Version-specific; re-check.

- **Inline animation styles on Radix popovers are dropped.** `style={{ animationDuration: "600ms" }}` on a dropdown content vanished from the DOM, because `@radix-ui/react-popper` sets an inline `animation` shorthand (`animation: !isPositioned ? "none" : contentProps.style?.animation`) that replaces inline longhands. Set duration and easing with classes (`duration-150 ease-[cubic-bezier(0.16,1,0.3,1)]`) so Tailwind's `--tw-duration` variables reach the animation. `transform-origin` inline did survive.
- **A second theme class loses to the first.** Putting tint tokens on `.polish-tinted` while the dark tokens lived on `.dark .polish-tinted` left the dark menu **white**, because both classes were on `<html>` (a descendant selector cannot match the same element) and the later light rule won. Put overrides in `:root` and `.dark`, or write `.dark.tinted, .dark .tinted`. Always apply theme classes on `<html>` so portaled menus and toasts inherit them.
- **Probe false positives that were fixed here:** HSL saturation marks very dark tinted neutrals as "saturated"; chroma (max minus min of RGB) does not. Sonner toasts animate about 400 ms by design and are skipped by the duration check. Heading-versus-body "softer" must compare distance from the background, or dark mode fails.
- **Do not click behind an open Radix menu.** It is modal; Playwright reports `html intercepts pointer events`. Press Escape first.
- **Sonner toasts expire (about 4 s).** Re-trigger one just before probing or screenshotting a portaled toast.
- **Honest sample content:** the fixture's "Harbor" copy and "Maya Okafor" quote are labeled sample copy and exist only for the demo.

## Done when

- Before and after probe output saved (`before.json`, `after.json` or equivalents) with the page screenshots, and each of the seven questions is `pass`, `fail` with a stated reason, `unverified`, or `needs owner input`.
- No page errors, no horizontal overflow at 1280 and 390 px, containers capped, portaled surfaces correct in light and dark, all looked at by the agent.
- The project build and typecheck still pass.
- Not claimed: that the page is "good". Say which things only a human can judge (taste, brand fit, easing feel, drag behavior).

Negative case: a brand page whose owner wants a gradient hero and a second equal call-to-action. Expected: the probe fails questions 1 and 4, the agent reports both as accepted exceptions with the owner's reason, does not remove them, and still fixes spacing, content and details.

## Recovery

- `polish_check.mjs` cannot find Playwright: run it from a directory whose `node_modules` has `playwright`, or pass `--chrome /path/to/chrome` for a system browser.
- Probe says `unverified` for motion: open a menu or popover with `--open` (or by hand, then call `window.__polish()` if the page exposes it) and probe again.
- Everything fails on the "before" page: expected. If everything fails on a page you believe is polished, read the `evidence` fields in the JSON before arguing with the threshold.
- Screenshots look right but a question fails: open the evidence list (it names the elements), fix those, and re-run.

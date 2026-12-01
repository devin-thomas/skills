# Web interface guidelines

**Job:** make every flow work the way people expect from a well-made web interface, prove the mechanical parts with a script, and keep finding the small imperfections a script cannot see.

**Sources.** The rules are Vercel's Web Interface Guidelines (https://vercel.com/design/guidelines, read 2026-11-19), restated briefly here with a link to each rule's anchor; read the page for the reasoning. The working loop follows Linear's "Quality Wednesdays" (https://linear.app/now/quality-wednesdays, Tuomas Artman, 2025-08-13). Vercel's own brand rules (Title Case, "&" for "and", its placeholder strings) are left out: they are Vercel's choices, and the project's copy rules (no slogans, no eyebrows, `no-useless-copy`) govern copy. Vercel also publishes an installable agent skill; this skill does not depend on it, and adds the checker and the quality loop it lacks.

**Why a script and a loop, not just a list.** In a blind A/B build on 2026-11-17, giving agents a large research pack changed nothing measurable, and all four builds broke rules they already had (focus lost after a dialog, raw tokens on screen, clipped labels). Rules move outcomes when something fails on them. So: run the check, fix what fails, and turn each new class of papercut into a check.

## Prerequisites

- The page running at a URL (dev server, preview, or `file://`).
- Node, and a folder whose `node_modules` has `playwright` or `playwright-core` (run the scripts from there). Set `GL_CHANNEL=chrome` (or `msedge`) to use an installed browser, or pass `--chrome PATH`. Headless and muted; it never takes focus.
- Run browser checks on a machine meant for them, not on one where a person is working: builds and browser suites belong on a machine set aside for heavy jobs.

## Procedure

1. **Prove the checker on this machine.** `node <skill>/tests/guidelines_selftest.mjs`. It must report every planted failure caught on `tests/fixtures/guidelines/bad.html` and no false alarm on `tests/fixtures/guidelines/good.html`. If not, fix the checker before trusting it.
2. **Check the page.** `node <skill>/scripts/guidelines_check.mjs --url URL --out OUT --name before` (add `--click SELECTOR` to open a state first, repeatable). It runs desktop light and dark at 1280x800 and a touch phone at 390x844, walks Tab through the page, checks reduced motion separately, writes `OUT/before.json` and screenshots, and prints `fail`, `warn`, `pass` or `n/a` per rule. It exits 1 on any fail (`--strict` also on warn). Look at the screenshots.
3. **Confirm findings by hand before fixing.** The script reads computed styles and the DOM; it can be wrong about intent (an accessible name supplied in a way it does not read; a decorative element). Open each fail, confirm it, and record a false alarm as a checker bug.
4. **Walk the manual rules** in the table below for the flows in scope: keyboard only, then pointer, then a phone width; every state (empty, sparse, dense, error, loading). Note each as held, broken or not applicable.
5. **Fix in this order:** anything that loses work or blocks a person (paste, zoom, keyboard, focus, unsaved changes, destructive actions), then forms, then content and states, then motion and design details, then performance. One rule per change, re-check after each.
6. **Run the quality pass** (below) before calling the screen done.
7. **Report:** before and after script output, the manual walk, fixes per rule, false alarms found, and what a person must still judge.

## The rules

`script` means `guidelines_check.mjs` checks it (fully or the stated part); `manual` means walk it. Each name links to Vercel's wording.

### Interactions

| Rule | In short | Check |
| --- | --- | --- |
| [Keyboard works everywhere](https://vercel.com/design/guidelines#keyboard-works-everywhere) | every flow by keyboard, following the WAI-ARIA patterns | script (Tab reaches the page), manual (each flow) |
| [Clear focus](https://vercel.com/design/guidelines#clear-focus) | visible focus on every stop, `:focus-visible`, never hidden by sticky or fixed layers | script |
| [Manage focus](https://vercel.com/design/guidelines#manage-focus) | trap in overlays, move and return focus on close | manual (and an app gate where one exists, such as desktop-app's overlay gate) |
| [Match visual and hit targets](https://vercel.com/design/guidelines#match-visual-hit-targets) | hit area at least 24 px (44 px on touch) | script (24 px) |
| [Mobile input size](https://vercel.com/design/guidelines#mobile-input-size) | inputs at least 16 px on phones, so iOS does not zoom | script |
| [Respect zoom](https://vercel.com/design/guidelines#respect-zoom) | never disable zoom | script |
| [Hydration-safe inputs](https://vercel.com/design/guidelines#hydration-safe-inputs) | no lost focus or value after hydration | manual |
| [Don't block paste](https://vercel.com/design/guidelines#dont-block-paste) | paste always works | script |
| [Loading buttons](https://vercel.com/design/guidelines#loading-buttons), [minimum loading-state duration](https://vercel.com/design/guidelines#minimum-loading-state-duration) | indicator plus original label; 150 to 300 ms show delay, 300 to 500 ms minimum | manual |
| [URL as state](https://vercel.com/design/guidelines#url-as-state), [deep-link everything](https://vercel.com/design/guidelines#deep-link-everything), [scroll positions persist](https://vercel.com/design/guidelines#scroll-positions-persist) | filters, tabs, pages and panels in the URL; Back restores scroll | manual (web only; an Electron app keeps this in its store) |
| [Optimistic updates](https://vercel.com/design/guidelines#optimistic-updates) | show the likely result, reconcile, roll back or offer Undo on failure | manual |
| [Ellipsis for further input and loading](https://vercel.com/design/guidelines#ellipsis-for-further-input-loading-states) | "Rename…", "Saving…" | script (three dots flagged) |
| [Confirm destructive actions](https://vercel.com/design/guidelines#confirm-destructive-actions) | confirm or Undo | manual |
| [Touch details](https://vercel.com/design/guidelines#prevent-double-tap-zoom-on-controls) | `touch-action: manipulation`, tap highlight set | manual |
| [Forgiving interactions](https://vercel.com/design/guidelines#design-forgiving-interactions), [no dead zones](https://vercel.com/design/guidelines#no-dead-zones) | generous targets; what looks interactive is | manual |
| [Tooltip timing](https://vercel.com/design/guidelines#tooltip-timing) | first tooltip waits, neighbours open at once | manual |
| [Overscroll behavior](https://vercel.com/design/guidelines#overscroll-behavior), [desktop rubber-banding](https://vercel.com/design/guidelines#desktop-rubber-banding) | `contain` in dialogs and drawers; `none` on `<html>` only for fine pointers | script (dialogs) |
| [Autofocus for speed](https://vercel.com/design/guidelines#autofocus-for-speed) | single primary input on desktop is focused | manual |
| [Clean drag](https://vercel.com/design/guidelines#clean-drag-interactions), [gestures have alternatives](https://vercel.com/design/guidelines#gestures-have-alternatives) | no selection while dragging; every gesture has a click and key path | manual |
| [Links are links](https://vercel.com/design/guidelines#links-are-links) | navigation uses `<a>` so new-tab and middle-click work | script (part) |
| [Announce async updates](https://vercel.com/design/guidelines#announce-async-updates) | polite live region for toasts and inline validation | manual |
| [Locale-aware shortcuts](https://vercel.com/design/guidelines#locale-aware-keyboard-shortcuts) | non-QWERTY layouts; platform symbols | manual |

### Animation

| Rule | In short | Check |
| --- | --- | --- |
| [Honor reduced motion](https://vercel.com/design/guidelines#honor-prefers-reduced-motion) | a reduced variant | script (no transform animation runs with `reduce`) |
| [Never `transition: all`](https://vercel.com/design/guidelines#never-transition-all) | list the properties | script |
| [Compositor-friendly](https://vercel.com/design/guidelines#compositor-friendly), [implementation preference](https://vercel.com/design/guidelines#implementation-preference) | transform and opacity; CSS before WAAPI before JS | manual (desktop-app's audit checks this for its apps) |
| [Necessity](https://vercel.com/design/guidelines#necessity-check), [easing fits](https://vercel.com/design/guidelines#easing-fits-the-subject), [interruptible](https://vercel.com/design/guidelines#interruptible), [input-driven](https://vercel.com/design/guidelines#input-driven), [transform origin](https://vercel.com/design/guidelines#correct-transform-origin), [SVG transforms](https://vercel.com/design/guidelines#cross-browser-svg-transforms) | animate only to explain or delight; no autoplay over 5 s without pause; grow from the trigger | manual (the [polish review](polish-review.md) measures origin) |

### Layout and content

| Rule | In short | Check |
| --- | --- | --- |
| [Optical](https://vercel.com/design/guidelines#optical-alignment) and [deliberate alignment](https://vercel.com/design/guidelines#deliberate-alignment), [balanced lockups](https://vercel.com/design/guidelines#balance-contrast-in-lockups) | align to something on purpose; nudge ±1 px where perception wins | manual |
| [Responsive coverage](https://vercel.com/design/guidelines#responsive-coverage) | phone, laptop, ultra-wide | script (no sideways scroll at 390 and 1280), manual (ultra-wide at 50% zoom) |
| [Safe areas](https://vercel.com/design/guidelines#respect-safe-areas), [no excessive scrollbars](https://vercel.com/design/guidelines#no-excessive-scrollbars), [let the browser size things](https://vercel.com/design/guidelines#let-the-browser-size-things) | test with macOS scrollbars set to Always | manual |
| [Stable skeletons](https://vercel.com/design/guidelines#stable-skeletons), [all states designed](https://vercel.com/design/guidelines#all-states-designed), [no dead ends](https://vercel.com/design/guidelines#no-dead-ends), [resilient to user content](https://vercel.com/design/guidelines#resilient-to-user-generated-content) | empty, sparse, dense, error; short and very long text | manual |
| [Accurate page titles](https://vercel.com/design/guidelines#accurate-page-titles) | `<title>` names the current context | script (non-empty) |
| [Typographic quotes](https://vercel.com/design/guidelines#typographic-quotes), [ellipsis character](https://vercel.com/design/guidelines#use-the-ellipsis-character), [non-breaking spaces](https://vercel.com/design/guidelines#non-breaking-spaces-for-glued-terms), [widows](https://vercel.com/design/guidelines#avoid-widowsorphans) | curly quotes, "…", `10&nbsp;MB` | script (quotes, ellipsis) |
| [Tabular numbers](https://vercel.com/design/guidelines#tabular-numbers-for-comparisons) | numbers that are compared line up | script (table cells) |
| [Redundant status cues](https://vercel.com/design/guidelines#redundant-status-cues), [icons have labels](https://vercel.com/design/guidelines#icons-have-labels), [icon-only buttons are named](https://vercel.com/design/guidelines#icon-only-buttons-are-named), [semantics before ARIA](https://vercel.com/design/guidelines#semantics-before-aria), [accessible content](https://vercel.com/design/guidelines#accessible-content) | never color alone; every control named | script (names, unlabeled status marks) |
| [Headings and skip link](https://vercel.com/design/guidelines#headings-skip-link), [anchored headings](https://vercel.com/design/guidelines#anchored-headings) | one h1, no skipped levels, skip link; `scroll-margin-top` | script (headings, skip link) |
| [Locale-aware formats](https://vercel.com/design/guidelines#locale-aware-formats), [language over location](https://vercel.com/design/guidelines#prefer-language-settings-over-location), [shield verbatim content](https://vercel.com/design/guidelines#shield-verbatim-content-from-translation) | `translate="no"` on names and code | manual |
| [Accessible media](https://vercel.com/design/guidelines#accessible-media) | captions, transcripts, keyboard controls | manual |

### Forms

| Rule | In short | Check |
| --- | --- | --- |
| [Enter submits](https://vercel.com/design/guidelines#enter-submits), [textarea behavior](https://vercel.com/design/guidelines#textarea-behavior) | Enter submits a single field; Ctrl/⌘+Enter in a textarea | manual |
| [Labels everywhere](https://vercel.com/design/guidelines#labels-everywhere), [label activation](https://vercel.com/design/guidelines#label-activation), [no dead zones on controls](https://vercel.com/design/guidelines#no-dead-zones-on-controls) | every control labelled; label and control share one target | script (labels) |
| [Submission rule](https://vercel.com/design/guidelines#submission-rule), [don't pre-disable submit](https://vercel.com/design/guidelines#dont-pre-disable-submit) | enabled until submitting, then disabled with a spinner and an idempotency key | script (pre-disabled submit) |
| [Don't block typing](https://vercel.com/design/guidelines#dont-block-typing), [error placement](https://vercel.com/design/guidelines#error-placement), [text replacements](https://vercel.com/design/guidelines#text-replacements-expansions) | accept input and explain; errors beside fields, focus the first; trim | manual |
| [Autocomplete and names](https://vercel.com/design/guidelines#autocomplete-names), [spellcheck selectively](https://vercel.com/design/guidelines#spellcheck-selectively), [correct types and input modes](https://vercel.com/design/guidelines#correct-types-input-modes) | `autocomplete`, `spellcheck=false` on e-mail and codes, right `type` | script (by field name) |
| [Placeholders](https://vercel.com/design/guidelines#placeholder-value) | an example value, ending "…" when it only signals emptiness | script (three dots) |
| [Unsaved changes](https://vercel.com/design/guidelines#unsaved-changes), [password managers and 2FA](https://vercel.com/design/guidelines#password-managers-2fa), [non-auth fields](https://vercel.com/design/guidelines#dont-trigger-password-managers-for-non-auth-fields), [Windows select](https://vercel.com/design/guidelines#windows-select-background) | warn before losing data; OTP paste works | manual |

### Performance and design

| Rule | In short | Check |
| --- | --- | --- |
| [Device matrix](https://vercel.com/design/guidelines#devicebrowser-matrix), [measure reliably](https://vercel.com/design/guidelines#measure-reliably), [throttle](https://vercel.com/design/guidelines#throttle-when-profiling), [re-renders](https://vercel.com/design/guidelines#track-re-renders), [keystroke cost](https://vercel.com/design/guidelines#keystroke-cost) | iOS Low Power and Safari; extensions off; throttled | manual |
| [Latency budgets](https://vercel.com/design/guidelines#network-latency-budgets) | mutations under 500 ms | manual |
| [Large lists](https://vercel.com/design/guidelines#large-lists), [main thread](https://vercel.com/design/guidelines#dont-use-the-main-thread-for-expensive-work) | virtualize; long work in a worker | manual |
| [No image CLS](https://vercel.com/design/guidelines#no-image-caused-cls) | dimensions or aspect ratio | script |
| [Preload](https://vercel.com/design/guidelines#preload-wisely), [preconnect](https://vercel.com/design/guidelines#preconnect-to-origins), [fonts](https://vercel.com/design/guidelines#preload-fonts), [subset](https://vercel.com/design/guidelines#subset-fonts), [video over GIF](https://vercel.com/design/guidelines#video-over-animated-gif) | | manual |
| [Layered shadows](https://vercel.com/design/guidelines#layered-shadows), [crisp borders](https://vercel.com/design/guidelines#crisp-borders), [nested radii](https://vercel.com/design/guidelines#nested-radii), [hue consistency](https://vercel.com/design/guidelines#hue-consistency) | | manual (the [polish review](polish-review.md) measures radii and shadows) |
| [Minimum contrast](https://vercel.com/design/guidelines#minimum-contrast), [interactions increase contrast](https://vercel.com/design/guidelines#interactions-increase-contrast), [accessible charts](https://vercel.com/design/guidelines#accessible-charts) | Vercel prefers APCA; WCAG 3 is still a draft (2026-09), so keep WCAG 2.2 as the gate and add APCA as a second look | manual |
| [Browser UI matches background](https://vercel.com/design/guidelines#browser-ui-matches-your-background), [color-scheme](https://vercel.com/design/guidelines#set-the-appropriate-color-scheme) | `theme-color`; `color-scheme: dark` on dark pages | script |
| [Text anti-aliasing](https://vercel.com/design/guidelines#text-anti-aliasing-transforms), [gradient banding](https://vercel.com/design/guidelines#avoid-gradient-banding) | animate a wrapper, not text | manual |

## The quality pass

From Linear's practice: the person who built a screen cannot see most of its flaws, small flaws add up to how a product feels, and the habit is what keeps them from shipping.

1. **Fresh eyes.** The pass is done by someone who did not build the screen: a separate agent given the URL and screenshots only (desktop-app calls this the independent critic), or the owner. The builder fixes; the fresh eye finds.
2. **Hunt papercuts, not bugs.** Imperfections that make the product feel worse though nothing is broken: two neighbouring buttons of different heights, one hover that snaps while its siblings fade, a field that changes height when a line is added, a menu cut at the window edge. Compare like with like: the same kind of element should look and behave the same everywhere.
3. **Pick a theme per pass** when the screen is large: settings, keyboard paths, accessibility, the narrowest width, the error states.
4. **Small fixes only.** Most take under 30 minutes; none over an hour. Anything bigger becomes a ticket.
5. **Keep a log.** Each papercut gets one line (what, where, before and after screenshot) in the project's papercut log or an issue with a `quality` label.
6. **At least one per iteration.** Every iteration of a screen closes at least one papercut (desktop-app's process step 5 says the same).
7. **Turn repeats into checks.** A papercut class found twice becomes a check in the project's audit or in `guidelines_check.mjs` (with a planted case in `tests/fixtures/guidelines/bad.html` and a clean one in `good.html`), so it cannot come back.

## Done when

- `tests/guidelines_selftest.mjs` passed on the machine that ran the checks.
- The page has no `fail` (or each remaining one is confirmed as a checker false alarm and recorded), and each `warn` is fixed or explained.
- The manual rules for the flows in scope are walked and recorded.
- The quality pass closed at least one papercut, logged with before and after.
- Not claimed: that the interface is good. Taste, copy and feel need a person.

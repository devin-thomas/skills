# Component patterns

**Job:** pick the right component for each need, build it so it behaves the way people expect, and prove the mechanical parts with a script. The reference is Geist, Vercel's design system (https://vercel.com/geist, read 2026-11-19, 82 pages). It is a source for structure and behaviour only.

**Sources and limits.**
- Take: which component fits which job, thresholds, focus and key behaviour, ARIA, state handling, copy patterns, and the shape of its colour, type and elevation systems.
- Do not take: Vercel's colors, logos, brand names, typeface choice or look, and no "Vercel-style" page. The brand terms forbid using the marks in other products. Apply the project's own tokens and brand (the desktop-app starter has its own tokens).
- Copy follows the project's rules, not Geist's house style. Geist writes Title Case labels; do not impose it. No slogan headings, no eyebrow labels, no "X, not Y" taglines, plain names for headings (`no-useless-copy`).
- The full per-component contracts (every rule, grouped by family, with `GEIST-` ids) are in [component-contracts.md](component-contracts.md); the foundations in [component-foundations.md](component-foundations.md).

**Why a script and a loop.** A blind A/B build on 2026-11-17 showed a large reading pack changed nothing; rules move results when a check fails on them. So this file is short: choose with the tables, build to the contract, run the checker, fix what fails.

## Choosing the component

Geist names differ from common usage: its **Switch** is a segmented control of 2 to 3 views (radio semantics), its **Toggle** is the on/off control, its **Drawer** is a mobile bottom sheet, its **Sheet** is a non-modal side panel, its **Pagination** is previous and next links between sibling pages.

### Loading

| Situation | Use | Rules of thumb |
| --- | --- | --- |
| Data fills a layout you know (rows, cards, profile) | Skeleton | Same width, height and shape as the final content (avatar round, button and chip rounded, image square); `aria-busy="true"` on the region; nothing focusable inside; no shimmer under reduced motion |
| One action in flight, about 1 to 3 s | Spinner, or the button's own loading state | Mount only when the action starts; trigger stays focusable with `aria-busy`; name the work after about 1 s |
| Short wait inside a sentence | Loading dots | After a present participle ("Saving"), never after a done verb; polite live region on the wrapper; no second animation beside it |
| Total is known (uploads, steps, batch) | Progress bar | Real max, a name, text with units, no "complete" at 100%; update the announced value about once a second |
| Usage against a fixed limit, read at a glance | Gauge (circle) | Same warn and error thresholds as the rest of the product (80 and 95 percent here), also said in words |

### Boolean, multiple and exclusive choices

| Need | Use | Not |
| --- | --- | --- |
| One setting that applies at once | Toggle (switch role) named for what is true when on | Checkbox |
| Pick several, group opt-ins, "I agree" acknowledgments, row selection | Checkbox (indeterminate only for a parent of a partial set) | Toggle |
| 2 to 3 views of one surface | Segmented control (Geist Switch) | Tabs |
| One of 2 to 6 where seeing all matters | Radio group | Select |
| One of 2 to 6 with description, icon or badge | Choicebox tiles (4 to 6 cap) | Radio |

### Choosing from a list

| List | Use |
| --- | --- |
| Short and fixed, up to about 10 | Select (group with optgroup past about 10) |
| Large and known, typing helps | Combobox (empty text names the query; Enter does not submit the form while open) |
| Several values | Multi-select (shows a count, or the name when one) |
| Free text, no list | Input; multi-line is Textarea |
| Fixed range, proximity matters more than precision | Slider, plus a number field when exact values matter |

### Overlays

| Need | Use |
| --- | --- |
| A decision that must block the page | Modal |
| Delete, rotate, revoke, disconnect, downgrade, turn security off | Destructive-action modal with type-to-confirm (drop the "cannot be undone" band if reversible) |
| Detail beside a page that should stay usable (desktop) | Sheet (non-modal, visible Close, Escape) |
| Short task or filter on a small viewport | Drawer (bottom, small screens only, swipe and tap-out dismiss unless dirty) |
| Never | Confirm destructive actions in a sheet or drawer: the page stays live and weakens the signal |

### Messages

| Message | Use |
| --- | --- |
| Persistent, about one field, card or section | Note (one action, no dismiss, one per concept) |
| Page or system wide announcement | Banner |
| Project-wide state that needs resolving (billing, rollback, attack mode) | Project banner (not dismissible, always has the resolving action, one at a time) |
| Brief confirmation of what the person just did | Toast (one per flow, auto-dismisses; undo toast lives 5 to 10 s with one Undo) |
| Field validation | Inline text under the field, never a toast |
| A section or page failed to load | Block error with Try Again and a copyable ID for system faults |
| Billing, permission or build failure needing follow-up | A persistent row with the recovery step, not a toast alone |

### Labels and hints

| Need | Use |
| --- | --- |
| Short scannable status, tier, environment or role next to the thing | Badge (static, one per row, color from meaning, never the only cue) |
| A small fixed lifecycle set with a colored dot | Status dot (no extra spinner, hidden from assistive tech when text beside it names the state) |
| A link-like tag | Pill, or a small button for filter chips |
| Why a control exists or is limited, one sentence | Tooltip (~150 ms delay, hover and focus, never the only place for an action) |
| Helper text for a field | Text under the field wired with `aria-describedby` |
| 2 to 4 facts about an entity on hover or focus | Context card (at most one action, never destructive) |

### Menus and commands

| Need | Use |
| --- | --- |
| Actions for one resource behind a visible trigger | Menu (about 10 items; sections beyond) |
| Secondary row actions past one or two buttons | Dots menu |
| Right-click or long-press shortcut | Context menu (never the only path; mirror every item visibly) |
| App-wide search and actions | Command menu on Ctrl+K or Cmd+K (pages above about 30 items) |
| A default action plus 1 to 4 close variants | Split button |

### Paging and truncation

| Need | Use |
| --- | --- |
| Previous and next between sibling pages | Pagination links (hide the missing direction, do not disable it) |
| Append more rows to a data set | Load-more button (full width, one request at a time) |
| Reveal the rest of one long list | Show more (5 to 10 rows visible, count in the label) |
| Prose, headings | End truncation |
| Paths, URLs, IDs, hashes, long names | Middle truncation: one "…", full value in the accessible name and on copy |

## Component contracts

Short contracts for the components people build most; each line is checkable. The rest are in [component-contracts.md](component-contracts.md).

- **Button.** A real `<button>` for actions, a link for navigation. Icon-only buttons have an `aria-label` naming action and target ("Copy deployment URL"); a button with visible text keeps that text as its name. Loading keeps focus and sets `aria-busy`. A disabled button has a tooltip saying why. Label is verb + noun, never "Submit", "OK" or "Confirm".
- **Input and textarea.** Visible label tied by `for`/`id`. Placeholder is an example value, not an instruction. Helper text is a sibling wired by `aria-describedby`; validation runs on blur, names the field and constraint, ends with a period, no "please". Trim on submit so whitespace cannot pass required. Stays focusable while saving. A labelled field is never wrapped in a tooltip. Escape clears a search field.
- **Select and combobox.** Label always visible. Select under about 10 options. Combobox: arrows move the active option (`aria-activedescendant`), Enter does not submit the form while open, async results keep the list mounted with a loading row, empty text echoes the query, focus stays inside the popover in a modal.
- **Checkbox, radio, toggle, switch (segmented).** Groups sit in a fieldset with a legend. Radio: arrows move and skip disabled, Tab leaves. Checkbox row select: `aria-label` "Select {name}". Required acknowledgment validates on submit. Toggle has an accessible name and persists immediately with a toast; its description explains the on state only. Segmented control: shared `name`, exactly one checked, width does not change on selection. Disabled options say why.
- **Tabs.** At most 7 on desktop, 4 on a phone, extras in a menu. Left and Right move focus, Enter or Space activates. Active tab is in the URL and survives reload. No counts in the title (use a badge, hidden at zero). A tablist with no heading nearby has `aria-label`.
- **Menu family.** Opens on click, never hover. Up, Down, Home, End move; Enter or Space activates; Escape and outside click close; focus returns to the trigger. Does not close on hover-out. Flips to stay in the viewport. Destructive items last behind a divider. An item ends in "…" only when it opens a dialog. Context menu: Shift+F10 or the Menu key opens the same menu, and the native menu is suppressed only on the trigger.
- **Modal, sheet, drawer.** `aria-labelledby` points at the title. Focus moves in, stays in while tabbing, and returns to the trigger on close. Escape closes (a dirty form may gate it). Body scroll is restored when it closes. Plain destructive modal focuses Cancel. Sheet has a visible Close.
- **Destructive flow.** Title and primary label are the same verb + noun. The primary stays disabled until the typed text equals the phrase exactly (case and spaces count). Prompt shows the phrase verbatim; the input has `translate="no"`, `spellcheck="false"`, `autocomplete="off"`, `autocapitalize="off"`. Focus lands on the input (or Cancel); Enter does nothing while the gate is shut. While loading, both buttons are disabled and the dialog stays open; on error it stays open with the message under the input and focus inside. The success toast mirrors the verb ("Delete project" then "Project deleted").
- **Toast.** Region is `aria-live="polite"` (assertive only for blocking errors). One toast at the end of a flow. Undo only when rollback is safe, 5 to 10 s, one button. No navigation links inside. Field errors are not toasts.
- **Tooltip.** Opens on hover and focus after about 150 ms; Escape closes and returns focus. One sentence, says why, not what; never repeats the label; no actions inside. Icon-only triggers have their own `aria-label`.
- **Empty state.** One primary action, a second only for a real second path. Actions are buttons or links in tab order. A no-results state echoes the single query in curly quotes. The description adds information beyond the title. Error variant has a copyable request ID and Try Again. A tour never starts by itself and has Skip. Announce after async filtering with a polite region.
- **Error.** Says what happened, then what to do. Title names the failed resource. System faults show a stable ID in monospace inside a collapsed details element. Recovery is a real action; no background retry. Route-level errors focus Try Again.
- **Loading.** See the table above; also: no spinner in the DOM when idle, skeleton dimensions equal the content, reduced motion turns off shimmer and dots.
- **Table.** Semantic table. Unknown value is "—". Numeric columns use tabular figures. Sort headers are buttons that announce the next state. Empty list shows an empty state outside the table. Relative times become dates after 7 days.
- **Pagination and show more.** Pagination labels read "Go to previous page: {title}" (the component supplies it; titles carry no arrows or "Page N"). Show more is a button with `aria-expanded` and `aria-controls`, moves focus to the first new row, keeps hidden rows in the DOM for short lists.
- **Middle truncate.** Single "…" character, never nested in a CSS ellipsis container, copy yields the full string, full value in the accessible name.
- **Copy button and snippet.** A real button with a name; after activation the clipboard holds exactly the configured text and the control shows a copied state. A snippet holds one command and no leading "$" when the prompt is drawn for you; secrets stay masked, and copying does not reveal them.
- **Keyboard glyphs.** Modifier glyphs come from props so the platform swaps (Ctrl on Windows and Linux, the command symbol on macOS); one key per element, punctuation outside it; the small size inside menus and tables.

## Foundations as patterns

Build these in the project's own tokens; the numbers are Geist's, the colors are not. Detail in [component-foundations.md](component-foundations.md).

- **Colour scale.** Per hue, 10 steps with fixed roles: 1 to 3 component fills (rest, hover, active), 4 to 6 borders (rest, hover, active), 7 to 8 strong fills (rest, hover), 9 secondary text and icons, 10 primary text and icons. Two backgrounds: the default surface and a rarely used secondary. Gray is the default for text, fills, borders and dividers; translucent grays only where the background must show through (overlays, shadows). Hover and active move up one step in the same group. Draw a border once; do not stack two translucent borders on a shared edge. Shadows are translucent.
- **Type ladder.** A closed set of sizes: 72, 64, 56, 48, 40, 32, 24, 20, 18, 16, 14, 13, 12 px, grouped as heading, label (one line), copy (multi-line, taller line height) and button. Body is 14, secondary 13, button 14 (12 only inside an input), inline code 13 mono, uppercase 12 only for tertiary text in dense views. Tabular figures wherever digits line up.
- **Elevation.** Eight named levels instead of ad hoc shadows: four on the page (base, small, medium, large, radius 6, 6, 12, 12) and four above it (tooltip 6, menu 12, modal 12, full screen 16). One level per element; only tooltips get a pointer stem. Check both themes.
- **Grid.** Visible-guide layouts set rows and columns at three breakpoints, mark guides decorative, keep guide contrast at 3:1 or more, never nest, and use a plain CSS grid when no guides show.

## Copy patterns

- Actions are verb + noun naming what happens ("Deploy project", "Invite member"); no bare "Submit", "OK", "Confirm" or "Continue". Mode switches can end in "instead".
- A toast mirrors its button: "Delete project" then "Project deleted". Completion reads "{Noun} {past participle}" ("Domain added") with no "successfully", and no trailing period for one sentence.
- Errors say what happened, then the next step ("Couldn't verify the domain. Try again."). "Couldn't" and "Can't" for the person's own state, "Failed to" for system faults. Not "Unable to", "Oops", "Unfortunately", "We're sorry", "Something went wrong".
- Validation names the field and the constraint, ends with a period, and has no "please" ("Project name is required.").
- Placeholders show an example ("my-project"), never "Enter your project name". Helper text is one sentence.
- Unknown values show "—", never "N/A", "null" or an empty cell. Waiting text uses the ellipsis character ("Saving…"), not three periods.
- Irreversible actions say so: "{Resource} cannot be undone." Disabled controls say why in a tooltip or helper text.
- Casing, headings and slogans follow the project's copy rules, not Geist's Title Case.

## Procedure

1. **Prove the checker on this machine.** `node <skill>/tests/component_selftest.mjs` (from a folder whose `node_modules` has `playwright` or `playwright-core`; headless, muted, takes no focus; run it on a machine meant for heavy jobs). It must catch every planted failure on `tests/fixtures/components/bad.html` and raise nothing on `tests/fixtures/components/good.html`. If not, fix the checker first.
2. **Choose** each component with the tables above, and respect what the project already uses.
3. **Implement the contract** in the project's tokens. Open [component-contracts.md](component-contracts.md) for the family when a line is not enough.
4. **Run the checker** on every state with a component in it: `node <skill>/scripts/component_check.mjs --url URL --out OUT --name before [--click SELECTOR]... [--open TRIGGER]...`. `--open` reloads the page, clicks the trigger and tests the dialog that appears (name, focus trapped, Escape closes, focus returns). Run it once per trigger or add several `--open`. It prints fail, warn, pass or n/a per rule and exits 1 on any fail (`--strict` also on warn).
5. **Confirm each finding by hand.** The script reads the DOM and computed styles; it can miss intent. A warn is a question. Record a false alarm as a checker bug.
6. **Fix, re-run, and record exceptions.** Where a rule is broken on purpose, write the reason next to the code and in the report. Known case: a type-to-confirm submit is disabled until the text matches, which the [interface guidelines](interface-guidelines.md) checker flags as a pre-disabled submit; here it is the intended gate.
7. **Walk the manual rows** in the table below for the components in scope, with keyboard only, then pointer, then a phone width.
8. **Report** before and after output, manual walk results, exceptions and false alarms.

## Checks

`script` rules are in `scripts/component_check.mjs`. Ids in the last column point to the full rule text in [component-contracts.md](component-contracts.md).

| Rule id | Rule | Check | Geist ids |
| --- | --- | --- | --- |
| `dialog-named` | A dialog has an accessible name | script | modal-4, sheet-5 |
| `dialog-focus-trap` | Focus is inside on open and stays inside while tabbing | script (`--open`) | modal-3, drawer-3, sheet-3 |
| `dialog-escape-closes` | Escape closes the dialog | script (`--open`) | sheet-2, drawer-3 |
| `dialog-focus-return` | After closing, focus is on the trigger | script (`--open`) | modal-3, sheet-3, drawer-3 |
| `alertdialog-initial-focus` | Initial focus is not on the destructive button | script | modal-2, destructive-action-modal-2 |
| `type-to-confirm-translate` | The confirmation field has `translate="no"` (and spellcheck, autocomplete off) | script | destructive-action-modal-4, destructive-confirmation-input-2 |
| `toast-live-region` | Toasts sit in a live region | script | toast-3 |
| `loading-aria-busy` | Skeletons and spinners sit in `aria-busy="true"` | script | skeleton-3, spinner-4 |
| `progress-value` | Progress has a name, a real max, a value within it | script | progress-1, gauge-1 |
| `tabs-count` | At most 7 tabs per row | script (warn) | tabs-1 |
| `icon-only-buttons-named` | Icon-only buttons have an `aria-label` | script | button-1, tooltip-3 |
| `button-label-matches-text` | An `aria-label` on a text button contains its text | script (warn) | button-2 |
| `copy-error-tone` | No "Oops", "Unfortunately", "We're sorry", "Something went wrong"; "Unable to" warns | script | error-1 |
| `copy-successfully` | No "successfully" | script (warn) | toast-1 |
| `copy-please-validation` | No "please" in validation or helper text | script (warn) | input-4, textarea-3 |
| `table-unknown-values` | Unknown cells are "—", never null, undefined, N/A | script | table-1 |
| `select-combobox-candidate` | A flat select over 10 options is a combobox or grouped | script (warn) | select-1, combobox-8 |
| Menu keys and flip | Arrow, Home, End, Escape, outside click, flip at edges | manual | menu-1 to 3, context-menu-6 |
| Disabled controls explain themselves | Tooltip or helper text names the reason | manual | button-6, checkbox-6, radio-5 |
| Tab and URL state | Active tab and filters survive reload | manual | tabs-2, filter-params-1 |
| Gate behaviour | Primary stays disabled until exact match; Enter does nothing early | manual | destructive-action-modal-1, 7 |
| Copy review | Verb + noun, toast mirrors button, errors name the next step | manual | button-7, toast-4, error-4 |
| Thresholds | Undo toast 5 to 10 s, tooltip about 150 ms, tabs 4 on phone | manual | toast-2, tooltip-1, tabs-1 |

## Done when

- `tests/component_selftest.mjs` passed on the machine that ran the checks.
- The page has no `fail` (or each is confirmed as a checker false alarm and recorded) and each `warn` is fixed or explained.
- The manual rows are walked for the components in scope.
- Not claimed: that the interface is good. Taste, brand and copy tone need a person.

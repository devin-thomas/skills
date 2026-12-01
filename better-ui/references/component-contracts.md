# Component contracts

Every useful rule from the 82 Geist page notes, paraphrased and merged where several pages say the same thing, grouped by family. Source: https://vercel.com/geist, read 2026-11-19. Ids (`GEIST-<page>-n`) name the Geist page (`https://vercel.com/geist/<page>`) and the note's number on it. Mark: **[script]** means `scripts/component_check.mjs` checks it. Geist's Title Case rules for labels and headings are Vercel's house style and are left out; the project's copy rules govern. Geist-specific names: Switch is a 2 to 3 option segmented control, Toggle is on/off, Drawer is the mobile bottom sheet, Sheet is the non-modal side panel.

## Actions

### Button
- Icon-only buttons have an `aria-label` that names the action and its target, not the icon. [script] (GEIST-button-1)
- A button with visible text carries no `aria-label` that overrides it. [script, mismatch only] (GEIST-button-2)
- Labels name what happens as verb + noun; no bare "Submit", "OK", "Confirm". (GEIST-button-3, GEIST-button-7)
- State changes use `<button>`; navigation uses a link. A link styled as a button keeps link semantics. (GEIST-button-4)
- Loading keeps the button focusable, sets `aria-busy`, and keeps the label; do not swap in a separate spinner. (GEIST-button-5, GEIST-spinner-1, GEIST-spinner-4)
- A disabled button has a tooltip stating why; disable only when the action is impossible now. (GEIST-button-6)
- Destructive buttons use the error style and a verb + noun label that the toast repeats. (GEIST-button-7)
- Default text size 14 px; a button inside an input uses 12 px. (GEIST-button-8, GEIST-typography-3)

### Split button
- The first menu item repeats the visible primary label exactly. (GEIST-split-button-1)
- The caret has its own `aria-label` naming the set of options; it is the only label speech hears. (GEIST-split-button-2)
- The primary is never a destructive type. (GEIST-split-button-3)
- 1 to 4 variants besides the primary; destructive ones last after a divider. (GEIST-split-button-4)
- Menu items are verb + noun. (GEIST-split-button-5)
- Align the menu to the end only when the button is flush right.

### Copy button, text with copy button, snippet
- After activation the clipboard holds exactly the configured string and the control visibly changes to a copied state. (GEIST-copy-button-1)
- It is a real button, reachable by Tab, activated by Enter or Space, with a name. (GEIST-copy-button-2)
- A snippet never starts with "$" when the component draws the prompt; non-shell content turns the prompt off so shown equals copied. (GEIST-snippet-1, GEIST-snippet-2, GEIST-code-block-3)
- One command per snippet; longer scripts go in a code block. (GEIST-snippet-3)
- Secret values are masked by default; copying does not reveal them; the masked value has a name such as "API key hidden, ending in QY6e". (GEIST-snippet-4)
- Empty-state placeholder: sentence case, no period, no "please". (GEIST-snippet-5)
- In a narrow container give a snippet an explicit width so the page does not scroll sideways. (GEIST-code-2)

### Keyboard input (key glyphs)
- Modifiers come from props or a platform check so Windows and Linux show Ctrl and macOS shows the command glyph; never hard-code "Cmd+K". (GEIST-keyboard-input-1, GEIST-keyboard-input-2)
- One key token per element (a letter, digit or named key like Enter, Esc); punctuation and "or" stay outside it. (GEIST-keyboard-input-3, GEIST-keyboard-input-5)
- Use the small size inside menu rows, command items and table cells. (GEIST-keyboard-input-4)
- In long prose, write the shortcut as plain text so it survives copy.

## Inputs and forms

### Label
- Every control has a `<label>` bound by `for` or wrapping; clicking it focuses the control. (GEIST-label-1, GEIST-label-3, GEIST-input-1)
- Casing is changed only for ordinary labels; text that must stay verbatim (identifiers, confirmation phrases) keeps its casing. (GEIST-label-2)

### Input
- Placeholder is an example value, never "Enter..." or "Type...". (GEIST-input-2)
- Validation runs on blur, not on each keystroke. (GEIST-input-3)
- Validation and helper text end with a period and have no "please". [script] (GEIST-input-4)
- Trim leading and trailing whitespace before submit. (GEIST-input-5)
- Escape clears a search input. (GEIST-input-6)
- Helper text is a sibling referenced by `aria-describedby`. (GEIST-input-7)
- A labelled input is not wrapped in a tooltip trigger; put the hint on a sibling icon button so the label is still announced. (GEIST-input-8, GEIST-select-4)
- The field stays focusable while saving unless typing is impossible. (GEIST-input-9)
- Search inputs name their scope in the placeholder; do not embed a search input in an unrelated form.

### Textarea
- Validation on blur; the error replaces the helper text. (GEIST-textarea-1)
- Whitespace-only text fails required. (GEIST-textarea-2)
- Errors name the field, end in a period, omit "please" [script]; placeholders are examples. (GEIST-textarea-3, GEIST-textarea-4)
- Helper text is a sibling referenced by `aria-describedby`. (GEIST-textarea-5)
- Give a generous default row count; keep the primary action above the fold.

### Clearable input and search input
- Escape in a focused field empties it; the clear action fires its callback once per clear. (GEIST-clearable-input-1, GEIST-clearable-input-2)
- A disabled field cannot be cleared. (GEIST-clearable-input-3, GEIST-search-input-3)
- Show an "Esc" key hint next to the clear control; show a Ctrl or Cmd + K hint only when the field opens the palette. (GEIST-clearable-input-4, GEIST-search-input-2)
- A search input shows a magnifier prefix, a clear button once there is text, and a visible loading indicator while searching. (GEIST-search-input-1, GEIST-search-input-4)

### Select
- Fewer than about 10 options; longer lists are grouped (native optgroup) or become a combobox. [script, warn] (GEIST-select-1)
- Placeholder is action-oriented ("Select a framework"), not "Choose one" or "Pick". (GEIST-select-2)
- Validation on blur; the message names the field and ends with a period. (GEIST-select-3)
- Options use the canonical spelling of brand names. (GEIST-select-5)
- A visible label tied to the control. (GEIST-select-6)

### Combobox
- Visible label by `for`/`id` or an `aria-label`; placeholders are specific hints, not a bare "Search…" and not the label restated. (GEIST-combobox-1, GEIST-combobox-6)
- Empty text names the query: no {items} match "{query}". (GEIST-combobox-2)
- Enter does not submit the parent form while the list is open. (GEIST-combobox-3)
- Arrow keys move the active option (`aria-activedescendant` changes). (GEIST-combobox-4)
- Async loading keeps the list mounted and shows a loading state. (GEIST-combobox-5)
- Inside a modal, focus stays in the popover, the list does not pop open on modal open, and no second portal is added. (GEIST-combobox-7)
- A short fixed list should be a Select. (GEIST-combobox-8)

### Multi-select
- The trigger shows a count, or the item name when exactly one is picked. (GEIST-multi-select-1)
- Each row checkbox has an `aria-label` naming its item. (GEIST-multi-select-2)
- Up and Down move between rows; Left and Right switch between a row's checkbox and its action button; Tab leaves the menu. (GEIST-multi-select-3)
- Empty filter text names the items and the query. (GEIST-multi-select-4)
- The trigger keeps a stable accessible name with nothing selected. (GEIST-multi-select-5)
- Use controlled mode when state lives in the URL or a server.

### Checkbox
- Related checkboxes sit in a fieldset with a legend. (GEIST-checkbox-1)
- Indeterminate is a display state driven by a parent, and shows a count ("3 of 5 selected"). (GEIST-checkbox-2)
- Row-select boxes have `aria-label` "Select {row name}". (GEIST-checkbox-3, GEIST-entity-2)
- Clicking the label toggles the box. (GEIST-checkbox-4)
- A required acknowledgment validates on submit, not on blur. (GEIST-checkbox-5)
- Disabled boxes expose why in a tooltip. (GEIST-checkbox-6)
- A single immediate on/off setting is a toggle. (GEIST-checkbox-7)

### Radio and choicebox
- Radio groups sit in a fieldset with a legend, or are `role=radiogroup` with a label. (GEIST-radio-1)
- Arrows move selection, skipping disabled options; Tab leaves the group. (GEIST-radio-2)
- Every radio has an accessible name; the group has 2 to 6 options; option labels are parallel in form and length. (GEIST-radio-3, GEIST-radio-4)
- Disabled radios have a tooltip with the reason. (GEIST-radio-5)
- Preselect the safest option unless the choice is deliberately consequential. (GEIST-radio-6)
- Choicebox: 2 to 6 tiles; a selected tile shows a mark as well as a border; no nested buttons or links; a fieldset with a legend; arrows for single select and Space for multi; disabled tiles explain why; the description adds a differentiator instead of repeating the title. (GEIST-choicebox-1 to 7)

### Toggle and segmented control (Geist Switch)
- A toggle's label names what is true when on, without an "Enable" prefix; it has an accessible name. [partly script] (GEIST-toggle-1, GEIST-toggle-3)
- Flipping persists at once and shows a success toast; use a footer Save only where a save step is needed. (GEIST-toggle-2)
- A disabled toggle names how to resolve it in helper text or a tooltip. (GEIST-toggle-4)
- A description explains the on state only. (GEIST-toggle-5)
- Segmented control: all radios share one `name` and exactly one is checked at load; 2 to 3 options; the group does not resize on selection (pad for the longest label); icon-only options have an accessible name and a tooltip. (GEIST-switch-1 to 5)

### Slider
- Every slider has a name; values land on the declared step; keep arrow, Page Up and Down, Home and End native. (GEIST-slider-1, GEIST-slider-2, GEIST-slider-5)
- Show the live value beside the track in tabular figures with a label. (GEIST-slider-3)
- Exact-value settings pair the slider with a number field. (GEIST-slider-4)
- Clamp to real limits; threshold tints match the rest of the product.

### Calendar
- The popover traps focus. (GEIST-calendar-1)
- Arrow keys move a day, Shift+arrow a week, Page Up and Down a month. (GEIST-calendar-2)
- Range changes are announced in a polite live region ("From X to Y"). (GEIST-calendar-3)
- After committing, the trigger shows the range, not a prompt; the selection survives close and reopen. (GEIST-calendar-4, GEIST-calendar-8)
- Days outside min and max are disabled; set them to the real data window. (GEIST-calendar-5)
- Timezone defaults to the viewer's, never silently UTC. (GEIST-calendar-6)
- Presets are real buttons. (GEIST-calendar-7)

### Address input
- Always a manual-entry fallback when lookup fails. (GEIST-address-input-1)
- Fields follow the country (postal code or ZIP, a state list for the US). (GEIST-address-input-2)
- Optional fields are marked "(Optional)". (GEIST-address-input-3)
- Required-field errors sit by their field. (GEIST-address-input-4)
- Handle empty, slow and long (8 or more) suggestion lists. (GEIST-address-input-5)

### Fieldset
- A bordered group with a heading and an optional footer for helper text and actions. (GEIST-fieldset-1)
- A disabled fieldset disables its controls and says why. (GEIST-fieldset-2)
- Error and warning footers say what happened and what to do. (GEIST-fieldset-3)
- Stacked fieldsets use equal spacing; the primary action sits at the end of the footer and is verb + noun. (GEIST-fieldset-4, GEIST-fieldset-5)

### Filter params
- Choosing a filter writes the URL query and a reload restores it. (GEIST-filter-params-1)
- Removing a pill removes only that filter's parameters. (GEIST-filter-params-2)
- Read-only filters never appear in the URL and have no remove control. (GEIST-filter-params-3)
- Persistent filters render first with no remove button; with a default they offer no empty option. (GEIST-filter-params-4, GEIST-filter-params-5)
- A pill's accessible name includes both the filter and its value. (GEIST-filter-params-6)

## Overlays

### Modal
- Title is a statement, not a question; `aria-labelledby` points at it. [script: named] (GEIST-modal-1, GEIST-modal-4)
- A destructive modal focuses Cancel on open. [script] (GEIST-modal-2)
- Focus is trapped while open and returns to the trigger on close. [script] (GEIST-modal-3)
- The primary label is verb + noun, never OK or Confirm. (GEIST-modal-5)
- A high-stakes primary stays disabled until the resource name is typed. (GEIST-modal-6)
- Body scroll lock is released the moment it closes. (GEIST-modal-7)
- Body is one to three sentences with the consequence first; Cancel is literally "Cancel"; an acknowledgment-only modal uses "Done"; after an error focus stays inside, after success it returns to the trigger.

### Destructive action modal and confirmation input
- Confirm is disabled until the typed value strictly equals the phrase. (GEIST-destructive-action-modal-1, GEIST-destructive-confirmation-input-5)
- The verification input is focused on open; Enter does nothing while the gate is shut. (GEIST-destructive-action-modal-2, GEIST-destructive-action-modal-7)
- Title is verb + noun and the confirm label equals it. (GEIST-destructive-action-modal-3)
- Prompt and input carry `translate="no"`, class `notranslate`, `lang="zxx"` and `dir="ltr"`; the input also turns off autocomplete, autocorrect, autocapitalize and spellcheck. [script: translate, spellcheck, autocomplete] (GEIST-destructive-action-modal-4, GEIST-destructive-confirmation-input-2)
- The irreversible band appears only for irreversible actions and ends "cannot be undone", naming the resource. (GEIST-destructive-action-modal-5)
- Loading disables both buttons and keeps the dialog open; on error it stays open, the message sits under the input, focus stays inside. (GEIST-destructive-action-modal-6)
- The success toast uses the same verb in the past tense. (GEIST-destructive-action-modal-8)
- The phrase is shown verbatim (original casing); the input is named through `aria-labelledby` on the prompt with no extra `aria-label`, so the phrase is read aloud; a mismatch message names the noun ("The project name must match exactly."). (GEIST-destructive-confirmation-input-1, -3, -4)
- Use it for every type-to-confirm gate, including ones in a sheet or a custom layout.

### Sheet
- Inset by default: 12 px margin, 16 px radius, at most 512 px wide on left and right sides. (GEIST-sheet-1)
- A visible close control named Close, plus Escape; outside click does not close it. (GEIST-sheet-2)
- Focus trapped inside, returned to the trigger row on close. (GEIST-sheet-3)
- Never used to confirm destructive actions. (GEIST-sheet-4)
- Title referenced by `aria-labelledby`. (GEIST-sheet-5)
- Non-modal by default so toasts stay reachable; choose the side from the trigger and keep it for the session.

### Drawer
- Rendered only on small viewports; desktop gets a modal or sheet. (GEIST-drawer-1)
- Primary action and Cancel stay visible without scrolling at 375 by 667. (GEIST-drawer-2)
- Focus trapped and returned; Escape and the system back gesture close it. (GEIST-drawer-3)
- Body scroll is locked while open and restored on close. (GEIST-drawer-4)
- Never for destructive confirmation. (GEIST-drawer-5)
- Title names the entity and differs from the page heading. (GEIST-drawer-6)
- Keep tap-outside and swipe-down dismissal unless the form is dirty.

### Command menu
- Opens on Cmd+K (macOS) or Ctrl+K elsewhere; no page-level filter reuses the chord. (GEIST-command-menu-1)
- Focus stays inside and returns to the previous element on close. (GEIST-command-menu-2)
- Placeholder ends in "…" and names the scope; a bare "Search…" is wrong. (GEIST-command-menu-3)
- Items are action phrases, not "Go to ..." navigation. (GEIST-command-menu-4)
- The result count is in a polite live region and updates as the query narrows. (GEIST-command-menu-5)
- Backspace on an empty input pops one page; the typed query is kept when returning. (GEIST-command-menu-6)
- Split into pages above about 30 items or when resource types mix; show recent items when the input is empty; show each item's shortcut as key glyphs and expose it as a label.

### Tooltip
- Opens on hover and keyboard focus after about 150 ms. (GEIST-tooltip-1)
- Escape closes and returns focus to the trigger. (GEIST-tooltip-2)
- Icon-only triggers have their own `aria-label`. [script] (GEIST-tooltip-3)
- Text never equals the trigger's label; no buttons or links inside. (GEIST-tooltip-4, GEIST-tooltip-5)
- Explains why, not what; skip "Click to ..."; lifecycle labels (alpha, beta) explain the limit; one combined tooltip for a paid beta.

### Context card
- Opens on hover and focus, closes on blur or Escape with focus returned. (GEIST-context-card-1)
- Opens after about 150 ms so fast mouse sweeps do not flash it. (GEIST-context-card-2)
- At most one action and no destructive action. (GEIST-context-card-3)
- Unknown values render "—". (GEIST-context-card-4)
- Never nested in a tooltip or another card. (GEIST-context-card-5)
- 2 to 4 label: value rows. (GEIST-context-card-6)

### Relative time card
- Do not add "ago" after a component that supplies it. (GEIST-relative-time-card-1)
- The date is a numeric epoch, not a pre-formatted string. (GEIST-relative-time-card-2)
- Hover shows absolute UTC and local time. (GEIST-relative-time-card-3)
- Dates older than 7 days in prose are written out ("Mar 14, 2026"). (GEIST-relative-time-card-4)

## Menus

### Menu
- Opens on click, not hover. (GEIST-menu-1)
- Escape and outside click close it; focus returns to the trigger. (GEIST-menu-2)
- Down, Up, Home, End move; Enter and Space activate; typeahead jumps by first letter, so the label starts with the distinguishing word. (GEIST-menu-3)
- About 10 items at most, or use sections. (GEIST-menu-4)
- Items are verb + noun; destructive items last behind a divider. (GEIST-menu-5)
- An item ending "…" opens a follow-up dialog. (GEIST-menu-6)
- Position flips automatically; locked items explain why; does not close on hover-out.

### Dots menu
- The icon-only trigger has an `aria-label` and opens on click, Enter and Space. (GEIST-dots-menu-1)
- A disabled trigger cannot open and disabled items cannot run. (GEIST-dots-menu-2)
- Row actions beyond one or two controls go here. (GEIST-dots-menu-3, GEIST-entity-1)

### Context menu
- Every item is also reachable through a visible control. (GEIST-context-menu-1)
- Shift+F10 or the Menu key opens the same menu. (GEIST-context-menu-2)
- The native menu is suppressed only on the trigger, not page-wide. (GEIST-context-menu-3)
- Items are verb + noun; no bare "Delete". (GEIST-context-menu-4)
- "…" only where a dialog opens. (GEIST-context-menu-5)
- Flips to stay in the viewport; closes on Escape and outside click, not on hover-out. (GEIST-context-menu-6)
- Destructive items sit last behind a divider; submenus go one level deep at most. (GEIST-context-menu-7)

## Messages and states

### Toast
- Completion reads "{noun} {past participle}" and never "successfully". [script, warn] (GEIST-toast-1)
- An undo toast lives 5 to 10 s and has exactly one button, "Undo", used only when rollback is safe. (GEIST-toast-2)
- The region is `aria-live="polite"`; assertive only for blocking errors. [script] (GEIST-toast-3)
- The toast verb mirrors the button verb. (GEIST-toast-4)
- Field validation errors sit on the field, not in a toast. (GEIST-toast-5)
- No navigation links in a toast; one toast per async flow. (GEIST-toast-6)
- Pick the method by how the person experienced it, not by status code. Failures needing follow-up get a persistent row.

### Note
- No dismiss control. (GEIST-note-1)
- At most one action. (GEIST-note-2)
- One note per concept; three stacked means the page structure is wrong. (GEIST-note-3)
- Label is one or two words, no period; skip "Heads up", "FYI", "Note". (GEIST-note-4)
- Variant matches meaning: error for must-fix, warning for acknowledge, success for passed, neutral otherwise. (GEIST-note-5)

### Banner and project banner
- A banner spans its container and has a lead phrase plus one trailing action. (GEIST-banner-1, GEIST-banner-2)
- A project banner has no dismiss control, always has an action that resolves the state, and at most one is visible. (GEIST-project-banner-1 to 3)
- Its message is one sentence naming the impact, no emoji; the action is verb + noun. (GEIST-project-banner-4)
- Variant matches severity: error for downtime or payment, warning for exceptional states, success for a mitigation in force, gray for routine. (GEIST-project-banner-5)

### Error and error card
- No "Oops", "Unfortunately", "We're sorry", "Unable to", "Something went wrong". [script] (GEIST-error-1, GEIST-error-card-2)
- System faults show a stable ID (request, deployment, run or trace) in monospace inside a details element that starts closed. (GEIST-error-2)
- Errors that appear after a failed fetch sit in a polite live region. (GEIST-error-3)
- Recovery is a real action ("Try again" when safe, a named verb otherwise); nothing retries in the background. (GEIST-error-4)
- A route-level error moves focus to Try Again. (GEIST-error-5)
- Titles name the failed resource. (GEIST-error-6)
- An error card has a heading and a message inside one container. (GEIST-error-card-1)
- "Couldn't" and "Can't" for the person's own state; "Failed to" for system faults.

### Empty state
- At most one primary and one secondary action. (GEIST-empty-state-1)
- Actions are real buttons or links in tab order. (GEIST-empty-state-2)
- Action labels are verb + noun, never "Get started", "Continue", "OK". (GEIST-empty-state-3)
- A no-results state echoes a single query in curly quotes. (GEIST-empty-state-4)
- Wrap in a polite live region when it appears after async filtering. (GEIST-empty-state-5)
- The description adds information beyond the title. (GEIST-empty-state-6)
- The error variant has a copyable request ID and Try Again. (GEIST-empty-state-7)
- Tours never auto-start and offer Skip beside Start Tour. (GEIST-empty-state-8)
- Pick the variant by need: no results, first run, cleared, permission, error; a denied route is full page, a gated tile gets a note.

### Feedback widget
- Closed on load, opened only by its trigger. (GEIST-feedback-1)
- Submitting closes it and returns focus to the trigger with no extra toast. (GEIST-feedback-2)
- Label has no trailing question mark; prompt copy has no "please". (GEIST-feedback-3)
- Metadata is non-personal (route, build, plan, viewport). (GEIST-feedback-4)
- Placed at the end of a page or flow. (GEIST-feedback-5)

## Loading and progress

### Skeleton
- Dimensions equal the resolved content, so nothing shifts. (GEIST-skeleton-1)
- Shape follows content: round avatars, rounded buttons and chips, square images. (GEIST-skeleton-2)
- Loading regions set `aria-busy="true"`; the destination announces with a polite live region. [script: busy] (GEIST-skeleton-3, GEIST-entity-3)
- Shimmer is off under reduced motion. (GEIST-skeleton-4)
- Nothing focusable sits inside. (GEIST-skeleton-5)

### Spinner and loading dots
- Buttons use their loading state instead of a custom spinner. (GEIST-spinner-1)
- No spinner exists in the DOM at idle. (GEIST-spinner-2)
- Size matches the adjacent text or icon. (GEIST-spinner-3)
- The trigger keeps focus and sets `aria-busy`. (GEIST-spinner-4)
- Dots follow a present participle, never a done verb. (GEIST-loading-dots-1)
- The dots' wrapper is `aria-live="polite"`; the animation stops under reduced motion; buttons do not carry dots. (GEIST-loading-dots-2 to 4)
- Past about 1 s, name the work ("Deploying").

### Progress
- `role="progressbar"` with min, max, now and a name. [script] (GEIST-progress-1)
- `max` is the real total, not 100. [script, partly] (GEIST-progress-2)
- Adjacent text names the work and units. (GEIST-progress-3)
- The announced value changes about once a second. (GEIST-progress-4)
- Threshold colors match the related quota notes. (GEIST-progress-5)
- Each stop has an `aria-label`. (GEIST-progress-6)
- Do not append "complete" at 100 percent; switch to a completion state.

### Gauge and pie gauge
- `role="progressbar"` with min 0, max 100 and now set; named by an adjacent label through `aria-labelledby`. [script: name, max] (GEIST-gauge-1, GEIST-gauge-2)
- Warning at 80 and error at 95, shared with the rest of the product, and also said in words. (GEIST-gauge-3, GEIST-gauge-4)
- Indeterminate has nearby copy such as "Calculating…". (GEIST-gauge-5)
- The shown value is digits only; units live in the label. (GEIST-gauge-6)
- A true ratio uses equal arcs. (GEIST-gauge-7)
- Pie gauge: value clamped to 0 to 100, non-finite shows 0, fills clockwise from 12 o'clock, 16 px (13 in compact surfaces), inherits the text color unless a token is given. (GEIST-pie-gauge-1 to 4)

### Status dot and badge
- Status dot takes only the allowed states (queued, building, ready, error, canceled, deleted) and animates only while queued or building. (GEIST-status-dot-1, GEIST-status-dot-2)
- A dot beside text that names the state is hidden from assistive tech; a standalone dot has an `aria-label` made of a noun phrase plus the state. (GEIST-status-dot-3, GEIST-status-dot-4)
- Badge: non-interactive (no click, not focusable); color maps to meaning; at most two words; one per row; no check or cross icon; icon-only badges set a title; lifecycle badges carry an explanatory tooltip. (GEIST-badge-1 to 7)

## Data and content

### Table
- Unknown cells render "—". [script] (GEIST-table-1)
- Numeric columns use tabular figures or a mono face. (GEIST-table-2)
- Column headers are short nouns. (GEIST-table-3)
- An empty data set shows an empty state outside the table, with no empty body. (GEIST-table-4)
- Relative times use the short form up to 7 days, then a date. (GEIST-table-5)
- Sort headers are buttons announcing the next sort state; the arrow is decorative.

### Entity row, description list, avatar
- Entity: at most two controls on the right, extras in a dots menu; the left column runs avatar or icon, label, secondary text; a skeleton shows while loading; action labels are verb + noun. (GEIST-entity-1, -3, -4, -5)
- Description: dl, dt, dd structure with no wrapper paragraph; no interactive elements in the term; a tooltip is a full sentence; long values truncate without breaking layout. (GEIST-description-1 to 4)
- Avatar: an image with a 1 to 2 character uppercase letter fallback (no emoji or punctuation); the title is the entity name, not "Avatar of ..."; size follows adjacent text (20 to 24 beside 14 px text, 32 beside 16 px, 48 to 64 in headers); stacked avatars use a group with one label; the placeholder shows only while loading. (GEIST-avatar-1 to 5)

### Tabs and breadcrumbs
- At most 7 tabs on desktop and 4 on mobile. [script, desktop] (GEIST-tabs-1)
- The active tab is in the URL and restored on reload. (GEIST-tabs-2)
- Titles are one or two word nouns with no counts in the text. (GEIST-tabs-3)
- Left and Right move focus; Enter and Space activate. (GEIST-tabs-4)
- A tablist without a heading has an `aria-label`; the focus ring stays visible. (GEIST-tabs-5)
- Switching is instant; disable a tab only for permission or emptiness, with a tooltip.
- Breadcrumbs: an ordered list in a labelled nav; the current page has `aria-current="page"`; disabled crumbs are skipped and `aria-disabled`. (GEIST-breadcrumbs-1 to 3)

### Pagination, load more, show more
- Pagination links are labelled "Go to {direction} page: {title}"; the missing direction is omitted, not disabled; titles carry no arrows, "Go to" or "Page N of M" and do not wrap. (GEIST-pagination-1 to 4)
- Load more is full width; while fetching it shows a loading label and cannot fire a second request. (GEIST-load-more-button-1, -2)
- Show more: a button with `aria-expanded` and `aria-controls`; 5 to 10 rows visible when collapsed; the label includes the hidden count; focus moves to the first new row; hidden rows stay in the DOM for short lists. (GEIST-show-more-1 to 5)

### Middle truncate
- Paths, IDs, URLs and hashes use middle truncation with the single "…" character. (GEIST-middle-truncate-1)
- Copying yields the full string. (GEIST-middle-truncate-2)
- The full value is the accessible name or in a tooltip. (GEIST-middle-truncate-3)
- Not nested inside a CSS ellipsis container. (GEIST-middle-truncate-4)
- Prose uses end truncation. (GEIST-middle-truncate-5)

### Collapse (accordion), separator, scroller
- Collapse: the trigger is a button with `aria-expanded` and `aria-controls`; Enter and Space toggle; closed content stays in the DOM; at most one level of nesting; animated; headings name the topic, not "Show ..."; no primary destructive action inside a closed panel. (GEIST-collapse-1 to 7)
- Separator: a line meeting a 1 px painted frame leaves 1 px at both ends; inside a parent that already has a border it adds nothing; vertical separators span the item height. (GEIST-separator-1 to 3)
- Scroller: scroll buttons have labels naming direction and content (not Previous and Next) and target direct children; focusing an off-screen item scrolls it into view; horizontal rails use equal widths and gaps; a clipped edge shows a fade; very large sets virtualize. (GEIST-scroller-1 to 5)

### Code, JSON view, file tree
- Every code block declares its language; diffs use diff markers, not comments; highlight only discussed lines; a file header appears when the code has a destination; line numbers can link; single tokens use inline code. (GEIST-code-block-1 to 7)
- Inline code is a 13 px mono face. (GEIST-code-1)
- JSON view takes structured data, not a string; log and detail surfaces expand one level and dense rows none; tree semantics with arrows, Enter, Space, Home and End; text stays selectable; the highlight pattern is empty when no search is active; long values wrap. (GEIST-json-view-1 to 6)
- File tree: folders toggle by click and key with `aria-expanded`; levels are indented; tree or list semantics, link leaves focusable. (GEIST-file-tree-1 to 3)

### Theme switcher
- One per app. (GEIST-theme-switcher-1)
- Light, System and Dark each have an accessible name. (GEIST-theme-switcher-2)
- System follows `prefers-color-scheme`. (GEIST-theme-switcher-3)
- Not hand-built from a switch or icon buttons. (GEIST-theme-switcher-4)
- A site offers an explicit system, light, dark choice and a keyboard search shortcut. (GEIST-introduction-1, -2)

## Marketing frames

Book, browser and phone frames are decorative chrome for screenshots on marketing and docs pages.

- Chrome is `aria-hidden` and holds no focusable controls; meaning lives in the inner image, whose alt text describes the screen, not the frame. (GEIST-browser-1, -2, -5, GEIST-phone-1)
- Match the frame variant to the page theme; keep the inner aspect ratio fixed (about 19.5:9 for a phone) so nothing reflows or crops. (GEIST-browser-3, -4, GEIST-phone-2, -3, GEIST-book-3)
- Never wrap live product UI; autoplay video under reduced motion shows a paused poster. (GEIST-phone-4, -5)
- Book: color from design tokens, not hex; a textured cover is not repeated in a row; the title is a heading; a linked cover shows focus on the link; not for repeated product rows. (GEIST-book-1 to 6)
- Video: lazy loading and controls; no rule candidates in the notes.

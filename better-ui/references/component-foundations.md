# Foundations

Geist's colour, type, elevation, grid, terminal and typeface pages, read 2026-11-19 (https://vercel.com/geist/colors, /typography, /materials, /grid, /terminal, /font). They are written here as patterns to rebuild in the project's own tokens. Numbers, hex values and contrast ratios are facts and stay exact; Vercel's palette, look and brand do not carry over. The desktop-app starter has its own tokens.

## Colour scale

Geist has one scale per hue (gray, a translucent gray, blue, red, amber, green, teal, purple, pink), each with 10 steps, plus a pair of background values. Build the same structure from your own hues.

| Step | Role |
| --- | --- |
| Background 1 | Default surface for the page and for components; use for nearly everything, especially where color sits on top |
| Background 2 | Secondary surface; sparing, for subtle differentiation |
| 1, 2, 3 | Component fill: rest, hover, active |
| 4, 5, 6 | Border: rest, hover, active |
| 7, 8 | High-contrast fill (strong badges, primary-looking buttons): rest, hover |
| 9 | Secondary text and icons |
| 10 | Primary text and icons |

Rules:
- Hover then active moves up one step in the same group (fill 1, 2, 3; border 4, 5, 6). A component resting on Background 1 can use step 1 for hover and step 2 for active. Small elements such as badges may rest on step 2 or 3.
- Gray is the default for text, icons, fills, borders and dividers. The translucent gray is only for cases where the background must show through (overlays, shadows). Alpha steps are not the default for flat surfaces.
- Draw each border once. Two translucent borders on a shared edge darken where they overlap; keep a divider inside one border instead. Adjacent siblings must not both draw the shared edge.
- Shadows are translucent so they blend; opaque shadows leave a gray halo.
- Text uses steps 9 and 10 only; they are the steps designed for contrast against the backgrounds. The page gives no contrast ratios for the scales; verify yours (WCAG 2.2 as the gate).
- Wide-gamut (P3) colors are used where the display supports them.
- Checks: tokens exist for 10 steps per hue; computed hover and active colors map to adjacent steps; borders are solid gray except where blending is intended; body background equals the default surface token. (GEIST-colors-1 to 6)

## Type ladder

A closed set of named styles that each bundle size, line height, letter spacing and weight. Build them as classes or tokens and use nothing off the ladder. (GEIST-typography-1)

| Family | Sizes (px) | Use |
| --- | --- | --- |
| Heading | 72, 64, 56, 48, 40, 32, 24, 20, 16, 14 | Page and section titles; the 32, 24, 20 and 16 sizes have a quieter variant |
| Label (single line, generous line height to sit beside icons) | 20, 18, 16, 14, 13, 12 | Menus, titles, secondary lines. 14 is the most common UI style; 13 pairs with tabular figures for numbers; 12 is uppercase, tertiary text in busy views |
| Copy (multi-line, taller line height) | 24, 20, 18, 16, 14, 13 | 24 and 20 for hero areas; 18 for big quotes; 16 for roomy views like modals; 14 is the most common; 13 for secondary text where space is tight |
| Button | 16, 14, 12 | 14 is the default; 16 the largest button; 12 only for a tiny button inside an input |
| Mono | label 14, 13, 12; copy 13 | Inline code (13); pairs with the size one step larger |

Rules: body text 14 and secondary text 13 (GEIST-typography-2); button text 14 unless inside an input (GEIST-typography-3); tabular figures for columns and counters (GEIST-typography-4); inline code is mono 13 (GEIST-typography-5); uppercase 12 only for tertiary text in dense views (GEIST-typography-6). A strong variant is a nested bold inside a styled element, not a new size. Check: collect computed font sizes on the page and flag any outside {72, 64, 56, 48, 40, 32, 24, 20, 18, 16, 14, 13, 12}.

## Elevation (materials)

Eight named levels that each fix radius, fill, stroke and shadow, in two tiers (GEIST-materials-1 to 6).

| Tier | Level | Radius | Use |
| --- | --- | --- | --- |
| On the page | base | 6 px | Resting cards |
| | small | 6 px | Slightly raised |
| | medium | 12 px | Further raised |
| | large | 12 px | Most raised content |
| Above the page | tooltip | 6 px | Lightest shadow; the only level with a pointer stem |
| | menu | 12 px | Popovers and menus |
| | modal | 12 px | Dialogs |
| | full screen | 16 px | Takeovers |

Rules: use the named level instead of a hand-written shadow; one level per element (if a child needs more lift, give the child its own level); match the level to the z-index band, so a tooltip is never visually below a base card; use the lowest level that still reads as raised; put semantics on the wrapper (`role="dialog"`, `role="tooltip"`), not on the decoration; do not rely on shadow alone, keep a focus ring on focusable children; shadows contrast less on dark backgrounds, so check both themes. The radius ladder across levels is 6, 12, 16.

## Grid

A cell-and-guide layout where the rule lines are part of the look (marketing and docs pages). (GEIST-grid-1 to 6)

- Set rows and columns at three breakpoints (mobile, tablet, desktop) so cells reflow predictably.
- Solid cells cover guides behind an opaque tile; without it, guides show through.
- Hide row or column guides only when it clarifies; hiding both means a plain CSS grid is the right tool.
- Guides are decorative: `aria-hidden="true"`; semantics live in the cell content. Tappable cells need their own focus ring and tab order follows reading order.
- Guide contrast is at least 3:1 in light and dark.
- No nesting beyond one level. Ordinary card and list grids use plain CSS grid.

## Terminal palette

Geist ships dark and light terminal themes (for Ghostty, iTerm2, Alacritty, Windows Terminal). The values below are facts from the page; use the structure for any CLI or log UI. (GEIST-terminal-1 to 5)

- Neutral hierarchy: three grays separate primary text, secondary output and quiet detail (timestamps, suggestions). Dark uses a pure black background; light uses an off-white, `#FBFBFA`.
- Dark text: primary `#EDEDED`, secondary `#A0A0A0`, quiet `#8F8F8F`. Light text: primary `#24292F`, secondary `#4F5359`, quiet `#656A70`.
- Dark theme: the six bright accents differ from the normal ones by the same +0.10 lightness step in OKLCH (converted to sRGB). In light, the bright variants go darker for emphasis.
- Meaning: red failure, green success, amber warning, blue information, purple accent, teal secondary accent, black and white neutral. Pair color with a text label (FAIL, PASS, WARN, INFO) so color is never the only signal.
- Every semantic color, bright variants included, is at least 4.5:1 against its background.
- Light palette, normal / bright, contrast against `#FBFBFA`:

| Role | Normal | Ratio | Bright | Ratio |
| --- | --- | --- | --- | --- |
| Black | `#24292F` | 14.15:1 | `#656A70` | 5.27:1 |
| Red | `#CF2F36` | 4.93:1 | `#A8242B` | 6.87:1 |
| Green | `#18703A` | 5.93:1 | `#0F5A2C` | 8.05:1 |
| Amber | `#8A5300` | 6.11:1 | `#6B3F00` | 8.68:1 |
| Blue | `#1A5FB4` | 6.07:1 | `#124A8C` | 8.51:1 |
| Purple | `#7E3AB8` | 6.37:1 | `#622A92` | 8.95:1 |
| Teal | `#0B7268` | 5.60:1 | `#085A52` | 7.82:1 |
| White | `#4F5359` | 7.47:1 | `#171717` | 17.31:1 |

- Prompt: a single-character state symbol that turns red when the last command failed; the theme follows the system light or dark setting.
- Terminal setup from the page (an example, not a requirement): Ghostty with font "GeistMono Nerd Font Mono" at 14, window padding 16 on both axes with balance on, unfocused split opacity 1, mouse hidden while typing, the theme pair chosen by system appearance, and a Starship prompt.

## Font

Geist is a free typeface a project may choose to use; it is not required by this skill, and the project's own type choice wins.

- Families: Geist Sans, Geist Serif, Geist Mono and Geist Pixel. Mono came first, then Sans, then Serif and Pixel. Stated principles: simplicity, minimalism, speed, with a Swiss-design lineage.
- Nine weights: Thin, Ultra Light, Light, Regular, Medium, Semi Bold, Bold, Black, Ultra Black.
- Licence: SIL Open Font License (OFL), free on sites and projects; ship the licence text with bundled font files. Source: the vercel/geist-font GitHub releases (otf, woff2, variable files).
- Install, npm (recommended; full glyph set and OpenType feature settings): `npm i geist`. In Next.js import `GeistSans` from `geist/font/sans` and `GeistMono` from `geist/font/mono`. Pixel shapes (`GeistPixelSquare`, `GeistPixelGrid`, `GeistPixelCircle`, `GeistPixelTriangle`, `GeistPixelLine`) come from `geist/font/pixel`, the variable pixel font from `geist/font/pixel/variable`, and the serif styles from `geist/font/serif`.
- Install, Google Fonts (quick, but partial glyphs and no font-feature-settings): `import { Geist, Geist_Mono, Geist_Pixel } from 'next/font/google'`. Serif was listed as coming soon there. Pixel is one variable family; keep `axes: ['ELSH']`, and use `display: 'swap'`.
- Pixel shape is chosen by the ELSH axis: square 1, circle 20, grid 40, triangle 60, line 80. Serif can also pick a style with that axis.
- Install, zip: otf and woff2 files you host yourself; full glyph support and feature settings.
- Rules: load with `display: swap` so text is not hidden while loading; projects that use OpenType features load from npm or the zip, not Google Fonts; pixel variants use only the ELSH values above; bundled font files carry the OFL text. (GEIST-font-1 to 4)
- A Nerd Font build of Geist Mono exists for terminals.

## Brand page (not reusable)

The brand page covers Vercel, Next.js, Turbo, v0, eve and AI SDK logos, spelling and trademark rules. Vercel's marks stay Vercel's: do not use them in our own product, business or domain names, do not show them more prominently than our own brand, do not alter them, and do not imply endorsement; a software licence is not a trademark licence. Habits that do carry over: keep any partner's mark unmodified with clear space, never larger than our own, spell other people's names the way they spell them, and include a trademark attribution where we show a partner's marks. (GEIST-brands-1 to 5)

# Material 3 checklist

Material 3 guidance lives at <https://m3.material.io>. Apply these foundations when making an interface read as Material; keep the product's own brand accent.

## Color roles

- Map tokens to roles: `surface`, `surface-container-lowest…highest`, `on-surface`, `on-surface-variant`, `outline`, `outline-variant`, `primary`, `on-primary`, `primary-container`, `on-primary-container`, `error`.
- One primary accent, taken from the product identity (logo color, avatar background) rather than a stock purple. Its `on-primary` text must reach 4.5:1 contrast.
- Separate surfaces with tonal steps, not heavy borders, textures, or gradients that fight content.
- Selected states use a tonal container (`secondary-container` or a translucent accent) plus the filled glyph.

## Shape

- Buttons, chips, and segmented controls: fully rounded.
- Icon buttons: circular.
- Cards and list containers: 12–16dp corners. Dialogs and bottom sheets: 28dp.
- Artwork and media: 8–20dp corners, consistent within a screen.

## State

- Every interactive element has distinct hover (web), focus, pressed, and disabled states. Focus must be visible without relying on hover.
- Disabled controls lower contrast but stay legible; do not hide them if their absence would confuse.
- Toggle state appears in the glyph and in the accessible name, and web toggles set `aria-pressed`.

## Typography

- Use one family, commonly Roboto, Google Sans, or the product's existing sans (for example Inter), mapped to the Material type scale (display, headline, title, body, label).
- Sentence case for labels and headings. Avoid decorative monospace or letter-spaced uppercase eyebrows; they read as filler.

## Layout and motion

- Navigation: bar on phones, rail on tablets/desktop/TV, with icon plus label; the active item uses the filled glyph and a tonal pill.
- Touch targets ≥48dp (≥44px on web); TV ≥56dp.
- Motion is brief and purposeful; respect reduced-motion preferences.

## Review

- [ ] One icon family and style; no stray glyph characters (▶, ✕, ◀◀) standing in for icons.
- [ ] Icon-only controls have action-and-state names and tooltips; glyphs are hidden from assistive technology.
- [ ] Filled/outlined states reflect selection and toggles.
- [ ] Rounded shapes and tonal surfaces match the list above.
- [ ] Contrast checked for accent, on-accent, and muted text.
- [ ] Keyboard/D-pad traversal and screen reader spot check done, or listed as not verified.

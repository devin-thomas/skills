# Fix prompts, one per question

Adapted from the on-screen prompts in the source video (about 5:01-6:19), reworded and extended with this skill's thresholds. Send one at a time, re-run `polish_check.mjs` after each, keep the diff small. Replace the bracketed parts with real facts from the owner.

1. **Focal point.** "This page is for [audience] to [one job]. Keep one primary button and make everything else secondary. Remove anything that competes with it (badges, stat bars, a second equal button)."
2. **Spacing.** "Move every gap onto a 4 px grid (4, 8, 12, 16, 24, 32). Put related items closer together than unrelated items. Do not use arbitrary pixel values."
3. **Typography.** "Use one font (two at most). Make headings heavier but not much larger, tighten heading letter spacing slightly, and use a softer gray for supporting text. At most four font sizes per card."
4. **Color.** "Remove all gradients. Use neutrals tinted toward the brand color. Keep the brand color only on the main button, focus states and links. Put token changes in :root and .dark."
5. **Content.** "Use this real product name, these real features, this real price and this real customer quote: [paste from the owner]. Replace every placeholder." If the owner has none, stop and ask; do not invent.
6. **Details.** "Use one radius scale; nested elements get a smaller radius than their container. Use 1 px subtle borders, two-layer soft shadows, and one icon size and stroke width. Align everything to the same edges."
7. **Motion.** "Menus and popovers grow from the control that opened them (use the library's transform-origin variable). Open about 150 ms, close about 100 ms, ease-out. Notifications stack. Nothing animates longer than 300 ms. Set durations with classes, not inline styles, on Radix popovers."

## Seven-question checklist (from the video's closing list, reworded)

1. What is the one thing this screen is for, and is it the most obvious thing on it?
2. Is every gap on a standard scale?
3. Does hierarchy come from weight and color, not just size?
4. Is the accent color used only where it matters?
5. Is every piece of content real?
6. Do radius, borders and shadows match everywhere?
7. Does every animation come from where the user acted?

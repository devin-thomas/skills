# Source evidence

- **Original title:** How to Make AI-Generated UI Look Expensive (7 Fixes)
- **Creator:** Griffin Wooldridge (channel `UCdPfG6El0NYgLdSOc8LfP4Q`, the same channel as the video behind the library-selection reference). **URL:** https://youtu.be/eQ74n4huAcA. **Published:** 2026-11-08. **Duration:** 7:03 (422.988 s). **Views when fetched:** 44,327.
- **Independent title:** A seven-question design review for turning default AI-generated screens into product-grade ones
- **Media identity:** 1280x720 AV1 + Opus capture, sha256 `a9c10834a19279e462dd64ebda107340902861b960920f63a5f8bbc3554f7712`.
- **Analysis run (outside git, on a Linux test host):** a local analysis run (`analysis.md`, `analysis.json`, `provenance.json`, `transcript-corrected.md`, `glossary-corrections.json`, contact sheets under `sheets/`, targeted captures under `targeted/`).
- **Coverage:** audio fully transcribed with local faster-whisper 1.2.1 (medium, CPU, int8, av 16.1.0). Captions were not requested. Two stretches the first pass missed (0:00-0:15, 1:20-2:00) were re-transcribed without voice-activity filtering and merged. Visual coverage is **partial**: 85 frames at 5 s spacing viewed as six contact sheets across the whole timeline, plus ten exact-offset captures. Continuous playback was not reviewed, so easing, motion speed and the Apple Maps drag demo are known only from stills and narration.
- Status words: `observed` (seen on screen), `speaker-claimed`, `external-verified` (checked against a primary source on 2026-11-17), `tested` (run by the skill author in the fixture), `uncertain`.

## Decision: separate reference, not an update to library selection

Same creator and same broad goal (AI-built UI that does not look default), but a different job. Library selection swaps hand-built components for libraries. This video names no library for its seven fixes, shows no install, and works on layout, type, color, content, details and motion of any page. Folding it in would blur a reference whose entry point is "pick and install a library". The two are separate references in this skill and cross-reference each other.

## Steps and claims

| Skill step | Source time | Status | Evidence and notes |
| --- | --- | --- | --- |
| Same components can look cheap or expensive; seven things explain the gap | 0:00-0:27 | observed, speaker-claimed | Two side-by-side pages; a numbered list of seven chips (about 0:15). "Same components" is the speaker's framing. |
| Q1 Focal point: one headline and one main button; remove, don't add | 0:27-1:10 | observed, speaker-claimed | Linear's homepage used as the good example; an AI-style hero with a badge, two equal buttons, a stat bar and three cards as the bad one. Linear's page was not independently checked. Probe rule: at most one filled accent button (our choice). |
| Q2 Spacing: use a scale of multiples of 4 or 8; group by proximity | 1:10-1:51 | observed, speaker-claimed | Spacing overlay with 4, 8, 16, 24, 32 blocks; Stripe checkout form shown as grouped without lines. 4 px grid threshold is our choice. |
| Q3 Typography: hierarchy from weight and color; one or two fonts; tight heading tracking; five sizes on a card is a smell | 1:51-2:17 | observed, speaker-claimed | "Quarterly report" card toggles weight and color (about 2:00). Thresholds (6 and 4 sizes) are our choices; the five-sizes-on-one-card smell is the speaker's. |
| Q4 Color: tinted neutrals, one accent on main button, focus state, link; Notion mostly black, white and gray | 2:17-2:51 | observed, speaker-claimed | Gray ramp 50 to 900 with a tinted version; sign-in card; purple-gradient page as the bad case. Notion claim not checked. |
| Q5 Real content: real names, numbers, copy | 2:51-3:25 | observed | Same pricing card with "Plan Name / $XX / Feature 1" then "Studio / $12 / unlimited invoices". The skill adds the rule never to invent content. |
| Q6 Details: consistent radius, nested radius smaller, 1 px subtle borders, soft layered shadows, equal icon size and stroke | 3:25-4:09 | observed, speaker-claimed | Borders / Shadows / Icons toggle (about 3:42); iPhone notification zoom vs an AI-style notification (about 3:47-4:03). Thresholds are our choices. |
| Q7 Motion: grow from the trigger; open slower than close; stack notifications; sheets follow the finger; Apple Maps | 4:09-5:01 | observed (stills), speaker-claimed | Share/New menus, stacked notification cards, iPhone map. Easing and timing cannot be seen in stills. The "opens slower than it closes" claim is implemented as 150 ms open and 100 ms close and tested only as computed durations. |
| Free motion resources: Transitions.dev and Emil Kowalski's animation skills | 4:48-4:59 | speaker-claimed | Named in speech and the description (https://transitions.dev, https://emilkowal.ski/skill). **Not opened or verified.** The skill only says to check them first. |
| Apply the seven as seven sequential prompts to one Claude-built page | 5:01-6:19 | observed | Prompt cards on screen for each step, with before and after pages. Prompts in `prompts.md` are reworded, not copied. A "before / after" comparison is shown; no measurement. |
| Seven-question checklist | 6:19-6:49 | observed | Seven question cards (about 6:19-6:45). Wording in polish-review.md is ours. |
| Free guide, skills and MCPs | 6:49-6:57 | speaker-claimed | Promotional; excluded. Description also has affiliate links; excluded. |

## What was independently checked or built (2026-11-17)

- **Probe and demo (tested):** `scripts/polish_probe.mjs` run in a Vite 8, React 19.3, Tailwind 4.3, shadcn 4.23 fixture app (route `/polish.html`). Before state: 0 of 7 pass, motion unverified until the menu is open, then fails. After all seven prompts' changes: 7 of 7 pass with the menu open, in light and dark, at 1280 and 390 px; 16 browser checks, no page errors.
- **Radix inline animation (external-verified, tested):** `@radix-ui/react-popper` 1.4.0 `dist/index.mjs` line 256 sets `animation: !isPositioned ? "none" : contentProps.style?.animation`; inline `animationDuration` on the menu never reached the DOM; class-based duration did.
- **Not verified:** whether the chosen thresholds match how designers would rate real pages; behavior on frameworks other than React and Tailwind; real-device drag motion; Safari and Firefox rendering.
- **Prompt text and checklist** are paraphrased from the video's on-screen cards; no transcript text or video frames are stored in git.

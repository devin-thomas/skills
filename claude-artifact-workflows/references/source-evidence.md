# Source evidence

- Original video: "Stop Watching Tutorials - Build These 4 Claude Artifacts to 10x Output", Austin Marchese, published 2026-10-29, 15:46. https://youtu.be/QBClwotyT3Y
- Independent title: Claude artifacts as shared working surfaces: a time map, a review-and-handoff loop, one-job micro-tools, and workflows redrawn as pictures.
- Media SHA-256: 4208609156aca6313aec0d5b7c28f8da59ab049b064bb33649b434872fc9eb5c (720p AV1 + Opus capture, yt-dlp 2026.08.19).
- Analysis run (outside Git): a local analysis run with analysis.json, analysis.md, provenance.json, glossary-corrections.json, transcript-corrected.md, raw ASR in prep/audio.json.
- Demo output (outside Git): a local showcase folder (screenshots and demo.mp4 of the templates in this skill).
- Coverage: audio, full (local faster-whisper medium, int8, CPU; captions unavailable, HTTP 429). Visual, partial: 10-second contact sheets over the whole video, plus 17 full-resolution frames viewed one by one. Not every UI transition was watched.

Status values: observed (seen on screen), speaker-claimed, external-verified, run-verified (done in this skill's own tests or demo), excluded.

| Step or claim | Video time | Status | Basis |
|---|---|---|---|
| Time map: prompt asks for a pie chart by task type and skills ranked by time saved | 00:00:30 | observed | prompt card |
| Result: donut with six task rows, then numbered CREATE / IMPROVE suggestions with time-saved bars and evidence lines | 00:00:40-00:01:02 | observed | frames |
| Inline comment popover with '@Claude' field and Send to Claude checkbox | 00:01:02 | observed | frame |
| Comment, send, artifact updates, then create approved items in chat | 00:00:50-00:01:16 | speaker-claimed (UI partly observed) | audio plus frames |
| Planning with a visual and a back-and-forth is best practice | 00:01:21 | speaker-claimed | opinion |
| Documents: edit inline, highlight text and ask Claude | 00:02:13 | observed | frame at 00:02:30 |
| Documents launched mid-September | 00:02:16 | speaker-claimed | unchecked |
| 'Create an artifact document for [...]' as the leading phrase | 00:03:20 | observed | prompt card |
| Review page: item rail, notes, Ship it / Later / No, Saved indicator | 00:03:40-00:03:50 | observed | frames; template mirrors this layout, data is invented |
| Hand back with 'Follow the direction in this artifact' | 00:04:03 | observed | chat frame at 00:04:00 |
| Four steps: Ask, Review, Handoff, Execution; AI mostly used at the last | 00:04:17-00:04:44 | observed (card) and speaker-claimed (usage claim) | audio garbled; screen card used |
| Packaging prompt: one item per line, short enough to approve or reject in one comment | 00:05:00 | observed | prompt card; the 160-character limit is this skill's heuristic |
| Read generated artifacts before sharing; avoid 'slop grenades' | 00:05:12-00:05:40 | speaker-claimed | adopted as the read-before-publish gate; term attribution not traced |
| Sponsored segment: Claude Duet | 00:05:45-00:07:48 | excluded | sponsor claims, unverified |
| Micro-tool = tiny, one job, shared as a link with no login | 00:07:52-00:08:31 | speaker-claimed | cocktail example shown as an animated mock only |
| Internal audit prompt; build nothing yet | 00:08:50 | observed | prompt card |
| Feature request board: tabs, BUG/FEATURE chips, size, mentions, Build/Later/Kill/Done, Refresh reading Slack and call notes | 00:09:20-00:09:40 | observed | frames; template copies the layout idea with invented data |
| Share dialog 'Anyone with the link' for outside users | 00:10:10 | observed; external-verified for sharing options | frame plus Help Center and Claude Code docs |
| Lead magnet: valuable and cheap to make; prompt for five ideas | 00:10:20-00:11:10 | observed (prompt), speaker-claimed (definition) | |
| Reel over 100,000 views and 2,000+ comments | 00:10:50 | speaker-claimed | creator figures |
| Before/after: Notion text list versus an artifact showing text placed on slides | 00:12:32-00:13:20 | observed | frames at 00:12:40-00:13:10 |
| Slide editor: Up/Down/Add text/Delete slide, word counts, Saved, Undo/Redo, Revert | 00:13:00 | observed | frame |
| Audit workday prompt, build the best as proof of concept, then keep the style as a skill | 00:13:58-00:14:30 | observed (prompt) and speaker-claimed (skill step) | skill creation not demonstrated |
| Local file served at 127.0.0.1:8765 when the browser pane is not signed in | 00:14:10 | observed | frame; supports verifying a page locally before publishing |
| Resumes and profile artifacts | 00:14:43 | speaker-claimed | not demonstrated |

## Independent checks done for this skill

- Page limits and file rules: Claude Code artifacts docs, read 2026-11-16 (external-verified; see platform-constraints.md).
- Storage and sharing behavior: Claude Help Center articles 17153992 and 9547008 (external-verified). Missing-key throw and browser-storage unsupported: third-party notes only.
- Templates and scripts: run-verified. 31 tests in `tests/test_claude_artifact_workflows.py`; all five templates clicked through in Chrome at 1280x800, 390x844 and 1920x1080 with no page errors.
- Bugs found by that run and fixed in the templates: fixed three-column grid overflowed 107 px at 390 px (time map); text in a container-unit card rendered at about 14 px because padding was on the container itself (visual handoff); the open recipe landed below the fold on a phone (micro-tool); the review rail pushed the decision area off a phone screen (review board).

## Corrected transcription terms (details in glossary-corrections.json)

BuildPartner.ai (heard as build partner.ai), Claude Max (heard as Clawed Max), Anti Slop Agreement (heard as anti-slap agreement), Tobi (heard as Toby, medium confidence). Unresolved: a garbled stretch at 00:04:25-00:04:32 (screen card supplies the four steps), a missing lead-in at 00:08:36, stray tokens at 00:15:01-00:15:08. No step depends on them.

## Not carried into the skill

Sponsored product claims; popularity and productivity claims ('99 percent', '10x'); the creator's own data and branding; any instruction to share an artifact publicly (sharing scope is the user's call); anything on screen the video did not actually demonstrate (the in-artifact comment mechanism, skill creation from an artifact).

---
name: mobile-readability-check
description: Review a cut list, rough cut or render for desktop screen footage that won't read on a phone, and write recapture requests for a phone recording. Use on the cut list and on the render of every Short, for any cut that reuses desktop footage in 9:16, and in horizontal video when a web page or web app is on screen small, or when a phone would compose the shot better.
---

# Mobile readability check

Desktop screen recordings shrink to a third of their width in a 9:16 Short (a vertical video), and small text on them
stops reading. When the thing on screen is a website or web app with a mobile layout, the fix is to show it on a phone:
the same page, the same state, recorded in the iPhone Simulator with real Safari or on a real phone. This skill finds
those shots and writes the request; whoever records the phone clips works from it.

Run it twice: on the cut list before the build, and on the render before review.

## 1. List the screen shots

From the cut list, list every segment whose source is the screen (not the face cam, not a card). For each, note the
shot id, the take in and out times, the cut times, and what is on screen: the URL or app, the state (signed in, which
page, which item open), and what the narration says during it.

Done when every screen segment in the cut has a row.

## 2. Look at it at phone size

Pull one frame per shot, plus one per second for shots longer than 5 seconds, at the size the viewer sees it:

```bash
# a frame from the render, scaled to a phone's width in points
ffmpeg -ss <t> -i <render>.mp4 -frames:v 1 -vf scale=390:-1 frame-<shot>-<t>.png
```

For a cut list without a render, take the frame from the screen source and scale it to the size of its slot in the
layout (for example, a screen card 1024 px wide on a 1080 px frame shows a 3840 px desktop capture at about a quarter of
its size; scale by 0.27 and then to 390 px wide).

Read each frame as it is, without zooming. Measure the text the narration points at: its cap height in pixels on the
1080 x 1920 frame.

Done when every screen shot has at least one phone-size frame and a measured text height.

## 3. Flag the shot

Flag a shot when any of these is true:

| Reason | Test |
|---|---|
| `small-text` | The text the narration is about is under 28 px cap height on the 1080 x 1920 frame (under about 10 pt on a phone), or you can't read it in the 390 px frame |
| `mobile-layout` | The page is a website or web app that has a responsive or mobile layout (open it at 390 px wide to check) |
| `composition` | The shot would sit better as a phone: a tall page, a single column, an app people use on phones, or a Short where the desktop card leaves dead space |
| `safe-zone` | Something the narration points at falls outside the 9:16 safe zone of the platform it will be posted to. These numbers are example values for a 1080 x 1920 frame; replace them with the target platform's own safe-zone numbers. Example: x 120-888, y 288-1248, and below y 840 keep to x 120-800, clear of the like and comment buttons |

Don't flag a shot when the content has no mobile version (a desktop IDE, a terminal, a native Mac or Windows app, a
Claude or ChatGPT desktop window), when it is a deliberate wide establishing shot, or when the point is the desktop
itself. Flag those `small-text` with a punch-in or a card instead.

A shot that needs a sign-in to anything other than a demo account is flagged `needs-owner`: say what account and
state it needs, and don't plan to record it until the video's owner says which account to use.

Done when every row has a verdict: keep, punch-in, card, or recapture.

## 4. Write the requests

For every recapture, add an entry to `<video workspace>/recapture/requests.json`. This file is the skill's output: it states what to re-record, for whatever person or tool records the phone clips next. The skill records nothing itself.

```json
{
  "video": "what-is-an-api",
  "cut": "s5-demo",
  "requests": [
    {
      "id": "s5-demo-r1",
      "shot": "seg-03",
      "replaces": { "take": "take 2026-01-15 1410", "in": 312.4, "out": 321.9 },
      "cut_time": { "in": 14.2, "out": 23.7 },
      "reason": ["small-text", "mobile-layout"],
      "url": "https://example.com",
      "state": "signed out, landing page",
      "auth": "none",
      "appearance": "dark",
      "actions": [
        { "at": 0.0, "do": "load", "note": "page settled before recording" },
        { "at": 2.5, "do": "scroll", "to": "#how-it-works", "say": "it builds the report for you" },
        { "at": 7.0, "do": "tap", "target": "Get started button" }
      ],
      "length_s": 9.5,
      "fps": 60,
      "placement": "short-screen-card",
      "privacy": "no personal data on this page"
    }
  ]
}
```

- `actions` follow the narration: each action lands on the word that names it, timed from the cut so the new clip
  drops into the same slot. Keep them to load, scroll (to an anchor, an element, or a fraction of the page), tap (a
  named element) and type (demo text only).
- `length_s` is the slot length plus a second either side for trimming.
- `fps` is the cut's frame rate, so the new clip drops into the same timeline.
- `placement` is `short-screen-card` (the top card of a Short), `long-insert` (a phone in a 16:9 frame), or
  `full-frame` (the phone fills a Short).
- `auth` is `none`, `demo` (the named demo account), or `needs-owner`.
- `privacy` names anything on the page that must be blurred or avoided.

Done when every recapture has an entry and the file parses (`python -m json.tool requests.json`).

## 5. Hand off

Hand the requests to whoever records the phone clips. List the `needs-owner` ones in the hand-off note so the owner
can pick the account. After the new clips are in, run steps 2 and 3 again on the render: a recaptured shot passes
when its text reads at 390 px wide.

## Where it fits

- On the cut list: after it exists, before the build. Requests found here get recorded before the build.
- On the render: alongside black frames, freezes and loudness. A `small-text` failure here blocks review.

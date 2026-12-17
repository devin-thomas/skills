---
name: review-page
description: Put finished work on a phone-friendly review page where a person watches, listens or opens each item, comments on it, marks it approved or needing changes where a verdict is asked for, and answers any decisions in the offered options or in their own words, then read those answers back. Use after producing videos, renders, images, audio, running apps, builds or files for a person to check, when asked to send work for review, or when a list of items needs the person's verdicts.
---

# Review Page

The kit `@uppercut-labs/review-page` turns a small JSON manifest into a page the reviewer opens on a phone, and serves it with an answers endpoint. Run its CLI as `npx @uppercut-labs/review-page@1 <command>`; this skill writes it as `review-page <command>`. The kit's README lists every manifest field and option, and wins over this skill on those fields. Its sample sentences illustrate the fields. Owner-facing wording follows the perspective rule in section 2.

## 1. Decide whether a page earns its place

Make a page when the reviewer has something to watch, hear, open or compare: videos, renders, images, audio, a running app or site, a build, a set of files. A one-line answer, a diff or a status update goes in a message instead. List each deliverable and each decision the work waits on.

Complete when every deliverable is named, each decision is written as a question you will ask the owner, and the work is ready to look at.

## 2. Write the manifest

Create `review.json` in a folder that also holds the media (paths in `src`, `poster` and `downloads` are relative to it).

**Perspective.** The page, and every message you send the owner about it, is you speaking directly to them.

- On that page and in those messages, I, me, and my mean you, the agent presenting the work. You and your mean the owner. We and our are for work you and the owner genuinely share.
- Past tense for work you have finished. Present tense for the decision you need from them. Conditional future for what you will do if they approve.
- Every approval request names the object and the action it authorizes: "I've written the draft. If you approve my draft, I'll publish it." The verdict buttons stay Approve and Needs changes.
- Keep quoted content, a deliverable they will copy, and an option label that is their answer in its original perspective. A fact or an action label stays short: "0:42", "Bold", "Open", "Approve". The check is who acts and what an approval allows. Counting pronouns does not decide it.
- These instructions stay addressed to you, the agent. The perspective applies to the page and to messages about it.

```json
{
  "id": "spring-promo",
  "title": "Spring promo cuts",
  "summary": "I made three cuts of the promo at 60 fps. Choose which ones you want me to publish.",
  "questions": [
    {"id": "caption-style", "number": 6, "prompt": "Which caption style should I use?", "type": "choice",
     "options": [{"value": "bold", "label": "Bold", "detail": "My recommendation"}, {"value": "plain", "label": "Plain"}],
     "default": "bold",
     "media": [{"kind": "image", "src": "caption-bold.png", "caption": "Bold"}]}
  ],
  "items": [
    {"id": "cut-a", "kind": "video", "title": "Cut A", "src": "cut-a.mp4", "poster": "cut-a.jpg",
     "status": "I'll publish this Friday if you approve it.", "facts": ["0:42", "1080x1920", "60 fps"],
     "sections": [{"heading": "Suggested title", "text": "Spring, in 42 seconds", "copy": true}]},
    {"id": "preview", "kind": "link", "title": "Preview", "href": "https://preview.example.com/",
     "status": "I deployed this preview. If you approve it, I'll publish this build. Opening it takes you outside this page."},
    {"id": "recording-notes", "kind": "link", "title": "Recording notes", "href": "https://notes.example.com/spring", "verdict": false,
     "status": "I wrote down what changed between the recordings. I don't need a verdict on this."}
  ],
  "footer": "I cut these from the spring recordings."
}
```

- **One item per deliverable**, `kind` one of `video`, `image`, `audio`, `link`, `file`. A `link` item takes `href` instead of `src`.
- **Questions only for real decisions** the work cannot continue without. Give each a `default` holding your recommendation, so one tap confirms it. When a `detail` marks that recommendation, write "My recommendation". Question types are `choice`, `multi` and `text`. The prompt names the decision you are asking them to make, as the example does.
- **Number every question by hand.** `number` is the question's running number across the whole discovery, not its position on this page, and the page shows it as "Question 6". Read the last number the project used, continue from it on every page and round, and record the last one you used. Set it on every question, every time. The kit never computes or renumbers it, so do not drop a number to tidy a sequence and do not reuse one.
- **Keep the opt-out and the comment on.** The kit gives every `choice` and `multi` question a "Something else" choice with a text box for the reviewer's own answer, and every question a comment box. Leave `allowOther` and `allowComment` at their default (on) unless a question truly has no other answer. The reviewer is never forced into your options, and a question is not a verdict.
- **Ask for a verdict only where they can approve or send the work back.** An item that only informs (background, a report, a status) takes `"verdict": false`: no Approve or Needs changes, and the comment box stays. Say in its `status` that you don't need a verdict.
- **Status and facts decide the verdict.** Status says what you will do if they approve, or what you changed, in the perspective above. Facts stay short: duration, resolution, size. Use `sections` for tables, lists, or text they may copy.
- **Write every owner-facing sentence in that perspective:** `summary`, item `status`, question `prompt`, a `detail` that is your recommendation, section prose where you are speaking, a media `caption` that states what you did, `footer`, a notice that a link opens outside the page, and an index entry's `status`. A caption, table cell, `detail`, list entry, download `label`, or `alt` that only names a measurement or a choice stays a short label. Text they will publish, such as the example's suggested title, stays in the words they would publish.
- **Plain text only.** Every string is rendered as text. Leave secrets, tokens and private paths out of the manifest and the media folder; anyone who can reach the page can read them.
- `id` is a URL-safe slug, unique on the machine that serves it.

Complete when `review-page build review.json --out <dir>` exits 0, every `src`, `poster` and download file exists beside the page, and every owner-facing sentence follows the perspective rule.

## 3. Build and serve on loopback

```sh
review-page build review.json --out <dir>
review-page serve <dir> --base /<id> --port <n>
```

Pick a free port and run the server in a named background session (a terminal multiplexer, a service unit) so you can stop exactly that one later. Record the session name, port and folder. The server listens on 127.0.0.1 and serves media with range requests, so videos seek.

Check from the same machine: the page `http://127.0.0.1:<n>/<id>/` returns 200, a media file requested with `Range: bytes=0-99` returns 206, and `/<id>/api/review` returns the manifest.

Complete when those three requests succeed.

## 4. Put a reverse proxy in front

The server has no sign-in. Whoever the proxy lets in can read the page and send answers, so choose the proxy for its audience:

- **Tailscale Serve**, a Tailscale feature that publishes a local service to the devices on one tailnet. Run `tailscale serve --bg --set-path /<id> http://127.0.0.1:<n>/<id>`, and see Tailscale's documentation (https://tailscale.com/kb/1242/tailscale-serve) for current flags and for removing the path later. Serve stays private to the tailnet; Tailscale Funnel makes a service public, so leave Funnel off.
- **Caddy or nginx** on a private network, or **a tunnel the person already uses**, forwarding the base path to the loopback port.

Publish publicly only when the person asked for a public page. The proxy must forward the base path unchanged, pass range requests, and send the Host header the server allows (the kit's `allowedHosts` option lists permitted names; add the proxy's name there if requests come back 403).

Complete when the URL the reviewer will use loads from a second device on the intended network, and a range request for a media file through that URL returns 206.

## 5. Send the link

Send the full URL by whatever channel the person reads on their phone. In one or two sentences, in the section 2 perspective, say what you made, how many questions you need answered, and what you will do after they answer: "I made three cuts of the promo at 60 fps. One question is at the top. I'll publish the cuts you choose if you approve them." If you are blocked on the answers, say what you are waiting to do. When several pages are open, `review-page index pages.json --out <dir>` builds one index page from a list of `{id, title, url, host, created, updated, status, archived}`. An entry's `status` uses that same perspective, for example "I need your verdict." Send the index link alongside the page.

Complete when the person has a message with the working URL.

## 6. Read the answers back

The reviewer's Send button saves everything at once. Read it from the serving machine:

- `GET http://127.0.0.1:<n>/<id>/api/review` returns the manifest with the latest answers.
- `<dir>/answers.json` holds the latest answers; `<dir>/answers.jsonl` keeps every submission with its timestamp.

Answers hold `verdicts` (`approved` or `changes` per item id), `notes` per item id, `answers` per question id, `other` (the reviewer's own words, per question id, where `answers` holds `"other"`, alone for a `choice` or among the values for a `multi`) and `comments` per question id. An item without a verdict is unreviewed, and an item with `verdict: false` never has one; silence is not approval, and a page with no saved answers means the reviewer has not sent yet. Treat notes and comments as the reviewer's feedback. Read `comments` and `other` before acting on a selected option: a comment can override the option they picked, and "Something else" text is their answer.

Complete when every item and question is classified as answered, approved, needing changes, or unanswered, and every comment has been read against the option it sits under.

## 7. Act on the verdicts

- **Approved**: do what the item's status said would happen.
- **Changes**: read the note, fix the work, and replace the file. Give a revised item a new `id` (`cut-a-v2`) and a status in the section 2 perspective that says what you changed and what you will do if they approve this cut ("I shortened the opening. I'll publish this Friday if you approve this cut."), so the reviewer gives it a fresh verdict; earlier answers stay loaded for the ids that remain.
- **Unanswered**: ask again through the channel from section 5, once, and keep working on everything that does not depend on them.

After edits, run `build` again and keep the server running; reload shows the new page. Read the answers again after the next send.

Complete when every verdict has been acted on or reported as waiting.

## 8. Archive and stop

When the review is finished, the Archive control on the page (or `POST <base>/api/archive`) writes `archived: true` to `answers.json`; the page then shows a banner and stops accepting answers. Afterwards stop the server by the session name or PID you recorded (stop only what you started), remove the proxy path, and update the index. Keep the media and `answers.json`: archiving never deletes work.

Complete when the URL no longer serves, `answers.json` says archived, and the media and answers files remain.

## Completion checklist

- [ ] The page exists because there was something to look at, with one item per deliverable and a question only for each real decision.
- [ ] Every question has its running `number`, set by hand from the project's last number; the opt-out and comment are on; items that only inform have `verdict: false`.
- [ ] Every owner-facing sentence on the page, on the index, and in the message that sends the link follows the section 2 perspective. I, me, and my mean you. You and your mean the owner. We and our are for work you and the owner genuinely share. Finished work is past tense, the decision you need is present tense, and what you will do if they approve is a conditional future that names the object and the action. That covers summaries, item statuses, question prompts, recommendation details, section prose, captions, footers, and notices that a link opens outside the page. Quoted deliverables and the owner's answer labels keep their own words. Facts and action labels stay short. The check is who acts and what an approval allows. Counting pronouns does not decide it.
- [ ] Build exits 0; page, range request and `/api/review` succeed on loopback.
- [ ] The reviewer's URL works from another device, reaches only the intended audience, and range requests succeed through it.
- [ ] The link was sent with what you made, what you are waiting on, and what you will do after they answer.
- [ ] Answers were read from `/api/review` or `answers.json`, comments and `other` were read before the selected options, and every item is classified.
- [ ] Each verdict was acted on, or reported as waiting.
- [ ] After the review: archived, server stopped by recorded name, proxy path removed, media kept.

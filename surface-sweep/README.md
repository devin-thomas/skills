# surface-sweep

Sweep an existing web app and fix observed defects. Requires an accessible app plus permitted browser automation and image inspection for a completed visual review. Without those capabilities, report source-only findings and untested surfaces.

Example: `Use $surface-sweep on the checkout and account flows at desktop and phone widths.`

Every sweep of a public site also loads its pages with analytics, tag-manager, replay, ads and tracking requests blocked, the way ad blockers and content blockers block them, and reports any page that goes blank or loses its headline, primary action or lead form. [blocked-resources.mjs](scripts/blocked-resources.mjs) runs that pass on its own, with the real uBlock Origin Lite extension or a pattern list.

Outputs: corrected product code, a finite coverage matrix, before/after evidence, and explicit remaining gaps. The optional browser-context probes use the project's existing harness; they do not install a browser. No companion skill is required.

Read [SKILL.md](SKILL.md) for the execution contract.

## For site owners

You don't need to be a developer. If you have an AI agent that can run a browser (Claude Code, Codex, Grok Build or similar), point it at this skill and ask it to sweep your site:

```text
Read the Surface Sweep skill at https://github.com/devin-thomas/skills/tree/main/surface-sweep and sweep https://your-site.example for visual problems, including what visitors with an ad blocker see. Don't change anything; give me the findings with screenshots.
```

The agent loads your pages at phone and desktop sizes, with and without blocked resources, and tells you what breaks, how badly, and what to ask your developer to fix.

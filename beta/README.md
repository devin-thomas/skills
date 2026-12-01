# Beta skills

Skills that work but are not released on `main` yet. They are not in the manifest or the npm package, and they may change or move without notice.

| Skill | What it does |
| --- | --- |
| [request-trace](request-trace/SKILL.md) | Quotes every statement of a long request as a numbered row with a reading, owner, status and evidence, kept in a file and checked against the work. |
| [rescue](rescue/SKILL.md) | Takes over a failed AI chat, stalled build or ordered list of prompts: recovers the intent, diagnoses what went wrong and finishes the work. |
| [credential-handoff](credential-handoff/SKILL.md) | Drives setup that needs values from a third-party dashboard: the person signs in, the agent finds, captures, routes and verifies the values. |
| [codex-turn-cost](codex-turn-cost/SKILL.md) | Reports a Codex turn's model, reasoning level, tokens, time, file additions and estimated API cost from local rollout logs. |
| [browser-verification](browser-verification/SKILL.md) | Reuses existing browser tooling for exploration and keeps durable checks in the project's test suite. |

To install one, point your agent at this folder on the `beta` branch:

```text
Install request-trace from https://github.com/devin-thomas/skills/tree/beta/beta/request-trace for this host.
```


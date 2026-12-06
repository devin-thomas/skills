# Beta skills

Skills that work but are not released on `main` yet. They are not in the manifest or the npm package, and they may change or move without notice.

| Skill | What it does |
| --- | --- |
| [codex-turn-cost](codex-turn-cost/SKILL.md) | Reports a Codex turn's model, reasoning level, tokens, time, file additions and estimated API cost from local rollout logs. |
| [leftovers](leftovers/SKILL.md) | Keeps everything a turn leaves hanging (an unproven check, a caveat, a follow-up, a risk accepted) in a LEFTOVERS.md ledger with one disposition per row, and keeps it out of replies. Every turn, you get a little bit back. |

To install one, point your agent at this folder on the `beta` branch:

```text
Install codex-turn-cost from https://github.com/devin-thomas/skills/tree/beta/beta/codex-turn-cost for this host.
```

## Moved to main

These four skills left this branch and are catalog skills on `main`. Install them from there:

| Skill | Location on `main` |
| --- | --- |
| browser-verification | [browser-verification](https://github.com/devin-thomas/skills/tree/main/browser-verification) |
| request-trace | [request-trace](https://github.com/devin-thomas/skills/tree/main/request-trace) |
| rescue | [rescue](https://github.com/devin-thomas/skills/tree/main/rescue) |
| credential-handoff | [credential-handoff](https://github.com/devin-thomas/skills/tree/main/credential-handoff) |

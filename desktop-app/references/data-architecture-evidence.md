# Evidence for data-architecture.md

From a research report on performance architecture, read 2026-11-19. "Verified" means the primary source was read that day.

## Facts the skill relies on

| Fact | Status | Source |
| --- | --- | --- |
| `node:sqlite` added in Node 22.5, unflagged in 22.13, release candidate from 24.15; Electron 45 ships Node 24.22.0 | verified | nodejs.org sqlite docs; Electron 45 release notes |
| Whether packaged Electron 45 exposes `node:sqlite` | unverified: test it on every Electron upgrade (Electron issue 47671 was a past regression) | — |
| `node:sqlite` and better-sqlite3 APIs are synchronous | verified | both docs |
| A hidden `<Activity>` keeps state and destroys Effects | verified | react.dev Activity reference |
| React 19.3 fixes `useSyncExternalStore` missing mutations made while hidden | verified | React 19.3 changelog |
| `useOptimistic` reverts when the Action ends | verified | react.dev useOptimistic |
| TanStack Query's default `networkMode: 'online'` pauses queries when the browser reports offline | verified | TanStack Query network mode docs |
| The React Compiler skips components that call `useVirtualizer`; passing the instance as a prop is the risk | verified | TanStack Virtual issue 1119, PR 1296 |
| Electron 45 has a build-time V8 code cache; `v8CacheOptions`; `module.enableCompileCache` (no `readOnly` in Node 24.22) | verified | Electron 45 blog (preview host), Node docs |
| Superhuman's offline hysteresis (10 to 60 s) and 5-minute no-progress timeout | verified | Superhuman engineering blog |
| Replicache is in maintenance mode | unverified (search excerpt) | — |
| No published startup budget for Slack, Linear or VS Code; T0 to T3 budgets are ours | verified absence in the sources read | — |

## Library choices (read 2026-11-19; npm "modified" and GitHub "pushed" dates, not release dates)

| Job | Pick | Alternative |
| --- | --- | --- |
| SQLite binding | `node:sqlite` if it loads in packaged Electron | better-sqlite3 13.2.0 (released 2026-11-14) |
| Query builder, optional | Kysely 0.29.9 | Drizzle ORM 0.45.4 |
| Page store | the starter's `store.ts` on `useSyncExternalStore` | Zustand 5.1.0 |
| Async data in the page | TanStack Query 5.108.1 with `networkMode: 'always'` for bridge reads | — |
| Virtual list | `@tanstack/react-virtual` 3.14.26 | Virtua 0.55.0, react-virtuoso 4.18.23 |
| Server sync | a hand-written outbox with idempotency keys | Zero 1.12.0, TanStack DB 1.0.0-rc, Electric 1.5.28 |
| Shared text, only if needed | Yjs 13.6.33 | Automerge 3.5.0, Loro 1.18.0 |

## Correction to earlier material

The Gemini pack's cookbook recipe 9 derives an idempotency key from a content fingerprint; use a random key stored before the first send instead. Its recipe 5 makes `'use no memo'` mandatory for the virtualizer; the reason it gives is wrong (see above).

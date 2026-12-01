
# Data architecture

**Job:** decide where data lives and how it moves so that every action a person takes answers on the next frame, nothing they typed is lost, and nothing claims to be saved or sent before it is.

**Status.** Written 2026-11-19 from a research report on performance architecture; its library table and sources are in [data-architecture-evidence.md](data-architecture-evidence.md). **No rule here has been built into an app yet** (every row's Builds is 0). The three-system starter proves only that unsaved drafts survive a kill (rule 44) and a renderer crash. Say "unverified" for everything else until a build checks it.

## Constraints that decide the design

- **Memory.** A content app has about 300 MB private memory after idle ([Rules for every branch](../SKILL.md)). The media converter built with it idles at 238 to 243 MB, so roughly 60 MB is left for a database, caches, kept-alive views and any extra process. Every choice below that costs memory gets a `memory` check before it ships.
- **No network from the page.** The content app's page has `connect-src 'none'`. Server traffic goes through the main side; the page talks to it only through the bridge.
- **SQLite bindings are synchronous** (`node:sqlite`, better-sqlite3), so the database never runs on the main thread: a worker thread or a utility process.
- **React 19.3 or later**: it fixes `useSyncExternalStore` missing store changes made while an `<Activity>` is hidden.

## Procedure

1. **List the data and its owner.** For each kind: who creates it (the person, the tool, a server), how much of it, and what losing it costs. Record in `docs/DECISIONS.md`.
2. **Choose the store.** User content lives in one SQLite file opened outside the main thread (`node:sqlite` if it loads in the packaged Electron, else better-sqlite3); the page holds only the window it shows. Schema version in `user_version`; each migration runs in one transaction after a `.pre-v<N>.bak` copy; a build that finds a newer schema opens read-only. Small state (drafts, selection, filters, scroll offset, undo) lives in a keyed store outside React (the starter's `store.ts` pattern) and is persisted by the store, never by an Effect: a hidden `<Activity>` destroys Effects and their pending saves.
3. **Make writes honest.** A write the person would mind losing commits (`synchronous=FULL`) before the UI says saved, within the premium bar's one-second loss limit (rule 44). Local actions (rename, reorder, edit) are the commit itself, applied in the same task.
4. **Make remote actions optimistic but durable.** An action that needs a server or the tool shows its expected result at once and writes an outbox row first: id, a random idempotency key made before the first send and reused on every retry (never derived from content), state `queued`, `sending`, `unknown`, `failed` or `done`. `useOptimistic` is display only; it reverts when the action ends. A send with no reply is `unknown`, never shown as sent and never resent where the destination cannot drop duplicates.
5. **Launch from cache.** Paint the last stored rows before the tool or server answers; revalidate after. A refresh never moves what the person is reading: focused row, selection and scroll anchor stay. Bridge-backed TanStack Query reads use `networkMode: 'always'`.
6. **Sync in the background.** One outbox engine on the main side, one row at a time per destination, retry with jittered backoff. Status in plain words with a pending count; a rejected item stays listed with a retry that can succeed and Copy details. After resume (`powerMonitor`), wait a moment, re-check, retry. Pick server-authoritative rebase by default; a CRDT (Yjs) only for shared text.
7. **Lists.** Virtualize over 50 rows (premium bar rule 26). Rows render in the component that calls `useVirtualizer`; never pass the instance to a child (it defeats the React Compiler's memoization; TanStack Virtual issue 1119). Keep the scroll anchor on insert above the viewport.
8. **Render incrementally.** No text input's value inside a Transition; heavy derived views use `useDeferredValue`. Parsing or diffing over about 100 items yields (`scheduler.yield`) or moves to a worker.
9. **Keep state across views.** Views that people return to stay mounted with `<Activity mode="hidden">` when memory allows (measure it), or restore scroll and selection from the store. After a renderer reload or relaunch the same view, selection and draft come back.
10. **Measure start.** Record marks T0 (process start), T1 (window shown), T2 (first content from cache) and T3 (interactive, tool checked) on every launch; each has a budget that may not grow. Report the first launch after boot separately. Load only the first view's code before T2.

## Checks

| # | Rule | Check | Builds |
| --- | --- | --- | --- |
| A1 | The store opens off the main thread and the page uses no renderer storage API for user content | shell-check: no SQLite import in main-process files; page source has no `indexedDB` or `localStorage` for content | 0 |
| A2 | Saved means committed: kill right after the saved state shows, relaunch, the row is there | kill test against the store | 0 |
| A3 | A failed migration leaves the original file and opens a designed error | test: migration that throws midway | 0 |
| A4 | Every outbound action has a stored random idempotency key before its first send; kill at any point loses no queued action | test and kill | 0 |
| A5 | No reply means "unknown", shown as such, not resent where dedupe is impossible | test: destination that never answers | 0 |
| A6 | First content shows from cache before a 5 s stalled tool or server answers | audit with a stalled stand-in; T2 mark before the answer | 0 |
| A7 | A refresh that inserts or reorders rows keeps focus, selection and scroll anchor | audit: insert above the viewport during a refresh | 0 |
| A8 | Hiding and showing a view loses no draft typed less than 200 ms before | audit: type, switch, switch back | 0 |
| A9 | No long task over 50 ms while typing during a background refresh | typing run with a refresh running | 0 |
| A10 | T0 to T3 recorded and within budget; the module list before T2 matches an allowlist | measure on each system | 0 |
| A11 | Everything above fits the memory budget idle and during the longest job | memory | 0 |

## Done when

- `docs/DECISIONS.md` names the store, where it runs, the sync model and the start budget, with the memory measured.
- Each applicable check ran with its output kept, or is reported unverified with the reason.

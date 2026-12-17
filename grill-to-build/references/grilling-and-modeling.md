# Grilling and Modeling

## Contents

- Question budget
- Numbering questions
- Selecting questions
- Round format
- Modeling understanding
- Derived and stored state
- Discovery completion
- Scope control

## Question budget

Use at most 5 rounds and 20 questions by default. Ask roughly 3-4 questions per round and stop early when shared understanding is sufficient. The goal is to expose high-impact unknowns, not collect every conceivable requirement.

Presentation and editable-model format are selected silently from host capabilities and established preferences; no first-round format question is required. Follow [presentation-and-interaction.md](presentation-and-interaction.md) for native ChatGPT/Claude handling and [preferences-and-diagrams.md](preferences-and-diagrams.md) for durable model source, overrides, fallback, and persistence. Retain the running total and each round's question numbers in `PROJECT.md` across resumes. If material uncertainty remains at the limit, mark affected work blocked and resolve it before declaring the pack ready.

## Numbering questions

Every question has a number that never changes. The numbers are the running total of questions asked, kept by hand.

- **Assign the number when you write the question.** It is the next number after the running total in `PROJECT.md`. The first question of a project is Question 1, and a round's first question follows the last number of the round before it, even when some of that round is still unanswered.
- **Write the number into the question's own text**, as "Question 6" at the start of the question or its heading. Do this on every surface: a chat message, an Artifact, a review page, a form, plain Markdown. Do not use a numbered list, an ordered-list element, a form step counter, a CSS counter, or an array index to produce it. Those restart on every page and renumber when an item is added or removed. In Markdown write `**Question 6.**` and letter the options (A, B, C) so no renderer can change either.
- **Never renumber and never reuse.** A question that is withdrawn, merged, or superseded keeps its number in `PROJECT.md`, marked as withdrawn, and still counts in the running total. A question asked again because it is unanswered keeps its number. A follow-up or rewording that asks something different is a new question with the next number.
- **Show the count.** Open each round with its range and the running total against the budget: "Round 2: Questions 5 to 8. 8 asked so far; the budget is 20." If the user adds or answers things out of order, the numbers still stand.
- **A comment box is not a question.** A free-text "anything else" box and the comment field on each question hold the user's own words. They take no number and do not count against the budget. When a comment raises a matter that you then ask about, ask it as a numbered question.
- **Cite the number in the answer.** When you acknowledge a round, restate each answer with its number and a short form of the question ("Question 6, sync scope: on demand only"). `PROJECT.md` records the number beside each answered or open question, and ADR entries cite the questions they came from ("Q5, Q6"). If the user refers to "question 2" and the number does not match a written number, restate the question you took them to mean so a mismatch shows.
- **Resuming.** Read the running total and each round's numbers from `PROJECT.md`. When a pack counted questions but never numbered them, number the earlier questions in the order they were asked, record that in `PROJECT.md`, and continue from the total. Never restart at 1.

## Selecting questions

Rank uncertainty in this order when relevant:

1. Product boundaries
2. Domain model
3. State transitions
4. Data integrity
5. User workflow
6. Platform architecture
7. Persistence
8. External dependencies
9. Destructive behavior
10. Acceptance criteria

Avoid spending the question budget on colors, exact spacing, speculative future features, minor naming, or implementation details that are easy to reverse.

Keep questions short, concrete, and independently answerable. Offer choices when that reduces ambiguity. If recommending an answer, state why and what follows from it.

## Round format

After each answer round, record the round's question numbers and the new running total in `PROJECT.md`. Integrate answers into canonical `PROJECT.md` sections beside their question numbers, and resolved terminology into `GLOSSARY.md` or the mapped domain glossary. Add or supersede consequential ADR entries that cite their question numbers, capture deferred value in Ideas, and update the living model if the mental model changed. Where supported, refresh the in-chat/Artifact representation from accepted answers. Never treat widget-local selections as decisions until submitted, and never use discovery artifacts as a chronological chat log.

## Modeling understanding

Choose the smallest visual format that represents the uncertainty being resolved: a system map for boundaries, an entity relationship model for a domain-heavy product, a state model for lifecycle-heavy behavior, or a flow model for workflows. Use Mermaid, FigJam, a design canvas, or another maintainable medium according to user preference and available tools. Do not add diagrams as decoration.

Respect a no-diagram preference by maintaining the same semantics in prose and tables. For external canvases, retain a textual model and verified link in `PROJECT.md` and report synchronization failures.

Maintain ubiquitous language in `GLOSSARY.md` (or the mapped domain glossary) rather than in general project notes. Define any entity, role, status, ownership term, lifecycle name, or calculated concept that could be interpreted differently. Reuse the chosen terms in database names, model names, variables, UI labels, tests, and tickets. Avoid synonyms that fracture the model.

## Derived and stored state

Classify meaningful concepts as stored explicitly, calculated or derived, inferred, or external. Do not persist a derived value as a second source of truth without a documented reason. Record consequential state-model decisions in `PROJECT.md` and ADR, with terms in `GLOSSARY.md`.

## Discovery completion

Stop grilling when important entities and relationships, lifecycle behavior, required data and ownership, destructive operations, major failures, platform/storage boundaries, constraints, and meaningful edge cases are understood and remaining uncertainty is inexpensive and reversible. Summarize the agreed project before writing the specification.

## Scope control

Classify each newly surfaced feature as required now, valuable but deferred, or disposable. Put required behavior in `PROJECT.md` and SPEC. Put valuable deferred work in Ideas. Keep current architecture from blocking credible future needs, but do not build deferred capabilities merely because they are plausible.

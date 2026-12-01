# Orchestration Patterns

Load this reference when choosing or refining a multi-agent topology.

## Map / Reduce

Best for broad exploration, research, audits, repository reconnaissance, or cataloging.

- Partition by subsystem, directory, platform, source family, or question.
- Give each worker a non-overlapping slice.
- Ask workers to return concise evidence and confidence, not long narration.
- Root deduplicates, reconciles, and synthesizes.

Example decomposition:

- Worker A: inspect rendering pipeline.
- Worker B: inspect lifecycle/threading.
- Worker C: inspect build/CI/environment differences.
- Root: reproduce, correlate evidence, choose fix, validate integration.

## Hypothesis Fan-Out

Best for bugs with multiple plausible causes.

- Root enumerates distinct hypotheses first.
- Assign one or a small related set of hypotheses per worker.
- Require each worker to state what evidence would support or falsify its hypothesis.
- Prefer reproduction or code-path evidence over speculation.
- Root compares evidence and pursues the strongest surviving explanation.

## Disjoint Implementation

Best when a change naturally crosses independent modules.

- Assign explicit file or directory ownership.
- Freeze shared interfaces before parallel edits when possible.
- Do not let multiple workers casually edit the same shared file.
- Root owns cross-cutting integration files unless one worker is explicitly assigned them.
- Each worker returns changed files and validation run.

Example:

- Worker A: backend endpoint and tests.
- Worker B: client API wrapper.
- Worker C: UI component and UI tests.
- Root: shared types, integration, end-to-end validation.

## Implement + Verify

Best for important fixes where speed and confidence both matter.

- Worker A implements the bounded change.
- Worker B independently studies the bug/spec and prepares validation or a review checklist without copying A's reasoning.
- Root inspects the implementation against B's independent criteria and runs integrated tests.

This is intentional duplication for verification, unlike accidental duplicate work.

## Adversarial Review

Best for architecture, security-sensitive reasoning, migrations, performance claims, or conclusions with meaningful downside if wrong.

- Root or one worker proposes the design/conclusion.
- Reviewer worker is explicitly asked to find counterexamples, hidden assumptions, regressions, or missing evidence.
- Root resolves each substantive objection before finalizing.

## Pipeline

Best when stages are separable but sequential overall.

- Use sub-agents only inside stages that have internal parallelism.
- Do not spawn downstream workers before required upstream artifacts exist.
- Keep handoff contracts explicit.

Example:

1. Parallel discovery workers.
2. Root selects design.
3. Parallel disjoint implementation workers.
4. Parallel verification workers.
5. Root integrated validation.

## Worker-count heuristic

Do not choose a worker count first. Choose independent work units first.

A good worker count is the number of valuable concurrent work units, bounded by harness limits and integration cost. A task with two real workstreams should usually use two workers, not five. A broad audit may justify more.

## Follow-up delegation

Spawn a follow-up worker when a returned result opens a new independent branch that can proceed concurrently with remaining root work. Avoid serial chains of tiny worker calls when the root can finish the step directly.

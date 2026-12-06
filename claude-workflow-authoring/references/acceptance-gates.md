# Acceptance gates and compliance rubric

This file belongs to the `claude-workflow-authoring` skill. It defines **mandatory review actions**, not a guarantee that any particular workflow has passed. Assign every gate `pass`, `fail`, `not_tested`, or `blocked` with evidence. Mark the overall result `not_executed` until a real run is observed.

| Gate | Must demonstrate | Failure is blocking when… | Evidence to retain |
|---|---|---|---|
| G0: source and environment | Complete authoritative brief read; current workflow and skill docs checked; runtime capabilities assessed | Original brief missing or undocumented critical API used | Brief hash/path; docs URLs/date; version/tool assumptions |
| G1: manifest/traceability | Every mandatory brief item has stable ID, owner, expected output and check | Any mandatory item has no mapped implementation/check | Requirements ledger; artifact manifest; counts |
| G2: orchestration | Script matches the built-in workflow-authoring skill and current documentation; each barrier names the gate that needs it; explicit dependencies | A primitive is used against the built-in skill or the documentation, or a dependent phase starts without verified inputs | Reviewed JS; phase graph; phase test |
| G3: agent contracts | Typed outcome, expected paths, opened source IDs, completed and missing IDs, constraints | Failed/partial agent has no detectable failure representation | Agent prompts; schema validation results; failure simulations |
| G4: evidence | Every final material claim corroborated, qualified, or excluded; contradiction adjudication | Unsupported/contested claim is asserted as established; verification drops claims without disclosure | Structured claim ledger; source locators; verdicts |
| G5: outputs | Each deliverable implements every mapped requirement, including separate code/data artifacts | Required output absent or reduced to an index/description | Crosswalk; content audit; executable fixtures |
| G6: artifact validation | Independently read files; parse structured outputs; inspect substance and tests | Files were only self-reported, cannot be read, or key checks failed | File/parse report, execution logs, spot-check log |
| G7: failure and repair | Missing items stay missing; bounded correction; safe replay; retest | Missing item masked; critical critique finding unfixed; unsafe repeatable write | Per-item outcome map; repair log; replay policy |
| G8: certification | Accurate aggregate outcome and verification report | Claims “complete” while any mandatory gate failed or not run | Overall status; exceptions; final manifest |

## Status and severity semantics

- `pass`: an actual check succeeded, with proof.
- `fail`: a performed check found a violation.
- `blocked`: required evidence/tool access is unavailable or a dependency failed; not a pass.
- `not_tested`: no check attempted or no run logs. Never silently convert to pass.
- `complete`: all mandatory requirements satisfied, every required artifact checked, and evidence-coverage gate passed.
- `incomplete`: work executed but at least one requirement remains blocked, failed, or explicitly outside the *approved* partial contract.
- `failed`: workflow cannot produce a reliable result or cannot proceed due to critical errors.
- `not_executed`: script or plan produced, but its real orchestration and outputs have not been observed.

### Findings labels

Two independent dimensions: urgency and confidence.

| Urgency | Meaning |
|---|---|
| Required fix | Definitive requirement miss/static defect/documented incompatibility, or unverified runtime mechanic on a critical execution path |
| Reliability improvement | Realistic coverage, correctness, cost, side-effect or replay risk not proven to fail |
| Optional refactor | Style/readability only, no necessary semantic change |

| Evidence | Meaning |
|---|---|
| Confirmed static | Directly demonstrable from source code without running it |
| Documented | Supported by a current primary runtime reference |
| Risk | Possible effect cannot be established without runtime test or a better spec |
| Execution-observed | Actual logs/artifacts/tests show behavior |

Do not use an opaque weighted score to override a blocking gate. An overall numeric score may summarize progress, but only after reporting failures explicitly.

## Mandatory failure-injection checks for complex workflows

When a runnable test environment is available, exercise a **small, authorized fixture** with these cases. If a case cannot be exercised, mark it `not_tested` and make it visible in the release report:

1. A track succeeds with **zero** claims or discoveries (legitimate empty result).
2. A research agent returns `null` or an invalid schema (failure must remain visible).
3. One expected file is absent although an agent returns its path (gate must block).
4. JSON or CSV artifact is empty or malformed (parse failure must block).
5. An evidence record has a nonexistent locator or a claim lacks a source (must be unverified).
6. Two verifiers disagree (must trigger adjudication or remain contested).
7. A verifier cannot open a source (must be unverified, not refuted).
8. One writer fails, then a corrected run is replayed (must not erase valid work or silently skip failed input).
9. Critic finds a serious missing requirement (must trigger repair/recheck or mark incomplete).
10. Selected agent/tool/model is unavailable (must stop or explicitly degrade only by approved policy).

## Example: reconciling a research brief with its ledger

For a research brief that asks for tracks, adversarial verification and a fixed set of final documents, the ledger must contain **all** of the brief's track bullet points, not merely these high-level anchors:

- Every research track named in the brief, each with leaf-level required topics and independent source checks.
- The exact number of final documents the brief lists. A QA document the workflow adds, such as a critic's gap list, is **not** a substitute for any of them.
- **Two** explicitly distinct adversarial lenses for material research claims, where the workflow promises them.
- A shared cross-agent source and contradiction model, and an adjudication pass.
- The secondary machine-readable data the brief requests, such as a JSON catalog or a CSV matrix.
- **Usable source and fixture artifacts** wherever the brief asks for reusable code, not merely a Markdown catalog of hypothetical artifacts.
- The brief's ultimate usability test: can an engineer apply the work to an *unfamiliar* input? If no licensed or available test input exists, specify a legally usable open-source stand-in and label any unperformed end-to-end test `not_tested`.

Run the `validate_artifacts.py` helper on real output files. It cannot check source authenticity or semantic correctness; pair it with a source-level review and ledger reconciliation.

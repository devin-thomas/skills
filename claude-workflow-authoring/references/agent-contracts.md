# Agent and ledger contracts: recommended design

These are reference shapes for workflow **authors**. Adapt to the real task, and recheck runtime schema support before deployment. They describe logical fields, not a promise that the workflow runtime supports JSON Schema validation of every advanced constraint.

## Researcher result (logical JSON)

```json
{
  "status": "complete",
  "trackId": "02",
  "expectedArtifacts": ["out/tracks/02-retry-behavior.md"],
  "completedRequirementIds": ["T02.backoff", "T02.timeouts"],
  "missingRequirementIds": [],
  "openedSources": [
    {
      "sourceId": "examplelib@abc123:src/retry.c",
      "url": "https://example.com/examplelib/blob/abc123/src/retry.c",
      "revision": "abc123",
      "locators": ["lines 90-135"],
      "actuallyInspected": true
    }
  ],
  "claims": [
    {
      "claimId": "T02.C01",
      "claim": "[Illustrative claim — replace with inspected evidence]",
      "layer": "library",
      "confidence": "verified",
      "sourceIds": ["examplelib@abc123:src/retry.c"],
      "locators": ["lines 90-135"],
      "requirementIds": ["T02.backoff"],
      "reasoning": "[Describe observed code, not an unsupported assumption]"
    }
  ],
  "openQuestions": [],
  "errors": []
}
```

Use `status: 'partial'` only with explicit missing IDs. A legitimate complete agent may return zero claims. Require actual output file verification **separately**. If one source is inaccessible, record its URL/path and failure reason, but `actuallyInspected` must remain false.

## Independent verifier record

```json
{
  "claimId": "T02.C01",
  "lens": "replicate",
  "verdict": "supported",
  "openedSourceIds": ["examplelib@abc123:src/retry.c"],
  "decisiveLocators": ["lines 90-135"],
  "evidence": "[Brief paraphrase of what the source actually says]",
  "contradictingSourceIds": [],
  "error": ""
}
```

A source string may be empty for a *failed* attempt, but **a supported verdict with no opened, located source is invalid**. Replication and refutation verifiers should not inherit unverified conclusions from other verifiers. Refutation is a supported contradictory finding, not just missing confirmation.

## Canonical ledger record

```json
{
  "claimId": "T02.C01",
  "text": "[claim]",
  "scope": "examplelib @ revision abc123",
  "researcherConfidence": "verified",
  "sourceIds": ["examplelib@abc123:src/retry.c"],
  "requiredBy": ["D01", "D04"],
  "replicate": {"verdict": "supported", "locators": ["..."]},
  "refute": {"verdict": "unverified", "locators": []},
  "adjudication": {"outcome": "unverified", "reason": "No independent second corroboration"},
  "publishAs": "unverified"
}
```

Do not flatten ledger records into `id | status | claim | notes` if downstream agents need sources, version, disagreements, or proof. Preserve machine-readable JSON at a stable path and optionally generate a human-readable Markdown view.

## Workflow skeleton (illustrative; signatures per the built-in skill)

**Each barrier below exists because a gate needs every result of the stage before it.** Stages without such a gate chain as `pipeline` stages, as the built-in workflow-authoring skill describes. The following is a design sketch, not an executable standalone workflow; `researchAgent(...)`, `validatorAgent(...)`, etc. represent tool-capable `agent(...)` calls whose schemas you must define.

```js
export const meta = {
  name: 'example-research',
  description: 'Example of explicit dependency barriers',
  phases: [
    { title: 'Research' },
    { title: 'Gate research' },
    { title: 'Verify' },
    { title: 'Adjudicate' },
    { title: 'Synthesize' },
    { title: 'Gate outputs' },
  ],
}

phase('Research')
const researchResults = await pipeline(trackManifest, track => researchAgent(track))
const researchState = reconcileById(trackManifest, researchResults)
assertComplete(researchState, 'Research')

phase('Gate research')
const researchCheck = await validatorAgent(researchState.expectedPaths)
assertGate(researchCheck, 'Research artifacts')

phase('Verify')
const allClaims = stableUniqueClaims(researchState.results)
const verificationPairs = await pipeline(allClaims, c =>
  parallel([() => verifyAgent(c, 'replicate'), () => verifyAgent(c, 'refute')]))
assertComplete(reconcileById(allClaims, verificationPairs), 'Verification')

phase('Adjudicate')
const ledger = adjudicateOrLabelUnknown(allClaims, verificationPairs)
assertClaimGate(ledger)

phase('Synthesize')
const writingResults = await pipeline(deliverableManifest, d => writeAgent(d, ledger))
assertComplete(reconcileById(deliverableManifest, writingResults), 'Synthesis')

phase('Gate outputs')
const outputCheck = await validatorAgent(deliverableManifest)
assertGate(outputCheck, 'All artifacts')
return { outcome: 'complete', researchCheck, outputCheck, ledgerSummary: summarize(ledger) }
```

**Important:** The helper names shown are conceptual user-defined *pure JavaScript* functions. The orchestration **may not** perform its own filesystem checks; `validatorAgent` needs actual file tools, and its report needs deterministic checks and paths. This sketch does not contain repair rounds, exception trapping, or all needed schemas. Add them for production. Take every signature, including `pipeline` stage callbacks, from the built-in skill rather than from this sketch.

## Output acceptance and independent checks

Each writer receives a list of **mandatory requirement IDs**. It returns:

```json
{
  "status": "complete",
  "deliverableId": "D08",
  "expectedArtifacts": ["out/deliverables/08-tooling.md", "out/artifacts/check_retry_trace.py"],
  "completedRequirementIds": ["D08.scripts", "D08.examples", "D08.fixtures"],
  "missingRequirementIds": [],
  "sourceClaimIdsUsed": ["T11.C01"],
  "checksActuallyRun": [{"name": "python-self-test", "result": "pass", "evidencePath": "out/validation/script-test.log"}],
  "openQuestions": [],
  "errors": []
}
```

The validator independently opens each path, parses what should be parseable, checks against source requirements and tests, and returns `gate: pass|fail`, including exact failed IDs. A correction pass must be **bounded** and must revalidate the changed artifact plus dependent deliverables.

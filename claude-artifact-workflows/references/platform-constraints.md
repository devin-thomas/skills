# Platform constraints and storage behavior

Verified 2026-11-16 against Claude Code docs (https://code.claude.com/docs/en/artifacts, sections "Page constraints" and "Offer a file download") and the Claude Help Center (https://support.claude.com/en/articles/17153992 and /9547008). Re-check before relying on a limit; the products change.

| Topic | Rule | Source status |
|---|---|---|
| Shape | One self-contained page; no backend, cannot authenticate viewers, cannot serve routes | external-verified |
| Scripts | Only from cdnjs.cloudflare.com, unpkg.com, cdn.tailwindcss.com, code.jquery.com and jsDelivr `/npm/` paths | external-verified |
| Other externals | Google Fonts allowed; every external image and all other scripts, stylesheets and fonts are blocked | external-verified |
| Network from the page | fetch, XHR and WebSocket reach only the page's own origin and Google Fonts; connector calls go through claude.ai and must be declared | external-verified |
| Downloads | A page cannot start a download (links to `data:` or `blob:` too). Ask for the downloads capability and use a button | external-verified |
| File type and size | `.html`, `.htm` or `.md`; UTF-8 (or UTF-16 LE with BOM); U+FFFD refused; rendered size at most 16 MiB | external-verified |
| Sharing | Private by default; share with an organization, a shared folder, or a public link where the plan and admin allow it | external-verified |
| Publishing requirement | Claude Code needs a claude.ai login (not API-key, Bedrock, Vertex or Foundry sessions) | external-verified |
| Storage API | `window.storage` get, set, delete, list; second argument `shared` true or false; personal versus shared | external-verified (Help Center describes personal and shared storage; method names from third-party captures) |
| Storage limits | Help Center: 100 MB and 25,000 documents by default; legacy artifacts 20 MB, text only, storage works only after publishing | external-verified |
| Missing key | `get` throws instead of returning null; wrap in try/catch | third-party observation, consistent with the template tests |
| Browser storage | `localStorage`, `sessionStorage` and cookies are reported as unsupported in artifact sandboxes | third-party observation, not in the official pages read |
| Outside claude.ai | `window.storage` does not exist; calls throw. The templates fall back to memory | observed in this run |
| Signed-out viewers | They may see little or nothing of stored data; do not put the main content in storage | external-verified (published storage note) |

Allowed script hosts are encoded in `scripts/artifact_lint.py` and `scripts/artifact_verify.mjs`; update both together.

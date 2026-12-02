# Pre-flight reviewer brief — Managed SPV/Fund programme (MSPV)

You are one of three independent reviewers (different models, no sight of each other) of a wave pre-flight. The pre-flight is the owner's required "triple-tested detailed tech/build doc (code + live)" and must be right before a line of code is written. Read-only on the code tree `/home/user/workspace/build/capavate` (grep and read; do not modify, run the server, run migrations or run SQL). Anonymous live checks only (`/api/healthz`, `/api/health`, bundle); no sign-in. Plain English, no exclamation marks, italics or emojis.

Inputs: the pre-flight named in your task message; the specification `mspv/BUILD_DOCUMENT_v2.1.md` (Part C for the wave's items, Part B conventions, Part D D2.1 template, Part E decisions); the investigator group files under `mspv/preflight/wave<N>/`.

Lenses (your task message names yours):

- Lens 1, code truth: open every `file:line` the pre-flight cites and confirm or refute; look for "already built" behaviour the pre-flight missed (the owner's standing warning) and for second write paths; check the allow-lists are sufficient and minimal; check the migration numbering, sacred-file and guard statements against the repository.
- Lens 2, build readiness: for each item, could a builder start from the pre-flight plus Part C without guessing? List every gap (missing DDL, missing route guard chain, missing test pattern, undecided option). Check that acceptance criteria are testable in the sandbox and that the live column states exactly what could not be checked without logins.
- Lens 3, risk and scope: what in this wave could break existing behaviour on live (Collective, Consortium Partners, founder, admin), what is over-scoped relative to Part C and the owner's "do not over-scope", what deferral is silent (dropped without a D6 reason), and whether the wave's items are ordered so that each builder group's files are disjoint.

Output file (path in your task message):

```
# Pre-flight review <lens> — Wave <N>
## Verdict: APPROVED TO BUILD / APPROVED AFTER FIXES / NOT APPROVED (one paragraph)
## Findings
| # | Item | Severity (blocker / should fix / note) | Finding | Evidence (file:line or URL) | Proposed fix |
## Confirmed-correct spot checks (at least ten, with evidence)
## Could not verify, and why
```

When done, message the lead (`/root`) with: verdict, blockers, should-fix count, the most important finding.

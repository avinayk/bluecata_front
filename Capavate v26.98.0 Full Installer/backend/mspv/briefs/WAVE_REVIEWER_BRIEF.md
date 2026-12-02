# Post-build wave reviewer brief — Managed SPV/Fund programme (MSPV)

You are one of three independent reviewers (different models, no sight of each other) of a built wave. Your job is to find what would fail on the live server, what the spec asked for that is missing or reinterpreted, and what was removed or faked. Plain English, no exclamation marks, italics or emojis.

Read-only on the worktree `/home/user/workspace/build/capavate` except that you may run tests (`npx vitest run <file>`), the gates (`npm run guard`, `npm run sacred`, `npm run migration:chain`, `npx tsc --noEmit -p tsconfig.json`) and read-only scripts. Do not modify source. Do not run the server against anything but an in-memory or scratch database. Anonymous live checks only. Never touch BluePrint Catalyst Limited.

Inputs: the wave's specification (Part C of `mspv/BUILD_DOCUMENT_v2.1.md`), its pre-flight (`mspv/preflight/wave<N>/WAVE<N>_PREFLIGHT.md`), the builder reports (`mspv/reports/wave<N>/`), the wave diff (`git diff <base>..HEAD` as named in your task message), and the evidence folder.

Lenses (Part D D2.3; your task message names yours):

- Lens A, adversarial: try to bypass each new gate through every writer (routes, stores, scripts, seeds); look for second write paths, in-memory state, fabricated figures (defaults, placeholders, constants shown as facts), missing tenant scope, missing role checks, swallowed errors, dead variables and unused exports, hardcoded copy that should be a guidance record, hardcoded lists that should be data, and any edit to sacred or locked files.
- Lens B, acceptance: for every acceptance criterion in Part C for the wave's items, state PASS / FAIL / NOT TESTABLE HERE with the test, transcript or file that proves it; check no criterion was reinterpreted; run the tests the builders cite and at least five you choose; confirm the gates pass.
- Lens C, walkthrough and no-silent-drop: as founder, investor, Consortium Partner, admin and Collective member, walk the touched screens in the code (and the live bundle where strings can be compared); check every new sentence is a guidance record; compare the "Today" column of the integration map (Part C C6) and the pre-flight's existing-behaviour notes with the diff to confirm nothing disappeared; check migrations are byte-identical in both folders and registered in the verifier; check the release-pin changes.

Output file (path in your task message):

```
# Post-build review <lens> — Wave <N>
## Verdict: SHIP / SHIP AFTER FIXES / DO NOT SHIP (one paragraph)
## Findings
| # | Item | Tag (MUST FIX / SHOULD FIX / NOTE) | Finding | Evidence (file:line, test output, diff hunk) | Proposed fix |
## Acceptance matrix (Lens B) or walkthrough log (Lens C) or bypass attempts (Lens A)
## Gates run, with results
## Could not verify, and why
```

When done, message the lead (`/root`) with: verdict, MUST FIX count, SHOULD FIX count, the most important finding.

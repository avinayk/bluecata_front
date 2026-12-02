# Wave 4 release gates (run in the lead worktree at the release commit, base ebe93be)

- tsc: baseline 716, candidate 713, 0 added in changed files. The "added" and "removed" lines (17/20 at the release commit, 20/23 at fix round 1) are all marked NOISE by the delta tool: unchanged files whose message word-bags differ only because the worktree path (`wt-w4-lead`) appears in the elided message text instead of `capavate`. The Wave 3 final run showed 0/3 for the same 713 errors; the noise lines are a property of the comparison (message word-bags with paths), not of the code: 0 added in changed files is the gate.
- sacred: 0 violations; the same three delegated exceptions as every earlier wave.
- guard: 696 rows, identical to the Wave 3 final (`guard_delta.txt` byte-identical after the path substitution).
- release pins: pass at 26.85.0.
- migration chain: 274 files (270 plus 0299 to 0302); the same pinned 0040 and 0000 pre-existing items; otherwise identical to the Wave 3 final.
- schema parity: 274 scanned; divergences 538 to 550, the 12 new ones all covered by the `server/lib/mspvW4Schema.ts` self-heal installer (0299, 0300, 0301 listed); the 117 baselined-without-installer items unchanged.
- prohibition fence: identical to the Wave 3 final after the path substitution.

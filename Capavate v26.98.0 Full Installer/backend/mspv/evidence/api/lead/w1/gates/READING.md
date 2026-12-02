# Reading of the Wave 1 integration gates (head 6f79bdbf, base worktree 2763bf6a)

Rule: same failures as base, none new. Every red gate was run in the base worktree with the same command and the normalised outputs compared (`diff_*.txt`).

- tsc: baseline 705, candidate 705; the delta tool reports 3 "added in changed files", all `client/src/pages/founder/Company.tsx` TS2322, matched by 3 removed of the same code in the same file: the three base errors moved two lines when the profile notice component was inserted (Group C report section 9 said the same). Noise pairs in unchanged test files are message elision.
- guard:floor: WAVE FLOOR OK, 0 ids gone, 0 per-class and 0 per-file decreases; 3 insertion register lines (Redeem.tsx form-redeem and form-redeem-team-accept from Group B, Dashboard.tsx stat-kpi-1 from Group C), each a lengthening by insertion.
- drop:restyle:wave: 0 bare disappearances, 0 per-file decreases, 2 paired changes (Redeem.tsx AuthShell exprChild and elementInventory, the consent block insertion), 635 additions, 0 suppressions, the same 4 dead controls as base (IfHeader.tsx x3, AdminPartnerBillingOps.tsx:616). The verdict line prints FAIL for the dead controls exactly as the Wave 6 final log did (`mspv/evidence/wave6/lead/gates/restyle_wave.log:1705`); the Wave 6 release shipped with the same four.
- sacred: exit 0.
- reachability: counts rise (1055 to 1085 files, 1154 to 1195 components), the two listed line numbers move by two; no new finding.
- migration:chain: files 276 to 278; RESULT FAIL on the pinned 0040 and 0000 as at base; nothing about 0305 or 0306.
- internal-language, date-only, prohibition, formula-bytes, money-exponent, percent-denominator, destructive-store, raise-literal, snapshot verify: identical findings; only a Dashboard.tsx line number, file counts and timings differ.
- schema-path-parity: 0305 is listed as covered by its self-heal installer (`server/lib/partnerIntake/schema.ts`); "baselined without one" stays 117.
- tenant-scope fence: 311 new violations at base and at the candidate, none in `server/lib/partnerIntake/**`; baselined readers 410 to 409 (the stale `collectiveWaveAStore.ts` COUNT entry the fence itself asked to remove, Group C); other lines are line-number shifts.
- guard:test, drop:restyle:test, docs:verify, coverage:ci: identical failing tests and exit codes to base (W118-F2-01, W119-T-F3 are red at base).

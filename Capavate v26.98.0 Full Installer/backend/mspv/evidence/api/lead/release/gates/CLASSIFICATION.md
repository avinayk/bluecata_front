# Gate set at the release commit c2f30629 (15 November 2026): classification of every line that differs from base

Base: worktree at `2763bf6a` (v26.87.0). Command: `mspv/tools/api/run_integration_gates.sh <repo> <out> <base worktree>`. Exit codes are recorded, not judged; the rule is "same findings as base, none new". The lead read each `diff_*.txt` here.

| Gate | Result | Reading of the difference |
|---|---|---|
| tsc | exit 2, 705 errors at base and at head | `tsc_delta.txt`: 7 added / 7 removed by message text, 0 by position. The three "added in changed files" are `client/src/pages/founder/Company.tsx` lines 1319, 1323 and 1328, the same three TS2322 errors at the same lines as base (`base_tsc` and the Wave 3 run at ff0149bb); only the compiler's elision of the union type changed (`MaReadiness` now spelled out). The four in unchanged files are the known elision noise in two old test files. No new error. |
| guard:floor (silent-drop wave floor) | exit 1 with "WAVE FLOOR OK — 0 id(s) gone"; 12 insertions registered | `guard_floor_lines.txt`. Exit 1 is the tool's baseline-diff leg, as in every wave. At 05fd5c3f the floor reported 2 GONE ids on `client/src/pages/admin/Schedulers.tsx` (the "Run now" cell moved from the sixth to the seventh column when AM-API-73 inserted a column); fixed at c2f30629 by placing the schedule answer under the interval, and the floor is back to 0 gone. |
| restyle wave floor | VERDICT FAIL, 4 dead controls | `restyle_wave_lines.txt`: 0 bare disappearances, 64 paired (changed) ones, 4 dead controls. The 4 dead controls are the base's (`mspv/evidence/api/lead/w2/INTEGRATION_NOTES.md` section 8.2; same four at ff0149bb). Nothing new. |
| sacred | exit 0 | SACRED OK 48/48. |
| reachability | DIFFERS 10 lines | File and element counts grew with the hub (1055 to 1114 files, 161 to 162 tab panels); the four `<Check> nested inside <button>` findings are the base's, renumbered by three to nine lines. |
| migration chain | DIFFERS 6 lines | 276 to 282 files (0305 to 0310); timestamps. The two warnings are the base's. Still red on the pinned 0000/0040 files as at base. |
| internal-language fence | DIFFERS 12 lines | 63 violations in 28 files at base and at head; line numbers moved in `AdminFeesConsolidated.tsx` and `Dashboard.tsx` (both touched by the hub's admin surfaces); same findings. |
| date-only render fence | DIFFERS 2 lines | 9 violations in 8 files at base and head; the two lines are timings. |
| destructive-store fence | DIFFERS 2 lines | OK at both; the lines are the file count in the message. |
| raise-literal fence | DIFFERS 2 lines | OK at both; files 489 to 501, RAISE sites 1094 to 1196 (the hub's stores use the same literal RAISE form). |
| schema-path parity | DIFFERS 8 lines | 276 to 282 migrations; divergences 551 to 574, all 23 new ones covered by a self-heal installer (`server/lib/partnerIntake/schema.ts` for 0305, 0307, 0309; `planStore.ts` for 0206's grant table); baselined-without-installer stays 117. |
| tenant-scope fence | DIFFERS 347 lines | NEW VIOLATIONS 311 at base and at head. By violation key, one key changed: `server/lib/membership/renewalRunner.ts founders()` (AM-API-65 added `AND m.user_id NOT LIKE 'u_pending_founder_%'` to a query already listed at base; the key is the query hash). Every other line is a line-number move or a re-numbered BASELINED or EXEMPT entry; none under `server/lib/partnerIntake/**`. Command: `diff <(grep -o "key: .*" base_lint_tenant_scope_fence.log \| sort -u) <(grep -o "key: .*" lint_tenant_scope_fence.log \| sort -u)`. |
| guard test | DIFFERS 26 lines | Timings only; the same files pass and the same W118-F2-01 pin fails as at base. |
| restyle drop test | DIFFERS 26 lines | Timings; the same W119-T-F3 pin fails at base and head. |
| restyle drop (full) | DIFFERS 27 lines | 131 bare disappearances at base and head; paired (changed) 2118 to 2139 and additions 16823 to 18101 from the hub's new surfaces; CloseRoundPanel count 84 to 85 (review D fold, the round's company); 4 dead controls at both. |
| docs verify, coverage ci, prohibition fence, snapshot verify, formula bytes, money exponent fence, percent denominator fence, selftests | identical to base | |

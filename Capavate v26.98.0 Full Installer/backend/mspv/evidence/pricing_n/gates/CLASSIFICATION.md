# Intake partner billing (v26.91.0): gate run at the integration head `8043ecaa`, every differing line classified

Run: `mspv/tools/pricing_n/run_release_gates.sh` at `8043ecaa` against the base worktree at `3e347d1f` (the v26.90.0
release code). This is the run BEFORE the post-build fold; the run that counts for the release is repeated at the
release code commit under `../release/gates/` with its own classification. Kept for the record.

| Gate | Result | Classification |
|---|---|---|
| tsc | exit 2 on head and base; 705 diagnostics each; 22 added and 22 removed, 0 added in changed files | Same pre-existing diagnostics; the 22 moved lines are position shifts in unchanged files (`tsc_delta.txt`). No new type error in any file this release touched. |
| guard floor (silent drop, floor at `3e347d1f`) | exit 1; `WAVE FLOOR OK — 0 id(s) gone, 0 per-class decrease(s), 0 per-file decrease(s)` (`guard_floor_pre_wave_n.log:1743`) | The exit 1 is the historical-baseline section of the guard (pre-existing at base); the wave floor itself is clean: nothing a v26.90.0 user could use is gone. |
| restyle floor | exit 1; 50 DROPPED rows, every one `paired ADDED in same file+tag — CHANGED, review` | All 50 are in the six files this release rewrote: `IntegrationDetail.tsx` (1: the Receivables tab now receives `integrationId`), `ReceivablesTab.tsx` (20: instalment rows, per-instalment actions, the statements section), `SponsorshipPlansTab.tsx` (4: display figures), `PartnerDetail.tsx` (16: the referral discount card), `Subscribe.tsx` (8: the automatic quote and the referral sentence), `PaymentSurface.tsx` (1: the applied line). Each is a changed element with its replacement in the same file and tag; none is a removal. Register rows R-N-4, R-N-6, R-N-8, R-N-9, R-N-10, R-N-20. |
| guard full | exit 1; REMOVED list identical to base (0 differing lines) | Pre-existing. |
| sacred | exit 0, 48/48 | No sacred file edited (also proven by blob identity of the 40 listed paths at both commits, review C-12). |
| lint:guidance-structural-fallback | exit 0 | The new fallback file is structural. |
| reachability | exit 1 on both; counts 1127→1133 files, 1230→1238 components, 2132→2141 interactive ancestors | The new components (`StatementsSection`, the referral card, the instalment rows) are rendered inside already-mounted files; the allowlist is unchanged (30). The exit 1 is pre-existing. |
| migration:chain | exit 1 on both; files 285→289 | The four new migrations apply in strict mode with postconditions on; the exit 1 is the pre-existing 0242/0244 note. |
| lint:prohibition-fence, guard:snapshot:verify, lint:formula-bytes, lint:money-exponent-fence, lint:percent-denominator-fence | identical to base | Pre-existing. |
| lint:internal-language-fence | 60→61 violations: `PartnerDetail.tsx:269 «referral.what_it_is» (jsxattr:body)` | A record NAME inside a `body=` attribute expression read as an event-name token. Fixed at `71837dd9`+1 (`8172268d` lineage): the name is held once in a module constant; the record is still named by string in the file for the static copy pins. Re-run at the release commit must read 60. |
| lint:date-only-render-fence | 9 violations on both; timing line only | Pre-existing. |
| lint:destructive-store-fence | OK on both; file count 2182→2194 | New files scanned, none calls a guarded destructive function. |
| lint:raise-literal-fence | exit 0 on both; files 507→515, RAISE sites 1202→1224 | The 22 new RAISE sites are the triggers of 0314, 0316 and 0317 (and their mirrors), each with a literal reason word; the fence passes. |
| lint:tenant-scope-fence | exit 1 on both; 310 violations on both; two line-number shifts (`discountCodeRedemptionStore.ts:516→532`, `paymentStore.ts:914→915`) | No new tenant-scope read; the exemptions file is unchanged (83). |
| lint:schema-path-parity | exit 1 on both (the pre-existing 0242/0244 FAIL); 285→289 migrations; 0314, 0316 and 0317 are listed as covered by `server/lib/partnerIntake/schema.ts` | The three schema migrations have harness installers; 0315 is a seed-only migration and needs none. |

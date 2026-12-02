# Intake partner billing (v26.91.0): release gate run at the release code commit, every differing line classified

Run: `mspv/tools/pricing_n/run_release_gates.sh` at `d272721d` (the release code commit, bundle included) against the base worktree at `3e347d1f` (the v26.90.0 release code). An earlier run at the integration head `8043ecaa`, before the post-build fold, is kept under `../../gates/` with its own classification. An earlier run at `6a644daa` found one new type diagnostic in `server/routes.ts` (a value assigned inside a transaction callback that the checker narrowed to `never`); it was fixed at `36eca01b` by reading the value through its declared type; the run at `36eca01b` was clean and was repeated at `d272721d` after the walkthrough wording fix with identical readings, and this run is the one that counts.

| Gate | Result | Classification |
|---|---|---|
| tsc | 705 diagnostics on head and base; 23 added and 23 removed, 0 added in changed files (`tsc_delta.txt`) | Same pre-existing diagnostics; every moved line is a position shift or message-elision difference in an unchanged file (`Home.tsx`, older test files, `roundCarryForwardEngine.ts`). No type error in any file this release touched. Both exit 2 with the same diagnostic count; the count is the gate. |
| guard floor (silent drop, floor at `3e347d1f`) | `WAVE FLOOR OK — 0 id(s) gone, 0 per-class decrease(s), 0 per-file decrease(s)` (`guard_floor_pre_wave_n.log`) | Nothing the floor knew is gone. The exit 1 is the guard's historical-baseline section, pre-existing at base. |
| restyle floor | 61 DROPPED rows, every one `paired ADDED in same file+tag — CHANGED, review`; zero unpaired | All 61 are in the seven files this release rewrote: `ReceivablesTab.tsx` (21: instalment rows, per-instalment actions, the action dialog's count and sum, the statements section), `PartnerDetail.tsx` (16: the referral card and its history), `Subscribe.tsx` (14: one payable figure, the unconfirmed state with its retry control, the referral notice), `SponsorshipPlansTab.tsx` (6: the three display figures and the policy-missing sentence), `CompanyReferralQuote.tsx` (2: the amount line is shown only when the notice is the selected offer), `IntegrationDetail.tsx` (1: the Receivables tab receives the integration id), `PaymentSurface.tsx` (1: the applied-referral paragraph). Each is an element rewritten in place, not removed; the Wave 2 DOM pins for those screens pass at this commit (`../tests/affected_set_at_release_commit.txt`). |
| guard full | REMOVED list identical to base (0 differing lines) | Pre-existing. |
| sacred | exit 0, 48/48 | No sacred file edited. |
| lint:guidance-structural-fallback | exit 0 | The partner billing fallback file is structural. |
| reachability | exit 1 on both; counts 1127→1133 files, 1230→1239 components, 2132→2142 interactive ancestors | New components rendered inside already-mounted files; allowlist unchanged. The exit 1 is pre-existing. |
| migration:chain | exit 1 on both; files 285→289, strict mode, postconditions on | The four new migrations apply; the exit 1 is the pre-existing 0242/0244 note. |
| lint:prohibition-fence, guard:snapshot:verify, lint:formula-bytes, lint:money-exponent-fence, lint:percent-denominator-fence | identical to base | Pre-existing. |
| lint:internal-language-fence | 60 violations on both; timing line only | Identical set; the one violation found at the integration head was fixed before the fold. |
| lint:date-only-render-fence | 9 violations on both; timing line only | Pre-existing. |
| lint:destructive-store-fence | OK on both; files scanned 2182→2195 | New files scanned, none calls a guarded destructive function. |
| lint:raise-literal-fence | exit 0 on both; files 507→515, RAISE sites 1202→1224 | The 22 new RAISE sites are the triggers of 0314, 0316 and 0317 and their mirrors, each with a literal reason word. |
| lint:tenant-scope-fence | exit 1 on both; same violation set; two line-number shifts (`discountCodeRedemptionStore.ts:516→822`, `paymentStore.ts:914→915`) | No new tenant-scope read; exemptions unchanged. |
| lint:schema-path-parity | exit 1 on both (the pre-existing 0242/0244 FAIL); 285→289 migrations; 0314, 0316 and 0317 listed as covered by `server/lib/partnerIntake/schema.ts` | The three schema migrations have harness installers; 0315 is a seed-only migration and needs none. |

Verdict: no gate moved against the base in a way this release caused; every difference is a new file, a new row that was reviewed and paired, or a line-number shift.

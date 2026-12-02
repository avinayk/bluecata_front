# Phase 0 affected run (commit 1ad858f, 578 files, 49 batches of 12)

Failing files: 139. Not on the Wave 0 or Wave 2 known-failing lists: 9.

| File | Failed | Cause | Resolution |
|---|---|---|---|
| mspv_release_pin.test.ts | 1 | 0291-0293 added to MSPV_MIGRATIONS while verify-install still says 0290 | by design until the 26.84.0 release step (LD-W3-B19) |
| rl2781_release_pin.test.ts | 1 | same | same |
| mspv_w0_07_jurisdiction_routes.test.ts | 1 | Ontario Corporation pack now requires filing rules and tax package (A-W3-03-3) | expectation updated, 573983d |
| mspv_w2_phase0_contracts.test.ts | 1 | fourteen Wave 3 capabilities appended | expectation updated, 573983d |
| mspv_w1_01_managed_doors.test.ts | 1 | A1 read the hurdle convention on a harness without the 0171 row | convention read only with a positive hurdle, 573983d (LD-W3-B09) |
| mspv_w1_g3_managed_admission.test.ts | 14 | cascade of the same CONFIG_COPY_FAILED | same fix; 18/18 after |

Every other failing file is on a known list and fails identically at the Wave 2 base. Re-verified after the fixes: the six files above pass (see fix round logs).

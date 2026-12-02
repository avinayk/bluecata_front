# Phase 1 affected run (commit e427829, 204 files, 17 batches of 12)

Failing files: 38. Not on the Wave 0 or Wave 2 known-failing lists: 3.

| File | Cause | Resolution |
|---|---|---|
| mspv_release_pin.test.ts, rl2781_release_pin.test.ts | verify-install still says 0290 / 26.83.0 | by design until the 26.84.0 release step (LD-W3-B19) |
| mspv_w2_lead_integration.test.ts | Wave 2 pin asserted 0290 is the last programme migration | reconciled to "0290 closes the Wave 2 block" (LD-W3-B28), 4e5a311; 8/8 after |

Every other failing file is on a known list and fails identically at the Wave 2 base.

# Wave 4 fix round 2 affected run (changed-module closure over the fix round 2 modules, base `ad4cc57a`, candidate `17b822d1`)

Changed modules: `WindDownPanel`, `k1AllocationExport`, the W4-01 seed items and the Wave 4 manifest. 179 test files, 2,168 passing tests. Failing files: 34, every one on a known list and reproduced at the Wave 3 base `6ee6c4a` with identical counts (`../release_affected/base_6ee6c4a_results.json`); 0 new, 0 differing shapes.

Fix round 3 (`d7376019`, LD-W4-B39) changed `k1AllocationExport.ts` and its test only; the K-1, LLC end-to-end and W3-03 route suites pass at that commit (3 files, 14 tests) and the final-target suite run covers it.

# v26.96.0 production build record

Built on 26 November 2026 from head 327de6ae with `mspv/tools/slot.sh npm run build`, once, then committed as c1490aae (dist/ and server/public/ only, 7 files; the lead decided on the build in a mail of the same day).

| Item | Value |
|---|---|
| dist/index.cjs sha256 | ccef5cd7a8020e444d400657bbb9e7f6252443093285bc0bdb89812e719c1972 |
| Client entry script | assets/index-D5hmFpfm.js |
| Client stylesheet | assets/index-D8eQq7Hv.css |
| dist/public and server/public | identical trees |
| Files in the commit | dist/index.cjs, dist/public/index.html, dist/public/assets/index-D5hmFpfm.js and index-D8eQq7Hv.css, server/public/index.html, server/public/assets/index-D5hmFpfm.js and index-D8eQq7Hv.css |

Same-hash proof: a second build from c1490aae gave the same dist/index.cjs sha256 (ccef5cd7a8020e44...). The client entry script differs in 33 characters, at two places: it embeds the build commit (`VITE_BUILD_SHA`) and the build time (`VITE_BUILD_TIME`), so its name changes with every build. The second build's console output is in production_rebuild_output.txt; its bundle files were removed and the tree restored to c1490aae.

String check on the built client: all 87 keys of the Wave F table (`partner.workspace.*`, client/src/lib/partnerCopy.waveF.generated.ts) and all 87 seeded bodies are in the client bundle; the part one apply page strings `collective.apply.eligibility.required_row`, `collective.apply.existing_membership` and `elig-one-ground-copy` are in it.

Rehearsals against the new dist: smoke boot `SMOKE_BOOT_OK` (version 26.96.0, ledger 324/324, 0323 78 of 78 approved, 0324 87 of 87 approved); upgrade rehearsal `UPGRADE_REHEARSAL_OK`, 2059 PASS lines and 0 FAIL, including a production boot on the 322 to 324 shape (applies exactly 2) and on the 321 to 324 shape (applies exactly 3). The run before the build (old dist, boot steps only) gave the same result.

## Rebuild after the removal window fix

The removal confirmation window fix landed after the first build: 7fc3ef8c (a height cap and inner scroll on the window's own content) and f8e7d65c (the cap is the screen less 2rem). The bundle was built once more with `mspv/tools/slot.sh npm run build` at head db33e408 (the product code is that of f8e7d65c; no product file differs between the two), and the dist/ and server/public/ files were committed again, replacing the first build's. The build output is in `production_build_output_window_fix.txt`.

| Item | Value |
|---|---|
| dist/index.cjs sha256 | ccef5cd7a8020e444d400657bbb9e7f6252443093285bc0bdb89812e719c1972 (unchanged: the server bundle does not depend on the client change) |
| Client entry script | assets/index-RCV9sOnp.js |
| Client stylesheet | assets/index-DspGemj-.css |
| dist/public and server/public | identical trees |

String check on the built files: the stylesheet holds the rule `max-height:calc(100dvh - 2rem)` once and the entry script holds the class `max-h-[calc(100dvh-2rem)]`. All 87 keys and all 87 bodies of the partner workspace table (`client/src/lib/partnerCopy.waveF.generated.ts`) are in the client bundle, and so are `collective.apply.eligibility.required_row`, `collective.apply.existing_membership` and `elig-one-ground-copy`. The entry names above replace the ones of the first build (index-D5hmFpfm.js and index-D8eQq7Hv.css); the first build's note above is kept as written.

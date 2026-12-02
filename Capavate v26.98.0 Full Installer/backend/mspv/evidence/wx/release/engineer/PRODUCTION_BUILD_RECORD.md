# Production build of release 26.98.0

Made on the committed tree f3b752f4 (the product head is f2fa01ce; the cut record CUT_1_NO_CHANGE_SINCE_f2fa01ce.txt shows that no product file differs between the two), with `npm run build` through the shared heavy-work slot. The build ended with exit code 0 (last line of the output file: `exit=0`). The full output is in `mspv/evidence/wx/release/engineer/production_build_output.txt`.

| Item | Value |
|---|---|
| Entry script | `index-DQI2da-w.js` (7,524.68 kB, gzip 1,919.04 kB) |
| Entry stylesheet | `index-D7PBsirY.css` (266.57 kB, gzip 39.10 kB) |
| Server bundle | `dist/index.cjs` (8,488,302 bytes, 8.1 MB) |
| Replaced entry files of 26.97.0 | `index-DUqCFwjF.js`, `index-CZTFHXf6.css` |

SHA-256 of the three files (the two entry files are identical in dist/public and server/public):

```
1c0dea62dd539517e5f9040d4f00140c66e9eb4e11088c1508738c447a2e4daf dist/index.cjs
9fc9563ac299700c04cac257e3aea9b87c547c316476efc11f16924d400e2483 dist/public/assets/index-DQI2da-w.js
666f6e2b7621f34ed2c3228d3c46e48d87e98b447dd7b62355d53a4378ffa7a6 dist/public/assets/index-D7PBsirY.css
```

The SHA-256 of dist/index.cjs equals 1c0dea62dd539517e5f9040d4f00140c66e9eb4e11088c1508738c447a2e4daf, the value of the build of f2fa01ce on which the two walkthroughs (labels release and release_managed) were run. Both walkthroughs therefore stand for this file. The build is repeatable byte for byte for the server bundle.

What this proves: the committed server bundle is the one the walkthroughs ran on. What it does not prove: the entry script and stylesheet hashes above were not recorded at the walkthrough time, so for those two files the claim rests on the same source and the same build command, not on a recorded hash.

The only warning is the usual one that some chunks are larger than 500 kB. dist/public was synced to server/public by the build script. dist/ and server/public/assets/ are ignored by git, so the files are added with `git add -f`.

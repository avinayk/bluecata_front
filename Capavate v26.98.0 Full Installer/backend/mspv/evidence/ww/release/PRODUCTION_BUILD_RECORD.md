# Production build of release 26.97.0

Made on the committed tree 80b40311 (the release identity commit, on top of the product head 36dc6ce8), with `npm run build` through the shared heavy-work slot. The build ended with exit code 0. The full output is in `mspv/evidence/ww/release/production_build_output.txt`.

| Item | Value |
|---|---|
| Entry script | `index-DUqCFwjF.js` (7,477.80 kB, gzip 1,908.69 kB) |
| Entry stylesheet | `index-CZTFHXf6.css` (265.96 kB, gzip 38.96 kB) |
| Server bundle | `dist/index.cjs` (8.1 MB) |
| Replaced entry files of 26.96.0 | `index-RCV9sOnp.js`, `index-DspGemj-.css` |

SHA-256 of the three files:

```
b0a2276025f36b2909bd3570451e5f7fb70d642b25c4abf43230e78571480bf1 dist/index.cjs
b7afb446d5163fa59f22fd58d3903366572aee90414a631ccc045f3b75ff7804 dist/public/assets/index-DUqCFwjF.js
94e82fc58f1ba749a9a437342552fb31726503115325998c15e4b065ca1b903d dist/public/assets/index-CZTFHXf6.css
```

The only warning is the usual one that some chunks are larger than 500 kB. dist/public was synced to server/public by the build script.

# Version bump — v26.3.5 (addendum to Wave C v3.1 handover)

**Date:** 2026-08-03
**Trigger:** Avi flagged during install that `npm run build` printed `rest-express@26.3.0` even though the release zip is labelled `v26.3.5`.

## Root cause

The `package.json` `"version"` field (and the matching entry in `package-lock.json`) had not been bumped across the v26.3.2 / v26.3.3 / v26.3.4 / v26.3.5 handovers. All three handovers (Wave 0 v5.2, Wave A-1 v2.3, Wave C v3.1) updated code, migrations, tests and sacred baselines but left the semver string on `26.3.0`.

That value is what `npm run build` echoes (`rest-express@<version> build`), so on Avi's machine the build log looked like it was building the old baseline — even though the actual code, migrations, tests, and sacred SHAs are all v26.3.5.

## Fix in this addendum

Two files changed, both non-sacred:

| File | Before | After |
|---|---|---|
| `package.json` | `"version": "26.3.0"` | `"version": "26.3.5"` |
| `package-lock.json` (top-level `version` and the `packages[""]` entry) | `26.3.0` | `26.3.5` |

Nothing else in the package changed. No source code, no migrations, no tests, no sacred files.

## Gate re-verification after the bump

- **Sacred SHA gate:** 40/40 OK (neither file is in the sacred manifest — verified).
- **`SHA256SUMS.txt` (45 artifact hashes):** all 45 entries still verify (`sha256sum -c SHA256SUMS.txt --quiet` → exit 0). Neither `package.json` nor `package-lock.json` is tracked in this manifest.
- **Sub-package versions (`packages/@capavate/*/package.json`):** untouched — those carry their own independent semver (1.0.0 / 0.1.0) that is unrelated to the app release version.
- **No hardcoded `"26.3.0"` string** exists in any `.ts` / `.tsx` / `.js` source file — confirmed with a full-tree grep. The only two references were the two `package.json` / `package-lock.json` entries fixed here.
- **`BASELINE_v26.3.0.txt`** kept its filename intentionally — it is the historical Wave 0 baseline gate snapshot, not the current version indicator.

## What Avi should see now on install

```
$ npm run build
> rest-express@26.3.5 build
> tsx script/build.ts
```

If the log still prints `rest-express@26.3.0` after this package is installed, the install picked up the wrong zip — please re-check the tarball name matches `v26.3.5-wave0-v5.2-a1-v2.3-c-v3.1_FULL_INSTALL-v3.zip` (this addendum's zip, not the previous `-2` build).

## Follow-up for future waves

Add a `version-check` step to the Gate Runbook so this doesn't recur:

```
GATE 6.5 — SEMVER MATCHES RELEASE LABEL
  node -e "const v=require('./package.json').version; if(v!==process.env.EXPECTED_VERSION){console.error('SEMVER MISMATCH:',v,'!=',process.env.EXPECTED_VERSION);process.exit(1)}"
```

Wave B packet will include this gate in the runbook.

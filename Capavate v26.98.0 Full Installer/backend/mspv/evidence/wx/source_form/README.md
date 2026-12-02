# Source form, first half (ruling L-78): the kept 26.96.0 tree started from source and from its compiled bundle

Made on 1 December 2026 by the release engineer. This folder records what happened. It decides nothing.

## What was run

- Tree: the 26.96.0 installer at /home/user/workspace/build/release_v26.96.0 (read only), unpacked into a scratch folder under /tmp. Only server, shared, client, migrations, scripts, packages, public and dist were unpacked, and the file package.json, because the server imports files from client/src. node_modules is a link to the dependency folder of the build tree; package.json lists the same 78 dependencies and 33 development dependencies at 26.96.0 and 26.98.0, so the versions are those the lock file of 26.98.0 holds, not those of the 26.96.0 lock file. This is a difference from the live host, which runs npm ci on its own tree.
- Launchers: source is `node_modules/.bin/tsx server/index.ts`; bundle is `node dist/index.cjs`. Both are set through the variable WX_SERVER_CMD that commit 10316f96 adds to the tools.
- Closed network (the machine itself only), fresh scratch database migrated to ledger 324 (295 applied, 1 deferred), one administrator, the walkthrough seed of the build tree (WX_WALK_WAVE3=0), stand-in payment provider and mail capture on loopback ports. NODE_ENV=production, MSPV_SCHEDULERS=off, PARTNER_API_JOBS=off. APP_VERSION and BUILD_SHA were not set (the live host sets them), so healthz of the source form reads version "unknown"; the bundle form reads 26.96.0 from its own file.
- One run for each form: start 1, the seed, phase A, stop and start 2, phase B and C, stop and start 3, phase D, stop. The steps are in source_form_steps.py; the driver is run_source_form.sh. Each ran through slot.sh in the foreground. Console records: source_console.txt and bundle_console.txt.

## What happened, form by form

| Step | From source | From the compiled bundle |
|---|---|---|
| Pipeline card made (POST) | 201; one stored row in kv_partnerPipeline under the card id | 201; no stored row |
| Stage move to viewed (PATCH) | 200; the row is updated to stage viewed, version 2; the automatic stage_change line and the manual note are stored in kv_partnerPipelineActivities | 200; no stored row; no stored activity row |
| After the first restart: list | both new cards and the seed's card are listed; the card is at stage viewed, version 2; its activities are read back | list holds no card (the seed's card is gone too); activities of the card answer 404 |
| Removal (DELETE) | 200; the row stays and carries deleted_at 16:12:09; the list no longer holds the card; PATCH of it answers 404 | 404 DEAL_NOT_FOUND, because the card was lost at the restart |
| After the second restart: list | the removed card is not listed; the second card is listed; its stored row is unchanged | no card listed |
| Founder's deletion request, sent as the Settings page sends it ({companyId}) | 200 pending_admin_review; one row in kv_workspaceDeletionRequests (id wsdel_<user>_<company>, status pending_admin_review, deleted_at empty); a second send leaves one row | 200 with the same words, but the log says "persist failed (non-fatal): Cannot find module './lib/storePersistenceShim'" and the table kv_workspaceDeletionRequests does not exist: no row |
| Investor's tax-document request ({companyId} as the investor page sends it) | 403 CAP_TABLE_REQUIRED, "Fund a round to unlock the investor portfolio surface." | the same 403 |

The investor's tax-document request is not reachable by the seed: the made-up investor has no cap table, and the route is entered only after that check. A fixture with a funded round would be needed; I did not make one (it is a set-up beyond the seed). The table kv_investorTaxRequestStore does not exist in either run.

Stored rows at the end of the source run: stored_pipeline_rows_at_end.txt (three rows, one with deleted_at) and stored_deletion_rows_at_end.txt (one row). The history table kv_partnerPipelineHistory holds 4 rows in both forms (one for each version of each card the seed or I made, which the compiled form also writes).

## Source form: log lines that the bundle form does not have

Each start from source writes three error-level lines (s1, s2 and s3 each; the bundle logs have none):

- `[wave58f] discount_pct domain heal FAILED (captable_commits may still carry 0153's fraction fence): __dirname is not defined`
- `[wave68] term domain fence install FAILED (rounds.extras_json may still be unfenced): __dirname is not defined`
- `FAILED to resolve version — APP_VERSION env unset and package.json not found` (route health.version; on the live host APP_VERSION is set, so this one may not appear there; I did not set it, to keep the two forms alike)

The first two are in the 26.96.0 code, which uses `__dirname` in a file that tsx runs as an ES module; they are boot-time heals that are logged and do not stop the start. I did not read what the two heals do when they do not run beyond the log text, and I did not check whether the live host's log holds the same two lines. Both lines are the same in the three starts.

## Measures

| | From source | From the bundle |
|---|---|---|
| First answer of healthz, cold (nothing compiled yet) | 6.6 seconds | 1.6 seconds |
| First answer of healthz, later starts | 3.8 and 3.9 seconds | 1.6 and 1.6 seconds |
| Stop on TERM | 0.5 seconds, 0 processes left | 0.5 seconds, 0 processes left |
| Resident memory after start | 489 MB (cold), 413 MB, 401 MB | 182 MB, 181 MB, 181 MB |
| Processes of one start | tsx parent (62 MB), one child node process that holds the server (350 to 400 MB), and one or two esbuild helper processes at the cold start (see ps_s1.txt to ps_s3.txt) | one node process |
| Disk | compile cache of tsx 21 MB (made under the scratch folder through TMPDIR); the unpacked tree about 135 MB; the database 14 MB | no cache |

The disk numbers are the ones of this tree and this run. Free disk went from 782 MB before the source run to 735 MB after it, and from 735 to 710 MB for the bundle run (the extra tree and database); I removed the bundle scratch folder, the unpacked tree and the compile cache after the runs.

"One process, fork mode": the source form shows a parent and a child process (tsx starts the server in a child node). A TERM sent to the parent stopped both in 0.5 seconds in every run.

## Kept for the second half

The scratch folder of the source run, /tmp/sf/source (database wx.db, cookies.json with the session cookies and the passwords of the made-up users in mode 600, uploads, logs). The compile cache and the unpacked 26.96.0 tree were removed; the tree can be unpacked again in a few seconds. Nothing of the scratch folder is in the checkout.

## Not proven here

- That the live host behaves as this scratch run does: its node_modules, its environment variables (APP_VERSION, BUILD_SHA, its real mail and payment settings) and its launcher (pm2 or other) were not used.
- That the two `__dirname` lines appear on the live host.
- The investor's tax-document request (no fixture).
- Any step on the release tree; that is the second half.

# Pipeline deals and a restart: proof on the committed bundle of 26.97.0

Question: is a deal made by POST /api/partner/me/pipeline written to the stored table in the bundle, or does it live in memory only?

Verdict: refuted for storage, confirmed for the loss. A deal made by POST is never written to kv_partnerPipeline in the bundle and is gone after a restart. A plain change of stage by PATCH is not kept either, not even on a deal that is stored.

## What was run

Everything on this machine, in a closed network (loopback only), on a scratch database, through the product's own addresses. No tool and no product file was changed. The proof scripts and the run script were written under /tmp for this proof and removed afterwards.

- Bundle: dist/index.cjs, sha256 b0a2276025f36b2909bd3570451e5f7fb70d642b25c4abf43230e78571480bf1 (the committed bundle of 26.97.0), production mode, APP_VERSION 26.97.0, migrations up to 0325 (the base ledger), fresh scratch database made by server/db/migrate.ts.
- The managing partner was made by the picture tool's seed (mspv/tools/wx/wx_walkthrough_seed.mts, as committed in b780d052), which also made one deal by the same address (Harbour Lane Foods first round).
- Command: mspv/tools/slot.sh bash /tmp/pipe_proof/run.sh (boot, seed, phase A, database read, stop, boot again on the same database, phase B, database read).
- Same session cookie after the restart (it was still accepted).

## Answers to the four points

1. Sign in and POST one deal by name only ("Restart proof deal"): 201, id ppl_9373211c21a9b353; GET /api/partner/me/pipeline lists it, stage invited.
2. Rows of kv_partnerPipeline holding that deal id after the post: 0. The table held 1 row in all, a different deal (see point 4). The seed's own deal (Harbour Lane Foods first round) has 0 rows as well.
3. After stopping and starting the server on the same database and reading the pipeline with the same cookie: "Restart proof deal" is not there, nor is the seed's deal. Only the linked deal of point 4 is there.
4. A deal made stored by the product's own durable path: POST /api/partner/me/portfolio-companies with dealId = a second new deal ("Linked proof deal"), which links the deal with updateStrict (durable first) and answered 201. The table then held that one deal, version 2, stage invited. A PATCH {stage: viewed} on it answered 200 and the list showed viewed; the table row still read stage invited, version 2. After the restart the deal came back with stage invited: the plain update was not kept. The same PATCH on the unstored deal answered 200 and the stage showed viewed in memory; after the restart the deal was gone.

## createRequire resolution and the install layout

- createRequire from /home/user/workspace/build/capavate/dist/index.cjs, resolving "./lib/storePersistenceShim": MODULE_NOT_FOUND ("Cannot find module './lib/storePersistenceShim'"). dist holds index.cjs and public; there is no dist/lib.
- The bundle holds 21 late lookups of this shape (the form name("./lib/storePersistenceShim") inside try with an empty catch), among them the create and the update of the pipeline, partnerAttributions, partnerPipelineActivities and partnerSpvs. Only the pipeline create and update were run in this proof; the others are read in the bundle, not run.
- The server log of the scratch run holds 0 error lines and 0 lines naming storePersistenceShim, so nothing tells the operator that the write was skipped.
- Install layout: the sealed installer capavate_v26.97.0_FULL_INSTALL.zip holds backend/dist/index.cjs and backend/dist/public/...; it holds no backend/dist/lib. The live host runs from /var/www/html/backend (CAPAVATE_LIVE_ENVIRONMENT.md section 7) and npm start is NODE_ENV=production node dist/index.cjs. So the layout on the host does not differ from this tree: index.cjs sits alone with public beside it, and the lookup fails the same way there. Not proven by a run on the host.

## Console (last lines of each step)

```
bundle sha256 b0a2276025f36b2909bd3570451e5f7fb70d642b25c4abf43230e78571480bf1
APP_VERSION 26.97.0
migrate exit 0
create_admin exit 0
healthz version 26.97.0 ledger 325
== seed
seed exit 0; last line: WX_WALK_SEED_OK
== phase A (before the restart)
A0 after the seed (the seed made one deal by the same address): GET /api/partner/me/pipeline -> 200; keys pipeline,stages
   ppl_5d281fdb853ecb1d|Harbour Lane Foods first round|invited|company=co_193704d6b6e2
A1 POST pipeline "Restart proof deal" -> 201
   id ppl_9373211c21a9b353
A2 POST pipeline "Linked proof deal" -> 201
   id ppl_999e643a36cdb26f
A3 list after the two posts: GET /api/partner/me/pipeline -> 200; keys pipeline,stages
   ppl_5d281fdb853ecb1d|Harbour Lane Foods first round|invited|company=co_193704d6b6e2
   ppl_9373211c21a9b353|Restart proof deal|invited|company=none
   ppl_999e643a36cdb26f|Linked proof deal|invited|company=none
A4 POST portfolio-companies with dealId = linked deal (the product's durable link, updateStrict) -> 201; {"ok":true,"companyId":"co_f6b98c868989","company":{"companyId":"co_f6b98c868989","companyName":"Proof Linked Co","legalName":"Proof Linked Co, Inc.","logoUrl":null,"role":"founder","lastActiveAt":"2026-12-01T03:29:47.981Z","kpi":{"capTableHolders":0,"activeRo
A5 PATCH pipeline/ppl_999e643a36cdb26f {stage: viewed} -> 200; stage now viewed
A6 PATCH pipeline/ppl_9373211c21a9b353 {stage: viewed} (the unstored deal) -> 200; stage now viewed
A7 list after the two changes of stage: GET /api/partner/me/pipeline -> 200; keys pipeline,stages
   ppl_5d281fdb853ecb1d|Harbour Lane Foods first round|invited|company=co_193704d6b6e2
   ppl_9373211c21a9b353|Restart proof deal|viewed|company=none
   ppl_999e643a36cdb26f|Linked proof deal|viewed|company=co_f6b98c868989
phase A exit 0
C1 database after phase A: kv_partnerPipeline holds 1 row(s)
   ppl_999e643a36cdb26f|Linked proof deal|invited|company=co_f6b98c868989|version=2|deleted=None
   rows holding seedDeal (ppl_5d281fdb853ecb1d): 0
   rows holding proofDeal (ppl_9373211c21a9b353): 0
   rows holding linkedDeal (ppl_999e643a36cdb26f): 1
== stop the server and start it again on the same database
server stopped
healthz version 26.97.0 ledger 325
== phase B (after the restart, the same cookie)
B1 after the restart: GET /api/partner/me/pipeline -> 200; keys pipeline,stages
   ppl_999e643a36cdb26f|Linked proof deal|invited|company=co_f6b98c868989
   seed deal present: false; restart proof deal present: false; linked deal present: true
phase B exit 0
C2 database after the restart: kv_partnerPipeline holds 1 row(s)
   ppl_999e643a36cdb26f|Linked proof deal|invited|company=co_f6b98c868989|version=2|deleted=None
   rows holding seedDeal (ppl_5d281fdb853ecb1d): 0
   rows holding proofDeal (ppl_9373211c21a9b353): 0
   rows holding linkedDeal (ppl_999e643a36cdb26f): 1
server log: error lines 0; lines naming storePersistenceShim: 0
PIPE_PROOF_DONE
exit 0
```

## What is not proven

- This is the bundle of 26.97.0 on a scratch database; the bundle of 26.98.0 was not run for this proof (its source for these two functions is the same as in the tree read).
- Whether the live data holds any deal made this way was not looked at (no live access).

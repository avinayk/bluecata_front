# Rollback rehearsal (lead, 15 November 2026; run first at 05fd5c3f and again at 7f9c3ac6; the product code of the installer is the release code commit c2f30629's, and `git diff c2f30629 7f9c3ac6 -- server client shared migrations` is empty)

Question: after v26.88.0 has run its six migrations (0305 to 0310) on the live database, what does going back to the previous release do, and what is the correct rollback?

Method: `backend/dist/index.cjs` and `backend/migrations/` from the delivered `capavate_v26.87.0_FULL_INSTALL.zip` (SHA-256 75fcf5c819699c0e6744561b89d6ab19773a05fcba9915da9f4f98500e249be8, the package's `SHA256SUMS.txt`) booted with `NODE_ENV=production`, `MSPV_SCHEDULERS=off`, `AIRWALLEX_MODE=test`, no vault key, against two databases:

1. `db_after_v26.88.0.db`: the copy of the demo database that the live-shaped upgrade took from ledger 304 to 310 (`../upgrade/DEMO_COPY_RESULT.txt`).
   Result (`boot_v26.87.0_on_db_after_v26.88.0.log`): the v26.87.0 server refuses to start, exit 1, with the doctor's
   `[highest_migration_mismatch] highest APPLIED migration is 0310_mspv_api_w3_guidance_seed.sql (id 310) but the highest migration FILE is 0304_mspv_w5_guidance_seed.sql (id 304)` and "Aborting boot" (`server/index.ts` lines 314 to 328: a failed integrity check in production exits before listening). The old release cannot be started on the upgraded database by mistake.
2. `db_pre_install_backup.db`: the pre-install backup (the same demo database before the upgrade, ledger 304).
   Result (`healthz_v26.87.0_on_pre_install_backup.json`): version 26.87.0, migrationLedgerHighestApplied 304, HighestOnDisk 304, pending 0, 0 error lines in `boot_v26.87.0_on_pre_install_backup.log`. `degraded` lists the bridge, outbox and vault-key items of a rehearsal without those configured.

Conclusion, as the documents say (START_HERE.md and MESSAGE_FOR_AVINAY.md, rollback step): the rollback is "restore the pre-install database backup and start the previous release directory", not "start the previous release on the upgraded database". The six migrations are additive (new tables only; 0309 backfills no rows), so nothing in the previous release's tables is changed by them; the backup restore exists so that the ledger matches the release directory.

Note: the first attempt at boot 2 aborted on `PUBLIC_BASE_URL is not set in production` (a v26.87.0 configuration guard unrelated to the migration check); the recorded run sets it. The live host has it set.

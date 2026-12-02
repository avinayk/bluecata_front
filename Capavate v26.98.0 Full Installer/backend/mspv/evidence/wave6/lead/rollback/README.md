# Rollback rehearsal (lead, 13 November 2026)

Question: can the live v26.86.0 release directory be started on the database after v26.87.0 has run on it?

Method: the database produced by upgrade rehearsal shape I (`live304.db`, ledger 304, after the v26.87.0 production boot) was copied with its `-wal` and `-shm` files; `backend/dist/index.cjs` from the delivered `capavate_v26.86.0_FULL_INSTALL.zip` (SHA-256 in that package's `SHA256SUMS.txt`) was booted on it with `NODE_ENV=production`, `MSPV_SCHEDULERS=off`, `AIRWALLEX_MODE=test`, no vault key.

Result (`healthz_v26.86.0_on_db_after_v26.87.0.json`): version 26.86.0, migrationLedgerHighestApplied 304, HighestOnDisk 304, pending 0, agree true. `degraded` shows `bridge_outbound_not_configured` and `vault_key_absent` (no key in the rehearsal). No `highest_migration_mismatch`. The v26.86.0 server starts, because v26.87.0 adds no migration. `buildSha` reads `unknown` because the rehearsal did not set `BUILD_SHA`.

# Rollback rehearsal at the release code commit `8bb2a1d7` (19 November 2026, UTC)

`mspv/tools/pricing_p/rollback_rehearsal.sh` (log: `rollback_rehearsal.log`, 44 PASS lines, `ROLLBACK_REHEARSAL_OK`). For each live shape the rehearsal upgrades a copy to ledger 319 with this release's runner, then starts the previous build on the upgraded copy (it must refuse) and on the pre-install backup (it must start and answer healthz with its own version and ledger).

- Shape A (live is v26.91.0 at ledger 317, the capavate.com shape since Avinay's install of 19 November): the v26.91.0 build, taken from the sealed v26.91.0 installer, refuses the ledger-319 database and starts on the ledger-317 pre-install backup, healthz 26.91.0, pending 0, zero boot error lines. The pre-install backup is the rollback.
- Shape B (v26.90.0, ledger 313), shape C (v26.89.0, ledger 310) and shape D (v26.87.0, ledger 304): the same refusal and the same clean start on the matching backup.
- Rollback procedure for Avinay (START_HERE, "If you must roll back"): stop the service, restore the pre-install database backup and the previous tree from `/root/backups/<date>/v26.91.0/`, start, confirm healthz 26.91.0 at 317/317. Migrations 0318 and 0319 are never run backwards; nothing in them is needed by v26.91.0.

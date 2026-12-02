# Rollback rehearsal: note on the first attempt (23 November 2026)

Recorded by the lead from the integrator's report of the rollback rehearsal for v26.94.0.

- The first attempt at the rehearsal stopped the v26.93.0 server and then deleted the database's `-wal` file before taking the backup. That loses pages the server had committed but not yet folded into the main file. It showed up on the next boot as `data-ops: applied=5 already=0`, where a correct backup gives `applied=0 already=5`.
- The rehearsal was run again with the write-ahead log folded into the database before the copy. That run is the one in `rollback_rehearsal_c50e3149.log` (`WD_ROLLBACK_REHEARSAL_OK`, 0 FAIL), and it gives `already=5`.
- Consequence for the install instructions: stop every worker and the server, then copy the database file together with its `-wal` and `-shm` files as one set. Never delete a `-wal` file on its own.
- The rehearsal was run without the shared heavy-work slot, because the walkthrough instance left running on port 5897 held that lock. Nothing else was running at the time.

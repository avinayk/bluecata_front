# W2-12 byte-identity fixture, second recording (Wave 3 Phase 2 integration, ac364ee)

- Recorded keys before: 228 (39 routes, two conditions, three users, PATCH managed-tier excluded). After: 516 (87 routes).
- Every one of the 228 recorded keys is present after the re-recording. 224 are byte-identical.
- The four that differ are the four `GET …/bank-details` entries (unmanaged and sponsor-only, managing and viewer): each body gains exactly one additive field, `"pendingExpirySource": "default"`, which is LD-W3-B25 (the engine's pending-expiry figure now reports its source; the harness has no `mspv.w3.bank_detail_pending_days` row, so the source is the named default and the figure stays 30). No other byte changed.
- Recording log: `phase2_integration_parity_record.log` (93 tests passed with W2_12_RECORD=1).

## Fix round 2 re-record (LD-W3-B51)

Re-recorded after the six Wave 3 partner GETs moved to the read chain. 516 keys before and after, none added or removed; exactly 12 keys changed, all of them the `viewer` condition on the six routes (`waterfall`, `distributions/:id/payment-file`, `distributions/:id/readiness`, `tax-residency`, `tax-slips`, `tax-slips/:batchId/download`) under both `unmanaged` and `sponsor_only`: 403 `PARTNER_SUB_ROLE_INSUFFICIENT` becomes 200, or 404 where the fixture's placeholder id passes the chain and the store answers not found. Every Wave 2 key is byte-identical.

## Fix round 3 re-record (LD-W3-B52)

Re-recorded after the reconciliation-summary body gained the per-currency `lines` array. 516 keys before and after, none added or removed, 0 keys changed: under every recorded condition the harness vehicle has no statement lines, so `currencies` is `[]` and the new field never appears in a recorded body. The fixture is byte-identical to the fix round 2 recording (compared key by key with `python3` against a copy taken before the run).

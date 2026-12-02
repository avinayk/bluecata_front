# Wave D: read-only reads of the live server, 22 November 2026 (evening, Toronto)

All requests were GET, signed in as the administrator, with no change made. No credential is written here.

| Read | Result |
|---|---|
| `GET /api/admin/collective/renewal-worker-config` | enabled false; poll 60000 ms; lead window 86400 s; quiet window 30 min; grace 30 days; visibility 600 s; override allowed true; environment value null; source db_row; updated 2026-08-10 by system:wave5_fe16_seed; running false |
| `GET /api/admin/payment-gateway/diagnostics` | counts: rejected_signature 1538, rejected_unconfigured 0, reconcile_poll 0, total 1538. Latest entries dated 22 and 23 November 2026 (UTC), every one statusCode 401 with a signature header present, body sizes 864 to 1038 bytes, one source address hash, some bodies repeated |
| `GET /api/admin/payment-gateway/disclosure` | gateway airwallex; mode live; AIRWALLEX_API_KEY, AIRWALLEX_CLIENT_ID, AIRWALLEX_WEBHOOK_SECRET present (names only); webhooks everReceived false, count 0 |

Meaning: the payment provider is sending notifications to the live server now, and the server refuses every one for a bad signature. No notification has ever been accepted. The provider's documentation says the signed value is the timestamp directly followed by the raw body (https://www.airwallex.com/docs/developer-tools/webhooks/listen-for-webhook-events); the code joins them with a dot (`server/lib/airwallexGateway.ts:562`).

## Read before packaging: no collision for migration 0322 (22 November 2026, late evening)

For each of the 38 keys of migration 0322, `GET /api/admin/guidance?limit=200&key=<key>` was read and filtered to the exact key. Result: 35 keys do not exist on live. The three revised keys exist at version 1, approved, and no version 2 exists: `admin.disclosures.page.description`, `collective.presentation.fee.path_a_review`, `collective.presentation.fee.path_b_review`. So 0322 adds 35 new records and three version 2 records, and replaces nothing.

Also read: `GET /api/admin/partner-api/environment` still shows processEnvironment null, kekUsable false, kekVersion null, authority capavate.com (the operator has not yet added the two partner API lines).

## Read at seal (23 November 2026, read-only GETs)

- `GET https://capavate.com/api/healthz`: version 26.93.0, buildSha 2940eb1be2a98cc3f13cb7201575ceaa8365dfce, migrationLedgerHighestApplied 321, migrationLedgerPendingCount 0.
- `GET /api/admin/guidance?limit=200&key=<key>` for the three revised keys, filtered to the exact key: `admin.disclosures.page.description`, `collective.presentation.fee.path_a_review` and `collective.presentation.fee.path_b_review` each have version 1, approved, and no version 2.
- `GET /api/admin/partner-api/environment`: processEnvironment null, kekUsable false, kekVersion null, authority capavate.com. The two partner API lines are not set yet.


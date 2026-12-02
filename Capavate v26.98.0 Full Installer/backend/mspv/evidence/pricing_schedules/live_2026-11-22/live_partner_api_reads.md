# Live reads for the partner API, 22 November 2026 (no key sent, nothing written)

`GET https://capavate.com/api/admin/partner-api/environment` (admin session):
`{"processEnvironment":null,"lock":null,"kekUsable":false,"kekVersion":null,"mailMode":"smtp","authorityConfigured":true,"authority":"capavate.com"}`

`GET /api/admin/intake-partners` -> `{"items":[],"total":0}`; `GET /api/admin/partner-integrations` -> `{"items":[],"total":0}`.

Unauthenticated, from outside, through nginx:

| Request | Answer |
|---|---|
| GET /api/v1/partner-integrations/status | 401 `{"error":"UNAUTHORIZED","message":"The partner key was not accepted. Check the key and try again."}`, headers `cache-control: no-store`, `x-request-id` present |
| GET /api/v1/partner-integrations/openapi.json | same 401 |
| GET /api/v1/partner-integrations/company-batches | same 401 |
| GET /api/v1/partner-integrations/companies | same 401 |
| POST /api/v1/partner-integrations/company-batches with body `{}` and no key | same 401 (refused before any work) |

So nginx passes the partner API prefix to the application, and the partner guard answers. Other guessed prefixes
(`/api/partner/v1/...`) answer the ordinary session 401, which shows they are not partner API routes.

`curl -sI https://capavate.com/` -> `server: nginx/1.20.1`, `content-type: text/html`, `last-modified: Sun, 08 Nov 2026 00:00:00 GMT`,
`etag: "6aefbb80-3bc"`, no `cache-control`. `/assets/index-D7q7Jjpg.js` -> nginx ETag, no `cache-control`.

## Further reads, about 18:50 to 19:30 UTC (admin session, GET only)

- `GET /api/admin/guidance?key=partner_intake.email.claim_invitation`: 1 record, gr_4ea688a0a193e47e1543719b, version 1, approved 2026-11-18T01:57:46Z, audience founder, kind email_fragment, source release/v26.88.0/API1-01.
- `GET /api/admin/guidance?key=partner_intake.consent.sponsorship`: 1 record, gr_e4c973e5730682717230dc40, version 1, approved 2026-11-17T18:23:55Z, audience founder, kind notice, source release/v26.88.0/API2-01.
- `GET /api/admin/guidance/approvers`: one approver, u_admin_fce60faadc691901 (the admin account).
- Client address seen by the server (question: is `TRUSTED_PROXY_HOPS` in effect). The consent ledger records the address the server observed. Of the 94 rows, 84 carry a public address and 10 carry the loopback address. The 10 loopback rows are the oldest (the admin's own two rows of 4 September 2026 are 127.0.0.1). The six newest rows, 3 to 5 November 2026, all carry public addresses. So the server has been seeing the real client address through nginx since at least 3 November; the shared-bucket risk for partner calls does not apply as long as that setting stays.
- `GET /api/collective/legal-copy?slots=profile_kyc_indemnity` without a session: 401 "Sign in to continue."
- `GET /api/admin/legal/consents` with the real admin session and no extra header: 403 "admin only". The same request with a header `x-admin-ses` of any eight characters: 200 with the ledger (id, user id, document, version, context, time, network address). This is a defect: see the pre-flight.

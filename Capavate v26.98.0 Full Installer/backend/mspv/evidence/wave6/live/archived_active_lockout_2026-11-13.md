# Live observation 13 Nov 2026 (recorded; reads, plus one write: the founder's own activate call with ?companyId, see live_ops_2026-11-13.json founderRecovery)

Founder account with three companies (ACME TWV Inc. (standing: unsubscribed, legacy founder_free record), Walkthrough 147C65 Inc., Walkthrough EFC2E0 Inc.). Active company on the server was Walkthrough EFC2E0 Inc. when the two walkthrough companies were archived through POST /api/founder/workspace/archive (owner-authorised clean-up).

Afterwards: POST /api/founder/companies/co_07fedcfa8b3a/activate (switch to ACME) answered 403 { error: "WORKSPACE_ARCHIVED", message: "This workspace is archived. Reactivate to make changes." }.

Cause (code at 35ba09d8): server/middleware/archiveCheck.ts path-prefix middleware on /api/founder resolves the company from body.companyId, then query.companyId, then the ACTIVE company (resolveCompanyId), never from req.params. The activate route carries the target in the path, so the check is made against the archived active company and the switch is refused. ARCHIVE_EXEMPT_SUFFIXES lists only reactivate, archive-status and archive-state.

Effect: a founder whose active company is archived cannot switch to another company they own; every founder page then shows the archived banner, and the only offered action is "Reactivate" (which is a paid resubscription path).

Workaround used today (no code): the same call with ?companyId=co_07fedcfa8b3a resolved the check against ACME and succeeded (200); active company is ACME again.

Filed as W6-NEW-01 (P1) for the fix release: the middleware exempts the activate suffix (/companies/:id/activate) or resolves the company from req.params.id for that route; the archive flow in the client switches the active company to another owned company before archiving when one exists.

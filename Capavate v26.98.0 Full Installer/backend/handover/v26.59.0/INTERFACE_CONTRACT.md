# Referral implementation interface contract

Internal coordination document, supplementing approved V2 and BUILD_CONTRACT. No product implementation is contained here. All names below are fixed coordination targets; authors report needed changes before diverging.

## R1 ownership and core

Sol owns `shared/companyReferral.ts`, `server/lib/companyReferralStore.ts`, `server/lib/companyReferralSchema.ts`, and identical `migrations/0237_company_referral_program.sql` / `server/db/migrations/0237_company_referral_program.sql`. He may author new core tests only. Main owns all existing files, HTTP integration and frontend. Payment author later owns new payment/earnings modules; no concurrent edits to shared files.

DB access: export factory `referralStore(db = rawDb())` rather than holding a permanently cached connection. All methods read SQL, not a RAM counter. Tests can inject a private better-sqlite3 handle. Schema initializer is explicit at route registration and available to tests, never edits protected connection.ts.

### Shared structures

`ReferralTerms`: `discountKind:'percent'|'fixed'`, `discountBps:number|null`, `discountMinor:number|null`, `currency:string`, `feeMinor:number`, `feeCurrency:string`, `eligibleTierIds:string[]`, `responseHours:number`, `requestExpiryDays:number`, `agreementRef:string`. One calendar year and annual cadence are fixed approved policy, not user-submitted dates.

`ReferralCode`: `id, partnerId, code, status:'active'|'retired', version, maxReferrals, terms, acceptedCount, bindingCount, remaining, createdAt, updatedAt`.

`CompanyReferral`: `id, codeId, partnerId, companyId, actorId, operationKey, registrationFingerprint, source:'public_code'|'approved_email'|'partner_client', promotionId:null|string, state:'binding'|'binding_review'|'bound'|'voided'|'revoked', terms, codeVersion, startsAt, endsAt, createdAt, boundAt, supersededAt, designatedEngagementId`. A voided pre-success binding is retained history but does not consume capacity. No normal bound record can become voided or clear boundAt. Occupancy is boundAt-not-null plus binding/binding_review, independent of company deletion.

`ReferralError` has `code`, `status`, human-readable `message`.

### Store methods

- `listCodes(partnerId?)`; `getCode(id)`; `previewCode(code)` (public return is sanitized at route).
- `saveCode({id?,partnerId,code,maxReferrals,terms,status,expectedVersion?}, actorId)` with strict validation, permanent code ownership, one active code per partner, audit and no quota reset.
- `getReferral(companyId)`; `findRegistration(actorId, operationKey)` for replay before minting a company ID.
- `bindInTransaction({code, expectedCodeVersion?,companyId,actorId,operationKey,registrationFingerprint,source,promotionId?, binding?:boolean,at?:string})`: requires the caller's exact active raw SQLite transaction; no separate connection or commit. State binding for partner-client multi-step required writes, bound for atomic founder transaction. Validate same-op fingerprint; reject conflicting existing company rather than returning an unrelated record. A convenience `bind` may wrap a standalone IMMEDIATE transaction for tests/repair, but canonical creation uses the explicit seam.
- `completeBinding(referralId, actorId)`: only after required company/link/attribution/invite data durable (Main validates).
- `releaseFailedBinding(referralId, actorId)`: only after store proves company/membership rollback is durable; never releases bound records.
- `revokeReferral(referralId,actorId,reason)` retains consumed capacity.
- `rememberSelection(userId, code, expectedCodeVersion?)` / `getSelection(userId)` / `clearSelection(userId)`: use the existing strict KV persistence mechanism, no separate identity or cookies. A selection reserves no slot and is revalidated for an explicit company operation; reads return invalid/stale state rather than dropping it. Implementation may keep these helpers in the schema/store file.

Data schema includes core two tables now; later request/charge/earning migrations should be additive in subsequent numbers rather than editing an already executed wave migration. This is compatible with the V2 five-concept model.

## HTTP contract Main implements

- `POST /api/company-referrals/preview` body `{code}` → `{ok:true,offer:{code,partnerName,version,terms,remaining}}`. No partner/company private IDs or lists. Fail clearly with code.
- `GET /api/admin/partners/:partnerId/company-referral-program` → `{ok:true,codes}`.
- `POST` same path body saveCode fields, partner from path under Admin auth → `{ok:true,code}`.
- `GET /api/partner/me/company-referrals` → `{ok:true,codes,summary,referrals}`. Partner ID exclusively from session; initial referrals mask company identity until authorized consent or existing client permission.
- `GET /api/company-referrals/selection` + `POST` selection/clear for authenticated founder.
- `GET /api/companies/:companyId/referral-program` → `{ok:true,referral,display}` restricted current company member/Admin, not arbitrary code holder.
- Existing signup optionally accepts `referralCode`; existing company creation optionally accepts `referralCode,referralCodeVersion,referralOperationKey,withoutReferral`. No-code behavior preserved.
- Partner-created company resolves its current active code from session partner; UI review previews offer and caller supplies stable operation key. Exhaustion is a required commercial conflict, with explicit without-benefit choice only.

Admin publishes no default production code or term values. All service errors return named status and no stack/SQL details.

## Integration write boundary

Main adds an optional program callback to `addCompanyForFounder`, executed within its existing transaction before cache publication. Program `bind` inside that callback shares the raw SQLite connection; a quota or persistence failure rolls back company + membership + referral together. Original calls without the callback are unchanged.

Direct repeat requests find the recorded actor+operation before creating another company. Idempotency payload is checked, not merely key existence. Partner flow retains its existing multi-step compensation and binding reservation until all required writes finish. Compensation must verify rollback before releasing a reservation.

The registrationFingerprint hashes reviewed company inputs (including founder/partner fields where applicable), not a generated company ID. Database uniqueness enforces actor+operation. A concurrent replay minting a second ID must throw a named replay result inside the callback so the second company rolls back; Main can then return the original operation/company. A voided operation is terminal and returns its recorded failure; only an explicit new-key attempt can retry after verified compensation. Binding-review uncertainty blocks bypass attempts.

Main adds a program-enrollment exclusion in the legacy provisional drain; none of the new direct code paths creates partner_attributions, consortium_links or engagement. Program-specific consent guard and engagement adapters come in R3.

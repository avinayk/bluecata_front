# S6 Main design reconciliation

Status: selected design for three independent confirmations, not permission to author. S6 remains sequenced after S4d, S4b and S4e close. No product, protected source, schema or live action is authorized by this document alone.

## Production scope

Six required paths: new `server/lib/investorLifecycleProjection.ts`, `server/founderCrmStore.ts`, `server/routes.ts`, `client/src/pages/founder/Rounds.tsx`, `client/src/pages/founder/RoundDetail.tsx`, and the narrowly extracted existing audit writer in `server/adminPlatformStore.ts`.

The seventh path, `client/src/pages/founder/CRM.tsx`, is authorized at design level only for the demonstrated history-consumer correction: new funding/ledger facts must not be counted or labelled as additional soft circles. Preserve legacy history values, order, timestamps and fields; do not reinterpret legacy USD values. No new schema, protected engine, money writer, historical migration, general audit rewrite or second hash chain.

## Atomic audited CRM write

Select the existing audit-core insert/publish split described by Opus A1–A5 and Sol's event-identity amendment, not the degraded best-effort audit alternative.

- Extract the existing tip read, hash body, insert and entry creation into one throwing transaction-only helper. Existing callers retain their existing sentinel, health notes, timestamp/ID behavior, chain ordering and publication behavior. Do not move legacy pre-transaction ID/timestamp generation merely for convenience if it changes ordering.
- The new S6 strict entry point must use that same core and SQLite connection. It cannot call the fail-soft wrapper or treat an empty hash as success.
- Complete actor-binding bootstrap before the outer transaction. If unavailable, refuse with 503 `crm_audit_unavailable`, with no CRM or audit write. Do not edit the bootstrap helper or run lazy DDL inside BEGIN.
- One short synchronous IMMEDIATE transaction strictly rereads source/identity/scope/archive/current CRM/history, validates the fact key and payload, derives a permitted stage/history delta, performs snapshot CAS, and inserts the existing chained audit row. No await, network request, cache mutation or event publication inside it.
- CAS miss or any required read/write/commit fault rolls back everything and returns fixed 503 `crm_reconcile_unavailable`; no automatic retry loop. A verified no-op writes neither row nor audit.
- Only after successful outer commit may CRM/audit mirrors and events publish. A post-commit publication failure must not imply the durable action rolled back; strict reread/restart recovers truth without appending another audit.
- Explicit audit tenant `tenant_co_${companyId}` and entity `crm_contact:<contactId>`. Payload is limited to verified source/fact identities, from/to stage, history change and validated money provenance. Do not include email, KYC or unrelated records.

Required preservation includes the existing audit sentinel and chain tests unchanged. New proof must include outer rollback after successful audit insertion, injected audit fault, CAS miss, actual two-connection contention, restart chain verification and committed-before-publication recovery.

## State-aware fact identity

Adopt Sol's five-part fact key `(companyId, roundId, sourceKind, sourceId, factKind)`. The old four-part proposal is superseded: one soft-circle ID can first evidence intent and later confirmation.

Use the finite source/fact pairs in `SOL_S6_EVENT_IDENTITY_AMENDMENT.md`: soft-circle intent, soft-circle confirmation, exact funded-queue funding-marked, exact cap-table ledger commitment. Funding-marked is a founder assertion, not bank verification. A wired soft-circle without a matching durable queue or ledger does not invent a funding fact. Queue deletion after commit does not erase the independently evidenced ledger fact.

Only currently evidenced facts can be first recorded. A late reconciliation does not reconstruct an imaginary prior transition stream or original timestamps. Prefer the highest currently supported fact; preserve previously recorded lower facts rather than adding speculative ones. New history timestamps name observation/reconciliation time unless a source-specific event time is proven.

Under the lock, the same fact and same validated payload must not append duplicate history/audit. A distinct confirmation fact after intent must still be recorded and may advance stage. An existing fact does not automatically suppress a separately necessary allowed stage correction; compute the current permitted stage delta independently. A contradictory amount/provenance for an existing fact is a fixed needs-review conflict, not an overwritten historical entry or silently successful duplicate. No source revision or repeated same-status event history is invented.

If human-owned stage stays unchanged while a new durable fact is recorded, return separate `stageChanged:false` and `factRecorded:true`. A repeated request with no remaining permitted change returns `changed:false` and creates no audit.

## Identity, scope and stage

Join exact source row chains, then verify durable redeemed-user or normalized-email identity for the exact company/round/contact. Funded-queue investor tokens are overloaded. Prefixes such as `u_`, `ext_` or an `@` shape may aid diagnostics but never prove identity, authority or a unique CRM match. Conflicting, missing or multiple matches produce unlinked/needs review with no guessed person or write.

Strictly check canonical company, writer tenant, deletion and `record_archive`. Nullable legacy child scope may be resolved only through the exact verified durable parent; a conflicting nonempty scope denies. Fail-soft cache/list helpers cannot prove eligibility or an empty book.

Use the explicit stage graph in the reviews, not a numeric rank or `normalizeStage` default. Intent may advance eligible early stages to soft_circle; confirmed/queue to committed; exact ledger commitment to invested. Preserve signing, longterm and invested and display canonical source facts separately. Unknown stages block automatic writes. Decline, persisted rejected, revocation and withdrawal never demote or erase history. No SAFE principal is converted into priced shares or ownership.

## History and money

Adopt the additive versioned source-fact union in Sol's amendment, including exact company/round/source/fact key and `amount` discriminant. Recorded minor units are exact decimal integer strings with recorded supported currency; unavailable money has a finite reason and no substitute zero/USD. Preserve old entry values and ordering; appending to the JSON column necessarily changes its serialized text, so do not promise whole-column byte identity.

Reuse existing reviewed money parsers and currency-reference validation where suitable; do not create competing rounding/math authority. Author readiness must identify exact existing helpers and source units before implementation. A legacy default zero paired with positive major amount is not proof of a genuine zero. Currency/read/amount conflicts remain explicit. Malformed history or malformed versioned keys refuses rather than becoming an empty array.

A separately evidenced stage may advance despite unavailable amount, but the history/UI must say amount not verified and must not present funded cash or measured ownership. The narrow CRM consumer change prevents counting ledger/funding facts as soft circles.

## User-visible contract and residual

GET is read-only. Founder-authorized POST independently derives source facts and never trusts caller-supplied stage, amount, denomination or actor. Existing canonical money actions retain their status/body and are not undone by CRM failure.

The UI performs the explicit second step after eligible successful actions and says `Round action recorded; CRM update pending` on failure, with safe retry and a durable mismatch after reload. Prove the Rounds link selects the actual nested `soft` tab while preserving every other tab/control and archived-round restrictions.

Direct API writers, other clients, admin correction, reject/backfill paths do not automatically reconcile CRM in this scope. This remains an open, separately reviewed synchronization amendment, not silently closed by founder GET or UI behavior.

## Confirmation and execution gates

Request Sol, Fable and Opus to confirm this exact selected scope and event contract before any S6 authoring. Rebase all anchors and hashes after prerequisite waves. Additive tests need an explicit fixture map and names, existing-preservation suite list, strict read/write fault and two-connection/restart proof, then actual build, compiled consumers and three independent post-build reviews.

## Review refinements and remaining authoring gate

Sol, Fable and Opus have supplied bounded confirmations of the initial selected design; these are not acceptance of an authored implementation. The following precisions apply before authoring:

- Currency authority is a strict `currency_ref` read, not `Intl` acceptance or a permissive formatter. Reference read fault is 503, not per-row absence. Validate recorded code/activity/exponent, compare the stored exponent with the unchanged `currencyExponent` helper, then use unchanged `decimalStringToMinor` for queue/ledger major-unit decimal text. Soft-circle integer minor units require safe/exact validation; a legacy positive major amount with default zero minor is not verified zero. Do not use the legacy rounding branch of `rowMinor` to certify new history. Missing, unsupported or conflicting denomination produces the finite unavailable amount state; no replacement arithmetic or historical rewrite.
- The archive check must be a strict prepared read of `record_archive` within the transaction. `archivedRecordIds` catches faults into `[]` and is expressly unsuitable as eligibility evidence. No lazy archive bootstrap or DDL inside BEGIN.
- The new projection file may contain the strict DB-first reader and pure reducer; requiring a pure-only/no-handle file is not a binding architecture change. Keep the approved path boundary and one existing authority.
- CRM soft-circle counts include legacy soft-circle entries and new `intent_recorded` facts only, not another count for confirmation, funding or ledger observations. Compute the last valid observation timestamp among the counted entries instead of assuming index zero is latest. Preserve raw legacy entries and human stage.
- A nonpositive, deleted, held, reconciliation-conflicting or otherwise ambiguous ledger entry must not automatically certify new investment. Exact valid source semantics require fixture/source review; absence of a keyword from a search is not proof that a historical correction cannot exist.

### Audit ordering remains held

The existing core reads its tip by `(created_at DESC, id DESC)`, while verification walks `(created_at ASC, id ASC)`. Legacy `appendAudit` allocates ID/time before its transaction. A new S6-only API should allocate its ID/time inside the outer IMMEDIATE lock, but that alone does not fix an older legacy timestamp whose writer acquires the lock and commits after S6. Per-process ID counters also do not establish a global same-millisecond order.

Therefore the prior extraction-only design does not yet close the mixed-writer chain-order gate. Require a deterministic two-connection test for both allocation/commit order inversions and same-millisecond writers, plus an explicitly reviewed solution or bounded limitation. Do not silently change legacy timestamp allocation, chain order, hash formula, schema, history or existing caller semantics. No claim of whole-chain concurrency safety follows from an S6-only race test or from inserting CRM and audit atomically. S6 authoring remains held until this issue is reconciled.

### Selected O1 shared-core order refusal, pending final confirmation

Main selects O1 as recommended independently by Sol and Fable: the shared extracted insert core reads the exact durable tenant tip's ID, timestamp and hash under the transaction lock. Before hash/insert, refuse a candidate whose `(created_at, id)` is not strictly greater in the existing canonical ordering. Raise a fixed internal `AUDIT_CHAIN_ORDER_RACE`; no row, mirror or success-health publication may result. Malformed ordering facts are unavailable, not permission to append.

This guard applies to both the new strict S6 caller and existing callers of that shared core. S6 catches it as fixed 503 and rolls back CRM/history/audit. Existing wrappers take their existing empty-hash sentinel and failure-health/log path. This is an explicit changed write outcome in the race branch, not byte-identical behavior: a legacy attempt that previously could create an out-of-order link is refused. Legacy business actions may already have succeeded before their audit call; this amendment does not claim to roll those actions back or retry their missing audit automatically.

Do not change legacy pre-transaction ID/time allocation, existing hash body, canonical order, schema, historical rows or timestamps. The new strict S6 API allocates its candidate inside its outer lock; the common guard still protects same-millisecond and mixed-process ordering. No timestamp bump, second chain or silent replay. The legacy failure health must remain visible rather than suppressing the refused attempt.

Require Opus's narrow third confirmation before authoring the extended core change. Executed tests must prove both inverse allocation/commit schedules and same-millisecond cross-process ordering, chain verification after the refused race, unchanged successful existing audit behavior, legacy sentinel/health behavior, strict S6 rollback and successful safe retry without duplicate history/audit. This is a design selection, not closure of ledger finding `NEW-S6-AUDIT-MIXED-WRITER-ORDER`.

### Third O1 confirmation and exact ordering conditions

`OPUS_S6_O1_ORDER_GUARD_CONFIRMATION.md` supplies the third bounded design confirmation. Main adopts SQL comparison on the same connection under the lock, using the existing canonical SQLite ordering rather than JavaScript string/date normalization. Reject malformed/NULL order facts; do not normalize legacy timestamps to make them sortable. Keep the exact tenant scope and existing hash formula/verifier.

The existing wrapper retains pre-transaction allocation; the strict S6 API allocates inside its outer lock. A backward wall-clock step can refuse that tenant's legacy audits until time passes the durable tip. This is a visible failure-health condition, not fixed through timestamp adjustment, and does not roll back already completed legacy business actions.

`OPUS_S6_G6_AND_S5_B1_CONFIRMATION.md` bounds the successful same-process proof: sequential same-millisecond writes with a monotonic injected clock, one generator instance, and no counter overflow. The existing fixed-width counter precedes the random suffix, so the successful same-process test must not be misrepresented as restart or cross-process ordering proof. Refused cross-process/restart candidates retain the explicit sentinel/health outcome.

S6 remains held for S4b/S4e prerequisites, rebase and implementation proof. No audit product change or executed concurrency acceptance follows from these confirmations.

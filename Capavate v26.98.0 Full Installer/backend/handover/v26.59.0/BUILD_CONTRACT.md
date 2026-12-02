# Consortium Partner referral build contract

28 September 2026. Owner approved the detailed V2 specification and D1–D7, adding a total referrals allowance per code to D2. Target release: 26.59.0. This amendment is reviewed before product code; the approved detailed specification remains the acceptance contract except where clarified here.

## Authority and narrow scope

The owner authorizes building all three referral waves, isolated tests/builds and a complete installer for Avinay. There is no authorization for production deployment, live company creation, emails, payments, payouts, bridge delivery or historical currency changes. Prior read-only account walkthrough authorization remains limited to reads.

Use the complete v26.58.0 installer (`3a6f81848dedb3181e384044e1b613bdf2ec87589fb3f1cc39564486a2ecaa54`) extracted at `/run/lock/capavate-referral-build/backend`, also reached through `preflight/referral_build/backend`. The complete baseline verified 4,049 immutable files. Do not incorporate the four held I1 helper edits. The developer dependency symlink is local tooling only and fails the package's local-layout runtime verifier by design; final rehearsal must use the required local dependency layout and disclose whether npm ci or preserved pinned bytes are used.

Live refresh at 13:07 UTC, 28 September: https://capavate.com/api/healthz reports 26.58.0, DB connected, no dev bypass, 208 files/217 tracker rows/zero pending. https://capavate.com/auth/signup has no referral input. Authenticated referral-related screens were inspected on 25 September; do not call that a fresh full production retest. Bridge issues are unchanged and outside scope.

## D2 code contract

Each Consortium Partner's code is shareable with companies, including distribution through that partner's own source relationships. The sole program beneficiary stays the named Consortium Partner; no sub-affiliate hierarchy, second fee or new identity system is introduced.

An Admin configures:

- Stable normalized code and active/retired status.
- Company discount kind: percentage or fixed; integer basis points or integer minor units with explicit currency.
- Eligible annual plan scope and one-year company benefit, as approved in V2; positive net checkout and no stacking.
- Fixed Consortium Partner referral fee with explicit currency and agreement.
- `maxReferrals`: a positive integer allowance for successfully accepted company registrations under the code, all offer versions combined.
- Explicit response/request deadlines and optional program notice settings.

Capacity is not clicks, account signups, checkout starts, payments or fees. One bound company is one use. All entrypoints (direct code, approved program email, authorized partner-created company) share the same allowance and beneficiary.

### Atomic usage and edit rules

`company_referral` is the usage ledger, not a cached mutable counter. In one caller-owned IMMEDIATE/write transaction, check code active/terms/version and count `state IN ('binding','binding_review') OR bound_at IS NOT NULL`. The immutable `bound_at` is set once at successful acceptance and never cleared by revoke/supersede/archive. Reserve the last slot while binding the company. Two connections racing for the last slot must yield one acceptance, not two.

Rows with non-null `bound_at` are displayed as accepted regardless of later state; binding/binding_review capacity reservations are separately pending. Failed pre-success company creation can release a capacity reservation through its existing compensation. A completed referral permanently consumes a slot even after company archive/deletion, refund, benefit revocation, partner switch or abandonment. Referral rows are never deleted or cascaded with company deletion, and usage applies no company-deletion filter.

Uncertain compensation keeps the reservation pending/review until durable company/membership rollback is verified. A timeout alone cannot release it. A retry with the same creation key reuses its existing reservation/company; another request cannot steal it.

Admin may increase the allowance. A decrease below already occupied slots is refused. Editing price/fee terms does not reset usage; each accepted company retains its terms snapshot. Retiring a code stops new admissions but honors accepted terms. Creating a new rotated code is an explicit Admin action with a new allowance; historical codes remain uniquely owned and cannot be reassigned.

Occupied means accepted lifetime rows plus both pending capacity reservation states, including unresolved compensation. The database enforces unique `(actor_id, operation_key)` and stores an immutable fingerprint of the reviewed company-creation payload. Same key/different payload refuses. A verified compensated/voided operation is terminal: replay reports that failure and cannot recreate a company; an explicit new attempt uses a new key. Uncertain operations cannot be retried under a new key to bypass their reservation.

The caller passes its exact raw SQLite handle into the store's `bindInTransaction` seam after the canonical company writes and before the existing outer transaction commits. It must be the same connection used by the company's Drizzle transaction. The seam asserts an active transaction and never opens another connection or publishes caches. Any later failure rolls back company/membership/referral together; original no-program creation calls are unchanged.

Capacity exhaustion returns a clear `REFERRAL_LIMIT_REACHED`. A founder can explicitly continue registration without the benefit, but no submitted code is silently dropped. Pending identity-stage selection reserves no capacity; final company acceptance revalidates the latest cap and offer.

## Architecture and ownership

Follow the V2 five durable program concepts: code/terms, company enrollment, help request, checkout attempt/provenance and earnings companion. Reuse existing company, subscription, gateway, invoice, partner billing and engagement systems. No generic CRM, stage remapping, marketing automation or framework.

Shared typed contract lives in `shared/companyReferral.ts`, with a numbered migration and identical mirror using the next verified free number (0237 reserved for this build). Non-sacred installer reads that SQL and does no seeding of existing company referrals. Runtime writes do not need the broken generic platform_config writer; program terms live in their own scoped table with transactional audit.

All new program reads use DB truth. Existing caches are updated only after commit or invalidated; rollback cannot leave an active company/referral/engagement in RAM. Do not trust client-supplied price, beneficiary, actor, company ownership, capacity, expiry or payment success.

Implementation ownership will remain disjoint: one backend worker owns program store/schema; one owns payment/earning modules and the targeted rev-share exclusion; Main owns shared route integration and UI. Named file ownership is confirmed before authoring. Reviewers disclose any code authorship.

## Waves

### R1: Code and company acceptance

Build Admin code/terms/cap controls; partner code card and referral list; optional signup/new-company selection; canonical company bind and email claim consolidation; partner-created client benefit. New enrollment stays off until downstream waves are complete. Preserve existing sponsor/client display, no-code creation and invitation review.

Release-gate clarification: R1 and R2 are private test/build milestones, not deployable partial releases. No installer or production enrollment is released until R1, R2 and R3 integration and final package gates pass. The complete installation contains all downstream functionality before Admin can configure the first live code. Private synthetic R1 tests exercise admission intentionally; that is not production activation.

R1 closure needs executed store/HTTP/UI tests, last-slot two-connection race, compensation/restart/cap-edit tests, baseline-preservation comparison and real application build. Three independent reviews plus targeted independent executions, not three opinions labeled tests.

### R2: Discount, attempt and earning

One price resolver at the existing `/api/billing/plan` path plus quote consumers. Stable program attempt keys, gateway request/merchant keys, positive net amount, provider-state reservation release only, durable intent provenance. Use real successful subscription_charge ledger proof and provider consistency/manual verification; no fee on free/test/local-only states. Companion billing currency/approval, locked old/new earning exclusion, refund holds/adjustments and manual payout reference.

Call-only protected set: paymentGatewayAdapter.ts, subscriptionStore.ts, db/connection.ts, db/migrate.ts, migrationRunner.ts, canonicalPlanResolver.ts, userContext.ts, rateLimit.ts, notificationsStore.ts and founder Billing.tsx. New program kinds are separate in P&L; old generic mark-paid cannot bypass program approval. Re-run sacred_check.sh before and after every wave, plus closed file-list tests and a real build.

### R3: Introduction, engagement and badge

Founder preview/consent, partner requested/acknowledged/accepted/declined states, current membership checks, explicit matching founder confirmation, durable conversion/tombstone and admission guard for program-derived attribution. Existing Mode A/B logic remains canonical. Failure cannot create unauthorized fallback engagement; badge cannot revive after supersession.

One-year referral-only badge, separate existing-client display, independent request deadline and opt-in notices enforced at sender. Small round-detail CTA only; no reading/disclosing round amounts or investor state. Final integrated tests, browser walkthrough in isolated synthetic environment and complete build.

## Added capacity tests

CAP-01 max=1 with two simultaneous distinct company acceptances produces one bound company/referral.
CAP-02 same operation retried consumes one slot and creates one company.
CAP-03 identity signup/preview consumes zero slots.
CAP-04 required company failure rolls back/releases only its capacity reservation.
CAP-05 incomplete compensation keeps reservation, visible pending/review.
CAP-06 refund/revoke/archive/delete after successful bind never restores capacity.
CAP-07 changing discount/fee preserves usage and old snapshots.
CAP-08 increase permits more; decrease below occupied is refused.
CAP-09 retirement/exhaustion never invalidates already accepted benefit.
CAP-10 email, partner-created and direct paths share the code allowance.
CAP-11 source-partner distribution still credits only the code's CP.
CAP-12 concurrent cap edit/bind is serialized and cannot overrun new allowance.
CAP-13 changing code text/rotation cannot reassign historical ownership or silently reset usage.
CAP-14 explicit continue without exhausted code records no accepted referral and no claimed benefit.
CAP-15 same operation key with changed reviewed payload refuses; compensated terminal operation does not silently recreate; uncertain operation blocks a fresh bypass attempt.

## Verification discipline

Use current pinned Node/dependencies, private SQLite and owned loopback listeners, bounded teardown, network/email/payment blockers. Every run records exact file list, result JSON, exit code and changed source hashes. Never merge test include arrays with the broad root suite; override the closed list explicitly. Do not weaken/rename/remove tests to obtain passes.

The two known 0231 mirror failures remain baseline debt unless directly blocking this program; do not silently edit historical migrations. Whole-tree tsc timeout is not a clean typecheck. New-module types and application builds must be checked.

Per wave retain baseline/delta, test transcript, build artifact/hash and three reviewer verdicts. Final installer includes all original platform files except explicit approved deltas, matching backend/frontend, regenerated manifests, verifier and install runbook. No environment, DB, WAL, uploads, dependencies, credentials or build scratch in ZIP. Full-package rehearsal and archive verification are separate from source tests.

## Assumptions and decision record

The added cap means successful company registrations and is permanent per company; refunds do not replenish it. Source relationships distribute the same CP code without a second compensation layer. These are narrow operational interpretations of the owner's clarification and must appear in Admin copy and the handoff.

All V2 restrictions remain approved: one eligible annual discount, positive net amount, fixed per-company fee, manual verified payout, founder-controlled contact/engagement, no silent partner reassignment. No actual discount rates, fees, caps, SLA intervals or production codes are seeded; Admin enters them before activation.

Deployment remains Avinay's action after delivery. Production behavior of the new feature cannot be certified before that install; the runbook must contain the exact post-install acceptance steps rather than claiming that local tests prove live deployment.

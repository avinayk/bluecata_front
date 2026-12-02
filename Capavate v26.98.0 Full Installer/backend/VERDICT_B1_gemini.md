# Verification Verdict for Wave B1 (Add Portfolio Company)

## 1. VERDICT: APPROVE
All checks have been executed, and all constraints from the brief are met. There are no violations of the rules or correctness issues in the code provided.

## 2. Gate results
- **Sacred files**: 40/40 byte-identical (`sha256sum -c sacred_baseline/SACRED_SHA256.txt` returned 40 OKs).
- **Money core (captableCommitStore)**: `01cd36130ee1c0cb` (verified).
- **tsc errors**: 598 (exactly as required).
- **Guard**: exit 0, outputs show routes (925 routes, 194 pages, 92 nav).
- **No new `require()`**: 0 instances of `require(` found in `server/partnerPortfolioCompanyRoutes.ts`.
- **Sacred singular imports**: 0 instances of `companyProfileStore` or `subscriptionStore` imported in `server/partnerPortfolioCompanyRoutes.ts`. It correctly uses plural `subscriptionsStore`.
- **Vitest**: 16 tests passed.

## 3. Per-check confirmation
- **Founder-owner isolation**: Confirmed. `ownerUserId` is set to `pendingFounderUserId(founderEmail)` and passed to `addCompanyForFounder(ownerUserId, company)`.
- **Attribution fail-closed**: Confirmed. A `try/catch` surrounds `linkConsortiumPartner`, and it returns `500` (`ATTRIBUTION_LINK_FAILED`) if it fails.
- **Company persist fail-closed**: Confirmed. A `try/catch` surrounds `addCompanyForFounder`, and it returns `500` (`COMPANY_PERSIST_FAILED`) if it fails.
- **Founder invite**: Confirmed. The query inserts `role='owner'` and `status='pending'`. The token claim URL returned uses `/auth/redeem?token=`. Inviter is `ctx.userId` (`req.partnerContext.userId`).
- **Validation**: Confirmed. Returns `400` for missing `companyName` or invalid `founderEmail`.
- **No new migration**: Confirmed. I verified no new files were added to `migrations` or `server/migrations`.
- **Payments/Airwallex untouched**: Confirmed.

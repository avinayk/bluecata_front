-- CP2775 · ID-03 — RETIRE A STALE DUPLICATE IDENTITY (owner-approved data op; run by Avi).
--
-- WHY: `ozan@trendwellventures.com` resolves to more than one durable identity
-- row, so `resolveInvitedIdentityStrict` answers `ambiguous` and every password
-- reset returns 409 RESET_RECOVERY_BLOCKED. A SOFT-DELETE DOES NOT HELP: the
-- resolver also refuses when any row for the email is deleted (`deleted`).
-- The repair RE-KEYS the stale row's email so it no longer matches, which is
-- reversible (the original email is preserved in the new value).
--
-- WHICH ID IS STALE: the one the owner's partner sign-in does NOT resolve to
-- (owner decision O-3; confirm with the owner before step 2). On live the two
-- candidates were u_redeemed_1783181835779 (visible in Admin → Users, created
-- 2026-07-04 by invite redemption, gpUserId of all 18 SPVs) and u_834e8cd5998b
-- (an active managing-partner seat, not visible in Admin → Users).
--
-- HOW: run step 1 (dry run) and paste the output to the owner. Only then run
-- step 2 inside a transaction with the confirmed stale id. Step 3 re-checks.
-- The re-key form is `<local>+retired-<id>@retired.invalid` (plan sketch was `<email>+retired-<id>`):
-- ONE `@`, readable, can never equal the partner's email again, and `.invalid` is
-- a reserved TLD so no reset mail for the stale row can ever reach a real inbox
-- (W1 re-review Opus N-8). After step 2 RESTART the app: persona caches hold
-- the old email in RAM until then.
-- Deactivating the stale PARTNER SEAT is a separate, logged admin action
-- (POST /api/admin/partners/:partnerId/team/:memberId/deactivate), not SQL.

-- ---------- 1. DRY RUN (read-only) ----------
.param set :email 'ozan@trendwellventures.com'
SELECT 'users' AS tbl, id, email, deleted_at FROM users WHERE lower(trim(email)) = lower(:email);
SELECT 'auth_users' AS tbl, id, email, status FROM auth_users WHERE lower(trim(email)) = lower(:email);
SELECT 'user_credentials' AS tbl, user_id AS id, email, deleted_at FROM user_credentials WHERE lower(trim(email)) = lower(:email);

-- ---------- 2. RETIRE (write) — set :stale to the CONFIRMED stale user id ----------
-- .param set :stale 'u_XXXXXXXXXXXX'
-- BEGIN;
-- UPDATE users            SET email = substr(lower(:email), 1, instr(lower(:email), '@') - 1) || '+retired-' || :stale || '@retired.invalid' WHERE id = :stale AND lower(trim(email)) = lower(:email);
-- UPDATE auth_users       SET email = substr(lower(:email), 1, instr(lower(:email), '@') - 1) || '+retired-' || :stale || '@retired.invalid' WHERE id = :stale AND lower(trim(email)) = lower(:email);
-- UPDATE user_credentials SET email = substr(lower(:email), 1, instr(lower(:email), '@') - 1) || '+retired-' || :stale || '@retired.invalid' WHERE user_id = :stale AND lower(trim(email)) = lower(:email);
-- (No raw INSERT into audit_log: that table is hash-chained and a hand-written row
--  would fail chain verification. The operation is recorded in the release receipt
--  and is visible afterwards as the disappearance of the row from
--  GET /api/admin/identity-conflicts.)
-- COMMIT;

-- ---------- 3. VERIFY (read-only) — mirrors the resolver: ALL rows, tombstoned included ----------
-- The resolver (`resolveInvitedIdentityStrict`) counts tombstoned rows and
-- whitespace-variant emails too, so this check must see them. Expect:
--   distinct_ids = 1, tombstoned = 0, noncanonical = 0, and total_rows ≤ 3 (at most one
--   row per table — two rows in ONE table for the same id is still a duplicate).
SELECT
  COUNT(*)                                                  AS total_rows,
  COUNT(DISTINCT id)                                        AS distinct_ids,
  SUM(CASE WHEN dead = 1 THEN 1 ELSE 0 END)                 AS tombstoned,
  SUM(CASE WHEN lower(email) <> lower(trim(email)) THEN 1 ELSE 0 END) AS noncanonical
FROM (
  SELECT id, email, CASE WHEN deleted_at IS NOT NULL THEN 1 ELSE 0 END AS dead FROM users            WHERE lower(trim(email)) = lower(:email)
  UNION ALL
  SELECT id, email, CASE WHEN lower(coalesce(status,'')) = 'deleted' THEN 1 ELSE 0 END FROM auth_users WHERE lower(trim(email)) = lower(:email)
  UNION ALL
  SELECT user_id, email, CASE WHEN deleted_at IS NOT NULL THEN 1 ELSE 0 END FROM user_credentials   WHERE lower(trim(email)) = lower(:email)
);
-- Then: Admin → Users → "Identity conflicts" must no longer list the email
-- (that card asks the resolver itself), and the owner runs Forgot password
-- once more; the new link must now complete.

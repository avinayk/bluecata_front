-- LD2776 · D-7 (owner decision) — READ-ONLY listing. Nothing is changed by this file.
--
-- Lists every ACTIVE, non-exempt, undeleted Collective member who holds NO
-- committed, undeleted cap-table position (over their user id AND any active
-- investor alias ids), with their application-fee charge history. Under the
-- 27 Oct 2026 ruling ("only cap-table members apply to Collective") these are
-- the memberships that were minted on a ground that no longer exists —
-- typically founders admitted through the modern company-presentation path.
--
-- The platform does NOT change these memberships (D-7: no retroactive change).
-- The owner decides per row; the existing admin action is "suspend" in the
-- Admin → Collective → Members screen (or record an exemption with
-- `cap_table_exempt = 1` where the membership is intended).
--
-- Run (read-only):  sqlite3 -header -column /opt/capavate/data/capavate.db ".read data_ops/ld2776_founder_members.sql"

WITH seats AS (
  SELECT DISTINCT investor_id AS holder_id
    FROM captable_commits
   WHERE state = 'committed' AND deleted_at IS NULL
),
member_ids AS (
  SELECT m.user_id,
         m.user_id AS any_id
    FROM collective_memberships m
   WHERE m.status = 'active' AND m.deleted_at IS NULL AND COALESCE(m.cap_table_exempt, 0) = 0
  UNION
  SELECT m.user_id,
         a.alias_investor_id AS any_id
    FROM collective_memberships m
    JOIN investor_identity_alias a ON a.canonical_user_id = m.user_id AND a.state = 'active'
   WHERE m.status = 'active' AND m.deleted_at IS NULL AND COALESCE(m.cap_table_exempt, 0) = 0
),
seated AS (
  SELECT DISTINCT mi.user_id FROM member_ids mi JOIN seats s ON s.holder_id = mi.any_id
)
SELECT m.user_id,
       COALESCE(u.email, au.email, uc.email)              AS email,
       COALESCE(u.name, uc.name, '')                      AS name,
       m.chapter_id,
       m.activated_at,
       m.activated_by,
       (SELECT COUNT(*) FROM company_members cm
         WHERE cm.user_id = m.user_id AND cm.role IN ('founder','co_founder','owner')
           AND COALESCE(cm.is_active, 1) = 1 AND cm.deleted_at IS NULL)        AS founder_seats,
       (SELECT COUNT(*) FROM collective_apps ca WHERE ca.user_id = m.user_id)  AS applications,
       (SELECT GROUP_CONCAT(f.status || ':' || f.amount_minor || ' ' || f.currency, '; ')
          FROM collective_application_fee_charge f WHERE f.user_id = m.user_id)  AS fee_charges
  FROM collective_memberships m
  LEFT JOIN users u             ON u.id = m.user_id
  LEFT JOIN auth_users au       ON au.id = m.user_id
  LEFT JOIN user_credentials uc ON uc.user_id = m.user_id
 WHERE m.status = 'active' AND m.deleted_at IS NULL AND COALESCE(m.cap_table_exempt, 0) = 0
   AND m.user_id NOT IN (SELECT user_id FROM seated)
 ORDER BY m.activated_at;

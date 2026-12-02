-- 0245 · HP2670 — Investor-first home page: company nominations.
--
-- An investor who holds a position in a company may NOMINATE that company to
-- register on Capavate (owner ruling, decisions/INVESTOR_FIRST_HOMEPAGE §9).
-- A nomination is a request record plus, after the nominator confirms their own
-- email address, ONE outbound email to the founder. It grants no access,
-- exposes no data and touches no money path. Only a company can issue the
-- investor's invitation; nothing here records a position.
--
-- Lifecycle (status):
--   pending_confirmation  → confirm → sent | queued | duplicate | suppressed
--   sent | queued         → founder (matched by email + company name) creates a company → registered
--   any (admin)           → cancelled
--   pending_confirmation  → 72 h unconfirmed (confirmation mail accepted) → expired
--
-- Every email is a row in company_nomination_send (claim → send → finish), so
-- the platform-wide daily ceilings are counted on durable attempts, including
-- admin resends. Opt-out tokens are stateless HMACs (no column). Client IPs are
-- stored only as an HMAC keyed with the server session secret.
--
-- Additive only. Portable: TEXT ids, ISO-8601 TEXT timestamps, INTEGER counters.

CREATE TABLE IF NOT EXISTS company_nomination (
  id                      TEXT PRIMARY KEY,
  created_at              TEXT NOT NULL,
  updated_at              TEXT NOT NULL,
  nominator_name          TEXT NOT NULL,
  nominator_email         TEXT NOT NULL,
  nominator_email_digest  TEXT NOT NULL,
  company_name            TEXT NOT NULL,
  company_name_norm       TEXT NOT NULL,
  founder_email           TEXT NOT NULL,
  founder_email_digest    TEXT NOT NULL,
  note                    TEXT,
  status                  TEXT NOT NULL CHECK (status IN ('pending_confirmation','sent','queued','duplicate','suppressed','registered','cancelled','expired')),
  confirm_token_hash      TEXT NOT NULL UNIQUE,
  confirm_expires_at      TEXT NOT NULL,
  confirmed_at            TEXT,
  confirm_handoff_mode    TEXT,
  confirm_handoff_result  TEXT,
  confirm_handoff_error   TEXT,
  handoff_mode            TEXT,
  handoff_result          TEXT,
  handoff_error           TEXT,
  sent_at                 TEXT,
  resend_count            INTEGER NOT NULL DEFAULT 0,
  registered_company_id   TEXT,
  registered_company_name TEXT,
  registered_at           TEXT,
  founder_account_seen_at TEXT,
  candidate_company_id    TEXT,
  candidate_company_name  TEXT,
  cancelled_at            TEXT,
  cancelled_by            TEXT,
  cancel_reason           TEXT,
  consent_declared_at     TEXT NOT NULL,
  client_ip_key           TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_company_nomination_founder_digest   ON company_nomination (founder_email_digest);
CREATE INDEX IF NOT EXISTS idx_company_nomination_nominator_digest ON company_nomination (nominator_email_digest);
CREATE INDEX IF NOT EXISTS idx_company_nomination_status           ON company_nomination (status);
CREATE INDEX IF NOT EXISTS idx_company_nomination_created_at       ON company_nomination (created_at);
CREATE INDEX IF NOT EXISTS idx_company_nomination_ip_key           ON company_nomination (client_ip_key, created_at);

-- One row per email attempt (confirmation to nominator, founder invitation, admin resend).
CREATE TABLE IF NOT EXISTS company_nomination_send (
  id              TEXT PRIMARY KEY,
  nomination_id   TEXT NOT NULL,
  kind            TEXT NOT NULL CHECK (kind IN ('confirm','founder','resend','confirm_resend')),
  claimed_at      TEXT NOT NULL,
  finished_at     TEXT,
  handoff_mode    TEXT,
  handoff_result  TEXT NOT NULL CHECK (handoff_result IN ('in_flight','accepted','simulated','failed')),
  handoff_error   TEXT,
  actor           TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_company_nomination_send_kind_claimed ON company_nomination_send (kind, claimed_at);
CREATE INDEX IF NOT EXISTS idx_company_nomination_send_nomination   ON company_nomination_send (nomination_id, claimed_at);

-- Founder addresses that asked never to receive a nomination email again.
CREATE TABLE IF NOT EXISTS company_nomination_suppression (
  founder_email_digest TEXT PRIMARY KEY,
  created_at           TEXT NOT NULL,
  source               TEXT NOT NULL
);

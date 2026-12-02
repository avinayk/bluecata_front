-- 0316 · Pricing schedules, intake partner billing (release 26.91.0) · the weekly partner statement.
-- One row is the snapshot of one integration's week in one currency: what fell due, what is carried over,
-- what was newly taken on, what was received and written off, and the direct purchases of attributed
-- companies (information only). A week is Monday 00:00:00.000Z to the next Monday, exclusive, in UTC.
-- The row is written once by the job `partner_weekly_statement` and never rewritten: a later change to an
-- instalment does not touch a statement already made. The only change a row accepts is the review mark
-- (reviewed_at, reviewed_by, reviewed_reason), set once by an administrator. No row is ever deleted.
-- csv_text is the statement's file exactly as it was made; a download serves this text and nothing rebuilt
-- later. csv_sha256 is the SHA-256 of csv_text (UTF-8), kept so a damaged record is noticed and not served.
-- Source of truth: mspv/preflight/pricing_schedules/WN_INTERFACES.md sections 1 (N-1, N-6, N-7) and 3.
-- Mirrored byte-identical in server/db/migrations/. Additive only; every statement is idempotent
-- (CREATE ... IF NOT EXISTS, DROP TRIGGER IF EXISTS before CREATE TRIGGER). The table is STRICT.
-- Parents: partner_integration, intake_partner (0305). Amounts live inside body_json as whole minor units
-- beside the row's one currency; nothing in this table adds two currencies together.
CREATE TABLE IF NOT EXISTS partner_weekly_statement (
  id TEXT PRIMARY KEY NOT NULL,
  integration_id TEXT NOT NULL,
  intake_partner_id TEXT NOT NULL REFERENCES intake_partner(id),
  mode TEXT NOT NULL CHECK (mode IN ('test','live')),
  week_start_at TEXT NOT NULL,
  week_end_at TEXT NOT NULL,
  currency TEXT NOT NULL CHECK (length(currency)=3 AND currency=upper(currency)),
  generated_at TEXT NOT NULL,
  body_json TEXT NOT NULL CHECK (json_valid(body_json)),
  csv_text TEXT NOT NULL,
  csv_sha256 TEXT NOT NULL CHECK (length(csv_sha256)=64 AND csv_sha256 NOT GLOB '*[^0-9a-f]*'),
  reviewed_at TEXT, reviewed_by TEXT, reviewed_reason TEXT,
  UNIQUE (integration_id, week_start_at, currency),
  FOREIGN KEY (integration_id, intake_partner_id) REFERENCES partner_integration(id, intake_partner_id),
  -- A week starts on a Monday at midnight UTC and ends seven days later.
  CHECK (week_start_at GLOB '????-??-??T00:00:00.000Z' AND strftime('%w', week_start_at) = '1'),
  CHECK (week_end_at = strftime('%Y-%m-%dT%H:%M:%fZ', week_start_at, '+7 days')),
  -- A statement is made only for a week that has ended.
  CHECK (generated_at GLOB '????-??-??T??:??:??.???Z' AND generated_at >= week_end_at),
  -- The review mark is whole or absent.
  CHECK ((reviewed_at IS NULL AND reviewed_by IS NULL AND reviewed_reason IS NULL)
    OR (reviewed_at IS NOT NULL AND reviewed_at GLOB '????-??-??T??:??:??.???Z' AND reviewed_at >= generated_at
      AND reviewed_by IS NOT NULL AND length(trim(reviewed_by)) > 0
      AND reviewed_reason IS NOT NULL AND length(trim(reviewed_reason)) > 0))
) STRICT;
CREATE INDEX IF NOT EXISTS idx_partner_weekly_statement_partner ON partner_weekly_statement(intake_partner_id, week_start_at);
DROP TRIGGER IF EXISTS partner_weekly_statement_no_delete;
CREATE TRIGGER partner_weekly_statement_no_delete BEFORE DELETE ON partner_weekly_statement
BEGIN SELECT RAISE(ABORT,'PARTNER_WEEKLY_STATEMENT_NO_DELETE'); END;
-- Nothing but the three review columns may change.
DROP TRIGGER IF EXISTS partner_weekly_statement_immutable;
CREATE TRIGGER partner_weekly_statement_immutable BEFORE UPDATE ON partner_weekly_statement
WHEN NEW.id IS NOT OLD.id OR NEW.integration_id IS NOT OLD.integration_id OR NEW.intake_partner_id IS NOT OLD.intake_partner_id
  OR NEW.mode IS NOT OLD.mode OR NEW.week_start_at IS NOT OLD.week_start_at OR NEW.week_end_at IS NOT OLD.week_end_at
  OR NEW.currency IS NOT OLD.currency OR NEW.generated_at IS NOT OLD.generated_at
  OR NEW.body_json IS NOT OLD.body_json OR NEW.csv_text IS NOT OLD.csv_text OR NEW.csv_sha256 IS NOT OLD.csv_sha256
BEGIN SELECT RAISE(ABORT,'PARTNER_WEEKLY_STATEMENT_IMMUTABLE'); END;
-- The review mark is set once: not yet reviewed -> reviewed, and never changed or cleared afterwards.
DROP TRIGGER IF EXISTS partner_weekly_statement_review_once;
CREATE TRIGGER partner_weekly_statement_review_once BEFORE UPDATE ON partner_weekly_statement
WHEN OLD.reviewed_at IS NOT NULL AND (NEW.reviewed_at IS NOT OLD.reviewed_at OR NEW.reviewed_by IS NOT OLD.reviewed_by
  OR NEW.reviewed_reason IS NOT OLD.reviewed_reason)
BEGIN SELECT RAISE(ABORT,'PARTNER_WEEKLY_STATEMENT_ALREADY_REVIEWED'); END;

/**
 * WAVE S4e — pure round-money DRAFT / REFUSAL helper shared by the three
 * mounted money callers (investor InvitationDetail, investor CompanyDetail,
 * founder RoundDetail "Add manually").
 *
 * This is NOT a second authority and NOT a calculation engine. It only:
 *   • tells a caller whether a round can take a new amount at all (a recorded
 *     ISO 4217 code, read from the round — never defaulted);
 *   • turns the typed text into the exact major number the server contract
 *     accepts, refusing (never rounding) when the text cannot be represented
 *     exactly at that currency's minor-unit precision;
 *   • maps the server's fixed S4e refusal codes to fixed, privacy-safe copy;
 *   • compares the captured (company, round, invitation, amount, currency)
 *     tuple a pending request was bound to, so a delayed success is never
 *     attached to a different current tuple or an edited draft.
 *
 * The SERVER validates again against the durable round; a `true` here is a
 * draft check, not acceptance. No FX, no default currency, no rounding.
 */
import { readRoundCurrency, ROUND_CURRENCY_NOT_RECORDED_STATEMENT } from "@shared/roundCurrencyOnRecordView";
import { currencyExponent, decimalStringToMinor, toMinor, formatMinor, moneyInputRefusalMessage } from "@/lib/currency";

export const ROUND_MONEY_NO_CURRENCY_TITLE = "This round has no currency on record";
export const ROUND_MONEY_NO_CURRENCY_BODY =
  "A soft circle cannot be recorded until the round's currency is recorded. Nothing was submitted.";
export const ROUND_MONEY_AMOUNT_REQUIRED = "Enter the amount you intend to soft-circle.";

/** Reviewed local bound; matches the server gate's text length limit. */
const MAX_AMOUNT_TEXT_LENGTH = 40;
/** Digits with an optional fraction only — no sign, symbols, grouping or exponent in a typed draft. */
const DRAFT_TEXT = /^\d+(?:\.\d+)?$/;

export type RoundMoneyDraft =
  | { ok: true; currency: string; amount: number; amountMinor: number; display: string }
  | {
      ok: false;
      reason: "round_currency_not_recorded" | "amount_required" | "amount_invalid";
      title: string;
      message: string;
    };

/** Strip the display grouping the money inputs add; nothing else is touched. */
export function stripGrouping(raw: string): string {
  return (raw ?? "").replace(/,/g, "").trim();
}

/**
 * Prepare a draft against the round's RECORDED currency. Order matches the
 * server contract: no usable round currency → refuse before reading the
 * amount; blank → required; anything not exactly representable → invalid.
 */
export function prepareRoundMoneyDraft(rawAmount: string, roundCurrencyOnRecord: unknown): RoundMoneyDraft {
  const cur = readRoundCurrency(roundCurrencyOnRecord);
  if (!cur.canDenominate || !cur.currency) {
    return {
      ok: false,
      reason: "round_currency_not_recorded",
      title: ROUND_MONEY_NO_CURRENCY_TITLE,
      message: ROUND_MONEY_NO_CURRENCY_BODY,
    };
  }
  const text = stripGrouping(rawAmount);
  if (text === "") {
    return { ok: false, reason: "amount_required", title: "Amount required", message: ROUND_MONEY_AMOUNT_REQUIRED };
  }
  if (text.length > MAX_AMOUNT_TEXT_LENGTH || !DRAFT_TEXT.test(text)) {
    return {
      ok: false,
      reason: "amount_invalid",
      title: "Amount cannot be recorded exactly",
      message: moneyInputRefusalMessage(new Error("MONEY_DECIMAL_INVALID:amount"), cur.currency),
    };
  }
  let minor: number;
  try {
    minor = decimalStringToMinor(text, cur.currency);
  } catch (err) {
    return {
      ok: false,
      reason: "amount_invalid",
      title: "Amount cannot be recorded exactly",
      message: moneyInputRefusalMessage(err, cur.currency),
    };
  }
  if (!Number.isSafeInteger(minor) || minor <= 0) {
    return {
      ok: false,
      reason: "amount_invalid",
      title: "Amount cannot be recorded exactly",
      message: "Enter a positive amount that can be recorded exactly in " + cur.currency + ".",
    };
  }
  const amount = Number(text);
  // The number handed to the server must reproduce the same exact minor value
  // through the unchanged writer conversion; otherwise the text is lossy.
  if (!Number.isFinite(amount) || toMinor(amount, cur.currency) !== minor) {
    return {
      ok: false,
      reason: "amount_invalid",
      title: "Amount cannot be recorded exactly",
      message: moneyInputRefusalMessage(new Error("MONEY_DECIMAL_OUT_OF_RANGE:amount"), cur.currency),
    };
  }
  return { ok: true, currency: cur.currency, amount, amountMinor: minor, display: formatMinor(minor, cur.currency) };
}

/** Display an ACCEPTED amount in its recorded currency (never a guessed one). */
export function formatRoundMoney(amount: number, currency: string): string {
  return formatMinor(toMinor(amount, currency), currency);
}

/** The recorded-currency statement for a form label; empty string when none. */
export function roundCurrencyLabel(roundCurrencyOnRecord: unknown): { code: string | null; statement: string } {
  const cur = readRoundCurrency(roundCurrencyOnRecord);
  return cur.canDenominate && cur.currency
    ? { code: cur.currency, statement: `Amounts are recorded in ${cur.currency}. No conversion is made.` }
    : { code: null, statement: ROUND_CURRENCY_NOT_RECORDED_STATEMENT };
}

/** Minor-unit precision statement for the amount field hint. */
export function roundAmountPrecisionHint(currency: string): string {
  const exp = currencyExponent(currency);
  return exp === 0
    ? `${currency} amounts are whole numbers.`
    : `${currency} amounts may carry up to ${exp} decimal place${exp === 1 ? "" : "s"}.`;
}

/* ------------------------------------------------------------------ */
/* Server refusal copy (fixed S4e contract)                             */
/* ------------------------------------------------------------------ */

export interface RoundMoneyRefusalCopy {
  title: string;
  description: string;
  /** True when retrying cannot help (a permanent state of the record). */
  permanent: boolean;
}

/**
 * Map a server refusal `error` code (and optional body fields) to fixed copy.
 * Returns null for codes this helper does not own so the caller keeps its
 * existing handling (e.g. the transition-refusal copy, ROUND_CLOSED banner).
 */
export function describeRoundMoneyRefusal(
  code: string | null | undefined,
  body?: { recordedCurrency?: unknown; submittedCurrency?: unknown } | null,
): RoundMoneyRefusalCopy | null {
  switch (code) {
    case "round_not_found":
      return { title: "Round not on record", description: "This round is not on record. Nothing was recorded.", permanent: true };
    case "round_archived":
      return {
        title: "Round archived",
        description: "This round is archived. New soft circles cannot be recorded on it; existing records are unchanged.",
        permanent: true,
      };
    case "round_currency_not_recorded":
      return {
        title: ROUND_MONEY_NO_CURRENCY_TITLE,
        description: "This round's currency is not on record or is not usable. A new soft circle cannot be recorded until it is resolved.",
        permanent: true,
      };
    case "currency_required":
      return { title: "Currency required", description: "State the currency of the amount. No currency is assumed.", permanent: false };
    case "currency_invalid":
      return { title: "Currency not supported", description: "The currency code is not a supported active currency.", permanent: false };
    case "currency_mismatch": {
      const rec = typeof body?.recordedCurrency === "string" ? body.recordedCurrency : null;
      const sub = typeof body?.submittedCurrency === "string" ? body.submittedCurrency : null;
      return {
        title: "Currency does not match the round",
        description:
          rec && sub
            ? `This round is recorded in ${rec}; the amount was submitted in ${sub}. No conversion was made and nothing was recorded.`
            : "The submitted currency does not match the round's recorded currency. No conversion was made and nothing was recorded.",
        permanent: false,
      };
    }
    case "amount_invalid":
      return {
        title: "Amount cannot be recorded exactly",
        description: "The amount must be a positive figure that can be recorded exactly in the round's currency. Nothing was recorded.",
        permanent: false,
      };
    case "round_money_unavailable":
      return {
        title: "Round records unavailable",
        description: "The round's records could not be read reliably. Nothing was recorded. Try again later.",
        permanent: false,
      };
    case "decision_unavailable":
      return {
        title: "Decision not saved",
        description: "Your decision could not be read or saved reliably. Nothing was changed. Try again later.",
        permanent: false,
      };
    default:
      return null;
  }
}

/* ------------------------------------------------------------------ */
/* Pending-request tuple binding                                       */
/* ------------------------------------------------------------------ */

export interface RoundMoneyTuple {
  companyId: string | null;
  roundId: string;
  invitationId: string | null;
  amount: number;
  currency: string;
}

/** Exact equality on every field — a delayed success may only bind to its own tuple. */
export function sameRoundMoneyTuple(a: RoundMoneyTuple | null | undefined, b: RoundMoneyTuple | null | undefined): boolean {
  if (!a || !b) return false;
  return (
    a.companyId === b.companyId &&
    a.roundId === b.roundId &&
    a.invitationId === b.invitationId &&
    a.amount === b.amount &&
    a.currency === b.currency
  );
}

/**
 * Read the CANONICAL accepted amount/currency from a decision response. Null
 * when the response does not carry a usable pair — the caller must then not
 * sign or announce a figure it did not receive.
 */
export function acceptedMoneyFromDecisionResponse(res: unknown): { amount: number; currency: string } | null {
  const rec = (res as { record?: { amount?: unknown; currency?: unknown } } | null | undefined)?.record;
  const amount = rec?.amount;
  const currency = rec?.currency;
  if (typeof amount !== "number" || !Number.isFinite(amount) || amount <= 0) return null;
  if (typeof currency !== "string" || !/^[A-Z]{3}$/.test(currency)) return null;
  return { amount, currency };
}

/* ------------------------------------------------------------------ */
/* WAVE S4e V2 — captured submission + strict receipt validation        */
/* ------------------------------------------------------------------ */

/** Fixed copy for the money callers (no figure is ever composed from a draft). */
export const ROUND_MONEY_SUCCESS_TITLE = "Soft circle recorded";
export const ROUND_MONEY_RECEIPT_UNVERIFIED =
  "The response could not be verified. Reload the round before trying again.";
export const ROUND_MONEY_VIEW_MOVED =
  "The request was recorded. Reload its round to review the current record.";
export const ROUND_MONEY_CURRENCY_RULE =
  "New soft circles must use the round's recorded currency. No conversion is performed.";

/**
 * The exact identity a money request was bound to at submit time. Success is
 * signed with THIS record — never with what the view currently shows — and a
 * response is accepted only when its canonical figures equal these.
 */
export interface RoundMoneySubmission {
  tuple: RoundMoneyTuple;
  /** Draft display for the captured amount in the captured currency. */
  display: string;
  /** Snapshot of the round-currency-on-record view the draft was prepared from. */
  roundCurrencyOnRecord: unknown;
  /** Signer identity captured at submit (null when none was resolved then). */
  signer: { name: string; userId: string | null } | null;
  softCircleType: string | null;
}

export type RoundMoneyReceipt =
  | { ok: true; amount: number; currency: string; recordId: string | null }
  | { ok: false; reason: "receipt_unverified" };

/**
 * Raw form values committed by useLayoutEffect and captured at submission.
 * Unowned fields are null on both sides. No normalization is performed.
 * Reset/reopen increments formGeneration, including when text is retyped
 * identically. This snapshot is not request or receipt authority.
 */
export interface RoundMoneyFormSnapshot {
  amountText: string;
  currency: string | null;
  signerName: string | null;
  signerEmail: string | null;
  ack: boolean | null;
  softCircleType: string | null;
  note: string | null;
  investorName: string | null;
  formGeneration: number;
}

function sameNullableText(a: unknown, b: unknown): boolean {
  if (a === null && b === null) return true;
  if (typeof a !== "string" || typeof b !== "string") return false;
  return a === b;
}

/** Exact named-field equality; missing or malformed snapshots never match. */
export function sameRoundMoneyForm(
  a: RoundMoneyFormSnapshot | null | undefined,
  b: RoundMoneyFormSnapshot | null | undefined,
): boolean {
  if (!a || !b) return false;
  if (typeof a.amountText !== "string" || typeof b.amountText !== "string" || a.amountText !== b.amountText) return false;
  if (!Number.isSafeInteger(a.formGeneration) || !Number.isSafeInteger(b.formGeneration)
    || a.formGeneration < 0 || b.formGeneration < 0 || a.formGeneration !== b.formGeneration) return false;
  if (!sameNullableText(a.currency, b.currency)) return false;
  if (!sameNullableText(a.signerName, b.signerName)) return false;
  if (!sameNullableText(a.signerEmail, b.signerEmail)) return false;
  if (!sameNullableText(a.softCircleType, b.softCircleType)) return false;
  if (!sameNullableText(a.note, b.note)) return false;
  if (!sameNullableText(a.investorName, b.investorName)) return false;
  if (a.ack !== null && typeof a.ack !== "boolean") return false;
  if (b.ack !== null && typeof b.ack !== "boolean") return false;
  return a.ack === b.ack;
}

function isCode(v: unknown): v is string {
  return typeof v === "string" && /^[A-Z]{3}$/.test(v);
}
function isPositiveNumber(v: unknown): v is number {
  return typeof v === "number" && Number.isFinite(v) && v > 0;
}
/** Exact identity match; when the caller had no value captured (null), only an exact server value may be compared later. */
function idMatches(actual: unknown, expected: string | null): boolean {
  return expected === null ? actual === null || actual === undefined : actual === expected;
}
/**
 * Company identity in a receipt: the server MUST state a non-empty company; when
 * the captured view knew the company it must be the same one. A view that did
 * not carry a company id (null) cannot contradict the server's — it is not
 * compared, and no client-side company is invented.
 */
function companyMatches(actual: unknown, captured: string | null): boolean {
  if (typeof actual !== "string" || actual === "") return false;
  return captured === null ? true : actual === captured;
}

/**
 * Canonical PATCH receipt: `{ ok: true, record: { invitationId, roundId,
 * companyId, state: "soft_circled", amount, currency } }`. Every identity field
 * must equal the captured tuple exactly and the figures must be the ones the
 * server states; anything else → `receipt_unverified` (no success is signed).
 */
export function validateDecisionMoneyReceipt(res: unknown, sub: RoundMoneySubmission): RoundMoneyReceipt {
  const r = res as { ok?: unknown; record?: Record<string, unknown> } | null | undefined;
  const rec = r?.record;
  if (!r || r.ok !== true || !rec || typeof rec !== "object") return { ok: false, reason: "receipt_unverified" };
  if (rec.state !== "soft_circled") return { ok: false, reason: "receipt_unverified" };
  if (rec.invitationId !== sub.tuple.invitationId || rec.roundId !== sub.tuple.roundId) return { ok: false, reason: "receipt_unverified" };
  if (!companyMatches(rec.companyId, sub.tuple.companyId)) return { ok: false, reason: "receipt_unverified" };
  if (!isPositiveNumber(rec.amount) || !isCode(rec.currency)) return { ok: false, reason: "receipt_unverified" };
  if (rec.amount !== sub.tuple.amount || rec.currency !== sub.tuple.currency) return { ok: false, reason: "receipt_unverified" };
  return { ok: true, amount: rec.amount, currency: rec.currency, recordId: typeof rec.invitationId === "string" ? rec.invitationId : null };
}

/**
 * Shortcut receipt (`POST /api/investor/invitations/:id/soft-circle`):
 * `{ ok: true, invitationId, action: "soft_circle", state, amount, currency, softCircleType }`.
 */
export function validateShortcutReceipt(res: unknown, sub: RoundMoneySubmission): RoundMoneyReceipt {
  const r = res as Record<string, unknown> | null | undefined;
  if (!r || r.ok !== true || r.action !== "soft_circle") return { ok: false, reason: "receipt_unverified" };
  if (r.invitationId !== sub.tuple.invitationId) return { ok: false, reason: "receipt_unverified" };
  if (r.state !== "soft_circled") return { ok: false, reason: "receipt_unverified" };
  if (!isPositiveNumber(r.amount) || !isCode(r.currency)) return { ok: false, reason: "receipt_unverified" };
  if (r.amount !== sub.tuple.amount || r.currency !== sub.tuple.currency) return { ok: false, reason: "receipt_unverified" };
  return { ok: true, amount: r.amount, currency: r.currency, recordId: typeof r.invitationId === "string" ? r.invitationId : null };
}

/**
 * Direct route receipt (`POST /api/rounds/:id/soft-circle`):
 * `{ ok: true, softCircle: { id, roundId, companyId, invitationId, amount, currency, status } }`.
 * expectedStatus comes from the caller's request, never the response.
 * The founder request omits status, so the route records "intent".
 */
export function validateDirectSoftCircleReceipt(res: unknown, sub: RoundMoneySubmission, expectedStatus: string): RoundMoneyReceipt {
  if (typeof expectedStatus !== "string" || expectedStatus === "") return { ok: false, reason: "receipt_unverified" };
  const r = res as { ok?: unknown; softCircle?: Record<string, unknown> } | null | undefined;
  const sc = r?.softCircle;
  if (!r || r.ok !== true || !sc || typeof sc !== "object") return { ok: false, reason: "receipt_unverified" };
  if (typeof sc.id !== "string" || sc.id === "") return { ok: false, reason: "receipt_unverified" };
  if (sc.status !== expectedStatus) return { ok: false, reason: "receipt_unverified" };
  if (sc.roundId !== sub.tuple.roundId) return { ok: false, reason: "receipt_unverified" };
  if (!companyMatches(sc.companyId, sub.tuple.companyId)) return { ok: false, reason: "receipt_unverified" };
  if (!idMatches(sc.invitationId, sub.tuple.invitationId)) return { ok: false, reason: "receipt_unverified" };
  if (!isPositiveNumber(sc.amount) || !isCode(sc.currency)) return { ok: false, reason: "receipt_unverified" };
  if (sc.amount !== sub.tuple.amount || sc.currency !== sub.tuple.currency) return { ok: false, reason: "receipt_unverified" };
  return { ok: true, amount: sc.amount, currency: sc.currency, recordId: sc.id };
}

/**
 * Secondary outcomes reported by the server after a committed write. A
 * `"failed"` publication/attribution is stated as NOT CONFIRMED — never as
 * done, never as "not saved" (the primary record stands).
 */
export function describeSecondaryOutcomes(secondary: unknown): string | null {
  const s = secondary as Record<string, unknown> | null | undefined;
  if (!s || typeof s !== "object") return null;
  const notConfirmed: string[] = [];
  if (s.bookPublication === "failed") notConfirmed.push("book publication");
  if (s.sourceAttribution === "failed") notConfirmed.push("source attribution");
  if (s.kvMirror === "failed") notConfirmed.push("secondary mirror");
  if (!notConfirmed.length) return null;
  return `Recorded. Not confirmed: ${notConfirmed.join(", ")}.`;
}

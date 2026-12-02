/**
 * Intake partner billing · the weekly partner statement: the JSON the admin list reads and the calls it makes
 * (`GET .../statements`, `GET .../statements/:id.csv`, `POST .../statements/:id/reviewed`).
 *
 * A statement is one integration, one week and one currency. Every amount is a whole number of minor units
 * beside its currency, exactly as the server computed it; nothing here adds amounts together, converts one, or
 * supplies a currency the server did not send.
 */
import { apiRequest } from "@/lib/queryClient";
import { asList, PATHS, send, type ListOf } from "./api";

/** The four totals of a statement, each in the statement's own currency. */
export interface StatementTotals {
  dueThisWeekMinor: number;
  carriedOverPendingMinor: number;
  carriedOverInvoicedMinor: number;
  receivedMinor: number;
}

/** How many lines each part of the statement has. */
export interface StatementCounts {
  dueThisWeek: number;
  carriedOverPending: number;
  carriedOverInvoiced: number;
  acceptedSponsorships: number;
  paymentsRecorded: number;
  writeOffsRecorded: number;
  directPurchases: number;
}

/** One statement as the list answers it. */
export interface StatementListItem {
  id: string;
  /** `live` or `test`. A test statement is a rehearsal, not a bill. */
  mode: string;
  /** Monday 00:00 UTC, the first instant of the week. */
  weekStartAt: string;
  /** The Monday after: the first instant that is not in the week. */
  weekEndAt: string;
  currency: string;
  generatedAt: string;
  reviewedAt: string | null;
  reviewedBy: string | null;
  /** The reviewing administrator's reason, shown beside the review mark; absent on an answer from an older build. */
  reviewedReason?: string | null;
  totals: Partial<StatementTotals> | null;
  counts: Partial<StatementCounts> | null;
}

export const statementPaths = {
  list: (integrationId: string) => `${PATHS.integration(integrationId)}/statements`,
  csv: (integrationId: string, statementId: string) => `${PATHS.integration(integrationId)}/statements/${encodeURIComponent(statementId)}.csv`,
  reviewed: (integrationId: string, statementId: string) => `${PATHS.integration(integrationId)}/statements/${encodeURIComponent(statementId)}/reviewed`,
} as const;

/**
 * The list answer, or null when it does not have the list's shape or any of its statements has no id, week
 * or currency. Null is shown as an error, never as an empty list and never as a row with a guessed currency.
 */
export function asStatementList(data: unknown): ListOf<StatementListItem> | null {
  const list = asList<StatementListItem>(data);
  if (!list) return null;
  for (const item of list.items) {
    if (!item || typeof item !== "object") return null;
    if (typeof item.id !== "string" || item.id === "") return null;
    if (typeof item.currency !== "string" || item.currency === "") return null;
    if (typeof item.weekStartAt !== "string" || typeof item.weekEndAt !== "string") return null;
  }
  return list;
}

const DAY_MS = 86_400_000;

/**
 * The first and last day of the statement's week as calendar dates in UTC (`2026-08-03`, `2026-08-09`). The
 * week is defined in UTC, so its days are shown in UTC too: a reader west of Greenwich would otherwise see a
 * week that starts on a Sunday evening. Null when either instant cannot be read.
 */
export function statementWeekDays(item: Pick<StatementListItem, "weekStartAt" | "weekEndAt">): { from: string; to: string } | null {
  const start = Date.parse(item.weekStartAt);
  const end = Date.parse(item.weekEndAt);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return null;
  return { from: new Date(start).toISOString().slice(0, 10), to: new Date(end - DAY_MS).toISOString().slice(0, 10) };
}

/** True when nothing fell due and nothing was received in the week; false when either happened, or when the server did not say. */
export function isEmptyWeek(item: Pick<StatementListItem, "counts">): boolean {
  return item.counts?.dueThisWeek === 0 && item.counts?.paymentsRecorded === 0;
}

const SAFE_FILE_NAME = /^[A-Za-z0-9._-]{1,120}\.csv$/;

/** The file name the server gave in `Content-Disposition`, when it is a plain `.csv` name; otherwise null. */
function fileNameOf(res: Response): string | null {
  const header = res.headers?.get?.("content-disposition") ?? "";
  const found = /filename="([^"]+)"/.exec(header);
  return found && SAFE_FILE_NAME.test(found[1]) ? found[1] : null;
}

/** The name a statement's file is saved under when the server's own name cannot be read: the week and the currency. */
export function statementFileName(item: Pick<StatementListItem, "id" | "weekStartAt" | "weekEndAt" | "currency">): string {
  const week = statementWeekDays(item);
  const name = week ? `statement-${week.from}-${item.currency}.csv` : `statement-${item.id}.csv`;
  return SAFE_FILE_NAME.test(name) ? name : "statement.csv";
}

/**
 * Fetch one statement's file with the session, as every admin read is fetched, and hand it to the browser as
 * it arrived. No line of the file is built or changed here.
 */
export async function downloadStatementCsv(integrationId: string, item: StatementListItem): Promise<void> {
  const res = await apiRequest("GET", statementPaths.csv(integrationId, item.id));
  const href = URL.createObjectURL(await res.blob());
  const a = document.createElement("a");
  a.href = href;
  a.download = fileNameOf(res) ?? statementFileName(item);
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(href);
}

/** Record that an administrator read the statement. The body is the reason and nothing else; no amount is sent or changed. */
export async function markStatementReviewed(integrationId: string, statementId: string, reason: string): Promise<void> {
  await send("POST", statementPaths.reviewed(integrationId, statementId), { reason });
}

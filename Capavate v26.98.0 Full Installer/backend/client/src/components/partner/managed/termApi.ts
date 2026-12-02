/**
 * MSPV Wave 2 · G5 · W2-09 · the term view the partner routes return, and the
 * one query that the header line and the Term section share, so a change made
 * in the section refreshes the header.
 */
import { useQuery } from "@tanstack/react-query";
import { managedJson } from "./managedApi";
import { ReadShapeError, expectArray, expectNumberOrNull, expectRecord, fieldBoolean, fieldNumber, fieldOneOf, fieldOptionalString, fieldString, fieldStringOrNull } from "./readShape";

export type TermStateKey = "not_started" | "running" | "extension_window" | "extended" | "ended";
export type AdminDecisionKey = "renew" | "in_house" | "handover";

export interface TermViewJson {
  spvId: string;
  state: TermStateKey;
  openEnded: boolean;
  notEntered: boolean;
  optionKey: string | null;
  termStart: string | null;
  termEnd: string | null;
  originalTermEnd: string | null;
  extensionWindowOpensOn: string | null;
  extensionsAllowed: number;
  extensionsExercised: number;
  extensionMonths: number;
  windDownStarted: boolean;
  guidanceKey: string;
}

export interface AdminCycleJson {
  cycle: number;
  startsOn: string;
  endsOn: string;
  months: number;
  offsets: number[];
  source: string;
  defaultPendingDeclaration: boolean;
  declarationCount: number;
  decision: AdminDecisionKey | null;
  decisionRecordedOn: string | null;
  notices: Array<{ offsetDays: number; dueOn: string; superseded: boolean; milestoneId: string }>;
  /** Every notice offset with its stored state; a send time is present only for a notice the gate recorded as sent. */
  noticeSchedule: Array<{ offsetDays: number; dueOn: string; state: NoticeStateKey; sentAt: string | null }>;
  ended: boolean;
}

export type NoticeStateKey = "scheduled" | "due_unsent" | "superseded" | "sent" | "held";

export interface TermExtensionJson { canExtend: boolean; reasonCode: string | null; reasonGuidanceKey: string | null }

export interface TermOpenItemJson { kind: string; label: string; guidanceKey: string; dueAt?: string }
export interface TermMilestoneJson { id: string; seq: number; kind: string; cycle: number; effectiveAt: string; reason: string; actor: string; evidenceDocumentInstanceId: string | null }

export interface TermResponse {
  ok: boolean;
  term: TermViewJson;
  /** Whether an extension may be recorded now, with the refusal reason when not. */
  extension: TermExtensionJson;
  administrationCycles: AdminCycleJson[];
  /** The cycle the server acts on now; a renewal created early is the next cycle until its start date. */
  currentCycle: number | null;
  nextCycle: number | null;
  openItems: TermOpenItemJson[];
  milestones: TermMilestoneJson[];
}

export const termQueryKey = (spvId: string) => ["/api/partner/me/spv", spvId, "term"];

const NOTICE_STATES: ReadonlyArray<NoticeStateKey> = ["scheduled", "due_unsent", "superseded", "sent", "held"];
const DECISIONS_KNOWN: ReadonlyArray<AdminDecisionKey> = ["renew", "in_house", "handover"];

/**
 * Checks every part of the term response the sections show or act on, down to each row of each list: a text or
 * number the screen prints must be that type, a value the screen branches on must be one it knows. Anything else
 * is an unreadable payload and goes to the unavailable state.
 */
export function readTermResponse(raw: unknown): TermResponse {
  const W = "term";
  const r = expectRecord(raw, W);
  if (r.ok !== true) throw new ReadShapeError(W);
  const term = expectRecord(r.term, W);
  fieldString(term, "state", W);
  fieldString(term, "guidanceKey", W);
  fieldBoolean(term, "notEntered", W);
  fieldBoolean(term, "openEnded", W);
  fieldStringOrNull(term, "optionKey", W);
  for (const key of ["termStart", "termEnd", "extensionWindowOpensOn"]) fieldStringOrNull(term, key, W);
  for (const key of ["extensionsExercised", "extensionsAllowed"]) fieldNumber(term, key, W);
  const extension = expectRecord(r.extension, W);
  fieldBoolean(extension, "canExtend", W);
  fieldStringOrNull(extension, "reasonCode", W);
  fieldStringOrNull(extension, "reasonGuidanceKey", W);
  const cycles = expectArray(r.administrationCycles, W).map((c) => {
    const cycle = expectRecord(c, W);
    fieldNumber(cycle, "cycle", W);
    fieldNumber(cycle, "months", W);
    fieldBoolean(cycle, "ended", W);
    fieldBoolean(cycle, "defaultPendingDeclaration", W);
    fieldString(cycle, "startsOn", W);
    fieldString(cycle, "endsOn", W);
    if (cycle.decision !== null) fieldOneOf(cycle, "decision", DECISIONS_KNOWN, W);
    fieldStringOrNull(cycle, "decisionRecordedOn", W);
    for (const offset of expectArray(cycle.offsets, W)) if (typeof offset !== "number" || !Number.isFinite(offset)) throw new ReadShapeError(W);
    for (const n of expectArray(cycle.notices, W)) {
      const notice = expectRecord(n, W);
      fieldNumber(notice, "offsetDays", W);
      fieldString(notice, "dueOn", W);
      fieldString(notice, "milestoneId", W);
      fieldBoolean(notice, "superseded", W);
    }
    for (const n of expectArray(cycle.noticeSchedule, W)) {
      const row = expectRecord(n, W);
      fieldNumber(row, "offsetDays", W);
      fieldString(row, "dueOn", W);
      fieldOneOf(row, "state", NOTICE_STATES, W);
      fieldStringOrNull(row, "sentAt", W);
    }
    return c as AdminCycleJson;
  });
  const currentCycle = expectNumberOrNull(r.currentCycle, W);
  const nextCycle = expectNumberOrNull(r.nextCycle, W);
  // A cycle number the list does not contain is not guessed at.
  for (const named of [currentCycle, nextCycle]) {
    if (named !== null && !cycles.some((c) => c.cycle === named)) throw new ReadShapeError(W);
  }
  const openItems = expectArray(r.openItems, W).map((i) => {
    const item = expectRecord(i, W);
    fieldString(item, "kind", W);
    fieldString(item, "guidanceKey", W);
    fieldOptionalString(item, "dueAt", W);
    return i as TermOpenItemJson;
  });
  const milestones = expectArray(r.milestones, W).map((m) => {
    const milestone = expectRecord(m, W);
    for (const key of ["id", "kind", "effectiveAt", "reason"]) fieldString(milestone, key, W);
    fieldNumber(milestone, "cycle", W);
    return m as TermMilestoneJson;
  });
  return {
    ok: true, term: term as unknown as TermViewJson, extension: extension as unknown as TermExtensionJson, administrationCycles: cycles,
    currentCycle, nextCycle, openItems, milestones,
  };
}

export function useTermResponse(spvId: string) {
  return useQuery<TermResponse>({
    queryKey: termQueryKey(spvId),
    queryFn: async () => readTermResponse(await managedJson<unknown>("GET", `/api/partner/me/spv/${spvId}/term`)),
    retry: false,
  });
}

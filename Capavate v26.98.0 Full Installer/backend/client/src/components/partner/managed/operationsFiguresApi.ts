/**
 * MSPV Wave 3 · G5 · W3-08 · the operations view the partner route returns (task time, budget, settings) and its
 * shape check. A section the server could not read stays a section that says so; nothing is turned into a zero.
 */
import { useQuery } from "@tanstack/react-query";
import { managedJson } from "./managedApi";
import { ReadShapeError, expectArray, expectRecord, fieldNumber, fieldOneOf, fieldString, fieldStringArray, fieldStringOrNull } from "./readShape";

export interface OperationsSettingsJson { hourlyCostMinor: number | null; currency: string | null; hoursBudget: number | null; updatedAt: string; updatedBy: string }
export interface TaskTimeJson {
  state: "measured" | "none_recorded" | "not_instrumented";
  measuredMs: number;
  byTask: Array<{ task: string; count: number; failed: number; totalMs: number }>;
  instrumentedJobs: string[];
  notInstrumentedJobs: string[];
}
export interface BudgetJson {
  state: "not_set" | "within" | "exceeded";
  hoursBudget: number | null;
  manualMinutes: number;
  measuredMinutes: number;
  usedHours: number;
  cost: { amountMinor: number; currency: string } | null;
}
export interface OperationsViewJson { spvId: string; settings: OperationsSettingsJson | null; taskTime: TaskTimeJson; budget: BudgetJson }
export type OperationsSectionJson = { state: "available"; value: OperationsViewJson } | { state: "unavailable"; reason: string };

const W = "operations";

function numberOrNull(rec: Record<string, unknown>, key: string): number | null {
  return rec[key] === null ? null : fieldNumber(rec, key, W);
}

export function readOperations(raw: unknown): OperationsSectionJson {
  const top = expectRecord(raw, W);
  if (top.ok !== true) throw new ReadShapeError(W);
  const section = expectRecord(top.operations, W);
  const state = fieldOneOf(section, "state", ["available", "unavailable"] as const, W);
  if (state === "unavailable") return { state, reason: fieldString(section, "reason", W) };
  const v = expectRecord(section.value, W);
  fieldString(v, "spvId", W);
  const settingsRaw = v.settings;
  let settings: OperationsSettingsJson | null = null;
  if (settingsRaw !== null) {
    const s = expectRecord(settingsRaw, W);
    settings = { hourlyCostMinor: numberOrNull(s, "hourlyCostMinor"), currency: fieldStringOrNull(s, "currency", W), hoursBudget: numberOrNull(s, "hoursBudget"), updatedAt: fieldString(s, "updatedAt", W), updatedBy: fieldString(s, "updatedBy", W) };
  }
  const t = expectRecord(v.taskTime, W);
  const taskTime: TaskTimeJson = {
    state: fieldOneOf(t, "state", ["measured", "none_recorded", "not_instrumented"] as const, W),
    measuredMs: fieldNumber(t, "measuredMs", W),
    byTask: expectArray(t.byTask, W).map((x) => {
      const r = expectRecord(x, W);
      return { task: fieldString(r, "task", W), count: fieldNumber(r, "count", W), failed: fieldNumber(r, "failed", W), totalMs: fieldNumber(r, "totalMs", W) };
    }),
    instrumentedJobs: fieldStringArray(t, "instrumentedJobs", W),
    notInstrumentedJobs: fieldStringArray(t, "notInstrumentedJobs", W),
  };
  const b = expectRecord(v.budget, W);
  let cost: BudgetJson["cost"] = null;
  if (b.cost !== null) {
    const c = expectRecord(b.cost, W);
    cost = { amountMinor: fieldNumber(c, "amountMinor", W), currency: fieldString(c, "currency", W) };
  }
  const budget: BudgetJson = {
    state: fieldOneOf(b, "state", ["not_set", "within", "exceeded"] as const, W),
    hoursBudget: numberOrNull(b, "hoursBudget"),
    manualMinutes: fieldNumber(b, "manualMinutes", W),
    measuredMinutes: fieldNumber(b, "measuredMinutes", W),
    usedHours: fieldNumber(b, "usedHours", W),
    cost,
  };
  return { state: "available", value: { spvId: fieldString(v, "spvId", W), settings, taskTime, budget } };
}

export const operationsQueryKey = (spvId: string) => ["/api/partner/me/spv", spvId, "operations"] as const;

export function useOperations(spvId: string) {
  return useQuery<OperationsSectionJson>({
    queryKey: operationsQueryKey(spvId),
    retry: false,
    queryFn: async () => readOperations(await managedJson<unknown>("GET", `/api/partner/me/spv/${spvId}/operations`)),
  });
}

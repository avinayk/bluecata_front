/**
 * MSPV Wave 5 · GC (LD-W5-12) — the ONE read of a vehicle's closing state
 * (`GET /api/partner/me/spv/:spvId/closing`), shared by the Closing panel, the
 * readiness badge on the Administration rail and the vehicle header strip, so
 * all three answer from the same cache entry and "Re-check now" (which
 * invalidates this key) refreshes all of them together.
 */
import { useQuery } from "@tanstack/react-query";
import { managedJson } from "./managedApi";

export const closingQueryKey = (spvId: string) => ["/api/partner/me/spv", spvId, "closing"];

export type ClosingItemState = "satisfied" | "blocked" | "not_applicable";

/** The shape the readers below rely on; anything else is treated as no answer. */
export interface ClosingEvaluationShape {
  ready: boolean;
  items: Array<{ key: string; state: ClosingItemState }>;
}

export function useClosingRead<T>(spvId: string, opts: { enabled?: boolean } = {}) {
  return useQuery<T>({
    queryKey: closingQueryKey(spvId),
    queryFn: () => managedJson<T>("GET", `/api/partner/me/spv/${spvId}/closing`),
    enabled: opts.enabled ?? true,
  });
}

/** The evaluation of a closing read, or null for a body of any other shape. */
export function closingEvaluationOf(data: unknown): ClosingEvaluationShape | null {
  const ev = (data as { evaluation?: unknown } | null | undefined)?.evaluation as { ready?: unknown; items?: unknown } | undefined;
  if (!ev || typeof ev !== "object" || typeof ev.ready !== "boolean" || !Array.isArray(ev.items)) return null;
  const items = ev.items as Array<{ key?: unknown; state?: unknown }>;
  if (!items.every((i) => i && typeof i.key === "string" && (i.state === "satisfied" || i.state === "blocked" || i.state === "not_applicable"))) return null;
  return { ready: ev.ready, items: items as ClosingEvaluationShape["items"] };
}

/** Satisfied of applicable, and not applicable; a state other than satisfied is never counted as satisfied. */
export function closingProgress(ev: ClosingEvaluationShape): { satisfied: number; applicable: number; notApplicable: number; blocked: number } {
  const notApplicable = ev.items.filter((i) => i.state === "not_applicable").length;
  const satisfied = ev.items.filter((i) => i.state === "satisfied").length;
  const blocked = ev.items.filter((i) => i.state === "blocked").length;
  return { satisfied, applicable: ev.items.length - notApplicable, notApplicable, blocked };
}

/**
 * MSPV Wave 0 · W0-08 (LD-38) · the client reader for guidance records.
 *
 *   useGuidance(keys, opts?) makes one batched GET /api/guidance?keys=… per
 *   mount and returns { status, records, missing }.
 *   <GuidanceText k vars /> renders one record's body as text, with plain
 *   {name} substitution.
 *
 * Wording is never taken from a source constant at render time: when the read
 * fails or a key has no approved record, the one guidance.unavailable literal is
 * shown instead. Bodies are rendered as text, never as HTML.
 *
 * Wave 6 (G-01 part 2): a structural label (a page title, a heading, a button,
 * a link, an operational warning) may pass `fallback`, which is the seeded
 * wording of that same record, so the control keeps its name while no approved
 * record can be read (while loading, when the read fails or when the key has no
 * approved record). An approved record always wins. Help text never passes a
 * fallback and keeps the unavailable literal.
 */
import { createElement, Fragment, type ReactElement } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiRequest } from "./queryClient";
import { GUIDANCE_UNAVAILABLE_TEXT, interpolateGuidance, type SessionAudience } from "@shared/guidanceKeys";

export interface GuidanceRecordView {
  body: string;
  title: string | null;
  why: string | null;
  example: string | null;
  ruleReference: string | null;
  glossaryKeys: string[] | null;
  version: number;
}

export interface GuidanceOptions {
  jurisdiction?: string;
  language?: string;
  audience?: SessionAudience;
}

export interface GuidanceResult {
  status: "loading" | "ready" | "unavailable";
  records: Record<string, GuidanceRecordView>;
  missing: string[];
}

/** Shown wherever guidance cannot be read (defined once in shared/guidanceKeys.ts). */
export { GUIDANCE_UNAVAILABLE_TEXT };

export const interpolate = interpolateGuidance;

interface GuidanceResponse {
  ok: boolean;
  records: Record<string, GuidanceRecordView>;
  missing: string[];
}

export function useGuidance(keys: readonly string[], opts: GuidanceOptions = {}): GuidanceResult {
  const sortedKeys = Array.from(new Set(keys)).sort();
  const jurisdiction = opts.jurisdiction ?? null;
  const language = opts.language ?? null;
  const audience = opts.audience ?? null;
  const q = useQuery<GuidanceResponse>({
    queryKey: ["/api/guidance", sortedKeys, jurisdiction, language, audience],
    enabled: sortedKeys.length > 0,
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const params = new URLSearchParams({ keys: sortedKeys.join(",") });
      if (jurisdiction) params.set("jurisdiction", jurisdiction);
      if (language) params.set("language", language);
      if (audience) params.set("audience", audience);
      const res = await apiRequest("GET", `/api/guidance?${params.toString()}`);
      return (await res.json()) as GuidanceResponse;
    },
  });
  if (sortedKeys.length === 0) return { status: "ready", records: {}, missing: [] };
  if (q.isPending) return { status: "loading", records: {}, missing: [] };
  if (q.isError || !q.data || q.data.ok !== true) return { status: "unavailable", records: {}, missing: sortedKeys };
  return { status: "ready", records: q.data.records ?? {}, missing: q.data.missing ?? [] };
}

/**
 * One record's body as a plain string, for places that need text rather than
 * an element (for example a page description): empty while loading, the
 * unavailable literal when the record cannot be read. A structural label passes
 * `fallback` (its seeded wording), shown instead of both while no record is read.
 */
export function guidanceBody(g: GuidanceResult, key: string, fallback?: string): string {
  if (g.status === "loading") return fallback ?? "";
  const record = g.records[key];
  return record ? record.body : fallback ?? GUIDANCE_UNAVAILABLE_TEXT;
}

/** One record's title as a plain string (its body when the record has no title); the same loading and unavailable
 *  behaviour as `guidanceBody`. MSPV Wave 3: the founder's consent card names a vehicle's vote mode by its title. */
export function guidanceTitle(g: GuidanceResult, key: string, fallback?: string): string {
  if (g.status === "loading") return fallback ?? "";
  const record = g.records[key];
  return record ? (record.title ?? record.body) : fallback ?? GUIDANCE_UNAVAILABLE_TEXT;
}

export interface GuidanceTextProps extends GuidanceOptions {
  k: string;
  vars?: Readonly<Record<string, string | number>>;
  /** Seeded wording for a structural label; shown while loading and when no record can be read. */
  fallback?: string;
}

/** One record's body as text. Nothing is shown while loading, unless a structural fallback is passed. */
export function GuidanceText({ k, vars, fallback, ...opts }: GuidanceTextProps): ReactElement | null {
  const g = useGuidance([k], opts);
  if (g.status === "loading") return fallback === undefined ? null : createElement(Fragment, null, interpolateGuidance(fallback, vars));
  const record = g.records[k];
  return createElement(
    Fragment,
    null,
    record ? interpolateGuidance(record.body, vars) : fallback === undefined ? GUIDANCE_UNAVAILABLE_TEXT : interpolateGuidance(fallback, vars),
  );
}

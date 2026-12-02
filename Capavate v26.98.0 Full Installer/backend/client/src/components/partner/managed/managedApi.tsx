/**
 * MSPV Wave 1 · G5 · shared pieces of the managed administration panels and
 * pages: a JSON request helper that keeps the server error code, and the
 * components that turn a code into the sentence of its guidance record.
 */
import type { ReactElement } from "react";
import { ApiError, apiRequest } from "@/lib/queryClient";
import { GUIDANCE_UNAVAILABLE_TEXT, interpolate, useGuidance } from "@/lib/guidance";
import { formatMinor } from "@/lib/currency";

export async function managedJson<T>(method: "GET" | "POST", url: string, body?: unknown): Promise<T> {
  const res = await apiRequest(method, url, body);
  return (await res.json()) as T;
}

/** The guidance key of the sentence for a server error code. */
export function errorGuidanceKey(code: string | null | undefined): string {
  return code ? `managed_error.${code.toLowerCase()}` : "managed_error.generic";
}

/** The sentence for an error from a request, from its guidance record. */
export function ManagedErrorText({ error }: { error: unknown }): ReactElement | null {
  const code = error instanceof ApiError ? error.code : null;
  const key = errorGuidanceKey(code);
  const g = useGuidance([key, "managed_error.generic"]);
  if (!error || g.status === "loading") return null;
  const record = g.records[key] ?? g.records["managed_error.generic"];
  return (
    <p role="alert" className="text-sm" style={{ color: "var(--cv-color-red, #9b1c1c)" }} data-testid="managed-error">
      {record ? record.body : GUIDANCE_UNAVAILABLE_TEXT}
    </p>
  );
}

/** One guidance record as a title line and a body paragraph. */
export function GuidanceBlock({ k, vars, testId }: { k: string; vars?: Record<string, string | number>; testId?: string }): ReactElement | null {
  const g = useGuidance([k]);
  if (g.status === "loading") return null;
  const r = g.records[k];
  return (
    <div data-testid={testId}>
      {r?.title ? <p className="text-sm font-semibold">{r.title}</p> : null}
      <p className="text-sm">{r ? interpolate(r.body, vars) : GUIDANCE_UNAVAILABLE_TEXT}</p>
      {r?.why ? <p className="mt-1 text-xs opacity-80">{r.why}</p> : null}
    </div>
  );
}

/** A record's title as a label; the key name is never shown in its place. */
export function GuidanceTitle({ k }: { k: string }): ReactElement | null {
  const g = useGuidance([k]);
  if (g.status === "loading") return null;
  const r = g.records[k];
  return <>{r ? r.title ?? r.body : GUIDANCE_UNAVAILABLE_TEXT}</>;
}

export function money(minor: number, currency: string): string {
  return formatMinor(minor, currency, { currencyDisplay: "code" });
}

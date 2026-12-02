/**
 * MSPV Wave 2 · G5 · W2-09 · a refusal from the term routes as the sentence of
 * the guidance record the server names in the response; any other error falls
 * back to the shared managed error sentence.
 */
import type { ReactElement } from "react";
import { ApiError } from "@/lib/queryClient";
import { GuidanceText } from "@/lib/guidance";
import { ManagedErrorText } from "./managedApi";

export function refusalGuidanceKey(error: unknown): string | null {
  if (!(error instanceof ApiError)) return null;
  const p = error.payload as { guidanceKey?: unknown } | null;
  return p && typeof p.guidanceKey === "string" ? p.guidanceKey : null;
}

export default function TermErrorText({ error }: { error: unknown }): ReactElement | null {
  if (!error) return null;
  const key = refusalGuidanceKey(error);
  if (!key) return <ManagedErrorText error={error} />;
  return <p role="alert" className="text-sm" style={{ color: "var(--cv-color-red, #9b1c1c)" }} data-testid="term-refusal"><GuidanceText k={key} audience="partner" /></p>;
}

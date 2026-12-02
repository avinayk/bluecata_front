/**
 * MSPV Wave 3 · G5 · W3-08 · a refusal from the operations routes shown as the sentence of the guidance record the
 * response names. A refusal that names no record (the access guards answer with the error code only) falls back to
 * the shared managed error sentence. The audience is passed in because the console pages are for administrators and
 * the Operations panel sections are for partners.
 */
import type { ReactElement } from "react";
import { GuidanceText } from "@/lib/guidance";
import { ManagedErrorText } from "./managedApi";
import { refusalGuidanceKey } from "./TermErrorText";

export default function OperationsRefusal({ error, audience, testId }: { error: unknown; audience: "admin" | "partner"; testId?: string }): ReactElement | null {
  if (!error) return null;
  const key = refusalGuidanceKey(error);
  if (!key) return <ManagedErrorText error={error} />;
  return (
    <p role="alert" className="text-sm" style={{ color: "var(--cv-color-red, #9b1c1c)" }} data-testid={testId ?? "operations-refusal"}>
      <GuidanceText k={key} audience={audience} />
    </p>
  );
}

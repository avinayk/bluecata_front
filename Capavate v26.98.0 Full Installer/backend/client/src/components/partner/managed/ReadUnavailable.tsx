/**
 * MSPV Wave 2 · G5 · a failed read shown as the shared unavailable sentence
 * (the managed error guidance record for the error, else managed_error.generic)
 * with a control to read again. Nothing stale and nothing blank is shown in
 * its place.
 */
import type { ReactElement } from "react";
import { Button } from "@/components/ui/button";
import { ManagedErrorText } from "./managedApi";

export default function ReadUnavailable({ error, onRetry, testId }: { error: unknown; onRetry: () => void; testId?: string }): ReactElement {
  return (
    <div className="space-y-2" data-testid={testId ?? "read-unavailable"}>
      <ManagedErrorText error={error ?? new Error("read failed")} />
      <Button type="button" size="sm" variant="outline" onClick={onRetry} data-testid="read-retry">Try again</Button>
    </div>
  );
}

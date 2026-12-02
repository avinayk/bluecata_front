/**
 * MSPV Wave 3 · G3 · the one way the vote, consent and look-through screens state a refusal: the server's refusal carries the key
 * of the guidance record that explains it; a failure with no key (the server could not answer) is stated by the shared
 * failure sentence. Nothing here shows a status code or a machine name.
 */
import { ApiError } from "@/lib/queryClient";
import { GuidanceText } from "@/lib/guidance";
import { describeFailure } from "@/lib/failureMessage";
import type { SessionAudience } from "@shared/guidanceKeys";

export function refusalGuidanceKey(e: unknown): string | null {
  if (e instanceof ApiError && e.payload && typeof e.payload === "object") {
    const key = (e.payload as { guidanceKey?: unknown }).guidanceKey;
    return typeof key === "string" && key ? key : null;
  }
  return null;
}

export function RefusalNote({ error, audience, testid }: { error: unknown; audience: SessionAudience; testid: string }) {
  if (!error) return null;
  const key = refusalGuidanceKey(error);
  return (
    <p role="alert" className="text-xs mt-2" style={{ color: "#8a5a06" }} data-testid={testid}>
      {key ? <GuidanceText k={key} audience={audience} /> : describeFailure(error, "write")}
    </p>
  );
}

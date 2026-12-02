/**
 * MSPV Wave 5 · GC (LD-W5-14) — an empty state for a list that has nothing in
 * it yet: an adapter over the shipped `EmptyState`, with its headline, reason
 * and action as literals (structural text is never guidance, v2.8), and a test
 * id of its own so the shared `empty-state` id stays the inner card's.
 */
import { EmptyState } from "@/components/EmptyState";

export interface GuidanceEmptyStateProps {
  headline: string;
  reason: string;
  action?: { label: string; onClick: () => void; testId?: string };
  testId: string;
}

export function GuidanceEmptyState({ headline, reason, action, testId }: GuidanceEmptyStateProps) {
  return (
    <div className="mt-2" data-testid={testId}>
      <EmptyState title={headline} description={reason} primaryAction={action} density="compact" />
    </div>
  );
}

export default GuidanceEmptyState;

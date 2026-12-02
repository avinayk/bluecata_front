/* CP2775 ID-01 — the ONE place a partner page renders while its identity
   bootstrap (`/api/partner/me`) is unresolved. Loading → nothing (as before).
   Definitive 401/403 → nothing (the hook redirects). Any other failure
   (5xx, 429, network) → a retryable "unavailable" card instead of a blank
   page, so an outage is never read as "you are not a partner". */
import { Button } from "@/components/ui/button";
import type { PartnerRoleState } from "@/lib/partner/useRequirePartnerRole";

export function PartnerBootstrapState({ role }: { role: PartnerRoleState }) {
  if (!role.unavailable) return null;
  return (
    <div className="min-h-[40vh] flex items-center justify-center p-6" data-testid="partner-bootstrap-unavailable">
      <div className="max-w-md w-full rounded-lg border border-border bg-card p-5 text-sm space-y-3">
        <div className="font-medium">Partner workspace unavailable</div>
        <p className="text-muted-foreground">
          We could not check your partner membership just now. This is a read failure on our side, not a decision about your account.
        </p>
        <Button size="sm" onClick={role.retry} data-testid="partner-bootstrap-retry">Try again</Button>
      </div>
    </div>
  );
}

/**
 * Partner API hub · Wave 1 · Group C — the Overview tab of an integration: status, limits and claim
 * window, test recipient domains, and the environment this server and database are in.
 */
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  heldOperationsPath, listTotal, PATHS, send, useAdminRead, useRefreshAdminReads, type EnvironmentState, type IntegrationDetail,
} from "@/components/admin/partnerIntegrations/api";
import { storedName, storedPart, useAdminCopy, type AdminCopy } from "@/components/admin/partnerIntegrations/copy";
import { ReasonDialog } from "@/components/admin/partnerIntegrations/ReasonDialog";
import {
  AdminFact, AdminHeading, AdminHelp, CountText, ErrorLine, LoadingLine, StateChip, WhenText,
} from "@/components/admin/partnerIntegrations/widgets";
import { LimitFields, limitsBody, limitsFromIntegration, limitsProblem, type LimitFormValues } from "./LimitFields";

type StatusAction = "active" | "disabled" | "suspended";
const STATUS_COPY: Record<StatusAction, string> = { active: "integration.activate", disabled: "integration.disable", suspended: "integration.suspend" };

/** Which status buttons an integration in this status is offered. The server decides; this only avoids offering a no-op. */
export function integrationStatusActionsFor(status: string): StatusAction[] {
  if (status === "active") return ["disabled", "suspended"];
  if (status === "suspended") return ["active", "disabled"];
  return ["active"];
}

/**
 * What the environment panel says about the signing authority: the host when the server says it is set,
 * "Not configured" when the server says it is not, and "Not available" when the server said neither.
 */
export function authorityText(c: AdminCopy, state: EnvironmentState): string {
  if (state.authorityConfigured === false) return c.b("environment.authority_missing");
  if (state.authorityConfigured === true && typeof state.authority === "string" && state.authority.trim() !== "") return state.authority.trim();
  return c.b("common.not_available");
}

export function EnvironmentCard() {
  const c = useAdminCopy();
  const env = useAdminRead<EnvironmentState>(PATHS.environment);
  const state = env.isSuccess && env.data && typeof env.data === "object" ? env.data : null;
  return (
    <Card data-testid="api-admin-environment">
      <CardHeader className="pb-2">
        <CardTitle><AdminHeading k="environment.card" testId="environment-card" /></CardTitle>
      </CardHeader>
      <CardContent>
        {env.isPending ? (
          <LoadingLine testId="environment" />
        ) : !state ? (
          <ErrorLine testId="environment" onRetry={() => void env.refetch()} />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <AdminFact k="environment.process" testId="environment-process">
              {state.processEnvironment ? <StateChip kind="mode" value={state.processEnvironment} testId="environment-process" /> : c.b("environment.process_missing")}
            </AdminFact>
            <AdminFact k="environment.lock" testId="environment-lock">
              {state.lock ? <StateChip kind="mode" value={state.lock.environment} testId="environment-lock" /> : c.b("environment.not_confirmed")}
            </AdminFact>
            <AdminFact k="environment.key" testId="environment-key">
              {state.kekUsable === true ? c.b("environment.key_usable") : c.b("environment.key_unusable")}
            </AdminFact>
            <AdminFact k="environment.mail_mode" testId="environment-mail-mode">
              {typeof state.mailMode === "string" && state.mailMode ? storedName(c, `state.mail_${storedPart(state.mailMode)}`, state.mailMode) : c.b("common.not_available")}
            </AdminFact>
            <div className="space-y-1 sm:col-span-2 lg:col-span-4" data-testid="api-admin-environment-authority-row">
              <p className="text-sm">
                <span className="font-medium" data-testid="api-admin-environment-authority-label">{c.t("environment.authority")}</span>
                {": "}
                <span data-testid="api-admin-environment-authority">{authorityText(c, state)}</span>
              </p>
              <p className="text-xs text-muted-foreground" data-testid="api-admin-environment-authority-note">{c.b("environment.authority")}</p>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export function OverviewTab({ integration }: { integration: IntegrationDetail }) {
  const c = useAdminCopy();
  const refresh = useRefreshAdminReads();
  const [statusAction, setStatusAction] = useState<StatusAction | null>(null);
  const [editing, setEditing] = useState(false);
  const [limits, setLimits] = useState<LimitFormValues>(() => limitsFromIntegration(integration));
  const base = PATHS.integration(integration.id);
  const domains = Array.isArray(integration.testRecipientDomains) ? integration.testRecipientDomains : null;
  const heldRead = useAdminRead<unknown>(heldOperationsPath(integration.id));
  const held = heldRead.isSuccess ? listTotal(heldRead.data) : null;

  async function saveStatus(reason: string) {
    await send("POST", `${base}/status`, { status: statusAction, reason });
    await refresh();
  }

  async function saveLimits(reason: string) {
    await send("PATCH", base, { ...limitsBody(limits, integration.mode), reason });
    await refresh();
  }

  return (
    <div className="space-y-6">
      <Card data-testid="api-admin-integration-status-card">
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 pb-2">
          <CardTitle><AdminHeading k="integration.status" testId="integration-status-card" /></CardTitle>
          <div className="flex flex-wrap items-start gap-2">
            {integrationStatusActionsFor(integration.status).map((action) => (
              <span key={action} className="inline-flex items-start gap-1.5">
                <Button
                  type="button"
                  size="sm"
                  variant={action === "active" ? "default" : "outline"}
                  onClick={() => setStatusAction(action)}
                  data-testid={`api-admin-integration-status-${action}`}
                >
                  {c.t(STATUS_COPY[action])}
                </Button>
                <AdminHelp k={STATUS_COPY[action]} testId={`integration-status-${action}`} />
              </span>
            ))}
          </div>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-3">
          <div className="text-sm"><StateChip kind="integration" value={integration.status} testId="integration-status-current" /></div>
          <AdminFact k="integration.active_keys" testId="integration-active-keys"><CountText value={integration.activeKeyCount} /></AdminFact>
          <AdminFact k="integration.created" testId="integration-created"><WhenText value={integration.createdAt} /></AdminFact>
          <div className="space-y-1 sm:col-span-3" data-testid="api-admin-integration-held-row">
            <p className="text-sm">
              <span className="font-medium" data-testid="api-admin-integration-held-label">{c.t("integration.held")}</span>
              {": "}
              <span className="font-semibold tabular-nums" data-testid="api-admin-integration-held">
                {heldRead.isPending ? c.b("common.loading") : held === null ? c.b("common.not_available") : String(held)}
              </span>
            </p>
            <p className="text-xs text-muted-foreground" data-testid="api-admin-integration-held-note">{c.b("integration.held")}</p>
          </div>
        </CardContent>
      </Card>

      <Card data-testid="api-admin-integration-limits">
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 pb-2">
          <CardTitle><AdminHeading k="integration.limits" testId="integration-limits" /></CardTitle>
          <span className="inline-flex items-start gap-1.5">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                setLimits(limitsFromIntegration(integration));
                setEditing(true);
              }}
              data-testid="api-admin-integration-edit-limits"
            >
              {c.t("integration.edit_limits")}
            </Button>
            <AdminHelp k="integration.edit_limits" testId="integration-edit-limits" />
          </span>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <AdminFact k="integration.read_limit" testId="integration-read-limit"><CountText value={integration.readLimit} /></AdminFact>
          <AdminFact k="integration.write_limit" testId="integration-write-limit"><CountText value={integration.writeLimit} /></AdminFact>
          <AdminFact k="integration.rate_window" testId="integration-rate-window"><CountText value={integration.rateWindowSeconds} /></AdminFact>
          <AdminFact k="integration.invitations_per_day" testId="integration-invitations-per-day"><CountText value={integration.invitationsPerDay} /></AdminFact>
          <AdminFact k="integration.open_batches" testId="integration-open-batches"><CountText value={integration.openBatchesMax} /></AdminFact>
          <AdminFact k="integration.claim_window" testId="integration-claim-window"><CountText value={integration.claimWindowDays} /></AdminFact>
          <AdminFact k="integration.test_domains" testId="integration-test-domains">
            {!domains ? c.b("common.not_available") : domains.length === 0 ? c.b("common.none") : domains.join(", ")}
          </AdminFact>
        </CardContent>
      </Card>

      <EnvironmentCard />

      <ReasonDialog
        id="integration-status"
        open={statusAction !== null}
        onClose={() => setStatusAction(null)}
        titleKey={statusAction ? STATUS_COPY[statusAction] : "integration.suspend"}
        onSubmit={saveStatus}
      />
      <ReasonDialog
        id="integration-limits"
        open={editing}
        onClose={() => setEditing(false)}
        titleKey="integration.edit_limits"
        validate={() => limitsProblem(limits)}
        onSubmit={saveLimits}
      >
        <LimitFields form={limits} onChange={setLimits} mode={integration.mode} idPrefix="integration-limits" />
      </ReasonDialog>
    </div>
  );
}

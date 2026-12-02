/**
 * Partner API hub · Wave 1 · Group C — the Keys tab: issue, activate, revoke, and the one-time
 * secret panel.
 *
 * THE SECRETS. `POST .../keys` answers the API secret and the signing secret once, with
 * `Cache-Control: no-store`. This tab calls it with `apiRequest` directly, never through a query or
 * a mutation of the query client, so neither cache ever holds the answer. The three values live in
 * one piece of component state for exactly as long as the panel is on screen: they are dropped when
 * the admin confirms they are stored and when the tab unmounts (another tab, another page). They are
 * never written to the address, to storage or to a log, and no other read returns them, so nothing
 * can show them a second time.
 */
import { useState } from "react";
import { Copy, KeyRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  PARTNER_SCOPES, PATHS, SCOPE_COPY_KEY, send, useAdminRead, useRefreshAdminReads,
  type EnvironmentState, type IntegrationDetail, type IssuedKey, type PartnerKey, type PartnerScope,
} from "@/components/admin/partnerIntegrations/api";
import { useAdminCopy } from "@/components/admin/partnerIntegrations/copy";
import { FieldInput, ReasonDialog } from "@/components/admin/partnerIntegrations/ReasonDialog";
import {
  AdminHeading, AdminHelp, AdminLabel, AdminText, EmptyLine, ErrorLine, StateChip, WhenText,
} from "@/components/admin/partnerIntegrations/widgets";

interface OneTimeSecrets { keyId: string; apiSecret: string; signingSecret: string }

function SecretRow({ k, testId, value }: { k: string; testId: string; value: string }) {
  const c = useAdminCopy();
  const [note, setNote] = useState<"copied" | "failed" | null>(null);
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setNote("copied");
    } catch {
      setNote("failed");
    }
  }
  return (
    <div className="space-y-1">
      <AdminLabel k={k} testId={`secret-${testId}`} />
      <div className="flex flex-wrap items-center gap-2">
        <code className="break-all rounded border bg-background px-2 py-1 font-mono text-xs" data-testid={`api-admin-secret-${testId}`}>{value}</code>
        <Button type="button" size="sm" variant="outline" onClick={() => void copy()} data-testid={`api-admin-secret-${testId}-copy`}>
          <Copy className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
          {c.t("common.copy")}
        </Button>
        {note && (
          <span className="text-xs text-muted-foreground" role="status" data-testid={`api-admin-secret-${testId}-note`}>
            {note === "copied" ? c.b("common.copied") : c.b("common.copy_failed")}
          </span>
        )}
      </div>
    </div>
  );
}

/** The one-time panel. Its values are the issuance answer and nothing else. */
export function SecretPanel({ secrets, onDone }: { secrets: OneTimeSecrets; onDone: () => void }) {
  const c = useAdminCopy();
  return (
    <Card className="border-2 border-amber-500" role="alert" data-testid="api-admin-secret-panel">
      <CardHeader className="pb-2">
        <CardTitle className="text-base" data-testid="api-admin-secret-panel-title">{c.t("keys.secret_panel")}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <p className="text-sm font-medium text-amber-900" data-testid="api-admin-secret-panel-warning">{c.b("keys.secret_panel")}</p>
        <SecretRow k="keys.key_id" testId="key-id" value={secrets.keyId} />
        <SecretRow k="keys.api_secret" testId="api-secret" value={secrets.apiSecret} />
        <SecretRow k="keys.signing_secret" testId="signing-secret" value={secrets.signingSecret} />
        <span className="inline-flex items-start gap-1.5">
          <Button type="button" onClick={onDone} data-testid="api-admin-secret-panel-done">{c.t("keys.secret_done")}</Button>
          <AdminHelp k="keys.secret_done" testId="secret-done" />
        </span>
      </CardContent>
    </Card>
  );
}

/** A key with an expiry day works to the end of that day in UTC: the last millisecond of the day chosen. */
export function keyExpiryInstant(day: string): string {
  return `${day}T23:59:59.999Z`;
}

/**
 * True when the day chosen has already ended in UTC, so the server would refuse it (an expiry must lie
 * after now). Today in UTC is still allowed; an empty date means no expiry and is never refused here.
 */
export function expiryDayHasEnded(day: string, now: Date): boolean {
  return day !== "" && day < now.toISOString().slice(0, 10);
}

export function KeysTab({ integration }: { integration: IntegrationDetail }) {
  const c = useAdminCopy();
  const refresh = useRefreshAdminReads();
  const env = useAdminRead<EnvironmentState>(PATHS.environment);
  const [secrets, setSecrets] = useState<OneTimeSecrets | null>(null);
  const [issuing, setIssuing] = useState(false);
  const [label, setLabel] = useState("");
  const [scopes, setScopes] = useState<PartnerScope[]>([]);
  const [expires, setExpires] = useState("");
  const [action, setAction] = useState<{ kind: "activate" | "revoke"; key: PartnerKey } | null>(null);
  const base = PATHS.integration(integration.id);
  const keys = Array.isArray(integration.keys) ? integration.keys : null;
  const environment = env.isSuccess && env.data && typeof env.data === "object" ? env.data : null;
  /* Issuance needs the server environment and a usable secret encryption key (addendum 3.4); say so before the admin fills the form. */
  const issueBlocked = environment !== null && (!environment.processEnvironment || environment.kekUsable !== true);

  function issueProblem(): string | null {
    if (!label.trim()) return "keys.label_required";
    if (scopes.length === 0) return "keys.scopes_required";
    if (expiryDayHasEnded(expires, new Date())) return "keys.expiry_past";
    return null;
  }

  async function issue(reason: string) {
    const answer = await send<IssuedKey | null>("POST", `${base}/keys`, {
      label: label.trim(),
      scopes,
      ...(expires ? { expiresAt: keyExpiryInstant(expires) } : {}),
      reason,
    });
    if (answer && typeof answer.keyId === "string" && typeof answer.apiSecret === "string" && typeof answer.signingSecret === "string") {
      setSecrets({ keyId: answer.keyId, apiSecret: answer.apiSecret, signingSecret: answer.signingSecret });
    }
    setLabel("");
    setScopes([]);
    setExpires("");
    await refresh();
  }

  async function act(reason: string) {
    if (!action) return;
    await send("POST", `${base}/keys/${encodeURIComponent(action.key.id)}/${action.kind}`, { reason });
    await refresh();
  }

  return (
    <div className="space-y-6">
      {secrets && <SecretPanel secrets={secrets} onDone={() => setSecrets(null)} />}

      <Card data-testid="api-admin-keys">
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 pb-2">
          <CardTitle><AdminHeading k="keys.list" testId="keys-list" /></CardTitle>
          <span className="inline-flex items-start gap-1.5">
            <Button type="button" size="sm" onClick={() => setIssuing(true)} data-testid="api-admin-keys-issue">
              <KeyRound className="mr-2 h-4 w-4" aria-hidden="true" />
              {c.t("keys.issue")}
            </Button>
            <AdminHelp k="keys.issue" testId="keys-issue" />
          </span>
        </CardHeader>
        <CardContent className="space-y-3">
          {issueBlocked && <AdminText k="keys.issue_blocked" testId="keys-issue-blocked" className="text-sm text-amber-800" />}
          {!keys ? (
            <ErrorLine testId="keys" onRetry={() => void refresh()} />
          ) : keys.length === 0 ? (
            <EmptyLine k="keys.empty" testId="keys" />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{c.t("keys.label")}</TableHead>
                  <TableHead><span className="inline-flex items-start gap-1.5">{c.t("keys.key_id")}<AdminHelp k="keys.key_id" testId="keys-key-id" /></span></TableHead>
                  <TableHead><span className="inline-flex items-start gap-1.5">{c.t("keys.scopes")}<AdminHelp k="keys.scopes" testId="keys-scopes" /></span></TableHead>
                  <TableHead><span className="inline-flex items-start gap-1.5">{c.t("keys.status")}<AdminHelp k="keys.status" testId="keys-status" /></span></TableHead>
                  <TableHead>{c.t("keys.issued")}</TableHead>
                  <TableHead>{c.t("keys.expires")}</TableHead>
                  <TableHead>{c.t("keys.last_used")}</TableHead>
                  <TableHead>{c.t("keys.revoke_reason")}</TableHead>
                  <TableHead><span className="sr-only">{c.t("keys.activate")}</span></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {keys.map((key) => (
                  <TableRow key={key.id} data-testid={`api-admin-key-row-${key.id}`}>
                    <TableCell className="font-medium">{key.label}</TableCell>
                    <TableCell className="font-mono text-xs">{key.id}</TableCell>
                    <TableCell className="text-xs" data-testid={`api-admin-key-scopes-${key.id}`}>
                      {(Array.isArray(key.scopes) ? key.scopes : []).map((s) => (
                        <span key={s} className="block">
                          {Object.prototype.hasOwnProperty.call(SCOPE_COPY_KEY, s) ? c.t(SCOPE_COPY_KEY[s as PartnerScope]) : s}
                        </span>
                      ))}
                    </TableCell>
                    <TableCell><StateChip kind="key" value={key.status} testId={`key-status-${key.id}`} /></TableCell>
                    <TableCell className="text-xs"><WhenText value={key.createdAt} /></TableCell>
                    <TableCell className="text-xs"><WhenText value={key.expiresAt} emptyKey="keys.no_expiry" /></TableCell>
                    <TableCell className="text-xs"><WhenText value={key.lastUsedAt} emptyKey="keys.never_used" /></TableCell>
                    <TableCell className="text-xs">{key.revokeReason ?? ""}</TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-2">
                        {key.status === "pending" && (
                          <Button type="button" size="sm" onClick={() => setAction({ kind: "activate", key })} data-testid={`api-admin-key-activate-${key.id}`}>
                            {c.t("keys.activate")}
                          </Button>
                        )}
                        {(key.status === "pending" || key.status === "active") && (
                          <Button type="button" size="sm" variant="outline" onClick={() => setAction({ kind: "revoke", key })} data-testid={`api-admin-key-revoke-${key.id}`}>
                            {c.t("keys.revoke")}
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <ReasonDialog
        id="key-issue"
        open={issuing}
        onClose={() => setIssuing(false)}
        titleKey="keys.issue"
        submitKey="keys.issue"
        validate={issueProblem}
        onSubmit={issue}
      >
        <FieldInput k="keys.label" testId="key-label" value={label} onChange={setLabel} />
        <fieldset className="space-y-2">
          <legend className="mb-1"><AdminLabel k="keys.scopes" testId="key-scopes" /></legend>
          {PARTNER_SCOPES.map((scope) => (
            <div key={scope} className="flex items-start gap-2">
              <input
                type="checkbox"
                id={`api-admin-scope-${scope}`}
                className="mt-0.5 h-4 w-4"
                checked={scopes.includes(scope)}
                onChange={(e) => setScopes(e.target.checked ? [...scopes, scope] : scopes.filter((s) => s !== scope))}
                data-testid={`api-admin-scope-${scope}`}
              />
              <AdminLabel k={SCOPE_COPY_KEY[scope]} testId={`scope-${scope}`} htmlFor={`api-admin-scope-${scope}`} />
            </div>
          ))}
        </fieldset>
        <FieldInput k="keys.expires" testId="key-expires" type="date" value={expires} onChange={setExpires} />
      </ReasonDialog>

      <ReasonDialog
        id="key-action"
        open={action !== null}
        onClose={() => setAction(null)}
        titleKey={action?.kind === "activate" ? "keys.activate" : "keys.revoke"}
        onSubmit={act}
      />
    </div>
  );
}

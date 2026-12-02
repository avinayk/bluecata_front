import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { PageBody, PageHeader } from "@/components/AppShell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { apiRequest, ApiError } from "@/lib/queryClient";
import { useEntitlement } from "@/lib/entitlement";
import {
  NOMINATION_ADMIN_PATH,
  NOMINATION_LIMITS,
  NOMINATION_STATUSES,
  NOMINATION_STATUS_LABELS,
  type NominationAdminListResponse,
  type NominationAdminRow,
  type NominationStatus,
} from "@shared/companyNomination";

/**
 * HP2670 · Admin · Company nominations. Every row an investor submitted on the
 * public home page, with its lifecycle state and the honest mail handoff for
 * both emails (nominator confirmation; founder invitation). Actions: resend the
 * founder email (sent|queued only), cancel with a reason. Nothing here records
 * a position or grants access — it is a request ledger.
 */
function failure(error: unknown) {
  return error instanceof ApiError ? error.message : "The request could not be completed. Please retry.";
}

function fmt(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString();
}

export default function AdminNominations() {
  const qc = useQueryClient();
  const entitlement = useEntitlement();
  const userId = entitlement.data?.isAuthed ? entitlement.data.userId : "";
  const [status, setStatus] = useState<NominationStatus | "">("");
  const [cursors, setCursors] = useState<Array<string | null>>([null]);
  const cursor = cursors[cursors.length - 1] ?? null;
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string>("");
  const [actionNotice, setActionNotice] = useState<string>("");
  const [cancelReason, setCancelReason] = useState<Record<string, string>>({});

  const listQ = useQuery<NominationAdminListResponse>({
    queryKey: ["hp2670-admin-nominations", userId, status, cursor],
    enabled: !!userId,
    retry: false,
    queryFn: async () => {
      const params = new URLSearchParams();
      if (status) params.set("status", status);
      if (cursor) params.set("cursor", cursor);
      params.set("limit", "50");
      return (await apiRequest("GET", `${NOMINATION_ADMIN_PATH}?${params}`)).json();
    },
  });

  const refresh = () => qc.invalidateQueries({ queryKey: ["hp2670-admin-nominations", userId] });

  const resend = async (row: NominationAdminRow) => {
    if (busyId) return;
    setBusyId(row.id); setActionError(""); setActionNotice("");
    try {
      const res = await apiRequest("POST", `${NOMINATION_ADMIN_PATH}/${encodeURIComponent(row.id)}/resend`, {});
      const body = (await res.json()) as { ok: true; row: NominationAdminRow; handoff: { mode: string | null; result: string; error: string | null } | null; auditRecorded: boolean };
      const h = body.handoff;
      const which = row.status === "pending_confirmation" ? "Confirmation email to nominator" : "Founder email";
      setActionNotice(
        `${which} for ${body.row.companyName}: handoff ${h?.result ?? "unknown"}${h?.mode ? ` (${h.mode})` : ""}${h?.error ? ` — ${h.error}` : ""}.` +
        (body.auditRecorded ? "" : " Audit row was NOT written — check the audit log."),
      );
      await refresh();
    } catch (err) { setActionError(failure(err)); } finally { setBusyId(null); }
  };

  const cancel = async (row: NominationAdminRow) => {
    const reason = (cancelReason[row.id] ?? "").trim();
    if (busyId) return;
    if (reason.length < 3) { setActionError("Enter a cancellation reason (at least 3 characters)."); return; }
    setBusyId(row.id); setActionError(""); setActionNotice("");
    try {
      const res = await apiRequest("POST", `${NOMINATION_ADMIN_PATH}/${encodeURIComponent(row.id)}/cancel`, { reason });
      const body = (await res.json()) as { ok: true; row: NominationAdminRow; auditRecorded: boolean };
      setActionNotice(`Nomination of ${body.row.companyName} cancelled.` + (body.auditRecorded ? "" : " Audit row was NOT written — check the audit log."));
      await refresh();
    } catch (err) { setActionError(failure(err)); } finally { setBusyId(null); }
  };

  if (!userId) return (
    <>
      <PageHeader title="Nominations" />
      <PageBody><p role="alert">Your session has expired. Sign in again to review nominations.</p></PageBody>
    </>
  );

  const data = listQ.data;

  return (
    <>
      <PageHeader title="Company nominations" description="Investors nominate a company they hold a position in; after they confirm their email, the founder is sent the registration invitation (a failed handoff can be resent until the mail server accepts it; once accepted, no further invitation goes to that address). This is a request ledger — it records no position and grants no access." />
      <PageBody>
        <div className="space-y-6" data-testid="admin-nominations">
          <Card>
            <CardHeader><CardTitle>Funnel</CardTitle></CardHeader>
            <CardContent>
              {listQ.isLoading && <p className="text-sm text-muted-foreground">Loading…</p>}
              {listQ.isError && <p role="alert" className="text-red-700" data-testid="nominations-error">{failure(listQ.error)}</p>}
              {data && (
                <div className="flex flex-wrap gap-2" data-testid="nominations-counts">
                  <button type="button" className={`rounded-md border px-3 py-1 text-sm ${status === "" ? "bg-muted" : ""}`} onClick={() => { setStatus(""); setCursors([null]); }}>All</button>
                  {NOMINATION_STATUSES.map((s) => (
                    <button key={s} type="button" className={`rounded-md border px-3 py-1 text-sm ${status === s ? "bg-muted" : ""}`} onClick={() => { setStatus(s); setCursors([null]); }} data-testid={`nominations-filter-${s}`}>
                      {NOMINATION_STATUS_LABELS[s]} <span className="font-semibold">{data.counts[s] ?? 0}</span>
                    </button>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Nominations{status ? ` — ${NOMINATION_STATUS_LABELS[status]}` : ""}</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              {actionError && <p role="alert" className="text-red-700" data-testid="nominations-action-error">{actionError}</p>}
              {actionNotice && <p role="status" className="text-sm" data-testid="nominations-action-notice">{actionNotice}</p>}
              {data && data.rows.length === 0 && <p className="text-sm text-muted-foreground" data-testid="nominations-empty">No nominations{status ? " in this state" : " yet"}.</p>}
              {data && data.rows.length > 0 && (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm" data-testid="nominations-table">
                    <thead>
                      <tr className="text-left border-b">
                        <th className="py-2 pr-3">Created</th>
                        <th className="py-2 pr-3">Nominator</th>
                        <th className="py-2 pr-3">Company</th>
                        <th className="py-2 pr-3">Founder email</th>
                        <th className="py-2 pr-3">State</th>
                        <th className="py-2 pr-3">Emails</th>
                        <th className="py-2 pr-3">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.rows.map((r) => (
                        <tr key={r.id} className="border-b align-top" data-testid={`nomination-row-${r.id}`}>
                          <td className="py-2 pr-3 whitespace-nowrap">{fmt(r.createdAt)}</td>
                          <td className="py-2 pr-3">
                            <div className="font-medium">{r.nominatorName}</div>
                            <div className="text-muted-foreground">{r.nominatorEmail}</div>
                            {r.note && <div className="mt-1 text-xs text-muted-foreground" title="Note for Capavate — never sent to the founder">Note: {r.note}</div>}
                            <div className="mt-1 text-xs text-muted-foreground">Declared position/accreditation {fmt(r.consentDeclaredAt)} (self-declaration, not checked)</div>
                          </td>
                          <td className="py-2 pr-3">
                            <div className="font-medium">{r.companyName}</div>
                            {r.registeredCompanyName && <div className="text-xs text-muted-foreground">Registered as: {r.registeredCompanyName} ({r.registeredCompanyId}) {fmt(r.registeredAt)}</div>}
                            {!r.registeredCompanyId && r.founderAccountSeenAt && (
                              <div className="text-xs text-amber-700" data-testid={`nomination-name-mismatch-${r.id}`}>
                                Founder has an account ({fmt(r.founderAccountSeenAt)}) and created “{r.candidateCompanyName}” — name differs from the nomination, so it was not matched. Follow up.
                              </div>
                            )}
                          </td>
                          <td className="py-2 pr-3">{r.founderEmail}</td>
                          <td className="py-2 pr-3">
                            <span className="rounded-md border px-2 py-0.5 text-xs" data-testid={`nomination-status-${r.id}`}>{NOMINATION_STATUS_LABELS[r.status]}</span>
                            {r.cancelReason && <div className="mt-1 text-xs text-muted-foreground">Reason: {r.cancelReason}</div>}
                          </td>
                          <td className="py-2 pr-3 text-xs">
                            <div>Confirmation to nominator: <strong>{r.confirmHandoff.result}</strong>{r.confirmHandoff.mode ? ` (${r.confirmHandoff.mode})` : ""}{r.confirmHandoff.error ? ` — ${r.confirmHandoff.error}` : ""}</div>
                            <div>Confirmed: {fmt(r.confirmedAt)}</div>
                            <div>Founder invitation: <strong>{r.handoff.result}</strong>{r.handoff.mode ? ` (${r.handoff.mode})` : ""}{r.handoff.error ? ` — ${r.handoff.error}` : ""}</div>
                            <div>Sent: {fmt(r.sentAt)}{r.resendCount > 0 ? ` · resent ×${r.resendCount}` : ""}</div>
                            {r.sends.length > 0 && (
                              <details className="mt-1">
                                <summary className="cursor-pointer">Send history ({r.sends.length})</summary>
                                <ul className="mt-1 space-y-0.5">
                                  {r.sends.map((sd) => (
                                    <li key={sd.id}>{fmt(sd.claimedAt)} · {sd.kind} · <strong>{sd.result}</strong>{sd.mode ? ` (${sd.mode})` : ""}{sd.error ? ` — ${sd.error}` : ""} · {sd.actor}</li>
                                  ))}
                                </ul>
                              </details>
                            )}
                          </td>
                          <td className="py-2 pr-3 space-y-2">
                            {r.founderResendable && (
                              <Button size="sm" variant="outline" disabled={busyId === r.id} onClick={() => resend(r)} data-testid={`nomination-resend-${r.id}`}>Resend founder email</Button>
                            )}
                            {r.confirmResendable && (
                              <Button size="sm" variant="outline" disabled={busyId === r.id} onClick={() => resend(r)} data-testid={`nomination-resend-confirm-${r.id}`}>Resend confirmation to nominator</Button>
                            )}
                            {r.status === "sent" && !r.founderResendable && (
                              <div className="text-xs text-muted-foreground">Handed to the mail server once; a second invitation is not sent (one per address per 30 days).</div>
                            )}
                            {r.status !== "cancelled" && r.status !== "registered" && (
                              <div className="space-y-1">
                                <input aria-label={`Cancellation reason for ${r.companyName}`} className="w-full rounded-md border p-1 text-xs" maxLength={NOMINATION_LIMITS.cancelReason} placeholder="Reason (required)" value={cancelReason[r.id] ?? ""} onChange={(e) => setCancelReason((m) => ({ ...m, [r.id]: e.target.value }))} data-testid={`nomination-cancel-reason-${r.id}`} />
                                <Button size="sm" variant="destructive" disabled={busyId === r.id} onClick={() => cancel(r)} data-testid={`nomination-cancel-${r.id}`}>Cancel</Button>
                              </div>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              <div className="flex gap-2">
                <Button size="sm" variant="outline" disabled={cursors.length <= 1} onClick={() => setCursors((c) => c.slice(0, -1))}>Previous</Button>
                <Button size="sm" variant="outline" disabled={!data?.nextCursor} onClick={() => data?.nextCursor && setCursors((c) => [...c, data.nextCursor])}>Next</Button>
              </div>
            </CardContent>
          </Card>
        </div>
      </PageBody>
    </>
  );
}

/**
 * MSPV Wave 2 · G3 · W2-12 · the Administrator section of the Operations panel.
 *
 * Shows who administers the vehicle, lets the sponsor offer an appointment to a Consortium Partner firm, make a new
 * token for a waiting offer, and revoke or cancel. The token is shown once with a copy control and is held only in
 * this component's state. Every sentence comes from a guidance record; a refusal shows the record the server named.
 */
import { useState, type FormEvent, type ReactElement } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ApiError } from "@/lib/queryClient";
import { GuidanceBlock, ManagedErrorText, managedJson } from "./managedApi";
import type { OperationsSectionProps } from "./operationsSections";
import { useVehicleCapabilities } from "./useVehicleCapabilities";

interface AppointmentRow {
  id: string;
  appointedPartnerId: string;
  appointedPartnerName: string | null;
  capabilities: string[];
  status: "pending" | "accepted" | "declined" | "revoked" | "expired";
  expiresAt: string;
  reason: string;
}
interface CandidateFirm { partnerId: string; name: string }
interface IssuedToken { appointmentId: string; token: string }

const words = (key: string): string => key.replace(/_/g, " ");

/** A refusal from the appointment routes names its guidance record; any other error uses the generic managed error. */
function AppointmentError({ error }: { error: unknown }): ReactElement | null {
  if (!error) return null;
  const payload = error instanceof ApiError ? (error.payload as { guidanceKey?: unknown } | null) : null;
  const key = payload && typeof payload === "object" && typeof payload.guidanceKey === "string" ? payload.guidanceKey : null;
  return key ? <div role="alert" data-testid="appointment-error"><GuidanceBlock k={key} /></div> : <ManagedErrorText error={error} />;
}

export default function AdministratorSection({ spvId, canWrite, onChanged }: OperationsSectionProps) {
  const qc = useQueryClient();
  const caps = useVehicleCapabilities(spvId);
  const manage = canWrite && caps.can("appoint_administrator");
  const base = `/api/partner/me/spv/${encodeURIComponent(spvId)}/administrator-appointments`;
  const listKey = ["/api/partner/me/spv", spvId, "administrator-appointments"];
  const list = useQuery<{ appointments: AppointmentRow[] }>({ queryKey: listKey, queryFn: () => managedJson("GET", base) });
  const firms = useQuery<{ firms: CandidateFirm[] }>({ queryKey: [...listKey, "candidate-firms"], queryFn: () => managedJson("GET", `${base}/candidate-firms`), enabled: manage });
  const refresh = () => { void qc.invalidateQueries({ queryKey: listKey }); onChanged?.(); };

  const [firm, setFirm] = useState("");
  const [scope, setScope] = useState<string[]>([]);
  const [reason, setReason] = useState("");
  const [revokeReason, setRevokeReason] = useState<Record<string, string>>({});
  const [issued, setIssued] = useState<IssuedToken | null>(null);
  const [copied, setCopied] = useState(false);

  const offer = useMutation({
    mutationFn: () => managedJson<{ appointment: AppointmentRow; token: string }>("POST", base, { appointedPartnerId: firm, capabilities: scope, reason: reason.trim() }),
    onSuccess: (r) => { setIssued({ appointmentId: r.appointment.id, token: r.token }); setCopied(false); setFirm(""); setScope([]); setReason(""); refresh(); },
  });
  const regenerate = useMutation({
    mutationFn: (id: string) => managedJson<{ appointment: AppointmentRow; token: string }>("POST", `${base}/${encodeURIComponent(id)}/regenerate-token`, {}),
    onSuccess: (r) => { setIssued({ appointmentId: r.appointment.id, token: r.token }); setCopied(false); refresh(); },
  });
  const revoke = useMutation({
    mutationFn: (id: string) => managedJson("POST", `${base}/${encodeURIComponent(id)}/revoke`, { reason: (revokeReason[id] ?? "").trim() }),
    onSuccess: (_r, id) => { if (issued?.appointmentId === id) setIssued(null); refresh(); },
  });
  const copy = async () => {
    if (!issued) return;
    try { await navigator.clipboard.writeText(issued.token); setCopied(true); } catch { setCopied(false); }
  };
  const submit = (e: FormEvent) => { e.preventDefault(); offer.mutate(); };
  const toggle = (c: string) => setScope((s) => (s.includes(c) ? s.filter((x) => x !== c) : [...s, c]));

  if (list.isPending) return null;
  if (list.isError || !list.data) return <ManagedErrorText error={list.error ?? new Error("appointments unavailable")} />;
  const rows = list.data.appointments;
  const accepted = rows.find((r) => r.status === "accepted");
  const pending = rows.find((r) => r.status === "pending");
  const closed = rows.filter((r) => r.status !== "accepted" && r.status !== "pending");
  const delegable = (caps.view?.capabilities ?? []).filter((c) => !(caps.view?.sponsorOnly ?? []).includes(c));
  const choices = firms.data?.firms ?? [];

  return (
    <section className="space-y-3" data-testid="administrator-section">
      <h3 className="text-base font-semibold">Administrator</h3>
      <GuidanceBlock k="managed.administrator.section.what" />
      {!manage ? <GuidanceBlock k="managed.administrator.section.sponsor_only" testId="administrator-sponsor-only" /> : null}

      {accepted ? (
        <div data-testid="administrator-accepted" className="rounded-md border p-3 text-sm">
          <p className="font-semibold">{accepted.appointedPartnerName ?? accepted.appointedPartnerId}</p>
          <p data-testid="administrator-accepted-scope">{accepted.capabilities.map(words).join(", ")}</p>
          {manage ? (
            <div className="mt-2 flex flex-wrap items-end gap-2">
              <label className="text-xs"><span className="block">Reason for revoking</span>
                <Input className="h-9" value={revokeReason[accepted.id] ?? ""} onChange={(e) => setRevokeReason({ ...revokeReason, [accepted.id]: e.target.value })} data-testid="administrator-revoke-reason" />
              </label>
              <Button size="sm" variant="outline" disabled={revoke.isPending} onClick={() => revoke.mutate(accepted.id)} data-testid="administrator-revoke">Revoke</Button>
            </div>
          ) : null}
        </div>
      ) : !pending ? <GuidanceBlock k="managed.administrator.section.none" testId="administrator-none" /> : null}

      {pending ? (
        <div data-testid="administrator-pending" className="rounded-md border p-3 text-sm">
          <p className="font-semibold">{pending.appointedPartnerName ?? pending.appointedPartnerId}</p>
          <p>{pending.capabilities.map(words).join(", ")}</p>
          <GuidanceBlock k="managed.administrator.section.pending" />
          {manage ? (
            <div className="mt-2 flex flex-wrap items-end gap-2">
              <Button size="sm" variant="outline" disabled={regenerate.isPending} onClick={() => regenerate.mutate(pending.id)} data-testid="administrator-regenerate">Make a new token</Button>
              <label className="text-xs"><span className="block">Reason for cancelling</span>
                <Input className="h-9" value={revokeReason[pending.id] ?? ""} onChange={(e) => setRevokeReason({ ...revokeReason, [pending.id]: e.target.value })} data-testid="administrator-cancel-reason" />
              </label>
              <Button size="sm" variant="outline" disabled={revoke.isPending} onClick={() => revoke.mutate(pending.id)} data-testid="administrator-cancel">Cancel offer</Button>
            </div>
          ) : null}
        </div>
      ) : null}

      {issued ? (
        <div data-testid="administrator-token" className="rounded-md border p-3 text-sm">
          <GuidanceBlock k="managed.administrator.appointment.token.shown_once" />
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <code className="break-all" data-testid="administrator-token-value">{issued.token}</code>
            <Button size="sm" variant="outline" onClick={copy} data-testid="administrator-token-copy">Copy token</Button>
            <Button size="sm" variant="ghost" onClick={() => setIssued(null)} data-testid="administrator-token-hide">Hide</Button>
          </div>
          {copied ? <GuidanceBlock k="managed.administrator.appointment.token.copied" testId="administrator-token-copied" /> : null}
        </div>
      ) : null}
      {pending && manage ? <GuidanceBlock k="managed.administrator.appointment.token.regenerate" /> : null}

      {manage && !pending ? (
        <form onSubmit={submit} className="space-y-2" data-testid="administrator-offer-form">
          <GuidanceBlock k="managed.administrator.appointment.offer" />
          {choices.length === 0 && !firms.isPending ? <GuidanceBlock k="managed.administrator.section.no_candidates" testId="administrator-no-candidates" /> : (
            <label className="block text-xs"><span className="block">Firm</span>
              <select className="h-9 rounded-md border px-2 text-sm" value={firm} onChange={(e) => setFirm(e.target.value)} data-testid="administrator-firm">
                <option value="" />
                {choices.map((f) => <option key={f.partnerId} value={f.partnerId}>{f.name}</option>)}
              </select>
            </label>
          )}
          <fieldset data-testid="administrator-scope">
            <legend className="text-xs">Tasks</legend>
            <GuidanceBlock k="managed.administrator.appointment.scope" />
            <div className="mt-1 grid grid-cols-1 gap-1 md:grid-cols-2">
              {delegable.map((c) => (
                <label key={c} className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={scope.includes(c)} onChange={() => toggle(c)} data-testid={`administrator-scope-${c}`} />
                  {words(c)}
                </label>
              ))}
            </div>
          </fieldset>
          <label className="block text-xs"><span className="block">Reason</span>
            <Input className="h-9" value={reason} onChange={(e) => setReason(e.target.value)} data-testid="administrator-reason" />
          </label>
          <Button type="submit" size="sm" disabled={offer.isPending || !firm || scope.length === 0 || reason.trim().length === 0} data-testid="administrator-offer">Offer appointment</Button>
        </form>
      ) : null}

      <AppointmentError error={offer.error ?? regenerate.error ?? revoke.error} />

      {closed.length > 0 ? (
        <table className="w-full text-sm" data-testid="administrator-history">
          <thead><tr className="text-left text-xs"><th className="pr-2">Firm</th><th className="pr-2">Status</th><th>Reason</th></tr></thead>
          <tbody>
            {closed.map((r) => (
              <tr key={r.id} className="border-t" data-testid={`administrator-history-${r.id}`}>
                <td className="pr-2">{r.appointedPartnerName ?? r.appointedPartnerId}</td><td className="pr-2">{r.status}</td><td>{r.reason}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
    </section>
  );
}

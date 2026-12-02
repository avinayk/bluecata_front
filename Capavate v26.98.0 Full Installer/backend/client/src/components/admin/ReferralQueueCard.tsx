/**
 * MSPV Wave 5 (release 26.86.0) · W5-B — the Capavate referral queue, as a second mount.
 *
 * The same reads and actions as the queue on the Consortium Applications page
 * (client/src/pages/admin/ConsortiumApplicationsPage.tsx, CP2775 B2-1), which stays
 * exactly where it is: GET /api/admin/partner-referrals, and
 * POST /api/admin/partner-referrals/:id/approve | /reject (reject carries the typed
 * reason, or "Not accepted" when none is typed). This copy keeps its own busy state
 * and shows a failed action on its own line, so the Pricing & Payments page can show
 * the queue next to discount codes and referral earnings without reaching into the
 * Applications page.
 */
import { useCallback, useEffect, useState } from "react";
import { ShieldCheck } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { serverRefusalText } from "@/lib/serverRefusalMessage";

/** One row of GET /api/admin/partner-referrals (same shape the Applications page reads). */
export type ReferralQueueRow = {
  id: string;
  partnerId: string;
  companyId: string | null;
  targetEmail: string | null;
  status: string;
  promotedAt: string;
  notes: string | null;
  queueState?: "enrolment_failed" | "delivery_incomplete";
  partnerName?: string | null;
  companyName?: string | null;
};

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const r = await fetch(url, {
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    ...init,
  });
  if (!r.ok) throw new Error(await serverRefusalText(r));
  return (await r.json()) as T;
}

export function ReferralQueueCard() {
  const [referrals, setReferrals] = useState<ReferralQueueRow[]>([]);
  const [referralsError, setReferralsError] = useState<string | null>(null);
  const [referralReason, setReferralReason] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const loadReferrals = useCallback(async () => {
    setReferralsError(null);
    try {
      const r = await requestJson<{ referrals: ReferralQueueRow[] }>("/api/admin/partner-referrals");
      setReferrals(r.referrals ?? []);
    } catch (e) {
      setReferrals([]);
      setReferralsError((e as Error).message || "Could not load Capavate referrals.");
    }
  }, []);
  useEffect(() => {
    void loadReferrals();
  }, [loadReferrals]);

  async function decideReferral(id: string, action: "approve" | "reject"): Promise<void> {
    setBusy(`ref:${id}:${action}`);
    setActionError(null);
    try {
      await requestJson(`/api/admin/partner-referrals/${encodeURIComponent(id)}/${action}`, {
        method: "POST",
        body: JSON.stringify(action === "reject" ? { reason: (referralReason[id] ?? "").trim() || "Not accepted" } : {}),
      });
      setReferralReason((m) => ({ ...m, [id]: "" }));
      await loadReferrals();
    } catch (e) {
      setActionError((e as Error).message || "The referral decision was not recorded.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div data-testid="referral-queue-card">
      <div className="mb-2 mt-6 flex items-center gap-2">
        <ShieldCheck className="h-4 w-4 text-[hsl(0_100%_40%)]" />
        <h2 className="text-sm font-medium">Capavate referrals from partners</h2>
        <Badge variant="outline" className="text-xs" data-testid="badge-referrals-count">
          {referralsError
            ? "unavailable"
            : `${referrals.filter((r) => r.status === "pending").length} pending${referrals.some((r) => r.queueState) ? ` · ${referrals.filter((r) => r.queueState).length} to retry` : ""}`}
        </Badge>
      </div>
      {actionError ? (
        <p className="mb-2 text-sm text-rose-700" role="alert" data-testid="text-referral-action-error">
          {actionError}
        </p>
      ) : null}
      <Card className="mb-6" data-testid="card-capavate-referrals">
        <CardContent className="px-0 max-h-[40vh] overflow-y-auto">
          {referralsError ? (
            <div className="px-6 py-6 text-sm text-rose-700 flex items-center gap-3" data-testid="text-referrals-unavailable">
              Capavate referrals could not be read. Nothing is shown.
              <Button size="sm" variant="outline" onClick={() => void loadReferrals()}>
                Retry
              </Button>
            </div>
          ) : (
            <table className="w-full text-sm" data-testid="table-capavate-referrals">
              <thead>
                <tr className="text-xs uppercase text-muted-foreground border-b border-border">
                  <th className="text-left font-medium px-6 py-2.5">Referred</th>
                  <th className="text-left font-medium px-3 py-2.5">Partner</th>
                  <th className="text-left font-medium px-3 py-2.5">Company</th>
                  <th className="text-left font-medium px-3 py-2.5">State</th>
                  <th className="text-left font-medium px-3 py-2.5">Notes</th>
                  <th className="text-left font-medium px-3 py-2.5"></th>
                </tr>
              </thead>
              <tbody>
                {referrals.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-6 py-6 text-center text-muted-foreground text-sm" data-testid="text-referrals-empty">
                      No partner referrals are waiting.
                    </td>
                  </tr>
                )}
                {referrals.map((r) => (
                  <tr key={r.id} className="border-b border-border/60" data-testid={`row-referral-${r.id}`}>
                    <td className="px-6 py-3 text-xs text-muted-foreground">{new Date(r.promotedAt).toLocaleString()}</td>
                    <td className="px-3 py-3 text-xs">{r.partnerName ?? "Firm name unavailable"}</td>
                    <td className="px-3 py-3 text-xs">{r.companyName ?? r.targetEmail ?? "Company name unavailable"}</td>
                    <td className="px-3 py-3 text-xs">
                      {r.queueState ? r.queueState.replace(/_/g, " ") : r.status === "pending" ? "Awaiting decision" : r.status.replace(/_/g, " ")}
                    </td>
                    <td className="px-3 py-3 text-xs text-muted-foreground">{r.notes ?? "—"}</td>
                    <td className="px-3 py-3 text-right">
                      <div className="flex items-center gap-1 justify-end">
                        <input
                          className="h-7 w-40 rounded border border-border bg-background px-2 text-xs"
                          placeholder="Reason (for reject)"
                          value={referralReason[r.id] ?? ""}
                          onChange={(e) => setReferralReason((m) => ({ ...m, [r.id]: e.target.value }))}
                          data-testid={`input-referral-reason-${r.id}`}
                        />
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7"
                          disabled={!!busy}
                          onClick={() => void decideReferral(r.id, "approve")}
                          data-testid={`button-referral-approve-${r.id}`}
                        >
                          {r.queueState === "enrolment_failed" || r.queueState === "delivery_incomplete" ? "Retry approval" : "Approve"}
                        </Button>
                        <Button
                          size="sm"
                          variant="destructive"
                          className="h-7"
                          disabled={!!busy || r.status !== "pending"}
                          onClick={() => void decideReferral(r.id, "reject")}
                          data-testid={`button-referral-reject-${r.id}`}
                        >
                          Reject
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

/**
 * v23.5 C-003 — Admin Collective Members page.
 *
 * Reads from GET /api/admin/collective/members (collectiveMembershipStore.listActive()).
 * Deactivate: handled server-side via existing deactivate endpoint.
 */
import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Users, RefreshCw, UserX, UserPlus, CalendarCheck } from "lucide-react";
import { PageBody, PageHeader } from "@/components/AppShell";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, ApiError, queryClient } from "@/lib/queryClient";
/* Wave C (R-C-10) — billing column, partner seat state and the Allow renewal dialog. Every sentence
   comes from a seeded guidance record; the generated fallback keeps each label while no approved
   record can be read. */
import { describeFailure } from "@/lib/failureMessage";
import { guidanceBody, guidanceTitle, interpolate, useGuidance, type GuidanceResult } from "@/lib/guidance";
import { COLLECTIVE_WAVE_C_SEED } from "@/lib/collectiveCopy.waveC.generated";
import { fmtLocaleDate } from "@/lib/format"; /* WAVE 87 · ITEM 1 */

interface MemberRow {
  userId: string;
  userName?: string;
  userEmail?: string;
  status: "active" | "suspended";
  tier: "standard" | "plus";
  activatedAt: string;
  activatedBy: string;
  deactivatedAt: string | null;
  deactivatedBy: string | null;
  /* The chapter the membership belongs to; sent back with Allow renewal. */
  chapterId?: string;
  /* Wave C (R-C-10) — read-only facts the members list now carries. `null` when the row has none. */
  billing?: { status: string | null; currentPeriodEnd: number | string | null; cancelAtPeriodEnd: boolean } | null;
  seat?: {
    state: "held" | "released";
    partnerLabel: string | null;
    renewedAfterRelease?: boolean;
    renewalAllowed?: boolean;
  } | null;
}

const MEMBERS_KEYS = {
  periodEnd: "collective.admin.members.period_end",
  endsAtPeriodEnd: "collective.admin.members.ends_at_period_end",
  seatState: "collective.admin.members.seat_state",
  renewedAfterRelease: "collective.admin.members.renewed_after_release",
  partnerSeat: "collective.admin.partner_seat",
  seatReleased: "collective.admin.seat_released",
  allowAction: "collective.admin.allow_renewal.action",
  allowConfirm: "collective.admin.allow_renewal.confirm",
  allowReason: "collective.admin.allow_renewal.reason",
  allowNoSeat: "collective.admin.allow_renewal.no_released_seat",
  reasonRequired: "collective.admin.reason_required",
  reasonTooLong: "collective.admin.reason_too_long",
} as const;
const REASON_MIN = 3;
const REASON_MAX = 500;

function memberSeed(key: string): { title: string; body: string } {
  const r = COLLECTIVE_WAVE_C_SEED[key];
  return { title: r?.title ?? r?.body ?? "", body: r?.body ?? "" };
}
const mBody = (g: GuidanceResult, key: string) => guidanceBody(g, key, memberSeed(key).body);
const mTitle = (g: GuidanceResult, key: string) => guidanceTitle(g, key, memberSeed(key).title);

/** The paid period end as a calendar date, or null when the row has no readable end. Stored in seconds
 *  (the billing table); milliseconds and ISO strings are accepted. A missing end is never invented. */
export function periodEndDate(v: number | string | null | undefined): string | null {
  if (v === null || v === undefined || v === "") return null;
  let ms: number;
  if (typeof v === "number") ms = v > 1e11 ? v : v * 1000;
  else {
    const n = Number(v);
    ms = Number.isFinite(n) && /^[0-9]+$/.test(v.trim()) ? (n > 1e11 ? n : n * 1000) : Date.parse(v);
  }
  if (!Number.isFinite(ms) || ms <= 0) return null;
  try { return fmtLocaleDate(new Date(ms).toISOString()); } catch { return null; }
}

/* WAVE 87 · ITEM 1 — THIS LOCAL HELPER SHADOWED THE SAFE ONE.
   Twelve files define their own `fmtDate`/`formatIsoDate` whose body is the
   exact defect reviewer 1 reported: `new Date("2026-06-15")` parses as UTC
   midnight, so any local-time reader prints ONE DAY EARLY west of UTC (the
   owner is in New York). Only the BODY changes — every call site is untouched,
   so a timestamp renders byte-identically and nothing is restyled, while a
   date-only value now renders the day that was entered. */
function fmtDate(iso: string) {
  try { return fmtLocaleDate(iso, undefined, undefined, iso); } catch { return iso; }
}

export default function CollectiveMembers() {
  const { toast } = useToast();
  const [deactivatingId, setDeactivatingId] = useState<string | null>(null);
  // v24.4 — bootstrap-member form state.
  const [bootstrapEmail, setBootstrapEmail] = useState("");
  const copy = useGuidance(Object.values(MEMBERS_KEYS), { audience: "admin" });
  const [renewalFor, setRenewalFor] = useState<MemberRow | null>(null);
  const [renewalReason, setRenewalReason] = useState("");
  const [renewalRefusalKey, setRenewalRefusalKey] = useState<string | null>(null);

  const { data, isLoading, isError, refetch } = useQuery<{ items: MemberRow[]; count: number }>({
    queryKey: ["/api/admin/collective/members"],
    queryFn: async () => (await apiRequest("GET", "/api/admin/collective/members")).json(),
  });

  const deactivateMutation = useMutation({
    /* v25.12 NC1 — the server endpoint is /suspend, not /deactivate. The
     * previous client path 404'd on every click. Renamed to match the
     * canonical route. */
    mutationFn: async (userId: string) =>
      (await apiRequest("POST", `/api/admin/collective/members/${userId}/suspend`, {})).json(),
    onSuccess: () => {
      toast({ title: "Member deactivated" });
      // v25.40 FIX-2: broaden invalidation so founder-facing collective views
      // reflect the suspend immediately (sync P1 #2).
      queryClient.invalidateQueries({ queryKey: ["/api/admin/collective/members"] });
      queryClient.invalidateQueries({ queryKey: ["/api/collective/membership/me"] });
      queryClient.invalidateQueries({ queryKey: ["/api/collective/dashboard"] });
      queryClient.invalidateQueries({ queryKey: ["/api/collective/members"] });
      setDeactivatingId(null);
    },
    onError: () => toast({ variant: "destructive", title: "Deactivate failed", description: "Please try again. If the issue persists, contact support." }),
  });

  // v24.4 — bootstrap a Collective member directly by email (Shadie design gap:
  // first-member chicken-and-egg). Calls the new admin endpoint.
  const bootstrapMutation = useMutation({
    mutationFn: async (email: string) =>
      (await apiRequest("POST", "/api/admin/collective/members/bootstrap", { email })).json(),
    onSuccess: () => {
      toast({ title: "Member activated", description: "Collective membership bootstrapped." });
      setBootstrapEmail("");
      // v25.40 FIX-2: broaden invalidation (sync P1 #2).
      queryClient.invalidateQueries({ queryKey: ["/api/admin/collective/members"] });
      queryClient.invalidateQueries({ queryKey: ["/api/collective/membership/me"] });
      queryClient.invalidateQueries({ queryKey: ["/api/collective/dashboard"] });
      queryClient.invalidateQueries({ queryKey: ["/api/collective/members"] });
    },
    onError: (err: unknown) =>
      toast({
        variant: "destructive",
        title: "Activate failed",
        description: err instanceof Error ? err.message : "Could not bootstrap that member.",
      }),
  });

  const allowRenewalMutation = useMutation({
    mutationFn: async (v: { userId: string; chapterId?: string; reason: string }) =>
      (await apiRequest("POST", `/api/admin/collective/members/${v.userId}/allow-renewal`, { chapterId: v.chapterId, reason: v.reason })).json(),
    onSuccess: () => {
      setRenewalFor(null);
      setRenewalReason("");
      setRenewalRefusalKey(null);
      queryClient.invalidateQueries({ queryKey: ["/api/admin/collective/members"] });
      queryClient.invalidateQueries({ queryKey: ["/api/collective/membership/me"] });
    },
    onError: (err: unknown) => {
      const code = err instanceof ApiError ? err.code : null;
      const key = code === "NO_RELEASED_SEAT" ? MEMBERS_KEYS.allowNoSeat
        : code === "REASON_REQUIRED" ? MEMBERS_KEYS.reasonRequired
        : code === "REASON_TOO_LONG" ? MEMBERS_KEYS.reasonTooLong : null;
      setRenewalRefusalKey(key);
      if (!key) toast({ variant: "destructive", title: mTitle(copy, MEMBERS_KEYS.allowAction), description: describeFailure(err, "write") });
      else if (key === MEMBERS_KEYS.allowNoSeat) queryClient.invalidateQueries({ queryKey: ["/api/admin/collective/members"] });
    },
  });
  const trimmedRenewalReason = renewalReason.trim();
  const renewalReasonProblemKey = trimmedRenewalReason.length < REASON_MIN
    ? MEMBERS_KEYS.reasonRequired
    : trimmedRenewalReason.length > REASON_MAX ? MEMBERS_KEYS.reasonTooLong : null;

  const members = data?.items ?? [];

  return (
    <>
      <PageHeader
        title="Collective Members"
        description="Active Collective memberships — approved via admin application pipeline."
        breadcrumbs={[{ href: "/admin/dashboard", label: "Admin" }, { label: "Collective Members" }]}
      />
      <PageBody>
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Users className="h-4 w-4" />
            <span>{data?.count ?? 0} active member{(data?.count ?? 0) !== 1 ? "s" : ""}</span>
          </div>
          <Button variant="ghost" size="sm" onClick={() => refetch()} data-testid="button-refresh">
            <RefreshCw className="h-3.5 w-3.5 mr-1" /> Refresh
          </Button>
        </div>

        {/* v24.4 — Bootstrap member card (Shadie design gap). */}
        <Card className="mb-4" data-testid="card-bootstrap-member">
          <CardContent className="p-4">
            <div className="flex items-center gap-2 mb-2 text-sm font-medium">
              <UserPlus className="h-4 w-4" /> Bootstrap member
            </div>
            <p className="text-xs text-muted-foreground mb-3">
              Activate a Collective membership directly for an existing user (no application required).
            </p>
            <div className="flex items-end gap-2">
              <div className="flex-1">
                <Label htmlFor="bootstrap-email">User email</Label>
                <Input
                  id="bootstrap-email"
                  type="email"
                  className="mt-1"
                  value={bootstrapEmail}
                  onChange={(e) => setBootstrapEmail(e.target.value)}
                  placeholder="investor@firm.com"
                  data-testid="input-bootstrap-email"
                />
              </div>
              <Button
                onClick={() => bootstrapEmail.trim() && bootstrapMutation.mutate(bootstrapEmail.trim())}
                disabled={!bootstrapEmail.trim() || bootstrapMutation.isPending}
                data-testid="button-bootstrap-activate"
              >
                Activate
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-0">
            {isLoading && (
              <div className="p-8 text-center text-sm text-muted-foreground" data-testid="loading">Loading…</div>
            )}
            {isError && (
              <div className="p-8 text-center text-sm text-rose-600" data-testid="error">Failed to load members.</div>
            )}
            {!isLoading && !isError && members.length === 0 && (
              <div className="p-8 text-center text-sm text-muted-foreground" data-testid="empty">
                No active Collective members yet. Approve applications to add members.
              </div>
            )}
            {!isLoading && members.length > 0 && (
              <table className="w-full text-sm" data-testid="members-table">
                <thead>
                  <tr className="border-b bg-slate-50 text-left text-xs text-muted-foreground uppercase tracking-wide">
                    <th className="px-4 py-2">Name</th>
                    <th className="px-4 py-2">Email</th>
                    <th className="px-4 py-2">Tier</th>
                    <th className="px-4 py-2">Active Since</th>
                    <th className="px-4 py-2" data-testid="th-billing">{mTitle(copy, MEMBERS_KEYS.periodEnd)}</th>
                    <th className="px-4 py-2" data-testid="th-seat" title={mBody(copy, MEMBERS_KEYS.seatState)}>{mTitle(copy, MEMBERS_KEYS.seatState)}</th>
                    <th className="px-4 py-2">Status</th>
                    <th className="px-4 py-2">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {members.map((m) => (
                    <tr key={m.userId} className="border-b hover:bg-slate-50" data-testid={`row-${m.userId}`}>
                      <td className="px-4 py-2">
                        {/* W3.2 — the name slot must never render an email or a raw
                            "u_..." id; the server already resolves userName strictly,
                            but fall back to "Pending member" defensively here too. */}
                        <div className="font-medium" data-testid={`member-name-${m.userId}`}>
                          {m.userName && m.userName !== m.userId && !/^u_/.test(m.userName) && !m.userName.includes("@") ? m.userName : "Pending member"}
                        </div>
                        {/* The member id is a key, not display copy: it is not printed. The e-mail column carries the human contact. */}
                      </td>
                      <td className="px-4 py-2" data-testid={`member-email-${m.userId}`}>{m.userEmail && (m.userEmail !== m.userId || m.userEmail.includes("@")) ? m.userEmail : "—"}</td>
                      <td className="px-4 py-2 capitalize">{m.tier}</td>
                      <td className="px-4 py-2">{fmtDate(m.activatedAt)}</td>
                      <td className="px-4 py-2" data-testid={`member-billing-${m.userId}`}>
                        {(() => {
                          const end = periodEndDate(m.billing?.currentPeriodEnd);
                          if (!end) return <span className="text-muted-foreground">—</span>;
                          return (
                            <div className="space-y-1">
                              <div title={interpolate(mBody(copy, MEMBERS_KEYS.periodEnd), { date: end })} data-testid={`member-period-end-${m.userId}`}>{end}</div>
                              {m.billing?.cancelAtPeriodEnd && (
                                <Badge className="bg-amber-100 text-amber-900 border border-amber-200" title={mBody(copy, MEMBERS_KEYS.endsAtPeriodEnd)} data-testid={`member-ends-at-period-end-${m.userId}`}>
                                  {mTitle(copy, MEMBERS_KEYS.endsAtPeriodEnd)}
                                </Badge>
                              )}
                            </div>
                          );
                        })()}
                      </td>
                      <td className="px-4 py-2" data-testid={`member-seat-${m.userId}`}>
                        {m.seat ? (
                          <div className="space-y-1">
                            {m.seat.partnerLabel && (
                              <div className="text-xs" data-testid={`member-seat-partner-${m.userId}`}>
                                {interpolate(mBody(copy, MEMBERS_KEYS.partnerSeat), { partner: m.seat.partnerLabel })}
                              </div>
                            )}
                            {m.seat.state === "released" && (
                              <Badge className="bg-slate-100 text-slate-700 border border-slate-200" data-testid={`member-seat-released-${m.userId}`}>
                                {mTitle(copy, MEMBERS_KEYS.seatReleased)}
                              </Badge>
                            )}
                            {m.seat.renewedAfterRelease && (
                              <div className="text-xs text-muted-foreground" data-testid={`member-renewed-after-release-${m.userId}`}>
                                {mTitle(copy, MEMBERS_KEYS.renewedAfterRelease)}
                              </div>
                            )}
                          </div>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </td>
                      <td className="px-4 py-2">
                        <Badge className={m.status === "active" ? "bg-emerald-100 text-emerald-800 border border-emerald-200" : "bg-slate-100 text-slate-700 border border-slate-200"}>
                          {m.status}
                        </Badge>
                      </td>
                      <td className="px-4 py-2">
                        {m.seat?.state === "released" && !m.seat.renewalAllowed && (
                          <Button
                            size="sm"
                            variant="outline"
                            title={mBody(copy, MEMBERS_KEYS.allowAction)}
                            onClick={() => { setRenewalFor(m); setRenewalReason(""); setRenewalRefusalKey(null); }}
                            data-testid={`button-allow-renewal-${m.userId}`}
                          >
                            <CalendarCheck className="h-3.5 w-3.5 mr-1" />
                            {mTitle(copy, MEMBERS_KEYS.allowAction)}
                          </Button>
                        )}
                        {m.status === "active" && (
                          <Button
                            size="sm"
                            variant="ghost"
                            className="text-rose-600 hover:text-rose-700 hover:bg-rose-50"
                            disabled={deactivatingId === m.userId || deactivateMutation.isPending}
                            onClick={() => {
                              setDeactivatingId(m.userId);
                              deactivateMutation.mutate(m.userId);
                            }}
                            data-testid={`button-deactivate-${m.userId}`}
                          >
                            <UserX className="h-3.5 w-3.5 mr-1" />
                            {deactivatingId === m.userId ? "…" : "Deactivate"}
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </CardContent>
        </Card>
        {/* Wave C (R-C-10) — Allow renewal. The reason is required (3 to 500 characters) and is recorded
            with the administrator's name; the dialog states what the action does and does not do. */}
        <Dialog open={!!renewalFor} onOpenChange={(o) => { if (!o && !allowRenewalMutation.isPending) setRenewalFor(null); }}>
          <DialogContent data-testid="dialog-allow-renewal">
            <DialogHeader>
              <DialogTitle>{mTitle(copy, MEMBERS_KEYS.allowConfirm)}</DialogTitle>
              <DialogDescription>{mBody(copy, MEMBERS_KEYS.allowConfirm)}</DialogDescription>
            </DialogHeader>
            <div className="space-y-1.5">
              <Label htmlFor="allow-renewal-reason">{mTitle(copy, MEMBERS_KEYS.allowReason)}</Label>
              <p className="text-xs text-muted-foreground">{mBody(copy, MEMBERS_KEYS.allowReason)}</p>
              <Textarea
                id="allow-renewal-reason"
                rows={3}
                value={renewalReason}
                onChange={(e) => setRenewalReason(e.target.value)}
                data-testid="input-allow-renewal-reason"
              />
              {renewalReason.length > 0 && renewalReasonProblemKey && (
                <div className="text-xs text-rose-700" data-testid="text-allow-renewal-reason-problem">{mBody(copy, renewalReasonProblemKey)}</div>
              )}
              {renewalRefusalKey && (
                <div className="rounded-md border border-rose-200 bg-rose-50 p-2 text-sm text-rose-800" role="alert" data-testid="text-allow-renewal-refusal">{mBody(copy, renewalRefusalKey)}</div>
              )}
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setRenewalFor(null)} disabled={allowRenewalMutation.isPending} data-testid="button-allow-renewal-cancel">Cancel</Button>
              <Button
                disabled={renewalReasonProblemKey !== null || allowRenewalMutation.isPending}
                onClick={() => renewalFor && allowRenewalMutation.mutate({ userId: renewalFor.userId, chapterId: renewalFor.chapterId, reason: trimmedRenewalReason })}
                data-testid="button-allow-renewal-confirm"
              >
                {mTitle(copy, MEMBERS_KEYS.allowAction)}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </PageBody>
    </>
  );
}

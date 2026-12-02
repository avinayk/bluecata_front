/**
 * v25.49 Phase-3B — Consortium Partner Messages page.
 *
 * Reuses the shared comms MessagesPage component + the session-scoped
 * /api/comms/channels feed — NO parallel messaging backend. Visibility is
 * enforced server-side by channelIsVisibleToViewer (a partner only ever sees
 * channels they participate in / derive membership for), so a partner can never
 * read another partner's or another tenant's private threads. `hideHeader`
 * suppresses the shared component's investor/founder breadcrumb; PartnerShell
 * supplies the on-brand "Messages" header instead.
 *
 * W2M B2 — New-DM button + picker. Mirrors the founder Messages.tsx pattern
 * (GET /api/comms/users candidate list, POST /api/comms/dm/start on select)
 * but sourced from the comms users directory instead of the founder CRM,
 * since a partner has no CRM surface. Never assumes success without `ok`;
 * 403 (blocked) and 422 (contact_not_provisioned) render visible, actionable
 * copy instead of failing silently.
 */
import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { MessagesPage } from "@/components/comms/MessagesPage";
import { MessagingAudienceNotice } from "@/components/comms/MessagingAudienceNotice";
import { PartnerShell } from "@/components/partner/PartnerShell";
import { useRequirePartnerRole } from "@/lib/partner/useRequirePartnerRole";
import { PartnerBootstrapState } from "@/components/partner/PartnerBootstrapState";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Plus, Search, MessageSquare } from "lucide-react";
import { apiRequest, ApiError } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { describeFailure } from "@/lib/failureMessage";
/* Release 26.96.0 — the opening lines and the two done messages are read from the guidance records. */
import { usePartnerText } from "@/lib/partnerWorkspaceText";
import { PartnerPageIntro } from "@/components/partner/PartnerPageNote";

/* WAVE 144 · ITEM 4 — the messaging directory payload is SCOPED to identity for
   addressing (server/commsStore.ts:3382). `location?: string` was declared here
   and never read; the server no longer sends it, along with the subject's
   `capTables` and `capavateAngelNetwork`. A field declared on a wire type is an
   invitation to render it, so the declaration goes with the field. */
type CommsUser = {
  id: string;
  legalName: string;
  visibility?: { screenName?: string };
  roles?: string[];
};

export default function PartnerMessages() {
  const role = useRequirePartnerRole();
  /* Release 26.96.0 — no record is requested before the partner identity is known. */
  const t = usePartnerText(
    ["messages.intro", "messages.connect_accepted_done", "messages.connect_declined_done"],
    role.ready && !!role.identity,
  );
  const { toast } = useToast();
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerQuery, setPickerQuery] = useState("");
  /* WAVE 18 CP-MSG-05 — a rate-limited send is a FAIL-CLOSED state and has to
     stay on screen. A toast is gone in four seconds and takes the retry window
     with it, which leaves the partner clicking a button that keeps failing for
     reasons they can no longer read. The server's own `retryAfterMs` is the
     only source of the wait; we never invent one. */
  const [rateLimitedUntil, setRateLimitedUntil] = useState<number | null>(null);

  const usersQ = useQuery<CommsUser[]>({
    queryKey: ["/api/comms/users"],
    queryFn: async () => (await apiRequest("GET", "/api/comms/users")).json(),
    enabled: pickerOpen,
  });

  // W2M B2 — never assume success without `ok`; 403/422 get visible,
  // actionable copy instead of a silent failure.
  const startDm = useMutation({
    mutationFn: async (targetUserId: string) => {
      const r = await apiRequest("POST", "/api/comms/dm/start", { targetUserId });
      return (await r.json()) as { ok: boolean; channelId?: string };
    },
    onSuccess: (data) => {
      setPickerOpen(false);
      /* A send that got through means the window has reopened. */
      setRateLimitedUntil(null);
      if (!data.ok || !data.channelId) {
        toast({
          title: "Could not start message",
          description: "This contact isn't available to message yet.",
          variant: "destructive",
        });
      }
    },
    onError: (e: unknown) => {
      setPickerOpen(false);
      if (e instanceof ApiError && e.status === 429) {
        /* `retryAfterMs` comes from the limiter (`server/lib/rateLimit.ts`
           429 body). If the payload is not the shape we expect we show the
           refusal WITHOUT a countdown rather than guess a number. */
        const payload = e.payload as { retryAfterMs?: unknown } | null;
        const ms =
          payload && typeof payload.retryAfterMs === "number" && payload.retryAfterMs > 0
            ? payload.retryAfterMs
            : null;
        setRateLimitedUntil(ms === null ? 0 : Date.now() + ms);
        toast({ title: "Too many messages — please slow down", variant: "destructive" });
        return;
      }
      if (e instanceof ApiError && e.status === 403) {
        toast({ title: "You can't message this person", variant: "destructive" });
        return;
      }
      if (e instanceof ApiError && e.status === 422) {
        toast({
          title: "Contact must accept their invitation first",
          description: e.message,
          variant: "destructive",
        });
        return;
      }
      const msg = describeFailure(e, "write", "Could not start the message.");
      toast({ title: "Failed to start message", description: msg, variant: "destructive" });
    },
  });

  if (!role.ready || !role.identity) return <PartnerBootstrapState role={role} />;
  const me = role.identity;

  const filteredUsers = (usersQ.data ?? []).filter((u) => {
    const q = pickerQuery.trim().toLowerCase();
    if (!q) return true;
    const screenName = u.visibility?.screenName ?? "";
    return u.legalName.toLowerCase().includes(q) || screenName.toLowerCase().includes(q);
  });

  /* Release 26.96.0 — the words that go into an attribute are read here, above the markup,
     so that no record name stands as a literal inside an attribute. Same words, same places. */
  const introTitle = t.title("messages.intro");
  const introBody = t.body("messages.intro");

  return (
    <PartnerShell title="Messages" tier={me.tier} subRole={me.subRole} partnerName={me.identity.name}>
      <PartnerPageIntro title={introTitle} body={introBody} testid="messages-intro" />
      {rateLimitedUntil !== null && (
        <div
          className="mb-3 rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive"
          role="status"
          data-testid="partner-messages-rate-limited"
        >
          You&rsquo;ve sent too many messages in a short time. Your next message will go
          through
          {rateLimitedUntil > 0
            ? ` in about ${Math.max(1, Math.ceil((rateLimitedUntil - Date.now()) / 1000))} seconds.`
            : " shortly."}
        </div>
      )}

      {/* CP2775 B10-2 — members' connect requests addressed to this firm. */}
      <ConnectRequestsPanel canRespond={me.subRole === "managing_partner" || me.subRole === "associate"} doneText={t} />

      <div className="mb-3 flex items-center justify-end">
        <Button
          size="sm"
          className="bg-[hsl(0_100%_40%)] hover:bg-[hsl(0_100%_32%)] text-white h-8"
          onClick={() => setPickerOpen(true)}
          data-testid="partner-new-dm-button"
        >
          <Plus className="h-3.5 w-3.5 mr-1" /> New message
        </Button>
      </div>

      <Dialog open={pickerOpen} onOpenChange={setPickerOpen}>
        <DialogContent className="max-w-lg" data-testid="partner-new-dm-picker">
          <DialogHeader>
            <DialogTitle className="text-sm">Start a new message</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="relative">
              <Search className="h-3.5 w-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={pickerQuery}
                onChange={(e) => setPickerQuery(e.target.value)}
                placeholder="Search by name…"
                className="h-9 pl-8 text-sm"
                autoFocus
                data-testid="partner-new-dm-search"
              />
            </div>
            <div className="max-h-72 overflow-y-auto divide-y divide-border rounded-md border border-border">
              {usersQ.isLoading && (
                <div className="p-3 text-xs text-muted-foreground">Loading contacts…</div>
              )}
              {/* CP2775 B9-1 — a failed contacts read is not "no eligible contacts". */}
              {!usersQ.isLoading && usersQ.isError && (
                <div className="p-3 text-xs text-rose-700 flex items-center justify-between" data-testid="partner-new-dm-contacts-error">
                  <span>Could not load contacts.</span>
                  <button type="button" className="underline" onClick={() => usersQ.refetch()} data-testid="partner-new-dm-contacts-retry">Retry</button>
                </div>
              )}
              {!usersQ.isLoading && !usersQ.isError && filteredUsers.length === 0 && (
                <div className="p-3 text-xs text-muted-foreground">No eligible contacts.</div>
              )}
              {filteredUsers.slice(0, 30).map((u) => (
                <button
                  key={u.id}
                  type="button"
                  className="w-full text-left p-2 text-xs hover:bg-muted flex items-center gap-2 disabled:opacity-50"
                  onClick={() => startDm.mutate(u.id)}
                  disabled={startDm.isPending}
                  data-testid={`partner-new-dm-pick-${u.id}`}
                >
                  <MessageSquare className="h-3 w-3 text-[hsl(0_100%_40%)]" />
                  <span className="font-medium">{u.legalName}</span>
                </button>
              ))}
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setPickerOpen(false)} data-testid="partner-new-dm-cancel">
              Cancel
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <MessagesPage role="investor" hideHeader emptyStateAudience="partner" />
      {/* WAVE 33 CP-MSG-01 — appended at the END as a SIBLING (guard rule 4).
          The empty recipient picker is a SHARED PLATFORM rule, so the identical
          component is mounted on the investor and founder Messages pages too. */}
      <MessagingAudienceNotice className="mt-4" />
    </PartnerShell>
  );
}


/* CP2775 B10-2 — the partner's inbox of Collective members' connect requests
   (`GET /api/partner/me/connect-requests`, respond via POST …/respond). A
   request is accepted or declined here; "answered" is recorded by the Q&A flow
   when the firm posts its answer. A failed read is an explicit unavailable
   line, never an empty inbox; the panel is silent when there are no requests. */
const CONNECT_STATUS_LABELS: Record<string, string> = { requested: "Requested", accepted: "Accepted", declined: "Declined", answered: "Answered", cancelled: "Cancelled" };
type ConnectRequest = { id: string; questionId: string; requesterUserId: string; message: string | null; status: string; declineReason: string | null; createdAt: string; respondedAt: string | null };
/* Release 26.96.0 — the two done messages of this panel, read by the page above its
   identity test and handed down, so the panel makes no guidance request of its own. */
type ConnectDoneKey = "messages.connect_accepted_done" | "messages.connect_declined_done";
type ConnectDoneText = { title(suffix: ConnectDoneKey): string; body(suffix: ConnectDoneKey): string };

function ConnectRequestsPanel({ canRespond, doneText }: { canRespond: boolean; doneText: ConnectDoneText }) {
  const { toast } = useToast();
  const q = useQuery<{ ok: boolean; requests: ConnectRequest[] }>({
    queryKey: ["/api/partner/me/connect-requests"],
    queryFn: async () => (await apiRequest("GET", "/api/partner/me/connect-requests")).json(),
    retry: false,
  });
  /* (W3 review Opus L4) — one reason per ROW, never shared across rows. */
  const [declineReason, setDeclineReason] = useState<Record<string, string>>({});
  const [showAll, setShowAll] = useState(false);
  const respond = useMutation({
    mutationFn: async (vars: { id: string; action: "accept" | "decline" }) =>
      (await apiRequest("POST", `/api/partner/me/connect-requests/${vars.id}/respond`, vars.action === "decline" ? { action: "decline", declineReason: (declineReason[vars.id] ?? "").trim() || undefined } : { action: "accept" })).json(),
    onSuccess: (reply: { ok?: unknown; request?: { status?: unknown } | null } | null, vars) => {
      setDeclineReason((m) => ({ ...m, [vars.id]: "" })); void q.refetch();
      /* Release 26.96.0 — said only when the reply confirms it, with the status the reply carries. */
      if (reply?.ok === true && reply.request?.status === "accepted") toast({ title: doneText.title("messages.connect_accepted_done"), description: doneText.body("messages.connect_accepted_done") });
      if (reply?.ok === true && reply.request?.status === "declined") toast({ title: doneText.title("messages.connect_declined_done"), description: doneText.body("messages.connect_declined_done") });
    },
    onError: (e: Error) => toast({ variant: "destructive", title: "Could not respond", description: describeFailure(e, "write") }),
  });
  if (q.isLoading) return null;
  if (q.isError) {
    return (
      <div className="mb-3 rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-900 flex items-center justify-between" data-testid="partner-connect-requests-unavailable">
        <span>Connect requests could not be loaded. Nothing is shown.</span>
        <button type="button" className="underline" onClick={() => q.refetch()}>Retry</button>
      </div>
    );
  }
  const all = q.data?.requests ?? [];
  const open = all.filter((r) => r.status === "requested" || r.status === "accepted");
  if (all.length === 0) return null;
  /* (W3 review Sol-08) — every OPEN request is always listed (open first); the
     settled history is behind "Show all". */
  const settled = all.filter((r) => !(r.status === "requested" || r.status === "accepted"));
  const rows = showAll ? [...open, ...settled] : open.length > 0 ? open : settled.slice(0, 5);
  return (
    <div className="mb-4 rounded-md border border-border p-3" data-testid="partner-connect-requests">
      <div className="flex items-center justify-between">
        <div className="text-sm font-medium">Connect requests from members</div>
        <span className="text-xs text-muted-foreground">
          {open.length} open · {all.length} total
          {settled.length > 0 && <button type="button" className="ml-2 underline" onClick={() => setShowAll((v) => !v)} data-testid="partner-connect-show-all">{showAll ? "Show open only" : "Show all"}</button>}
        </span>
      </div>
      <ul className="mt-2 space-y-2">
        {rows.map((r) => (
          <li key={r.id} className="text-xs flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-2" data-testid={`partner-connect-request-${r.id}`}>
            <span>
              <span className="font-medium">{CONNECT_STATUS_LABELS[r.status] ?? r.status.replace(/_/g, " ")}</span> · <a className="underline" href={`/collective/ask/${encodeURIComponent(r.questionId)}`} /* the route QuestionDetailPage resolves its id on (W3 R2 Sol) */ data-testid={`partner-connect-question-${r.id}`}>open the question</a> · {new Date(r.createdAt).toLocaleDateString()}
              {r.message ? <span className="text-muted-foreground"> — “{r.message}”</span> : null}
              {r.declineReason ? <span className="text-muted-foreground"> — declined: {r.declineReason}</span> : null}
            </span>
            {canRespond && r.status === "requested" && (
              <span className="flex items-center gap-1">
                <Input className="h-7 w-40 text-xs" placeholder="Decline reason (optional)" value={declineReason[r.id] ?? ""} onChange={(e) => setDeclineReason((m) => ({ ...m, [r.id]: e.target.value }))} data-testid={`partner-connect-decline-reason-${r.id}`} />
                <Button size="sm" variant="outline" className="h-7" disabled={respond.isPending} onClick={() => respond.mutate({ id: r.id, action: "accept" })} data-testid={`partner-connect-accept-${r.id}`}>Accept</Button>
                <Button size="sm" variant="ghost" className="h-7" disabled={respond.isPending} onClick={() => respond.mutate({ id: r.id, action: "decline" })} data-testid={`partner-connect-decline-${r.id}`}>Decline</Button>
              </span>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

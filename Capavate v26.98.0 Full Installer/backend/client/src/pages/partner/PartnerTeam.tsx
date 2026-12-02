/**
 * Team management page — managing_partner only can invite/remove.
 * Tier seat limit enforced server-side; UI shows seat utilization banner.
 */
import { useEffect, useRef, useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { PartnerShell } from "@/components/partner/PartnerShell";
import { useRequirePartnerRole, isManagingPartner } from "@/lib/partner/useRequirePartnerRole";
import { PartnerBootstrapState } from "@/components/partner/PartnerBootstrapState";
import { apiRequest, queryClient, ApiError } from "@/lib/queryClient";
/* Release 26.98.0 — "Remove" asks first, in the window every removal of the partner workspace uses. */
import { RemoveRecordDialog, RemoveRefusal, useRemoveRecordCopy } from "@/components/RemoveRecordDialog";
/* WAVE 214 · surface 3 — one literal, shared with the server that hashes it. */
import {
  WAVE214_PARTNER_TEAM_INVITE_AUTHORITY_STATEMENT,
  WAVE214_PARTNER_TEAM_INVITE_CONSEQUENCE,
} from "@shared/wave214ThirdPartyAuthorityCopy";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
/* v25.12 NH6 — surface invite + remove failures (seat limit, network, etc). */
import { useToast } from "@/hooks/use-toast";
/* v25.56 GROUP-D — client-side guard so a raw synthetic id can never render. */
import { safePersonDisplayName } from "@/lib/personName"; /* W3.2 — name slot must never render email/opaque id */
import { humanizeMachineKey } from "@/lib/partnerDisplay"; /* WAVE 128 - FINDING 3 */
import { fmtDayMonthYear } from "@/lib/format";
/* 2a — display/CRM titles (distinct from the 5 permission tiers). */
import { PARTNER_TITLES } from "@shared/partnerTitles";
import { describeFailure } from "@/lib/failureMessage";
/* Release 26.96.0 — the page's own wording is read from the partner workspace guidance records. */
import { usePartnerText } from "@/lib/partnerWorkspaceText";
import { PartnerPageIntro, PartnerPageLine } from "@/components/partner/PartnerPageNote";

/* v25.50 Phase 7 (7b) — comprehensive, properly-labeled positions list. The 5
   canonical values are enforced server-side (invite endpoint); this maps each to
   a human-readable label so the picker is self-explanatory. */
const POSITIONS: Array<{ value: string; label: string }> = [
  { value: "managing_partner", label: "Managing Partner" },
  { value: "associate", label: "Associate" },
  { value: "bd", label: "Business Development" },
  { value: "analyst", label: "Analyst" },
  { value: "viewer", label: "Viewer" },
];
/* Release 26.98.0 — what each access level can do is a stored sentence, one for each level. */
const ACCESS_LINE = {
  managing_partner: "team.access.managing_partner",
  associate: "team.access.associate",
  bd: "team.access.bd",
  analyst: "team.access.analyst",
  viewer: "team.access.viewer",
} as const;
const POSITION_LABELS: Record<string, string> = Object.fromEntries(POSITIONS.map((p) => [p.value, p.label]));
const positionLabel = (v: string) => POSITION_LABELS[v] ?? v;

/* 2a — the professional TITLES shown in the picker (18 per the QA slide). These
   are display/CRM metadata only; the ACCESS LEVEL below (the 5 permission tiers)
   is what the server enforces. Default title mirrors the default access level. */
const DEFAULT_TITLE = "Viewer";

type TeamMember = {
  id: string;
  userId: string;
  subRole: string;
  status: string;
  joinedAt: string;
  name: string | null;
  email: string | null;
  mobile: string | null;
  contactEmail: string | null;
  positionNote: string | null;
  /* 2a — display title (presentational); null when unset. */
  title: string | null;
};

/* Release 26.98.0 — the window that asks before a team member is removed. It is drawn on the first press of
   "Remove", so a page that is only looked at requests the same records as before. The server decides as before;
   the window says done only for a reply that names this person with the status removed. */
type TeamRemoveReply = { member?: { userId?: string; status?: string } | null } | null;

function TeamRemoveWindow(props: {
  target: { userId: string; label: string };
  open: boolean;
  onOpenChange: (open: boolean) => void;
  lastManagingPartnerBody: string;
  remove: (userId: string) => Promise<TeamRemoveReply>;
  onSettled: () => void;
}): JSX.Element {
  const copy = useRemoveRecordCopy("team_member", "partner");
  return (
    <RemoveRecordDialog<TeamRemoveReply>
      open={props.open}
      onOpenChange={props.onOpenChange}
      copy={{ ...copy, which: props.target.label }}
      onConfirm={async () => {
        try {
          return await props.remove(props.target.userId);
        } catch (e) {
          if (e instanceof ApiError && e.status === 409 && e.code === "LAST_MANAGING_PARTNER_CANNOT_BE_REMOVED") {
            throw new RemoveRefusal(props.lastManagingPartnerBody);
          }
          throw e;
        }
      }}
      confirmReply={(reply) => {
        const m = reply?.member;
        if (m == null || m.userId !== props.target.userId) return null;
        return m.status === "removed" ? { ok: true } : null;
      }}
      mapRefusal={(status, code) => (status === 404 && code === "TEAM_MEMBER_NOT_FOUND" ? "already_ended" : null)}
      onSettled={props.onSettled}
      testid="team-remove"
    />
  );
}

export default function PartnerTeam() {
  const role = useRequirePartnerRole();
  /* Release 26.96.0 — no key is requested until the partner identity is known. */
  const t = usePartnerText(
    [
      "team.intro",
      "team.invite_steps",
      "team.title_vs_access",
      "team.pending_empty",
      "team.link_box",
      "team.link_copied",
      "team.last_managing_partner",
      "team.access.managing_partner",
      "team.access.associate",
      "team.access.bd",
      "team.access.analyst",
      "team.access.viewer",
      "team.access.example",
      "team.roster_note",
    ],
    role.ready && !!role.identity,
  );
  /* w-partner F-new3 — `seatLimit` is the EFFECTIVE cap resolved server-side
     (per-partner override, else tier default). Optional so an older/cached
     response simply falls back to the previous count-only banner. */
  const q = useQuery<{ members: TeamMember[]; invitations: Array<{ id: string; invitedEmail: string; subRole: string; title?: string | null; expiresAt: string; redeemedAt: string | null }>; seatLimit?: number | null; seatLimitDisplay?: string; activeSeats?: number; activeSeatsSource?: "durable" | "ram_fallback"; pendingCount?: number; meta?: { duplicateSeatCount?: number } }>({
    queryKey: ["/api/partner/me/team"],
    enabled: role.ready,
    queryFn: async () => (await apiRequest("GET", "/api/partner/me/team")).json(),
  });
  const [email, setEmail] = useState("");
  const [subRole, setSubRole] = useState<string>("viewer");
  /* 2a — the chosen display title (from PARTNER_TITLES), separate from subRole. */
  const [title, setTitle] = useState<string>(DEFAULT_TITLE);
  /* Release 26.98.0 — the person the window names, kept from the press, and whether the window is open. */
  const [removeTarget, setRemoveTarget] = useState<{ userId: string; label: string } | null>(null);
  const [removeOpen, setRemoveOpen] = useState(false);

  /* v25.12 NH6 — toast helper. */
  const { toast } = useToast();
  /* WAVE 197 #52 — WRITE. Shared by the seat and invite mutations. */
  const onErr = (label: string) => (e: Error) =>
    toast({ variant: "destructive", title: `${label} failed`, description: describeFailure(e, "write") });

  /* v25.23 NH-R — the server returns a one-time `plainToken` on invite create.
     We surface it inline (with copy-to-clipboard) for 60s, then clear it. This
     is the ONLY time the raw token is ever shown. */
  const [issuedToken, setIssuedToken] = useState<{ email: string; plainToken: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const tokenTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearIssuedToken = () => {
    if (tokenTimerRef.current) {
      clearTimeout(tokenTimerRef.current);
      tokenTimerRef.current = null;
    }
    setIssuedToken(null);
    setCopied(false);
  };
  // Clean up the timer if the component unmounts while a token is showing.
  useEffect(() => () => { if (tokenTimerRef.current) clearTimeout(tokenTimerRef.current); }, []);

  /* WAVE 214 · surface 3 — the authority tick. A tick and not a typed name here:
     this invitation adds a colleague to the inviter's own firm, which is a weaker
     claim than creating an account for someone at another company, and the brief
     is explicit that the confirmation must be proportionate. */
  const [authorityConfirmed, setAuthorityConfirmed] = useState(false);

  const inviteMut = useMutation({
    /* v25.33 — apiRequest() throws ApiError on non-2xx, so the prior `if (!res.ok)`
       guard (here and in removeMut below) was unreachable dead code. The thrown
       ApiError reaches onError unchanged, preserving the failure toast. */
    mutationFn: async (): Promise<{ invitation: { invitedEmail: string }; plainToken: string }> => {
      const res = await apiRequest("POST", "/api/partner/me/team/invitations", {
        email, subRole, title,
        /* Sent verbatim so the server hashes the bytes actually rendered. */
        authorityConfirmed,
        authorityStatementShown: WAVE214_PARTNER_TEAM_INVITE_AUTHORITY_STATEMENT,
      });
      return res.json();
    },
    onSuccess: (data) => {
      setEmail("");
      /* WAVE 214 — the confirmation is per-invitee; it must not carry forward to
         the next person the inviter types in. */
      setAuthorityConfirmed(false);
      queryClient.invalidateQueries({ queryKey: ["/api/partner/me/team"] });
      // v25.23 NH-R — capture + surface the one-time plainToken.
      if (data?.plainToken) {
        setCopied(false);
        setIssuedToken({ email: data.invitation?.invitedEmail ?? "", plainToken: data.plainToken });
        if (tokenTimerRef.current) clearTimeout(tokenTimerRef.current);
        tokenTimerRef.current = setTimeout(() => clearIssuedToken(), 60_000);
      }
    },
    onError: onErr("Invite"),
  });
  const removeMut = useMutation({
    mutationFn: async (userId: string) => {
      const res = await apiRequest("DELETE", `/api/partner/me/team/${userId}`);
      return res.json();
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["/api/partner/me/team"] }),
  });

  /* v25.50 Phase 7 (7c) — edit a member's partner-local contact info. */
  const [editing, setEditing] = useState<TeamMember | null>(null);
  const [editMobile, setEditMobile] = useState("");
  const [editContactEmail, setEditContactEmail] = useState("");
  const [editPositionNote, setEditPositionNote] = useState("");
  const openEdit = (m: TeamMember) => {
    setEditing(m);
    setEditMobile(m.mobile ?? "");
    setEditContactEmail(m.contactEmail ?? "");
    setEditPositionNote(m.positionNote ?? "");
  };
  const contactMut = useMutation({
    mutationFn: async () => {
      if (!editing) throw new Error("No member selected");
      const res = await apiRequest("PATCH", `/api/partner/me/team/${editing.userId}/contact`, {
        mobile: editMobile,
        contactEmail: editContactEmail,
        positionNote: editPositionNote,
      });
      return res.json();
    },
    onSuccess: () => {
      setEditing(null);
      queryClient.invalidateQueries({ queryKey: ["/api/partner/me/team"] });
      toast({ title: "Contact updated" });
    },
    onError: onErr("Update contact"),
  });

  const copyToken = async () => {
    if (!issuedToken) return;
    const redeemUrl = `${window.location.origin}/auth/redeem-partner-invite/${issuedToken.plainToken}`;
    try {
      await navigator.clipboard.writeText(redeemUrl);
      setCopied(true);
    } catch {
      toast({ variant: "destructive", title: "Copy failed", description: "Select and copy the link manually." });
    }
  };

  if (!role.ready || !role.identity) return <PartnerBootstrapState role={role} />;
  const canInvite = isManagingPartner(role.identity.subRole);
  /* v25.16 NL4 — capture self id so we don't render Remove on the current user. */
  const selfUserId = role.identity.identity.userId;
  // v26.7.3 FIX-4 — the Team roster may collapse legacy duplicate identities
  // for presentation, so render the API's authoritative server count rather
  // than deriving a different seat total from display rows.
  /* WAVE 126 / FINDING 5 — THE COUNT MUST AGREE WITH THE LIST.
     The server count (`activeSeats`) counts SEAT records; the roster below
     collapses legacy duplicate identities into one row per person. When those
     two disagree the banner reads "2 of 2 seats" above a single member row,
     which on a client's screen is simply a wrong number. The roster is what the
     reader can see and count, so the roster wins: the displayed figure is now
     derived from the rows that are actually rendered. The server figure is not
     discarded — the surplus is what the consolidation note below reports. */
  const renderedMembers = q.data?.members ?? [];
  const activeCount = renderedMembers.filter((m) => m.status === "active").length;
  /* WAVE 229 — ONE QUANTITY, ONE DERIVATION: "pending invitations".
     This line used to read
       (q.data?.invitations ?? []).filter((i) => !i.redeemedAt).length
     — a SECOND derivation of a quantity the server already computes. The
     `invitations` array is built from a process-local RAM array; the Dashboard
     tile and the seat-limit enforcement path both use
     `countPendingByPartner()`, which reads the durable table and takes the
     higher of durable and RAM, because a restarted server or a second instance
     sees an empty RAM array. The two derivations could therefore disagree, and
     the banner was the one that under-reported — telling a partner at their cap
     that fewer invitations were outstanding than enforcement was counting.

     The banner now renders the enforcement figure. Where the server figure is
     absent (an older or cached response, or the request still in flight) it
     renders an em dash rather than a zero: an unmeasured pending count must not
     be shown as "0 pending", which is a fabricated reassurance about seat
     capacity. The identifier keeps its name so the banner's own copy is
     byte-unchanged. */
  const serverPendingCount = q.data?.pendingCount;
  const pendingCount: number | string = serverPendingCount ?? "\u2014";
  /* w-partner F-new3 — 9999 is the nexus/founding_member sentinel for "no cap"
     (adminContactsStore.ts:235 TIER_SEAT_LIMITS); rendering the digits would
     read as a real limit. */
  const seatLimit = q.data?.seatLimit;
  /* SPVW2778 F-5 (3 Nov live walkthrough: "1 of null seats"): the server answers `seatLimit: null` when no numeric cap
     applies and supplies the word to show in `seatLimitDisplay` ("Unlimited"); use it instead of printing null. */
  const seatLimitLabel = seatLimit === 9999 || seatLimit === null ? (q.data?.seatLimitDisplay || "Unlimited") : String(seatLimit);
  /* v25.23 NL-U — count active managing_partners in the rendered list. The
     destructive controls on the SOLE managing_partner must be disabled so the
     workspace is never orphaned (mirrors server FINDING-08 LAST_MANAGING_PARTNER
     guard). `status === "active"` is the rendered equivalent of `!deletedAt`. */
  const managingPartnerCount = (q.data?.members ?? []).filter(
    (m) => m.subRole === "managing_partner" && m.status === "active",
  ).length;
  /* Release 26.96.0 — the Pending invitations table lists nothing, and nothing says an invitation is open. */
  const pendingListShownEmpty =
    q.isSuccess &&
    Array.isArray(q.data?.invitations) &&
    !q.data.invitations.some((i) => !i.redeemedAt) &&
    !(typeof q.data.pendingCount === "number" && q.data.pendingCount > 0);
  /* Release 26.96.0 — the invite steps and the line on title and access level, read from their guidance
     records here and handed to their blocks below. */
  const inviteStepsTitle = t.title("team.invite_steps");
  const inviteStepsBody = t.body("team.invite_steps");
  const titleVsAccessBody = t.body("team.title_vs_access");
  /* Release 26.98.0 — the sentence of the access level now chosen, and the example under it. */
  const accessKey = ACCESS_LINE[subRole as keyof typeof ACCESS_LINE];
  const accessBody = accessKey ? t.body(accessKey) : "";
  const accessExampleBody = t.body("team.access.example");

  return (
    <PartnerShell title="Team" tier={role.identity.tier} subRole={role.identity.subRole} partnerName={role.identity.identity.name} status={role.identity.status ?? null}>
      {/* Release 26.96.0 — what this page is, for every role. */}
      <PartnerPageIntro testid="team-intro" title={t.title("team.intro")} body={t.body("team.intro")} />
      {/* w-partner F-new3 — show the cap the server actually enforces so a
          partner sees how close they are BEFORE the invite 403 fires (that toast
          is preserved; this only supplements it). The limit is never derived
          client-side: it comes from the team response, so a per-partner seat
          override is honoured. When it is absent we keep the old count-only
          copy rather than guessing a cap. */}
      <div className="mb-4 text-sm text-[var(--cv-color-text-secondary)]" data-testid="seat-banner">
        {seatLimit === undefined
          ? `${activeCount} active seats + ${pendingCount} pending invitations`
          : seatLimit === null || seatLimit === 9999
            ? `${activeCount} active seat${activeCount === 1 ? "" : "s"} · seat limit: ${seatLimitLabel} · ${pendingCount} pending`
            : `${activeCount} of ${seatLimitLabel} seats · ${pendingCount} pending`}
      </div>
      {/* CP2775 TM-03 (owner Q18 a, O-3) — ONE NUMBER, TWO DEFINITIONS, BOTH SHOWN.
          The roster shows PEOPLE (one row per member); the seat limit is enforced
          against SEAT RECORDS (`activeSeats`). When they differ — an earlier
          duplicate identity for the same person — say so, with both figures,
          instead of letting the banner disagree with enforcement. The admin
          resolves the duplicate with the identity tool; nothing is auto-merged. */}
      {q.data?.activeSeatsSource === "ram_fallback" ? (
        <div className="mb-4 rounded-md border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800" data-testid="billable-seats-unreadable">
          Your billable seat count could not be read from the durable record just now; the figure shown is a conservative fallback and is not compared with the roster.
        </div>
      ) : typeof q.data?.activeSeats === "number" && q.data.activeSeats !== activeCount && (
        <div className="mb-4 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900" data-testid="billable-seats-note">
          {activeCount} {activeCount === 1 ? "person" : "people"} · {q.data.activeSeats} billable {q.data.activeSeats === 1 ? "seat" : "seats"}.
          {q.data.activeSeats > activeCount
            ? "Your seat limit counts seat records, and some members hold more than one record. Ask Capavate to retire the extra records; nothing is merged automatically."
            : "Your seat limit counts seat records, and the roster shows more people than records. Ask Capavate to reconcile the seat records; nothing is merged automatically."}
        </div>
      )}
      {/* W3.5 — admin-only note when duplicate historical seats were collapsed
          server-side; the roster below always shows one row per member. */}
      {canInvite && (q.data?.meta?.duplicateSeatCount ?? 0) > 0 && (
        <div
          className="mb-4 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900"
          data-testid="duplicate-seat-warning"
        >
          {/* WAVE 126 / FINDING 1 — "cleanup required" is an admission about
              our own data hygiene and "hidden" invites the reader to wonder
              what else is. The roster shows one row per member, which is the
              correct roster and is what this sentence now says.
              Release 26.98.0: the sentence is the stored line
              `team.roster_note`. */}
          {t.body("team.roster_note")}
        </div>
      )}
      {/* v25.15 NM3b — explicit error + loading branches. */}
      {q.isLoading && <div className="text-sm text-[var(--cv-color-text-muted)] mb-2" data-testid="team-loading">Loading…</div>}
      {q.isError && (
        <div
          className="rounded-md border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900 mb-4"
          data-testid="team-error"
        >
          Could not load team. Please refresh and try again.
        </div>
      )}
      {canInvite && (
        <>
        {/* Release 26.96.0 — how inviting works, directly above the form and under the form's own condition. */}
        <PartnerPageIntro testid="team-invite-steps" title={inviteStepsTitle} body={inviteStepsBody} />
        <div className="flex flex-wrap gap-2 mb-6 bg-white p-3 rounded border items-end" data-testid="invite-form">
          <div className="flex flex-col gap-1">
            <label className="text-[10px] uppercase text-[var(--cv-color-text-muted)]">Email</label>
            <Input data-testid="invite-email" placeholder="member@example.com" value={email} onChange={(e) => setEmail(e.target.value)} className="max-w-xs" />
          </div>
          {/* 2a — TITLE (display/CRM): the QA professional titles. Presentational
              only; does NOT grant permissions. */}
          <div className="flex flex-col gap-1">
            <label className="text-[10px] uppercase text-[var(--cv-color-text-muted)]">Title</label>
            <select data-testid="invite-title" value={title} onChange={(e) => setTitle(e.target.value)} className="border rounded px-2 h-9 text-sm">
              {PARTNER_TITLES.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </div>
          {/* Access level = the 5 permission tiers the server enforces. */}
          <div className="flex flex-col gap-1">
            <label className="text-[10px] uppercase text-[var(--cv-color-text-muted)]">Access level</label>
            <select data-testid="invite-role" value={subRole} onChange={(e) => setSubRole(e.target.value)} className="border rounded px-2 h-9 text-sm" title={accessBody}>
              {POSITIONS.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
            </select>
          </div>
          {/* Release 26.96.0 — the hint of the level now chosen, printed (it was a hover only), then the line on
              title and access level. Both sit after the two lists.
              Release 26.98.0 — the hint is the stored sentence of the level, and an example stands under it. */}
          <div className="basis-full">
            <PartnerPageLine testid="invite-role-hint" body={accessBody} />
            <PartnerPageLine testid="invite-access-example" body={accessExampleBody} />
            <PartnerPageLine testid="invite-title-vs-access" body={titleVsAccessBody} />
          </div>
          {/* WAVE 214 · surface 3 — appended as a new static sibling inside the
              existing form; no existing label or button literal is edited
              (R143.1). The statement deliberately does not say an email is sent,
              because this route does not send one — it returns a link the inviter
              sends themselves (see the banner below). */}
          <div className="flex flex-col gap-1 basis-full" data-testid="invite-authority-block">
            <label className="flex items-start gap-2 text-xs">
              <input
                type="checkbox"
                data-testid="invite-authority-tick"
                checked={authorityConfirmed}
                onChange={(e) => setAuthorityConfirmed(e.target.checked)}
                className="mt-0.5"
              />
              <span data-testid="invite-authority-statement">{WAVE214_PARTNER_TEAM_INVITE_AUTHORITY_STATEMENT}</span>
            </label>
            <div className="text-[11px] text-[var(--cv-color-text-muted)] pl-6" data-testid="invite-authority-consequence">
              {WAVE214_PARTNER_TEAM_INVITE_CONSEQUENCE}
            </div>
          </div>
          <Button data-testid="invite-btn" disabled={!email || !authorityConfirmed || inviteMut.isPending} onClick={() => inviteMut.mutate()}>
            {inviteMut.isPending ? "Inviting…" : "Invite"}
          </Button>
        </div>
        </>
      )}
      {/* v25.23 NH-R — one-time invite-link surface. The raw token is shown ONCE
         on issuance; after copy/dismiss or 60s it is cleared from state and is
         unrecoverable. Without this, the inviter had no way to send the link. */}
      {issuedToken && (
        <div
          className="mb-6 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900"
          data-testid="invite-token-banner"
        >
          <div className="font-medium mb-1">{t.title("team.link_box", { email: issuedToken.email || "new member" })}</div>
          <div className="text-xs text-amber-800 mb-2">
            {t.body("team.link_box", { email: issuedToken.email || "new member" })}
          </div>
          <div className="flex gap-2 items-center">
            <Input
              readOnly
              value={`${window.location.origin}/auth/redeem-partner-invite/${issuedToken.plainToken}`}
              data-testid="invite-token-link"
              className="max-w-lg font-mono text-xs bg-white"
              onFocus={(e) => e.currentTarget.select()}
            />
            <Button size="sm" data-testid="invite-token-copy" onClick={copyToken}>
              {copied ? t.body("team.link_copied") : "Copy link"}
            </Button>
            <Button size="sm" variant="outline" data-testid="invite-token-dismiss" onClick={clearIssuedToken}>
              Dismiss
            </Button>
          </div>
        </div>
      )}
      <div className="bg-white rounded-lg border overflow-x-auto mb-6">
        <div className="px-3 py-2 text-xs uppercase text-[var(--cv-color-text-muted)] bg-[var(--cv-color-surface-2)]">Members</div>
        <table className="w-full text-sm" data-testid="members-table">
          <thead className="bg-[var(--cv-color-surface-2)]"><tr><th className="p-2 text-left">Member</th><th className="p-2 text-left">Contact</th><th className="p-2 text-left">Title</th><th className="p-2 text-left">Access</th><th className="p-2 text-left">Status</th><th className="p-2"></th></tr></thead>
          <tbody>
            {(q.data?.members ?? []).map((m) => (
              <tr key={m.id} className="border-t" data-testid={`member-${m.userId}`}>
                <td className="p-2">
                  {/* v25.50 Phase 7 (7a) — real name/email from users JOIN.
                     W3.2 — the NAME slot renders m.name (or "Pending member"); it
                     must never fall back to email. safePersonDisplayName is a
                     defensive client-side guard in case a future payload
                     regresses and puts an email/opaque id in `name`. Email stays
                     in its own separate line below. */}
                  {/* WAVE 126 / FINDING 5 — "Pending member" was applied on the
                      basis of a MISSING NAME, not of a pending status, so an
                      active signed-in Managing Partner whose name had not been
                      captured was labelled pending. The fallback now depends on
                      the member's actual status, which is the thing the label
                      claims to describe. */}
                  <div className="font-medium text-[var(--cv-color-text)]">
                    {safePersonDisplayName(m.name, m.status === "active" ? "Name not on file" : "Invitation pending")}
                  </div>
                  {m.email && <div className="text-xs text-[var(--cv-color-text-muted)]">{m.email}</div>}
                </td>
                <td className="p-2 text-xs text-[var(--cv-color-text-muted)]">
                  {m.mobile && <div>{m.mobile}</div>}
                  {m.contactEmail && <div>{m.contactEmail}</div>}
                  {m.positionNote && <div className="italic">{m.positionNote}</div>}
                  {!m.mobile && !m.contactEmail && !m.positionNote && <span className="text-[var(--cv-color-text-faint)]">No contact info</span>}
                </td>
                {/* 2a — Title (display/CRM) then Access (permission tier). */}
                <td className="p-2 text-[var(--cv-color-text-muted)]" data-testid={`member-title-${m.userId}`}>{m.title || <span className="text-[var(--cv-color-text-faint)]">—</span>}</td>
                <td className="p-2 text-[var(--cv-color-text-muted)]">{positionLabel(m.subRole)}</td>
                <td className="p-2 text-[var(--cv-color-text-muted)]">{humanizeMachineKey(m.status, "Status not recorded")}</td>
                <td className="p-2 text-right whitespace-nowrap">
                  {/* v25.50 Phase 7 (7c) — managing_partner may edit contact info. */}
                  {canInvite && m.status === "active" && (
                    <button
                      data-testid={`edit-contact-${m.userId}`}
                      className="text-[var(--cv-color-text-secondary)] text-xs mr-3 hover:text-[var(--cv-color-text)]"
                      onClick={() => openEdit(m)}
                    >
                      Edit
                    </button>
                  )}
                  {/* v25.16 NL4 — hide Remove on self to prevent workspace lock-out.
                     v25.16 NL3 — disable while a delete is in flight.
                     v25.23 NL-U — disable Remove on the SOLE active managing_partner
                     so the workspace is never orphaned; show an explanatory tooltip. */}
                  {canInvite && m.status === "active" && m.userId !== selfUserId && (() => {
                    const isLastManagingPartner =
                      m.subRole === "managing_partner" && managingPartnerCount <= 1;
                    const removeGreyedReason = isLastManagingPartner ? t.body("team.last_managing_partner") : undefined;
                    /* Release 26.98.0 — the window names the person as this row does: the same name, and the email when the row shows one. */
                    const shownName = safePersonDisplayName(m.name, m.status === "active" ? "Name not on file" : "Invitation pending");
                    const label = m.email ? `${shownName} (${m.email})` : shownName;
                    return (
                      <button
                        data-testid={`remove-${m.userId}`}
                        className="text-red-600 text-xs disabled:opacity-50 disabled:cursor-not-allowed"
                        disabled={removeMut.isPending || isLastManagingPartner}
                        title={removeGreyedReason}
                        data-disabled-reason={isLastManagingPartner ? "last_managing_partner" : undefined}
                        onClick={() => { if (!isLastManagingPartner) { setRemoveTarget({ userId: m.userId, label }); setRemoveOpen(true); } }}
                      >
                        Remove
                      </button>
                    );
                  })()}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="bg-white rounded-lg border overflow-x-auto">
        <div className="px-3 py-2 text-xs uppercase text-[var(--cv-color-text-muted)] bg-[var(--cv-color-surface-2)]">Pending invitations</div>
        <table className="w-full text-sm" data-testid="invitations-table">
          <thead className="bg-[var(--cv-color-surface-2)]"><tr><th className="p-2 text-left">Email</th><th className="p-2 text-left">Title</th><th className="p-2 text-left">Access</th><th className="p-2 text-left">Expires</th></tr></thead>
          <tbody>
            {(q.data?.invitations ?? []).filter((i) => !i.redeemedAt).map((i) => (
              <tr key={i.id} className="border-t" data-testid={`invite-${i.id}`}>
                <td className="p-2">{i.invitedEmail}</td>
                <td className="p-2 text-[var(--cv-color-text-muted)]">{i.title || <span className="text-[var(--cv-color-text-faint)]">—</span>}</td>
                <td className="p-2 text-[var(--cv-color-text-muted)]">{positionLabel(i.subRole)}</td>
                {/* v25.16 NM7 — guard against null expiresAt. */}
                <td className="p-2 text-[var(--cv-color-text-muted)]">{fmtDayMonthYear(i.expiresAt)}</td>
              </tr>
            ))}
            {/* Release 26.96.0 — one line when the table lists nothing: after the mapped rows, as the last row, and
                only when the team read succeeded, the invitations are a list, none of them is unredeemed, and the
                count of pending invitations is not a number above zero. */}
            {pendingListShownEmpty && (
              <tr className="border-t" data-testid="pending-empty">
                <td colSpan={4} className="p-2 text-[var(--cv-color-text-muted)]">{t.body("team.pending_empty")}</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {/* v25.50 Phase 7 (7c) — contact edit dialog (managing_partner only). */}
      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40" data-testid="edit-contact-dialog">
          <div className="bg-white rounded-lg border shadow-lg w-full max-w-md p-5">
            <div className="text-base font-semibold text-[var(--cv-color-text)] mb-1">Edit contact</div>
            <div className="text-xs text-[var(--cv-color-text-muted)] mb-4">{editing.name || editing.userId}</div>
            <label className="block text-xs text-[var(--cv-color-text-secondary)] mb-1">Mobile</label>
            <Input data-testid="edit-mobile" value={editMobile} onChange={(e) => setEditMobile(e.target.value)} placeholder="+1 555 000 0000" className="mb-3" />
            <label className="block text-xs text-[var(--cv-color-text-secondary)] mb-1">Contact email</label>
            <Input data-testid="edit-contact-email" value={editContactEmail} onChange={(e) => setEditContactEmail(e.target.value)} placeholder="name@example.com" className="mb-3" />
            <label className="block text-xs text-[var(--cv-color-text-secondary)] mb-1">Position note</label>
            <Input data-testid="edit-position-note" value={editPositionNote} onChange={(e) => setEditPositionNote(e.target.value)} placeholder="e.g. Head of Deal Flow" className="mb-4" />
            <div className="flex justify-end gap-2">
              <Button variant="outline" size="sm" data-testid="edit-contact-cancel" onClick={() => setEditing(null)}>Cancel</Button>
              <Button size="sm" data-testid="edit-contact-save" disabled={contactMut.isPending} onClick={() => contactMut.mutate()}>
                {contactMut.isPending ? "Saving…" : "Save"}
              </Button>
            </div>
          </div>
        </div>
      )}
      {removeTarget !== null && (
        <TeamRemoveWindow
          target={removeTarget}
          open={removeOpen}
          onOpenChange={setRemoveOpen}
          lastManagingPartnerBody={t.body("team.last_managing_partner")}
          remove={(userId) => removeMut.mutateAsync(userId)}
          onSettled={() => { queryClient.invalidateQueries({ queryKey: ["/api/partner/me/team"] }); }}
        />
      )}
    </PartnerShell>
  );
}

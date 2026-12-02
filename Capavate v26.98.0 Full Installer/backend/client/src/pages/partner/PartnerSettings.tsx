/**
 * Foundation Build — Partner Settings page.
 * Tabs: Profile, Localization, Notifications.
 * CP2775 ST-02 (owner Q6 a, 26 Oct 2026): the dormant Branding (white-label) tab
 * code was REMOVED. It had been hidden since v25.50 Phase 7 (11c) and nothing
 * on the platform rendered a partner's logo or colour; the server still refuses
 * the four white-label keys (`partnerRoutes.ts` workspace-settings PATCH), so a
 * stale client cannot write them either. Recorded removal — not a silent drop.
 */
import { useState } from "react";
import { PartnerReferralNoticeSettings } from "@/components/partner/CompanyReferralRequests";
import { VerificationProviderCard } from "@/components/partner/VerificationProviderCard";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiRequest, ApiError } from "@/lib/queryClient";
import { useRequirePartnerRole } from "@/lib/partner/useRequirePartnerRole";
import { PartnerBootstrapState } from "@/components/partner/PartnerBootstrapState";
import { PartnerShell } from "@/components/partner/PartnerShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
/* w-partner F5-real — free-text bio field. */
import { Textarea } from "@/components/ui/textarea";
import { Card } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
/* v25.12 NH11 — toast settings save failures in addition to the inline error
 * shown elsewhere on the page. */
import { useToast } from "@/hooks/use-toast";
/* v25.50 Phase 7 (11) — canonical master lists replace the free-text region /
   currency fields, and back the expanded company-profile subset. */
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { COUNTRIES } from "@/lib/profile/data/countries";
import { buildCurrencyOptions } from "@/lib/currencyOptions";
import { describeFailure } from "@/lib/failureMessage";
/* Release 26.96.0 — the page's own wording is read from the partner workspace guidance records. */
import { usePartnerText } from "@/lib/partnerWorkspaceText";
import { PartnerPageLine } from "@/components/partner/PartnerPageNote";
/* Wave C (R-C-4) — the Collective seat card. Every sentence comes from a seeded
   guidance record; the fallback module keeps each label while no approved record
   can be read. */
import { guidanceBody, guidanceTitle, useGuidance, type GuidanceResult } from "@/lib/guidance";
import { COLLECTIVE_WAVE_C_SEED } from "@/lib/collectiveCopy.waveC.generated";
import { safePersonDisplayName } from "@/lib/personName";
import { Badge } from "@/components/ui/badge";
import {
  AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
/* WAVE 221 — copy comes from the wave's shared module (fitToGate'd), not retyped. */
import {
  wave221SwitchLabel,
  wave221ConsequenceLine,
  wave221PlainStatement,
  wave221NoRetrospectionLine,
  wave221StateLine,
} from "@shared/wave221BenchmarkingOptOutCopy";


const CURRENCY_OPTIONS = buildCurrencyOptions();

type Settings = {
  displayName?: string;
  /* v25.50 Phase 7 (11a) — expanded company-profile subset (persists in the
     workspace-settings JSON blob; the server patch is spread-based). */
  legalName?: string;
  website?: string;
  addressLine1?: string;
  city?: string;
  country?: string;
  regionCode?: string;
  /* w-partner F5-real — bio + public contact details. No server change: the
     settings PATCH gates only the four white-label keys and spreads everything
     else into the schemaless settings blob (partnerRoutes.ts:1430-1439).
     `bio` is free text and is rendered as TEXT only — never as HTML. */
  bio?: string;
  contactEmail?: string;
  contactPhone?: string;
  preferredPayoutCurrency?: string;
  notifications?: { weeklyDigest?: boolean; newClientAlert?: boolean };
};

/* ════════════════════════════════════════════════════════════════════════════
 * WAVE C · R-C-4 — THE COLLECTIVE SEAT CARD.
 *
 * One person from the partner's team may hold the partner's Collective seat.
 * The card sits OUTSIDE the profile form and the Save Changes button: it has its
 * own reads and its own two actions (nominate, release), each saved on its own,
 * so a half-edited profile is never submitted by nominating someone and a
 * nomination is never lost by leaving the profile unsaved.
 *
 * - Shown only to the managing partner. The query is not even issued for the
 *   other sub-roles, and a `{ visible: false }` answer renders nothing.
 * - The nominee is chosen by display name from the partner's own team. The id
 *   is only the option value; it is never printed.
 * - Nomination is disabled, with the reason beside it, when the server says the
 *   partner cannot nominate (no active company, a test partner, a seat already
 *   held, ...). The server stays the authority: every refusal code it answers is
 *   mapped to its guidance sentence below.
 * - Release asks for a reason (3 to 500 characters) in a confirmation dialog.
 * ════════════════════════════════════════════════════════════════════════════ */
const SEAT_KEYS = {
  title: "collective.seat.card_title",
  help: "collective.seat.card_help",
  nominate: "collective.seat.nominate",
  release: "collective.seat.release",
  releaseConfirm: "collective.seat.release_confirm",
  noneHeld: "collective.seat.none_held",
  stateOpen: "collective.seat.state_open",
  stateAwaiting: "collective.seat.state_awaiting_payment",
  stateActive: "collective.seat.state_active",
  stateNone: "collective.seat.state_none",
  noActiveCompanies: "collective.seat.no_active_companies",
  testPartner: "collective.seat.test_partner",
  alreadyHeld: "collective.seat.already_held",
  userAlreadySeated: "collective.seat.user_already_seated",
  notTeamMember: "collective.seat.nominee_not_team_member",
  notHeld: "collective.seat.not_held",
  /* Accepted by the lead at integration (seeded then); read from the guidance record until the generated fallback carries it. */
  partnerNotActive: "collective.seat.partner_not_active",
  /* Partner-audience release-reason label. Not in the generated fallback yet;
     until it is seeded, the admin sentence (true for the partner too) is the fallback. */
  releaseReason: "collective.seat.release_reason",
  reasonRequired: "collective.admin.reason_required",
  reasonTooLong: "collective.admin.reason_too_long",
  /* Phase 5a fold (review C 2): the read-failure banner and its retry control. */
  readRetry: "collective.seat.read_retry",
} as const;

/** The refusal codes the seat routes answer (WC_INTERFACES.md section 2), mapped to their guidance key. */
const SEAT_REFUSAL_KEY: Readonly<Record<string, string>> = {
  PARTNER_NO_ACTIVE_COMPANIES: SEAT_KEYS.noActiveCompanies,
  PARTNER_NOT_ACTIVE: SEAT_KEYS.partnerNotActive,
  TEST_PARTNER: SEAT_KEYS.testPartner,
  SEAT_ALREADY_HELD: SEAT_KEYS.alreadyHeld,
  USER_ALREADY_SEATED: SEAT_KEYS.userAlreadySeated,
  NOMINEE_NOT_TEAM_MEMBER: SEAT_KEYS.notTeamMember,
  SEAT_NOT_HELD: SEAT_KEYS.notHeld,
  REASON_REQUIRED: SEAT_KEYS.reasonRequired,
  REASON_TOO_LONG: SEAT_KEYS.reasonTooLong,
};

const SEAT_REASON_MIN = 3;
const SEAT_REASON_MAX = 500;

type SeatApplicationState = "open" | "awaiting_payment" | "active" | "none";
type SeatResponse =
  | { visible: false }
  | {
      visible: true;
      seat: null | { status: string; nomineeName: string | null; nominatedAt: string | null; applicationState: SeatApplicationState | string };
      canNominate: boolean;
      cannotNominateReason?: string;
      activeCompanyCount: number;
    };
type SeatTeamMember = { id: string; userId: string; name: string | null; email: string | null; status: string };

function seatSeed(key: string): string {
  const rec = COLLECTIVE_WAVE_C_SEED[key];
  return rec ? rec.body : "";
}
function seatBody(g: GuidanceResult, key: string): string {
  return guidanceBody(g, key, seatSeed(key));
}
function seatTitle(g: GuidanceResult, key: string): string {
  const rec = COLLECTIVE_WAVE_C_SEED[key];
  return guidanceTitle(g, key, rec ? (rec.title ?? rec.body) : "");
}
const SEAT_RELEASE_REASON_FALLBACK_KEY = "collective.admin.seat_release.reason";
function seatStateKey(state: string): string {
  if (state === "open") return SEAT_KEYS.stateOpen;
  if (state === "awaiting_payment" || state === "pending_payment" || state === "approved") return SEAT_KEYS.stateAwaiting;
  if (state === "active") return SEAT_KEYS.stateActive;
  return SEAT_KEYS.stateNone;
}

export function CollectiveSeatCard({ enabled }: { enabled: boolean }) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const guidance = useGuidance(Object.values(SEAT_KEYS), { audience: "partner" });
  const [nominee, setNominee] = useState("");
  const [releaseOpen, setReleaseOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [refusalKey, setRefusalKey] = useState<string | null>(null);

  const seatQ = useQuery<SeatResponse>({
    queryKey: ["/api/partner/me/collective-seat"],
    enabled,
    retry: false,
    queryFn: async () => (await apiRequest("GET", "/api/partner/me/collective-seat")).json(),
  });
  const visible = seatQ.data?.visible === true;
  const held = visible && (seatQ.data as Extract<SeatResponse, { visible: true }>).seat?.status === "held";
  const teamQ = useQuery<{ members: SeatTeamMember[] }>({
    queryKey: ["/api/partner/me/team", "seat-nominee"],
    enabled: enabled && visible && !held,
    retry: false,
    queryFn: async () => (await apiRequest("GET", "/api/partner/me/team")).json(),
  });

  const refresh = () => qc.invalidateQueries({ queryKey: ["/api/partner/me/collective-seat"] });
  const refusalFrom = (e: unknown): string | null => {
    const code = e instanceof ApiError ? e.code : null;
    return code && SEAT_REFUSAL_KEY[code] ? SEAT_REFUSAL_KEY[code] : null;
  };
  const nominateMut = useMutation({
    mutationFn: async (userId: string) => (await apiRequest("PUT", "/api/partner/me/collective-seat", { userId })).json(),
    onSuccess: () => { setNominee(""); setRefusalKey(null); refresh(); },
    onError: (e: Error) => {
      const key = refusalFrom(e);
      setRefusalKey(key);
      if (!key) toast({ variant: "destructive", title: seatTitle(guidance, SEAT_KEYS.nominate), description: describeFailure(e, "write") });
      refresh();
    },
  });
  const releaseMut = useMutation({
    mutationFn: async (r: string) =>
      (await apiRequest("DELETE", "/api/partner/me/collective-seat", { reason: r })).json(),
    onSuccess: () => { setReleaseOpen(false); setReason(""); setRefusalKey(null); refresh(); },
    onError: (e: Error) => {
      const key = refusalFrom(e);
      setRefusalKey(key);
      if (!key) toast({ variant: "destructive", title: seatTitle(guidance, SEAT_KEYS.release), description: describeFailure(e, "write") });
      if (key === SEAT_KEYS.notHeld) { setReleaseOpen(false); refresh(); }
    },
  });

  if (!enabled) return null;
  /* A managing partner whose seat read failed is told so, with a retry; the card is never hidden silently. */
  if (seatQ.isError) {
    return (
      <Card className="p-4 space-y-3 mt-4" data-testid="collective-seat-card">
        <div className="text-sm font-medium" data-testid="collective-seat-title">{seatTitle(guidance, SEAT_KEYS.title)}</div>
        <div
          className="rounded-md border border-rose-200 bg-rose-50 p-3 text-sm text-rose-900 flex flex-wrap items-center justify-between gap-2"
          role="alert"
          data-testid="collective-seat-error"
        >
          <span data-testid="collective-seat-error-text"><strong>{seatTitle(guidance, SEAT_KEYS.readRetry)}</strong> {seatBody(guidance, SEAT_KEYS.readRetry)}</span>
          <Button size="sm" variant="outline" onClick={() => seatQ.refetch()} disabled={seatQ.isFetching} data-testid="collective-seat-retry">
            Retry
          </Button>
        </div>
      </Card>
    );
  }
  if (!visible) return null;
  const data = seatQ.data as Extract<SeatResponse, { visible: true }>;
  const seat = data.seat && data.seat.status === "held" ? data.seat : null;
  const cannotKey = !data.canNominate && data.cannotNominateReason ? SEAT_REFUSAL_KEY[data.cannotNominateReason] ?? null : null;
  /* When the server cannot nominate but names a code this page does not know,
     say it with the no-active-company sentence only if that is the cause;
     otherwise stay silent rather than print a code. */
  const members = (teamQ.data?.members ?? []).filter((m) => m.status === "active");
  const trimmedReason = reason.trim();
  const reasonProblemKey = trimmedReason.length === 0 || trimmedReason.length < SEAT_REASON_MIN
    ? SEAT_KEYS.reasonRequired
    : trimmedReason.length > SEAT_REASON_MAX ? SEAT_KEYS.reasonTooLong : null;
  const unnamed = seatSeed("collective.ledger.unnamed_member");

  return (
    <Card className="p-4 space-y-3 mt-4" data-testid="collective-seat-card">
      <div>
        <div className="text-sm font-medium" data-testid="collective-seat-title">{seatTitle(guidance, SEAT_KEYS.title)}</div>
        <p className="text-sm text-[var(--cv-color-text-muted)]" data-testid="collective-seat-description">{seatBody(guidance, SEAT_KEYS.title)}</p>
      </div>
      <p className="text-sm text-[var(--cv-color-text-muted)]" data-testid="collective-seat-help">{seatBody(guidance, SEAT_KEYS.help)}</p>

      {seat ? (
        <div className="rounded-md border p-3 space-y-2" data-testid="collective-seat-held">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="font-medium" data-testid="collective-seat-nominee">
              {safePersonDisplayName(seat.nomineeName, unnamed)}
            </div>
            <Badge variant="outline" data-testid="collective-seat-state">{seatTitle(guidance, seatStateKey(String(seat.applicationState)))}</Badge>
          </div>
          <p className="text-sm text-[var(--cv-color-text-muted)]" data-testid="collective-seat-state-text">
            {seatBody(guidance, seatStateKey(String(seat.applicationState)))}
          </p>
          <div>
            <Button
              size="sm"
              variant="outline"
              onClick={() => { setReason(""); setRefusalKey(null); setReleaseOpen(true); }}
              data-testid="collective-seat-release"
            >
              {seatTitle(guidance, SEAT_KEYS.release)}
            </Button>
          </div>
        </div>
      ) : (
        <div className="space-y-2" data-testid="collective-seat-open">
          <div className="text-sm" data-testid="collective-seat-none-held">{seatBody(guidance, SEAT_KEYS.noneHeld)}</div>
          <div className="flex flex-wrap items-end gap-2">
            <div className="flex flex-col gap-1">
              <Label>{seatTitle(guidance, SEAT_KEYS.nominate)}</Label>
              <Select value={nominee} onValueChange={setNominee} disabled={!data.canNominate || nominateMut.isPending}>
                <SelectTrigger className="min-w-64" data-testid="collective-seat-nominee-select">
                  <SelectValue placeholder={seatBody(guidance, SEAT_KEYS.nominate)} />
                </SelectTrigger>
                <SelectContent className="max-h-72">
                  {members.map((m) => (
                    <SelectItem key={m.userId} value={m.userId} data-testid={`collective-seat-option-${m.userId}`}>
                      {safePersonDisplayName(m.name, m.email && m.email.trim() ? m.email : unnamed)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <Button
              onClick={() => nominateMut.mutate(nominee)}
              disabled={!data.canNominate || !nominee || nominateMut.isPending}
              data-testid="collective-seat-nominate"
            >
              {seatTitle(guidance, SEAT_KEYS.nominate)}
            </Button>
          </div>
          {!data.canNominate && cannotKey && (
            <div
              className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900"
              role="status"
              data-testid="collective-seat-cannot-nominate"
            >
              {seatBody(guidance, cannotKey)}
            </div>
          )}
        </div>
      )}

      {refusalKey && (
        <div className="rounded-md border border-rose-200 bg-rose-50 p-3 text-sm text-rose-900" role="alert" data-testid="collective-seat-refusal">
          {seatBody(guidance, refusalKey)}
        </div>
      )}

      <AlertDialog open={releaseOpen} onOpenChange={(o) => { if (!releaseMut.isPending) setReleaseOpen(o); }}>
        <AlertDialogContent data-testid="collective-seat-release-dialog">
          <AlertDialogHeader>
            <AlertDialogTitle>{seatTitle(guidance, SEAT_KEYS.releaseConfirm)}</AlertDialogTitle>
            <AlertDialogDescription>{seatBody(guidance, SEAT_KEYS.releaseConfirm)}</AlertDialogDescription>
          </AlertDialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="collective-seat-release-reason">{guidanceBody(guidance, SEAT_KEYS.releaseReason, seatSeed(SEAT_RELEASE_REASON_FALLBACK_KEY))}</Label>
            <Textarea
              id="collective-seat-release-reason"
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              data-testid="collective-seat-release-reason"
            />
            {reasonProblemKey && reason.length > 0 && (
              <div className="text-xs text-rose-700" data-testid="collective-seat-release-reason-problem">{seatBody(guidance, reasonProblemKey)}</div>
            )}
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={releaseMut.isPending} data-testid="collective-seat-release-cancel">
              {/* The dialog is dismissed without releasing; the control keeps the
                  neutral word the other partner dialogs use. */}
              Cancel
            </AlertDialogCancel>
            <Button
              variant="destructive"
              disabled={reasonProblemKey !== null || releaseMut.isPending}
              onClick={() => releaseMut.mutate(trimmedReason)}
              data-testid="collective-seat-release-confirm"
            >
              {seatTitle(guidance, SEAT_KEYS.release)}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}

export default function PartnerSettings() {
  const role = useRequirePartnerRole();
  /* Release 26.96.0 — no key is requested until the partner identity is known. Named `pt` because the tab bar
     below already uses `t` for a tab's key. */
  const pt = usePartnerText(
    [
      "settings.saved",
      "settings.read_only",
      "settings.tab_localization",
      "settings.field.display_name_help",
      "settings.field.legal_name_help",
      "settings.field.bio",
      "settings.field.region",
      "settings.field.payout_currency",
    ],
    role.ready && !!role.identity,
  );
  const qc = useQueryClient();

  /* -------- WAVE 221 · benchmarking sharing for this partner firm -------- */
  const w221 = useQuery<{ ok: boolean; sharingEnabled: boolean; optOutAt: string | null }>({
    queryKey: ["/api/partner/me/benchmarking-sharing"],
  });
  /* Default OFF. While loading, or on failure, the control shows OFF rather than
     implying the firm's data is already being aggregated. */
  const w221SharingEnabled = w221.data?.sharingEnabled ?? false;
  const w221Mut = useMutation({
    mutationFn: async (sharingEnabled: boolean) => {
      const r = await apiRequest("PATCH", "/api/partner/me/benchmarking-sharing", { sharingEnabled });
      return r.json();
    },
    onSuccess: () => {
      /* Re-READ from the server rather than trusting what we think we wrote (§5.10). */
      qc.invalidateQueries({ queryKey: ["/api/partner/me/benchmarking-sharing"] });
    },
  });
  const [tab, setTab] = useState<"profile" | "localization" | "notifications">("profile");
  const [form, setForm] = useState<Settings>({});

  const { data, isLoading, isError, refetch } = useQuery<{ settings: Settings }>({
    /* v25.12 NL1 — explicit queryFn for robustness. */
    /* v25.15 NM8 — isError surfaced for explicit error UI. */
    queryKey: ["/api/partner/me/workspace-settings"],
    enabled: role.ready && !!role.identity,
    queryFn: async () => (await apiRequest("GET", "/api/partner/me/workspace-settings")).json(),
  });

  /* v25.12 NH11 — toast helper. */
  const { toast } = useToast();

  const save = useMutation({
    mutationFn: async (body: Settings) => {
      /* v25.33 — apiRequest() throws ApiError on non-2xx, so the former `if (!res.ok)`
         guard was unreachable dead code. The thrown ApiError reaches onError
         unchanged, preserving the "Settings save failed" toast. */
      const res = await apiRequest("PATCH", "/api/partner/me/workspace-settings", body);
      return res.json();
    },
    /* v25.16 NM1 — reset the dirty-form state after a successful save so
       subsequent saves don't re-submit the previous diff. */
    onSuccess: (reply: { settings?: unknown } | null | undefined) => {
      setForm({});
      qc.invalidateQueries({ queryKey: ["/api/partner/me/workspace-settings"] });
      /* Release 26.96.0 — say it worked only when the reply holds the saved settings: an object, not a list
         and not a bare value. */
      const saved = reply?.settings;
      if (typeof saved === "object" && saved !== null && !Array.isArray(saved)) {
        toast({ title: pt.title("settings.saved"), description: pt.body("settings.saved") });
      }
    },
    /* WAVE 197 #50 — WRITE. */
    onError: (e: Error) => toast({ variant: "destructive", title: "Settings save failed", description: describeFailure(e, "write") }),
  });

  if (!role.ready || !role.identity) return <PartnerBootstrapState role={role} />;
  const me = role.identity;
  const canWrite = me.subRole === "managing_partner";
  const settings = { ...(data?.settings ?? {}), ...form };

  /* GROUP E (E1) — non-blocking onboarding nudge. Lists the profile fields
     that are still blank so the partner can complete their profile. We only
     report what is genuinely empty — nothing is pre-filled or fabricated. */
  const isBlank = (v?: string) => !v || v.trim().length === 0;
  const missingProfileFields = [
    { label: "Legal Company Name", empty: isBlank(settings.legalName) },
    { label: "Website", empty: isBlank(settings.website) },
    { label: "Address", empty: isBlank(settings.addressLine1) },
  ].filter((f) => f.empty).map((f) => f.label);
  /* Release 26.96.0 — the read-only line and the two help lines, read from their guidance records here and
     handed to their blocks below. */
  const readOnlyTitle = pt.title("settings.read_only");
  const readOnlyBody = pt.body("settings.read_only");
  const displayNameHelp = pt.body("settings.field.display_name_help");
  const legalNameHelp = pt.body("settings.field.legal_name_help");

  return (
    <PartnerShell title="Settings" tier={me.tier} subRole={me.subRole} partnerName={me.identity.name} status={me.status ?? null}>
      <div className="flex gap-2 mb-4 border-b">
        {(["profile", "localization", "notifications"] as const)
          .map((t) => (
          <button
            key={t}
            data-testid={`partner-settings-tab-${t}`}
            onClick={() => setTab(t)}
            className={`px-3 py-2 text-sm capitalize ${tab === t ? "border-b-2 border-[var(--cv-color-primary)] text-[var(--cv-color-primary)] font-medium" : "text-[var(--cv-color-text-secondary)]"}`}
          >
            {t === "localization" ? <span className="normal-case">{pt.body("settings.tab_localization")}</span> : t}
          </button>
        ))}
      </div>
      {/* Release 26.96.0 — why the fields are grey, for everyone who is not a managing partner. Not on the
          Notifications tab, whose controls follow their own rules. */}
      {!canWrite && tab !== "notifications" && (
        <PartnerPageLine testid="settings-read-only" title={readOnlyTitle} body={readOnlyBody} />
      )}

      {isLoading && <div className="text-sm text-[var(--cv-color-text-muted)]" data-testid="settings-loading">Loading…</div>}
      {/* v25.15 NM8 — explicit error branch. */}
      {isError && (
        <div
          className="rounded-md border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900"
          data-testid="settings-error"
        >
          {/* CP2775 ST-01 — the server answers 503 SETTINGS_UNAVAILABLE when
              the authoritative row cannot be read; the form is locked so a save
              cannot overwrite settings nobody has seen. */}
          Could not load settings. Nothing can be changed until they load.
          <Button size="sm" variant="outline" className="ml-3" onClick={() => refetch()} data-testid="settings-retry">Retry</Button>
        </div>
      )}

      {tab === "profile" && (
        <Card className="p-4 space-y-3" data-testid="partner-settings-profile" aria-disabled={isError || undefined}>
          <fieldset disabled={isError} className="contents">
          {/* GROUP E (E1) — non-blocking onboarding nudge for an incomplete profile. */}
          {missingProfileFields.length > 0 && (
            <div
              className="rounded-md p-3 text-sm"
              style={{
                background: "var(--cv-color-warning-light)",
                border: "1px solid var(--cv-color-warning)",
                color: "var(--cv-color-text)",
                borderRadius: "var(--cv-radius-md)",
              }}
              data-testid="partner-settings-onboarding-nudge"
            >
              Complete your partner profile to help clients find you. Still to
              add: <strong>{missingProfileFields.join(", ")}</strong>.
            </div>
          )}
          {/* v25.50 Phase 7 (11a) — expanded editable profile: display name plus
             a CompanyProfile-taxonomy subset (legal name, website, address). */}
          <div>
            <Label>Display Name</Label>
            <Input
              value={settings.displayName ?? ""}
              onChange={(e) => setForm({ ...form, displayName: e.target.value })}
              disabled={!canWrite}
              data-testid="partner-settings-display-name"
            />
            <PartnerPageLine testid="partner-settings-display-name-help" body={displayNameHelp} />
          </div>
          <div>
            <Label>Legal Company Name</Label>
            <Input
              value={settings.legalName ?? ""}
              onChange={(e) => setForm({ ...form, legalName: e.target.value })}
              disabled={!canWrite}
              data-testid="partner-settings-legal-name"
            />
            <PartnerPageLine testid="partner-settings-legal-name-help" body={legalNameHelp} />
          </div>
          <div>
            <Label>Website</Label>
            <Input
              value={settings.website ?? ""}
              onChange={(e) => setForm({ ...form, website: e.target.value })}
              disabled={!canWrite}
              data-testid="partner-settings-website"
              placeholder="https://…"
            />
          </div>
          {/* w-partner F5-real — bio + public contact details. Rendered through
              React's text interpolation (auto-escaped); never dangerouslySetInnerHTML. */}
          <div>
            <Label>{pt.body("settings.field.bio")}</Label>
            <Textarea
              value={settings.bio ?? ""}
              onChange={(e) => setForm({ ...form, bio: e.target.value })}
              disabled={!canWrite}
              rows={4}
              data-testid="partner-settings-bio"
              placeholder="A short description of your firm…"
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label>Contact Email</Label>
              <Input
                value={settings.contactEmail ?? ""}
                onChange={(e) => setForm({ ...form, contactEmail: e.target.value })}
                disabled={!canWrite}
                data-testid="partner-settings-contact-email"
                placeholder="hello@example.com"
              />
            </div>
            <div>
              <Label>Contact Phone</Label>
              <Input
                value={settings.contactPhone ?? ""}
                onChange={(e) => setForm({ ...form, contactPhone: e.target.value })}
                disabled={!canWrite}
                data-testid="partner-settings-contact-phone"
              />
            </div>
          </div>
          <div>
            <Label>Address</Label>
            <Input
              value={settings.addressLine1 ?? ""}
              onChange={(e) => setForm({ ...form, addressLine1: e.target.value })}
              disabled={!canWrite}
              data-testid="partner-settings-address"
              placeholder="Street address"
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label>City</Label>
              <Input
                value={settings.city ?? ""}
                onChange={(e) => setForm({ ...form, city: e.target.value })}
                disabled={!canWrite}
                data-testid="partner-settings-city"
              />
            </div>
            <div>
              <Label>Country</Label>
              <Select
                value={settings.country ?? ""}
                onValueChange={(v) => { if (isError) return; setForm({ ...form, country: v }); }}
                disabled={!canWrite || isError} open={isError ? false : undefined}
              >
                <SelectTrigger data-testid="partner-settings-country"><SelectValue placeholder="Select country" /></SelectTrigger>
                <SelectContent className="max-h-72">
                  {COUNTRIES.map((c) => <SelectItem key={c.code} value={c.code}>{c.name} ({c.code})</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>
          </fieldset>
        </Card>
      )}

      {tab === "localization" && (
        <Card className="p-4 space-y-3" data-testid="partner-settings-localization">
          <fieldset disabled={isError} className="contents">
          {/* v25.50 Phase 7 (11b) — free-text region/currency → canonical dropdowns. */}
          <div>
            <Label>{pt.body("settings.field.region")}</Label>
            <Select
              value={settings.regionCode ?? ""}
              onValueChange={(v) => { if (isError) return; setForm({ ...form, regionCode: v }); }}
              disabled={!canWrite || isError} open={isError ? false : undefined}
            >
              <SelectTrigger data-testid="partner-settings-region"><SelectValue placeholder="Select region" /></SelectTrigger>
              <SelectContent className="max-h-72">
                {COUNTRIES.map((c) => <SelectItem key={c.code} value={c.code}>{c.name} ({c.code})</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>{pt.body("settings.field.payout_currency")}</Label>
            <Select
              value={settings.preferredPayoutCurrency ?? ""}
              onValueChange={(v) => { if (isError) return; setForm({ ...form, preferredPayoutCurrency: v }); }}
              disabled={!canWrite || isError} open={isError ? false : undefined}
            >
              <SelectTrigger data-testid="partner-settings-currency"><SelectValue placeholder="Select currency" /></SelectTrigger>
              <SelectContent className="max-h-72">
                {CURRENCY_OPTIONS.map((c) => <SelectItem key={c.code} value={c.code}>{c.code} — {c.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          </fieldset>
        </Card>
      )}


      {tab === "notifications" && (
        <Card className="p-4 space-y-3" data-testid="partner-settings-notifications">
          <fieldset disabled={isError} className="contents">
          <PartnerReferralNoticeSettings canWrite={canWrite} />
          {/* CP2775 NT-02 (owner Q3 b): the weekly digest and the new-client alert
              have NO sender on the server — the switches used to look live while
              nothing was ever sent. They are shown disabled with the honest state;
              the stored preference is kept and displayed, not discarded. */}
          <label className="flex items-center gap-2 text-[var(--cv-color-text-muted)]">
            <input
              type="checkbox"
              checked={settings.notifications?.weeklyDigest ?? false}
              readOnly
              disabled
              data-testid="partner-settings-weekly-digest"
            />
            Weekly digest email
            <span className="text-xs" data-testid="partner-settings-weekly-digest-note">— This email is not being sent; your preference is saved and applies when it is.</span>
          </label>
          <label className="flex items-center gap-2 text-[var(--cv-color-text-muted)]">
            <input
              type="checkbox"
              checked={settings.notifications?.newClientAlert ?? false}
              readOnly
              disabled
              data-testid="partner-settings-new-client-alert"
            />
            Alert on new client attribution
            <span className="text-xs" data-testid="partner-settings-new-client-alert-note">— This alert is not being sent; your preference is saved and applies when it is.</span>
          </label>
          </fieldset>
        </Card>
      )}

      {/* Release 26.96.0 — Save sits directly under the open tab's card, above the cards that save by
          themselves. The block is as it was. */}
      {canWrite && (
        <div className="mt-4">
          <Button
            onClick={() => save.mutate(form)}
            disabled={save.isPending || isError || Object.keys(form).length === 0}
            data-testid="partner-settings-save"
          >
            {save.isPending ? "Saving…" : "Save Changes"}
          </Button>
          {save.error && <div className="text-sm text-red-600 mt-2">{(save.error as Error).message}</div>}
        </div>
      )}

      {/* ---- WAVE 221 · benchmarking & matchmaking sharing for the partner firm ----
          Rendered unconditionally rather than inside a tab, and NOT gated on
          `canWrite`: R190.10 says users get to turn this off themselves, so hiding
          the control from a partner user would be exactly the restriction the ruling
          forbids. It has its own endpoint and saves immediately, so it does not ride
          on the workspace-settings PATCH accept-list — which is what keeps it out of
          the "HTTP 200 then serves the old value" failure mode (§5.10). */}
      <Card className="p-4 space-y-3" data-testid="w221-benchmarking-sharing">
        <div className="text-sm font-medium">Benchmarking &amp; matchmaking</div>
        <p className="text-sm text-[var(--cv-color-text-muted)]" data-testid="w221-statement">
          {wave221PlainStatement("partner")}
        </p>
        <label className="flex items-start gap-2 text-sm" data-testid="w221-label">
          <input
            type="checkbox"
            checked={w221SharingEnabled}
            onChange={(e) => w221Mut.mutate(e.target.checked)}
            disabled={w221Mut.isPending}
            data-testid="w221-sharing-switch"
          />
          {wave221SwitchLabel("partner")}
        </label>
        <p className="text-sm text-[var(--cv-color-text-muted)]" data-testid="w221-consequence">
          {wave221ConsequenceLine("partner")}
        </p>
        <p className="text-sm text-[var(--cv-color-text-muted)]" data-testid="w221-no-retrospection">
          {wave221NoRetrospectionLine()}
        </p>
        <p className="text-sm text-[var(--cv-color-text-muted)]" data-testid="w221-state">
          {wave221StateLine(!w221SharingEnabled)}
        </p>
      </Card>

      {/* Wave C (R-C-4) — the Collective seat card. Outside the profile form and
          the Save Changes button; managing partner only (the card reads nothing
          for any other sub-role). */}
      <CollectiveSeatCard enabled={canWrite} />

      {canWrite && <VerificationProviderCard />}

    </PartnerShell>
  );
}

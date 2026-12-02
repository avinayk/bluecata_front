/**
 * Sprint 29 KL-01 — Admin Company Detail (live profile data)
 *
 * Replaces hardcoded FOUNDER_PROFILE_FIELDS + MA_FIELDS with live data
 * from GET /api/admin/companies/:id/profile.
 *
 * Per-section "Edit" buttons open a Sheet drawer with inline field editing.
 * Save requires x-confirm: true (handled via custom fetch).
 * All fields are optional — empty values shown as "—".
 */

import { useEffect, useState } from "react";
import { useRoute, Link } from "wouter";
import { useQuery, useMutation } from "@tanstack/react-query";
import { PageBody, PageHeader } from "@/components/AppShell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetFooter,
  SheetClose,
} from "@/components/ui/sheet";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { Pencil, CheckCircle2 } from "lucide-react";
/* WAVE 24 · ITEM 2 — EN-2 company mark: compute + freeze (previously no UI caller). */
import { CompanyMarkPanel } from "@/components/admin/CompanyMarkPanel";
/* WAVE 36 · ROW 9 — GET /api/admin/founder-channels/:companyId had no client caller. */
import { FounderChannelsPanel } from "@/components/admin/FounderChannelsPanel";
/* The partner-link card and its Unlink window. Every sentence is a guidance
   record, with the bundled seed as the fallback. */
import { RemoveRecordDialog, RemoveSubjectChanged, useRemoveRecordCopy } from "@/components/RemoveRecordDialog";
import { guidanceBody, useGuidance } from "@/lib/guidance";
import { ADMIN_WAVE_E_SEED } from "@/lib/adminCopy.waveE.generated";
import { ADMIN_WAVE_G_SEED } from "@/lib/adminCopy.waveG.generated";
import { partyReferenceLabel } from "@/lib/partnerDisplay";

/* ============================================================
 * Types
 * ============================================================ */
interface CompanyFullRow {
  id: string;
  name: string;
  region: string;
  sector: string;
  stage: string;
  hq?: string | null;
}

interface CompanyOnboarding {
  state: "registered" | "pending" | "indeterminate" | "error";
  reason: string;
  ownerInvitation: { email?: string; invitedName: string | null; status: string; sentAt: string | null; expiresAt: string | null; acceptedAt: string | null } | null;
  registeredFounders: Array<{ userId: string; email: string; name: string | null; role: string }>;
}

/* GET /api/admin/companies/:id — the card reads `consortiumLink` only, and
   `company.companyId` to check the reply is about this page's company. */
type ConsortiumLink =
  | { status: "linked"; partnerId: string; partnerName: string | null; linkedAt: string }
  | { status: "none" }
  | { status: "unreadable" };
interface CompanyLinkReply {
  company?: {
    companyId?: string | null;
    companyName?: unknown; sector?: unknown; stage?: unknown; hq?: unknown; region?: unknown;
  } | null;
  consortiumLink?: ConsortiumLink | null;
  testData?: { marked?: unknown } | null;
}
/* DELETE …/consortium-partner — what the reply must carry to confirm the unlink. */
interface UnlinkReply {
  linkEnded?: unknown;
  partnerId?: unknown;
  founderList?: unknown;
  attribution?: unknown;
  engagement?: "clear" | "unconfirmed";
  company?: { companyId?: unknown } | null;
}
/* What the Unlink window is about, frozen when it opens. Refreshed values
   never enter the request. */
interface UnlinkTarget { companyId: string; partnerId: string; partnerLabel: string; linkedAt: string }

const UNLINK = "admin.company.unlink_partner.";
const UNLINK_CARD = `${UNLINK}card`;
const UNLINK_NONE = `${UNLINK}none`;
const UNLINK_UNREADABLE = `${UNLINK}unreadable`;
const UNLINK_FOUNDER_CLEAR = `${UNLINK}founder_clear`;
const UNLINK_FOUNDER_UNCONFIRMED = `${UNLINK}founder_unconfirmed`;
const UNLINK_ATTRIBUTION_CLEAR = `${UNLINK}attribution_clear`;
const UNLINK_ATTRIBUTION_UNCONFIRMED = `${UNLINK}attribution_unconfirmed`;
const UNLINK_ENGAGEMENT_CLEAR = "admin.company.unlink_partner.engagement_clear";
const UNLINK_ENGAGEMENT_UNCONFIRMED = "admin.company.unlink_partner.engagement_unconfirmed";
const UNLINK_CARD_KEYS = [
  UNLINK_CARD, UNLINK_NONE, UNLINK_UNREADABLE,
  UNLINK_FOUNDER_CLEAR, UNLINK_FOUNDER_UNCONFIRMED, UNLINK_ATTRIBUTION_CLEAR, UNLINK_ATTRIBUTION_UNCONFIRMED,
  UNLINK_ENGAGEMENT_CLEAR, UNLINK_ENGAGEMENT_UNCONFIRMED,
] as const;
/* The bundled words of both releases, the later one winning: the fallback of every line of this card. */
const UNLINK_SEED = { ...ADMIN_WAVE_E_SEED, ...ADMIN_WAVE_G_SEED };
/* The one line a company marked as test data shows at the top of the partner link card. */
const TEST_DATA_NOTICE_KEY = "admin.company.test_data_notice";

interface CompanyProfile {
  companyId: string;
  founderName?: string;
  founderEmail?: string;
  founderPhone?: string;
  hqAddress?: string;
  jurisdiction?: string;
  incorporationDate?: string;
  sector?: string;
  stage?: string;
  employees?: number;
  runwayMonths?: number;
  lastRaiseDate?: string;
  lastRaiseAmount?: number;
  valuationMinor?: number;
  equityIssuedPct?: number;
  dilutionPct?: number;
  advisorBoardSize?: number;
  esopPoolPct?: number;
  dataroomReadiness?: string;
  kycStatus?: string;
  kybStatus?: string;
  complianceScore?: number;
  healthScore?: number;
  regulatoryRegion?: string;
  board_size?: number;
  ma_active_flag?: boolean;
  ma_advisor_name?: string;
  ma_target_close_date?: string;
  ma_stage?: string;
  ma_buyer_pool_size?: number;
  ma_notes?: string;
  customFields?: Record<string, string>;
  version: number;
  updatedAt: string;
  updatedBy: string;
}

/* ============================================================
 * Field config
 * ============================================================ */
const PROFILE_SECTION: Array<{ key: keyof CompanyProfile; label: string; type?: string }> = [
  { key: "founderName", label: "Founder name" },
  { key: "founderEmail", label: "Founder email", type: "email" },
  { key: "founderPhone", label: "Founder phone", type: "tel" },
  { key: "hqAddress", label: "HQ address" },
  { key: "jurisdiction", label: "Jurisdiction" },
  { key: "incorporationDate", label: "Incorporation date", type: "date" },
  { key: "sector", label: "Sector" },
  { key: "stage", label: "Stage" },
  { key: "employees", label: "Employees", type: "number" },
  { key: "runwayMonths", label: "Runway (months)", type: "number" },
  { key: "lastRaiseDate", label: "Last raise date", type: "date" },
  { key: "lastRaiseAmount", label: "Last raise (minor units)", type: "number" },
  { key: "valuationMinor", label: "Valuation (minor units)", type: "number" },
  { key: "equityIssuedPct", label: "Equity issued (%)", type: "number" },
  { key: "dilutionPct", label: "Dilution (%)", type: "number" },
  { key: "advisorBoardSize", label: "Advisor board size", type: "number" },
  { key: "esopPoolPct", label: "ESOP pool (%)", type: "number" },
  { key: "dataroomReadiness", label: "Dataroom readiness" },
  { key: "kycStatus", label: "KYC status" },
  { key: "kybStatus", label: "KYB status" },
  { key: "complianceScore", label: "Compliance score", type: "number" },
  { key: "healthScore", label: "Health score", type: "number" },
  { key: "regulatoryRegion", label: "Regulatory region" },
  { key: "board_size", label: "Board size", type: "number" },
];

const MA_SECTION: Array<{ key: keyof CompanyProfile; label: string; type?: string }> = [
  { key: "ma_active_flag", label: "M&A active", type: "text" },
  { key: "ma_advisor_name", label: "Advisor name" },
  { key: "ma_target_close_date", label: "Target close date", type: "date" },
  { key: "ma_stage", label: "M&A stage" },
  { key: "ma_buyer_pool_size", label: "Buyer pool size", type: "number" },
  { key: "ma_notes", label: "M&A notes", type: "textarea" },
];

/* ============================================================
 * EditDrawer
 * ============================================================ */
interface EditDrawerProps {
  open: boolean;
  onClose: () => void;
  title: string;
  fields: Array<{ key: keyof CompanyProfile; label: string; type?: string }>;
  profile: CompanyProfile;
  companyId: string;
}

function EditDrawer({ open, onClose, title, fields, profile, companyId }: EditDrawerProps) {
  const { toast } = useToast();
  const [draft, setDraft] = useState<Record<string, string>>({});

  function setValue(key: string, val: string) {
    setDraft((d) => ({ ...d, [key]: val }));
  }

  function getVal(key: string): string {
    if (draft[key] !== undefined) return draft[key];
    const v = (profile as any)[key];
    if (v === undefined || v === null) return "";
    return String(v);
  }

  const saveMutation = useMutation({
    mutationFn: async () => {
      // Convert numeric fields back to numbers
      const patch: Record<string, unknown> = {};
      for (const f of fields) {
        if (draft[f.key] !== undefined) {
          const raw = draft[f.key];
          if (f.type === "number") {
            const n = raw === "" ? undefined : Number(raw);
            patch[f.key] = isNaN(n as number) ? undefined : n;
          } else {
            patch[f.key] = f.key === "sector" ? raw : raw === "" ? undefined : raw;
          }
        }
      }
      const res = await fetch(`/api/admin/companies/${companyId}/profile`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", "x-confirm": "true" },
        body: JSON.stringify(patch),
      });
      if (!res.ok) throw new Error((await res.json()).error ?? "Save failed");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/companies", companyId, "profile"] });
      toast({ title: "Profile saved", description: "Changes saved and audited." });
      setDraft({});
      onClose();
    },
    onError: (e) => {
      toast({ title: "Save failed", description: (e as Error).message, variant: "destructive" });
    },
  });

  return (
    <Sheet open={open} onOpenChange={(v) => !v && onClose()}>
      <SheetContent className="w-[460px] sm:max-w-[460px] overflow-y-auto">
        <SheetHeader>
          <SheetTitle className="text-base">{title}</SheetTitle>
        </SheetHeader>

        <div className="mt-6 space-y-4">
          {fields.map((f) => (
            <div key={String(f.key)} className="space-y-1">
              <Label htmlFor={`field-${String(f.key)}`} className="text-xs">
                {f.label}
              </Label>
              {f.type === "textarea" ? (
                <Textarea
                  id={`field-${String(f.key)}`}
                  value={getVal(String(f.key))}
                  onChange={(e) => setValue(String(f.key), e.target.value)}
                  className="text-sm"
                  rows={3}
                  data-testid={`input-${String(f.key)}`}
                />
              ) : (
                <Input
                  id={`field-${String(f.key)}`}
                  type={f.type ?? "text"}
                  value={getVal(String(f.key))}
                  onChange={(e) => setValue(String(f.key), e.target.value)}
                  className="text-sm h-8"
                  data-testid={`input-${String(f.key)}`}
                />
              )}
            </div>
          ))}
        </div>

        <SheetFooter className="mt-6 flex gap-2">
          <Button
            onClick={() => saveMutation.mutate()}
            disabled={saveMutation.isPending || Object.keys(draft).length === 0}
            className="gap-1.5"
            data-testid="btn-save-profile"
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            {saveMutation.isPending ? "Saving…" : "Save changes"}
          </Button>
          <SheetClose asChild>
            <Button variant="outline" data-testid="btn-cancel-edit">Cancel</Button>
          </SheetClose>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}

/* ============================================================
 * Main component
 * ============================================================ */
export default function AdminCompanyDetail() {
  const [, params] = useRoute<{ id: string }>("/admin/companies/:id");
  const [editSection, setEditSection] = useState<"profile" | "ma" | null>(null);
  const historicalRounds = useQuery<Array<{ id: string; companyId: string; name: string; state: string }>>({
    queryKey: ["/api/rounds", "admin-historical", params?.id],
    queryFn: async () => (await apiRequest("GET", `/api/rounds?companyId=${encodeURIComponent(params?.id ?? "")}`)).json(),
    enabled: !!params?.id,
  });

  const { data: companiesData, isLoading: loadingCompany } = useQuery<{ rows: CompanyFullRow[] }>({
    queryKey: ["/api/admin/companies/full"],
    queryFn: async () => (await apiRequest("GET", "/api/admin/companies/full")).json(),
  });

  const { data: profileData, isLoading: loadingProfile } = useQuery<{ ok: boolean; profile: CompanyProfile }>({
    queryKey: ["/api/admin/companies", params?.id, "profile"],
    queryFn: async () =>
      (await apiRequest("GET", `/api/admin/companies/${params?.id}/profile`)).json(),
    enabled: Boolean(params?.id),
  });
  const { data: onboarding, isError: onboardingError } = useQuery<CompanyOnboarding>({
    queryKey: ["/api/admin/companies", params?.id, "onboarding"],
    queryFn: async () =>
      (await apiRequest("GET", `/api/admin/companies/${params?.id}/onboarding`)).json(),
    enabled: Boolean(params?.id),
    refetchOnWindowFocus: true,
    refetchInterval: 15_000,
    refetchIntervalInBackground: false,
  });

  /* ── Partner link card ─────────────────────────────────────────────────── */
  const { toast } = useToast();
  const companyLinkKey = ["/api/admin/companies", params?.id] as const;
  const companyLinkQ = useQuery<CompanyLinkReply>({
    queryKey: companyLinkKey,
    queryFn: async () => (await apiRequest("GET", `/api/admin/companies/${params?.id}`)).json(),
    enabled: Boolean(params?.id),
  });
  const unlinkCopy = useRemoveRecordCopy("admin_unlink", "admin");
  const unlinkLines = useGuidance(UNLINK_CARD_KEYS, { audience: "admin" });
  const unlinkLine = (key: (typeof UNLINK_CARD_KEYS)[number]) => guidanceBody(unlinkLines, key, UNLINK_SEED[key].body);
  const testDataLines = useGuidance([TEST_DATA_NOTICE_KEY], { audience: "admin" });
  const testDataLine = guidanceBody(testDataLines, TEST_DATA_NOTICE_KEY, ADMIN_WAVE_G_SEED[TEST_DATA_NOTICE_KEY].body);
  const [unlinkTarget, setUnlinkTarget] = useState<UnlinkTarget | null>(null);
  const [unlinkOpen, setUnlinkOpen] = useState(false);
  /* True from the moment the request is sent until the window has handled the
     reply; cleared in the same update that closes the window. */
  const [unlinkSending, setUnlinkSending] = useState(false);
  const unlinkMut = useMutation({
    mutationFn: async (t: UnlinkTarget): Promise<UnlinkReply | null> =>
      (await apiRequest(
        "DELETE",
        `/api/admin/companies/${encodeURIComponent(t.companyId)}/consortium-partner?expectedPartnerId=${encodeURIComponent(t.partnerId)}&expectedLinkedAt=${encodeURIComponent(t.linkedAt)}`,
      )).json(),
  });
  const consortiumLink = companyLinkQ.data?.consortiumLink ?? null;
  /* Whether the page and its link are still what the window froze. */
  const unlinkTargetState = (t: UnlinkTarget): "same" | "moved" | "changed" => {
    if (params?.id !== t.companyId) return "moved";
    if (consortiumLink === null || consortiumLink.status === "unreadable") return "same";
    return consortiumLink.status === "linked" && consortiumLink.partnerId === t.partnerId && consortiumLink.linkedAt === t.linkedAt
      ? "same"
      : "changed";
  };
  /* While the window is open: a move to another company page closes it without
     a message; a different partner, a new link date or no link closes it and
     says the link has changed. While a request runs, it waits for the reply. */
  useEffect(() => {
    if (!unlinkOpen || unlinkTarget === null || unlinkSending) return;
    const state = unlinkTargetState(unlinkTarget);
    if (state === "same") return;
    setUnlinkOpen(false);
    if (state === "changed") toast({ title: unlinkCopy.changedTitle, description: unlinkCopy.changedBody });
    // Only the route, a new reply, a new target or the end of a request can change the answer.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params?.id, companyLinkQ.data, unlinkOpen, unlinkTarget, unlinkSending]);

  /* The list row is used whenever it exists. A company the list leaves out (one marked as test data) is drawn from
     the single read, and only after the list read has settled, so the page does not switch rows while loading. */
  const listRow = companiesData?.rows.find((x) => x.id === params?.id);
  const listSettled = !loadingCompany; // the list read succeeded or failed
  const single = companyLinkQ.data?.company;
  const singleRow: CompanyFullRow | undefined =
    !listRow && listSettled && single && single.companyId === params?.id && typeof single.companyName === "string"
      ? { id: params!.id, name: single.companyName, region: typeof single.region === "string" ? single.region : "",
          sector: typeof single.sector === "string" ? single.sector : "", stage: typeof single.stage === "string" ? single.stage : "",
          hq: typeof single.hq === "string" ? single.hq : null }
      : undefined;
  const c = listRow ?? singleRow;
  const markedAsTestData = companyLinkQ.data?.testData?.marked === true;
  const profile = profileData?.profile;

  if ((loadingCompany || loadingProfile || (!listRow && companyLinkQ.isPending)) && !c) {
    return (
      <PageBody>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Skeleton className="h-80 w-full" />
          <Skeleton className="h-80 w-full" />
        </div>
      </PageBody>
    );
  }

  if (!c) {
    return (
      <PageBody>
        <div className="text-center py-20 text-muted-foreground" data-testid="text-not-found">Company not found.</div>
      </PageBody>
    );
  }

  function displayVal(val: unknown): string {
    if (val === undefined || val === null || val === "") return "—";
    return String(val);
  }

  function displayedProfileValue(key: keyof CompanyProfile): unknown {
    if (profile && Object.prototype.hasOwnProperty.call(profile, key)) return profile[key];
    if (key === "sector") return c?.sector;
    if (key === "stage") return c?.stage;
    if (key === "hqAddress") return c?.hq;
    return profile?.[key];
  }

  return (
    <>
      <PageHeader
        title={c.name}
        description={listRow
          ? `Company profile · region ${c.region} · stage ${c.stage}`
          : `Company profile · region ${displayVal(c.region)} · stage ${displayVal(c.stage)}`}
        breadcrumbs={[
          { label: "Admin" },
          { href: "/admin/companies", label: "Companies" },
          { label: c.name },
        ]}
        actions={
          <div className="flex gap-2 items-center">
            {profile && (
              <span className="text-xs text-muted-foreground" data-testid="text-profile-version">
                v{profile.version}
              </span>
            )}
            <Badge className="bg-[hsl(0_100%_40%)] text-white border-0" data-testid="badge-audited">
              Audited
            </Badge>
          </div>
        }
      />

      <PageBody>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* ── Founder Profile Section ─────────────────── */}
          <Card>
            <CardHeader className="pb-3 flex flex-row items-center justify-between">
              <CardTitle className="text-base">Company profile · {PROFILE_SECTION.length} fields</CardTitle>
              <Button
                size="sm"
                variant="outline"
                className="h-7 text-xs gap-1"
                onClick={() => setEditSection("profile")}
                data-testid="btn-edit-profile"
              >
                <Pencil className="h-3 w-3" />
                Edit
              </Button>
            </CardHeader>
            <CardContent className="px-0">
              {loadingProfile ? (
                <div className="px-6 space-y-2">
                  {Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-5 w-full" />)}
                </div>
              ) : (
                <table className="w-full text-sm" data-testid="table-profile">
                  <tbody>
                    {PROFILE_SECTION.map((f) => (
                      <tr key={String(f.key)} className="border-b border-border/40 last:border-0">
                        <td className="px-6 py-2 text-xs text-muted-foreground font-mono w-1/2">{f.label}</td>
                        <td className="px-3 py-2 font-medium text-xs" data-testid={`field-${String(f.key)}`}>
                          {displayVal(displayedProfileValue(f.key))}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </CardContent>
          </Card>

          {/* ── M&A Intelligence Section ────────────────── */}
          <Card>
            <CardHeader className="pb-3 flex flex-row items-center justify-between">
              <CardTitle className="text-base">M&amp;A Intelligence · {MA_SECTION.length} fields</CardTitle>
              <Button
                size="sm"
                variant="outline"
                className="h-7 text-xs gap-1"
                onClick={() => setEditSection("ma")}
                data-testid="btn-edit-ma"
              >
                <Pencil className="h-3 w-3" />
                Edit
              </Button>
            </CardHeader>
            <CardContent className="px-0">
              {loadingProfile ? (
                <div className="px-6 space-y-2">
                  {Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-5 w-full" />)}
                </div>
              ) : (
                <table className="w-full text-sm" data-testid="table-ma">
                  <tbody>
                    {MA_SECTION.map((f) => (
                      <tr key={String(f.key)} className="border-b border-border/40 last:border-0">
                        <td className="px-6 py-2 text-xs text-muted-foreground font-mono w-1/2">{f.label}</td>
                        <td className="px-3 py-2 font-medium text-xs" data-testid={`field-${String(f.key)}`}>
                          {displayVal(profile?.[f.key])}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </CardContent>
          </Card>

          {/* ── Custom fields ───────────────────────────── */}
          {profile?.customFields && Object.keys(profile.customFields).length > 0 && (
            <Card className="lg:col-span-2">
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Custom fields</CardTitle>
              </CardHeader>
              <CardContent className="px-0">
                <table className="w-full text-sm" data-testid="table-custom">
                  <tbody>
                    {Object.entries(profile.customFields).map(([k, v]) => (
                      <tr key={k} className="border-b border-border/40 last:border-0">
                        <td className="px-6 py-2 text-xs text-muted-foreground font-mono w-1/2">{k}</td>
                        <td className="px-3 py-2 font-medium text-xs">{v || "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardContent>
            </Card>
          )}

          {/* WAVE 24 · ITEM 2 — EN-2. The company mark GET and its persist POST
              had zero client callers. Rendered as a SIBLING card inside the
              existing detail grid, on the record it describes. Gated on `c`
              because the mark is meaningless without a resolved company id. */}
          {c && <CompanyMarkPanel companyId={c.id} />}

          {/* WAVE 36 · ROW 9 — the founder-channels endpoint's first client
              caller. APPENDED after CompanyMarkPanel, never inserted above it:
              the silent-drop guard reads a card inserted mid-list as a
              renumbering of its siblings' positional paths and would report the
              untouched cards as removed. Gated on `c` for the same reason the
              mark panel is — the breakdown is meaningless without a resolved
              company id. */}
          {c && <FounderChannelsPanel companyId={c.id} />}

          {/* Slide 13b C — appended after every pre-existing grid card so the
              existing profile, M&A, mark and channel panels retain position. */}
          <Card data-testid="admin-company-onboarding">
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Founder onboarding</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              {onboardingError ? (
                <div className="text-rose-700">Onboarding state is temporarily unavailable.</div>
              ) : onboarding ? (
                <>
                  <div><span className="text-muted-foreground">State:</span> {onboarding.state}</div>
                  <div><span className="text-muted-foreground">Reason:</span> {onboarding.reason}</div>
                  <div data-testid="admin-owner-invitation">
                    <span className="text-muted-foreground">Owner invitation:</span>{" "}
                    {onboarding.ownerInvitation
                      ? `${onboarding.ownerInvitation.invitedName ?? "Owner"} · ${onboarding.ownerInvitation.email ?? "Email withheld"} · ${onboarding.ownerInvitation.status}`
                      : "None"}
                  </div>
                  {onboarding.ownerInvitation && (
                    <div className="text-xs text-muted-foreground">
                      Sent {displayVal(onboarding.ownerInvitation.sentAt)} · expires {displayVal(onboarding.ownerInvitation.expiresAt)} · accepted {displayVal(onboarding.ownerInvitation.acceptedAt)}
                    </div>
                  )}
                  <div>
                    <div className="text-muted-foreground">Registered founder identities</div>
                    {onboarding.registeredFounders.length
                      ? onboarding.registeredFounders.map((founder) => (
                          <div key={founder.userId}>{founder.name ?? founder.email} · {founder.email} · {founder.role}</div>
                        ))
                      : <div>None verified</div>}
                  </div>
                </>
              ) : <Skeleton className="h-20 w-full" />}
            </CardContent>
          </Card>

          {/* Partner link — appended last in the grid so every card above keeps
              its position. It reads the stored link only (`consortiumLink`).
              Loading and a failed read never say that no partner is linked. */}
          <Card data-testid="admin-company-partner-link">
            <CardContent className="pt-6 space-y-3 text-sm">
              {markedAsTestData && (
                <div className="text-amber-800" data-testid="admin-company-test-data-notice">{testDataLine}</div>
              )}
              {companyLinkQ.isError ? (
                <div className="text-rose-700" data-testid="admin-company-partner-link-error">{unlinkLine(UNLINK_UNREADABLE)}</div>
              ) : companyLinkQ.data === undefined ? (
                <Skeleton className="h-20 w-full" />
              ) : consortiumLink !== null && consortiumLink.status === "linked" ? (
                <>
                  <div data-testid="admin-company-partner-link-linked">
                    <span className="text-muted-foreground">{unlinkLine(UNLINK_CARD)}</span>{" "}
                    {consortiumLink.partnerName ?? partyReferenceLabel(consortiumLink.partnerId)}
                  </div>
                  {/* Offered only when the reply is about this page's company. */}
                  {companyLinkQ.data.company?.companyId === params?.id && (
                    <Button
                      size="sm"
                      variant="outline"
                      className="border-rose-200 text-rose-700 hover:bg-rose-50"
                      data-testid="admin-company-unlink-partner"
                      disabled={unlinkSending}
                      onClick={() => {
                        const companyId = companyLinkQ.data?.company?.companyId;
                        if (typeof companyId !== "string" || companyId === "") return;
                        setUnlinkTarget({
                          companyId,
                          partnerId: consortiumLink.partnerId,
                          partnerLabel: consortiumLink.partnerName ?? partyReferenceLabel(consortiumLink.partnerId),
                          linkedAt: consortiumLink.linkedAt,
                        });
                        setUnlinkOpen(true);
                      }}
                    >
                      {unlinkCopy.confirmLabel}
                    </Button>
                  )}
                </>
              ) : consortiumLink !== null && consortiumLink.status === "none" ? (
                <div data-testid="admin-company-partner-link-none">{unlinkLine(UNLINK_NONE)}</div>
              ) : (
                <div data-testid="admin-company-partner-link-unreadable">{unlinkLine(UNLINK_UNREADABLE)}</div>
              )}
            </CardContent>
          </Card>
        </div>

        <Card className="mt-4">
          <CardHeader><CardTitle className="text-base">Historical round terms</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            <p className="text-sm text-muted-foreground">Correct recorded legal terms for a terminal round. Each correction requires a reason and an audit record; financial records remain unchanged.</p>
            {historicalRounds.isLoading && <p role="status">Loading rounds…</p>}
            {historicalRounds.isError && <p role="alert">Rounds unavailable. Retry before making a correction.</p>}
            {historicalRounds.data?.filter(round => round.companyId === params?.id && ["closed", "funded", "closed_funded", "closed_aborted"].includes(round.state)).map(round =>
              <Link key={round.id} href={`/admin/rounds/${encodeURIComponent(round.id)}`} className="block text-sm underline">{round.name}: review historical terms</Link>
            )}
            {historicalRounds.isSuccess && !historicalRounds.data?.some(round => round.companyId === params?.id && ["closed", "funded", "closed_funded", "closed_aborted"].includes(round.state)) && <p className="text-sm">No terminal rounds are recorded for this company.</p>}
          </CardContent>
        </Card>
        {/* ── Edit Drawers ────────────────────────────── */}
        {profile && (
          <>
            <EditDrawer
              open={editSection === "profile"}
              onClose={() => setEditSection(null)}
              title="Edit company profile"
              fields={PROFILE_SECTION}
              profile={profile}
              companyId={c.id}
            />
            <EditDrawer
              open={editSection === "ma"}
              onClose={() => setEditSection(null)}
              title="Edit M&A intelligence"
              fields={MA_SECTION}
              profile={profile}
              companyId={c.id}
            />
          </>
        )}
        {/* Unlink partner — the window names the partner the card named, and its
            request carries only what was frozen when it opened. */}
        <RemoveRecordDialog
          open={unlinkOpen}
          onOpenChange={setUnlinkOpen}
          copy={{ ...unlinkCopy, which: unlinkTarget === null ? null : `${unlinkLine(UNLINK_CARD)} ${unlinkTarget.partnerLabel}` }}
          onConfirm={async () => {
            if (unlinkTarget === null || unlinkTargetState(unlinkTarget) !== "same") throw new RemoveSubjectChanged();
            setUnlinkSending(true);
            return unlinkMut.mutateAsync(unlinkTarget);
          }}
          confirmReply={(reply) =>
            unlinkTarget !== null && reply != null && reply.linkEnded === true
              && reply.partnerId === unlinkTarget.partnerId && reply.company?.companyId === unlinkTarget.companyId
              ? { ok: true }
              : null}
          renderDone={(reply) => [
            unlinkLine(reply?.founderList === "clear" ? UNLINK_FOUNDER_CLEAR : UNLINK_FOUNDER_UNCONFIRMED),
            unlinkLine(reply?.attribution === "clear" ? UNLINK_ATTRIBUTION_CLEAR : UNLINK_ATTRIBUTION_UNCONFIRMED),
            unlinkLine(reply?.engagement === "clear" ? UNLINK_ENGAGEMENT_CLEAR : UNLINK_ENGAGEMENT_UNCONFIRMED),
          ]}
          mapRefusal={(status, code) =>
            status === 404 && code === "CONSORTIUM_LINK_NOT_FOUND" ? "not_linked"
              : status === 409 && code === "CONSORTIUM_LINK_CHANGED" ? "changed"
                : null}
          onSettled={() => { setUnlinkSending(false); queryClient.invalidateQueries({ queryKey: companyLinkKey, exact: true }); }}
          testid="unlink-partner"
        />
      </PageBody>
    </>
  );
}

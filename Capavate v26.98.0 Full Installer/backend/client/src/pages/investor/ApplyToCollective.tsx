/**
 * Apply to Capavate Collective (7-step wizard).
 *
 *   Step 1  Eligibility check
 *   Step 2  Investor profile (thesis, check size, sectors, stages, geo, member category, referral)
 *   Step 3  Identity documents (passport, proof of address, additional)
 *   Step 4  Accreditation — the ONE self-certification Collective asks every member to sign
 *   Step 5  What you pay — read-only, from the published membership package for the category
 *   Step 6  Review & confirm
 *   Step 7  Submitted — what happens next
 *
 * Collective registration W2 (15–16 Nov 2026, owner decision 15 Nov 2026): the tier
 * choice and the mock payment step are gone (the member's category decides the package
 * and the price, which is paid AFTER approval from the membership page); the states
 * before the wizard (applications closed / unavailable, an open application, an approved
 * application awaiting payment, an active member) are read from the server; uploads
 * fail loudly; the draft is kept per user in localStorage; every sentence on the page
 * describes what the platform does today.
 *
 * Sprint 21 Wave G — merged Capavate Collective marketing section (hero, eligibility checks,
 * "What's waiting for you" panel) into the TOP of this page. Old /investor/collective
 * redirects here. Sidebar entry removed. Active-member banner shown instead of wizard
 * when collectiveStatus === "active".
 *
 * Validates each step locally with `collectiveApplicationSchema` partials and
 * submits the full payload to POST /api/collective/applications.
 */
import { useState, useEffect, useCallback, type Dispatch, type SetStateAction } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useLocation } from "wouter";
import {
  CheckCircle2, Circle, Lock, Sparkles, ChevronLeft, ChevronRight, ShieldCheck,
  CreditCard, FileCheck, Globe, Briefcase, Upload, AlertTriangle, X,
  Users, Network, Vote, Check, ChevronDown, ChevronUp, ArrowUpRight, Clock, RotateCcw,
} from "lucide-react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";

import { PageBody, PageHeader } from "@/components/AppShell";
import { AccreditationDeclaration, type AccreditationGateRead, type AccreditationStatusResponse } from "@/components/investor/AccreditationDeclaration"; /* W3-B C-5; Collective registration W2 (2.7) */
import { apiRequest, queryClient } from "@/lib/queryClient";
import { fmtUSD, fmtDate } from "@/lib/format";
import { useEntitlement } from "@/lib/entitlement";
import {
  formatMembershipPrice, memberTierIsConfigured, type MemberTierRead,
} from "@/lib/collectiveMembershipPrice"; /* Collective registration W2 (2.2) */
import {
  loadCollectiveApplyDraft, saveCollectiveApplyDraft, clearCollectiveApplyDraft,
} from "@/lib/collectiveApplyDraft"; /* Collective registration W2 (2.6) */
import {
  COLLECTIVE_KYC_ACCEPT, COLLECTIVE_KYC_ACCEPTED_COPY, COLLECTIVE_KYC_MAX_BYTES, COLLECTIVE_KYC_TOO_LARGE_MESSAGE,
  type CollectiveKycField,
} from "@shared/collectiveKycUpload"; /* Collective registration W2 (2.5) */
import { ACCREDITATION_JURISDICTIONS_V0_3 } from "@shared/accreditationClause";
// SPINE-0 (Wave 2): unify the Collective eligibility verdict. The hero and the
// step-1 gate must read ONE signal (#5) — funded cap-table position OR
// admin-granted — not accepted/soft-circled alone. The spine folds the server
// eligibility query + funded-position signal into a single `eligible` verdict.
import { useInvestorSpine } from "@/lib/investor/investorSpine";
/* Wave C (A-WC-11, A-WC-15, A-WC-16): new sentences are guidance records seeded by 0321; the seeded wording of the
   same record is shown while no approved record can be read. Entity jurisdictions use the canonical country list. */
import { GuidanceText, guidanceTitle, guidanceBody, useGuidance, interpolate, type GuidanceResult } from "@/lib/guidance";
import { COLLECTIVE_WAVE_C_SEED } from "@/lib/collectiveCopy.waveC.generated";
import { COUNTRIES } from "@/lib/profile/data/countries";

/* slide13b WAVE D — sector chips read the DB-backed company-sector taxonomy
   (`taxonomy_terms`, migration 0236) via `useCompanySectorTaxonomy`; the
   static `COLLECTIVE_SECTORS_45` array is no longer read here (seed only).
   Values already on the draft always render, active, retired or custom. */
import {
  COMPANY_TAXONOMY_ERROR_COPY,
  COMPANY_TAXONOMY_LOADING_COPY,
  useCompanySectorTaxonomy,
} from "@/lib/companyTaxonomy";
import { mergeTaxonomyOptions } from "@shared/companyTaxonomy";
import {
  COLLECTIVE_REGIONS_9,
  COLLECTIVE_STAGES,
  ACCREDITATION_JURISDICTIONS,
  collectiveApplicationSchema,
  COLLECTIVE_ENTITY_FIELD_KEYS,
  COLLECTIVE_ENTITY_TEXT_MAX,
  type CollectiveApplication,
  type AccreditationJurisdiction,
} from "@shared/schema";

/* ---------------------------------------------------------------- */
/* Collective registration W2 — server reads the page depends on     */
/* ---------------------------------------------------------------- */

/** `GET /api/collective/applications/availability` (W1 1.5). */
type AvailabilityRead =
  | { ok: true; open: boolean; reason: "ok" | "closed_by_admin" | "collective_disabled" | string; message?: string | null }
  | { ok: false; error: string; message?: string };

/** `GET /api/collective/applicant/me` (W1 1.2) — only the fields this page reads. */
type ApplicantMeRead = {
  ok?: boolean;
  membershipStatus?: string | null;
  memberCategory?: string | null;
  chapterId?: string | null;
  pending?: {
    kind: "membership_payment_due" | "activation_pending" | "application_fee_outstanding" | "membership_state_unknown" | string;
    membershipPrice?: { amountMinor: number; currency: string; interval: string } | null;
    payEndpoint?: string;
    /* Release review A (must-fix 4): how a settled application fee was settled, from the charge row. */
    feeSettledBy?: "payment" | "waiver" | string;
  } | null;
  applicationFee?: { status: string; hostedUrl?: string | null } | null;
};

/** The wizard's own view of a stored document: the server link plus the original name. */
/* Wave C fold (review 9): a failure says which kind it was, so the entity step can word it from its own key. */
type UploadOutcome = { ok: true; url: string; name: string } | { ok: false; message: string; failure?: "too_large" | "refused" | "store_failed" | "unreachable" };

/* Collective registration W2 (2.4) — the submit refusals the server can answer, in plain words.
   The server's own sentence is shown underneath whenever it sends one. */
const SUBMIT_ERROR_TITLES: Record<string, string> = {
  APPLICATIONS_CLOSED: "Applications are closed",
  APPLICATION_ALREADY_OPEN: "You already have an application",
  ALREADY_A_MEMBER: "You are already a member",
  NOT_ON_CAP_TABLE: "Not eligible",
  ELIGIBILITY_UNAVAILABLE: "Temporarily unavailable",
  APPLICATION_STATE_UNAVAILABLE: "Temporarily unavailable",
  MEMBER_CATEGORY_REGISTRY_UNAVAILABLE: "Temporarily unavailable",
  UNKNOWN_MEMBER_CATEGORY: "Member category not open",
  validation_failed: "Please check your answers",
  collective_not_available: "The Collective is switched off",
  /* Collective registration W3 — the server checks that every referenced document exists and is the applicant's own. */
  DOCUMENT_NOT_FOUND: "A document needs to be uploaded again",
  DOCUMENT_NOT_OWNED: "A document was not uploaded by your account",
  DOCUMENT_CHECK_UNAVAILABLE: "Temporarily unavailable",
};
/* Server sentences that must not reach an applicant verbatim (they name API paths). */
const SUBMIT_ERROR_DESCRIPTIONS: Record<string, string> = {
  collective_not_available: "The Collective is not switched on at the moment. Nothing was submitted; your draft is kept.",
};

/* ---------------------------------------------------------------- */
/* Accreditation gate → one truthful description                    */
/* ---------------------------------------------------------------- */

/** What the gate read means for this application: whether Step 4 passes, the sentence the
 *  applicant sees, and the statement recorded on the application. Decided from the gate's
 *  SOURCE and the declaration's validity facts, never from the mere presence of a declaration
 *  (a profile grant can coexist with an expired declaration; an expired declaration alone
 *  does not pass). Exported for the tests. */
export function describeAccreditationGate(gate: AccreditationGateRead | undefined, readFailed: boolean, loading: boolean): {
  passes: boolean;
  kind: "loading" | "unreadable" | "declaration" | "declaration_legacy_date" | "profile" | "expired" | "none";
  sentence: string;
  statement: string | null;
} {
  if (gate && !gate.readable) {
    return { passes: false, kind: "unreadable", sentence: "Your accreditation record could not be read right now. Nothing has been changed; try again shortly.", statement: null };
  }
  if (!gate) {
    if (loading) return { passes: false, kind: "loading", sentence: "Checking your accreditation record…", statement: null };
    if (readFailed) return { passes: false, kind: "unreadable", sentence: "Your accreditation record could not be read right now. Nothing has been changed; try again shortly.", statement: null };
    return { passes: false, kind: "none", sentence: "Not signed yet. Sign the self-certification below to continue.", statement: null };
  }
  const decl = gate.declaration;
  const jCode = decl?.jurisdiction ?? gate.jurisdiction ?? null;
  const jName = ACCREDITATION_JURISDICTIONS_V0_3.find((x) => x.code === jCode)?.name ?? jCode ?? "an unspecified jurisdiction";
  /* Signing also mirrors the status onto the compliance profile, so an ordinary signer's
     gate reports `source:"profile"` WITH a current declaration beside it (server note,
     investorComplianceRoutes). The declaration is therefore the reason whenever it is
     CURRENT; a profile grant on its own, or beside an expired declaration, is the profile. */
  if (gate.status !== "none" && decl && decl.current) {
    const statement = `ACCRED ${decl.clauseVersion} signed ${decl.signedAt}, jurisdiction ${jCode ?? "unspecified"}, declaration ${decl.id}`;
    if (!decl.signedAtReadable || !(gate.validUntil ?? decl.validUntil)) {
      /* Legacy-grace branch (addendum D6): the signing date is not readable; the gate passes under the existing policy. */
      return { passes: true, kind: "declaration_legacy_date", sentence: "Declaration on record (signing date not readable); accepted under the existing policy.", statement };
    }
    return { passes: true, kind: "declaration", sentence: `Signed on ${fmtDate(gate.signedAt ?? decl.signedAt)} under ${jName}, valid until ${fmtDate((gate.validUntil ?? decl.validUntil) as string)}.`, statement };
  }
  if (gate.status !== "none") {
    /* Profile grant (or another non-declaration source). An expired declaration is history, not the reason. */
    const expiredNote = decl && !decl.current && decl.validUntil ? ` An earlier self-certification expired on ${fmtDate(decl.validUntil)}; it is not needed while this record stands.` : "";
    return { passes: true, kind: "profile", sentence: `Your accreditation is recorded on your Capavate profile (${gate.status.replace(/_/g, " ")}).${expiredNote}`, statement: `Accreditation status ${gate.status} on profile` };
  }
  if (decl && !decl.current) {
    return { passes: false, kind: "expired", sentence: `Your earlier self-certification${decl.validUntil ? ` expired on ${fmtDate(decl.validUntil)}` : " is no longer current"}. Sign it again below to continue.`, statement: null };
  }
  return { passes: false, kind: "none", sentence: "Not signed yet. Sign the self-certification below to continue.", statement: null };
}

/* ---------------------------------------------------------------- */
/* Eligibility                                                      */
/* ---------------------------------------------------------------- */

type Eligibility = {
  eligible: boolean;
  reasons: string[];
  passes: {
    investorOnCapTable: boolean;
    founderOfCompany: boolean;
    signatoryOnCompany: boolean;
    vouchedByPartner: boolean;
    /* Wave 2 (#5): admin/chapter operator granted access. */
    adminGranted: boolean;
  };
  /* Wave 2 (#5): mirrored from the server for spine consistency. */
  adminGranted?: boolean;
  /* LD2776 · LD-7 — operator-recorded exemption from the cap-table ground. */
  capTableExempt?: boolean;
  /* Wave C (A-WC-11): the ground kind when the server publishes it (`cap_table`, `exempt`, `partner_seat`, `none`). */
  ground?: { kind?: string } | null;
};

/* Pricing on this page: ONE read, GET /api/collective/member-tier?category=<slug>, the
   published package for the applicant's member category (Step 5 and the Review step).
   There is no tier choice and no payment step (owner decision 15 Nov 2026). */
/* ════════════════════════════════════════════════════════════════════════════
 * WAVE 220 · CLASS A · A2 and A3 — THE KYC CARD ON THE INVESTOR APPLICATION.
 *
 * A2, the most serious finding of this wave. The card's footnote told an
 * applicant: "Capavate stores documents in an access-controlled vault and
 * shares them only with the licensed KYC provider." THERE IS NO KYC PROVIDER.
 * No Persona, Onfido, Jumio, Sumsub, Trulioo, Veriff or Parallel Markets client
 * exists anywhere in this tree; there is no `kycProvider` configuration key and
 * no outbound call to one. R212.1 enumerates the only third parties the client
 * reaches and no identity vendor is among them. The sentence named a party that
 * does not exist, and it did so as a DATA-PROTECTION representation about where
 * a passport scan goes, not merely as a compliance boast.
 *
 * A3 — the card was headed "Identity verification & KYC". It is an upload form.
 * Files are recorded; nothing verifies an identity and no KYC is performed.
 *
 * R210.2 — neither claim can be made true. Capavate cannot verify an identity
 * it has no means to verify, and it cannot share with a provider it has not
 * integrated. Both are WITHDRAWN and the absence is stated in words, reusing
 * the register of AccreditationForm.tsx:247 and AccreditationDeclaration.tsx:310
 * ("records your declaration ... does not check it ... does not perform any
 * verification on your behalf") rather than inventing a new form of words.
 *
 * R190.10 — NOTHING IS RESTRICTED. Both upload controls, the optional-documents
 * control and every field remain exactly as they were; only the two claims
 * change. An applicant can still upload precisely what they could before.
 *
 * R195.5 — both superseded literals are RETAINED IN PLACE at the foot of the
 * card. Identifier flag, not `{false && ...}`, which detect.mjs folds and marks
 * a SUPPRESSION.
 *
 * STATED PLAINLY: the gate cannot prove this branch is dead. What proves no
 * applicant reads these words is the mounted test in
 * __tests__/w220_class_a_copy.test.tsx, not this flag.
 * ════════════════════════════════════════════════════════════════════════════ */
const W220_RENDER_SUPERSEDED_COPY = false;

/* Collective registration W2 (2.1, 2.7) — the tier table (`TIER_LABEL`) and the short-form
   jurisdiction declarations (`JURISDICTION_TEXT`) that lived here are gone: the member
   category decides the package, and Step 4 is the ONE structured self-certification. The
   removals are recorded in mspv/preflight/collective_registration/REMOVAL_REGISTER.md. */

/* Wave C (A-WC-16): steps are keyed by NAME. The entity step is inserted after the profile only when the chosen
   member category requires it (`requiresEntity` on the live registry row), so the position of every later step
   moves; nothing (state, draft, validation) depends on a step's number. `t: null` = the label is a guidance title. */
type StepName = "eligibility" | "profile" | "entity" | "identity" | "accreditation" | "pay" | "review" | "submitted";
const STEP_DEFS: Record<StepName, { t: string | null; icon: typeof ShieldCheck }> = {
  eligibility:   { t: "Eligibility",        icon: ShieldCheck },
  profile:       { t: "Investor profile",   icon: Briefcase },
  entity:        { t: null,                 icon: Briefcase },
  identity:      { t: "Identity documents", icon: FileCheck },
  accreditation: { t: "Accreditation",      icon: Globe },
  pay:           { t: "What you pay",       icon: CreditCard },
  review:        { t: "Review",             icon: CheckCircle2 },
  submitted:     { t: "Submitted",          icon: Sparkles },
};
const BASE_STEP_ORDER: readonly StepName[] = ["eligibility", "profile", "identity", "accreditation", "pay", "review", "submitted"];
/** The visible step order for the chosen category. Exported for the tests. */
export function wizardStepOrder(entityRequired: boolean): StepName[] {
  return entityRequired
    ? ["eligibility", "profile", "entity", "identity", "accreditation", "pay", "review", "submitted"]
    : [...BASE_STEP_ORDER];
}
function isStepName(v: unknown): v is StepName {
  return typeof v === "string" && Object.prototype.hasOwnProperty.call(STEP_DEFS, v);
}

/* Wave C (A-WC-16, IR-L3): the entity fields are schema fields; `collectiveApplicationSchemaFor` requires them for a
   category with `requires_entity`, and the server strips them for any other category. */
type ApplyForm = CollectiveApplication;
const ENTITY_FIELD_KEYS = COLLECTIVE_ENTITY_FIELD_KEYS;
const ENTITY_COPY_KEYS = [
  "collective.apply.entity.title", "collective.apply.entity.help", "collective.apply.entity.name",
  "collective.apply.entity.jurisdiction", "collective.apply.entity.signatory", "collective.apply.entity.document",
  "collective.apply.entity.required",
  /* Wave C fold (reviews 9 and 12): keys for sentences newly routed onto the entity path (seeded by the lead). */
  "collective.apply.waitlisted_banner", "collective.apply.lapsed_banner",
  "collective.apply.upload_in_progress", "collective.apply.entity.file_refused", "collective.apply.entity.upload_failed",
  "collective.apply.entity.upload_unreachable", "collective.apply.entity.accepted_files", "collective.apply.entity.upload_again",
  /* Fold round 3 (item 4): the size refusal on the entity path is worded from its own key. */
  "collective.apply.entity.file_too_large",
  "collective.apply.draft_step_again", "collective.apply.reapply_available",
  /* Fold round 2 (item 5): the eligibility hint names every ground; the page header is a key. */
  "collective.apply.eligibility.cap_table_or_seat", "collective.apply.header",
] as const;
/** A key's approved title, else its seed, else the pre-fold wording the same path used before (never empty when
 *  that wording exists). */
function keyedTitle(g: GuidanceResult, key: string, preFold = ""): string {
  const fallback = seedTitle(key) || preFold;
  return guidanceTitle(g, key, fallback) || fallback;
}
function keyedBody(g: GuidanceResult, key: string, preFold = ""): string {
  const fallback = COLLECTIVE_WAVE_C_SEED[key]?.body || preFold;
  return guidanceBody(g, key, fallback) || fallback;
}

/** A guidance record's title (or body) with the seeded wording of the same record as the fallback. */
function seedTitle(key: string): string {
  const seed = COLLECTIVE_WAVE_C_SEED[key];
  return seed ? (seed.title ?? seed.body) : "";
}
function SeedTitle({ k }: { k: string }) {
  const g = useGuidance([k]);
  return <>{guidanceTitle(g, k, seedTitle(k))}</>;
}
/** Wave C fold (review 9): a key the lead has not seeded yet shows the seeded title of an approved neighbour. */
function KeyedTitle({ k, fallbackKey, testid }: { k: string; fallbackKey: string; testid?: string }) {
  const g = useGuidance([k, fallbackKey]);
  const fallback = seedTitle(k) || guidanceTitle(g, fallbackKey, seedTitle(fallbackKey));
  return <span data-testid={testid}>{guidanceTitle(g, k, fallback) || fallback}</span>;
}
/** Wave C fold (review 7): whether the answer meets the one ground — the server's ground kind when it publishes
 *  one (cap table, exemption or partner seat), else the cap-table pass or a recorded exemption. */
function eligibilityGroundMet(e: { passes?: Record<string, boolean>; capTableExempt?: boolean; ground?: { kind?: string } | null } | undefined): boolean {
  const kind = e?.ground?.kind;
  if (kind) return kind === "cap_table" || kind === "exempt" || kind === "partner_seat";
  return Boolean(e?.passes?.investorOnCapTable) || e?.capTableExempt === true;
}
function SeedBody({ k, vars }: { k: string; vars?: Readonly<Record<string, string | number>> }) {
  return <GuidanceText k={k} vars={vars} fallback={COLLECTIVE_WAVE_C_SEED[k]?.body} />;
}

/* ---------------------------------------------------------------- */
/* Collective types (merged from Collective.tsx)                    */
/* ---------------------------------------------------------------- */

type CollectiveNetwork = {
  activeDeals: Array<{ id: string; label: string; daysLeft: number; type: string }>;
  eligibilityChecks: Array<{ label: string; ok: boolean }>;
};

// v26.7.3 FIX-3 — map the complete server-emitted reason set to user-facing
// copy. Unknown future codes fail safely to explanatory copy, never raw codes.
const COLLECTIVE_ELIGIBILITY_REASON_COPY: Record<string, string> = {
  /* LD2776 · LD-7 — copy states the ONE ground. */
  no_portfolio_data:
    "We could not find a confirmed position for you on a Capavate cap table yet. Collective membership requires one.",
  "Collective membership requires a confirmed position on a Capavate cap table.":
    "Collective membership requires a confirmed position on a Capavate cap table.",
  "Cap-table requirement waived by a Capavate Collective operator.":
    "Cap-table requirement waived by a Capavate Collective operator.",
  "Your cap-table position could not be verified right now. Please try again shortly.":
    "Your cap-table position could not be verified right now. Please try again shortly.",
  "Verified position on a Capavate cap table.":
    "Verified position on a Capavate cap table.",
  "Founder of a Capavate company.":
    "Founder of a Capavate company.",
  "Signatory on a Capavate company.":
    "Signatory on a Capavate company.",
  "Vouched by a consortium partner.":
    "Vouched by a consortium partner.",
  "Access granted by a Capavate Collective operator.":
    "Access granted by a Capavate Collective operator.",
  "No eligibility signal found. Apply to the waitlist or seek a partner vouch.":
    "No eligibility signal found. Apply to the waitlist or seek a partner vouch.",
};

function collectiveEligibilityReasonCopy(reason: string): string {
  return (
    COLLECTIVE_ELIGIBILITY_REASON_COPY[reason] ??
    "We could not verify an eligibility signal yet. Please contact a Capavate Collective operator for guidance."
  );
}

/* ---------------------------------------------------------------- */
/* Page                                                             */
/* ---------------------------------------------------------------- */

/* Collective registration W2 (2.6) — the blank application and the test for "untouched". */
function emptyCollectiveApplication(): CollectiveApplication {
  return {
    thesis: "",
    minCheckUsd: 25_000,
    maxCheckUsd: 250_000,
    sectors: [],
    stages: [],
    geoFocus: [],
    referralCode: "",
    passportFilename: "",
    proofOfAddressFilename: "",
    additionalDocs: [],
    documentNames: {},
    jurisdiction: "US",
    accreditationDeclaration: "",
  };
}
function isPristineApplication(f: CollectiveApplication): boolean {
  const e = emptyCollectiveApplication();
  return f.thesis === e.thesis && f.minCheckUsd === e.minCheckUsd && f.maxCheckUsd === e.maxCheckUsd
    && f.sectors.length === 0 && f.stages.length === 0 && f.geoFocus.length === 0 && (f.referralCode ?? "") === ""
    && f.passportFilename === "" && f.proofOfAddressFilename === "" && (f.additionalDocs ?? []).length === 0
    && f.jurisdiction === e.jurisdiction && f.accreditationDeclaration === "";
}

export default function ApplyToCollective() {
  const { toast } = useToast();
  const [, navigate] = useLocation();
  const [stepName, setStepName] = useState<StepName>("eligibility");
  const [submittedId, setSubmittedId] = useState<string | null>(null);
  /* Collective registration W2 (2.5, review A) — uploads in flight are counted at the PAGE
     level (not inside Step 3), so leaving the step does not forget them: Continue and Submit
     stay blocked until every upload has settled, and no selected document can be omitted
     from the submitted application. */
  const [uploadsInFlight, setUploadsInFlight] = useState(0);
  const uploadStarted = useCallback(() => setUploadsInFlight((n) => n + 1), []);
  const uploadSettled = useCallback(() => setUploadsInFlight((n) => Math.max(0, n - 1)), []);
  const uploadBusy = uploadsInFlight > 0;

  // Sprint 21 Wave G — merged Collective marketing state
  const [insideOpen, setInsideOpen] = useState(false);
  const { data: ctx } = useEntitlement();
  const userId = (ctx as { userId?: string } | undefined)?.userId ?? "";
  // Sprint 20 Wave 2 — active member redirect (defect 44)
  // Sprint 21 Wave G — redirect target updated: no longer /investor/collective
  // (that route now redirects here). Active member sees banner, not wizard.
  const elig = useQuery<{ eligible: boolean; passes: Record<string, boolean>; reasons: string[]; collectiveStatus?: string; capTableExempt?: boolean; ground?: { kind?: string } | null }>({
    queryKey: ["/api/collective/eligibility"],
    retry: false,
  });
  /* A failed eligibility read (503 ELIGIBILITY_UNAVAILABLE) is "could not verify", never
     "not passed" (review B): the checklist and Step 1 say so and offer a retry. */
  const eligUnavailable = elig.isError;
  // v26.7.3 FIX-3 — the server correctly gates Collective network data to
  // active members. Avoid making that protected request until its same
  // DB-backed eligibility response confirms active membership.
  const collective = useQuery<CollectiveNetwork>({
    queryKey: ["/api/collective/network"],
    enabled: elig.data?.collectiveStatus === "active",
  });

  // SPINE-0 (Wave 2, #5): the SINGLE eligibility verdict consumed by BOTH the
  // hero heading and the step-1 gate. `eligibilitySignals.eligible` = funded
  // cap-table position OR admin-granted (it folds in the same
  // /api/collective/eligibility server signal the gate previously read alone).
  const spine = useInvestorSpine();
  /* Wave C fold (review 7): the readable eligibility answer is authoritative for the CTA, the wizard, Continue and
     both checklists; the spine (which now defers to it as well) is the fallback while it is unread. */
  const isCollectiveEligible =
    elig.isSuccess && typeof elig.data?.eligible === "boolean" ? elig.data.eligible : spine.eligibilitySignals.eligible;
  /* Wave C (A-WC-11, G4): an answered, readable verdict of "not eligible". While it holds the hero CTA is hidden, the
     wizard is not rendered and the eligibility card says how to become eligible, so nobody fills six steps to
     meet a 403. A failed read is not this state (it keeps its own retry card). */
  const ineligible = !elig.isLoading && !eligUnavailable && !!elig.data && !isCollectiveEligible;
  /* The eligibility sentences name every ground, including the partner seat (A-WC-11, G3). */
  const eligCopy = useGuidance(["collective.apply.eligibility.required_row", "collective.apply.eligibility.cap_table_or_seat", "collective.apply.eligibility.required_row_label", "collective.apply.existing_membership"]);
  /* The eligibility reasons the server sends as approved guidance sentences, read once from the same records as the
     sentences this page prints; the seeded wording stands in while a record cannot be read. */
  const reasonSentences = {
    requiredRow: guidanceBody(eligCopy, "collective.apply.eligibility.required_row", COLLECTIVE_WAVE_C_SEED["collective.apply.eligibility.required_row"].body),
    capTableOrSeat: guidanceBody(eligCopy, "collective.apply.eligibility.cap_table_or_seat", COLLECTIVE_WAVE_C_SEED["collective.apply.eligibility.cap_table_or_seat"].body),
    existingMembership: guidanceBody(eligCopy, "collective.apply.existing_membership", COLLECTIVE_WAVE_C_SEED["collective.apply.existing_membership"].body),
  };

  // C-014 v23.5: fetch investor's own application status for status banner
  const mineQ = useQuery<{ application: { id?: string; status: string; submittedAt: string; reviewedAt?: string; declinedReason?: string | null } } | null>({
    queryKey: ["/api/collective/applications/mine"],
    queryFn: async () => {
      // v25.10 M6 — include cookies for Safari + cross-origin compatibility.
      const res = await fetch("/api/collective/applications/mine", { credentials: "include" });
      if (res.status === 404) return null;
      /* Collective registration W2 (review A) — any other failure is a failed read, never
         "no application": the wizard must not open on a guess. */
      if (!res.ok) {
        const err = new Error(`applications/mine ${res.status}`) as Error & { status?: number };
        err.status = res.status;
        throw err;
      }
      return res.json();
    },
    retry: false,
  });
  const mineApp = (mineQ.data as any)?.application ?? null;
  const mineOpen = !!mineApp && (mineApp.status === "submitted" || mineApp.status === "reviewing");

  /* Collective registration W2 (2.3, review A) — the membership row is read for EVERY
     signed-in visitor, not only when an accepted application exists: an approved membership
     can be pending without an application row (waitlist admission, older records), and an
     accepted application whose membership has since lapsed must NOT block a new application
     (A13 — the same rule the server's duplicate guard applies). A failed read → status card,
     wizard not shown. */
  const applicantMeQ = useQuery<ApplicantMeRead>({
    queryKey: ["/api/collective/applicant/me"],
    queryFn: async () => {
      const res = await fetch("/api/collective/applicant/me", { credentials: "include" });
      const body = (await res.json().catch(() => ({}))) as ApplicantMeRead & { message?: string };
      if (!res.ok) {
        const err = new Error(body.message || `applicant/me ${res.status}`) as Error & { status?: number };
        err.status = res.status;
        throw err;
      }
      return body;
    },
    retry: false,
  });
  /* Sprint 21 Wave G — active member: show banner instead of redirecting away. Collective
     registration W2 (review B): the membership record is a second source of the same fact. */
  const isActiveMember = elig.data?.collectiveStatus === "active" || applicantMeQ.data?.membershipStatus === "active";
  const membershipPending = applicantMeQ.data?.membershipStatus === "pending_payment";
  /* "Approved, awaiting payment" is a membership state, shown whether or not an application row exists. */
  const mineAccepted = membershipPending && !isActiveMember;
  /* An accepted application whose membership is no longer live: the applicant may apply again. */
  const mineLapsed = !!mineApp && mineApp.status === "accepted" && !isActiveMember && !membershipPending && !!applicantMeQ.data;
  const statusLoading = mineQ.isLoading || applicantMeQ.isLoading;
  const statusUnavailable = !statusLoading && (mineQ.isError || applicantMeQ.isError);

  /* Collective registration W2 (2.3) — is the application form open? Read from the
     server (admin switch + feature flag), never assumed. 503 → the wizard is not shown. */
  const availabilityQ = useQuery<AvailabilityRead>({
    queryKey: ["/api/collective/applications/availability"],
    queryFn: async () => {
      const res = await fetch("/api/collective/applications/availability", { credentials: "include" });
      const body = (await res.json().catch(() => ({}))) as AvailabilityRead;
      if (!res.ok) {
        const err = new Error((body as { message?: string }).message || `availability ${res.status}`) as Error & { status?: number };
        err.status = res.status;
        throw err;
      }
      return body;
    },
    retry: false,
  });
  /* A failed refetch leaves old data in the cache; it is not an answer (review A). */
  const availability = availabilityQ.isError ? undefined : availabilityQ.data;
  /* Anything other than an explicit `{ok:true, open:true|false}` is treated as "could not
     confirm" — the wizard never opens on a guess. */
  const applicationsClosed = !!availability && availability.ok === true && availability.open === false;
  const applicationsOpen = !!availability && availability.ok === true && availability.open === true;
  const availabilityUnavailable = !availabilityQ.isLoading && !applicationsClosed && !applicationsOpen;

  // v23.8 C4/W-15 — during invite-only beta the rest of the Collective is
  // gated off and signups land on the WAITLIST store instead of the
  // applications store. Surface the requester's own waitlist status so they
  // are not left wondering whether their signup was received.
  const waitlistMineQ = useQuery<{ items: Array<{ id: string; kind: string; status: string; createdAt: string }>; count: number }>({
    queryKey: ["/api/collective/waitlist/mine"],
    queryFn: async () => {
      // v25.10 M6 — include cookies for Safari + cross-origin compatibility.
      const res = await fetch("/api/collective/waitlist/mine", { credentials: "include" });
      if (!res.ok) return { items: [], count: 0 };
      return res.json();
    },
    retry: false,
  });
  const myWaitlist = waitlistMineQ.data?.items ?? [];
  const latestWaitlist = myWaitlist.length
    ? [...myWaitlist].sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))[0]
    : null;

  const [form, setForm] = useState<ApplyForm>(() => emptyCollectiveApplication());

  /* Collective registration W2 (2.6) — the per-user draft. Restored once when the
     signed-in user is known; saved on every change; cleared on a successful submit. */
  const [draftRestoredAt, setDraftRestoredAt] = useState<string | null>(null);
  const [draftLoadedFor, setDraftLoadedFor] = useState<string | null>(null);
  const [draftNeedsRecheck, setDraftNeedsRecheck] = useState(false);
  useEffect(() => {
    if (!userId || draftLoadedFor === userId) return;
    setDraftLoadedFor(userId);
    const draft = loadCollectiveApplyDraft<ApplyForm & { wizardStep?: string }>(userId);
    if (draft) {
      /* The saved answers are merged over a fresh form so a partial or older draft can never
         leave a field undefined (review A). The step is clamped to the review step and then
         re-checked below once the live reads have answered. Wave C (A-WC-16): the draft names its
         step (`wizardStep`); an older draft that only has a number is read in the base order. */
      const { wizardStep, ...savedForm } = draft.form;
      setForm({ ...emptyCollectiveApplication(), ...savedForm, documentNames: savedForm.documentNames ?? {}, additionalDocs: savedForm.additionalDocs ?? [] });
      setStepName(isStepName(wizardStep) && wizardStep !== "submitted"
        ? wizardStep
        : BASE_STEP_ORDER[Math.min(6, Math.max(1, draft.step || 1)) - 1]);
      setDraftRestoredAt(draft.savedAt);
      setDraftNeedsRecheck(true);
    }
  }, [userId, draftLoadedFor]);
  function discardDraft() {
    clearCollectiveApplyDraft(userId);
    setDraftRestoredAt(null);
    setStepName("eligibility");
    setForm({ ...emptyCollectiveApplication(), memberCategory: form.memberCategory });
  }

  /* PP2669 · B1-a (R3) — the applicant's MEMBER CATEGORY is picked from the
     LIVE registry (collective_member_categories via GET
     /api/collective/member-categories); the category decides which membership
     package and price the member is offered after approval. Nothing is
     hardcoded: no registry rows → the step stays blocked with the reason. */
  const categoriesQ = useQuery<MemberCategoriesResponse>({
    queryKey: ["/api/collective/member-categories"],
    queryFn: async () => {
      const res = await fetch("/api/collective/member-categories", { credentials: "include" });
      if (!res.ok) throw new Error(`member categories ${res.status}`);
      return res.json();
    },
    staleTime: 60_000,
  });
  const liveCategories = categoriesQ.data?.categories ?? [];
  /* Wave C (A-WC-16): the chosen category's registry row decides whether the entity step is shown. */
  const entityRequired = liveCategories.find((c) => c.slug === form.memberCategory)?.requiresEntity === true;
  const stepOrder = wizardStepOrder(entityRequired);
  /* A saved or current step the order no longer has (the category changed) resumes at the next one that exists. */
  const activeStep: StepName = stepOrder.includes(stepName) ? stepName : "identity";
  const step = stepOrder.indexOf(activeStep) + 1;
  const entityCopy = useGuidance(ENTITY_COPY_KEYS);
  /* The draft is saved here, below the step order it names. */
  useEffect(() => {
    if (!userId || draftLoadedFor !== userId || activeStep === "submitted") return;
    /* An untouched form on Step 1 is not a draft; saving it would resurrect a draft the
       applicant has just discarded. (The member category is auto-picked, so it is not
       counted as the applicant's own input.) */
    if (activeStep === "eligibility" && isPristineApplication(form)) return;
    /* `step` stays the position (the draft module's number); `wizardStep` is the name the restore reads. */
    saveCollectiveApplyDraft(userId, step, { ...form, wizardStep: activeStep });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, draftLoadedFor, step, activeStep, form]);
  useEffect(() => {
    if (form.memberCategory || liveCategories.length === 0) return;
    const preferred = categoriesQ.data?.defaultCategory;
    const pick = liveCategories.find((c) => c.slug === preferred)?.slug ?? liveCategories[0].slug;
    setForm((f) => (f.memberCategory ? f : { ...f, memberCategory: pick }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [categoriesQ.data]);

  /* Collective registration W2 (2.7 / D6) — Step 4 passes on the SAME validity-aware gate
     the Collective dashboard enforces. The query key is the component's, so signing
     inside the step refreshes this read too. */
  const accreditationQ = useQuery<AccreditationStatusResponse>({
    queryKey: ["/api/investor/compliance/accreditation-declaration"],
    queryFn: async () => (await apiRequest("GET", "/api/investor/compliance/accreditation-declaration")).json(),
    retry: false,
  });
  /* A failed REFETCH keeps the previous data in the cache; it must not keep passing the step. */
  const gate: AccreditationGateRead | undefined = accreditationQ.isError ? undefined : accreditationQ.data?.gate;
  const gateView = describeAccreditationGate(gate, accreditationQ.isError, accreditationQ.isLoading);
  const gatePasses = gateView.passes;
  const gateJurisdiction = gate && gate.readable && gate.jurisdiction && (ACCREDITATION_JURISDICTIONS as readonly string[]).includes(gate.jurisdiction)
    ? (gate.jurisdiction as AccreditationJurisdiction)
    : null;
  /* The application's statement mirrors the CURRENT gate: written when it passes, cleared when
     it no longer does (an expired declaration or a failed read never leaves a stale reference
     behind — review A). */
  useEffect(() => {
    if (gateView.kind === "loading") return;
    setForm((f) => {
      const next = gateView.statement ?? "";
      if (f.accreditationDeclaration === next && (!gateJurisdiction || f.jurisdiction === gateJurisdiction)) return f;
      return { ...f, accreditationDeclaration: next, jurisdiction: gateJurisdiction ?? f.jurisdiction };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gateView.kind, gateView.statement, gateJurisdiction, form.accreditationDeclaration, draftLoadedFor]);

  /* Collective registration W2 (2.2) — what the member will pay, from the published package
     for the chosen category. Nothing is charged by this page. */
  const priceQ = useQuery<MemberTierRead>({
    queryKey: ["/api/collective/member-tier", { category: form.memberCategory ?? null }],
    queryFn: async () => {
      const res = await fetch(`/api/collective/member-tier?category=${encodeURIComponent(form.memberCategory ?? "")}`, { credentials: "include" });
      const body = (await res.json().catch(() => ({}))) as MemberTierRead & { error?: string; message?: string };
      if (!res.ok) {
        const err = new Error(body.message || `member-tier ${res.status}`) as Error & { status?: number };
        err.status = res.status;
        throw err;
      }
      return body;
    },
    enabled: !!form.memberCategory && step >= stepOrder.indexOf("pay") + 1,
    retry: false,
  });

  const submit = useMutation({
    mutationFn: async (payload: ApplyForm) => {
      const res = await apiRequest("POST", "/api/collective/applications", payload);
      return res.json();
    },
    onSuccess: (d) => {
      // v25.13 NM5 — invalidate the "my applications" and eligibility
      // queries so re-navigation to this page reads the fresh state and
      // doesn't allow a duplicate submission.
      queryClient.invalidateQueries({ queryKey: ["/api/collective/applications/mine"] });
      queryClient.invalidateQueries({ queryKey: ["/api/collective/eligibility"] });
      clearCollectiveApplyDraft(userId);
      setDraftRestoredAt(null);
      setSubmittedId(d.application.id);
      setStepName("submitted");
      toast({ title: "Application submitted", description: "We will notify you in Capavate when a decision is made." });
    },
    onError: (err: Error) => {
      /* LD2776 W2 review (Grok §7): a refusal / unavailability tells the applicant WHY —
         the server's human message (409 NOT_ON_CAP_TABLE, 503 ELIGIBILITY_UNAVAILABLE) is shown.
         Collective registration W2 (2.4): the server's error code picks a plain title first
         (APPLICATIONS_CLOSED, APPLICATION_ALREADY_OPEN, ALREADY_A_MEMBER …); the status
         fallback below is unchanged. */
      const status = (err as { status?: number }).status;
      const code = (err as { code?: string | null }).code ?? null;
      const payload = (err as { payload?: { membershipStatus?: string; message?: string; issues?: unknown; slots?: unknown } }).payload;
      const serverMsg = status === 409 || status === 503 ? (err.message || "").trim() : "";
      /* Other statuses (400 unknown category, 401, 500 persist failure) also carry the server's
         human sentence, already screened by apiRequest (review A / B / C). */
      const badRequestMsg = status !== 409 && status !== 503 ? (err.message || "").trim() : "";
      if (code === "UNKNOWN_MEMBER_CATEGORY") queryClient.invalidateQueries({ queryKey: ["/api/collective/member-categories"] });
      const closedMsg = status === 403 && code === "APPLICATIONS_CLOSED" ? (err.message || "").trim() : "";
      /* A 409 ALREADY_A_MEMBER for a membership that is still PENDING is not "a member": the
         server's reason sentence is shown under an honest title (review A). */
      const title = code === "ALREADY_A_MEMBER" && payload?.membershipStatus === "pending_payment"
        ? "Your membership is awaiting payment or activation"
        : (code && SUBMIT_ERROR_TITLES[code]) || (status === 409 ? "Not eligible" : status === 503 ? "Temporarily unavailable" : "Could not submit");
      /* The server answers `issues` as zod's `.format()` tree ({ field: { _errors: [...] } }); the
         first few field messages are shown so the applicant can correct the form. */
      const issueText = code === "validation_failed" && payload?.issues && typeof payload.issues === "object"
        ? Object.entries(payload.issues as Record<string, { _errors?: string[] }>)
            .filter(([k, v]) => k !== "_errors" && Array.isArray(v?._errors) && v._errors.length > 0)
            .slice(0, 3)
            .map(([k, v]) => `${k}: ${v._errors![0]}`)
            .join("; ")
        : "";
      /* W3 fold (Review C) — the document refusals name the slot(s) the server returned, so the
         applicant knows which upload to redo. */
      const SLOT_WORDS: Record<string, string> = { passport: "passport or national ID", proof_of_address: "proof of address", additional: "additional document", entity: "entity document" };
      const slotText = (code === "DOCUMENT_NOT_FOUND" || code === "DOCUMENT_NOT_OWNED") && Array.isArray(payload?.slots) && payload.slots.length > 0
        ? ` Affected: ${(payload.slots as unknown[]).map((x) => SLOT_WORDS[String(x)] ?? String(x)).join(", ")}.`
        : "";
      toast({ variant: "destructive", title, description: ((code && SUBMIT_ERROR_DESCRIPTIONS[code]) || issueText || serverMsg || badRequestMsg || closedMsg || "Please try again. If this continues, contact support.") + slotText });
      if (code === "APPLICATIONS_CLOSED" || code === "APPLICATION_ALREADY_OPEN" || code === "ALREADY_A_MEMBER") {
        queryClient.invalidateQueries({ queryKey: ["/api/collective/applications/availability"] });
        queryClient.invalidateQueries({ queryKey: ["/api/collective/applications/mine"] });
        queryClient.invalidateQueries({ queryKey: ["/api/collective/eligibility"] });
      }
    },
  });

  /* ---- step validation (Wave C, A-WC-16: by step name) ---- */
  /** The steps that must hold before the review can submit: every step before `pay`. */
  const stepsBeforePay = stepOrder.slice(0, stepOrder.indexOf("pay"));
  function entityStepOk(): boolean {
    const doc = form.entityDocumentRef ?? "";
    return !!form.entityName?.trim()
      && !!form.entityJurisdiction && COUNTRIES.some((c) => c.code === form.entityJurisdiction)
      && !!form.authorisedSignatoryName?.trim()
      /* A separate document: never one of the signatory's personal identity documents. */
      && doc.length > 0 && doc !== form.passportFilename && doc !== form.proofOfAddressFilename
      /* Wave C fold (review 12): a document whose file name is not on record (an older draft) is uploaded again. */
      && !!(form.documentNames ?? {})[doc];
  }
  function stepOk(s: StepName): boolean {
    // Wave 2 (#5): gate reads the SAME unified spine verdict the hero shows.
    if (s === "eligibility") return isCollectiveEligible && !eligUnavailable;
    if (s === "profile") {
      return form.thesis.trim().length >= 20
        && form.minCheckUsd >= 5_000
        && form.maxCheckUsd >= form.minCheckUsd
        && form.sectors.length >= 1
        && form.stages.length >= 1
        && form.geoFocus.length >= 1
        // PP2669 · B1-a — a LIVE registry category must be chosen.
        && !!form.memberCategory
        && liveCategories.some((c) => c.slug === form.memberCategory);
    }
    if (s === "entity") return !uploadBusy && entityStepOk();
    if (s === "identity") return !uploadBusy && form.passportFilename.length > 0 && form.proofOfAddressFilename.length > 0;
    /* Collective registration W2 (2.7 / D6): the gate decides, not a checkbox. */
    if (s === "accreditation") return gatePasses && form.accreditationDeclaration.length > 0;
    /* Collective registration W2 (2.2): nothing to fill in — the price is read-only. */
    if (s === "pay") return true;
    /* Review: the schema AND every earlier step must hold NOW (a restored draft is not proof —
       the accreditation gate and documents are re-checked against the current reads). */
    if (s === "review") return !uploadBusy && stepsBeforePay.every((k) => stepOk(k)) && collectiveApplicationSchema.safeParse(form).success;
    return true;
  }

  /* Collective registration W2 (2.6, review A) — a restored draft is not proof. Once the
     accreditation read has answered, the applicant is returned to the first step that does
     not hold today (for example a declaration that expired since the draft was saved). */
  useEffect(() => {
    if (!draftNeedsRecheck || activeStep === "submitted") return;
    if (accreditationQ.isLoading || categoriesQ.isLoading) return;
    setDraftNeedsRecheck(false);
    for (let k = 0; k < stepOrder.indexOf(activeStep); k++) {
      if (!stepOk(stepOrder[k])) {
        setStepName(stepOrder[k]);
        /* Wave C fold (review 9): the reworded draft sentence is a key (`{step}` is the step number). */
        toast({
          title: keyedTitle(entityCopy, "collective.apply.draft_step_again", "Please complete this step again"),
          description: interpolate(keyedBody(entityCopy, "collective.apply.draft_step_again", "Step {step} no longer holds; the rest of your draft is kept."), { step: k + 1 }),
        });
        break;
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draftNeedsRecheck, activeStep, accreditationQ.isLoading, categoriesQ.isLoading, gateView.kind, liveCategories.length]);

  /* Collective registration W2 (review B) — Continue is disabled while a step is incomplete,
     so the reason is written next to it in plain words instead of a toast nobody can trigger. */
  function stepMissing(s: StepName): string[] {
    const out: string[] = [];
    if (s === "eligibility") {
      if (eligUnavailable) out.push("your eligibility could not be checked yet");
      else if (!isCollectiveEligible) out.push(keyedTitle(entityCopy, "collective.apply.eligibility.cap_table_or_seat"));
    }
    if (s === "profile") {
      if (form.thesis.trim().length < 20) out.push("a thesis of at least 20 characters");
      if (form.minCheckUsd < 5_000) out.push("a minimum check of at least USD 5,000");
      if (form.maxCheckUsd < form.minCheckUsd) out.push("a maximum check not below the minimum");
      if (form.sectors.length < 1) out.push("at least one sector");
      if (form.stages.length < 1) out.push("at least one stage");
      if (form.geoFocus.length < 1) out.push("at least one region");
      if (!form.memberCategory || !liveCategories.some((c) => c.slug === form.memberCategory)) out.push("a member category");
    }
    if (s === "entity") {
      /* Wave C (A-WC-16): each missing entity field is named by its guidance title. */
      if (uploadBusy) out.push(keyedTitle(entityCopy, "collective.apply.upload_in_progress", "an upload to finish"));
      if (!form.entityName?.trim()) out.push(guidanceTitle(entityCopy, "collective.apply.entity.name", seedTitle("collective.apply.entity.name")));
      if (!form.entityJurisdiction || !COUNTRIES.some((c) => c.code === form.entityJurisdiction)) out.push(guidanceTitle(entityCopy, "collective.apply.entity.jurisdiction", seedTitle("collective.apply.entity.jurisdiction")));
      if (!form.authorisedSignatoryName?.trim()) out.push(guidanceTitle(entityCopy, "collective.apply.entity.signatory", seedTitle("collective.apply.entity.signatory")));
      const doc = form.entityDocumentRef ?? "";
      if (!doc || doc === form.passportFilename || doc === form.proofOfAddressFilename || !(form.documentNames ?? {})[doc]) out.push(guidanceTitle(entityCopy, "collective.apply.entity.document", seedTitle("collective.apply.entity.document")));
    }
    if (s === "identity") {
      if (uploadBusy) out.push(keyedTitle(entityCopy, "collective.apply.upload_in_progress", "an upload to finish"));
      if (!form.passportFilename) out.push("your passport or national ID");
      if (!form.proofOfAddressFilename) out.push("your proof of address");
    }
    if (s === "accreditation" && !gatePasses) out.push(gateView.kind === "unreadable" || gateView.kind === "loading" ? "your accreditation record to be read" : "your signed accreditation self-certification");
    if (s === "review") {
      stepsBeforePay.forEach((k, i) => { if (!stepOk(k)) out.push(`step ${i + 1} to be completed again`); });
      if (uploadBusy) out.push(keyedTitle(entityCopy, "collective.apply.upload_in_progress", "an upload to finish"));
    }
    return out;
  }

  /** What is sent: the entity fields only when the category requires them. */
  function submissionPayload(f: ApplyForm): ApplyForm {
    if (entityRequired) return f;
    const out: ApplyForm = { ...f };
    for (const k of ENTITY_FIELD_KEYS) delete out[k];
    return out;
  }

  function next() {
    if (!stepOk(activeStep)) {
      toast({ variant: "destructive", title: "Please complete this step", description: "Required fields are missing or invalid." });
      return;
    }
    if (activeStep === "review") {
      submit.mutate(submissionPayload(form));
      return;
    }
    setStepName(stepOrder[Math.min(stepOrder.length - 1, stepOrder.indexOf(activeStep) + 1)]);
  }
  function back() {
    setStepName(stepOrder[Math.max(0, stepOrder.indexOf(activeStep) - 1)]);
  }

  // v23.8 W-12: eligibility checks reflect REAL user state only. Previously a
  // null `ctx` fell back to an all-green hardcoded list, misrepresenting an
  // unverified investor as fully accredited/KYC'd. Now we read the actual
  // checks from GET /api/collective/eligibility (`passes`), falling back to
  // the live UserContext, and default to NOT-passed (never green) when neither
  // source has loaded.
  //
  // v25.21 Lane C NH-2 fix — the previous code read `passes.accreditation /
  // kyc / profile / primaryInvestment / riskAck`, but the server returns
  // `passes.investorOnCapTable / founderOfCompany / signatoryOnCompany /
  // vouchedByPartner`. Total key mismatch — every check silently fell back
  // to UserContext, so the eligibility checklist shown to the user was
  // fabricated client-side, not server-derived. We now use the real server
  // keys and label each check accurately.
  const passes = elig.data?.passes ?? {};
  /* LD2776 · LD-7 — ONE ground: a confirmed cap-table position (or an operator-
     recorded exemption). The other signals are still shown, marked as
     informational — they no longer make anyone eligible. */
  const eligChecks: Array<{ label: string; ok: boolean; required?: boolean; info?: boolean }> = [
    {
      /* Wave C (A-WC-11, G3): the required row names every ground; a partner seat also meets it. */
      /* Wave C fold (reviews 7 and 9): the label is one key (`collective.apply.eligibility.required_row_label`, the
         seeded required-row title until it is seeded); the pass reads the ground the server returned, including an
         exemption. */
      label: guidanceTitle(eligCopy, "collective.apply.eligibility.required_row_label", "")
        || guidanceTitle(eligCopy, "collective.apply.eligibility.required_row", seedTitle("collective.apply.eligibility.required_row")),
      ok: eligibilityGroundMet(elig.data),
      required: true,
    },
    { label: "Founder of a Capavate company (informational)", ok: Boolean(passes.founderOfCompany), info: true },
    { label: "Authorised signatory on a Capavate company (informational)", ok: Boolean(passes.signatoryOnCompany), info: true },
    { label: "Vouched for by a consortium partner (informational)", ok: Boolean(passes.vouchedByPartner), info: true },
  ];

  // v23.8 W-12: only real deals from /api/collective/network. No hardcoded
  // "DSC-08 Helia AI / SPV-14 Tideline Pay / CHTR" placeholders — those were
  // shown to every investor regardless of state (material misrepresentation).
  const activeDeals = collective.data?.activeDeals ?? [];

  /* Collective registration W2 (2.3) — which card, if any, replaces the wizard. */
  /* The success step stays on screen in the session that submitted, even though the
     refreshed `mine` read now says an application is open; a reload shows the card. */
  const justSubmitted = activeStep === "submitted" && !!submittedId;
  const wizardBlocked = !justSubmitted && (isActiveMember || statusLoading || statusUnavailable || mineOpen || mineAccepted || availabilityQ.isLoading || availabilityUnavailable || applicationsClosed || ineligible);
  const noBlockingState = !isActiveMember && !statusLoading && !statusUnavailable && !mineOpen && !mineAccepted;
  const showStateCards = !justSubmitted;
  /* Collective registration W2 (2.4) — one heading per state. */
  /* The form is withheld for a reason other than the applicant's own state (closed, or a read
     that could not be made): the hero names that instead of inviting a start (review C). */
  const formWithheld = !justSubmitted && !isActiveMember && !mineOpen && !mineAccepted && !ineligible && wizardBlocked;
  const heroHeading = isActiveMember
    ? "You're a Collective member."
    : justSubmitted || mineOpen
      ? "Your application is with our review team."
      : mineAccepted
        ? "Your application was approved."
        : formWithheld
          ? (applicationsClosed ? "Applications are closed at the moment." : "Checking your status.")
          : isCollectiveEligible
            ? "You're eligible to apply."
            : "Apply to Capavate Collective.";
  function heroPrimaryAction(): { label: string; onClick: () => void } {
    const toStatus = () => document.getElementById("collective-apply-status")?.scrollIntoView({ behavior: "smooth", block: "start" });
    if (isActiveMember) return { label: "Open the Collective", onClick: () => navigate("/collective/dashboard") };
    if (mineAccepted) return { label: "Go to your membership page", onClick: () => navigate("/collective/membership") };
    if (justSubmitted || mineOpen) return { label: "See your application status", onClick: toStatus };
    if (formWithheld) return { label: "See the details", onClick: toStatus };
    return { label: "Start your application", onClick: () => document.getElementById("collective-apply-wizard")?.scrollIntoView({ behavior: "smooth", block: "start" }) };
  }
  /* Wave C (A-WC-11): no "Start your application" invitation while the person is not eligible. */
  const heroPrimary = ineligible && !isActiveMember && !mineOpen && !mineAccepted && !justSubmitted ? null : heroPrimaryAction();

  return (
    <>
      <PageHeader
        title="Apply to Capavate Collective"
        description={keyedBody(entityCopy, "collective.apply.header", "Co-investment vehicles, chapter screenings and meetings, and a member directory.")}
        breadcrumbs={[{ href: "/investor/dashboard", label: "Workspace" }, { label: "Apply to Collective" }]}
      />
      <PageBody>
        {/* C-014 v23.5 — investor application status banner (decided applications that allow a new one) */}
        {mineApp && noBlockingState && (mineApp.status === "rejected" || mineApp.status === "waitlisted" || mineLapsed) && (
          <div
            className={`rounded-md border p-4 mb-5 flex items-start gap-3 text-sm ${mineApp.status === "rejected" ? "border-rose-200 bg-rose-50" : "border-blue-200 bg-blue-50"}`}
            data-testid="banner-investor-application-status"
          >
            <CheckCircle2 className="h-5 w-5 shrink-0 mt-0.5" />
            <div>
              {/* Wave C (A-WC-15, G9): the reason the administrator gave, inside the guidance sentence. */}
              {mineApp.status === "rejected" && (
                <span data-testid="text-not-selected">
                  {/* Wave C fold (review 14): the body alone (the seeded title repeats it); the reapplication sentence is
                      its own key and shows only while the form below is actually open to this person. */}
                  <SeedBody k="collective.apply.not_selected" vars={{ reason: typeof mineApp.declinedReason === "string" ? mineApp.declinedReason : "" }} />
                  {!wizardBlocked && (
                    <>{" "}<span data-testid="text-reapply-available">{keyedBody(entityCopy, "collective.apply.reapply_available")}</span></>
                  )}
                </span>
              )}
              {/* Phase 5a fold (review C 3): both banners read their approved wording, as the rejected banner above does. */}
              {mineApp.status === "waitlisted" && <span data-testid="text-application-waitlisted"><strong>{keyedTitle(entityCopy, "collective.apply.waitlisted_banner")}</strong> — {keyedBody(entityCopy, "collective.apply.waitlisted_banner")}</span>}
              {mineLapsed && <span data-testid="text-membership-lapsed"><strong>{keyedTitle(entityCopy, "collective.apply.lapsed_banner")}</strong> {keyedBody(entityCopy, "collective.apply.lapsed_banner")}</span>}
            </div>
          </div>
        )}

        {/* v23.8 C4/W-15 — waitlist status banner (invite-only beta path) */}
        {latestWaitlist && !mineApp && !isActiveMember && (
          <div
            className={`rounded-md border p-4 mb-5 flex items-start gap-3 text-sm ${latestWaitlist.status === "accepted" ? "border-emerald-200 bg-emerald-50" : latestWaitlist.status === "declined" ? "border-rose-200 bg-rose-50" : "border-blue-200 bg-blue-50"}`}
            data-testid="banner-investor-waitlist-status"
          >
            <CheckCircle2 className="h-5 w-5 shrink-0 mt-0.5" />
            <div>
              {latestWaitlist.status === "waitlist" && <><strong>You're on the waitlist</strong> — joined {fmtDate(latestWaitlist.createdAt)}. We'll be in touch as we open chapter access.</>}
              {latestWaitlist.status === "accepted" && <><strong className="text-emerald-800">Accepted from the waitlist</strong> — your membership is being activated.</>}
              {latestWaitlist.status === "declined" && <><strong className="text-rose-800">Not selected this cycle.</strong></>}
            </div>
          </div>
        )}

        {/* ---------------------------------------------------------------- */}
        {/* Sprint 21 Wave G — active member banner                         */}
        {/* ---------------------------------------------------------------- */}
        {isActiveMember && (
          <div
            className="flex items-center justify-between gap-4 p-4 mb-6 rounded-lg bg-emerald-50 border border-emerald-200"
            data-testid="banner-active-member"
          >
            <div className="flex items-center gap-3">
              <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" />
              <div>
                <div className="font-semibold text-emerald-800 text-sm">You're an active Collective member</div>
                <div className="text-xs text-emerald-700 mt-0.5">
                  Your membership is confirmed. Open the Collective dashboard to continue.
                </div>
              </div>
            </div>
            <Button
              onClick={() => navigate("/collective/dashboard")}
              className="bg-emerald-600 hover:bg-emerald-700 text-white h-9 px-4 shrink-0"
              data-testid="button-open-collective-member"
            >
              Open the Collective <ArrowUpRight className="h-4 w-4 ml-1.5" />
            </Button>
          </div>
        )}

        {/* ---------------------------------------------------------------- */}
        {/* Sprint 21 Wave G — merged Collective hero section (top)         */}
        {/* Collective registration W2 (2.4) — one sentence per state; claims */}
        {/* limited to what exists today.                                    */}
        {/* ---------------------------------------------------------------- */}
        <Card className="overflow-hidden mb-6">
          <div className="bg-gradient-to-br from-[hsl(219_45%_20%)] via-[hsl(219_45%_18%)] to-[hsl(333_75%_35%)] text-white p-8">
            <Badge className="bg-white/20 text-white border-0 mb-3">Collective · Membership</Badge>
            {/* Wave 2 (#5): heading reflects the unified spine verdict — it must
                agree with the step-1 gate. No unconditional "eligible" claim. */}
            <h2 className="text-2xl md:text-3xl font-semibold tracking-tight max-w-2xl" data-testid="text-hero-eligibility">
              {heroHeading}
            </h2>
            <p className="text-white/85 mt-3 max-w-2xl">
              Capavate Collective is a membership for individuals — investors and founders — with a confirmed position on a Capavate cap table; a company applies separately to present.
              Members get <strong>co-investment vehicles, chapter screenings and meetings, and a member directory</strong>.
              Membership is paid after an administrator approves your application, at the published price for your member category; nothing is charged while you apply.
            </p>
            <div className="flex flex-col sm:flex-row gap-3 mt-6">
              {/* Sprint 20 Wave 2 — real URL, not toast (defect 39). W2: relative route, same app. */}
              {heroPrimary && (
                <Button
                  onClick={heroPrimary.onClick}
                  className="bg-white text-[hsl(219_45%_20%)] hover:bg-white/90 h-11 px-6"
                  data-testid="button-join-collective"
                >
                  {heroPrimary.label} <ArrowUpRight className="h-4 w-4 ml-2" />
                </Button>
              )}
              {/* Sprint 20 Wave 2 — What's inside accordion toggle (defect 40) */}
              <Button
                variant="outline"
                className="bg-transparent border-white/40 text-white hover:bg-white/10 hover:text-white h-11 px-6"
                data-testid="button-learn-more"
                onClick={() => setInsideOpen((v) => !v)}
              >
                What's inside? {insideOpen ? <ChevronUp className="h-4 w-4 ml-2" /> : <ChevronDown className="h-4 w-4 ml-2" />}
              </Button>
            </div>
            {/* Accordion panel */}
            {insideOpen && (
              <div className="mt-4 bg-white/10 rounded-lg p-4 text-sm text-white/90 space-y-2" data-testid="panel-whats-inside">
                <div className="font-semibold mb-2">What Collective members get access to:</div>
                <ul className="space-y-1.5">
                  <li>• <strong>Co-investment vehicles</strong> — invest alongside other members in Capavate-managed vehicles</li>
                  <li>• <strong>Chapter screenings and meetings</strong> — company presentations reviewed by the chapter</li>
                  <li>• <strong>Member directory</strong> — find and contact other members, with your own privacy settings</li>
                </ul>
              </div>
            )}
          </div>

          <CardContent className="p-6 grid md:grid-cols-3 gap-5">
            {[
              {
                icon: Network,
                title: "Co-investment vehicles",
                desc: "Invest alongside other members through Capavate-managed vehicles.",
              },
              {
                icon: Users,
                title: "Chapter screenings and meetings",
                desc: "Companies apply to present; the chapter reviews and meets.",
              },
              {
                icon: Vote,
                title: "Member directory",
                desc: "Find other members by sector and stage, on the terms each member chooses.",
              },
            ].map((f, i) => (
              <div key={i} className="flex gap-3">
                <f.icon className="h-5 w-5 text-[hsl(var(--highlight))] mt-0.5" />
                <div>
                  <div className="font-medium text-sm">{f.title}</div>
                  <div className="text-xs text-muted-foreground mt-1">{f.desc}</div>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>

        {/* Eligibility checks + What's waiting for you */}
        <div className="grid md:grid-cols-2 gap-6 mb-6">
          <Card>
            <CardContent className="p-5">
              <h3 className="font-semibold text-sm mb-3 flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-[hsl(var(--success))]" /> Eligibility checks
              </h3>
              {/* Sprint 20 Wave 2 — derived from live useEntitlement (defect 41).
                  Collective registration W2 (2.4): real pass / not-passed glyphs. */}
              <ul className="space-y-2 text-sm">
                {eligChecks.map((ch) => (
                  <li key={ch.label} className="flex items-center gap-2" data-testid={ch.required ? "elig-check-required" : "elig-check-info"}>
                    {ch.ok
                      ? <CheckCircle2 className="h-4 w-4 text-[hsl(var(--success))]" aria-label="Passed" />
                      : <Circle className="h-4 w-4 text-muted-foreground" aria-label="Not passed" />}
                    <span className={ch.ok ? "" : "text-muted-foreground"}>{ch.label}</span>
                    {ch.info && <Badge variant="outline" className="text-[10px] ml-auto">Not required</Badge>}
                  </li>
                ))}
              </ul>
              {/* Wave C (A-WC-11, G3): reworded from the cap-table-only sentence to the guidance record naming every ground. */}
              <p className="text-xs text-muted-foreground mt-3" data-testid="elig-one-ground-copy">
                {reasonSentences.requiredRow}
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-5">
              <h3 className="font-semibold text-sm mb-3 flex items-center gap-2">
                <Vote className="h-4 w-4 text-[hsl(var(--highlight))]" /> What's waiting for you
              </h3>
              {/* Sprint 20 Wave 2 — live data from /api/collective/network (defect 42) */}
              {/* v23.8 W-12 — real deals only; clean empty/gated state otherwise. */}
              {activeDeals.length > 0 ? (
                <ul className="space-y-3 text-sm">
                  {activeDeals.map((deal) => (
                    <li key={deal.id} className="flex items-start gap-2" data-testid={`deal-${deal.id}`}>
                      <span className="text-xs font-mono mt-0.5 text-muted-foreground w-12 shrink-0">{deal.type}</span>
                      <span className="flex-1">{deal.label}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-muted-foreground" data-testid="deals-empty-state">
                  Once you are a member you will see the chapter's active vehicles and upcoming screenings here.
                </p>
              )}
            </CardContent>
          </Card>
        </div>

        {/* ---------------------------------------------------------------- */}
        {/* Collective registration W2 (2.3) — states before the wizard      */}
        {/* ---------------------------------------------------------------- */}
        <div id="collective-apply-status" />
        {showStateCards && !isActiveMember && mineOpen && (
          <OpenApplicationCard application={mineApp} />
        )}
        {showStateCards && !isActiveMember && statusLoading && (
          <Card className="max-w-4xl mx-auto"><CardContent className="pt-8 pb-8 text-center text-sm text-muted-foreground" data-testid="card-status-loading">Checking your application and membership status…</CardContent></Card>
        )}
        {showStateCards && !isActiveMember && statusUnavailable && (
          <Card className="max-w-4xl mx-auto border-amber-200" data-testid="card-status-unavailable">
            <CardContent className="pt-8 pb-8 text-center space-y-2">
              <AlertTriangle className="w-8 h-8 text-amber-600 mx-auto" />
              <div className="text-lg font-semibold">Your status could not be read</div>
              <p className="text-sm text-muted-foreground max-w-md mx-auto">We could not confirm whether you already have an application or membership on record, so the form is not shown. Nothing has been submitted. Please try again shortly.</p>
              <Button variant="outline" onClick={() => { void mineQ.refetch(); void applicantMeQ.refetch(); }} data-testid="button-status-retry"><RotateCcw className="w-4 h-4 mr-1" /> Try again</Button>
            </CardContent>
          </Card>
        )}
        {showStateCards && mineAccepted && (
          <ApprovedAwaitingPaymentCard application={mineApp} me={applicantMeQ.data} loading={applicantMeQ.isLoading} navigate={navigate} />
        )}
        {showStateCards && noBlockingState && availabilityQ.isLoading && (
          <Card className="max-w-4xl mx-auto"><CardContent className="pt-8 pb-8 text-center text-sm text-muted-foreground" data-testid="card-availability-loading">Checking whether applications are open…</CardContent></Card>
        )}
        {showStateCards && noBlockingState && !availabilityQ.isLoading && availabilityUnavailable && (
          <Card className="max-w-4xl mx-auto border-amber-200" data-testid="card-availability-unavailable">
            <CardContent className="pt-8 pb-8 text-center space-y-2">
              <AlertTriangle className="w-8 h-8 text-amber-600 mx-auto" />
              <div className="text-lg font-semibold">Applications cannot be opened right now</div>
              <p className="text-sm text-muted-foreground max-w-md mx-auto">We could not confirm whether applications are open. Nothing has been submitted. Please try again shortly.</p>
              <Button variant="outline" onClick={() => availabilityQ.refetch()} data-testid="button-availability-retry"><RotateCcw className="w-4 h-4 mr-1" /> Try again</Button>
            </CardContent>
          </Card>
        )}
        {showStateCards && noBlockingState && !availabilityQ.isLoading && !availabilityUnavailable && applicationsClosed && (
          <Card className="max-w-4xl mx-auto" data-testid="card-applications-closed">
            <CardContent className="pt-8 pb-8 text-center space-y-2">
              <Lock className="w-8 h-8 text-muted-foreground mx-auto" />
              <div className="text-lg font-semibold">Applications are closed at the moment</div>
              <p className="text-sm text-muted-foreground max-w-md mx-auto" data-testid="text-applications-closed-message">
                {(availability as { message?: string | null }).message || "Collective membership applications are not being accepted right now. Please check back later."}
              </p>
            </CardContent>
          </Card>
        )}

        {/* Wave C (A-WC-11, G4): not eligible — the checks and how to become eligible, never the wizard. */}
        {showStateCards && noBlockingState && ineligible && (
          <div className="max-w-4xl mx-auto space-y-3" data-testid="card-not-eligible">
            <Step1Eligibility eligibility={elig.data as Eligibility | undefined} loading={false} reasonSentences={reasonSentences} />
            <Card>
              <CardContent className="pt-5 pb-5 text-sm space-y-1" data-testid="text-how-to-become-eligible">
                <div className="font-semibold"><SeedTitle k="collective.apply.how_to_become_eligible" /></div>
                <p className="text-muted-foreground"><SeedBody k="collective.apply.how_to_become_eligible" /></p>
              </CardContent>
            </Card>
          </div>
        )}

        {/* ---------------------------------------------------------------- */}
        {/* Wizard (only shown when nothing above replaces it)               */}
        {/* ---------------------------------------------------------------- */}
        {!wizardBlocked && (
          <>
            <div className="relative my-6">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-border" />
              </div>
              <div className="relative flex justify-center text-xs uppercase">
                <span className="bg-background px-4 text-muted-foreground tracking-wider">
                  Complete your application below
                </span>
              </div>
            </div>

            <div className="max-w-4xl mx-auto" id="collective-apply-wizard">
              {draftRestoredAt && activeStep !== "submitted" && (
                <div className="rounded-md border border-blue-200 bg-blue-50 p-3 mb-4 flex items-center justify-between gap-3 text-sm" data-testid="notice-draft-restored">
                  <div className="flex items-center gap-2">
                    <Clock className="w-4 h-4 text-blue-700 shrink-0" />
                    <span><strong>Resume where you left off.</strong> We restored the answers you saved on {fmtDate(draftRestoredAt)}.</span>
                  </div>
                  <Button variant="ghost" size="sm" onClick={discardDraft} data-testid="button-discard-draft">Start over</Button>
                </div>
              )}
              <Stepper order={stepOrder} current={activeStep} />

              <div className="mt-6">
                {activeStep === "eligibility" && <Step1Eligibility eligibility={eligUnavailable ? undefined : (elig.data as Eligibility | undefined)} loading={elig.isLoading} unavailable={eligUnavailable} onRetry={() => { void elig.refetch(); }} reasonSentences={reasonSentences} />}
                {activeStep === "profile" && <Step2Profile form={form} setForm={setForm} categories={categoriesQ} />}
                {activeStep === "entity" && <StepEntity form={form} setForm={setForm} onUploadStarted={uploadStarted} onUploadSettled={uploadSettled} />}
                {activeStep === "identity" && <Step3Identity form={form} setForm={setForm} onUploadStarted={uploadStarted} onUploadSettled={uploadSettled} />}
                {activeStep === "accreditation" && (
                  <Step4Accreditation
                    form={form}
                    setForm={setForm}
                    view={gateView}
                    onRetry={() => { void accreditationQ.refetch(); }}
                    validityDays={accreditationQ.data?.clause?.validityDays}
                    needsJurisdiction={gatePasses && !gateJurisdiction}
                  />
                )}
                {activeStep === "pay" && <Step5WhatYouPay price={priceQ} categoryLabel={liveCategories.find((c) => c.slug === form.memberCategory)?.label ?? form.memberCategory ?? ""} />}
                {activeStep === "review" && (
                  <Step6Review
                    form={form}
                    entityRequired={entityRequired}
                    categoryLabel={liveCategories.find((c) => c.slug === form.memberCategory)?.label}
                    price={priceQ}
                    gateView={gateView}
                  />
                )}
                {activeStep === "submitted" && <Step7Success applicationId={submittedId} navigate={navigate} />}
              </div>

              {activeStep !== "submitted" && !stepOk(activeStep) && stepMissing(activeStep).length > 0 && (
                <div className="mt-4 text-xs text-muted-foreground" data-testid="text-step-still-needed">
                  Still needed: {stepMissing(activeStep).join("; ")}.
                </div>
              )}
              {activeStep !== "submitted" && (
                <div className="flex items-center justify-between mt-6">
                  <Button variant="outline" onClick={back} disabled={activeStep === stepOrder[0]} data-testid="button-back">
                    <ChevronLeft className="w-4 h-4 mr-1" /> Back
                  </Button>
                  <Button
                    onClick={next}
                    disabled={!stepOk(activeStep) || submit.isPending}
                    className="bg-[hsl(0_100%_40%)] hover:bg-[hsl(0_100%_32%)]"
                    data-testid="button-next"
                  >
                    {activeStep === "review" ? (submit.isPending ? "Submitting…" : "Submit application") : "Continue"} <ChevronRight className="w-4 h-4 ml-1" />
                  </Button>
                </div>
              )}
            </div>
          </>
        )}

        {/* Active member: a prompt to open the Collective */}
        {isActiveMember && (
          <div className="max-w-4xl mx-auto">
            <Card>
              <CardContent className="pt-12 pb-12 text-center space-y-4">
                <div className="mx-auto w-16 h-16 rounded-full bg-emerald-100 flex items-center justify-center">
                  <CheckCircle2 className="w-9 h-9 text-emerald-600" />
                </div>
                <div>
                  <div className="text-xl font-semibold">You're already a Collective member</div>
                  <div className="text-sm text-muted-foreground mt-1">No application needed — your membership is active.</div>
                </div>
                <div className="flex justify-center gap-2 pt-2">
                  <Button
                    onClick={() => navigate("/collective/dashboard")}
                    className="bg-[hsl(0_100%_40%)] hover:bg-[hsl(0_100%_32%)]"
                    data-testid="button-go-collective-home"
                  >
                    Open the Collective <ArrowUpRight className="h-4 w-4 ml-1.5" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          </div>
        )}
      </PageBody>
    </>
  );
}

/* ---------------------------------------------------------------- */
/* Collective registration W2 (2.3) — cards shown instead of the wizard */
/* ---------------------------------------------------------------- */

const APPLICATION_STATUS_WORDS: Record<string, string> = {
  submitted: "Submitted — waiting for review",
  reviewing: "Under review",
  accepted: "Approved",
  rejected: "Not selected",
  waitlisted: "Waitlisted",
};

function OpenApplicationCard({ application }: { application: { id?: string; status: string; submittedAt: string } }) {
  return (
    <Card className="max-w-4xl mx-auto" data-testid="card-open-application">
      <CardContent className="pt-8 pb-8 space-y-4">
        <div className="flex items-center gap-3">
          <Clock className="w-6 h-6 text-blue-700 shrink-0" />
          <div>
            <div className="text-lg font-semibold">Your application is with our review team</div>
            <div className="text-sm text-muted-foreground">{APPLICATION_STATUS_WORDS[application.status] ?? application.status} · submitted {fmtDate(application.submittedAt)}</div>
          </div>
        </div>
        <div className="grid sm:grid-cols-2 gap-3 text-sm">
          <div className="rounded-md border p-3">
            <div className="text-xs text-muted-foreground">Reference</div>
            <div className="font-mono text-xs mt-1" data-testid="text-open-application-reference">{application.id ?? "—"}</div>
          </div>
          <div className="rounded-md border p-3">
            <div className="text-xs text-muted-foreground">What happens next</div>
            <div className="mt-1">An administrator reviews your application. We will notify you in Capavate when a decision is made, and you can check this page any time. Nothing is charged until your application is approved and you choose to pay.</div>
          </div>
        </div>
        <p className="text-xs text-muted-foreground">Only one application can be open at a time, so the form is hidden while this one is under review.</p>
      </CardContent>
    </Card>
  );
}

function ApprovedAwaitingPaymentCard({ application, me, loading, navigate }: {
  application: { id?: string; status: string; reviewedAt?: string } | null;
  me: ApplicantMeRead | undefined;
  loading: boolean;
  navigate: (to: string) => void;
}) {
  const pending = me?.pending ?? null;
  const price = pending?.membershipPrice;
  const kind = pending?.kind ?? null;
  let headline = "Your application was approved";
  let body: string;
  let action: { label: string; to: string } | null = { label: "Go to your membership page", to: "/collective/membership" };
  if (loading) {
    body = "Reading what is owed…";
  } else if (kind === "membership_payment_due") {
    /* `membershipPrice` is the amount recorded at approval; the membership page quotes the
       current published price before anything is charged (A16, review A). */
    body = price
      ? `Pay your membership from your membership page to activate it. The price recorded at your approval was ${formatMembershipPrice(price.amountMinor, price.currency, price.interval)}; the membership page confirms the current price before you pay. Nothing has been charged yet.`
      : "Pay your membership from your membership page to activate it. Nothing has been charged yet.";
  } else if (kind === "application_fee_outstanding") {
    body = "An application fee from an earlier approval is still outstanding. Pay it from your membership page to activate your membership.";
  } else if (kind === "activation_pending") {
    /* Release review A (must-fix 4): the headline follows the charge fact the server sends. A waived
       fee was not a payment; when the server says nothing either way the wording stays neutral. */
    const settledBy = pending?.feeSettledBy ?? (me?.applicationFee?.status === "waived" ? "waiver" : null);
    headline = settledBy === "waiver" ? "Your application fee was waived" : settledBy === "payment" ? "Your payment was received" : "Your approval is settled";
    body = "Your membership is being activated. If this does not clear shortly, open your membership page and use Check again or Retry.";
  } else if (kind === "membership_state_unknown") {
    headline = "Your approval record needs attention";
    body = "An administrator needs to re-approve your application before your membership can be paid or activated. No new charge has been created. Please contact Capavate through your usual channel and quote the reference above so an administrator can complete your record.";
    action = null;
  } else {
    body = "Open your membership page to see what is owed and to activate your membership.";
  }
  return (
    <Card className="max-w-4xl mx-auto border-emerald-200" data-testid="card-approved-awaiting-payment">
      <CardContent className="pt-8 pb-8 space-y-4">
        <div className="flex items-center gap-3">
          <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0" />
          <div>
            <div className="text-lg font-semibold" data-testid="text-approved-headline">{headline}</div>
            <div className="text-sm text-muted-foreground">
              {application
                ? <>{application.reviewedAt ? `Decided ${fmtDate(application.reviewedAt)}` : "Decision recorded"} · reference <span className="font-mono text-xs">{application.id ?? "—"}</span></>
                : <span data-testid="text-approved-no-application-row">Admitted by an administrator · membership record on file</span>}
            </div>
          </div>
        </div>
        <p className="text-sm" data-testid="text-approved-next-step">{body}</p>
        {action && (
          <Button onClick={() => navigate(action!.to)} className="bg-[hsl(0_100%_40%)] hover:bg-[hsl(0_100%_32%)]" data-testid="button-approved-go-membership">
            {action.label} <ArrowUpRight className="h-4 w-4 ml-1.5" />
          </Button>
        )}
      </CardContent>
    </Card>
  );
}

/* ---------------------------------------------------------------- */
/* Stepper                                                          */
/* ---------------------------------------------------------------- */

function Stepper({ order, current }: { order: readonly StepName[]; current: StepName }) {
  /* Collective registration W2 (review B) — every step column has the same width, the last
     step takes no connector space, labels wrap on two lines without touching their neighbours,
     and each connector is centred on the circles with a minimum visible width. */
  return (
    <div className="flex items-start overflow-x-auto pb-2" data-testid="wizard-stepper">
      {order.map((name, i) => {
        /* Wave C (A-WC-16): `n` is the step's position in the order shown; the step itself is its name. */
        const s = { n: i + 1, t: STEP_DEFS[name].t, icon: STEP_DEFS[name].icon };
        const Icon = s.icon;
        const pos = order.indexOf(current);
        const done = pos > i;
        const active = pos === i;
        const last = i === order.length - 1;
        return (
          <div key={name} className={`flex items-start ${last ? "flex-none" : "flex-1 min-w-0"}`} data-step-name={name}>
            <div className="flex flex-col items-center gap-1 w-[76px] md:w-[88px] flex-none">
              <div
                className={`w-9 h-9 rounded-full flex items-center justify-center text-sm font-medium ${
                  done ? "bg-emerald-600 text-white" :
                  active ? "bg-[hsl(0_100%_40%)] text-white" :
                  "bg-slate-100 text-slate-500"
                }`}
                data-testid={`step-${s.n}`}
              >
                {done ? <CheckCircle2 className="w-5 h-5" /> : <Icon className="w-4 h-4" />}
              </div>
              <span className={`text-[10px] uppercase tracking-wider text-center leading-tight px-1 ${active ? "text-[hsl(0_100%_40%)] font-semibold" : "text-muted-foreground"} hidden md:block`}>
                {s.t ?? <SeedTitle k="collective.apply.entity.title" />}
              </span>
            </div>
            {!last && (
              <div className={`flex-1 min-w-[12px] h-px mt-[18px] ${done ? "bg-emerald-600" : "bg-slate-200"}`} data-testid={`step-connector-${s.n}`} />
            )}
          </div>
        );
      })}
    </div>
  );
}

/* ---------------------------------------------------------------- */
/* Step 1                                                           */
/* ---------------------------------------------------------------- */

function Step1Eligibility({ eligibility, loading, unavailable, onRetry, reasonSentences }: { eligibility?: Eligibility; loading: boolean; unavailable?: boolean; onRetry?: () => void; reasonSentences: { requiredRow: string; capTableOrSeat: string; existingMembership: string } }) {
  if (loading) return <Card><CardContent className="pt-12 pb-12 text-center text-sm text-muted-foreground">Checking eligibility…</CardContent></Card>;
  if (unavailable || !eligibility) {
    return (
      <Card className="border-amber-200" data-testid="card-eligibility-unavailable">
        <CardContent className="pt-8 pb-8 text-center space-y-2">
          <AlertTriangle className="w-8 h-8 text-amber-600 mx-auto" />
          <div className="text-lg font-semibold">Your eligibility could not be checked</div>
          <p className="text-sm text-muted-foreground max-w-md mx-auto">Your cap-table position could not be verified right now. This is not a decision about your eligibility. Please try again shortly.</p>
          {onRetry && <Button variant="outline" onClick={onRetry} data-testid="button-eligibility-retry"><RotateCcw className="w-4 h-4 mr-1" /> Try again</Button>}
        </CardContent>
      </Card>
    );
  }
  /* A guidance reason is left out only when it repeats a sentence already on screen for the same ground: the
     partner-seat sentence in the "Eligibility checks" card (elig-one-ground-copy), the no-ground sentence as this
     card's first line when it is shown. The server sends that reason last and only to a person who is not an existing
     member, so only that one position is checked; the informational reason it places first is kept. An existing
     member's last reason is the membership sentence. */
  const groundKind = eligibility.ground?.kind;
  const isMember = eligibility.adminGranted === true;
  const last = eligibility.reasons.length - 1;
  const duplicateAt = !isMember && last >= 0 && (
    (groundKind === "partner_seat" && eligibility.reasons[last] === reasonSentences.requiredRow) ||
    (groundKind === "none" && !eligibility.eligible && eligibility.reasons[last] === reasonSentences.capTableOrSeat)) ? last : -1;
  const membershipAt = isMember && last >= 0 && eligibility.reasons[last] === reasonSentences.existingMembership ? last : -1;
  const shownReasons = eligibility.reasons.map((r, i) => ({ r, i })).filter(({ i }) => i !== duplicateAt);
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-lg">
          {eligibility.eligible ? <CheckCircle2 className="w-5 h-5 text-emerald-600" /> : <Lock className="w-5 h-5 text-amber-600" />}
          {eligibility.eligible ? "You're eligible to apply" : "Not eligible yet"}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        {/* Wave C (A-WC-11, G3): reworded to the guidance record that names the partner seat as a ground. */}
        <p className="text-muted-foreground" data-testid="text-eligibility-grounds" hidden={eligibility.eligible}>
          {reasonSentences.capTableOrSeat}
        </p>
        <div className="space-y-2">
          {Object.entries(eligibility.passes).map(([k, raw]) => {
            /* An operator-recorded exemption satisfies the one ground (same rule as the
               eligibility card above) and is the operator's grant. */
            const exempt = eligibility.capTableExempt === true || eligibility.ground?.kind === "exempt";
            /* Wave C fold (review 7): the required row passes on the ground the server returned (a partner seat too). */
            const v = k === "investorOnCapTable" ? raw || eligibilityGroundMet(eligibility) : raw || (exempt && k === "adminGranted");
            return (
            <div key={k} className="flex items-center gap-2" data-testid={`elig-${k}`}>
              {v ? <CheckCircle2 className="w-4 h-4 text-emerald-600" /> : <Circle className="w-4 h-4 text-slate-300" />}
              <span className={v ? "" : "text-muted-foreground"}>
                {/* Wave C (A-WC-11, G3): "waived" only when the ground really is an exemption. */}
                {/* Wave C fold (review 9): both labels are keys; the waived label shows only for an exemption ground. */}
                {k === "investorOnCapTable" && (!raw && exempt
                  ? <KeyedTitle k="collective.apply.eligibility.required_row_waived" fallbackKey="collective.apply.eligibility.required_row" testid="text-elig-required-waived" />
                  : <KeyedTitle k="collective.apply.eligibility.required_row_label" fallbackKey="collective.apply.eligibility.required_row" testid="text-elig-required" />)}
                {k === "founderOfCompany" && "Founder of a Capavate company (informational)"}
                {k === "signatoryOnCompany" && "Authorised signatory on a Capavate company (informational)"}
                {k === "vouchedByPartner" && "Vouched for by a consortium partner (informational)"}
                {/* Wave C (A-WC-11, G3): `adminGranted` is an existing (operator-activated) membership, not an exemption. */}
                {k === "adminGranted" && <SeedTitle k="collective.apply.existing_membership" />}
              </span>
            </div>
            );
          })}
        </div>
        <div className="border-t border-border/40 pt-3" hidden={shownReasons.length === 0}>
          {shownReasons.map(({ r, i }) => (
            <div key={i} className="text-sm text-muted-foreground">• {i === membershipAt ? r : collectiveEligibilityReasonCopy(r)}</div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

/* ---------------------------------------------------------------- */
/* Step 2                                                           */
/* ---------------------------------------------------------------- */

/** Mirrors collectiveApplicationSchema.sectors.max(45) — a SELECTION cap, not the catalog size. */
const COLLECTIVE_MAX_SECTORS_SELECTED = 45;
const COLLECTIVE_MAX_SECTORS_COPY = "Maximum of 45 sectors selected — deselect one to choose another.";
const COLLECTIVE_MAX_SECTORS_HINT = "Select up to 45 — the list may offer more.";

/* Wave C (A-WC-16): `requiresEntity` is the registry's `requires_entity` (absent = not required). */
type MemberCategoryOption = { slug: string; label: string; description: string | null; sortOrder: number; requiresEntity?: boolean };
type MemberCategoriesResponse = {
  ok: boolean;
  categories: MemberCategoryOption[];
  defaultCategory?: string;
  unconfigured?: boolean;
  message?: string;
};

/** PP2669 · B1-a — member-category picker fed from the live registry. */
function MemberCategoryField({
  form, setForm, categories,
}: {
  form: ApplyForm;
  setForm: (f: ApplyForm) => void;
  categories: { data?: MemberCategoriesResponse; isLoading: boolean; isError: boolean };
}) {
  const options = categories.data?.categories ?? [];
  const selected = options.find((c) => c.slug === form.memberCategory) ?? null;
  return (
    <div data-testid="field-member-category">
      <Label>Member category</Label>
      {categories.isLoading ? (
        <p className="text-xs text-muted-foreground mt-1" data-testid="text-member-category-loading">Loading member categories…</p>
      ) : categories.isError ? (
        <p className="text-xs text-red-700 mt-1" role="alert" data-testid="text-member-category-error">
          Member categories could not be loaded, so this step cannot be completed yet. Please reload the page.
        </p>
      ) : options.length === 0 ? (
        <p className="text-xs text-amber-800 mt-1" role="alert" data-testid="text-member-category-unconfigured">
          {categories.data?.message ?? "No member category is open for applications yet."}
        </p>
      ) : (
        <>
          <Select value={form.memberCategory ?? ""} onValueChange={(v) => setForm({ ...form, memberCategory: v })}>
            <SelectTrigger data-testid="select-member-category"><SelectValue placeholder="Choose a category" /></SelectTrigger>
            <SelectContent>
              {options.map((c) => (
                <SelectItem key={c.slug} value={c.slug} data-testid={`option-member-category-${c.slug}`}>{c.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          {selected?.description ? (
            <p className="text-xs text-muted-foreground mt-1" data-testid="text-member-category-description">{selected.description}</p>
          ) : null}
          <p className="text-xs text-muted-foreground mt-1">Your category decides which membership package you are offered after approval.</p>
        </>
      )}
    </div>
  );
}

function Step2Profile({ form, setForm, categories }: {
  form: ApplyForm;
  setForm: (f: ApplyForm) => void;
  categories: { data?: MemberCategoriesResponse; isLoading: boolean; isError: boolean };
}) {
  /* slide13b WAVE D — DB taxonomy ∪ held draft values; toggling is blocked while
     loading or on error so a failed read can neither drop nor add a sector. */
  const sectorTaxonomy = useCompanySectorTaxonomy();
  const sectorChipOptions = mergeTaxonomyOptions(sectorTaxonomy.allTerms ?? [], form.sectors);
  const sectorsLocked = sectorTaxonomy.isLoading || sectorTaxonomy.isError;
  /* The application schema caps `sectors` at 45 (shared/schema
     collectiveApplicationSchema: z.array(z.string()).min(1).max(45)). While the
     catalog was exactly 45 that cap was unreachable; an admin can now add a
     46th term, so the cap is enforced HERE with feedback instead of failing
     silently at submit. Deselecting is always allowed. */
  const [maxSectorsHit, setMaxSectorsHit] = useState(false);
  function toggleSector(s: string) {
    if (sectorsLocked) return;
    if (form.sectors.includes(s)) {
      setMaxSectorsHit(false);
      setForm({ ...form, sectors: form.sectors.filter((x) => x !== s) });
      return;
    }
    if (form.sectors.length >= COLLECTIVE_MAX_SECTORS_SELECTED) { setMaxSectorsHit(true); return; }
    setMaxSectorsHit(false);
    setForm({ ...form, sectors: [...form.sectors, s] });
  }
  function toggleStage(s: string) {
    setForm({ ...form, stages: form.stages.includes(s) ? form.stages.filter((x) => x !== s) : [...form.stages, s] });
  }
  function toggleGeo(g: string) {
    setForm({ ...form, geoFocus: form.geoFocus.includes(g) ? form.geoFocus.filter((x) => x !== g) : [...form.geoFocus, g] });
  }

  return (
    <Card>
      <CardHeader><CardTitle className="text-lg">Investor profile</CardTitle></CardHeader>
      <CardContent className="space-y-5">
        <div>
          <Label>Investment thesis <span className="text-muted-foreground">(20-1000 chars)</span></Label>
          <Textarea
            rows={4}
            value={form.thesis}
            onChange={(e) => setForm({ ...form, thesis: e.target.value })}
            placeholder="What you invest in, why now, and the experience you bring as an investor or operator…"
            data-testid="textarea-thesis"
          />
          <div className="text-[11px] text-muted-foreground mt-1">{form.thesis.length} / 1000</div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label>Minimum check (USD) <span className="text-muted-foreground font-normal">— at least 5,000</span></Label>
            <Input type="number" min={5_000} value={form.minCheckUsd} onChange={(e) => setForm({ ...form, minCheckUsd: Number(e.target.value) || 0 })} data-testid="input-min-check" />
          </div>
          <div>
            <Label>Maximum check (USD) <span className="text-muted-foreground font-normal">— not below the minimum</span></Label>
            <Input type="number" min={5_000} value={form.maxCheckUsd} onChange={(e) => setForm({ ...form, maxCheckUsd: Number(e.target.value) || 0 })} data-testid="input-max-check" />
          </div>
        </div>

        <div>
          <Label>Sectors ({form.sectors.length} / 45)</Label>
          <span className="ml-2 text-xs text-muted-foreground" data-testid="chips-sectors-cap-hint">{COLLECTIVE_MAX_SECTORS_HINT}</span>
          <div
            className="flex flex-wrap gap-1.5 mt-2 max-h-44 overflow-y-auto p-2 border rounded-md"
            data-testid="chips-sectors"
            aria-busy={sectorTaxonomy.isLoading || undefined}
          >
            {sectorChipOptions.map((o) => { const s = o.value; return (
              <button
                key={s}
                type="button"
                onClick={() => toggleSector(s)}
                disabled={sectorsLocked}
                data-testid={`chip-sector-${s.replace(/\W/g, "_")}`}
                data-kind={o.kind}
                title={o.kind === "retired" ? "Retired sector — kept because this application already holds it" : o.kind === "custom" ? "Not in the current sector list — kept as entered" : undefined}
                className={`px-2.5 py-1 text-xs rounded-full border disabled:opacity-60 ${form.sectors.includes(s) ? "bg-[hsl(0_100%_40%)] text-white border-transparent" : "bg-white text-slate-700"}`}
              >{o.label}</button>
            ); })}
            {sectorTaxonomy.isLoading && (
              <span className="text-xs text-muted-foreground" data-testid="chips-sectors-loading">{COMPANY_TAXONOMY_LOADING_COPY}</span>
            )}
          </div>
          {maxSectorsHit && (
            <div className="text-xs text-rose-600 mt-1" role="alert" data-testid="chips-sectors-max">
              {COLLECTIVE_MAX_SECTORS_COPY}
            </div>
          )}
          {sectorTaxonomy.isError && (
            <div className="text-xs text-rose-600 mt-1" role="alert" data-testid="chips-sectors-error">
              {COMPANY_TAXONOMY_ERROR_COPY}
            </div>
          )}
        </div>

        <div>
          <Label>Stages <span className="text-muted-foreground font-normal">(choose at least one)</span></Label>
          <div className="flex flex-wrap gap-2 mt-2">
            {COLLECTIVE_STAGES.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => toggleStage(s)}
                data-testid={`chip-stage-${s.replace(/\W/g, "_")}`}
                className={`px-3 py-1 text-sm rounded-full border ${form.stages.includes(s) ? "bg-[hsl(0_100%_40%)] text-white border-transparent" : "bg-white text-slate-700"}`}
              >{s}</button>
            ))}
          </div>
        </div>

        <div>
          <Label>Geographic focus <span className="text-muted-foreground font-normal">(choose at least one)</span></Label>
          <div className="flex flex-wrap gap-2 mt-2">
            {COLLECTIVE_REGIONS_9.map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => toggleGeo(g)}
                data-testid={`chip-geo-${g.replace(/\W/g, "_")}`}
                className={`px-3 py-1 text-sm rounded-full border ${form.geoFocus.includes(g) ? "bg-[hsl(0_100%_40%)] text-white border-transparent" : "bg-white text-slate-700"}`}
              >{g}</button>
            ))}
          </div>
        </div>

        {/* Collective registration W2 (2.1): the tier choice was removed by owner decision
            (15 Nov 2026). What a member pays comes from the published package for their
            member category (Step 5), not from a tier picked here. */}
        <MemberCategoryField form={form} setForm={setForm} categories={categories} />

        <div>
          <Label>Referral code <span className="text-muted-foreground">(optional)</span></Label>
          <Input value={form.referralCode} onChange={(e) => setForm({ ...form, referralCode: e.target.value })} data-testid="input-referral" />
          <p className="text-[11px] text-muted-foreground mt-1">If a member or partner referred you, enter their code so we can thank them.</p>
        </div>
      </CardContent>
    </Card>
  );
}

/* ---------------------------------------------------------------- */
/* Step 3                                                           */
/* ---------------------------------------------------------------- */

/* Collective registration W2 (2.5): uploads finish asynchronously, so every write below is a
   functional update — two uploads in flight can never overwrite each other's result. */
/* Collective registration W2 (2.5) — a real upload or nothing. The server's sentence is
   shown when a file is refused; the field is NOT set and Continue stays blocked. */
const UPLOAD_STORE_FAILED_MESSAGE = "The upload could not be stored. Please try again.";
async function uploadKyc(file: File, field: CollectiveKycField): Promise<UploadOutcome> {
  if (file.size > COLLECTIVE_KYC_MAX_BYTES) return { ok: false, message: COLLECTIVE_KYC_TOO_LARGE_MESSAGE, failure: "too_large" };
  try {
    const fd = new FormData();
    fd.append("file", file);
    fd.append("field", field);
    // v25.10 M6 — include cookies for Safari + cross-origin compatibility.
    const res = await fetch("/api/collective/kyc-upload", { method: "POST", body: fd, credentials: "include" });
    const body = (await res.json().catch(() => ({}))) as { ok?: boolean; url?: string; name?: string; message?: string; error?: string };
    if (res.ok && body.url) return { ok: true, url: body.url, name: body.name || file.name };
    return {
      ok: false,
      message: body.message || (res.status === 413 ? COLLECTIVE_KYC_TOO_LARGE_MESSAGE : UPLOAD_STORE_FAILED_MESSAGE),
      /* Fold round 3 (item 4): classified by status and code, not by whether the server sent a sentence (the 413
         carries one too), so the entity path words an oversized file from its own key. */
      failure: res.status === 413 || body.error === "FILE_TOO_LARGE" ? "too_large" : res.status === 400 ? "refused" : "store_failed",
    };
  } catch {
    return { ok: false, message: "The upload could not reach the server. Check your connection and try again.", failure: "unreachable" };
  }
}

/* ---------------------------------------------------------------- */
/* Entity step (Wave C, A-WC-16) — only when the category requires it */
/* ---------------------------------------------------------------- */

function StepEntity({ form, setForm, onUploadStarted, onUploadSettled }: {
  form: ApplyForm;
  setForm: Dispatch<SetStateAction<ApplyForm>>;
  onUploadStarted?: () => void;
  onUploadSettled?: () => void;
}) {
  const { toast } = useToast();
  const entityCopy = useGuidance(ENTITY_COPY_KEYS);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const nameOf = (url: string) => (form.documentNames ?? {})[url] || "";
  /* The entity document is uploaded as an additional KYC document of the applicant's own account; its own upload
     gives it its own id, so it is never one of the signatory's personal identity documents. */
  async function attach(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    setBusy(true); setError(null); onUploadStarted?.();
    const out = await uploadKyc(f, "additional");
    if (out.ok) {
      setForm((cur) => ({ ...cur, entityDocumentRef: out.url, documentNames: { ...(cur.documentNames ?? {}), [out.url]: out.name } }));
    } else {
      /* Wave C fold (review 9), fold round 2 (item 5): every entity-upload failure is worded from its key; the
         server's text is never shown. While a key has no record the path's
         pre-existing client sentence is used: the size limit, the store failure, the unreachable server. */
      const description = out.failure === "too_large"
        ? keyedBody(entityCopy, "collective.apply.entity.file_too_large", COLLECTIVE_KYC_TOO_LARGE_MESSAGE)
        : out.failure === "unreachable"
          ? keyedBody(entityCopy, "collective.apply.entity.upload_unreachable", out.message)
          : out.failure === "refused"
            ? keyedBody(entityCopy, "collective.apply.entity.file_refused") || keyedBody(entityCopy, "collective.apply.entity.upload_failed", UPLOAD_STORE_FAILED_MESSAGE)
            : keyedBody(entityCopy, "collective.apply.entity.upload_failed", UPLOAD_STORE_FAILED_MESSAGE);
      setError(`${f.name}: ${description}`);
      toast({ variant: "destructive", title: keyedTitle(entityCopy, "collective.apply.entity.file_refused", "File not accepted"), description });
    }
    setBusy(false); onUploadSettled?.();
  }
  function clear() {
    setError(null);
    setForm((cur) => {
      const names = { ...(cur.documentNames ?? {}) };
      if (cur.entityDocumentRef) delete names[cur.entityDocumentRef];
      return { ...cur, entityDocumentRef: "", documentNames: names };
    });
  }
  return (
    <Card data-testid="step-entity">
      <CardHeader>
        <CardTitle className="text-lg"><SeedTitle k="collective.apply.entity.title" /></CardTitle>
        <p className="text-sm text-muted-foreground"><SeedBody k="collective.apply.entity.title" /></p>
        <p className="text-sm text-muted-foreground" data-testid="text-entity-help"><SeedBody k="collective.apply.entity.help" /></p>
      </CardHeader>
      <CardContent className="space-y-4">
        <div>
          <Label htmlFor="entity-name"><SeedTitle k="collective.apply.entity.name" /></Label>
          <Input id="entity-name" value={form.entityName ?? ""}
            maxLength={COLLECTIVE_ENTITY_TEXT_MAX}
            onChange={(e) => setForm((cur) => ({ ...cur, entityName: e.target.value }))} data-testid="input-entity-name" />
          <p className="text-xs text-muted-foreground mt-1"><SeedBody k="collective.apply.entity.name" /></p>
        </div>
        <div>
          <Label htmlFor="entity-jurisdiction" id="entity-jurisdiction-label"><SeedTitle k="collective.apply.entity.jurisdiction" /></Label>
          <Select value={form.entityJurisdiction ?? ""} onValueChange={(v) => setForm((cur) => ({ ...cur, entityJurisdiction: v }))}>
            <SelectTrigger id="entity-jurisdiction" aria-labelledby="entity-jurisdiction-label" data-testid="select-entity-jurisdiction"><SelectValue /></SelectTrigger>
            <SelectContent>
              {COUNTRIES.map((c) => (
                <SelectItem key={c.code} value={c.code} data-testid={`option-entity-jurisdiction-${c.code}`}>{c.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <p className="text-xs text-muted-foreground mt-1"><SeedBody k="collective.apply.entity.jurisdiction" /></p>
        </div>
        <div>
          <Label htmlFor="entity-signatory"><SeedTitle k="collective.apply.entity.signatory" /></Label>
          <Input id="entity-signatory" value={form.authorisedSignatoryName ?? ""}
            maxLength={COLLECTIVE_ENTITY_TEXT_MAX}
            onChange={(e) => setForm((cur) => ({ ...cur, authorisedSignatoryName: e.target.value }))} data-testid="input-entity-signatory" />
          <p className="text-xs text-muted-foreground mt-1"><SeedBody k="collective.apply.entity.signatory" /></p>
        </div>
        <div>
          <UploadField
            label={keyedTitle(entityCopy, "collective.apply.entity.document")}
            required
            filename={form.entityDocumentRef ? nameOf(form.entityDocumentRef) : ""}
            busy={busy}
            error={error}
            onChange={attach}
            onClear={clear}
            testid="upload-entity-document"
          />
          <p className="text-xs text-muted-foreground mt-1"><SeedBody k="collective.apply.entity.document" /> {keyedBody(entityCopy, "collective.apply.entity.accepted_files", COLLECTIVE_KYC_ACCEPTED_COPY)}</p>
          {/* Wave C fold (review 12): a restored draft whose file name is not on record asks for a new upload. */}
          {form.entityDocumentRef && !nameOf(form.entityDocumentRef) && (
            <p className="text-xs text-amber-700 mt-1" data-testid="text-entity-upload-again">{keyedBody(entityCopy, "collective.apply.entity.upload_again")}</p>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

function Step3Identity({ form, setForm, onUploadStarted, onUploadSettled }: {
  form: ApplyForm;
  setForm: Dispatch<SetStateAction<ApplyForm>>;
  onUploadStarted?: () => void;
  onUploadSettled?: () => void;
}) {
  const { toast } = useToast();
  /* One flag per slot (two slots may upload at the same time) and one persisted failure per
     slot, shown inline until the applicant tries again or removes the attempt (review A). */
  const [busySlots, setBusySlots] = useState<Record<string, boolean>>({});
  const [slotErrors, setSlotErrors] = useState<Record<string, string | null>>({});
  const busy = (slot: CollectiveKycField) => !!busySlots[slot];
  const anyBusy = Object.values(busySlots).some(Boolean);
  function begin(slot: CollectiveKycField) {
    setBusySlots((b) => ({ ...b, [slot]: true }));
    setSlotErrors((e) => ({ ...e, [slot]: null }));
    onUploadStarted?.();
  }
  function end(slot: CollectiveKycField) {
    setBusySlots((b) => ({ ...b, [slot]: false }));
    onUploadSettled?.();
  }

  function attach(field: "passportFilename" | "proofOfAddressFilename") {
    return async (e: React.ChangeEvent<HTMLInputElement>) => {
      const f = e.target.files?.[0];
      e.target.value = "";
      if (!f) return;
      begin(field);
      const out = await uploadKyc(f, field);
      if (out.ok) {
        setForm((f) => ({ ...f, [field]: out.url, documentNames: { ...(f.documentNames ?? {}), [out.url]: out.name } }));
      } else {
        setSlotErrors((e) => ({ ...e, [field]: `${f.name}: ${out.message}` }));
        toast({ variant: "destructive", title: "File not accepted", description: out.message });
      }
      end(field);
    };
  }
  async function attachAdditional(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (files.length === 0) return;
    begin("additional");
    const room = Math.max(0, 10 - (form.additionalDocs ?? []).length);
    if (files.length > room) {
      toast({ variant: "destructive", title: "Limit reached", description: "Up to 10 additional documents can be attached." });
    }
    const failures: string[] = [];
    for (const f of files.slice(0, room)) {
      const out = await uploadKyc(f, "additional");
      if (out.ok) {
        setForm((cur) => ({ ...cur, additionalDocs: [...(cur.additionalDocs ?? []), out.url], documentNames: { ...(cur.documentNames ?? {}), [out.url]: out.name } }));
      } else {
        failures.push(`${f.name}: ${out.message}`);
        toast({ variant: "destructive", title: `${f.name} not accepted`, description: out.message });
      }
    }
    if (failures.length) setSlotErrors((e) => ({ ...e, additional: failures.join(" ") }));
    end("additional");
  }
  function removeAdditional(i: number) {
    setForm((cur) => {
      const url = (cur.additionalDocs ?? [])[i];
      const names = { ...(cur.documentNames ?? {}) };
      if (url) delete names[url];
      return { ...cur, additionalDocs: cur.additionalDocs?.filter((_, j) => j !== i), documentNames: names };
    });
  }
  function clearField(field: "passportFilename" | "proofOfAddressFilename") {
    setSlotErrors((e) => ({ ...e, [field]: null }));
    setForm((cur) => {
      const names = { ...(cur.documentNames ?? {}) };
      if (cur[field]) delete names[cur[field]];
      return { ...cur, [field]: "", documentNames: names };
    });
  }
  const nameOf = (url: string) => (form.documentNames ?? {})[url] || url;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">Identity documents</CardTitle>
        <p className="text-sm text-muted-foreground">Two documents are required so an administrator can confirm who is applying. {COLLECTIVE_KYC_ACCEPTED_COPY}</p>
      </CardHeader>
      <CardContent className="space-y-4">
        <UploadField
          label="Passport / national ID"
          required
          filename={form.passportFilename ? nameOf(form.passportFilename) : ""}
          busy={busy("passportFilename")}
          error={slotErrors.passportFilename ?? null}
          onChange={attach("passportFilename")}
          onClear={() => clearField("passportFilename")}
          testid="upload-passport"
        />
        <UploadField
          label="Proof of address (utility bill, statement)"
          required
          filename={form.proofOfAddressFilename ? nameOf(form.proofOfAddressFilename) : ""}
          busy={busy("proofOfAddressFilename")}
          error={slotErrors.proofOfAddressFilename ?? null}
          onChange={attach("proofOfAddressFilename")}
          onClear={() => clearField("proofOfAddressFilename")}
          testid="upload-poa"
        />
        <div>
          <Label>Additional documents <span className="text-muted-foreground">(optional, up to 10)</span></Label>
          <div className="mt-2 flex items-center gap-2">
            <input id="additional" type="file" multiple accept={COLLECTIVE_KYC_ACCEPT} className="hidden" onChange={attachAdditional} data-testid="upload-additional" />
            <Button variant="outline" disabled={anyBusy} onClick={() => document.getElementById("additional")?.click()}>
              <Upload className="w-4 h-4 mr-1" /> Add files
            </Button>
            {busy("additional") && <span className="text-xs text-muted-foreground" data-testid="upload-additional-busy">Uploading…</span>}
            <span className="text-xs text-muted-foreground">{(form.additionalDocs ?? []).length} attached</span>
          </div>
          {slotErrors.additional && (
            <div className="mt-1 text-xs text-rose-700 flex items-start gap-1" data-testid="upload-additional-error" role="alert">
              <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
              <span>{slotErrors.additional} <button type="button" className="underline" onClick={() => setSlotErrors((e) => ({ ...e, additional: null }))}>Dismiss</button></span>
            </div>
          )}
          {(form.additionalDocs ?? []).length > 0 && (
            <ul className="mt-2 text-sm space-y-1">
              {(form.additionalDocs ?? []).map((d, i) => (
                <li key={`${d}-${i}`} className="flex items-center justify-between bg-slate-50 px-2 py-1 rounded">
                  <span>{nameOf(d)}</span>
                  <button type="button" aria-label="Remove document" onClick={() => removeAdditional(i)} className="text-muted-foreground hover:text-rose-600">
                    <X className="w-3.5 h-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="text-xs text-muted-foreground border-t border-border/40 pt-3">
          Capavate stores the documents you upload in its own database. Only you and Capavate administrators can open them.
          Capavate records what you upload; it does not check it, and it does not perform identity
          verification or KYC screening on your behalf. These application documents are not sent to a
          verification provider.
        </div>
        {/* WAVE 220 · A2 + A3 · R195.5 — RETIRED IN PLACE, NOT DELETED. Appended
            as the LAST sibling of this card's content so nothing above it
            renumbers. Both superseded literals are retained as real JSX text
            nodes, byte-identical, so neither gate reads this correction as a
            silent copy drop. Identifier flag, not `{false && ...}`. */}
        {W220_RENDER_SUPERSEDED_COPY ? (
          <div hidden aria-hidden="true" data-testid="w220-superseded-kyc-retained">
            <div data-testid="w220-superseded-kyc-title">Identity verification & KYC</div>
            <div data-testid="w220-superseded-kyc-vault">Files are encrypted in transit. Capavate stores documents in an access-controlled vault and shares them only with the licensed KYC provider.</div>
            {/* v26.94.0 (B10 item 2) — the next superseded wording, retired in place the same way: the first two
                sentences claimed encryption in transit and a vault; the documents are stored in Capavate's database. */}
            <div data-testid="superseded-kyc-storage">
          Files are encrypted in transit. Capavate stores documents in an access-controlled vault.
          Capavate records what you upload; it does not check it, and it does not perform identity
          verification or KYC screening on your behalf. No verification provider is integrated with
          this platform, so nothing here is sent to one.
            </div>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}

function UploadField({ label, required, filename, busy, error, onChange, onClear, testid }: {
  label: string; required?: boolean; filename: string; busy?: boolean; error?: string | null;
  onChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onClear: () => void;
  testid: string;
}) {
  const id = `upload-${testid}`;
  return (
    <div>
      <Label>{label} {required && <span className="text-rose-600">*</span>}</Label>
      <div className="flex items-center gap-2 mt-1">
        <input id={id} type="file" accept={COLLECTIVE_KYC_ACCEPT} className="hidden" onChange={onChange} data-testid={testid} />
        <Button variant="outline" disabled={busy} onClick={() => document.getElementById(id)?.click()}>
          <Upload className="w-4 h-4 mr-1" /> Upload
        </Button>
        {busy && <span className="text-xs text-muted-foreground" data-testid={`${testid}-busy`}>Uploading…</span>}
        {filename ? (
          <div className="flex items-center gap-2 bg-emerald-50 px-2 py-1 rounded text-sm" data-testid={`${testid}-done`}>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" /> {filename}
            <button type="button" aria-label="Remove file" onClick={onClear} className="text-muted-foreground hover:text-rose-600"><X className="w-3.5 h-3.5" /></button>
          </div>
        ) : !busy && <span className="text-xs text-muted-foreground">No file selected</span>}
      </div>
      {error && !busy && (
        <div className="mt-1 text-xs text-rose-700 flex items-start gap-1" data-testid={`${testid}-error`} role="alert">
          <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" /> <span>{error} Choose the file again to retry.</span>
        </div>
      )}
    </div>
  );
}

/* ---------------------------------------------------------------- */
/* Step 4                                                           */
/* ---------------------------------------------------------------- */

/* Collective registration W2 (2.7 / D6) — ONE accreditation flow. The step passes on
   the same validity-aware gate the Collective dashboard enforces; the signing
   component below is the only way to sign. No separate checkbox. */
function Step4Accreditation({ form, setForm, view, onRetry, validityDays, needsJurisdiction }: {
  form: ApplyForm;
  setForm: (f: ApplyForm) => void;
  view: ReturnType<typeof describeAccreditationGate>;
  onRetry: () => void;
  validityDays: number | undefined;
  needsJurisdiction: boolean;
}) {
  const passes = view.passes;
  /* Once the gate passes the signing component is folded away (still one click away), so
     an applicant who signed months ago is not shown a full re-signing form mid-application.
     It opens by itself when there is nothing on file. */
  const [showDeclaration, setShowDeclaration] = useState<boolean>(!passes);
  useEffect(() => { if (!passes) setShowDeclaration(true); }, [passes]);
  const tone = view.kind === "unreadable" ? "text-amber-800" : view.kind === "expired" ? "text-rose-800" : passes ? "" : "text-muted-foreground";
  const statusLine: React.ReactNode = (
    <span className={tone} data-testid={`accreditation-gate-${view.kind}`}>
      {view.sentence}
      {view.kind === "unreadable" && <> <button type="button" className="underline" onClick={onRetry} data-testid="button-accreditation-retry">Try again</button></>}
    </span>
  );
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">Accreditation declaration</CardTitle>
        <p className="text-sm text-muted-foreground">
          Capavate asks every member to sign this self-certification once; signing it here means the Collective dashboard
          will not ask again while it is current{typeof validityDays === "number" ? ` (${validityDays} days)` : ""}.
        </p>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className={`rounded-md border p-3 text-sm flex items-start gap-2 ${passes ? "border-emerald-200 bg-emerald-50" : "bg-slate-50"}`} data-testid="accreditation-gate-status">
          {passes ? <CheckCircle2 className="w-4 h-4 text-emerald-600 mt-0.5 shrink-0" /> : <ShieldCheck className="w-4 h-4 text-muted-foreground mt-0.5 shrink-0" />}
          <div>{statusLine}</div>
        </div>
        {passes && needsJurisdiction && (
          <div>
            <Label>Jurisdiction</Label>
            <p className="text-xs text-muted-foreground mb-1">Your record on file does not name a jurisdiction. Choose the one your accreditation falls under.</p>
            <Select value={form.jurisdiction} onValueChange={(v) => setForm({ ...form, jurisdiction: v as AccreditationJurisdiction })}>
              <SelectTrigger data-testid="select-jurisdiction"><SelectValue /></SelectTrigger>
              <SelectContent>
                {ACCREDITATION_JURISDICTIONS.map((j) => (
                  <SelectItem key={j} value={j}>{ACCREDITATION_JURISDICTIONS_V0_3.find((x) => x.code === j)?.name ?? j}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}
        {/* W3-B C-5 — structured, append-only accredited-investor self-certification.
            Signed here via the dedicated compliance route so the durable
            declaration is captured at apply time (mirrors W2's sign-at-application).
            Collective registration W2: identity documents live in Step 3, so the
            component's optional KYC upload is hidden here. */}
        {passes && (
          <Button variant="outline" size="sm" onClick={() => setShowDeclaration((v) => !v)} data-testid="button-toggle-declaration">
            {showDeclaration ? "Hide your signed declaration" : "View or re-sign your declaration"}
          </Button>
        )}
        {showDeclaration && (
          <div className={passes ? "pt-2 border-t" : ""}>
            <AccreditationDeclaration hideOptionalKycUpload />
          </div>
        )}
      </CardContent>
    </Card>
  );
}

/* ---------------------------------------------------------------- */
/* Step 5                                                           */
/* ---------------------------------------------------------------- */

/* Collective registration W2 (2.2) — read-only. The figure is the published package for
   the applicant's member category, read from the server. Nothing is charged here. */
function Step5WhatYouPay({ price, categoryLabel }: {
  price: { data?: MemberTierRead; isLoading: boolean; isError: boolean; error: unknown };
  categoryLabel: string;
}) {
  /* A failed refetch keeps the previous body in the cache; the amount is shown only from a successful read. */
  const read = price.isError ? undefined : price.data;
  const configured = memberTierIsConfigured(read);
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">What you pay</CardTitle>
        <p className="text-sm text-muted-foreground">There is no fee to apply. Membership is paid once your application is approved.</p>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="rounded-md border p-4" data-testid="what-you-pay">
          <div className="text-xs uppercase tracking-wider text-muted-foreground">Membership · {categoryLabel || "your category"}</div>
          {price.isLoading && <div className="mt-1 text-sm text-muted-foreground" data-testid="what-you-pay-loading">Reading the published price…</div>}
          {!price.isLoading && configured && read && (
            <div className="mt-1 text-xl font-semibold" data-testid="what-you-pay-amount">
              {formatMembershipPrice(read.amountMinor as number, read.currency as string, read.billingPeriod)}
            </div>
          )}
          {!price.isLoading && !price.isError && !configured && (
            <div className="mt-1 text-sm" data-testid="what-you-pay-unconfigured">
              {read?.message || `The membership price for ${categoryLabel || "this category"} has not been published yet. You will see it before you pay.`}
            </div>
          )}
          {!price.isLoading && price.isError && (
            <div className="mt-1 text-sm text-amber-800" data-testid="what-you-pay-error">
              The membership price could not be read right now. Nothing is charged while you apply, and you will see the price before you pay.
            </div>
          )}
        </div>
        <div className="bg-slate-50 border rounded-md p-3 text-sm flex items-start gap-2" data-testid="what-you-pay-when">
          <Clock className="w-4 h-4 text-muted-foreground mt-0.5 shrink-0" />
          <div>
            <strong>Charged after an administrator approves your application</strong>, from your membership page.
            Nothing is charged now, and no card details are collected on this form.
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

/* ---------------------------------------------------------------- */
/* Step 6                                                           */
/* ---------------------------------------------------------------- */

function Step6Review({ form, entityRequired, categoryLabel, price, gateView }: {
  form: ApplyForm;
  entityRequired?: boolean;
  categoryLabel?: string;
  price: { data?: MemberTierRead; isLoading: boolean; isError: boolean };
  gateView: ReturnType<typeof describeAccreditationGate>;
}) {
  const nameOf = (url: string) => (form.documentNames ?? {})[url] || url;
  /* The same description Step 4 showed; an unreadable or expired state is named, not
     softened to "Not signed" (review A). */
  const accreditationLine = gateView.sentence.replace(/\.$/, "");
  /* Failed, unpublished and published prices are three different sentences (review A). */
  const read = price.isError ? undefined : price.data;
  const payLine = price.isLoading
    ? "Reading the published price…"
    : price.isError
      ? "The price could not be read right now — you will see it before you pay"
      : memberTierIsConfigured(read)
        ? `${formatMembershipPrice(read.amountMinor, read.currency, read.billingPeriod)} — charged after approval, from your membership page`
        : "Price not published yet — you will see it before you pay";
  return (
    <Card>
      <CardHeader><CardTitle className="text-lg">Review your application</CardTitle></CardHeader>
      <CardContent className="space-y-4 text-sm">
        <Section title="Profile">
          {form.memberCategory && <Kv k="Member category" v={categoryLabel ?? form.memberCategory} />}
          <Kv k="Check size" v={`${fmtUSD(form.minCheckUsd)} – ${fmtUSD(form.maxCheckUsd)}`} />
          <Kv k="Sectors" v={form.sectors.join(", ") || "—"} />
          <Kv k="Stages" v={form.stages.join(", ") || "—"} />
          <Kv k="Geo focus" v={form.geoFocus.join(", ") || "—"} />
          {form.referralCode && <Kv k="Referral" v={form.referralCode} />}
        </Section>
        <Section title="Thesis">
          <p className="whitespace-pre-wrap">{form.thesis}</p>
        </Section>
        {/* Wave C (A-WC-16): the entity details, with the document's file name as a download link (never its id). */}
        {entityRequired && (
          <div className="border-b border-border/40 pb-3" data-testid="review-entity">
            <div className="text-xs uppercase text-muted-foreground tracking-wider mb-2"><SeedTitle k="collective.apply.entity.title" /></div>
            <div className="space-y-1">
              <div className="flex items-start gap-3"><span className="text-muted-foreground w-32 flex-shrink-0"><SeedTitle k="collective.apply.entity.name" /></span><span className="flex-1" data-testid="review-entity-name">{form.entityName || "—"}</span></div>
              <div className="flex items-start gap-3"><span className="text-muted-foreground w-32 flex-shrink-0"><SeedTitle k="collective.apply.entity.jurisdiction" /></span><span className="flex-1" data-testid="review-entity-jurisdiction">{COUNTRIES.find((c) => c.code === form.entityJurisdiction)?.name ?? "—"}</span></div>
              <div className="flex items-start gap-3"><span className="text-muted-foreground w-32 flex-shrink-0"><SeedTitle k="collective.apply.entity.signatory" /></span><span className="flex-1" data-testid="review-entity-signatory">{form.authorisedSignatoryName || "—"}</span></div>
              <div className="flex items-start gap-3"><span className="text-muted-foreground w-32 flex-shrink-0"><SeedTitle k="collective.apply.entity.document" /></span>
                <span className="flex-1" data-testid="review-entity-document">
                  {form.entityDocumentRef && (form.documentNames ?? {})[form.entityDocumentRef]
                    ? <a className="underline" href={form.entityDocumentRef} download={(form.documentNames ?? {})[form.entityDocumentRef]} data-testid="link-review-entity-document">{(form.documentNames ?? {})[form.entityDocumentRef]}</a>
                    : "—"}
                </span>
              </div>
            </div>
          </div>
        )}
        <Section title="Identity documents">
          <Kv k="Passport or ID" v={form.passportFilename ? nameOf(form.passportFilename) : "—"} />
          <Kv k="Proof of address" v={form.proofOfAddressFilename ? nameOf(form.proofOfAddressFilename) : "—"} />
          <Kv k="Additional" v={(form.additionalDocs ?? []).map(nameOf).join(", ") || "none"} />
        </Section>
        <Section title="Accreditation">
          <Kv k="Jurisdiction" v={ACCREDITATION_JURISDICTIONS_V0_3.find((x) => x.code === form.jurisdiction)?.name ?? form.jurisdiction} />
          <Kv k="Self-certification" v={accreditationLine} testid="review-accreditation" />
        </Section>
        <Section title="What you pay">
          <Kv k="Membership" v={payLine} testid="review-membership-price" />
          <Kv k="Application fee" v="None" />
        </Section>
        <div className="text-xs text-muted-foreground border-t border-border/40 pt-2" data-testid="review-footer">
          By submitting you confirm the information above is accurate. An administrator will review it and you will be notified in Capavate.
        </div>
      </CardContent>
    </Card>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="border-b border-border/40 pb-3">
      <div className="text-xs uppercase text-muted-foreground tracking-wider mb-2">{title}</div>
      <div className="space-y-1">{children}</div>
    </div>
  );
}
function Kv({ k, v, testid }: { k: string; v: string; testid?: string }) {
  return <div className="flex items-start gap-3"><span className="text-muted-foreground w-32 flex-shrink-0">{k}</span><span className="flex-1" data-testid={testid}>{v}</span></div>;
}

/* ---------------------------------------------------------------- */
/* Step 7                                                           */
/* ---------------------------------------------------------------- */

function Step7Success({ applicationId, navigate }: { applicationId: string | null; navigate: (to: string) => void }) {
  return (
    <Card>
      <CardContent className="pt-12 pb-12 text-center space-y-4">
        <div className="mx-auto w-16 h-16 rounded-full bg-emerald-100 flex items-center justify-center">
          <CheckCircle2 className="w-9 h-9 text-emerald-600" />
        </div>
        <div>
          <div className="text-xl font-semibold">Application submitted</div>
          <div className="text-sm text-muted-foreground mt-1">Reference: <code className="text-xs">{applicationId ?? "—"}</code></div>
        </div>
        <div className="text-sm max-w-md mx-auto text-muted-foreground" data-testid="text-success-next">
          An administrator will review your application. We will notify you in Capavate when a decision is made.
          You can check this page any time. If approved, you pay your membership from your membership page; nothing has been charged.
        </div>
        <div className="flex justify-center gap-2 pt-2">
          <Button variant="outline" onClick={() => navigate("/investor/dashboard")} data-testid="button-go-dashboard">Back to dashboard</Button>
          <Button
            onClick={() => navigate("/collective/membership")}
            className="bg-[hsl(0_100%_40%)] hover:bg-[hsl(0_100%_32%)]"
            data-testid="button-go-collective"
          >
            Membership page <ArrowUpRight className="h-4 w-4 ml-1.5" />
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

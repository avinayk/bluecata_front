/**
 * Partner API hub · Wave 2 · Group C — the Sponsorship plans tab of the pricing console
 * (/admin/fees, in the group that holds Capavate membership pricing; the first line of the tab says
 * that these plans are separate from Consortium Partner membership). An admin picks a partner integration and sees every version
 * of every plan it offers its companies, with each version's status and how many sponsorships use
 * it; writes a draft (the price rule is explained on the page before anything can be activated);
 * activates or retires a version with a reason; and starts a new version from an existing one.
 *
 * Every row and count comes from `GET /api/admin/partner-integrations/:id/plans` (W2_INTERFACES
 * section 4). An amount is shown in its own currency and typed in major units, converted with the
 * currency's own number of decimal places. Every sentence is a guidance record.
 */
import { useState } from "react";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { decimalStringToMinor } from "@/lib/currency";
import { minorToMajorString } from "@/lib/moneyDisplay";
import {
  asList, PAGE_PATH, PATHS, send, useAdminRead, useRefreshAdminReads, type Integration,
} from "@/components/admin/partnerIntegrations/api";
import { ADMIN_COPY_PREFIX, useAdminCopy, useAdminCopyOf } from "@/components/admin/partnerIntegrations/copy";
import { mergeAdminCopy } from "@/components/admin/partnerIntegrations/partnerReferralDiscountApi";
import { FieldInput, ReasonDialog } from "@/components/admin/partnerIntegrations/ReasonDialog";
import {
  INVOICE_POLICIES, moneyText, storedOption, W2_PATHS, type PlanVersion,
} from "@/components/admin/partnerIntegrations/sponsorshipDelivery/api";
import {
  AdminFact, AdminHeading, AdminHelp, AdminSelect, AdminText, CountText, EmptyLine, ErrorLine, LoadingLine, StateChip, WhenText,
} from "@/components/admin/partnerIntegrations/widgets";

/** The three shapes a plan may have when it is activated (migration 0307, the price rule of `partner_sponsorship_plan`). */
const SHAPES = ["paid", "zero", "network"] as const;
type Shape = (typeof SHAPES)[number];
const SHAPE_COPY: Record<Shape, string> = { paid: "plans.rule_paid", zero: "plans.rule_zero", network: "plans.rule_network" };

const TERM_MIN = 1;
const TERM_MAX = 36;
const CLAIM_MIN = 7;
const CLAIM_MAX = 90;
const CODE_MAX = 64;

interface DraftForm {
  /** The version this draft replaces, or null for a plan with a new code. */
  from: PlanVersion | null;
  planCode: string;
  displayName: string;
  shape: Shape;
  months: string;
  amount: string;
  currency: string;
  zeroReason: string;
  invoicePolicy: string;
  claimWindowDays: string;
}

const EMPTY_FORM: DraftForm = {
  from: null, planCode: "", displayName: "", shape: "paid", months: "", amount: "", currency: "", zeroReason: "", invoicePolicy: "", claimWindowDays: "",
};

/** The shape a stored version has, or null when it has none of the three (a draft that cannot be activated as it is). */
function shapeOf(p: PlanVersion): Shape | null {
  if (p.accessProfile === "network") return "network";
  if (p.accessProfile !== "full") return null;
  if (typeof p.wholesaleMinor === "number" && p.wholesaleMinor > 0 && p.currency) return "paid";
  if (p.wholesaleMinor === 0 && !p.currency) return "zero";
  return null;
}

function formFrom(p: PlanVersion): DraftForm {
  const shape = shapeOf(p) ?? "paid";
  return {
    from: p,
    planCode: p.planCode,
    displayName: p.displayName,
    shape,
    months: shape === "network" ? "" : String(p.sponsoredTermMonths),
    amount: shape === "paid" && p.currency ? minorToMajorString(p.wholesaleMinor, p.currency) : "",
    currency: shape === "paid" ? p.currency ?? "" : "",
    zeroReason: shape === "zero" ? p.intentionalZeroReason ?? "" : "",
    invoicePolicy: shape === "paid" ? p.invoicePolicy ?? "" : "",
    claimWindowDays: p.claimWindowDays === null || p.claimWindowDays === undefined ? "" : String(p.claimWindowDays),
  };
}

const wholeNumber = (text: string): number | null => (/^\d+$/.test(text.trim()) ? Number(text.trim()) : null);

/** The amount typed, in the currency's minor units, or null when it is not a positive amount that currency can hold. */
function amountMinor(form: DraftForm): number | null {
  const currency = form.currency.trim().toUpperCase();
  if (!/^[A-Z]{3}$/.test(currency)) return null;
  try {
    const minor = decimalStringToMinor(form.amount, currency);
    return minor > 0 ? minor : null;
  } catch {
    return null;
  }
}

/** The record of the first thing missing from the form, or null when it can be sent. */
function missingIn(form: DraftForm): string | null {
  const code = form.planCode.trim();
  if (code.length < 1 || code.length > CODE_MAX) return "plans.code_required";
  if (form.displayName.trim() === "") return "plans.name_required";
  if (form.shape !== "network") {
    const months = wholeNumber(form.months);
    if (months === null || months < TERM_MIN || months > TERM_MAX) return "plans.months_invalid";
  }
  if (form.shape === "paid") {
    if (!/^[A-Za-z]{3}$/.test(form.currency.trim())) return "plans.currency_invalid";
    if (amountMinor(form) === null) return "plans.amount_invalid";
  }
  if (form.shape === "zero" && form.zeroReason.trim() === "") return "plans.zero_reason_required";
  if (form.claimWindowDays.trim() !== "") {
    const days = wholeNumber(form.claimWindowDays);
    if (days === null || days < CLAIM_MIN || days > CLAIM_MAX) return "plans.claim_window_invalid";
  }
  return null;
}

/** The body of `POST .../plans` for the form (W2_INTERFACES section 4). A field the chosen shape does not use is sent as null. */
function bodyOf(form: DraftForm, reason: string): Record<string, unknown> {
  const paid = form.shape === "paid";
  return {
    planCode: form.planCode.trim(),
    displayName: form.displayName.trim(),
    accessProfile: form.shape === "network" ? "network" : "full",
    sponsoredTermMonths: form.shape === "network" ? 0 : wholeNumber(form.months),
    wholesaleMinor: paid ? amountMinor(form) : form.shape === "zero" ? 0 : null,
    currency: paid ? form.currency.trim().toUpperCase() : null,
    intentionalZeroReason: form.shape === "zero" ? form.zeroReason.trim() : null,
    invoicePolicy: paid && form.invoicePolicy ? form.invoicePolicy : null,
    claimWindowDays: form.claimWindowDays.trim() === "" ? null : wholeNumber(form.claimWindowDays),
    supersedesId: form.from ? form.from.id : null,
    reason,
  };
}

const SPONSORSHIP_COUNTS = [
  { k: "plans.count_pending", field: "pending" },
  { k: "plans.count_active", field: "active" },
  { k: "plans.count_held", field: "held" },
  { k: "plans.count_ended", field: "ended" },
  { k: "plans.count_revoked", field: "revoked" },
] as const;

export interface PlanMonthlyDisplayFigure {
  amountMinor: number;
  currency: string;
  exact: boolean;
}

export interface PlanWholesaleMonthlyDisplayFigure extends PlanMonthlyDisplayFigure {
  equivalent: boolean;
}

export interface PlanDifferenceDisplayFigure {
  amountMinor: number | null;
  currency: string | null;
  exact: boolean | null;
  label: "no_difference" | "not_comparable" | null;
}

export interface PlanDisplayRow {
  listPerMonth: PlanMonthlyDisplayFigure | null;
  wholesalePerMonth: PlanWholesaleMonthlyDisplayFigure;
  differencePerMonth: PlanDifferenceDisplayFigure;
}

export const PLAN_DISPLAY_SHORT_KEYS = [
  "plans.display_list",
  "plans.display_share",
  "plans.display_difference",
  "plans.display_about",
  "plans.display_equivalent",
  "plans.display_no_difference",
  "plans.display_not_comparable",
] as const;

export const PLAN_DISPLAY_GUIDANCE_KEYS: readonly string[] = PLAN_DISPLAY_SHORT_KEYS.map(
  (k) => ADMIN_COPY_PREFIX + k,
);

function parseMonthlyFigure(raw: unknown): PlanMonthlyDisplayFigure | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (
    typeof r.amountMinor !== "number" ||
    !Number.isFinite(r.amountMinor) ||
    typeof r.currency !== "string" ||
    typeof r.exact !== "boolean"
  ) {
    return null;
  }
  return { amountMinor: r.amountMinor, currency: r.currency, exact: r.exact };
}

export function readPlanDisplayMap(data: unknown): Record<string, PlanDisplayRow> {
  if (!data || typeof data !== "object") return {};
  const rawDisplay = (data as { display?: unknown }).display;
  if (!rawDisplay || typeof rawDisplay !== "object") return {};

  const out: Record<string, PlanDisplayRow> = {};
  for (const [planId, entry] of Object.entries(rawDisplay as Record<string, unknown>)) {
    if (!entry || typeof entry !== "object") continue;
    const e = entry as Record<string, unknown>;
    const listPerMonth = e.listPerMonth === null ? null : parseMonthlyFigure(e.listPerMonth);
    if (e.listPerMonth !== null && !listPerMonth) continue;

    const wholesaleBase = parseMonthlyFigure(e.wholesalePerMonth);
    if (
      !wholesaleBase ||
      !e.wholesalePerMonth ||
      typeof (e.wholesalePerMonth as { equivalent?: unknown }).equivalent !== "boolean"
    ) {
      continue;
    }

    if (!e.differencePerMonth || typeof e.differencePerMonth !== "object") continue;
    const diff = e.differencePerMonth as Record<string, unknown>;
    const label =
      diff.label === "no_difference" || diff.label === "not_comparable" ? diff.label : null;
    out[planId] = {
      listPerMonth,
      wholesalePerMonth: {
        ...wholesaleBase,
        equivalent: (e.wholesalePerMonth as { equivalent: boolean }).equivalent,
      },
      differencePerMonth: {
        amountMinor:
          typeof diff.amountMinor === "number" && Number.isFinite(diff.amountMinor)
            ? diff.amountMinor
            : null,
        currency: typeof diff.currency === "string" ? diff.currency : null,
        exact: typeof diff.exact === "boolean" ? diff.exact : null,
        label,
      },
    };
  }
  return out;
}

export function SponsorshipPlansTab() {
  const baseCopy = useAdminCopy();
  const displayCopy = useAdminCopyOf(PLAN_DISPLAY_GUIDANCE_KEYS);
  const c = mergeAdminCopy(baseCopy, displayCopy);
  const refresh = useRefreshAdminReads();
  const integrationsRead = useAdminRead<unknown>(PATHS.integrations);
  const integrations = integrationsRead.isSuccess ? asList<Integration>(integrationsRead.data) : null;
  const [integrationId, setIntegrationId] = useState("");
  const consentRead = useAdminRead<unknown>(W2_PATHS.consentRecord);
  const plansRead = useAdminRead<unknown>(integrationId ? W2_PATHS.plans(integrationId) : null);
  const plans = plansRead.isSuccess ? asList<PlanVersion>(plansRead.data) : null;
  const displayMap = plansRead.isSuccess ? readPlanDisplayMap(plansRead.data) : {};
  const [code, setCode] = useState("");
  const [form, setForm] = useState<DraftForm | null>(null);
  const [action, setAction] = useState<{ kind: "activate" | "retire"; plan: PlanVersion } | null>(null);

  /* The approved consent record, read the way the claim notice is read; null while unread or unreadable. */
  const consentRecords = (() => {
    if (!consentRead.isSuccess) return null;
    const records = consentRead.data && typeof consentRead.data === "object" ? (consentRead.data as { records?: unknown }).records : null;
    return Array.isArray(records) ? records.filter((r): r is { id: string; version?: unknown } => !!r && typeof r === "object" && typeof (r as { id?: unknown }).id === "string") : null;
  })();
  const consentVersion = consentRecords && consentRecords.length > 0 && typeof consentRecords[0].version === "number" ? consentRecords[0].version : null;

  const set = <K extends keyof DraftForm>(field: K, value: DraftForm[K]) => setForm((f) => (f ? { ...f, [field]: value } : f));
  const codes = plans ? [...new Set(plans.items.map((p) => p.planCode))].sort() : [];
  const shown = plans ? plans.items.filter((p) => code === "" || p.planCode === code) : [];
  const versionOf = (id: string | null) => (id && plans ? plans.items.find((p) => p.id === id)?.version ?? null : null);
  const th = (k: string, testId: string) => (
    <TableHead><span className="inline-flex items-start gap-1.5">{c.t(k)}<AdminHelp k={k} testId={`plans-${testId}`} /></span></TableHead>
  );
  const displayTh = (k: string, testId: string) => (
    <TableHead data-testid={testId}>{c.t(k) || c.b(k)}</TableHead>
  );
  const displayCells = (planId: string, d: PlanDisplayRow | null) => (
    <>
      <TableCell className="text-xs">
        {d && (
          <span
            className="block"
            data-testid={`api-admin-plan-display-list-${planId}`}
            data-exact={d.listPerMonth ? String(d.listPerMonth.exact) : undefined}
          >
            {d.listPerMonth === null ? (
              <span data-testid={`api-admin-plan-display-list-unavailable-${planId}`}>
                {c.b("common.not_available")}
              </span>
            ) : (
              <>
                {!d.listPerMonth.exact && (
                  <span
                    className="mr-1 text-muted-foreground"
                    data-testid={`api-admin-plan-display-list-about-${planId}`}
                  >
                    {c.b("plans.display_about")}
                  </span>
                )}
                <span
                  className="tabular-nums"
                  data-testid={`api-admin-plan-display-list-amount-${planId}`}
                >
                  {moneyText(c, d.listPerMonth.amountMinor, d.listPerMonth.currency)}
                </span>
              </>
            )}
          </span>
        )}
      </TableCell>
      <TableCell className="text-xs">
        {d && (
          <span
            className="block"
            data-testid={`api-admin-plan-display-share-${planId}`}
            data-exact={String(d.wholesalePerMonth.exact)}
            data-equivalent={String(d.wholesalePerMonth.equivalent)}
          >
            {!d.wholesalePerMonth.exact && (
              <span
                className="mr-1 text-muted-foreground"
                data-testid={`api-admin-plan-display-share-about-${planId}`}
              >
                {c.b("plans.display_about")}
              </span>
            )}
            <span
              className="tabular-nums"
              data-testid={`api-admin-plan-display-share-amount-${planId}`}
            >
              {moneyText(c, d.wholesalePerMonth.amountMinor, d.wholesalePerMonth.currency)}
            </span>
            {d.wholesalePerMonth.equivalent && (
              <span
                className="block text-muted-foreground"
                data-testid={`api-admin-plan-display-share-equivalent-${planId}`}
              >
                {c.b("plans.display_equivalent")}
              </span>
            )}
          </span>
        )}
      </TableCell>
      <TableCell className="text-xs">
        {d && (
          <span
            className="block"
            data-testid={`api-admin-plan-display-difference-${planId}`}
            data-difference-label={d.differencePerMonth.label ?? undefined}
            data-exact={
              d.differencePerMonth.exact !== null
                ? String(d.differencePerMonth.exact)
                : undefined
            }
          >
            {d.differencePerMonth.label === "not_comparable" ? (
              <span data-testid={`api-admin-plan-display-difference-not-comparable-${planId}`}>
                {c.b("plans.display_not_comparable")}
              </span>
            ) : d.differencePerMonth.label === "no_difference" ? (
              <span data-testid={`api-admin-plan-display-difference-none-${planId}`}>
                {c.b("plans.display_no_difference")}
              </span>
            ) : (
              <>
                {d.differencePerMonth.exact === false && (
                  <span
                    className="mr-1 text-muted-foreground"
                    data-testid={`api-admin-plan-display-difference-about-${planId}`}
                  >
                    {c.b("plans.display_about")}
                  </span>
                )}
                <span
                  className="tabular-nums"
                  data-testid={`api-admin-plan-display-difference-amount-${planId}`}
                >
                  {moneyText(c, d.differencePerMonth.amountMinor, d.differencePerMonth.currency)}
                </span>
              </>
            )}
          </span>
        )}
      </TableCell>
    </>
  );

  async function saveDraft(reason: string) {
    if (!form || !integrationId) return;
    await send("POST", W2_PATHS.plans(integrationId), bodyOf(form, reason));
    await refresh();
  }

  async function act(reason: string) {
    if (!action || !integrationId) return;
    await send("POST", `${W2_PATHS.plans(integrationId)}/${encodeURIComponent(action.plan.id)}/${action.kind}`, { reason });
    await refresh();
  }

  const consentBlock = (testId: string) =>
    consentRead.isPending ? (
      <LoadingLine testId={`${testId}-consent`} />
    ) : consentRecords === null ? (
      <p className="text-sm text-amber-800" data-testid={`api-admin-${testId}-consent-unknown`}>{c.b("plans.consent_unknown")}</p>
    ) : consentRecords.length === 0 ? (
      <div className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900" data-testid={`api-admin-${testId}-consent-missing`}>
        <p className="font-medium">{c.t("plans.consent_missing")}</p>
        <p>{c.b("plans.consent_missing")}</p>
        <Link href={W2_PATHS.guidancePage} className="mt-1 inline-block font-medium underline" data-testid={`api-admin-${testId}-consent-link`}>{c.t("plans.consent_open_guidance")}</Link>
      </div>
    ) : (
      <p className="text-sm text-muted-foreground" data-testid={`api-admin-${testId}-consent-ready`}>
        {consentVersion === null ? c.b("plans.consent_ready") : c.b("plans.consent_ready_version", { version: consentVersion })}
      </p>
    );

  const actionShape = action ? shapeOf(action.plan) : null;

  return (
    <div className="space-y-6" data-testid="tab-sponsorship-plans">
      <Card>
        <CardHeader className="pb-2">
          <CardTitle><AdminHeading k="plans.tab" testId="plans-tab" /></CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <AdminText k="plans.group_note" testId="plans-group-note" />
          {integrationsRead.isPending ? (
            <LoadingLine testId="plans-integrations" />
          ) : !integrations ? (
            <ErrorLine testId="plans-integrations" onRetry={() => void integrationsRead.refetch()} />
          ) : integrations.items.length === 0 ? (
            <div className="space-y-1">
              <EmptyLine k="plans.no_integrations" testId="plans-integrations" />
              <Link href={PAGE_PATH} className="inline-block text-sm font-medium underline" data-testid="api-admin-plans-open-integrations">{c.t("plans.open_integrations")}</Link>
            </div>
          ) : (
            <div className="max-w-md">
              <AdminSelect
                k="plans.integration"
                testId="plans-integration"
                value={integrationId}
                onChange={(next) => { setIntegrationId(next); setCode(""); }}
                options={[
                  { value: "", label: c.b("plans.integration_choose") },
                  ...integrations.items.map((i) => ({
                    value: i.id,
                    label: c.b("plans.integration_option", { partner: i.partnerDisplayName, mode: storedOption(c, "state.mode_", i.mode) }),
                  })),
                ]}
              />
            </div>
          )}
          <div className="space-y-2" data-testid="api-admin-plans-price-rule">
            <AdminHeading k="plans.price_rule" testId="plans-price-rule" />
            <AdminText k="plans.price_rule" testId="plans-price-rule-intro" />
            <ul className="list-disc space-y-1 pl-5 text-sm">
              {SHAPES.map((s) => (
                <li key={s} data-testid={`api-admin-plans-rule-${s}`}>
                  <span className="font-medium">{c.t(SHAPE_COPY[s])}{": "}</span>
                  {c.b(SHAPE_COPY[s])}
                </li>
              ))}
            </ul>
          </div>
          <div className="space-y-1" data-testid="api-admin-plans-consent">
            <AdminHeading k="plans.consent" testId="plans-consent" />
            {consentBlock("plans")}
          </div>
        </CardContent>
      </Card>

      {integrationId !== "" && (
        <Card data-testid="api-admin-plans">
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 pb-2">
            <CardTitle><AdminHeading k="plans.list" testId="plans-list" /></CardTitle>
            <span className="inline-flex items-start gap-1.5">
              <Button type="button" size="sm" onClick={() => setForm(EMPTY_FORM)} data-testid="api-admin-plans-new">{c.t("plans.new")}</Button>
              <AdminHelp k="plans.new" testId="plans-new" />
            </span>
          </CardHeader>
          <CardContent className="space-y-3">
            {plansRead.isPending ? (
              <LoadingLine testId="plans" />
            ) : !plans ? (
              <ErrorLine testId="plans" onRetry={() => void plansRead.refetch()} />
            ) : plans.items.length === 0 && plans.total === 0 ? (
              <EmptyLine k="plans.empty" testId="plans" />
            ) : (
              <>
                {plans.items.length < plans.total && (
                  <AdminText k="plans.partial" testId="plans-partial" vars={{ shown: plans.items.length, total: plans.total }} className="text-xs text-amber-800" />
                )}
                <div className="max-w-xs">
                  <AdminSelect
                    k="plans.code_filter"
                    testId="plans-code"
                    value={code}
                    onChange={setCode}
                    options={[{ value: "", label: c.b("plans.code_all") }, ...codes.map((v) => ({ value: v, label: v }))]}
                  />
                </div>
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        {th("plans.plan", "plan")}
                        {th("plans.version", "version")}
                        {th("plans.status", "status")}
                        {th("plans.shape", "shape")}
                        {th("plans.term", "term")}
                        {th("plans.price", "price")}
                        {displayTh("plans.display_list", "api-admin-plans-head-display-list")}
                        {displayTh("plans.display_share", "api-admin-plans-head-display-share")}
                        {displayTh("plans.display_difference", "api-admin-plans-head-display-difference")}
                        {th("plans.claim_window", "claim-window")}
                        {th("plans.consent_version", "consent-version")}
                        {th("plans.effective", "effective")}
                        {th("plans.sponsorships", "sponsorships")}
                        <TableHead>
                          <span className="inline-flex items-start gap-1.5">{c.t("plans.activate")}<AdminHelp k="plans.activate" testId="plans-activate" /></span>
                          <span className="ml-3 inline-flex items-start gap-1.5">{c.t("plans.retire")}<AdminHelp k="plans.retire" testId="plans-retire" /></span>
                          <span className="ml-3 inline-flex items-start gap-1.5">{c.t("plans.new_version")}<AdminHelp k="plans.new_version" testId="plans-new-version" /></span>
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {shown.map((p) => {
                        const shape = shapeOf(p);
                        const replaced = versionOf(p.supersedesId);
                        const d = displayMap[p.id] ?? null;
                        return (
                          <TableRow key={p.id} data-testid={`api-admin-plan-row-${p.id}`}>
                            <TableCell className="text-xs">
                              <span className="block" data-testid={`api-admin-plan-name-${p.id}`}>{p.displayName}</span>
                              <span className="block font-mono" data-testid={`api-admin-plan-code-${p.id}`}>{p.planCode}</span>
                            </TableCell>
                            <TableCell className="text-xs tabular-nums">
                              <span className="block" data-testid={`api-admin-plan-version-${p.id}`}><CountText value={p.version} /></span>
                              {replaced !== null && (
                                <span className="block" data-testid={`api-admin-plan-replaces-${p.id}`}>{c.b("plans.replaces", { version: replaced })}</span>
                              )}
                            </TableCell>
                            <TableCell className="text-xs">
                              <StateChip kind="plan" value={p.status} testId={`plan-status-${p.id}`} />
                              {p.retiredAt && (
                                <>
                                  <span className="mt-1 block" data-testid={`api-admin-plan-retired-${p.id}`}><WhenText value={p.retiredAt} /></span>
                                  {p.retireReason && <span className="block" data-testid={`api-admin-plan-retire-reason-${p.id}`}>{p.retireReason}</span>}
                                </>
                              )}
                            </TableCell>
                            <TableCell className="text-xs" data-testid={`api-admin-plan-shape-${p.id}`}>
                              {shape ? c.t(SHAPE_COPY[shape]) : c.b("plans.shape_incomplete")}
                            </TableCell>
                            <TableCell className="tabular-nums" data-testid={`api-admin-plan-term-${p.id}`}>
                              {p.sponsoredTermMonths === 0 ? c.b("plans.term_none") : <CountText value={p.sponsoredTermMonths} />}
                            </TableCell>
                            <TableCell className="text-xs" data-testid={`api-admin-plan-price-${p.id}`}>
                              {shape === "network" ? c.b("plans.price_network") : shape === "zero" ? (
                                <>
                                  <span className="block">{c.b("plans.price_zero")}</span>
                                  <span className="block" data-testid={`api-admin-plan-zero-reason-${p.id}`}>{p.intentionalZeroReason}</span>
                                </>
                              ) : (
                                <>
                                  <span className="block tabular-nums">{moneyText(c, p.wholesaleMinor, p.currency)}</span>
                                  {p.invoicePolicy ? (
                                    <span className="block" data-testid={`api-admin-plan-invoice-${p.id}`}>{storedOption(c, "state.invoice_", p.invoicePolicy)}</span>
                                  ) : shape === "paid" ? (
                                    <span className="block text-muted-foreground" data-testid={`api-admin-plan-policy-missing-${p.id}`}>{c.b("receivables.policy_missing")}</span>
                                  ) : null}
                                </>
                              )}
                            </TableCell>
                            {displayCells(p.id, d)}
                            <TableCell className="tabular-nums" data-testid={`api-admin-plan-claim-window-${p.id}`}>
                              {p.claimWindowDays === null || p.claimWindowDays === undefined ? c.b("plans.claim_window_default") : <CountText value={p.claimWindowDays} />}
                            </TableCell>
                            <TableCell className="tabular-nums" data-testid={`api-admin-plan-consent-version-${p.id}`}>
                              {p.consentVersion === null || p.consentVersion === undefined ? c.b("common.none") : <CountText value={p.consentVersion} />}
                            </TableCell>
                            <TableCell className="text-xs" data-testid={`api-admin-plan-effective-${p.id}`}>
                              {p.status === "draft" ? c.b("plans.not_effective") : (
                                <>
                                  <span className="block"><WhenText value={p.effectiveFrom} /></span>
                                  {p.effectiveTo && <span className="block"><WhenText value={p.effectiveTo} /></span>}
                                </>
                              )}
                            </TableCell>
                            <TableCell className="text-xs">
                              {SPONSORSHIP_COUNTS.map((s) => (
                                <span key={s.field} className="block" data-testid={`api-admin-plan-${s.field}-${p.id}`}>{c.t(s.k)}{": "}<CountText value={p.sponsorships?.[s.field]} /></span>
                              ))}
                            </TableCell>
                            <TableCell>
                              <div className="flex flex-wrap gap-2">
                                {p.status === "draft" && (
                                  <Button type="button" size="sm" onClick={() => setAction({ kind: "activate", plan: p })} data-testid={`api-admin-plan-activate-${p.id}`}>{c.t("plans.activate")}</Button>
                                )}
                                {p.status === "active" && (
                                  <Button type="button" size="sm" variant="outline" onClick={() => setAction({ kind: "retire", plan: p })} data-testid={`api-admin-plan-retire-${p.id}`}>{c.t("plans.retire")}</Button>
                                )}
                                <Button type="button" size="sm" variant="outline" onClick={() => setForm(formFrom(p))} data-testid={`api-admin-plan-new-version-${p.id}`}>{c.t("plans.new_version")}</Button>
                              </div>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
              </>
            )}
          </CardContent>
        </Card>
      )}

      <ReasonDialog
        id="plan-draft"
        open={form !== null}
        onClose={() => setForm(null)}
        titleKey={form?.from ? "plans.new_version" : "plans.new"}
        validate={() => (form ? missingIn(form) : null)}
        onSubmit={saveDraft}
      >
        {form && (
          <div className="space-y-4">
            {form.from ? (
              <AdminFact k="plans.code" testId="plan-form-code-fixed">
                <span className="font-mono">{form.planCode}</span>
                <span className="block text-xs text-muted-foreground" data-testid="api-admin-plan-form-replaces">{c.b("plans.replaces", { version: form.from.version })}</span>
              </AdminFact>
            ) : (
              <FieldInput k="plans.code" testId="plan-form-code" value={form.planCode} onChange={(v) => set("planCode", v)} />
            )}
            <FieldInput k="plans.name" testId="plan-form-name" value={form.displayName} onChange={(v) => set("displayName", v)} />
            <AdminSelect
              k="plans.shape"
              testId="plan-form-shape"
              value={form.shape}
              onChange={(v) => set("shape", v as Shape)}
              options={SHAPES.map((s) => ({ value: s, label: c.t(SHAPE_COPY[s]) }))}
            />
            <p className="text-sm text-muted-foreground" data-testid="api-admin-plan-form-rule">{c.b(SHAPE_COPY[form.shape])}</p>
            <div hidden={form.shape === "network"} data-testid="api-admin-plan-form-term-fields">
              <FieldInput k="plans.months" testId="plan-form-months" type="number" inputMode="numeric" min={TERM_MIN} max={TERM_MAX} value={form.months} onChange={(v) => set("months", v)} />
            </div>
            <div className="grid gap-4 sm:grid-cols-2" hidden={form.shape !== "paid"} data-testid="api-admin-plan-form-paid-fields">
              <FieldInput k="plans.amount" testId="plan-form-amount" value={form.amount} onChange={(v) => set("amount", v)} />
              <FieldInput k="plans.currency" testId="plan-form-currency" value={form.currency} onChange={(v) => set("currency", v)} />
              <AdminSelect
                k="plans.invoice_policy"
                testId="plan-form-invoice-policy"
                value={form.invoicePolicy}
                onChange={(v) => set("invoicePolicy", v)}
                options={[{ value: "", label: c.b("plans.invoice_policy_none") }, ...INVOICE_POLICIES.map((v) => ({ value: v, label: storedOption(c, "state.invoice_", v) }))]}
              />
            </div>
            <div hidden={form.shape !== "zero"} data-testid="api-admin-plan-form-zero-fields">
              <FieldInput k="plans.zero_reason" testId="plan-form-zero-reason" value={form.zeroReason} onChange={(v) => set("zeroReason", v)} />
            </div>
            <FieldInput k="plans.claim_window" testId="plan-form-claim-window" type="number" inputMode="numeric" min={CLAIM_MIN} max={CLAIM_MAX} value={form.claimWindowDays} onChange={(v) => set("claimWindowDays", v)} />
            {consentBlock("plan-form")}
          </div>
        )}
      </ReasonDialog>

      <ReasonDialog
        id="plan-action"
        open={action !== null}
        onClose={() => setAction(null)}
        titleKey={action?.kind === "retire" ? "plans.retire" : "plans.activate"}
        onSubmit={act}
      >
        {action && (
          <div className="space-y-2 text-sm">
            <p data-testid="api-admin-plan-action-plan">
              <span className="font-medium">{action.plan.displayName}</span>{" "}
              <span className="font-mono">{action.plan.planCode}</span>{" "}
              <span>{c.t("plans.version")}{": "}<CountText value={action.plan.version} /></span>
            </p>
            {action.kind === "activate" && (
              <>
                {/* The rule this version is checked against when activate is pressed, said before it is pressed. */}
                <p data-testid="api-admin-plan-action-rule">
                  {actionShape ? (
                    <><span className="font-medium">{c.t(SHAPE_COPY[actionShape])}{": "}</span>{c.b(SHAPE_COPY[actionShape])}</>
                  ) : c.b("plans.shape_incomplete")}
                </p>
                {actionShape === "paid" && (
                  <p className="tabular-nums" data-testid="api-admin-plan-action-price">{c.t("plans.price")}{": "}{moneyText(c, action.plan.wholesaleMinor, action.plan.currency)}</p>
                )}
                {consentBlock("plan-action")}
              </>
            )}
          </div>
        )}
      </ReasonDialog>
    </div>
  );
}

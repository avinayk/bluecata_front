/**
 * Partner API hub · Wave 1 · Group C — one intake partner: its details, its agreement, its status,
 * its history and its integrations. Every change goes through the reason dialog.
 */
import { useId, useState, type ReactNode } from "react";
import { Link } from "wouter";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { fmtDate } from "@/lib/format";
import {
  integrationHref, PAGE_PATH, PATHS, REASON_MAX, reasonIsValid, refusalText, send, useAdminRead, useRefreshAdminReads, type IntakePartnerDetail,
} from "@/components/admin/partnerIntegrations/api";
import { useAdminCopy, useAdminCopyOf, type AdminCopy } from "@/components/admin/partnerIntegrations/copy";
import {
  asReferralDiscountView,
  formatCodeOptionLabel,
  formatReferralBenefit,
  FOUNDER_PRICING_MODELS_PATH,
  mergeAdminCopy,
  partnerReferralDiscountClosePath,
  partnerReferralDiscountPath,
  REFERRAL_ADMIN_GUIDANCE_KEYS,
  usableFounderModels,
} from "@/components/admin/partnerIntegrations/partnerReferralDiscountApi";
import { FieldInput, ReasonDialog } from "@/components/admin/partnerIntegrations/ReasonDialog";
import {
  AdminFact, AdminHeading, AdminHelp, AdminText, CountText, EmptyLine, ErrorLine, HelpToggle, LoadingLine, StateChip, WhenText,
} from "@/components/admin/partnerIntegrations/widgets";
import { NewIntegrationFlow } from "./NewIntegration";
import { partnerFormIncomplete, PartnerFields, type PartnerFormValues } from "./PartnersList";

type StatusAction = "active" | "suspended" | "ended";
const STATUS_COPY: Record<StatusAction, string> = { active: "partner.activate", suspended: "partner.suspend", ended: "partner.end" };

interface AgreementForm { version: string; sha256: string; signedByName: string; signedByTitle: string; signedByEmail: string; signedAt: string }
const EMPTY_AGREEMENT: AgreementForm = { version: "", sha256: "", signedByName: "", signedByTitle: "", signedByEmail: "", signedAt: "" };

/** Which status buttons a partner in this status is offered. The server decides; this only avoids offering a no-op. */
export function statusActionsFor(status: string): StatusAction[] {
  if (status === "ended") return [];
  if (status === "active") return ["suspended", "ended"];
  return ["active", "ended"];
}

/** The record name of the referral card's heading and help (named once; the fence reads attribute literals as sentences). */
const REFERRAL_WHAT_IT_IS = "referral.what_it_is";

function ReferralLabel({ c, k, testId, htmlFor }: { c: AdminCopy; k: string; testId: string; htmlFor?: string }) {
  return (
    <span className="inline-flex items-start gap-1.5">
      <label htmlFor={htmlFor} className="text-xs font-medium text-foreground" data-testid={`api-admin-label-${testId}`}>
        {c.t(k)}
      </label>
      <HelpToggle label={c.b("common.help", { name: c.t(k) })} body={c.b(k)} testId={testId} />
    </span>
  );
}

function ReferralFact({ c, k, testId, children }: { c: AdminCopy; k: string; testId: string; children: ReactNode }) {
  return (
    <div className="space-y-1">
      <ReferralLabel c={c} k={k} testId={testId} />
      <div className="text-sm" data-testid={`api-admin-fact-${testId}`}>{children}</div>
    </div>
  );
}

function ReferralReasonForm({
  c,
  id,
  onClose,
  titleKey,
  validate,
  onSubmit,
  children,
}: {
  c: AdminCopy;
  id: string;
  onClose: () => void;
  titleKey: string;
  validate?: () => string | null;
  onSubmit: (reason: string) => Promise<void>;
  children?: ReactNode;
}) {
  const { toast } = useToast();
  const reasonId = useId();
  const reasonHintId = useId();
  const [reason, setReason] = useState("");
  const [problem, setProblem] = useState<{ title: string | null; body: string; detail: string | null } | null>(null);
  const [busy, setBusy] = useState(false);
  const tid = `api-admin-dialog-${id}`;

  async function submit() {
    const missing = validate ? validate() : null;
    if (missing) {
      setProblem({ title: null, body: c.b(missing), detail: null });
      return;
    }
    if (!reasonIsValid(reason)) {
      setProblem({ title: null, body: c.b("common.reason_required"), detail: null });
      return;
    }
    setBusy(true);
    setProblem(null);
    try {
      await onSubmit(reason.trim());
      toast({ title: c.t("common.saved"), description: c.b("common.saved") });
      onClose();
    } catch (err) {
      setProblem(refusalText(c, err));
      setBusy(false);
    }
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle data-testid={`${tid}-title`}>{c.t(titleKey)}</DialogTitle>
        <DialogDescription data-testid={`${tid}-description`}>{c.b(titleKey)}</DialogDescription>
      </DialogHeader>
      <form
        className="space-y-4"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        {children}
        <div className="space-y-1.5">
          <ReferralLabel c={c} k="common.reason" testId={`${id}-reason`} htmlFor={reasonId} />
          <Textarea
            id={reasonId}
            value={reason}
            maxLength={REASON_MAX}
            rows={3}
            onChange={(e) => setReason(e.target.value)}
            data-testid={`${tid}-reason`}
            aria-describedby={reasonHintId}
          />
          <p id={reasonHintId} className="text-xs text-muted-foreground" data-testid={`${tid}-reason-hint`}>
            {c.b("reason_hint")}
          </p>
        </div>
        {problem && (
          <div
            className="rounded-md border border-rose-300 bg-rose-50 p-3 text-sm text-rose-800"
            role="alert"
            data-testid={`${tid}-problem`}
          >
            {problem.title && <p className="font-medium">{problem.title}</p>}
            <p>{problem.body}</p>
            {problem.detail && (
              <p className="mt-1" data-testid={`${tid}-problem-detail`}>
                {problem.detail}
              </p>
            )}
          </div>
        )}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose} data-testid={`${tid}-cancel`}>
            {c.t("common.cancel")}
          </Button>
          <Button type="submit" disabled={busy} data-testid={`${tid}-submit`}>
            {c.t("common.save")}
          </Button>
        </DialogFooter>
      </form>
    </>
  );
}

function ReferralReasonDialog({
  c,
  id,
  open,
  onClose,
  titleKey,
  validate,
  onSubmit,
  children,
}: {
  c: AdminCopy;
  id: string;
  open: boolean;
  onClose: () => void;
  titleKey: string;
  validate?: () => string | null;
  onSubmit: (reason: string) => Promise<void>;
  children?: ReactNode;
}) {
  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next) onClose(); }}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl" data-testid={`api-admin-dialog-${id}`}>
        {open && (
          <ReferralReasonForm
            c={c}
            id={id}
            onClose={onClose}
            titleKey={titleKey}
            validate={validate}
            onSubmit={onSubmit}
          >
            {children}
          </ReferralReasonForm>
        )}
      </DialogContent>
    </Dialog>
  );
}

function PartnerReferralDiscountCard({ partnerId }: { partnerId: string }) {
  const baseCopy = useAdminCopy();
  const referralCopy = useAdminCopyOf(REFERRAL_ADMIN_GUIDANCE_KEYS);
  const c = mergeAdminCopy(baseCopy, referralCopy);
  const refresh = useRefreshAdminReads();
  const rq = useAdminRead<unknown>(partnerReferralDiscountPath(partnerId));
  const [bindOpen, setBindOpen] = useState(false);
  const [closeOpen, setCloseOpen] = useState(false);
  const [selectedModelId, setSelectedModelId] = useState("");
  const [selectedCode, setSelectedCode] = useState("");
  const modelSelectId = useId();
  const codeSelectId = useId();

  const modelsRead = useAdminRead<unknown>(bindOpen ? FOUNDER_PRICING_MODELS_PATH : null);
  const models = modelsRead.isSuccess ? usableFounderModels(modelsRead.data) : [];
  const selectedModel = models.find((m) => m.id === selectedModelId) ?? null;

  const view = rq.isSuccess ? asReferralDiscountView(rq.data) : null;
  const active = view?.binding ?? null;

  function openBind() {
    setSelectedModelId(active?.pricingModelId ?? "");
    setSelectedCode(active?.code ?? "");
    setBindOpen(true);
  }

  function onModelChange(nextModelId: string) {
    setSelectedModelId(nextModelId);
    setSelectedCode("");
  }

  async function submitBind(reason: string) {
    await send("POST", partnerReferralDiscountPath(partnerId), {
      pricingModelId: selectedModelId,
      code: selectedCode,
      reason,
    });
    await refresh();
  }

  async function submitClose(reason: string) {
    await send("POST", partnerReferralDiscountClosePath(partnerId), { reason });
    await refresh();
  }

  return (
    <Card data-testid="api-admin-partner-referral">
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 pb-2">
        <CardTitle>
          <span className="inline-flex items-start gap-1.5">
            <span className="text-base font-semibold" data-testid="api-admin-heading-partner-referral">
              {c.t(REFERRAL_WHAT_IT_IS)}
            </span>
            <HelpToggle label={c.b("common.help", { name: c.t(REFERRAL_WHAT_IT_IS) })} body={c.b(REFERRAL_WHAT_IT_IS)} testId="partner-referral" />
          </span>
        </CardTitle>
        {view && (
          <div className="flex flex-wrap items-start gap-2">
            {active ? (
              <>
                <span className="inline-flex items-start gap-1.5">
                  <Button
                    type="button"
                    size="sm"
                    onClick={openBind}
                    data-testid="api-admin-partner-referral-replace"
                  >
                    {c.t("referral.replace")}
                  </Button>
                  <HelpToggle
                    label={c.b("common.help", { name: c.t("referral.replace") })}
                    body={c.b("referral.replace")}
                    testId="partner-referral-replace"
                  />
                </span>
                <span className="inline-flex items-start gap-1.5">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setCloseOpen(true)}
                    data-testid="api-admin-partner-referral-close"
                  >
                    {c.t("referral.close")}
                  </Button>
                  <HelpToggle
                    label={c.b("common.help", { name: c.t("referral.close") })}
                    body={c.b("referral.close")}
                    testId="partner-referral-close"
                  />
                </span>
              </>
            ) : (
              <span className="inline-flex items-start gap-1.5">
                <Button
                  type="button"
                  size="sm"
                  onClick={openBind}
                  data-testid="api-admin-partner-referral-bind"
                >
                  {c.t("referral.bind")}
                </Button>
                <HelpToggle
                  label={c.b("common.help", { name: c.t("referral.bind") })}
                  body={c.b("referral.bind")}
                  testId="partner-referral-bind"
                />
              </span>
            )}
          </div>
        )}
      </CardHeader>
      <CardContent className="space-y-4">
        {rq.isPending ? (
          <LoadingLine testId="partner-referral" />
        ) : rq.isError || !view ? (
          <ErrorLine testId="partner-referral" onRetry={() => void rq.refetch()} />
        ) : (
          <>
            <p className="text-sm text-muted-foreground" data-testid="api-admin-partner-referral-description">
              {c.b(REFERRAL_WHAT_IT_IS)}
            </p>

            {active ? (
              <div className="space-y-4" data-testid="api-admin-partner-referral-active">
                <div>
                  <Badge variant="outline" data-testid="api-admin-partner-referral-state">
                    {c.b("referral.state_active")}
                  </Badge>
                </div>

                {!active.usable && (
                  <div
                    role="alert"
                    className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900"
                    data-testid="api-admin-partner-referral-unusable"
                  >
                    <p className="font-medium" data-testid="api-admin-partner-referral-unusable-title">
                      {c.t("referral.bound_code_unusable")}
                    </p>
                    <p data-testid="api-admin-partner-referral-unusable-body">
                      {c.b("referral.bound_code_unusable")}
                    </p>
                  </div>
                )}

                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  <ReferralFact c={c} k="referral.model" testId="partner-referral-model">
                    {active.modelName ?? active.pricingModelId}
                  </ReferralFact>
                  <ReferralFact c={c} k="referral.code" testId="partner-referral-code">
                    <span className="font-mono">{active.code}</span>
                  </ReferralFact>
                  <ReferralFact c={c} k="referral.benefit" testId="partner-referral-benefit">
                    {formatReferralBenefit(active.kind, active.amount, active.currency) ?? c.b("common.not_available")}
                  </ReferralFact>
                  <ReferralFact c={c} k="referral.bound_at" testId="partner-referral-bound-at">
                    <WhenText value={active.createdAt} />
                  </ReferralFact>
                  <ReferralFact c={c} k="referral.bound_by" testId="partner-referral-bound-by">
                    {active.createdBy}
                  </ReferralFact>
                  <ReferralFact c={c} k="common.reason" testId="partner-referral-reason">
                    {active.reason}
                  </ReferralFact>
                </div>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground" data-testid="api-admin-partner-referral-none">
                {c.b("referral.none")}
              </p>
            )}

            <div className="space-y-2 pt-2" data-testid="api-admin-partner-referral-history-section">
              <span className="inline-flex items-start gap-1.5">
                <span className="text-sm font-semibold" data-testid="api-admin-heading-partner-referral-history">
                  {c.t("referral.history")}
                </span>
                <HelpToggle
                  label={c.b("common.help", { name: c.t("referral.history") })}
                  body={c.b("referral.history")}
                  testId="partner-referral-history"
                />
              </span>

              {view.history.length === 0 ? (
                <p className="text-sm text-muted-foreground" data-testid="api-admin-empty-partner-referral-history">
                  {c.b("referral.history_empty")}
                </p>
              ) : (
                <Table data-testid="api-admin-partner-referral-history">
                  <TableHeader>
                    <TableRow>
                      <TableHead>{c.t("referral.model")}</TableHead>
                      <TableHead>{c.t("referral.code")}</TableHead>
                      <TableHead>{c.t("referral.benefit")}</TableHead>
                      <TableHead>{c.t("referral.bound_at")}</TableHead>
                      <TableHead>{c.t("referral.bound_by")}</TableHead>
                      <TableHead>{c.t("referral.closed_at")}</TableHead>
                      <TableHead>{c.t("common.reason")}</TableHead>
                      <TableHead><span className="sr-only">{c.b("referral.state_closed")}</span></TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {view.history.map((h) => (
                      <TableRow key={h.id} data-testid={`api-admin-partner-referral-history-row-${h.id}`}>
                        <TableCell data-testid={`api-admin-partner-referral-history-model-${h.id}`}>
                          {h.modelName ?? h.pricingModelId}
                        </TableCell>
                        <TableCell className="font-mono text-xs" data-testid={`api-admin-partner-referral-history-code-${h.id}`}>
                          {h.code}
                        </TableCell>
                        <TableCell data-testid={`api-admin-partner-referral-history-benefit-${h.id}`}>
                          {formatReferralBenefit(h.kind, h.amount, h.currency) ?? c.b("common.not_available")}
                        </TableCell>
                        <TableCell className="text-xs">
                          <WhenText value={h.createdAt} />
                        </TableCell>
                        <TableCell>{h.createdBy}</TableCell>
                        <TableCell className="text-xs">
                          <WhenText value={h.closedAt} />
                        </TableCell>
                        <TableCell>{h.closedReason}</TableCell>
                        <TableCell>
                          <Badge variant="secondary" data-testid={`api-admin-partner-referral-history-state-${h.id}`}>
                            {c.b("referral.state_closed")}
                          </Badge>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </div>
          </>
        )}
      </CardContent>

      <ReferralReasonDialog
        c={c}
        id="partner-referral-bind"
        open={bindOpen}
        onClose={() => setBindOpen(false)}
        titleKey={active ? "referral.replace" : "referral.bind"}
        validate={() => (!selectedModelId || !selectedCode ? "referral.form_incomplete" : null)}
        onSubmit={submitBind}
      >
        <div className="space-y-4">
          {modelsRead.isPending ? (
            <LoadingLine testId="partner-referral-models" />
          ) : modelsRead.isError ? (
            <ErrorLine testId="partner-referral-models" onRetry={() => void modelsRead.refetch()} />
          ) : (
            <>
              <div className="space-y-1.5">
                <ReferralLabel c={c} k="referral.model" testId="partner-referral-select-model" htmlFor={modelSelectId} />
                <select
                  id={modelSelectId}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
                  value={selectedModelId}
                  onChange={(e) => onModelChange(e.target.value)}
                  data-testid="api-admin-select-partner-referral-model"
                >
                  <option value="">{c.b("referral.model_choose")}</option>
                  {models.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <ReferralLabel c={c} k="referral.code" testId="partner-referral-select-code" htmlFor={codeSelectId} />
                <select
                  id={codeSelectId}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
                  value={selectedCode}
                  disabled={!selectedModel || selectedModel.codes.length === 0}
                  onChange={(e) => setSelectedCode(e.target.value)}
                  data-testid="api-admin-select-partner-referral-code"
                >
                  <option value="">{c.b("referral.code_choose")}</option>
                  {(selectedModel?.codes ?? []).map((opt) => (
                    <option key={opt.code} value={opt.code}>
                      {formatCodeOptionLabel(opt)}
                    </option>
                  ))}
                </select>
                {selectedModel && selectedModel.codes.length === 0 && (
                  <p className="text-xs text-amber-800" data-testid="api-admin-partner-referral-no-usable-codes">
                    {c.b("referral.no_usable_codes")}
                  </p>
                )}
              </div>
            </>
          )}
        </div>
      </ReferralReasonDialog>

      <ReferralReasonDialog
        c={c}
        id="partner-referral-close"
        open={closeOpen}
        onClose={() => setCloseOpen(false)}
        titleKey="referral.close"
        onSubmit={submitClose}
      />
    </Card>
  );
}
function dayOf(value: string | null): string | null {
  return value && /^\d{4}-\d{2}-\d{2}/.test(value) ? fmtDate(value.slice(0, 10)) : null;
}

export function PartnerDetailView({ partnerId }: { partnerId: string }) {
  const c = useAdminCopy();
  const refresh = useRefreshAdminReads();
  const q = useAdminRead<IntakePartnerDetail | null>(PATHS.partner(partnerId));
  const [editing, setEditing] = useState(false);
  const [editForm, setEditForm] = useState<PartnerFormValues | null>(null);
  const [statusAction, setStatusAction] = useState<StatusAction | null>(null);
  const [recording, setRecording] = useState(false);
  const [agreement, setAgreement] = useState<AgreementForm>(EMPTY_AGREEMENT);

  const back = (
    <Button asChild size="sm" variant="outline">
      <Link href={PAGE_PATH} data-testid="api-admin-back-partners">{c.t("common.all_partners")}</Link>
    </Button>
  );

  if (q.isPending) return <div className="space-y-3">{back}<LoadingLine testId="partner" /></div>;
  if (q.isError) return <div className="space-y-3">{back}<ErrorLine testId="partner" onRetry={() => void q.refetch()} /></div>;
  const p = q.data;
  if (!p || typeof p.id !== "string") return <div className="space-y-3">{back}<AdminText k="partner.not_found" testId="partner-not-found" /></div>;

  const history = Array.isArray(p.history) ? p.history : null;
  const integrations = Array.isArray(p.integrations) ? p.integrations : null;
  const signedDay = dayOf(p.agreementSignedAt);

  function openEdit() {
    setEditForm({
      legalName: p!.legalName ?? "",
      displayName: p!.displayName ?? "",
      websiteUrl: p!.websiteUrl ?? "",
      billingEmail: p!.billingEmail ?? "",
      billingContactName: p!.billingContactName ?? "",
    });
    setEditing(true);
  }

  async function saveEdit(reason: string) {
    const f = editForm as PartnerFormValues;
    await send("PATCH", PATHS.partner(partnerId), {
      legalName: f.legalName.trim(),
      displayName: f.displayName.trim(),
      websiteUrl: f.websiteUrl.trim() || null,
      billingEmail: f.billingEmail.trim(),
      billingContactName: f.billingContactName.trim(),
      reason,
    });
    await refresh();
  }

  async function saveStatus(reason: string) {
    await send("POST", `${PATHS.partner(partnerId)}/status`, { status: statusAction, reason });
    await refresh();
  }

  function agreementProblem(): string | null {
    if (!agreement.version.trim() || !agreement.sha256.trim() || !agreement.signedByName.trim() || !agreement.signedAt) return "partner.agreement_incomplete";
    if (!/^[0-9a-f]{64}$/.test(agreement.sha256.trim().toLowerCase())) return "partner.agreement_sha256_invalid";
    return null;
  }

  async function saveAgreement(reason: string) {
    await send("POST", `${PATHS.partner(partnerId)}/agreement`, {
      agreementVersion: agreement.version.trim(),
      agreementSha256: agreement.sha256.trim().toLowerCase(),
      signedByName: agreement.signedByName.trim(),
      ...(agreement.signedByTitle.trim() ? { signedByTitle: agreement.signedByTitle.trim() } : {}),
      ...(agreement.signedByEmail.trim() ? { signedByEmail: agreement.signedByEmail.trim() } : {}),
      signedAt: `${agreement.signedAt}T00:00:00.000Z`,
      reason,
    });
    await refresh();
    setAgreement(EMPTY_AGREEMENT);
  }

  return (
    <div className="space-y-6" data-testid="api-admin-partner">
      {back}

      <Card data-testid="api-admin-partner-details">
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 pb-2">
          <CardTitle><AdminHeading k="partner.details" testId="partner-details" /></CardTitle>
          <div className="flex flex-wrap items-start gap-2">
            <span className="inline-flex items-start gap-1.5">
              <Button type="button" size="sm" variant="outline" onClick={openEdit} data-testid="api-admin-partner-edit">{c.t("partner.edit")}</Button>
              <AdminHelp k="partner.edit" testId="partner-edit" />
            </span>
            {statusActionsFor(p.status).map((action) => (
              <span key={action} className="inline-flex items-start gap-1.5">
                <Button
                  type="button"
                  size="sm"
                  variant={action === "active" ? "default" : "outline"}
                  onClick={() => setStatusAction(action)}
                  data-testid={`api-admin-partner-status-${action}`}
                >
                  {c.t(STATUS_COPY[action])}
                </Button>
                <AdminHelp k={STATUS_COPY[action]} testId={`partner-status-${action}`} />
              </span>
            ))}
          </div>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <AdminFact k="partners.display_name" testId="partner-display-name">{p.displayName}</AdminFact>
          <AdminFact k="partners.legal_name" testId="partner-legal-name">{p.legalName}</AdminFact>
          <AdminFact k="partners.status" testId="partner-status"><StateChip kind="partner" value={p.status} testId="partner-status" /></AdminFact>
          <AdminFact k="partners.website" testId="partner-website">{p.websiteUrl || c.b("common.none")}</AdminFact>
          <AdminFact k="partners.billing_email" testId="partner-billing-email">{p.billingEmail}</AdminFact>
          <AdminFact k="partners.billing_contact" testId="partner-billing-contact">{p.billingContactName}</AdminFact>
        </CardContent>
      </Card>

      <Card data-testid="api-admin-partner-agreement">
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 pb-2">
          <CardTitle><AdminHeading k="partner.agreement" testId="partner-agreement" /></CardTitle>
          <span className="inline-flex items-start gap-1.5">
            <Button type="button" size="sm" onClick={() => setRecording(true)} data-testid="api-admin-partner-record-agreement">{c.t("partner.record_agreement")}</Button>
            <AdminHelp k="partner.record_agreement" testId="partner-record-agreement" />
          </span>
        </CardHeader>
        <CardContent>
          {p.agreementVersion ? (
            <div className="grid gap-4 sm:grid-cols-3">
              <AdminFact k="partner.agreement_version" testId="partner-agreement-version">{p.agreementVersion}</AdminFact>
              <AdminFact k="partner.signed_at" testId="partner-agreement-signed">{signedDay ?? c.b("common.not_available")}</AdminFact>
              <AdminFact k="partner.agreement_recorded_at" testId="partner-agreement-recorded"><WhenText value={p.agreementRecordedAt} /></AdminFact>
            </div>
          ) : (
            <AdminText k="partner.agreement_missing" testId="partner-agreement-missing" className="text-sm text-amber-800" />
          )}
        </CardContent>
      </Card>

      <PartnerReferralDiscountCard partnerId={partnerId} />

      <Card data-testid="api-admin-partner-integrations">
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 pb-2">
          <CardTitle><AdminHeading k="partner.integrations" testId="partner-integrations" /></CardTitle>
          <NewIntegrationFlow partnerId={partnerId} />
        </CardHeader>
        <CardContent>
          {!integrations ? (
            <ErrorLine testId="partner-integrations" onRetry={() => void q.refetch()} />
          ) : integrations.length === 0 ? (
            <EmptyLine k="partner.integrations_empty" testId="partner-integrations" />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{c.t("integration.mode")}</TableHead>
                  <TableHead>{c.t("integration.status")}</TableHead>
                  <TableHead>{c.t("integration.active_keys")}</TableHead>
                  <TableHead>{c.t("integration.created")}</TableHead>
                  <TableHead><span className="sr-only">{c.t("common.open")}</span></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {integrations.map((i) => (
                  <TableRow key={i.id} data-testid={`api-admin-partner-integration-row-${i.id}`}>
                    <TableCell><StateChip kind="mode" value={i.mode} testId={`partner-integration-mode-${i.id}`} /></TableCell>
                    <TableCell><StateChip kind="integration" value={i.status} testId={`partner-integration-status-${i.id}`} /></TableCell>
                    <TableCell><CountText value={i.activeKeyCount} /></TableCell>
                    <TableCell className="text-xs"><WhenText value={i.createdAt} /></TableCell>
                    <TableCell>
                      <Button asChild size="sm" variant="outline">
                        <Link href={integrationHref(i.id)} data-testid={`api-admin-partner-integration-open-${i.id}`}>{c.t("common.open")}</Link>
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Card data-testid="api-admin-partner-history">
        <CardHeader className="pb-2">
          <CardTitle><AdminHeading k="partner.history" testId="partner-history" /></CardTitle>
        </CardHeader>
        <CardContent>
          {!history ? (
            <ErrorLine testId="partner-history" onRetry={() => void q.refetch()} />
          ) : history.length === 0 ? (
            <EmptyLine k="partner.history_empty" testId="partner-history" />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{c.t("partner.history_when")}</TableHead>
                  <TableHead>{c.t("partner.history_change")}</TableHead>
                  <TableHead>{c.t("partner.history_actor")}</TableHead>
                  <TableHead>{c.t("common.reason")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {history.map((h) => (
                  <TableRow key={h.id} data-testid={`api-admin-partner-history-row-${h.id}`}>
                    <TableCell className="text-xs"><WhenText value={h.createdAt} /></TableCell>
                    <TableCell>{c.has(`partner.history_kind_${h.changeKind}`) ? c.b(`partner.history_kind_${h.changeKind}`) : h.changeKind}</TableCell>
                    <TableCell>{h.actorId ?? c.b("common.not_available")}</TableCell>
                    <TableCell>{h.reason ?? c.b("common.none")}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <ReasonDialog
        id="partner-edit"
        open={editing}
        onClose={() => setEditing(false)}
        titleKey="partner.edit"
        validate={() => (editForm && !partnerFormIncomplete(editForm) ? null : "partners.form_incomplete")}
        onSubmit={saveEdit}
      >
        {editForm && <PartnerFields form={editForm} onChange={setEditForm} idPrefix="partner-edit" />}
      </ReasonDialog>

      <ReasonDialog
        id="partner-status"
        open={statusAction !== null}
        onClose={() => setStatusAction(null)}
        titleKey={statusAction ? STATUS_COPY[statusAction] : "partner.suspend"}
        onSubmit={saveStatus}
      />

      <ReasonDialog
        id="partner-agreement"
        open={recording}
        onClose={() => setRecording(false)}
        titleKey="partner.record_agreement"
        validate={agreementProblem}
        onSubmit={saveAgreement}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <FieldInput k="partner.agreement_version" testId="agreement-version" value={agreement.version} onChange={(v) => setAgreement({ ...agreement, version: v })} />
          <FieldInput k="partner.signed_at" testId="agreement-signed-at" type="date" value={agreement.signedAt} onChange={(v) => setAgreement({ ...agreement, signedAt: v })} />
          <div className="sm:col-span-2">
            <FieldInput k="partner.agreement_sha256" testId="agreement-sha256" value={agreement.sha256} onChange={(v) => setAgreement({ ...agreement, sha256: v })} />
          </div>
          <FieldInput k="partner.signed_by_name" testId="agreement-signed-by-name" value={agreement.signedByName} onChange={(v) => setAgreement({ ...agreement, signedByName: v })} />
          <FieldInput k="partner.signed_by_title" testId="agreement-signed-by-title" value={agreement.signedByTitle} onChange={(v) => setAgreement({ ...agreement, signedByTitle: v })} />
          <FieldInput k="partner.signed_by_email" testId="agreement-signed-by-email" type="email" value={agreement.signedByEmail} onChange={(v) => setAgreement({ ...agreement, signedByEmail: v })} />
        </div>
      </ReasonDialog>
    </div>
  );
}

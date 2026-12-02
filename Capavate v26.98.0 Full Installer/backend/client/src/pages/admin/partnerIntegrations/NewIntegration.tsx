/**
 * Partner API hub · Wave 1 · Group C — "New integration". The first time, the admin confirms which
 * environment this database holds by typing the environment word (addendum 3.4: one database holds
 * one environment, written once, never undone); then the integration form opens. The integration is
 * created switched off.
 */
import { useId, useState } from "react";
import { useLocation } from "wouter";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  integrationHref, PATHS, send, useAdminRead, useRefreshAdminReads, type ApprovedNotice, type EnvironmentState,
} from "@/components/admin/partnerIntegrations/api";
import { useAdminCopy } from "@/components/admin/partnerIntegrations/copy";
import { ReasonDialog } from "@/components/admin/partnerIntegrations/ReasonDialog";
import { AdminFact, AdminHelp, AdminSelect, AdminText, ErrorLine, LoadingLine, StateChip } from "@/components/admin/partnerIntegrations/widgets";
import { EMPTY_LIMITS, LimitFields, limitsBody, limitsProblem, type LimitFormValues } from "./LimitFields";

const ENVIRONMENTS = ["test", "live"] as const;

function noticesOf(data: unknown): ApprovedNotice[] | null {
  const records = data && typeof data === "object" ? (data as { records?: unknown }).records : null;
  if (!Array.isArray(records)) return null;
  return records.filter((r): r is ApprovedNotice => !!r && typeof r === "object" && typeof (r as ApprovedNotice).id === "string");
}

export function NewIntegrationFlow({ partnerId }: { partnerId: string }) {
  const c = useAdminCopy();
  const [, navigate] = useLocation();
  const wordId = useId();
  const refresh = useRefreshAdminReads();
  const env = useAdminRead<EnvironmentState>(PATHS.environment);
  const [step, setStep] = useState<"closed" | "environment" | "form">("closed");
  const notices = useAdminRead<unknown>(step === "form" ? PATHS.notices : null);
  const [environment, setEnvironment] = useState<string>("");
  const [word, setWord] = useState("");
  const [limits, setLimits] = useState<LimitFormValues>(EMPTY_LIMITS);
  const [noticeId, setNoticeId] = useState("");

  const state = env.isSuccess && env.data && typeof env.data === "object" ? env.data : null;
  const processEnvironment = state?.processEnvironment ?? null;
  const lockedEnvironment = state?.lock?.environment ?? null;
  const chosenEnvironment = environment || processEnvironment || "";
  const noticeList = notices.isSuccess ? noticesOf(notices.data) : null;

  function start() {
    if (!state || !processEnvironment) return;
    if (lockedEnvironment) setStep("form");
    else {
      setEnvironment(processEnvironment);
      setWord("");
      setStep("environment");
    }
  }

  async function confirmEnvironment(reason: string) {
    await send("POST", PATHS.environmentLock, { environment: chosenEnvironment, confirmationText: word.trim(), reason });
    await refresh();
  }

  function formProblem(): string | null {
    if (!noticeId) return "integration.notice_required";
    return limitsProblem(limits);
  }

  async function create(reason: string) {
    const mode = lockedEnvironment as string;
    const created = await send<{ id?: unknown } | null>("POST", PATHS.integrations, {
      intakePartnerId: partnerId,
      mode,
      ...limitsBody(limits, mode),
      authorityGuidanceId: noticeId,
      reason,
    });
    await refresh();
    setLimits(EMPTY_LIMITS);
    setNoticeId("");
    if (created && typeof created.id === "string") navigate(integrationHref(created.id));
  }

  return (
    <div className="flex flex-col items-end gap-2" data-testid="api-admin-new-integration">
      <span className="inline-flex items-start gap-1.5">
        <Button type="button" size="sm" onClick={start} disabled={!state || !processEnvironment} data-testid="api-admin-new-integration-open">
          <Plus className="mr-2 h-4 w-4" aria-hidden="true" />
          {c.t("partner.new_integration")}
        </Button>
        <AdminHelp k="partner.new_integration" testId="new-integration" />
      </span>
      {env.isPending ? (
        <LoadingLine testId="environment" />
      ) : !state ? (
        <ErrorLine testId="environment" onRetry={() => void env.refetch()} />
      ) : !processEnvironment ? (
        <AdminText k="environment.process_missing" testId="environment-process-missing" className="max-w-md text-sm text-amber-800" />
      ) : null}

      <ReasonDialog
        id="environment"
        open={step === "environment"}
        onClose={() => setStep((s) => (s === "environment" ? "closed" : s))}
        titleKey="environment.confirm_dialog"
        vars={{ environment: chosenEnvironment }}
        submitKey="environment.confirm"
        validate={() => (word.trim() === chosenEnvironment && chosenEnvironment !== "" ? null : "environment.word_mismatch")}
        validateVars={{ environment: chosenEnvironment }}
        onSubmit={async (reason) => {
          await confirmEnvironment(reason);
          setStep("form");
        }}
      >
        <AdminSelect
          k="environment.choose"
          testId="environment-choice"
          value={chosenEnvironment}
          onChange={setEnvironment}
          options={ENVIRONMENTS.map((e) => ({ value: e, label: c.b(`state.mode_${e}`) }))}
        />
        <div className="space-y-1.5">
          <label htmlFor={wordId} className="text-xs font-medium text-foreground" data-testid="api-admin-label-environment-word">
            {c.t("environment.type_word")}
          </label>
          <AdminText k="environment.type_word" testId="environment-word-instruction" vars={{ environment: chosenEnvironment }} />
          <Input id={wordId} value={word} autoComplete="off" onChange={(e) => setWord(e.target.value)} data-testid="api-admin-input-environment-word" />
        </div>
      </ReasonDialog>

      <ReasonDialog
        id="integration-new"
        open={step === "form" && lockedEnvironment !== null}
        onClose={() => setStep("closed")}
        titleKey="integration.new_dialog"
        submitKey="integration.create"
        validate={formProblem}
        onSubmit={create}
      >
        <AdminFact k="integration.mode" testId="integration-new-mode">
          <StateChip kind="mode" value={lockedEnvironment} testId="integration-new-mode" />
        </AdminFact>
        {notices.isPending ? (
          <LoadingLine testId="notices" />
        ) : !noticeList ? (
          <div className="space-y-2">
            <AdminText k="integration.notice_unavailable" testId="notices-unavailable" className="text-sm text-rose-700" />
            <Button type="button" size="sm" variant="outline" onClick={() => void notices.refetch()} data-testid="api-admin-retry-notices">{c.t("common.retry")}</Button>
          </div>
        ) : noticeList.length === 0 ? (
          <AdminText k="integration.notice_none" testId="notices-none" className="text-sm text-amber-800" />
        ) : (
          <AdminSelect
            k="integration.notice"
            testId="integration-new-notice"
            value={noticeId}
            onChange={setNoticeId}
            options={[{ value: "", label: c.b("common.none") }, ...noticeList.map((n) => ({ value: n.id, label: `${n.title ?? n.key} · ${n.version}` }))]}
          />
        )}
        <LimitFields form={limits} onChange={setLimits} mode={lockedEnvironment ?? ""} idPrefix="integration-new" />
      </ReasonDialog>
    </div>
  );
}

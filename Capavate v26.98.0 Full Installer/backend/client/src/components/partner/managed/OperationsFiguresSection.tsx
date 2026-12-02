/**
 * MSPV Wave 3 · G5 · W3-08 · the task time and budget figures of the Operations panel, and the sponsor's operations
 * settings (hours budget, hourly cost, currency). Task time is measured by the scheduled jobs that report timings,
 * shown with the word it has when nothing is measured; the budget compares the stored hours budget with the manual
 * time entries and the measured time. Every figure is the server's; every sentence is a guidance record.
 */
import { useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { GuidanceText } from "@/lib/guidance";
import { managedJson, money } from "./managedApi";
import ReadUnavailable from "./ReadUnavailable";
import OperationsRefusal from "./operationsRefusal";
import { operationsQueryKey, useOperations, type BudgetJson, type OperationsSettingsJson, type TaskTimeJson } from "./operationsFiguresApi";
import type { OperationsSectionProps } from "./operationsSections";

const TIME_SENTENCE: Record<TaskTimeJson["state"], string> = {
  measured: "operations.time.what",
  none_recorded: "operations.time.none_recorded",
  not_instrumented: "operations.time.not_instrumented",
};
const BUDGET_SENTENCE: Record<BudgetJson["state"], string> = {
  not_set: "operations.budget.not_set",
  within: "operations.budget.within",
  exceeded: "operations.budget.alert",
};

function UnavailableFigures({ onRetry, testId }: { onRetry: () => void; testId: string }) {
  return (
    <div className="space-y-1" data-testid={testId}>
      <p className="text-sm font-semibold" data-testid={`${testId}-word`}>unavailable</p>
      <p className="text-sm"><GuidanceText k="operations.unavailable" audience="partner" /></p>
      <Button type="button" size="sm" variant="outline" onClick={onRetry} data-testid="read-retry">Try again</Button>
    </div>
  );
}

/** Task time and budget, read by every acting firm that holds operations_read. */
export function OperationsFiguresSection({ spvId }: OperationsSectionProps) {
  const q = useOperations(spvId);
  if (q.isPending) return null;
  if (q.isError || !q.data) return <section data-testid="operations-figures"><ReadUnavailable error={q.error} onRetry={() => { void q.refetch(); }} testId="operations-figures-unavailable" /></section>;
  if (q.data.state === "unavailable") return <section data-testid="operations-figures"><UnavailableFigures onRetry={() => { void q.refetch(); }} testId="operations-figures-unavailable" /></section>;
  const { taskTime, budget } = q.data.value;
  return (
    <section className="space-y-4" data-testid="operations-figures">
      <div className="space-y-2" data-testid="operations-time">
        <h3 className="text-base font-semibold">Task time</h3>
        <p className="text-sm" data-testid="operations-time-state"><GuidanceText k={TIME_SENTENCE[taskTime.state]} audience="partner" /></p>
        {taskTime.state === "measured" ? (
          <>
            <p className="text-sm" data-testid="operations-time-total"><GuidanceText k="operations.time.total" audience="partner" vars={{ ms: taskTime.measuredMs }} /></p>
            <table className="w-full text-sm" data-testid="operations-time-table">
              <thead><tr className="text-left text-xs"><th className="pr-2">Task</th><th className="pr-2">Runs</th><th className="pr-2">Failed</th><th>Measured ms</th></tr></thead>
              <tbody>
                {taskTime.byTask.map((t) => (
                  <tr key={t.task} className="border-t" data-testid={`operations-time-${t.task}`}>
                    <td className="pr-2">{t.task}</td><td className="pr-2">{t.count}</td><td className="pr-2">{t.failed}</td><td>{t.totalMs}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        ) : null}
        {taskTime.notInstrumentedJobs.length > 0 ? (
          <p className="text-sm" data-testid="operations-time-not-instrumented-jobs"><GuidanceText k="operations.time.not_instrumented_jobs" audience="partner" vars={{ jobs: taskTime.notInstrumentedJobs.join(", ") }} /></p>
        ) : null}
      </div>

      <div className="space-y-2" data-testid="operations-budget">
        <h3 className="text-base font-semibold">Hours budget</h3>
        <p className="text-sm" data-testid="operations-budget-state"><GuidanceText k={BUDGET_SENTENCE[budget.state]} audience="partner" /></p>
        <dl className="grid grid-cols-2 gap-x-4 text-sm md:grid-cols-4">
          <div><dt className="text-xs">Hours budget</dt><dd data-testid="operations-budget-hours">{budget.hoursBudget === null ? "Not set" : budget.hoursBudget}</dd></div>
          <div><dt className="text-xs">Manual minutes</dt><dd data-testid="operations-budget-manual">{budget.manualMinutes}</dd></div>
          <div><dt className="text-xs">Measured minutes</dt><dd data-testid="operations-budget-measured">{budget.measuredMinutes}</dd></div>
          <div><dt className="text-xs">Hours used</dt><dd data-testid="operations-budget-used">{budget.usedHours}</dd></div>
        </dl>
        {budget.cost ? (
          <p className="text-sm" data-testid="operations-budget-cost">{money(budget.cost.amountMinor, budget.cost.currency)}</p>
        ) : (
          <p className="text-sm" data-testid="operations-budget-cost-optional"><GuidanceText k="operations.cost.optional" audience="partner" /></p>
        )}
      </div>
    </section>
  );
}

const asNumberOrNull = (text: string): number | null => (text.trim() === "" ? null : Number(text.trim()));
const startText = (n: number | null | undefined): string => (n === null || n === undefined ? "" : String(n));

function SettingsForm({ spvId, settings, onChanged }: { spvId: string; settings: OperationsSettingsJson | null; onChanged?: () => void }) {
  const qc = useQueryClient();
  const [hours, setHours] = useState(startText(settings?.hoursBudget));
  const [cost, setCost] = useState(startText(settings?.hourlyCostMinor));
  const [currency, setCurrency] = useState(settings?.currency ?? "");
  const [saved, setSaved] = useState(false);
  const save = useMutation({
    mutationFn: () => managedJson("POST", `/api/partner/me/spv/${spvId}/operations/settings`, { hoursBudget: asNumberOrNull(hours), hourlyCostMinor: asNumberOrNull(cost), currency: currency.trim() === "" ? null : currency.trim().toUpperCase() }),
    onMutate: () => setSaved(false),
    onSuccess: () => { setSaved(true); void qc.invalidateQueries({ queryKey: operationsQueryKey(spvId) }); onChanged?.(); },
  });
  return (
    <form onSubmit={(e: FormEvent) => { e.preventDefault(); save.mutate(); }} className="flex flex-wrap items-end gap-2" data-testid="operations-settings-form">
      <label className="text-xs"><span className="block">Hours budget</span><Input className="h-9" inputMode="numeric" value={hours} onChange={(e) => setHours(e.target.value)} data-testid="operations-settings-hours" /></label>
      <label className="text-xs"><span className="block">Hourly cost (minor units)</span><Input className="h-9" inputMode="numeric" value={cost} onChange={(e) => setCost(e.target.value)} data-testid="operations-settings-cost" /></label>
      <label className="text-xs"><span className="block">Currency</span><Input className="h-9" value={currency} onChange={(e) => setCurrency(e.target.value)} data-testid="operations-settings-currency" /></label>
      <Button type="submit" size="sm" disabled={save.isPending} data-testid="operations-settings-submit">Save settings</Button>
      {saved ? <p className="w-full text-sm" role="status" data-testid="operations-settings-saved"><GuidanceText k="operations.settings.saved" audience="partner" /></p> : null}
      <div className="w-full"><OperationsRefusal error={save.error} audience="partner" testId="operations-settings-refusal" /></div>
    </form>
  );
}

/** The sponsor's settings: shown only to an acting firm that holds operations_settings on this vehicle. */
export function OperationsSettingsSection({ spvId, onChanged, can }: OperationsSectionProps) {
  const q = useOperations(spvId);
  if (!can || !can("operations_settings")) return null;
  if (q.isPending) return null;
  if (q.isError || !q.data) return <section data-testid="operations-settings"><ReadUnavailable error={q.error} onRetry={() => { void q.refetch(); }} testId="operations-settings-unavailable" /></section>;
  if (q.data.state === "unavailable") return <section data-testid="operations-settings"><UnavailableFigures onRetry={() => { void q.refetch(); }} testId="operations-settings-unavailable" /></section>;
  const settings = q.data.value.settings;
  return (
    <section className="space-y-2" data-testid="operations-settings">
      <h3 className="text-base font-semibold">Operations settings</h3>
      <p className="text-sm" data-testid="operations-settings-what"><GuidanceText k="operations.settings.what" audience="partner" /></p>
      <SettingsForm key={settings?.updatedAt ?? "none"} spvId={spvId} settings={settings} onChanged={onChanged} />
    </section>
  );
}

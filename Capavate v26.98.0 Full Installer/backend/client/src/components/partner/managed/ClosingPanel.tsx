/**
 * MSPV Wave 1 · G5 · W1-13 · the Closing panel of the Administration tab.
 *
 * Shows the closing items as the evaluator reports them, with the investor
 * named on every blocking fact, a What's next strip, the officers form, the
 * closings so far and the registers. Every sentence comes from a guidance
 * record; labels of fields and buttons are names. Banking is the named
 * sub-slot below the items, filled by its own group.
 */
import { useState, type FormEvent, type MouseEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { GuidanceText, useGuidance } from "@/lib/guidance";
import { GuidanceBlock, GuidanceTitle, ManagedErrorText, managedJson, money } from "./managedApi";
import type { AdminPanelProps } from "./adminPanelSlots";
import { CLOSING_SUBSLOTS } from "./closingSubSlots";
import { closingItemTarget } from "./closingItemTargets"; /* MSPV Wave 5 (LD-W5-13) */
import { closingProgress, closingQueryKey } from "./closingQuery"; /* MSPV Wave 5 (LD-W5-12, LD-W5-13) */
import { GuidanceHelp } from "@/components/GuidanceHelp"; /* MSPV Wave 5 (LD-W5-14) */

export interface ClosingFact {
  code: string;
  subscriptionId?: string;
  investorName?: string;
  status?: string;
  currency?: string;
  figures?: Record<string, number | string>;
}
export interface ClosingItemView { key: string; guidanceKey: string; state: "satisfied" | "blocked" | "not_applicable"; facts: ClosingFact[] }
export interface ClosingView {
  ok: boolean;
  closings: Array<{ id: string; closingNumber: number; scheduledClosingDate: string; status: "open" | "ready" | "closed" | "cancelled"; closedAt: string | null }>;
  evaluation: { ready: boolean; items: ClosingItemView[]; nextSteps: string[] };
  officers: Array<{ id: string; role: string; personName: string; partyKind: string; appointedAt: string }>;
  registers: Array<{ id: string; register: string; subjectKind: string; subjectId: string; entry: Record<string, unknown>; effectiveAt: string }>;
}

const ROLES = ["director", "officer", "secretary", "general_partner"] as const;
const PARTY_KINDS = ["administrator_of_record", "named_person"] as const;
const REGISTERS = ["securities", "members", "directors", "officers"] as const;

/** The values a fact record can use, from the fact's own figures. */
export function factVars(f: ClosingFact): Record<string, string | number> {
  const cur = f.currency ?? "USD";
  const fig = f.figures ?? {};
  const m = (v: number | string | undefined) => (typeof v === "number" ? money(v, cur) : "");
  return {
    investor: f.investorName ?? "", status: (f.status ?? "").replace(/_/g, " "),
    commitment: m(fig.commitmentMinor), wired: m(fig.wiredMinor), committed: m(fig.committedMinor), minimum: m(fig.minimumMinor),
  };
}

/* MSPV Wave 5 (LD-W5-13) — the "Fix in <destination>" button on a blocked item. It is shown only when its
   destination can be reached from here: a vehicle tab needs the vehicle page's selector, a panel needs the shell's. */
export function ClosingFixButton({ itemKey, onNavigate, onNavigateVehicleTab }: {
  itemKey: string;
  onNavigate?: AdminPanelProps["onNavigate"];
  onNavigateVehicleTab?: AdminPanelProps["onNavigateVehicleTab"];
}) {
  const target = closingItemTarget(itemKey);
  if (!target) return null;
  let go: ((e: MouseEvent<HTMLButtonElement>) => void) | null = null;
  if (target.kind === "vehicle_tab" && onNavigateVehicleTab) go = () => onNavigateVehicleTab(target.tab);
  if (target.kind === "admin_panel" && onNavigate) go = () => onNavigate(target.panel);
  if (target.kind === "officers_form") {
    go = (e) => {
      const officers = e.currentTarget.closest('[data-testid="closing-panel"]')?.querySelector<HTMLElement>('[data-testid="closing-officers"]');
      officers?.scrollIntoView?.({ block: "start" });
      officers?.querySelector<HTMLElement>("select, input")?.focus();
    };
  }
  if (!go) return null;
  return (
    <div className="mt-2 flex justify-end">
      <Button type="button" size="sm" variant="outline" onClick={go} data-testid={`closing-fix-${itemKey}`} data-target-kind={target.kind}>
        {`Fix in ${target.destination}`}
      </Button>
    </div>
  );
}

/* MSPV Wave 5 (LD-W5-13) — the progress header above the items: satisfied of applicable, the not-applicable
   count, and Re-check now. An item whose facts cannot be read is not reported as satisfied by the evaluator,
   so it is never counted as satisfied here. */
export function ClosingProgressHeader({ evaluation, onRecheck, rechecking }: { evaluation: ClosingView["evaluation"]; onRecheck: () => void; rechecking: boolean }) {
  const p = closingProgress(evaluation);
  const pct = p.applicable > 0 ? Math.round((p.satisfied / p.applicable) * 100) : 0;
  return (
    <div className="mb-2 flex flex-wrap items-center gap-3" data-testid="closing-progress">
      <p className="text-sm font-semibold" data-testid="closing-progress-count">{`Ready to close: ${p.satisfied} of ${p.applicable} checks satisfied`}</p>
      <div className="h-2 min-w-[6rem] flex-1 rounded-full bg-[var(--cv-color-surface-2,#e5eaf0)]" aria-hidden="true">
        <div className="h-2 rounded-full bg-[color:var(--cv-color-navy)]" style={{ width: `${pct}%` }} data-testid="closing-progress-bar" />
      </div>
      <span className="text-xs" data-testid="closing-progress-not-applicable">{`${p.notApplicable} not applicable`}</span>
      <GuidanceHelp k="closing.progress.about" audience="partner" testId="closing-progress-help" />
      <Button type="button" size="sm" variant="outline" onClick={onRecheck} disabled={rechecking} data-testid="closing-recheck-now">Re-check now</Button>
    </div>
  );
}

function ItemRow({ item, onNavigate, onNavigateVehicleTab }: { item: ClosingItemView; onNavigate?: AdminPanelProps["onNavigate"]; onNavigateVehicleTab?: AdminPanelProps["onNavigateVehicleTab"] }) {
  return (
    <li className="rounded-md border p-3" data-testid={`closing-item-${item.key}`} data-state={item.state}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <GuidanceBlock k={item.guidanceKey} />
        </div>
        <span className="shrink-0 text-xs font-semibold" data-testid={`closing-item-state-${item.key}`}>
          {item.state === "satisfied" ? "Satisfied" : item.state === "blocked" ? "Blocking" : "Not applicable"}
        </span>
      </div>
      {item.facts.length > 0 ? (
        <ul className="mt-2 list-disc pl-5" data-testid={`closing-facts-${item.key}`}>
          {item.facts.map((f, i) => (
            <li key={`${f.code}-${f.subscriptionId ?? i}`} className="text-sm">
              <GuidanceText k={`closing.fact.${f.code}`} vars={factVars(f)} />
              {f.code === "upload_not_executed" && onNavigate ? (
                <button type="button" className="ml-2 text-xs underline" onClick={() => onNavigate("documents")} data-testid={`closing-open-documents-${item.key}`}>
                  Open the Documents panel
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
      {item.state === "blocked" ? <ClosingFixButton itemKey={item.key} onNavigate={onNavigate} onNavigateVehicleTab={onNavigateVehicleTab} /> : null}
    </li>
  );
}

function OfficersForm({ spvId, onSaved }: { spvId: string; onSaved: () => void }) {
  const [role, setRole] = useState<string>("secretary");
  const [partyKind, setPartyKind] = useState<string>("named_person");
  const [personName, setPersonName] = useState("");
  const save = useMutation({
    mutationFn: () => managedJson("POST", `/api/partner/me/spv/${spvId}/officers`, { role, partyKind, personName }),
    onSuccess: () => { setPersonName(""); onSaved(); },
  });
  const submit = (e: FormEvent) => { e.preventDefault(); save.mutate(); };
  return (
    <form onSubmit={submit} className="space-y-2" data-testid="officers-form">
      <GuidanceBlock k="closing.officers.what" />
      <div className="flex flex-wrap items-end gap-2">
        <label className="text-xs">
          <span className="block">Role</span>
          <select className="h-9 rounded-md border px-2 text-sm" value={role} onChange={(e) => setRole(e.target.value)} data-testid="officer-role">
            {ROLES.map((r) => <option key={r} value={r}>{r.replace(/_/g, " ")}</option>)}
          </select>
        </label>
        <label className="text-xs">
          <span className="block">Person</span>
          <select className="h-9 rounded-md border px-2 text-sm" value={partyKind} onChange={(e) => setPartyKind(e.target.value)} data-testid="officer-party">
            {PARTY_KINDS.map((p) => <option key={p} value={p}>{p.replace(/_/g, " ")}</option>)}
          </select>
        </label>
        <label className="text-xs">
          <span className="block">Name</span>
          <Input value={personName} onChange={(e) => setPersonName(e.target.value)} data-testid="officer-name" className="h-9" />
        </label>
        <Button type="submit" size="sm" disabled={save.isPending} data-testid="officer-save">Record</Button>
      </div>
      {save.isError ? <ManagedErrorText error={save.error} /> : null}
    </form>
  );
}

export default function ClosingPanel({ spvId, canWrite, onChanged, onNavigate, onNavigateVehicleTab }: AdminPanelProps) {
  const qc = useQueryClient();
  const key = closingQueryKey(spvId); /* MSPV Wave 5: the one key shared with the rail badge and the header strip */
  const view = useQuery<ClosingView>({ queryKey: key, queryFn: () => managedJson<ClosingView>("GET", `/api/partner/me/spv/${spvId}/closing`) });
  const refresh = () => { void qc.invalidateQueries({ queryKey: key }); onChanged?.(); };
  const [scheduledDate, setScheduledDate] = useState("");
  const open = useMutation({ mutationFn: () => managedJson("POST", `/api/partner/me/spv/${spvId}/closings`, { scheduledClosingDate: scheduledDate }), onSuccess: refresh });
  const changeDate = useMutation({
    mutationFn: (id: string) => managedJson("POST", `/api/partner/me/spv/${spvId}/closings/${id}/date`, { scheduledClosingDate: scheduledDate }),
    onSuccess: () => { setScheduledDate(""); refresh(); },
  });
  const [closingId, setClosingId] = useState<string | null>(null);
  const current = view.data?.closings?.find((c) => c.status === "open" || c.status === "ready") ?? null;
  const target = closingId ?? current?.id ?? null;
  const evaluate = useMutation({ mutationFn: (id: string) => managedJson("POST", `/api/partner/me/spv/${spvId}/closings/${id}/evaluate`), onSuccess: refresh });
  const close = useMutation({ mutationFn: (id: string) => managedJson("POST", `/api/partner/me/spv/${spvId}/closings/${id}/close`), onSuccess: () => { setClosingId(null); refresh(); } });
  const g = useGuidance(["closing.status.open", "closing.status.ready", "closing.status.closed"]);
  const statusTitle = (s: string) => g.records[`closing.status.${s}`]?.title ?? "";

  if (view.isPending) return null;
  if (view.isError || !view.data) return <ManagedErrorText error={view.error ?? new Error("closing unavailable")} />;
  /* MSPV Wave 5: a read whose body has no closings list is answered with the shipped error text instead of
     crashing the panel (the rail badge and the header strip read the same entry and already refuse such a body). */
  if (!Array.isArray(view.data.closings)) return <ManagedErrorText error={new Error("closing unavailable")} />;
  const { evaluation, closings, officers, registers } = view.data;
  const Banking = CLOSING_SUBSLOTS.banking;

  return (
    <div className="space-y-4" data-testid="closing-panel">
      <GuidanceBlock k="closing.what" />

      <section aria-label="Closing items" data-testid="closing-items">
        <ClosingProgressHeader evaluation={evaluation} onRecheck={() => { void qc.invalidateQueries({ queryKey: key }); }} rechecking={view.isFetching} />
        <ul className="space-y-2">{evaluation.items.map((i) => <ItemRow key={i.key} item={i} onNavigate={onNavigate} onNavigateVehicleTab={onNavigateVehicleTab} />)}</ul>
      </section>

      <section className="rounded-md border p-3" aria-label="What's next" data-testid="closing-next-steps">
        <GuidanceBlock k="closing.next_steps.what" />
        {evaluation.nextSteps.length === 0 ? (
          <p className="mt-1 text-sm" data-testid="closing-next-none"><GuidanceText k="closing.next_steps.none" /></p>
        ) : (
          <ol className="mt-1 list-decimal pl-5">
            {evaluation.nextSteps.map((k) => <li key={k} className="text-sm" data-testid={`closing-next-${k}`}><GuidanceTitle k={`closing.item.${k}`} /></li>)}
          </ol>
        )}
      </section>

      <section data-testid="slot-closing-banking" aria-label="Banking">
        {Banking ? <Banking spvId={spvId} canWrite={canWrite} onChanged={onChanged} /> : null}
      </section>

      {canWrite ? (
        <section className="space-y-2" data-testid="closing-actions">
          <GuidanceBlock k="closing.close.what" />
          <div className="flex flex-wrap gap-2">
            <label className="text-xs">
              <span className="block">Scheduled closing date</span>
              <Input type="date" className="h-9" value={scheduledDate} onChange={(e) => setScheduledDate(e.target.value)} data-testid="closing-date-input" />
            </label>
            {!target ? <Button size="sm" onClick={() => open.mutate()} disabled={open.isPending} data-testid="closing-open">Open a closing</Button> : (
              <>
                <Button size="sm" variant="outline" onClick={() => changeDate.mutate(target)} disabled={changeDate.isPending || scheduledDate === ""} data-testid="closing-change-date">Change the date</Button>
                <Button size="sm" variant="outline" onClick={() => evaluate.mutate(target)} disabled={evaluate.isPending} data-testid="closing-evaluate">Check again</Button>
                <Button size="sm" onClick={() => close.mutate(target)} disabled={close.isPending || !evaluation.ready} data-testid="closing-complete">Complete the closing</Button>
              </>
            )}
          </div>
          <p className="text-xs" data-testid="closing-date-what"><GuidanceText k="closing.date.what" /></p>
          {current ? <p className="text-sm" data-testid="closing-scheduled-date">{current.scheduledClosingDate}</p> : null}
          {target ? <p className="text-xs"><GuidanceText k="closing.recheck.what" /></p> : null}
          {changeDate.isError ? <ManagedErrorText error={changeDate.error} /> : null}
          {open.isError ? <ManagedErrorText error={open.error} /> : null}
          {evaluate.isError ? <ManagedErrorText error={evaluate.error} /> : null}
          {close.isError ? <ManagedErrorText error={close.error} /> : null}
        </section>
      ) : null}

      <Card className="p-3" data-testid="closing-officers">
        <ul className="mb-2 space-y-1">
          {officers.map((o) => (
            <li key={o.id} className="text-sm" data-testid={`officer-${o.id}`}>
              {o.personName}, <GuidanceTitle k={`closing.officer_role.${o.role}`} />
            </li>
          ))}
        </ul>
        {canWrite ? <OfficersForm spvId={spvId} onSaved={refresh} /> : <GuidanceBlock k="closing.officers.what" />}
        <div className="mt-2"><GuidanceBlock k="closing.secretary.what" /></div>
      </Card>

      <section data-testid="closing-history">
        <GuidanceBlock k="closing.history.what" />
        {closings.length === 0 ? <p className="text-sm"><GuidanceText k="closing.none" /></p> : (
          <ul className="mt-1 space-y-1">
            {closings.map((c) => (
              <li key={c.id} className="text-sm" data-testid={`closing-row-${c.id}`}>
                {c.closingNumber}. {statusTitle(c.status)}{c.closedAt ? `, ${c.closedAt.slice(0, 10)}` : ""}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section data-testid="closing-registers">
        <GuidanceBlock k="closing.registers.what" />
        {registers.length === 0 ? <p className="text-sm"><GuidanceText k="closing.registers.empty" /></p> : REGISTERS.map((r) => {
          const rows = registers.filter((e) => e.register === r);
          if (rows.length === 0) return null;
          return (
            <div key={r} className="mt-2" data-testid={`register-${r}`}>
              <p className="text-sm font-semibold"><GuidanceTitle k={`closing.registers.${r}`} /></p>
              <ul className="list-disc pl-5">
                {rows.map((e) => (
                  <li key={e.id} className="text-sm">
                    {String(e.entry.person_name ?? e.subjectId)}
                    {typeof e.entry.commitment_minor === "number" ? `, ${money(e.entry.commitment_minor, String(e.entry.currency ?? "USD"))}` : ""}
                    {`, ${e.effectiveAt.slice(0, 10)}`}
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </section>
    </div>
  );
}

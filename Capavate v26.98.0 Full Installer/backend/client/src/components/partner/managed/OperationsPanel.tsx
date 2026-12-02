/**
 * MSPV Wave 1 · G5 · W1-16 · the Operations panel of the Administration tab:
 * the time log for one vehicle. Entries are never edited; a reversal adds a
 * negative entry. The summary and the budget figures come from the server, and
 * every sentence comes from a guidance record.
 */
import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { GuidanceText } from "@/lib/guidance";
import { GuidanceBlock, GuidanceTitle, ManagedErrorText, managedJson } from "./managedApi";
import type { AdminPanelProps } from "./adminPanelSlots";
import { OPERATIONS_SECTIONS, OPERATIONS_SECTION_ORDER } from "./operationsSections";

export const TIME_ACTIVITY_KEYS = ["setup", "onboarding", "closing", "filings", "reporting", "distribution", "support", "other"] as const;

export interface TimeEntryRow { id: string; userId: string; activity: string; minutes: number; reversesId: string | null; note: string | null; loggedForDate: string }
export interface TimeSummaryView {
  byActivity: Array<{ activity: string; minutes: number }>;
  totalMinutes: number;
  budget: { manualBaselineHours: number; targetHours: number; onPlatformHours: number };
  hoursBelowBaseline: number;
}
interface TimeView { ok: boolean; entries: TimeEntryRow[]; summary: TimeSummaryView }

export function formatMinutes(minutes: number): string {
  const sign = minutes < 0 ? "-" : "";
  const abs = Math.abs(minutes);
  return `${sign}${Math.floor(abs / 60)}h ${String(abs % 60).padStart(2, "0")}m`;
}

/** The summary table and the budget lines, shared with the administrator report. */
export function TimeSummaryBlock({ summary }: { summary: TimeSummaryView }) {
  return (
    <div data-testid="time-summary">
      <GuidanceBlock k="time.summary.what" />
      <table className="mt-1 text-sm">
        <tbody>
          {summary.byActivity.filter((a) => a.minutes !== 0).map((a) => (
            <tr key={a.activity} data-testid={`time-summary-${a.activity}`}>
              <td className="pr-4"><GuidanceTitle k={`time.activity.${a.activity}`} /></td><td>{formatMinutes(a.minutes)}</td>
            </tr>
          ))}
          <tr className="border-t font-semibold" data-testid="time-summary-total"><td className="pr-4">Total</td><td>{formatMinutes(summary.totalMinutes)}</td></tr>
        </tbody>
      </table>
      <div className="mt-2" data-testid="time-budget">
        <GuidanceBlock k="time.budget.what" />
        <dl className="mt-1 grid grid-cols-2 gap-x-4 text-sm md:grid-cols-4">
          <div><dt className="text-xs">Baseline hours</dt><dd>{summary.budget.manualBaselineHours}</dd></div>
          <div><dt className="text-xs">Target hours</dt><dd>{summary.budget.targetHours}</dd></div>
          <div><dt className="text-xs">Hours on the platform</dt><dd>{summary.budget.onPlatformHours}</dd></div>
          <div><dt className="text-xs">Hours below baseline</dt><dd data-testid="time-below-baseline">{summary.hoursBelowBaseline}</dd></div>
        </dl>
      </div>
    </div>
  );
}

/** The time log. It renders its own refusal, so a firm without the time capability still sees the sections below. */
function TimeLog({ spvId, canWrite, onChanged }: { spvId: string; canWrite: boolean; onChanged?: () => void }) {
  const qc = useQueryClient();
  const key = ["/api/partner/me/spv", spvId, "time"];
  const view = useQuery<TimeView>({ queryKey: key, queryFn: () => managedJson<TimeView>("GET", `/api/partner/me/spv/${spvId}/time`) });
  const refresh = () => { void qc.invalidateQueries({ queryKey: key }); onChanged?.(); };
  const [activity, setActivity] = useState<string>("setup");
  const [minutes, setMinutes] = useState("");
  const [note, setNote] = useState("");
  const log = useMutation({
    mutationFn: () => managedJson("POST", `/api/partner/me/spv/${spvId}/time`, { activity, minutes: Number(minutes), note: note.trim() || null }),
    onSuccess: () => { setMinutes(""); setNote(""); refresh(); },
  });
  const reverse = useMutation({ mutationFn: (id: string) => managedJson("POST", `/api/partner/me/spv/${spvId}/time/${id}/reverse`), onSuccess: refresh });
  const submit = (e: FormEvent) => { e.preventDefault(); log.mutate(); };

  if (view.isPending) return null;
  if (view.isError || !view.data) return <ManagedErrorText error={view.error ?? new Error("time unavailable")} />;
  const { entries, summary } = view.data;
  const reversed = new Set(entries.filter((e) => e.reversesId).map((e) => e.reversesId));

  return (
    <div className="space-y-4" data-testid="time-log-block">
      <GuidanceBlock k="time.why" />
      {canWrite ? (
        <form onSubmit={submit} className="flex flex-wrap items-end gap-2" data-testid="time-form">
          <label className="text-xs">
            <span className="block">Activity</span>
            <select className="h-9 rounded-md border px-2 text-sm" value={activity} onChange={(e) => setActivity(e.target.value)} data-testid="time-activity">
              {TIME_ACTIVITY_KEYS.map((a) => <option key={a} value={a}>{a.replace(/_/g, " ")}</option>)}
            </select>
          </label>
          <label className="text-xs"><span className="block">Minutes</span><Input className="h-9 w-24" inputMode="numeric" value={minutes} onChange={(e) => setMinutes(e.target.value)} data-testid="time-minutes" /></label>
          <label className="text-xs"><span className="block">Note</span><Input className="h-9" value={note} onChange={(e) => setNote(e.target.value)} data-testid="time-note" /></label>
          <Button type="submit" size="sm" disabled={log.isPending} data-testid="time-log">Log time</Button>
        </form>
      ) : null}
      {log.isError ? <ManagedErrorText error={log.error} /> : null}
      {reverse.isError ? <ManagedErrorText error={reverse.error} /> : null}

      {entries.length === 0 ? <p className="text-sm"><GuidanceText k="time.none" /></p> : (
        <table className="w-full text-sm" data-testid="time-entries">
          <thead><tr className="text-left text-xs"><th className="pr-2">Date</th><th className="pr-2">Activity</th><th className="pr-2">Time</th><th className="pr-2">Note</th><th /></tr></thead>
          <tbody>
            {entries.map((e) => (
              <tr key={e.id} className="border-t" data-testid={`time-entry-${e.id}`}>
                <td className="pr-2">{e.loggedForDate}</td>
                <td className="pr-2"><GuidanceTitle k={`time.activity.${e.activity}`} /></td>
                <td className="pr-2">{formatMinutes(e.minutes)}</td>
                <td className="pr-2">{e.note ?? ""}</td>
                <td>{canWrite && !e.reversesId && !reversed.has(e.id) ? <Button size="sm" variant="outline" onClick={() => reverse.mutate(e.id)} data-testid={`time-reverse-${e.id}`}>Reverse</Button> : null}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <GuidanceBlock k="time.reversal.what" />
      <TimeSummaryBlock summary={summary} />
    </div>
  );
}

export default function OperationsPanel({ spvId, canWrite, onChanged, can }: AdminPanelProps) {
  return (
    <div className="space-y-6" data-testid="operations-panel">
      <TimeLog spvId={spvId} canWrite={canWrite} onChanged={onChanged} />
      {OPERATIONS_SECTION_ORDER.map((key) => {
        const Section = OPERATIONS_SECTIONS[key];
        return Section ? <div key={key} data-testid={`operations-section-${key}`}><Section spvId={spvId} canWrite={canWrite} onChanged={onChanged} can={can} /></div> : null;
      })}
    </div>
  );
}

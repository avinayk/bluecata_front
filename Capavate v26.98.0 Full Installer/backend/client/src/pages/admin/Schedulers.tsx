/**
 * MSPV Wave 3 · G5 · W3-08 · /admin/mspv/schedulers
 *
 * The scheduled jobs with their interval, whether they report timings, their last run and the recent runs, and a
 * Run now control for each job. A run started here is recorded like a scheduled one and is refused when the same job
 * is already running. The page reads GET /api/admin/mspv/schedulers and posts to /api/admin/mspv/jobs/:job/run.
 * It has no payment control. A run record that could not be read shows the word unavailable; every sentence is a
 * guidance record.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { PageBody, PageHeader } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { GuidanceText, guidanceBody, useGuidance } from "@/lib/guidance";
import { apiRequest } from "@/lib/queryClient";
import OperationsRefusal from "@/components/partner/managed/operationsRefusal";
import ReadUnavailable from "@/components/partner/managed/ReadUnavailable";
import { ReadShapeError, expectArray, expectRecord, fieldBoolean, fieldNumber, fieldOneOf, fieldString, fieldStringOrNull } from "@/components/partner/managed/readShape";

interface RunRow {
  id: string; job: string; startedAt: string; endedAt: string | null; outcome: string | null; summary: string | null; error: string | null;
  counts: Record<string, number> | null; instrumented: boolean; triggeredBy: string;
}
type Section<T> = { state: "available"; value: T } | { state: "unavailable" };
interface JobRow { job: string; intervalMinutes: number; scheduled: boolean | null; instrumented: boolean; lastRun: Section<RunRow | null> }
interface SchedulersJson { off: boolean; jobs: JobRow[]; recentRuns: Section<RunRow[]> }
interface RunResult { job: string; ran: boolean; error: string | null; schedulers: SchedulersJson }

const W = "schedulers";

function readRun(raw: unknown): RunRow {
  const r = expectRecord(raw, W);
  let counts: Record<string, number> | null = null;
  if (r.counts !== null && r.counts !== undefined) {
    const c = expectRecord(r.counts, W);
    for (const k of Object.keys(c)) fieldNumber(c, k, W);
    counts = c as Record<string, number>;
  }
  return {
    id: fieldString(r, "id", W), job: fieldString(r, "job", W), startedAt: fieldString(r, "startedAt", W), endedAt: fieldStringOrNull(r, "endedAt", W),
    outcome: fieldStringOrNull(r, "outcome", W), summary: fieldStringOrNull(r, "summary", W), error: fieldStringOrNull(r, "error", W),
    counts, instrumented: fieldBoolean(r, "instrumented", W), triggeredBy: fieldString(r, "triggeredBy", W),
  };
}

function readSection<T>(raw: unknown, read: (value: unknown) => T): Section<T> {
  const r = expectRecord(raw, W);
  const state = fieldOneOf(r, "state", ["available", "unavailable"] as const, W);
  return state === "unavailable" ? { state } : { state, value: read(r.value) };
}

function readSchedulers(raw: unknown): SchedulersJson {
  const s = expectRecord(raw, W);
  return {
    off: fieldBoolean(s, "off", W),
    jobs: expectArray(s.jobs, W).map((j) => {
      const x = expectRecord(j, W);
      /* `scheduled` is the job's own switch (v26.88.0); an older answer without it shows nothing in that column. */
      return { job: fieldString(x, "job", W), intervalMinutes: fieldNumber(x, "intervalMinutes", W), scheduled: typeof x.scheduled === "boolean" ? x.scheduled : null, instrumented: fieldBoolean(x, "instrumented", W), lastRun: readSection(x.lastRun, (v) => (v === null ? null : readRun(v))) };
    }),
    recentRuns: readSection(s.recentRuns, (v) => expectArray(v, W).map(readRun)),
  };
}

function readList(raw: unknown): SchedulersJson {
  const top = expectRecord(raw, W);
  if (top.ok !== true) throw new ReadShapeError(W);
  return readSchedulers(top.schedulers);
}

function readRunResult(raw: unknown): RunResult {
  const top = expectRecord(raw, W);
  if (top.ok !== true) throw new ReadShapeError(W);
  const result = expectRecord(top.result, W);
  return { job: fieldString(top, "job", W), ran: fieldBoolean(result, "ran", W), error: fieldStringOrNull(result, "error", W), schedulers: readSchedulers(top.schedulers) };
}

const KEYS = ["scheduler.what", "scheduler.off", "scheduler.runs_none", "scheduler.not_instrumented", "scheduler.run.done", "scheduler.run.failed", "scheduler.run.overlap"];
const LIST_KEY = ["/api/admin/mspv/schedulers"] as const;

function resultKey(r: RunResult): string {
  if (r.error === "overlap_skipped") return "scheduler.run.overlap";
  return r.ran && r.error === null ? "scheduler.run.done" : "scheduler.run.failed";
}

function RunText({ run }: { run: RunRow }) {
  return (
    <>
      {run.startedAt} · {run.triggeredBy} · {run.outcome ?? "running"}
      {run.summary ? ` · ${run.summary}` : ""}
      {run.error ? ` · ${run.error}` : ""}
    </>
  );
}

export default function Schedulers() {
  const qc = useQueryClient();
  const page = useGuidance(KEYS, { audience: "admin" });
  const q = useQuery<SchedulersJson>({
    queryKey: LIST_KEY,
    retry: false,
    queryFn: async () => readList(await (await apiRequest("GET", "/api/admin/mspv/schedulers")).json()),
  });
  const run = useMutation({
    mutationFn: async (job: string) => readRunResult(await (await apiRequest("POST", `/api/admin/mspv/jobs/${encodeURIComponent(job)}/run`, {})).json()),
    onSuccess: (result) => { qc.setQueryData(LIST_KEY, result.schedulers); },
  });
  const view = q.isError ? undefined : q.data;
  return (
    <>
      <PageHeader title="Scheduled jobs" description={guidanceBody(page, "scheduler.what")} />
      <PageBody className="space-y-6">
        {q.isError ? <ReadUnavailable error={q.error} onRetry={() => { void q.refetch(); }} testId="schedulers-read-unavailable" /> : null}
        {view ? (
          <>
            {view.off ? <p className="text-sm" data-testid="schedulers-off"><GuidanceText k="scheduler.off" audience="admin" fallback="Scheduled runs are switched off in this environment. A job runs only when an administrator starts it here." /></p> : null}
            {run.data ? <p className="text-sm" role="status" data-testid="schedulers-run-result"><span className="font-semibold">{run.data.job}: </span><GuidanceText k={resultKey(run.data)} audience="admin" /></p> : null}
            <OperationsRefusal error={run.error} audience="admin" testId="schedulers-refusal" />

            <Card data-testid="schedulers-jobs">
              <CardHeader><CardTitle>Jobs</CardTitle></CardHeader>
              <CardContent>
                <table className="w-full text-sm">
                  <thead><tr className="text-left text-xs"><th className="pr-2">Job</th><th className="pr-2">Interval (minutes)</th><th className="pr-2">Timings</th><th className="pr-2">Last run</th><th></th></tr></thead>
                  <tbody>
                    {view.jobs.map((j) => (
                      <tr key={j.job} className="border-t" data-testid={`scheduler-job-${j.job}`}>
                        <td className="pr-2 py-1 align-top">{j.job}</td>
                        <td className="pr-2 py-1 align-top">
                          {j.intervalMinutes}
                          {/* AM-API-73: whether this job runs on that interval in this process (the two switches can differ per job). Kept inside the
                              interval cell so the row keeps its column positions (wave floor W311: the "Run now" cell stays the sixth). */}
                          {j.scheduled === null ? null : <div className="text-xs text-muted-foreground" data-testid={`scheduler-scheduled-${j.job}`}>{j.scheduled ? "Runs on schedule" : "Not on schedule, switched off"}</div>}
                        </td>
                        <td className="pr-2 py-1 align-top" data-testid={`scheduler-timings-${j.job}`}>{j.instrumented ? "Reported" : <GuidanceText k="scheduler.not_instrumented" audience="admin" />}</td>
                        <td className="pr-2 py-1 align-top" data-testid={`scheduler-last-${j.job}`}>
                          {j.lastRun.state === "unavailable" ? "unavailable" : j.lastRun.value ? <RunText run={j.lastRun.value} /> : "No run recorded"}
                        </td>
                        <td className="py-1 align-top">
                          <Button type="button" size="sm" variant="outline" disabled={run.isPending} onClick={() => run.mutate(j.job)} data-testid={`scheduler-run-${j.job}`}>Run now</Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardContent>
            </Card>

            <Card data-testid="schedulers-recent">
              <CardHeader><CardTitle>Recent runs</CardTitle></CardHeader>
              <CardContent className="text-sm">
                {view.recentRuns.state === "unavailable" ? <p data-testid="schedulers-recent-unavailable">unavailable</p> : null}
                {view.recentRuns.state === "available" && view.recentRuns.value.length === 0 ? <p data-testid="schedulers-recent-none"><GuidanceText k="scheduler.runs_none" audience="admin" /></p> : null}
                {view.recentRuns.state === "available" && view.recentRuns.value.length > 0 ? (
                  <ul className="space-y-1">
                    {view.recentRuns.value.map((r) => <li key={r.id} data-testid={`scheduler-run-row-${r.id}`}><span className="font-semibold">{r.job}</span> · <RunText run={r} /></li>)}
                  </ul>
                ) : null}
              </CardContent>
            </Card>
          </>
        ) : null}
      </PageBody>
    </>
  );
}

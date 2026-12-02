/**
 * Foundation Build — Partner Tasks page.
 * List/board/calendar view toggles. Reads /api/partner/me/tasks. Viewer cannot create.
 */
import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { useRequirePartnerRole } from "@/lib/partner/useRequirePartnerRole";
import { PartnerBootstrapState } from "@/components/partner/PartnerBootstrapState";
import { PartnerShell, PartnerEmptyState } from "@/components/partner/PartnerShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
/* v25.12 NH9 — toast task-creation failures. */
import { useToast } from "@/hooks/use-toast";
import { humanizeMachineKey } from "@/lib/partnerDisplay"; /* WAVE 128 - FINDING 3 */
import { fmtDayMonthYear } from "@/lib/format";
import { describeFailure } from "@/lib/failureMessage";
/* Release 26.96.0 — the words of this screen are read from the guidance records. */
import { usePartnerText } from "@/lib/partnerWorkspaceText";
import { PartnerPageIntro, PartnerPageLine } from "@/components/partner/PartnerPageNote";

type PartnerTaskStatus = "open" | "in_progress" | "done";
type PartnerTask = {
  id: string;
  title: string;
  status: PartnerTaskStatus;
  dueDate?: string | null;
  /* CP2775 B8-2 — the server field is `assignedToUserId` (partnerTasksFilesRoutes.ts);
     the former `assigneeUserId` never matched anything the API sent. */
  assignedToUserId?: string | null;
  /* CP2775 B6-1 — where the task was raised (`contact` = a CRM contact's pane). */
  scope?: string | null;
  scopeId?: string | null;
};
/* CP2775 B6-1 — a task raised from a contact says so; the link goes to the CRM. */
function scopeTag(t: PartnerTask): React.ReactNode {
  if (t.scope === "contact" && t.scopeId) {
    return <> · <a className="underline" href="/collective/partner/contacts" data-testid={`partner-task-scope-${t.id}`}>Contact</a></>;
  }
  return null;
}
type TeamMemberLite = { userId: string; name?: string | null; email?: string | null; subRole: string; status?: string };
const TASK_STATUS_OPTIONS: ReadonlyArray<{ value: PartnerTaskStatus; label: string }> = [
  { value: "open", label: "Open" },
  { value: "in_progress", label: "In progress" },
  { value: "done", label: "Done" },
];

export default function PartnerTasks() {
  const role = useRequirePartnerRole();
  /* Release 26.96.0 — no record is requested before the partner identity is known.
     Named `txt` because `t` is a task in the lists below. */
  const txt = usePartnerText(
    [
      "common.read_only",
      "tasks.intro",
      "tasks.title_placeholder",
      "tasks.due_label",
      "tasks.add_button",
      "tasks.empty_read_only",
      "tasks.added_done",
      "tasks.changed_done",
      "tasks.load_failed",
    ],
    role.ready && !!role.identity,
  );
  const qc = useQueryClient();
  const [view, setView] = useState<"list" | "board" | "calendar">("list");
  const [newTitle, setNewTitle] = useState("");
  const [newDueDate, setNewDueDate] = useState("");

  const { data, isLoading, isError } = useQuery<{ tasks: PartnerTask[] }>({
    /* v25.12 NL1 — explicit queryFn for robustness. */
    /* v25.15 NM4 — isError surfaced for explicit error UI. */
    queryKey: ["/api/partner/me/tasks"],
    enabled: role.ready && !!role.identity,
    queryFn: async () => (await apiRequest("GET", "/api/partner/me/tasks")).json(),
  });

  /* v25.12 NH9 — toast helper. */
  const { toast } = useToast();

  /* CP2775 B8-2 — team roster for the assignee control (same read the Team page uses). */
  const teamQ = useQuery<{ members: TeamMemberLite[] }>({
    queryKey: ["/api/partner/me/team", "tasks-assignee"],
    enabled: role.ready && !!role.identity,
    queryFn: async () => (await apiRequest("GET", "/api/partner/me/team")).json(),
  });

  const createTask = useMutation({
    mutationFn: async (input: { title: string; dueDate: string | null }) => {
      /* v25.33 — apiRequest() throws ApiError on any non-2xx response, so the
         former `if (!res.ok)` guard was unreachable dead code (res.ok is always
         true past this point). A non-2xx now propagates as a thrown ApiError
         straight to onError below — same error-surfacing behaviour, no dead branch. */
      /* CP2775 B8-1 — the due date travels with the create so a new task can
         appear in Calendar; the server already accepted `dueDate` and nothing sent it. */
      const res = await apiRequest("POST", "/api/partner/me/tasks", { title: input.title, dueDate: input.dueDate });
      return res.json();
    },
    onSuccess: (reply: { task?: { id?: unknown } | null } | null) => {
      qc.invalidateQueries({ queryKey: ["/api/partner/me/tasks"] });
      setNewTitle("");
      setNewDueDate("");
      /* Release 26.96.0 — said only when the reply holds the stored task. */
      if (reply?.task?.id) toast({ title: txt.title("tasks.added_done"), description: txt.body("tasks.added_done") });
    },
    /* WAVE 197 #51 — WRITE. */
    onError: (e: Error) => toast({ variant: "destructive", title: "Could not create task", description: describeFailure(e, "write") }),
  });

  /* CP2775 B8-1 — the PATCH and DELETE routes existed with no caller. These
     are their first callers: status, due date and assignee over PATCH
     (`partnerTasksFilesRoutes.ts` :130), delete over DELETE (:174, a soft
     `cancelled`, which the list read already excludes). */
  const patchTask = useMutation({
    mutationFn: async (input: { taskId: string; patch: Partial<Pick<PartnerTask, "status" | "dueDate" | "assignedToUserId">> }) => {
      const res = await apiRequest("PATCH", `/api/partner/me/tasks/${input.taskId}`, input.patch);
      return res.json();
    },
    onSuccess: (reply: { task?: { id?: unknown } | null } | null) => {
      qc.invalidateQueries({ queryKey: ["/api/partner/me/tasks"] });
      /* Release 26.96.0 — said only when the reply holds the changed task. */
      if (reply?.task?.id) toast({ title: txt.title("tasks.changed_done"), description: txt.body("tasks.changed_done") });
    },
    onError: (e: Error) => toast({ variant: "destructive", title: "Could not update task", description: describeFailure(e, "write") }),
  });
  const deleteTask = useMutation({
    mutationFn: async (taskId: string) => {
      const res = await apiRequest("DELETE", `/api/partner/me/tasks/${taskId}`);
      return res.json();
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["/api/partner/me/tasks"] }); },
    onError: (e: Error) => toast({ variant: "destructive", title: "Could not delete task", description: describeFailure(e, "write") }),
  });

  if (!role.ready || !role.identity) return <PartnerBootstrapState role={role} />;
  const me = role.identity;
  /* CP2775 B8-1 — the API allows task writes for managing partner and
     associate only (`assertSubRole("managing_partner", "associate")`); the page
     formerly offered the control to every non-viewer and the server refused
     analyst / BD seats. The affordance now matches the gate. */
  const canWrite = me.subRole === "managing_partner" || me.subRole === "associate";
  const tasks = data?.tasks ?? [];
  const members = (teamQ.data?.members ?? []).filter((m) => !m.status || m.status === "active");
  const memberLabel = (userId: string | null | undefined): string | null => {
    if (!userId) return null;
    const m = members.find((x) => x.userId === userId);
    return m ? (m.name || m.email || userId) : userId;
  };

  /* Release 26.96.0 — the words that go into an attribute are read here, above the markup,
     so that no record name stands as a literal inside an attribute. Same words, same places. */
  const readOnlyTitle = txt.title("common.read_only");
  const readOnlyBody = txt.body("common.read_only");
  const titlePlaceholder = txt.body("tasks.title_placeholder");
  const emptyReadOnlyTitle = txt.title("tasks.empty_read_only");
  const emptyReadOnlyDescription = txt.body("tasks.empty_read_only");

  return (
    <PartnerShell title="Tasks" tier={me.tier} subRole={me.subRole} partnerName={me.identity.name}>
      <PartnerPageIntro title={txt.title("tasks.intro")} body={txt.body("tasks.intro")} testid="tasks-intro" />
      {!canWrite && <PartnerPageLine title={readOnlyTitle} body={readOnlyBody} testid="read-only-note" />}
      <div className="flex justify-between items-center mb-4 flex-wrap gap-2">
        <div className="flex gap-2">
          {(["list", "board", "calendar"] as const).map((v) => (
            <Button
              key={v}
              variant={view === v ? "default" : "outline"}
              size="sm"
              data-testid={`partner-tasks-view-${v}`}
              onClick={() => setView(v)}
            >
              {v.charAt(0).toUpperCase() + v.slice(1)}
            </Button>
          ))}
        </div>
        {canWrite && (
          <div className="flex gap-2 flex-wrap">
            <Input
              placeholder={titlePlaceholder}
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              data-testid="partner-tasks-new-input"
              className="w-64 min-w-0 flex-1 basis-full sm:basis-auto"
            />
            <div className="self-center text-xs text-[var(--cv-color-text-muted)]" data-testid="partner-tasks-new-due-label">{txt.body("tasks.due_label")}</div>
            <Input
              type="date"
              value={newDueDate}
              onChange={(e) => setNewDueDate(e.target.value)}
              aria-label="Due date"
              data-testid="partner-tasks-new-due"
              className="w-40"
            />
            <Button
              disabled={!newTitle.trim() || createTask.isPending}
              onClick={() => createTask.mutate({ title: newTitle, dueDate: newDueDate || null })}
              data-testid="partner-tasks-new-button"
            >
              {txt.body("tasks.add_button")}
            </Button>
          </div>
        )}
      </div>

      {isLoading && <div className="text-sm text-[var(--cv-color-text-muted)]" data-testid="tasks-loading">Loading…</div>}
      {/* v25.15 NM4 — explicit error branch. */}
      {isError && (
        <div
          className="rounded-md border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900"
          data-testid="tasks-error"
        >
          {txt.body("tasks.load_failed")}
        </div>
      )}
      {!isLoading && !isError && tasks.length === 0 && canWrite && (
        <PartnerEmptyState
          title="No tasks yet"
          description="Add a task to begin tracking your work."
        />
      )}
      {/* Release 26.96.0 — the same empty state for the roles that cannot add a task. */}
      {!isLoading && !isError && tasks.length === 0 && !canWrite && (
        <PartnerEmptyState
          title={emptyReadOnlyTitle}
          description={emptyReadOnlyDescription}
        />
      )}

      {tasks.length > 0 && view === "list" && (
        <div className="space-y-2" data-testid="partner-tasks-list">
          {tasks.map((t) => (
            <Card key={t.id} className="p-3 flex justify-between items-center" data-testid={`partner-task-${t.id}`}>
              <div>
                <div className="font-medium">{t.title}</div>
                <div className="text-xs text-[var(--cv-color-text-muted)]">{humanizeMachineKey(t.status)}{t.dueDate ? ` · due ${fmtDayMonthYear(t.dueDate, t.dueDate)}` : ""}{scopeTag(t)}{memberLabel(t.assignedToUserId) ? ` · ${memberLabel(t.assignedToUserId)}` : ""}</div>
              </div>
              {canWrite && <TaskControls t={t} members={members} teamUnavailable={teamQ.isError} teamResolved={teamQ.isSuccess} onRetryTeam={() => teamQ.refetch()} onPatch={(taskId, patch) => patchTask.mutateAsync({ taskId, patch })} onDelete={(taskId) => deleteTask.mutateAsync(taskId)} />}
            </Card>
          ))}
        </div>
      )}

      {tasks.length > 0 && view === "board" && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4" data-testid="partner-tasks-board">
          {(["open", "in_progress", "done"] as const).map((col) => (
            <div key={col} className="bg-[var(--cv-color-surface-2)] p-3 rounded">
              <div className="font-medium mb-2 capitalize">{col.replace("_", " ")}</div>
              {tasks.filter((t) => t.status === col).map((t) => (
                <Card key={t.id} className="p-2 mb-2 text-sm" data-testid={`partner-task-board-${t.id}`}>
                  <div>{t.title}</div>
                  {canWrite && <div className="mt-2"><TaskControls t={t} members={members} teamUnavailable={teamQ.isError} teamResolved={teamQ.isSuccess} onRetryTeam={() => teamQ.refetch()} onPatch={(taskId, patch) => patchTask.mutateAsync({ taskId, patch })} onDelete={(taskId) => deleteTask.mutateAsync(taskId)} /></div>}
                </Card>
              ))}
            </div>
          ))}
        </div>
      )}

      {tasks.length > 0 && view === "calendar" && (
        <div data-testid="partner-tasks-calendar" className="text-sm text-[var(--cv-color-text-secondary)]">
          Calendar view — tasks grouped by due date.
          {tasks.filter((t) => !t.dueDate).length > 0 && (
            <div className="text-xs mt-1" data-testid="partner-tasks-calendar-undated">
              {tasks.filter((t) => !t.dueDate).length} task(s) have no due date and are not shown here; set one from List or Board.
            </div>
          )}
          {[...tasks.filter((t) => t.dueDate)].sort((a, b) => String(a.dueDate).localeCompare(String(b.dueDate))).map((t) => (
            <div key={t.id} className="border-b py-2">
              <span className="font-mono text-xs mr-2">{fmtDayMonthYear(t.dueDate, t.dueDate ?? undefined)}</span>{t.title}
            </div>
          ))}
        </div>
      )}
    </PartnerShell>
  );
}

/* CP2775 B8-1 (W2 review Opus F3 / Sol-09) — the per-task controls as a REAL
   component (not redefined inside render, so it never remounts mid-edit).
   • Status and assignee commit on change (discrete choices).
   • The due date is edited LOCALLY and committed on blur / Enter, never per
     keystroke, so a half-typed year can never be saved.
   • Only THIS row is disabled while its own write is in flight.
   • A failed team read is shown as "Assignees unavailable" + retry, never as
     an empty roster; an assignee the roster cannot name keeps its id visible. */
function TaskControls({ t, members, teamUnavailable, teamResolved, onRetryTeam, onPatch, onDelete }: {
  t: PartnerTask;
  members: TeamMemberLite[];
  teamUnavailable: boolean;
  /** (W2 R2 Sol-09) — true only once the roster read has SUCCEEDED; until then
   *  the assignee is shown as unresolved and cannot be edited. */
  teamResolved: boolean;
  onRetryTeam: () => void;
  onPatch: (taskId: string, patch: Partial<Pick<PartnerTask, "status" | "dueDate" | "assignedToUserId">>) => Promise<unknown>;
  onDelete: (taskId: string) => Promise<unknown>;
}) {
  const [busy, setBusy] = useState(false);
  const [dueDraft, setDueDraft] = useState<string>(t.dueDate ?? "");
  useEffect(() => { setDueDraft(t.dueDate ?? ""); }, [t.dueDate]);
  const run = async (fn: () => Promise<unknown>) => { setBusy(true); try { await fn(); } catch { /* toast is raised by the mutation */ } finally { setBusy(false); } };
  const commitDue = () => {
    const next = dueDraft || null;
    if ((t.dueDate ?? null) === next) return;
    // incomplete input is never saved: full day AND a plausible year (native date
    // inputs emit "0002-07-04" while a year is being typed) — mirrors the server guard
    if (next && !(/^\d{4}-\d{2}-\d{2}$/.test(next) && Number(next.slice(0, 4)) >= 1900)) return;
    void run(() => onPatch(t.id, { dueDate: next }));
  };
  const currentStatus: PartnerTaskStatus = t.status;
  return (
    <div className="flex flex-wrap items-center gap-2" data-testid={`partner-task-controls-${t.id}`}>
      <select
        className="h-8 rounded border border-border bg-background px-2 text-xs"
        value={currentStatus}
        aria-label="Task status"
        disabled={busy}
        onChange={(e) => { const status = e.target.value as PartnerTaskStatus; void run(() => onPatch(t.id, { status })); }}
        data-testid={`partner-task-status-${t.id}`}
      >
        {TASK_STATUS_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
      <input
        type="date"
        className="h-8 rounded border border-border bg-background px-2 text-xs"
        value={dueDraft}
        aria-label="Due date"
        disabled={busy}
        onChange={(e) => setDueDraft(e.target.value)}
        onBlur={commitDue}
        onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); commitDue(); } }}
        data-testid={`partner-task-due-${t.id}`}
      />
      {teamUnavailable ? (
        <span className="text-xs text-rose-700" data-testid={`partner-task-assignee-unavailable-${t.id}`}>
          Assignees unavailable{t.assignedToUserId ? ` (currently ${t.assignedToUserId})` : ""} · <button type="button" className="underline" onClick={onRetryTeam}>Retry</button>
        </span>
      ) : (
        <select
          className="h-8 rounded border border-border bg-background px-2 text-xs"
          value={t.assignedToUserId ?? ""}
          aria-label="Assignee"
          disabled={busy || !teamResolved}
          onChange={(e) => { const assignedToUserId = e.target.value || null; void run(() => onPatch(t.id, { assignedToUserId })); }}
          data-testid={`partner-task-assignee-${t.id}`}
        >
          <option value="">Unassigned</option>
          {members.map((m) => <option key={m.userId} value={m.userId}>{m.name || m.email || m.userId}</option>)}
          {t.assignedToUserId && !members.some((m) => m.userId === t.assignedToUserId) ? (
            <option value={t.assignedToUserId}>{t.assignedToUserId}{teamResolved ? " (not on the active roster)" : " (roster loading…)"}</option>
          ) : null}
        </select>
      )}
      <Button
        size="sm"
        variant="ghost"
        disabled={busy}
        onClick={() => { if (window.confirm(`Delete "${t.title}"?`)) void run(() => onDelete(t.id)); }}
        data-testid={`partner-task-delete-${t.id}`}
      >
        Delete
      </Button>
    </div>
  );
}

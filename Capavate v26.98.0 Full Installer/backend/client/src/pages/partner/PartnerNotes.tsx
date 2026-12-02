import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { PartnerShell } from "@/components/partner/PartnerShell";
import { useRequirePartnerRole } from "@/lib/partner/useRequirePartnerRole";
import { PartnerBootstrapState } from "@/components/partner/PartnerBootstrapState";
import { apiRequest, queryClient, ApiError } from "@/lib/queryClient";
/* Release 26.98.0 — "Delete note" asks first, in the window every removal of the partner workspace uses. */
import { RemoveRecordDialog, RemoveRefusal, useRemoveRecordCopy } from "@/components/RemoveRecordDialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
/* v25.12 NH7 — toast errors on note save failures. */
import { useToast } from "@/hooks/use-toast";
import { describeFailure } from "@/lib/failureMessage";
import { fmtDayMonthYear } from "@/lib/format";
/* Release 26.96.0 — the words of this screen are read from the guidance records. */
import { usePartnerText } from "@/lib/partnerWorkspaceText";
import { PartnerPageIntro, PartnerPageLine } from "@/components/partner/PartnerPageNote";

interface Note { id: string; title: string; body: string; scope: string; scopeId: string | null; updatedAt: string; authorUserId: string; entries?: NoteEntry[] }

/* ── WAVE 203 · ITEM A — NEWEST FIRST, WITHOUT LETTING A MISSING DATE ACT AS ONE.
 *
 * R176.1: a missing value must never take part in a comparison as if it were a
 * value. `updatedAt` is DECLARED `string` above but the render at :163 already
 * guards it against null (v25.16 NM6), so in practice it can be absent. Sorting
 * with `localeCompare` on a coerced "" would rank an undated note as older than
 * every dated one — a claim about its age that the data does not support.
 *
 * So dated notes are ordered newest-first among THEMSELVES, undated notes are
 * kept together after them in their original relative order, and no dated note is
 * ever compared against an undated one. Nothing is dropped and nothing is dated
 * by inference. */
function W203_notesNewestFirst(list: Note[]): Note[] {
  const dated: Note[] = [];
  const undated: Note[] = [];
  for (const n of list) {
    if (typeof n.updatedAt === "string" && n.updatedAt.trim() !== "") dated.push(n);
    else undated.push(n);
  }
  dated.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  return [...dated, ...undated];
}
/* WAVE 200 ITEM B — R173.9. A note's entry series. `body` above is the ORIGINAL
   text and never changes; each later addition arrives as an entry with its own
   author and date, so the owner can see the history rather than a replacement.
   The server derives a single entry for notes written before this wave. */
interface NoteEntry { seq: number; body: string; authorUserId: string; createdAt: string }
/* w-partner F10 — F1 added companyName to this response; without it the company
   picker would have shown opaque company ids. */
interface ClientRow { companyId: string; companyName: string | null }

/* The note scopes the server already accepts (partnerWorkspaceStore.ts:234).
   Only `client` has a picker today — the other entity scopes stay reachable via
   the API and are not offered here rather than being removed.
   Release 26.96.0 — each choice names the guidance record that holds its words;
   the stored values are unchanged. */
const NOTE_SCOPES = [
  { value: "general", record: "notes.about_general" },
  { value: "client", record: "notes.about_client" },
] as const;

/* Release 26.98.0 — the window that asks before a note is deleted. It is drawn on the first press of
   "Delete note", so a page that is only looked at requests the same records as before. The server decides as
   before; the window says done only for a reply that names this note with a deleted date. */
type NoteDeleteReply = { ok?: boolean; note?: { id?: string; deletedAt?: string | null } | null } | null;

function NotesDeleteWindow(props: {
  target: { id: string; title: string };
  open: boolean;
  onOpenChange: (open: boolean) => void;
  remove: (noteId: string) => Promise<NoteDeleteReply>;
  onSettled: () => void;
}): JSX.Element {
  const copy = useRemoveRecordCopy("note", "partner");
  const t = usePartnerText(["remove.note.not_author"], true);
  return (
    <RemoveRecordDialog<NoteDeleteReply>
      open={props.open}
      onOpenChange={props.onOpenChange}
      copy={{ ...copy, which: props.target.title }}
      onConfirm={async () => {
        try {
          return await props.remove(props.target.id);
        } catch (e) {
          if (e instanceof ApiError && e.status === 404 && e.code === "NOTE_NOT_AUTHOR") {
            throw new RemoveRefusal(t.body("remove.note.not_author"));
          }
          throw e;
        }
      }}
      confirmReply={(reply) => {
        const n = reply?.note;
        if (reply?.ok !== true || n == null || n.id !== props.target.id) return null;
        return typeof n.deletedAt === "string" && n.deletedAt !== "" ? { ok: true } : null;
      }}
      mapRefusal={(status, code) =>
        status === 404 && (code === "NOTE_NOT_FOUND" || code === "NOTE_TOMBSTONED") ? "already_ended" : null}
      onSettled={props.onSettled}
      testid="notes-delete"
    />
  );
}

export default function PartnerNotes() {
  const role = useRequirePartnerRole();
  /* Release 26.96.0 — no record is requested before the partner identity is known. */
  const t = usePartnerText(
    [
      "common.read_only",
      "notes.intro",
      "notes.form_heading",
      "notes.title_label",
      "notes.about_label",
      "notes.about_general",
      "notes.about_client",
      "notes.body_placeholder",
      "notes.save_button",
      "notes.save_hint",
      "notes.filter_all",
      "notes.empty_next",
      "notes.added_later",
      "notes.add_to_placeholder",
      "notes.add_to_button",
      "notes.client_gone",
      "notes.load_failed",
    ],
    role.ready && !!role.identity,
  );
  /* w-partner F10 — list filter. Empty string = no filter (all scopes), which
     preserves the previous unfiltered default. */
  const [filterScope, setFilterScope] = useState("");
  const q = useQuery<{ notes: Note[] }>({
    queryKey: ["/api/partner/me/notes", filterScope],
    enabled: role.ready,
    queryFn: async () => {
      const qs = filterScope ? `?scope=${encodeURIComponent(filterScope)}` : "";
      return (await apiRequest("GET", `/api/partner/me/notes${qs}`)).json();
    },
  });
  /* Roster for the company picker; only fetched once a non-general scope is
     chosen so the default composer costs no extra request. */
  const [scope, setScope] = useState("general");
  const [scopeId, setScopeId] = useState("");
  /* CP2775 B8-5 — the roster is also the source of a client-scoped note's company
     NAME (the list used to show the raw scope key alone), so it is fetched once
     any listed note has a client scope, not only when the composer needs it. */
  const anyClientScoped = (q.data?.notes ?? []).some((n) => n.scope === "client" && n.scopeId);
  const clientsQ = useQuery<{ clients: ClientRow[] }>({
    queryKey: ["/api/partner/me/clients"],
    enabled: role.ready && (scope !== "general" || anyClientScoped),
    queryFn: async () => (await apiRequest("GET", "/api/partner/me/clients")).json(),
  });
  const scopeLabel = (n: Note): string => {
    if (n.scope !== "client" || !n.scopeId) return n.scope === "general" ? "General" : n.scope.replace(/_/g, " ");
    if (clientsQ.isError) return "Client · name unavailable";
    const row = clientsQ.data?.clients.find((c) => c.companyId === n.scopeId);
    if (!row) return clientsQ.isLoading ? "Client · …" : t.body("notes.client_gone");
    return `Client · ${row.companyName ?? row.companyId}`;
  };
  /* CP2775 B8-5 — "Add entry": the note PATCH with a new `body` APPENDS an entry
     (WAVE 200 ITEM B); the original text is never replaced. */
  const [entryDraft, setEntryDraft] = useState<Record<string, string>>({});
  const entryMut = useMutation({
    mutationFn: async (vars: { id: string; body: string }) => (await apiRequest("PATCH", `/api/partner/me/notes/${vars.id}`, { body: vars.body })).json(),
    onSuccess: (_d, vars) => { setEntryDraft((m) => ({ ...m, [vars.id]: "" })); queryClient.invalidateQueries({ queryKey: ["/api/partner/me/notes"] }); },
    onError: (e: Error) => toast({ variant: "destructive", title: "Could not add entry", description: describeFailure(e, "write") }),
  });
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  /* Release 26.98.0 — the note the window names, kept from the press, and whether the window is open. */
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; title: string } | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const canWrite = role.identity && ["managing_partner", "associate", "bd"].includes(role.identity.subRole);

  /* v25.12 NH7 — toast helper. */
  const { toast } = useToast();

  /* WAVE 200 ITEM B — R173.9.3. The delete route existed but no surface called
     it, so "the user should also have the option to delete/erase the note" was
     unreachable. The server soft-deletes and audits; this only asks. */
  const deleteMut = useMutation({
    mutationFn: async (noteId: string) => {
      const res = await apiRequest("DELETE", `/api/partner/me/notes/${noteId}`);
      return res.json();
    },
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["/api/partner/me/notes"] }); },
  });

  const createMut = useMutation({
    /* v25.33 — apiRequest() throws ApiError on non-2xx, so the former `if (!res.ok)`
       guard was unreachable dead code. The thrown ApiError reaches onError
       unchanged, preserving the "Note save failed" toast. */
    mutationFn: async () => {
      /* w-partner F10 — scopeId is sent ONLY for a non-general scope; a general
         note keeps the exact previous payload shape. */
      const payload: Record<string, unknown> = { title, body, scope };
      if (scope !== "general") payload.scopeId = scopeId;
      const res = await apiRequest("POST", "/api/partner/me/notes", payload);
      return res.json();
    },
    onSuccess: () => { setTitle(""); setBody(""); queryClient.invalidateQueries({ queryKey: ["/api/partner/me/notes"] }); },
    /* WAVE 197 #46 — WRITE. */
    onError: (e: Error) => toast({ variant: "destructive", title: "Note save failed", description: describeFailure(e, "write") }),
  });

  if (!role.ready || !role.identity) return <PartnerBootstrapState role={role} />;
  /* Release 26.96.0 — the words that go into an attribute are read here, above the markup,
     so that no record name stands as a literal inside an attribute. Same words, same places. */
  const readOnlyTitle = t.title("common.read_only");
  const readOnlyBody = t.body("common.read_only");
  const bodyPlaceholder = t.body("notes.body_placeholder");
  const addToPlaceholder = t.body("notes.add_to_placeholder");
  return (
    <PartnerShell title="Notes" tier={role.identity.tier} subRole={role.identity.subRole} partnerName={role.identity.identity.name}>
      <PartnerPageIntro title={t.title("notes.intro")} body={t.body("notes.intro")} testid="notes-intro" />
      {!canWrite && <PartnerPageLine title={readOnlyTitle} body={readOnlyBody} testid="read-only-note" />}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {canWrite && (
          <div className="bg-white p-4 rounded border" data-testid="note-editor">
            <div className="text-sm font-medium mb-2" data-testid="note-form-heading">{t.body("notes.form_heading")}</div>
            <div className="text-xs text-[var(--cv-color-text-muted)] mb-1" data-testid="note-title-label">{t.body("notes.title_label")}</div>
            <Input data-testid="note-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Note title" className="mb-2" />
            {/* w-partner F10 — scope this note. Defaults to general, which is the
                behaviour every existing note was created with. */}
            <div className="text-xs text-[var(--cv-color-text-muted)] mb-1" data-testid="note-about-label">{t.body("notes.about_label")}</div>
            <div className="flex gap-2 mb-2">
              <select
                value={scope}
                onChange={(e) => { setScope(e.target.value); setScopeId(""); }}
                className="rounded-md border border-[var(--cv-color-border)] px-2 py-1 text-sm"
                data-testid="note-scope"
              >
                {NOTE_SCOPES.map((s) => <option key={s.value} value={s.value}>{t.body(s.record)}</option>)}
              </select>
              {scope !== "general" && (
                <select
                  value={scopeId}
                  onChange={(e) => setScopeId(e.target.value)}
                  className="flex-1 rounded-md border border-[var(--cv-color-border)] px-2 py-1 text-sm"
                  data-testid="note-scope-id"
                >
                  <option value="">Select a company…</option>
                  {(clientsQ.data?.clients ?? []).map((c) => (
                    <option key={c.companyId} value={c.companyId}>{c.companyName || c.companyId}</option>
                  ))}
                </select>
              )}
            </div>
            <Textarea data-testid="note-body" value={body} onChange={(e) => setBody(e.target.value)} placeholder={bodyPlaceholder} rows={6} />
            {/* v25.16 NH2 — prevent double-submit duplicates while mutation pending. */}
            <Button
              data-testid="note-save"
              className="mt-2"
              disabled={!title || !body || createMut.isPending || (scope !== "general" && !scopeId)}
              onClick={() => createMut.mutate()}
            >
              {createMut.isPending ? "Saving…" : t.body("notes.save_button")}
            </Button>
            {/* Release 26.96.0 — why the button is grey, for the three conditions other than a running save. */}
            {!createMut.isPending && (!title || !body || (scope !== "general" && !scopeId)) && (
              <div className="mt-1 text-xs text-[var(--cv-color-text-muted)]" data-testid="note-save-hint">{t.body("notes.save_hint")}</div>
            )}
          </div>
        )}
        <div className="bg-white p-4 rounded border" data-testid="notes-list">
          <div className="flex items-center justify-between mb-2">
            <div className="text-xs uppercase text-[var(--cv-color-text-muted)]">All notes</div>
            {/* w-partner F10 — scope filter over the server's existing GET params. */}
            <select
              value={filterScope}
              onChange={(e) => setFilterScope(e.target.value)}
              className="rounded-md border border-[var(--cv-color-border)] px-2 py-1 text-xs"
              data-testid="notes-scope-filter"
            >
              <option value="">{t.body("notes.filter_all")}</option>
              {NOTE_SCOPES.map((s) => <option key={s.value} value={s.value}>{t.body(s.record)}</option>)}
            </select>
          </div>
          {/* v25.15 NM3 — explicit error branch (mirrors PartnerClients NM2). */}
          {q.isError && (
            <div
              className="rounded-md border border-rose-200 bg-rose-50 p-3 text-xs text-rose-900"
              data-testid="notes-error"
            >
              {t.body("notes.load_failed")}
            </div>
          )}
          {q.isLoading && <div className="text-xs text-[var(--cv-color-text-muted)]" data-testid="notes-loading">Loading…</div>}
          {!q.isLoading && !q.isError && (q.data?.notes ?? []).length === 0 && <div className="text-xs text-[var(--cv-color-text-muted)]">No notes yet.</div>}
          {!q.isLoading && !q.isError && (q.data?.notes ?? []).length === 0 && canWrite && <div className="text-xs text-[var(--cv-color-text-muted)]" data-testid="notes-empty-next">{t.body("notes.empty_next")}</div>}
          <ul className="space-y-2">
            {/* WAVE 203 · ITEM A — R178.5 ("Newest first.") applied to the second
                listing that had the same defect. `partnerNotesStore.listByPartner`
                (server/partnerWorkspaceStore.ts) filters and maps the stored notes
                and never orders them, so this list rendered in INSERTION order —
                oldest first. A partner's newest note was last on the page.
                Ordered here, in the component that renders it, so the ordering is
                provable by mounting this component. */}
            {W203_notesNewestFirst(q.data?.notes ?? []).map((n) => (
              <li key={n.id} className="border-b pb-2" data-testid={`note-${n.id}`}>
                <div className="text-sm font-medium">{n.title}</div>
                {/* v25.16 NM6 — guard against null updatedAt to avoid "Invalid Date". */}
                <div className="text-xs text-[var(--cv-color-text-muted)] mt-0.5" data-testid={`note-scope-${n.id}`}>{scopeLabel(n)} · {fmtDayMonthYear(n.updatedAt)}</div>
                <div className="text-xs text-[var(--cv-color-text-secondary)] mt-1 whitespace-pre-wrap">{n.body}</div>
                {/* WAVE 200 ITEM B — R173.9.1/2. Appended, never substituted: the
                    original text stays above, later additions are listed below
                    with who added each and when. Entry 1 IS the original text
                    already shown, so only later entries are listed here. */}
                {(n.entries ?? []).filter((e) => e.seq > 1).length > 0 && (
                  <div className="mt-2 border-l-2 border-[var(--cv-color-border)] pl-2" data-testid={`note-history-${n.id}`}>
                    <div className="text-[10px] uppercase text-[var(--cv-color-text-muted)]">{t.body("notes.added_later")}</div>
                    {(n.entries ?? []).filter((e) => e.seq > 1).map((e) => (
                      <div key={e.seq} className="mt-1" data-testid={`note-entry-${n.id}-${e.seq}`}>
                        <div className="text-[10px] text-[var(--cv-color-text-muted)]">
                          {e.authorUserId} · {fmtDayMonthYear(e.createdAt)}
                        </div>
                        <div className="text-xs text-[var(--cv-color-text-secondary)] whitespace-pre-wrap">{e.body}</div>
                      </div>
                    ))}
                  </div>
                )}
                {/* CP2775 B8-5 — append an entry (the history above finally has a writer). */}
                {canWrite && (
                  <form
                    className="mt-2 flex items-center gap-2"
                    data-testid={`note-add-entry-${n.id}`}
                    onSubmit={(e) => { e.preventDefault(); const body = (entryDraft[n.id] ?? "").trim(); if (body) entryMut.mutate({ id: n.id, body }); }}
                  >
                    <Input
                      className="h-7 text-xs"
                      placeholder={addToPlaceholder}
                      value={entryDraft[n.id] ?? ""}
                      onChange={(e) => setEntryDraft((m) => ({ ...m, [n.id]: e.target.value }))}
                      data-testid={`note-add-entry-input-${n.id}`}
                    />
                    <Button type="submit" size="sm" variant="outline" className="h-7" disabled={entryMut.isPending || !(entryDraft[n.id] ?? "").trim()} data-testid={`note-add-entry-submit-${n.id}`}>{t.body("notes.add_to_button")}</Button>
                  </form>
                )}
                {/* WAVE 200 ITEM B — R173.9.3. Deletion is permitted; the server
                    records it. Offered only to the sub-roles the route accepts. */}
                {role.identity && ["managing_partner", "associate"].includes(role.identity.subRole) && (
                  <div className="mt-2">
                    <button
                      type="button"
                      data-testid={`note-delete-${n.id}`}
                      className="text-[10px] uppercase text-[var(--cv-color-text-muted)] underline"
                      disabled={deleteMut.isPending}
                      onClick={() => { setDeleteTarget({ id: n.id, title: n.title }); setDeleteOpen(true); }}
                    >
                      Delete note
                    </button>
                    <div className="text-[10px] text-[var(--cv-color-text-muted)]">Deleting a note is recorded in the audit log.</div>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </div>
      </div>
      {deleteTarget !== null && (
        <NotesDeleteWindow
          target={deleteTarget}
          open={deleteOpen}
          onOpenChange={setDeleteOpen}
          remove={(noteId) => deleteMut.mutateAsync(noteId)}
          onSettled={() => { queryClient.invalidateQueries({ queryKey: ["/api/partner/me/notes"] }); }}
        />
      )}
    </PartnerShell>
  );
}

/**
 * MSPV Wave 0 · W0-08 · /admin/guidance
 *
 * The guidance records behind the help, notices, refusals, glossary and
 * lessons: a filtered list, one record with its history and the changes from
 * the version before it field by field, a form to write a draft (new, or the
 * next version of a record), the approve, edit and retire actions (a draft's
 * every content field can be edited; its key, audience, language and
 * jurisdiction cannot), the approver list, and the stale report. Drives
 * server/guidanceRoutes.ts; every change carries a reason and is kept in the
 * record's history. The explanatory paragraphs are admin guidance records
 * (ADMIN_GUIDANCE_KEYS).
 */
import { useMemo, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { PageBody, PageHeader } from "@/components/AppShell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { apiRequest, queryClient } from "@/lib/queryClient";
import ReleaseApprovalCard from "@/components/admin/ReleaseApprovalCard";
import { useToast } from "@/hooks/use-toast";
import { guidanceBody, useGuidance, type GuidanceResult } from "@/lib/guidance";
import { waveDSeedWords } from "@/lib/legalNoticeSeed";
import {
  GUIDANCE_AUDIENCES,
  GUIDANCE_KINDS,
  GUIDANCE_STATUSES,
  type GuidanceAudience,
  type GuidanceKind,
  type GuidanceStatus,
} from "@shared/guidanceKeys";

interface GuidanceRecord {
  id: string;
  key: string;
  audience: GuidanceAudience;
  jurisdictionCode: string | null;
  language: string;
  version: number;
  title: string | null;
  body: string;
  why: string | null;
  example: string | null;
  status: GuidanceStatus;
  kind: GuidanceKind;
  ruleReference: string | null;
  glossaryKeys: string[] | null;
  approvedBy: string | null;
  approvedAt: string | null;
  approvalReason: string | null;
  retiredBy: string | null;
  retiredAt: string | null;
  retireReason: string | null;
  counselComment: string | null;
  sourceRef: string | null;
  createdAt: string;
  createdBy: string;
}

interface HistoryEntry {
  id: string;
  seq: number;
  status: GuidanceStatus;
  version: number;
  body: string;
  changedAt: string;
  changedBy: string;
  changeReason: string;
}

interface MissingKey {
  key: string;
  audience: string;
  language: string;
  jurisdictionCode: string | null;
  count: number;
  firstSeenAt: string;
  lastSeenAt: string;
}

interface StaleReport {
  references: Array<{ recordId: string; key: string; version: number; status: GuidanceStatus; ruleReference: string; problem: "target_retired" | "target_not_found" }>;
  missingKeys: MissingKey[];
  resolvedMissingKeys: Array<
    MissingKey & { resolvedBy: { recordId: string; version: number; audience: GuidanceAudience; language: string; jurisdictionCode: string | null } }
  >;
}

/** The explanatory paragraphs on this page, read as admin guidance records. */
/* v26.94.0 (B-WD-8) — the line shown when the server ignores a legal notice text set in its environment: the approved
   admin guidance record, else its seed words from the generated fallback. */
const ENVIRONMENT_COPY_IGNORED_KEY = "admin.guidance.environment_copy_ignored";
const ENVIRONMENT_COPY_IGNORED_KEYS = [ENVIRONMENT_COPY_IGNORED_KEY] as const;

const ADMIN_GUIDANCE_KEYS = ["admin.guidance.page.description", "admin.guidance.draft.intro", "admin.guidance.approvers.intro"] as const;

/** The content fields a draft carries (DraftContent in server/lib/guidanceStore.ts). */
type ContentField = "title" | "body" | "why" | "example" | "ruleReference" | "glossaryKeys" | "counselComment";
type ContentValues = Record<ContentField, string>;
const CONTENT_FIELDS: ReadonlyArray<{ field: ContentField; label: string; formLabel: string; testName: string; long: boolean }> = [
  { field: "title", label: "Title", formLabel: "Title", testName: "title", long: false },
  { field: "body", label: "Wording", formLabel: "Wording", testName: "body", long: true },
  { field: "why", label: "Explanation", formLabel: "Explanation (why it matters)", testName: "why", long: true },
  { field: "example", label: "Example", formLabel: "Example", testName: "example", long: true },
  { field: "ruleReference", label: "Rule reference", formLabel: "Rule reference (jurisdiction_pack:id or disclosure_version:id)", testName: "rule", long: false },
  { field: "glossaryKeys", label: "Linked glossary entries", formLabel: "Linked glossary entries (one key per line)", testName: "glossary", long: true },
  { field: "counselComment", label: "Counsel comment", formLabel: "Counsel comment", testName: "counsel", long: true },
];
const contentOf = (r: GuidanceRecord | null): ContentValues => ({
  title: r?.title ?? "",
  body: r?.body ?? "",
  why: r?.why ?? "",
  example: r?.example ?? "",
  ruleReference: r?.ruleReference ?? "",
  glossaryKeys: (r?.glossaryKeys ?? []).join("\n"),
  counselComment: r?.counselComment ?? "",
});
/** The request body for the content fields; empty text is stored as no value. */
const contentPayload = (c: ContentValues) => {
  const glossaryKeys = c.glossaryKeys.split(/[\s,]+/).filter(Boolean);
  return {
    title: c.title,
    body: c.body,
    why: c.why,
    example: c.example,
    ruleReference: c.ruleReference.trim() || null,
    glossaryKeys: glossaryKeys.length ? glossaryKeys : null,
    counselComment: c.counselComment,
  };
};

const LIST_URL = "/api/admin/guidance";
const APPROVERS_URL = "/api/admin/guidance/approvers";
const STALE_URL = "/api/admin/guidance/stale";
/** The Select needs a non-empty value for the no-filter choice. */
const ANY = "__any__";
const STATUS_LABEL: Record<GuidanceStatus, string> = { draft: "Draft", approved: "Approved", retired: "Retired" };
const PROBLEM_LABEL: Record<StaleReport["references"][number]["problem"], string> = {
  target_retired: "The pack or disclosure it names is retired",
  target_not_found: "The pack or disclosure it names does not exist",
};
const when = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleString() : "Not on record");
const scopeOf = (r: Pick<GuidanceRecord, "audience" | "language" | "jurisdictionCode">) =>
  `${r.audience}, ${r.language}, ${r.jurisdictionCode ?? "every jurisdiction"}`;
const sameScope = (a: GuidanceRecord, b: GuidanceRecord) =>
  a.key === b.key && a.audience === b.audience && a.language === b.language && a.jurisdictionCode === b.jurisdictionCode;

type Toast = ReturnType<typeof useToast>["toast"];

const invalidateAll = () => {
  queryClient.invalidateQueries({ queryKey: [LIST_URL] });
  queryClient.invalidateQueries({ queryKey: [STALE_URL] });
};

/** Word-level changes between two texts (longest common subsequence). */
export function wordDiff(before: string, after: string): Array<{ kind: "same" | "removed" | "added"; text: string }> {
  const a = before.split(/(\s+)/);
  const b = after.split(/(\s+)/);
  const n = a.length;
  const m = b.length;
  const lcs: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) lcs[i][j] = a[i] === b[j] ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1]);
  const out: Array<{ kind: "same" | "removed" | "added"; text: string }> = [];
  const push = (kind: "same" | "removed" | "added", text: string) => {
    const last = out[out.length - 1];
    if (text === "") return;
    if (last && last.kind === kind) last.text += text;
    else out.push({ kind, text });
  };
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) { push("same", a[i]); i++; j++; }
    else if (lcs[i + 1][j] >= lcs[i][j + 1]) { push("removed", a[i]); i++; }
    else { push("added", b[j]); j++; }
  }
  while (i < n) push("removed", a[i++]);
  while (j < m) push("added", b[j++]);
  return out;
}

export default function AdminGuidance() {
  const { toast } = useToast();
  /* v26.94.0 (B-WD-8) — a link may open this page with the key filter set (`?key=collective.legal.`). */
  const [keyFilter, setKeyFilter] = useState(() =>
    typeof window === "undefined" ? "" : new URLSearchParams(window.location.search).get("key") ?? "",
  );
  const [status, setStatus] = useState<string>(ANY);
  const [audience, setAudience] = useState<string>(ANY);
  const params = new URLSearchParams();
  if (keyFilter.trim()) params.set("key", keyFilter.trim());
  if (status !== ANY) params.set("status", status);
  if (audience !== ANY) params.set("audience", audience);
  const listUrl = params.toString() ? `${LIST_URL}?${params.toString()}` : LIST_URL;
  const listQ = useQuery<{ ok: boolean; records: GuidanceRecord[]; approvers: string[] }>({
    queryKey: [LIST_URL, keyFilter.trim(), status, audience],
    queryFn: async () => (await apiRequest("GET", listUrl)).json(),
  });
  const records = listQ.data?.records ?? [];
  const [open, setOpen] = useState<string | null>(null);
  const [nextOf, setNextOf] = useState<GuidanceRecord | null>(null);
  const guide = useGuidance(ADMIN_GUIDANCE_KEYS);
  /* v26.94.0 (B-WD-8) — say when a legal notice text set in the server's environment is being ignored. */
  const legalCopyQ = useQuery<{ copy?: Record<string, { environmentCopyIgnored?: boolean }> }>({
    queryKey: ["/api/collective/legal-copy"],
    queryFn: async () => (await apiRequest("GET", "/api/collective/legal-copy")).json(),
    retry: false,
  });
  const environmentCopyIgnored = Object.values(legalCopyQ.data?.copy ?? {}).some((c) => c?.environmentCopyIgnored === true);
  const envGuide = useGuidance(ENVIRONMENT_COPY_IGNORED_KEYS);

  return (
    <>
      <PageHeader title="Guidance" description={guidanceBody(guide, "admin.guidance.page.description")} />
      <PageBody className="space-y-6">
        <ReleaseApprovalCard />
        {environmentCopyIgnored && (
          <p
            className="rounded-md border px-3 py-2 text-sm"
            style={{ background: "var(--cv-warn-bg, #fffbeb)", borderColor: "var(--cv-warn-border, #fde68a)", color: "var(--cv-warn-text, #92400e)" }}
            data-testid="text-guidance-environment-copy-ignored"
          >
            {guidanceBody(envGuide, ENVIRONMENT_COPY_IGNORED_KEY, waveDSeedWords(ENVIRONMENT_COPY_IGNORED_KEY)?.body)}
          </p>
        )}
        <Card data-testid="card-guidance-list">
          <CardHeader>
            <CardTitle>Records</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="grid gap-4 md:grid-cols-3">
              <div>
                <Label htmlFor="g-filter-key">Key starts with</Label>
                <Input id="g-filter-key" data-testid="input-guidance-filter-key" placeholder="wizard.deal" value={keyFilter} onChange={(e) => setKeyFilter(e.target.value)} />
              </div>
              <div>
                <Label htmlFor="g-filter-status">Status</Label>
                <Select value={status} onValueChange={setStatus}>
                  <SelectTrigger id="g-filter-status" data-testid="select-guidance-filter-status"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value={ANY}>Any status</SelectItem>
                    {GUIDANCE_STATUSES.map((s) => <SelectItem key={s} value={s}>{STATUS_LABEL[s]}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label htmlFor="g-filter-audience">Audience</Label>
                <Select value={audience} onValueChange={setAudience}>
                  <SelectTrigger id="g-filter-audience" data-testid="select-guidance-filter-audience"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value={ANY}>Any audience</SelectItem>
                    {GUIDANCE_AUDIENCES.map((a) => <SelectItem key={a} value={a}>{a}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>
            {listQ.isError ? (
              <p className="text-sm" data-testid="text-guidance-list-error">The guidance records could not be read. Reload the page to try again.</p>
            ) : (
              <>
                <p className="text-xs text-muted-foreground" data-testid="text-guidance-count">
                  {records.length === 500 ? "Showing the first 500 records. Narrow the filter to see others." : `${records.length} records`}
                </p>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Key</TableHead>
                      <TableHead>Version</TableHead>
                      <TableHead>Audience, language, jurisdiction</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead />
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {records.map((r) => (
                      <TableRow key={r.id} data-testid={`row-guidance-${r.id}`}>
                        <TableCell className="font-mono text-xs">{r.key}</TableCell>
                        <TableCell>{r.version}</TableCell>
                        <TableCell className="text-sm">{scopeOf(r)}</TableCell>
                        <TableCell>
                          <Badge variant={r.status === "approved" ? "default" : "outline"} data-testid={`badge-guidance-${r.id}`}>{STATUS_LABEL[r.status]}</Badge>
                        </TableCell>
                        <TableCell>
                          <Button size="sm" variant={open === r.id ? "default" : "outline"} data-testid={`button-guidance-open-${r.id}`} onClick={() => setOpen(r.id)}>
                            Open
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </>
            )}
          </CardContent>
        </Card>

        {open ? <RecordPanel key={open} id={open} toast={toast} onNextVersion={setNextOf} /> : null}
        <DraftForm key={nextOf?.id ?? "new"} from={nextOf} toast={toast} guide={guide} onDone={() => setNextOf(null)} />
        <Approvers toast={toast} guide={guide} />
        <Stale onOpen={setOpen} />
      </PageBody>
    </>
  );
}

function RecordPanel({ id, toast, onNextVersion }: { id: string; toast: Toast; onNextVersion: (r: GuidanceRecord) => void }) {
  const q = useQuery<{ ok: boolean; record: GuidanceRecord; history: HistoryEntry[] }>({
    queryKey: [LIST_URL, "record", id],
    queryFn: async () => (await apiRequest("GET", `${LIST_URL}/${id}`)).json(),
  });
  const r = q.data?.record ?? null;
  /* the version before this one in the same scope, for the change view */
  const siblingsQ = useQuery<{ ok: boolean; records: GuidanceRecord[] }>({
    queryKey: [LIST_URL, "siblings", r?.key ?? ""],
    enabled: !!r,
    queryFn: async () => (await apiRequest("GET", `${LIST_URL}?key=${encodeURIComponent(r!.key)}`)).json(),
  });
  const previous = useMemo(() => {
    if (!r) return null;
    const earlier = (siblingsQ.data?.records ?? []).filter((s) => sameScope(s, r) && s.version < r.version);
    return earlier.sort((x, y) => y.version - x.version)[0] ?? null;
  }, [r, siblingsQ.data]);
  const [reason, setReason] = useState("");
  /* the draft's content fields while they are being edited; null when not editing */
  const [edit, setEdit] = useState<ContentValues | null>(null);
  const editing = edit !== null;
  const act = useMutation({
    mutationFn: async (action: "approve" | "retire" | "edit") =>
      action === "edit"
        ? (await apiRequest("PUT", `${LIST_URL}/${id}`, { ...contentPayload(edit ?? contentOf(r)), reason })).json()
        : (await apiRequest("POST", `${LIST_URL}/${id}/${action}`, { reason })).json(),
    onSuccess: (_b, action) => {
      toast({ title: action === "approve" ? "Version approved" : action === "retire" ? "Version retired" : "Draft saved", description: r ? `${r.key}, version ${r.version}` : undefined });
      setReason("");
      setEdit(null);
      invalidateAll();
    },
    onError: (err: Error) => toast({ title: "Nothing was changed", description: err.message, variant: "destructive" }),
  });

  if (q.isError) return <p className="text-sm" data-testid="text-guidance-record-error">This record could not be read. Reload the page to try again.</p>;
  if (!r) return null;
  return (
    <Card data-testid="card-guidance-record">
      <CardHeader>
        <CardTitle className="font-mono text-base">{r.key}, version {r.version} ({scopeOf(r)})</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <dl className="grid gap-1 text-sm md:grid-cols-2">
          <dt className="text-muted-foreground">Kind</dt><dd>{r.kind}</dd>
          <dt className="text-muted-foreground">Status</dt><dd data-testid="text-guidance-status">{STATUS_LABEL[r.status]}</dd>
          {r.title ? (<><dt className="text-muted-foreground">Title</dt><dd>{r.title}</dd></>) : null}
          {r.why ? (<><dt className="text-muted-foreground">Explanation</dt><dd className="whitespace-pre-wrap">{r.why}</dd></>) : null}
          {r.example ? (<><dt className="text-muted-foreground">Example</dt><dd className="whitespace-pre-wrap">{r.example}</dd></>) : null}
          {r.ruleReference ? (<><dt className="text-muted-foreground">Rule reference</dt><dd className="font-mono text-xs">{r.ruleReference}</dd></>) : null}
          {r.glossaryKeys?.length ? (<><dt className="text-muted-foreground">Linked glossary entries</dt><dd className="font-mono text-xs">{r.glossaryKeys.join(", ")}</dd></>) : null}
          {r.counselComment ? (<><dt className="text-muted-foreground">Counsel comment</dt><dd>{r.counselComment}</dd></>) : null}
          {r.sourceRef ? (<><dt className="text-muted-foreground">Taken from</dt><dd className="font-mono text-xs">{r.sourceRef}</dd></>) : null}
          <dt className="text-muted-foreground">Written</dt><dd>{when(r.createdAt)} by {r.createdBy}</dd>
          {r.approvedAt ? (<><dt className="text-muted-foreground">Approved</dt><dd>{when(r.approvedAt)} by {r.approvedBy}: {r.approvalReason}</dd></>) : null}
          {r.retiredAt ? (<><dt className="text-muted-foreground">Retired</dt><dd>{when(r.retiredAt)} by {r.retiredBy}: {r.retireReason}</dd></>) : null}
        </dl>
        {edit ? (
          <ContentFieldsForm values={edit} onChange={setEdit} idPrefix="g-edit" testPrefix="input-guidance-edit" />
        ) : (
          <div className="whitespace-pre-wrap rounded-md border p-3 text-sm" data-testid="text-guidance-body">{r.body}</div>
        )}
        <FieldChanges previous={previous} current={r} />
        <div>
          <h3 className="text-sm font-medium">History</h3>
          <Table>
            <TableHeader>
              <TableRow><TableHead>When</TableHead><TableHead>Who</TableHead><TableHead>Status</TableHead><TableHead>Reason</TableHead></TableRow>
            </TableHeader>
            <TableBody>
              {(q.data?.history ?? []).map((h) => (
                <TableRow key={h.id} data-testid={`row-guidance-history-${h.seq}`}>
                  <TableCell className="text-xs">{when(h.changedAt)}</TableCell>
                  <TableCell className="text-xs">{h.changedBy}</TableCell>
                  <TableCell>{STATUS_LABEL[h.status]}</TableCell>
                  <TableCell className="text-sm">{h.changeReason}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        {r.status !== "retired" ? (
          <div className="space-y-3">
            <div>
              <Label htmlFor="g-reason">Reason for this change</Label>
              <Textarea id="g-reason" data-testid="input-guidance-reason" value={reason} onChange={(e) => setReason(e.target.value)} />
            </div>
            <div className="flex flex-wrap gap-2">
              {r.status === "draft" ? (
                <>
                  <Button data-testid="button-guidance-approve" disabled={!reason.trim() || act.isPending || editing} onClick={() => act.mutate("approve")}>Approve</Button>
                  {edit ? (
                    <>
                      <Button variant="outline" data-testid="button-guidance-save" disabled={!reason.trim() || !edit.body.trim() || act.isPending} onClick={() => act.mutate("edit")}>Save draft</Button>
                      <Button variant="outline" data-testid="button-guidance-edit-cancel" onClick={() => setEdit(null)}>Stop editing</Button>
                    </>
                  ) : (
                    <Button variant="outline" data-testid="button-guidance-edit" onClick={() => setEdit(contentOf(r))}>Edit draft</Button>
                  )}
                </>
              ) : null}
              <Button variant="outline" data-testid="button-guidance-retire" disabled={!reason.trim() || act.isPending} onClick={() => act.mutate("retire")}>Retire</Button>
              {r.status === "approved" ? (
                <Button variant="outline" data-testid="button-guidance-next-version" onClick={() => onNextVersion(r)}>Write the next version</Button>
              ) : null}
            </div>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}

/** The parts of a word diff, with removed and added words marked. */
function DiffText({ before, after }: { before: string; after: string }) {
  return (
    <>
      {wordDiff(before, after).map((part, i) =>
        part.kind === "same" ? <span key={i}>{part.text}</span>
          : part.kind === "removed" ? <del key={i} className="bg-red-50 text-red-800" data-testid="diff-removed">{part.text}</del>
          : <ins key={i} className="bg-green-50 text-green-800 no-underline" data-testid="diff-added">{part.text}</ins>,
      )}
    </>
  );
}

/** Each content field against the version before in the same scope: changed fields with their word changes, unchanged ones folded away. */
function FieldChanges({ previous, current }: { previous: GuidanceRecord | null; current: GuidanceRecord }) {
  const before = contentOf(previous);
  const after = contentOf(current);
  const changed = CONTENT_FIELDS.filter((f) => before[f.field] !== after[f.field]);
  const unchanged = CONTENT_FIELDS.filter((f) => before[f.field] === after[f.field]);
  return (
    <div data-testid="section-guidance-diff">
      <h3 className="text-sm font-medium">{previous ? `Changes from version ${previous.version}` : "Changes from the version before"}</h3>
      {!previous ? (
        <p className="mt-1 text-sm text-muted-foreground" data-testid="text-guidance-no-previous">This is the first version in this scope.</p>
      ) : (
        <div className="mt-1 space-y-2">
          {changed.length === 0 ? (
            <p className="text-sm text-muted-foreground" data-testid="text-guidance-no-changes">No field differs from version {previous.version}.</p>
          ) : (
            changed.map((f) => (
              <div key={f.field} data-testid={`diff-field-${f.field}`}>
                <p className="text-xs font-medium text-muted-foreground">{f.label}</p>
                <p className="whitespace-pre-wrap rounded-md border p-3 text-sm" data-testid={`text-guidance-diff-${f.field}`}>
                  <DiffText before={before[f.field]} after={after[f.field]} />
                </p>
              </div>
            ))
          )}
          {unchanged.length > 0 ? (
            <details data-testid="section-guidance-unchanged">
              <summary className="cursor-pointer text-sm text-muted-foreground" data-testid="text-guidance-unchanged-fields">
                Unchanged: {unchanged.map((f) => f.label).join(", ")}
              </summary>
              <dl className="mt-1 grid gap-1 text-sm md:grid-cols-2">
                {unchanged.map((f) => (
                  <div key={f.field} className="contents">
                    <dt className="text-muted-foreground">{f.label}</dt>
                    <dd className="whitespace-pre-wrap">{after[f.field] || "Empty"}</dd>
                  </div>
                ))}
              </dl>
            </details>
          ) : null}
        </div>
      )}
    </div>
  );
}

/** Inputs for every content field of a draft. */
function ContentFieldsForm({
  values,
  onChange,
  idPrefix,
  testPrefix,
}: {
  values: ContentValues;
  onChange: (next: ContentValues) => void;
  idPrefix: string;
  testPrefix: string;
}) {
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {CONTENT_FIELDS.map((f) => {
        const id = `${idPrefix}-${f.testName}`;
        const props = {
          id,
          "data-testid": `${testPrefix}-${f.testName}`,
          value: values[f.field],
          onChange: (e: { target: { value: string } }) => onChange({ ...values, [f.field]: e.target.value }),
        };
        return (
          <div key={f.field} className={f.field === "body" ? "md:col-span-2" : undefined}>
            <Label htmlFor={id}>{f.formLabel}</Label>
            {f.long ? <Textarea rows={f.field === "body" ? 6 : 3} {...props} /> : <Input {...props} />}
          </div>
        );
      })}
    </div>
  );
}

function DraftForm({ from, toast, guide, onDone }: { from: GuidanceRecord | null; toast: Toast; guide: GuidanceResult; onDone: () => void }) {
  const [key, setKey] = useState(from?.key ?? "");
  const [audience, setAudience] = useState<GuidanceAudience>(from?.audience ?? "all");
  const [kind, setKind] = useState<GuidanceKind>(from?.kind ?? "help");
  const [language, setLanguage] = useState(from?.language ?? "en");
  const [jurisdiction, setJurisdiction] = useState(from?.jurisdictionCode ?? "");
  const [content, setContent] = useState<ContentValues>(contentOf(from));
  const [reason, setReason] = useState("");
  const create = useMutation({
    mutationFn: async () =>
      (
        await apiRequest("POST", LIST_URL, {
          key, audience, kind, language,
          jurisdictionCode: jurisdiction.trim() || null,
          ...contentPayload(content),
          reason,
        })
      ).json() as Promise<{ ok: boolean; record: GuidanceRecord }>,
    onSuccess: (b) => {
      toast({ title: "Draft written", description: `${b.record.key}, version ${b.record.version}` });
      invalidateAll();
      onDone();
    },
    onError: (err: Error) => toast({ title: "Nothing was written", description: err.message, variant: "destructive" }),
  });

  return (
    <Card data-testid="card-guidance-new">
      <CardHeader>
        <CardTitle>{from ? `Next version of ${from.key}` : "New draft"}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <p className="text-sm text-muted-foreground" data-testid="text-guidance-draft-intro">{guidanceBody(guide, "admin.guidance.draft.intro")}</p>
        <div className="grid gap-4 md:grid-cols-5">
          <div className="md:col-span-2">
            <Label htmlFor="g-key">Key</Label>
            <Input id="g-key" data-testid="input-guidance-key" disabled={!!from} value={key} onChange={(e) => setKey(e.target.value)} />
          </div>
          <div>
            <Label htmlFor="g-audience">Audience</Label>
            <Select value={audience} onValueChange={(x) => setAudience(x as GuidanceAudience)} disabled={!!from}>
              <SelectTrigger id="g-audience" data-testid="select-guidance-audience"><SelectValue /></SelectTrigger>
              <SelectContent>{GUIDANCE_AUDIENCES.map((a) => <SelectItem key={a} value={a}>{a}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div>
            <Label htmlFor="g-language">Language</Label>
            <Input id="g-language" data-testid="input-guidance-language" disabled={!!from} value={language} onChange={(e) => setLanguage(e.target.value)} />
          </div>
          <div>
            <Label htmlFor="g-jurisdiction">Jurisdiction code (empty for every jurisdiction)</Label>
            <Input id="g-jurisdiction" data-testid="input-guidance-jurisdiction" disabled={!!from} value={jurisdiction} onChange={(e) => setJurisdiction(e.target.value)} />
          </div>
        </div>
        <div className="md:w-1/3">
          <Label htmlFor="g-kind">Kind</Label>
          <Select value={kind} onValueChange={(x) => setKind(x as GuidanceKind)}>
            <SelectTrigger id="g-kind" data-testid="select-guidance-kind"><SelectValue /></SelectTrigger>
            <SelectContent>{GUIDANCE_KINDS.map((k) => <SelectItem key={k} value={k}>{k}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <ContentFieldsForm values={content} onChange={setContent} idPrefix="g" testPrefix="input-guidance" />
        <div>
          <Label htmlFor="g-new-reason">Reason for this draft</Label>
          <Textarea id="g-new-reason" data-testid="input-guidance-new-reason" value={reason} onChange={(e) => setReason(e.target.value)} />
        </div>
        <div className="flex gap-2">
          <Button data-testid="button-guidance-create" disabled={!key.trim() || !content.body.trim() || !reason.trim() || create.isPending} onClick={() => create.mutate()}>Write draft</Button>
          {from ? <Button variant="outline" data-testid="button-guidance-cancel-next" onClick={onDone}>Cancel</Button> : null}
        </div>
      </CardContent>
    </Card>
  );
}

function Approvers({ toast, guide }: { toast: Toast; guide: GuidanceResult }) {
  const q = useQuery<{ ok: boolean; approvers: string[] }>({
    queryKey: [APPROVERS_URL],
    queryFn: async () => (await apiRequest("GET", APPROVERS_URL)).json(),
  });
  const [text, setText] = useState<string | null>(null);
  const shown = text ?? (q.data?.approvers ?? []).join("\n");
  const save = useMutation({
    mutationFn: async () => (await apiRequest("PUT", APPROVERS_URL, { userIds: shown.split(/[\s,]+/).filter(Boolean) })).json(),
    onSuccess: () => {
      toast({ title: "Approver list saved" });
      setText(null);
      queryClient.invalidateQueries({ queryKey: [APPROVERS_URL] });
      queryClient.invalidateQueries({ queryKey: [LIST_URL] });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/guidance/release-drafts"] });
    },
    onError: (err: Error) => toast({ title: "The approver list was not changed", description: err.message, variant: "destructive" }),
  });
  return (
    <Card data-testid="card-guidance-approvers">
      <span id="guidance-approvers" />
      <CardHeader><CardTitle>Approvers</CardTitle></CardHeader>
      <CardContent className="space-y-3">
        <p className="text-sm text-muted-foreground" data-testid="text-guidance-approvers-intro">{guidanceBody(guide, "admin.guidance.approvers.intro")}</p>
        {q.isError ? (
          <p className="text-sm" data-testid="text-guidance-approvers-error">The approver list could not be read. Reload the page to try again.</p>
        ) : (
          <>
            <Textarea rows={4} data-testid="input-guidance-approvers" aria-label="Approver user ids" value={shown} onChange={(e) => setText(e.target.value)} />
            {(q.data?.approvers ?? []).length === 0 ? <p className="text-sm" data-testid="text-guidance-no-approvers">No approvers are listed, so nothing can be approved yet.</p> : null}
            <Button data-testid="button-guidance-approvers-save" disabled={text === null || save.isPending} onClick={() => save.mutate()}>Save approver list</Button>
          </>
        )}
      </CardContent>
    </Card>
  );
}

function Stale({ onOpen }: { onOpen: (id: string) => void }) {
  const q = useQuery<{ ok: boolean } & StaleReport>({
    queryKey: [STALE_URL],
    queryFn: async () => (await apiRequest("GET", STALE_URL)).json(),
  });
  const refs = q.data?.references ?? [];
  const missing = q.data?.missingKeys ?? [];
  const resolved = q.data?.resolvedMissingKeys ?? [];
  return (
    <Card data-testid="card-guidance-stale">
      <CardHeader><CardTitle>Stale report</CardTitle></CardHeader>
      <CardContent className="space-y-4">
        {q.isError ? (
          <p className="text-sm" data-testid="text-guidance-stale-error">The stale report could not be read. Reload the page to try again.</p>
        ) : (
          <>
            <div>
              <h3 className="text-sm font-medium">Records that name a retired or unknown rule</h3>
              {refs.length === 0 ? (
                <p className="text-sm text-muted-foreground" data-testid="text-guidance-no-stale-refs">None.</p>
              ) : (
                <Table>
                  <TableHeader><TableRow><TableHead>Key</TableHead><TableHead>Version</TableHead><TableHead>Rule reference</TableHead><TableHead>Problem</TableHead><TableHead /></TableRow></TableHeader>
                  <TableBody>
                    {refs.map((s) => (
                      <TableRow key={s.recordId} data-testid={`row-guidance-stale-${s.recordId}`}>
                        <TableCell className="font-mono text-xs">{s.key}</TableCell>
                        <TableCell>{s.version}</TableCell>
                        <TableCell className="font-mono text-xs">{s.ruleReference}</TableCell>
                        <TableCell className="text-sm">{PROBLEM_LABEL[s.problem]}</TableCell>
                        <TableCell><Button size="sm" variant="outline" onClick={() => onOpen(s.recordId)}>Open</Button></TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </div>
            <div>
              <h3 className="text-sm font-medium">Keys asked for that still have no approved wording (last 30 days)</h3>
              {missing.length === 0 ? (
                <p className="text-sm text-muted-foreground" data-testid="text-guidance-no-missing">None.</p>
              ) : (
                <Table>
                  <TableHeader><TableRow><TableHead>Key</TableHead><TableHead>Audience, language, jurisdiction</TableHead><TableHead>Times asked</TableHead><TableHead>Last asked</TableHead></TableRow></TableHeader>
                  <TableBody>
                    {missing.map((m) => (
                      <TableRow key={`${m.key}|${m.audience}|${m.language}|${m.jurisdictionCode ?? ""}`} data-testid={`row-guidance-missing-${m.key}`}>
                        <TableCell className="font-mono text-xs">{m.key}</TableCell>
                        <TableCell className="text-sm">{scopeOf({ audience: m.audience as GuidanceAudience, language: m.language, jurisdictionCode: m.jurisdictionCode })}</TableCell>
                        <TableCell>{m.count}</TableCell>
                        <TableCell className="text-xs">{when(m.lastSeenAt)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </div>
            <div>
              <h3 className="text-sm font-medium">Keys asked for that now have approved wording</h3>
              {resolved.length === 0 ? (
                <p className="text-sm text-muted-foreground" data-testid="text-guidance-no-resolved">None.</p>
              ) : (
                <Table>
                  <TableHeader><TableRow><TableHead>Key</TableHead><TableHead>Asked for in</TableHead><TableHead>Times asked</TableHead><TableHead>Now answered by</TableHead><TableHead /></TableRow></TableHeader>
                  <TableBody>
                    {resolved.map((m) => (
                      <TableRow key={`${m.key}|${m.audience}|${m.language}|${m.jurisdictionCode ?? ""}`} data-testid={`row-guidance-resolved-${m.key}`}>
                        <TableCell className="font-mono text-xs">{m.key}</TableCell>
                        <TableCell className="text-sm">{scopeOf({ audience: m.audience as GuidanceAudience, language: m.language, jurisdictionCode: m.jurisdictionCode })}</TableCell>
                        <TableCell>{m.count}</TableCell>
                        <TableCell className="text-sm">Version {m.resolvedBy.version} ({scopeOf(m.resolvedBy)})</TableCell>
                        <TableCell><Button size="sm" variant="outline" onClick={() => onOpen(m.resolvedBy.recordId)}>Open</Button></TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}

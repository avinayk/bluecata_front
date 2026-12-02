/**
 * MSPV Wave 0 · W0-07 · /admin/jurisdictions
 *
 * Enable or disable each engine jurisdiction for managed vehicles, with the
 * counsel reference behind it, and keep the counsel-signed packs for each legal
 * form. Drives server/adminJurisdictionRoutes.ts and nothing else. Every change
 * asks for a reason, which is kept in the history.
 *
 * The components of a pack are chosen with guided controls (see
 * components/admin/PackComponentsForm.tsx): the key of each part is picked from
 * the records in the database, and the status is read from the source record.
 * The server checks the shape exactly as before and refuses anything else.
 * There is no adapter field: no adapter is registered yet, and the server
 * refuses an adapter key it does not know. Every sentence on this page comes
 * from a guidance record; the headings, labels and navigation stay literal.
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
import { ApiError, apiRequest, queryClient } from "@/lib/queryClient";
import { GuidanceText, guidanceBody, interpolate, useGuidance } from "@/lib/guidance";
import { PackComponentsForm } from "@/components/admin/PackComponentsForm";
import {
  componentsBody,
  componentsFromStored,
  emptyComponents,
  type PackComponentsValue,
  type PackOptionsPayload,
} from "@/lib/packComponents";
import { useToast } from "@/hooks/use-toast";

interface HistoryEntry {
  id: string;
  seq: number;
  changedAt: string;
  changedBy: string;
  changeReason: string;
  image: { enabled?: number | null; counsel_reference?: string | null };
}

interface Profile {
  code: string;
  displayName: string;
  countryIso2: string;
  region: string | null;
  enabled: boolean;
  counselReference: string | null;
  counselSignedAt: string | null;
  adapterKey: string | null;
  latestChange: HistoryEntry | null;
}

interface Pack {
  id: string;
  legalForm: string;
  version: number;
  status: "draft" | "approved" | "retired";
  counselReference: string | null;
  counselSignedAt: string | null;
  components: Record<string, unknown>;
  completeness: { required: string[]; missing: string[]; complete: boolean };
  approvedBy: string | null;
  approvedAt: string | null;
  retiredAt: string | null;
  retireReason: string | null;
  updatedAt: string;
  updatedBy: string;
}

interface PacksPayload {
  packs: Pack[];
  legalForms: string[] | null;
  requiredByForm: Record<string, string[]>;
  defaultRequired: string[];
}

/** Plain names for the component keys the server reports. */
const PART_LABELS: Record<string, string> = {
  counsel_reference: "counsel reference",
  rule_set: "rule set",
  attestation_types: "investor attestation types",
  document_templates: "document templates",
  filing_rules: "filing rules",
  tax_package: "tax package",
  distribution_sequence: "distribution sequence",
  adapter_key: "adapter",
};
const partNames = (keys: readonly string[]) => keys.map((k) => PART_LABELS[k] ?? k).join(", ");

const when = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleString() : "Not on record");
const STATUS_LABEL: Record<Pack["status"], string> = { draft: "Draft", approved: "Approved", retired: "Retired" };

/** The records read as plain text (a page description and toast text); the rest render through GuidanceText. */
const PAGE_KEYS = [
  "jurisdiction.admin.page_description",
  "jurisdiction.admin.toast.profile_saved",
  "jurisdiction.admin.toast.nothing_changed",
] as const;

export default function AdminJurisdictions() {
  const { toast } = useToast();
  const [selected, setSelected] = useState<string | null>(null);
  const profilesQ = useQuery<{ ok: boolean; profiles: Profile[] }>({ queryKey: ["/api/admin/jurisdictions"] });
  const profiles = profilesQ.data?.profiles ?? [];
  const current = profiles.find((p) => p.code === selected) ?? null;
  const page = useGuidance(PAGE_KEYS);

  return (
    <>
      <PageHeader
        title="Jurisdictions"
        description={guidanceBody(page, "jurisdiction.admin.page_description")}
      />
      <PageBody className="space-y-6">
        <Card data-testid="card-jurisdiction-list">
          <CardHeader>
            <CardTitle>Jurisdictions</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="text-sm text-muted-foreground" data-testid="text-jurisdiction-enable-rule">
              <GuidanceText k="jurisdiction.admin.enable_rule" />
            </p>
            {profilesQ.isError ? (
              <p className="text-sm" data-testid="text-jurisdiction-list-error">
                <GuidanceText k="jurisdiction.admin.list_error" />
              </p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Jurisdiction</TableHead>
                    <TableHead>Country</TableHead>
                    <TableHead>Managed vehicles</TableHead>
                    <TableHead>Counsel reference</TableHead>
                    <TableHead>Last change</TableHead>
                    <TableHead />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {profiles.map((p) => (
                    <TableRow key={p.code} data-testid={`row-jurisdiction-${p.code}`}>
                      <TableCell className="font-medium">{p.displayName}</TableCell>
                      <TableCell>{p.region ? `${p.countryIso2}, ${p.region}` : p.countryIso2}</TableCell>
                      <TableCell>
                        <Badge variant={p.enabled ? "default" : "outline"} data-testid={`badge-jurisdiction-${p.code}`}>
                          {p.enabled ? "Enabled" : "Not enabled"}
                        </Badge>
                        <OperationalNotice profile={p} />
                      </TableCell>
                      <TableCell className="text-sm">{p.counselReference ?? "None"}</TableCell>
                      <TableCell className="text-sm">
                        {p.latestChange
                          ? `${p.latestChange.changeReason} (${p.latestChange.changedBy}, ${when(p.latestChange.changedAt)})`
                          : "Not on record"}
                      </TableCell>
                      <TableCell>
                        <Button
                          variant={selected === p.code ? "default" : "outline"}
                          size="sm"
                          data-testid={`button-jurisdiction-open-${p.code}`}
                          onClick={() => setSelected(p.code)}
                        >
                          Manage
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>

        {current ? (
          <>
            <ProfileEditor key={`p-${current.code}`} profile={current} toast={toast} page={page} />
            <PacksPanel key={`k-${current.code}`} profile={current} toast={toast} page={page} />
            <ProfileHistory key={`h-${current.code}`} code={current.code} />
          </>
        ) : null}
      </PageBody>
    </>
  );
}

/* MSPV Wave 4 · W4-02 (LD-W4-B34) · an enabled profile that cannot yet be used for a managed vehicle is shown as operationally blocked.
   The state is read from the server (GET /api/admin/mspv/jurisdictions/:code/operational-state). No sentence is built here: the
   headline and each reason are the sentences of the approved records the server names, and the longer explanation is the help record,
   shown once it is readable. A record that cannot be read shows the shared unavailable text. Nothing is shown for a profile that is not
   enabled, when the state cannot be read, or when the server reports no block. */
interface OperationalPayload {
  ok: boolean;
  state: string;
  headlineGuidanceKey: string | null;
  guidanceKey: string | null;
  reasons: Array<{ code: string; guidanceKey: string }>;
}

function OperationalNotice({ profile, full = false }: { profile: Profile; full?: boolean }) {
  const q = useQuery<OperationalPayload>({
    queryKey: [`/api/admin/mspv/jurisdictions/${profile.code}/operational-state`],
    enabled: profile.enabled,
  });
  const read = profile.enabled && q.data?.ok && q.data.state === "operationally_blocked" ? q.data : null;
  const headlineKey = read?.headlineGuidanceKey ?? null;
  const reasons = read?.reasons ?? [];
  const helpKey = full ? read?.guidanceKey ?? null : null;
  const g = useGuidance([...(headlineKey ? [headlineKey] : []), ...reasons.map((r) => r.guidanceKey), ...(helpKey ? [helpKey] : [])]);
  if (!headlineKey) return null;
  const where = full ? "card" : "row";
  const helpReadable = helpKey !== null && g.status === "ready" && g.records[helpKey] !== undefined;
  return (
    <div className="mt-1 text-sm" data-testid={`${where}-jurisdiction-blocked-${profile.code}`}>
      <p className="font-medium" data-testid={`text-jurisdiction-blocked-title-${where}-${profile.code}`}>
        {guidanceBody(g, headlineKey)}
      </p>
      <ul className="list-disc pl-5 text-muted-foreground" data-testid={`list-jurisdiction-blocked-reasons-${where}-${profile.code}`}>
        {reasons.map((r) => (
          <li key={r.code} data-testid={`text-jurisdiction-blocked-reason-${where}-${profile.code}-${r.code}`}>
            {guidanceBody(g, r.guidanceKey)}
          </li>
        ))}
      </ul>
      {helpReadable && helpKey ? (
        <p className="mt-1 rounded-md border p-3 text-muted-foreground" data-testid={`text-jurisdiction-blocked-body-${profile.code}`}>
          {guidanceBody(g, helpKey)}
        </p>
      ) : null}
    </div>
  );
}

type Toast = ReturnType<typeof useToast>["toast"];
type Page = ReturnType<typeof useGuidance>;

function ProfileEditor({ profile, toast, page }: { profile: Profile; toast: Toast; page: Page }) {
  const [enabled, setEnabled] = useState(profile.enabled ? "yes" : "no");
  const [counsel, setCounsel] = useState(profile.counselReference ?? "");
  const [signedAt, setSignedAt] = useState(profile.counselSignedAt ? profile.counselSignedAt.slice(0, 10) : "");
  const [reason, setReason] = useState("");
  const save = useMutation({
    mutationFn: async () =>
      (
        await apiRequest("PUT", `/api/admin/jurisdictions/${profile.code}`, {
          enabled: enabled === "yes",
          counselReference: counsel,
          counselSignedAt: signedAt || null,
          reason,
        })
      ).json(),
    onSuccess: () => {
      toast({
        title: "Jurisdiction saved",
        description: interpolate(guidanceBody(page, "jurisdiction.admin.toast.profile_saved"), {
          name: profile.displayName,
          state: enabled === "yes" ? "enabled" : "not enabled",
        }),
      });
      setReason("");
      queryClient.invalidateQueries({ queryKey: ["/api/admin/jurisdictions"] });
      queryClient.invalidateQueries({ queryKey: [`/api/admin/jurisdictions/${profile.code}/history`] });
    },
    onError: (err: Error) =>
      toast({ title: guidanceBody(page, "jurisdiction.admin.toast.nothing_changed"), description: err.message, variant: "destructive" }),
  });

  return (
    <Card data-testid="card-jurisdiction-editor">
      <CardHeader>
        <CardTitle>{profile.displayName}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {!profile.enabled ? (
          <div className="rounded-md border p-3 text-sm" data-testid="text-jurisdiction-refusal-preview">
            <p className="font-medium">
              <GuidanceText k="jurisdiction.admin.refusal_heading" />
            </p>
            <p className="text-muted-foreground">
              <GuidanceText k="jurisdiction.refusal.not_enabled" />
            </p>
          </div>
        ) : null}
        <OperationalNotice profile={profile} full />
        <div className="grid gap-4 md:grid-cols-3">
          <div>
            <Label htmlFor="jur-enabled">Managed vehicles</Label>
            <Select value={enabled} onValueChange={setEnabled}>
              <SelectTrigger id="jur-enabled" data-testid="select-jurisdiction-enabled">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="yes">Enabled</SelectItem>
                <SelectItem value="no">Not enabled</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label htmlFor="jur-counsel">Counsel reference</Label>
            <Input id="jur-counsel" data-testid="input-jurisdiction-counsel" value={counsel} onChange={(e) => setCounsel(e.target.value)} />
          </div>
          <div>
            <Label htmlFor="jur-signed">Counsel signed on</Label>
            <Input id="jur-signed" type="date" data-testid="input-jurisdiction-signed" value={signedAt} onChange={(e) => setSignedAt(e.target.value)} />
          </div>
        </div>
        <div>
          <Label htmlFor="jur-reason">Reason for this change</Label>
          <Textarea id="jur-reason" data-testid="input-jurisdiction-reason" value={reason} onChange={(e) => setReason(e.target.value)} />
        </div>
        <p className="text-sm text-muted-foreground" data-testid="text-jurisdiction-adapter">
          {profile.adapterKey ? (
            <GuidanceText k="jurisdiction.admin.adapter_line" vars={{ adapter: profile.adapterKey }} />
          ) : (
            <GuidanceText k="jurisdiction.admin.adapter_none" />
          )}
        </p>
        <Button data-testid="button-jurisdiction-save" disabled={reason.trim() === "" || save.isPending} onClick={() => save.mutate()}>
          Save
        </Button>
      </CardContent>
    </Card>
  );
}

function PacksPanel({ profile, toast, page }: { profile: Profile; toast: Toast; page: Page }) {
  const url = `/api/admin/jurisdictions/${profile.code}/packs`;
  const packsQ = useQuery<PacksPayload>({ queryKey: [url] });
  const optionsUrl = `/api/admin/jurisdictions/pack-options?jurisdiction=${encodeURIComponent(profile.code)}`;
  const optionsQ = useQuery<PackOptionsPayload>({ queryKey: [optionsUrl] });
  const options = optionsQ.data ?? null;
  const forms = packsQ.data?.legalForms ?? null;
  const [editing, setEditing] = useState<Pack | null>(null);
  const [legalForm, setLegalForm] = useState("");
  const [components, setComponents] = useState<PackComponentsValue>(emptyComponents());
  const [counsel, setCounsel] = useState("");
  const [signedAt, setSignedAt] = useState("");
  const [reason, setReason] = useState("");
  const [missing, setMissing] = useState<{ packId: string; parts: string[] } | null>(null);
  const [actionReason, setActionReason] = useState<Record<string, string>>({});

  const required = useMemo(() => {
    const form = editing?.legalForm ?? legalForm;
    if (!packsQ.data || !form) return null;
    return packsQ.data.requiredByForm[form] ?? packsQ.data.defaultRequired;
  }, [packsQ.data, editing, legalForm]);

  const refresh = () => queryClient.invalidateQueries({ queryKey: [url] });
  const resetForm = () => {
    setEditing(null);
    setLegalForm("");
    setComponents(emptyComponents());
    setCounsel("");
    setSignedAt("");
    setReason("");
  };
  const fail = (err: Error) =>
    toast({ title: guidanceBody(page, "jurisdiction.admin.toast.nothing_changed"), description: err.message, variant: "destructive" });

  const saveDraft = useMutation({
    mutationFn: async () => {
      const body = { components: componentsBody(components, options), counselReference: counsel, counselSignedAt: signedAt || null, reason };
      return editing
        ? (await apiRequest("PUT", `/api/admin/jurisdiction-packs/${editing.id}`, body)).json()
        : (await apiRequest("POST", url, { ...body, legalForm })).json();
    },
    onSuccess: () => {
      toast({ title: editing ? "Draft saved" : "Draft created" });
      resetForm();
      refresh();
    },
    onError: fail,
  });

  const act = useMutation({
    mutationFn: async ({ pack, action }: { pack: Pack; action: "approve" | "retire" }) =>
      (await apiRequest("POST", `/api/admin/jurisdiction-packs/${pack.id}/${action}`, { reason: actionReason[pack.id] ?? "" })).json(),
    onSuccess: (_body, { pack, action }) => {
      toast({ title: action === "approve" ? "Pack approved" : "Pack retired", description: `${pack.legalForm}, version ${pack.version}` });
      setMissing(null);
      setActionReason((r) => ({ ...r, [pack.id]: "" }));
      refresh();
    },
    onError: (err: Error, { pack }) => {
      const payload = err instanceof ApiError ? (err.payload as { missing?: unknown } | null) : null;
      if (err instanceof ApiError && err.code === "JURISDICTION_PACK_INCOMPLETE" && Array.isArray(payload?.missing)) {
        setMissing({ packId: pack.id, parts: payload!.missing as string[] });
        return;
      }
      fail(err);
    },
  });

  const startEdit = (p: Pack) => {
    setEditing(p);
    setComponents(componentsFromStored(p.components));
    setCounsel(p.counselReference ?? "");
    setSignedAt(p.counselSignedAt ? p.counselSignedAt.slice(0, 10) : "");
    setReason("");
  };

  return (
    <Card data-testid="card-jurisdiction-packs">
      <CardHeader>
        <CardTitle>Packs for {profile.displayName}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <p className="text-sm text-muted-foreground" data-testid="text-jurisdiction-pack-what">
          <GuidanceText k="jurisdiction.pack.what" />
        </p>
        <div className="rounded-md border p-3 text-sm" data-testid="text-jurisdiction-pack-refusal-preview">
          <p className="font-medium">
            <GuidanceText k="jurisdiction.admin.pack_refusal_heading" />
          </p>
          <p className="text-muted-foreground">
            <GuidanceText k="jurisdiction.refusal.pack_not_approved" />
          </p>
        </div>
        {packsQ.isError ? (
          <p className="text-sm" data-testid="text-jurisdiction-packs-error">
            <GuidanceText k="jurisdiction.admin.packs_error" />
          </p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Legal form</TableHead>
                <TableHead>Version</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Still needed</TableHead>
                <TableHead>Counsel reference</TableHead>
                <TableHead>Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(packsQ.data?.packs ?? []).map((p) => (
                <TableRow key={p.id} data-testid={`row-jurisdiction-pack-${p.id}`}>
                  <TableCell className="font-medium">{p.legalForm}</TableCell>
                  <TableCell>{p.version}</TableCell>
                  <TableCell>
                    <Badge variant={p.status === "approved" ? "default" : "outline"}>{STATUS_LABEL[p.status]}</Badge>
                    {p.status === "retired" && p.retireReason ? <p className="text-xs text-muted-foreground">{p.retireReason}</p> : null}
                  </TableCell>
                  <TableCell className="text-sm">
                    {p.status === "draft" ? (p.completeness.complete ? "Nothing" : partNames(p.completeness.missing)) : ""}
                    {missing?.packId === p.id ? (
                      <p className="text-destructive" data-testid={`text-jurisdiction-pack-incomplete-${p.id}`}>
                        <GuidanceText k="jurisdiction.pack.incomplete" vars={{ missing: partNames(missing.parts) }} />
                      </p>
                    ) : null}
                  </TableCell>
                  <TableCell className="text-sm">{p.counselReference ?? "None"}</TableCell>
                  <TableCell className="space-y-2">
                    {p.status !== "retired" ? (
                      <>
                        <Input
                          placeholder="Reason"
                          aria-label={`Reason for ${p.legalForm} version ${p.version}`}
                          data-testid={`input-jurisdiction-pack-reason-${p.id}`}
                          value={actionReason[p.id] ?? ""}
                          onChange={(e) => setActionReason((r) => ({ ...r, [p.id]: e.target.value }))}
                        />
                        <div className="flex gap-2">
                          {p.status === "draft" ? (
                            <>
                              <Button size="sm" variant="outline" data-testid={`button-jurisdiction-pack-edit-${p.id}`} onClick={() => startEdit(p)}>
                                Edit
                              </Button>
                              <Button
                                size="sm"
                                data-testid={`button-jurisdiction-pack-approve-${p.id}`}
                                disabled={!(actionReason[p.id] ?? "").trim() || act.isPending}
                                onClick={() => act.mutate({ pack: p, action: "approve" })}
                              >
                                Approve
                              </Button>
                            </>
                          ) : null}
                          <Button
                            size="sm"
                            variant="outline"
                            data-testid={`button-jurisdiction-pack-retire-${p.id}`}
                            disabled={!(actionReason[p.id] ?? "").trim() || act.isPending}
                            onClick={() => act.mutate({ pack: p, action: "retire" })}
                          >
                            Retire
                          </Button>
                        </div>
                      </>
                    ) : (
                      <span className="text-sm text-muted-foreground">Retired {when(p.retiredAt)}</span>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}

        <div className="space-y-3 rounded-md border p-3" data-testid="form-jurisdiction-pack">
          <p className="font-medium">
            {editing ? `Edit the draft for ${editing.legalForm}, version ${editing.version}` : "Start a new draft pack"}
          </p>
          {!editing ? (
            <div>
              <Label htmlFor="pack-form">Legal form</Label>
              {forms ? (
                <Select value={legalForm} onValueChange={setLegalForm}>
                  <SelectTrigger id="pack-form" data-testid="select-jurisdiction-pack-form">
                    <SelectValue placeholder="Choose a legal form" />
                  </SelectTrigger>
                  <SelectContent>
                    {forms.map((f) => (
                      <SelectItem key={f} value={f}>
                        {f}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : (
                <Input
                  id="pack-form"
                  data-testid="input-jurisdiction-pack-form"
                  maxLength={80}
                  value={legalForm}
                  onChange={(e) => setLegalForm(e.target.value)}
                />
              )}
            </div>
          ) : null}
          {required ? (
            <p className="text-sm text-muted-foreground" data-testid="text-jurisdiction-pack-required">
              <GuidanceText k="jurisdiction.admin.pack_required_line" vars={{ parts: partNames(required) }} />
            </p>
          ) : null}
          <PackComponentsForm
            value={components}
            onChange={setComponents}
            options={options}
            optionsError={optionsQ.isError}
            required={required}
            stored={editing ? editing.components : null}
          />
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <Label htmlFor="pack-counsel">Counsel reference</Label>
              <Input id="pack-counsel" data-testid="input-jurisdiction-pack-counsel" value={counsel} onChange={(e) => setCounsel(e.target.value)} />
            </div>
            <div>
              <Label htmlFor="pack-signed">Counsel signed on</Label>
              <Input id="pack-signed" type="date" data-testid="input-jurisdiction-pack-signed" value={signedAt} onChange={(e) => setSignedAt(e.target.value)} />
            </div>
          </div>
          <div>
            <Label htmlFor="pack-reason">Reason for this change</Label>
            <Textarea id="pack-reason" data-testid="input-jurisdiction-pack-draft-reason" value={reason} onChange={(e) => setReason(e.target.value)} />
          </div>
          <div className="flex gap-2">
            <Button
              data-testid="button-jurisdiction-pack-save"
              disabled={reason.trim() === "" || (!editing && legalForm.trim() === "") || saveDraft.isPending}
              onClick={() => saveDraft.mutate()}
            >
              {editing ? "Save draft" : "Create draft"}
            </Button>
            {editing ? (
              <Button variant="outline" data-testid="button-jurisdiction-pack-cancel" onClick={resetForm}>
                Cancel
              </Button>
            ) : null}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function ProfileHistory({ code }: { code: string }) {
  const historyQ = useQuery<{ ok: boolean; history: HistoryEntry[] }>({ queryKey: [`/api/admin/jurisdictions/${code}/history`] });
  return (
    <Card data-testid="card-jurisdiction-history">
      <CardHeader>
        <CardTitle>History</CardTitle>
      </CardHeader>
      <CardContent>
        {historyQ.isError ? (
          <p className="text-sm" data-testid="text-jurisdiction-history-error">
            <GuidanceText k="jurisdiction.admin.history_error" />
          </p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>When</TableHead>
                <TableHead>Who</TableHead>
                <TableHead>Managed vehicles</TableHead>
                <TableHead>Counsel reference</TableHead>
                <TableHead>Reason</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(historyQ.data?.history ?? []).map((h) => (
                <TableRow key={h.id}>
                  <TableCell className="text-sm">{when(h.changedAt)}</TableCell>
                  <TableCell className="text-sm">{h.changedBy}</TableCell>
                  <TableCell className="text-sm">{h.image.enabled === 1 ? "Enabled" : "Not enabled"}</TableCell>
                  <TableCell className="text-sm">{h.image.counsel_reference ?? "None"}</TableCell>
                  <TableCell className="text-sm">{h.changeReason}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}

/**
 * MSPV Wave 1 · W1-07 · /admin/attestations
 *
 * The attestation catalogue: every version of every attestation type, the
 * action to approve a draft with the counsel reference that approved its
 * wording, the action to retire a version, and a form to write a draft (a new
 * key or the next version of an existing one). Drives
 * server/lib/attestations/adminRoutes.ts.
 */
import { useState } from "react";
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
import { guidanceBody, useGuidance } from "@/lib/guidance";
import { useToast } from "@/hooks/use-toast";

interface Category {
  key: string;
  label: string;
  f9_required?: true;
}

interface AttestationType {
  key: string;
  version: number;
  jurisdictionCode: string;
  regimeCode: string;
  investorKind: "individual" | "entity" | "any";
  title: string;
  body: string;
  bodySha256: string;
  criteria: { channel: string; categories: Category[] } & Record<string, unknown>;
  validityDays: number | null;
  status: "draft" | "approved" | "retired";
  counselReference: string | null;
  approvedAt: string | null;
  approvedBy: string | null;
  retiredAt: string | null;
  retiredBy: string | null;
  createdAt: string;
  createdBy: string;
}

const LIST_URL = "/api/admin/attestation-types";
const STATUS_LABEL: Record<AttestationType["status"], string> = { draft: "Draft", approved: "Approved", retired: "Retired" };
const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString() : "Not on record");
const idOf = (t: AttestationType) => `${t.key}-${t.version}`;

type Toast = ReturnType<typeof useToast>["toast"];

/** The refusal's guidance sentence, sent by the server with every refusal. */
function refusalText(err: Error): { title: string; description: string } {
  const payload = err instanceof ApiError ? (err.payload as { guidance?: unknown } | null) : null;
  return { title: err.message, description: typeof payload?.guidance === "string" ? payload.guidance : "" };
}

/** "key | label" or "key | label | f9" per line. */
function parseCategories(text: string): Category[] {
  return text
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.length > 0)
    .map((l) => {
      const [key, label, flag] = l.split("|").map((p) => p.trim());
      return flag === "f9" ? { key, label: label ?? "", f9_required: true } : { key, label: label ?? "" };
    });
}

function formatCategories(cs: Category[]): string {
  return cs.map((c) => `${c.key} | ${c.label}${c.f9_required ? " | f9" : ""}`).join("\n");
}

export default function AdminAttestationCatalogue() {
  const { toast } = useToast();
  const guide = useGuidance([
    "attestation.admin.page.description",
    "attestation.admin.approve_rule",
    "attestation.admin.load_failed",
    "attestation.admin.new_version_rule",
  ]);
  const listQ = useQuery<{ ok: boolean; types: AttestationType[] }>({ queryKey: [LIST_URL] });
  const types = listQ.data?.types ?? [];
  const [open, setOpen] = useState<string | null>(null);
  const [template, setTemplate] = useState<AttestationType | null>(null);
  const current = types.find((t) => idOf(t) === open) ?? null;

  return (
    <>
      <PageHeader title="Attestations" description={guidanceBody(guide, "attestation.admin.page.description")} />
      <PageBody className="space-y-6">
        <Card data-testid="card-attestation-list">
          <CardHeader>
            <CardTitle>Catalogue</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="text-sm text-muted-foreground" data-testid="text-attestation-approve-rule">
              {guidanceBody(guide, "attestation.admin.approve_rule")}
            </p>
            {listQ.isError ? (
              <p className="text-sm" data-testid="text-attestation-list-error">
                {guidanceBody(guide, "attestation.admin.load_failed")}
              </p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Key</TableHead>
                    <TableHead>Version</TableHead>
                    <TableHead>Jurisdiction</TableHead>
                    <TableHead>Regime</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Counsel reference</TableHead>
                    <TableHead />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {types.map((t) => (
                    <TableRow key={idOf(t)} data-testid={`row-attestation-${idOf(t)}`}>
                      <TableCell className="font-medium">{t.key}</TableCell>
                      <TableCell>{t.version}</TableCell>
                      <TableCell>{t.jurisdictionCode}</TableCell>
                      <TableCell className="text-sm">{t.regimeCode}</TableCell>
                      <TableCell>
                        <Badge variant={t.status === "approved" ? "default" : "outline"} data-testid={`badge-attestation-${idOf(t)}`}>
                          {STATUS_LABEL[t.status]}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-sm">
                        {/* v26.94.0 (B14) — "pre-existing" is a marker, not a counsel reference: say what it means. */}
                        {t.counselReference === "pre-existing" ? "None recorded (wording predates this catalogue)" : t.counselReference ?? "None"}
                      </TableCell>
                      <TableCell>
                        <Button size="sm" variant={open === idOf(t) ? "default" : "outline"} data-testid={`button-attestation-open-${idOf(t)}`} onClick={() => setOpen(idOf(t))}>
                          Open
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>

        {current ? <TypePanel key={idOf(current)} t={current} toast={toast} onNewVersion={() => setTemplate(current)} /> : null}
        <NewDraft key={template ? `new-${idOf(template)}` : "new-blank"} template={template} rule={guidanceBody(guide, "attestation.admin.new_version_rule")} toast={toast} />
      </PageBody>
    </>
  );
}

function TypePanel({ t, toast, onNewVersion }: { t: AttestationType; toast: Toast; onNewVersion: () => void }) {
  const [counsel, setCounsel] = useState("");
  const [reason, setReason] = useState("");
  const act = useMutation({
    mutationFn: async (action: "approve" | "retire") =>
      (
        await apiRequest("POST", `${LIST_URL}/${encodeURIComponent(t.key)}/${t.version}/${action}`, action === "approve" ? { counselReference: counsel } : { reason })
      ).json(),
    onSuccess: (_b, action) => {
      toast({ title: action === "approve" ? "Version approved" : "Version retired", description: `${t.key}, version ${t.version}` });
      setReason("");
      queryClient.invalidateQueries({ queryKey: [LIST_URL] });
    },
    onError: (err: Error) => toast({ ...refusalText(err), variant: "destructive" }),
  });

  return (
    <Card data-testid="card-attestation-version">
      <CardHeader>
        <CardTitle>
          {t.title} ({t.key}, version {t.version})
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="whitespace-pre-wrap rounded-md border p-3 text-sm" data-testid="text-attestation-body">
          {t.body}
        </div>
        {t.criteria.categories.length > 0 ? (
          <ul className="list-disc space-y-1 pl-5 text-sm" data-testid="list-attestation-categories">
            {t.criteria.categories.map((c) => (
              <li key={c.key}>
                {c.label}
                {c.f9_required ? " (Form 45-106F9)" : ""}
              </li>
            ))}
          </ul>
        ) : null}
        <dl className="grid gap-1 text-sm md:grid-cols-2">
          <dt className="text-muted-foreground">Text fingerprint (SHA-256)</dt>
          <dd className="break-all font-mono text-xs">{t.bodySha256}</dd>
          <dt className="text-muted-foreground">Recorded through</dt>
          <dd>{t.criteria.channel}</dd>
          <dt className="text-muted-foreground">Investor kind</dt>
          <dd>{t.investorKind}</dd>
          <dt className="text-muted-foreground">Validity</dt>
          <dd>{t.validityDays === null ? "No expiry" : `${t.validityDays} days`}</dd>
          <dt className="text-muted-foreground">Written</dt>
          <dd>
            {when(t.createdAt)} by {t.createdBy}
          </dd>
          {t.approvedAt ? (
            <>
              <dt className="text-muted-foreground">Approved</dt>
              <dd>
                {when(t.approvedAt)} by {t.approvedBy}
              </dd>
            </>
          ) : null}
          {t.retiredAt ? (
            <>
              <dt className="text-muted-foreground">Retired</dt>
              <dd>
                {when(t.retiredAt)} by {t.retiredBy}
              </dd>
            </>
          ) : null}
        </dl>
        {t.status === "draft" ? (
          <div className="flex items-end gap-2">
            <div className="flex-1">
              <Label htmlFor="att-counsel">Counsel reference</Label>
              <Input id="att-counsel" data-testid="input-attestation-counsel" value={counsel} onChange={(e) => setCounsel(e.target.value)} />
            </div>
            <Button data-testid="button-attestation-approve" disabled={!counsel.trim() || act.isPending} onClick={() => act.mutate("approve")}>
              Approve
            </Button>
          </div>
        ) : null}
        {t.status !== "retired" ? (
          <div className="flex items-end gap-2">
            <div className="flex-1">
              <Label htmlFor="att-reason">Reason for retiring</Label>
              <Input id="att-reason" data-testid="input-attestation-reason" value={reason} onChange={(e) => setReason(e.target.value)} />
            </div>
            <Button variant="outline" data-testid="button-attestation-retire" disabled={!reason.trim() || act.isPending} onClick={() => act.mutate("retire")}>
              Retire
            </Button>
          </div>
        ) : null}
        {t.key !== "accred_declaration" ? (
          <Button variant="outline" data-testid="button-attestation-new-version" onClick={onNewVersion}>
            Write the next version
          </Button>
        ) : null}
      </CardContent>
    </Card>
  );
}

function NewDraft({ template, rule, toast }: { template: AttestationType | null; rule: string; toast: Toast }) {
  const [key, setKey] = useState(template?.key ?? "");
  const [jurisdictionCode, setJurisdictionCode] = useState(template?.jurisdictionCode ?? "");
  const [regimeCode, setRegimeCode] = useState(template?.regimeCode ?? "");
  const [investorKind, setInvestorKind] = useState<string>(template?.investorKind ?? "any");
  const [channel, setChannel] = useState<string>(template?.criteria.channel === "server" ? "server" : "investor");
  const [title, setTitle] = useState(template?.title ?? "");
  const [body, setBody] = useState(template?.body ?? "");
  const [categories, setCategories] = useState(template ? formatCategories(template.criteria.categories) : "");
  const [validityDays, setValidityDays] = useState(template?.validityDays ? String(template.validityDays) : "");
  const create = useMutation({
    mutationFn: async () => {
      const kept = template ? Object.fromEntries(Object.entries(template.criteria).filter(([k]) => k !== "channel" && k !== "categories")) : {};
      return (
        await apiRequest("POST", LIST_URL, {
          key,
          jurisdictionCode,
          regimeCode,
          investorKind,
          title,
          body,
          criteria: { ...kept, channel, categories: parseCategories(categories) },
          validityDays: validityDays.trim() ? Number(validityDays) : null,
        })
      ).json();
    },
    onSuccess: () => {
      toast({ title: "Draft written", description: key });
      queryClient.invalidateQueries({ queryKey: [LIST_URL] });
    },
    onError: (err: Error) => toast({ ...refusalText(err), variant: "destructive" }),
  });

  return (
    <Card data-testid="card-attestation-new">
      <CardHeader>
        <CardTitle>New draft</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <p className="text-sm text-muted-foreground" data-testid="text-attestation-new-rule">
          {rule}
        </p>
        <div className="grid gap-4 md:grid-cols-3">
          <div>
            <Label htmlFor="att-key">Key</Label>
            <Input id="att-key" data-testid="input-attestation-key" value={key} onChange={(e) => setKey(e.target.value)} />
          </div>
          <div>
            <Label htmlFor="att-jurisdiction">Jurisdiction (country code or any)</Label>
            <Input id="att-jurisdiction" data-testid="input-attestation-jurisdiction" value={jurisdictionCode} onChange={(e) => setJurisdictionCode(e.target.value)} />
          </div>
          <div>
            <Label htmlFor="att-regime">Regime</Label>
            <Input id="att-regime" data-testid="input-attestation-regime" value={regimeCode} onChange={(e) => setRegimeCode(e.target.value)} />
          </div>
          <div>
            <Label htmlFor="att-kind">Investor kind</Label>
            <Select value={investorKind} onValueChange={setInvestorKind}>
              <SelectTrigger id="att-kind" data-testid="select-attestation-kind">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="any">Any</SelectItem>
                <SelectItem value="individual">Individual</SelectItem>
                <SelectItem value="entity">Entity</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label htmlFor="att-channel">Recorded through</Label>
            <Select value={channel} onValueChange={setChannel}>
              <SelectTrigger id="att-channel" data-testid="select-attestation-channel">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="investor">Investor screen</SelectItem>
                <SelectItem value="server">Platform process</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label htmlFor="att-validity">Validity in days (blank for none)</Label>
            <Input id="att-validity" data-testid="input-attestation-validity" value={validityDays} onChange={(e) => setValidityDays(e.target.value)} />
          </div>
        </div>
        <div>
          <Label htmlFor="att-title">Title</Label>
          <Input id="att-title" data-testid="input-attestation-title" value={title} onChange={(e) => setTitle(e.target.value)} />
        </div>
        <div>
          <Label htmlFor="att-body">Text</Label>
          <Textarea id="att-body" rows={8} data-testid="input-attestation-body" value={body} onChange={(e) => setBody(e.target.value)} />
        </div>
        <div>
          <Label htmlFor="att-categories">Categories</Label>
          <Textarea id="att-categories" rows={6} data-testid="input-attestation-categories" value={categories} onChange={(e) => setCategories(e.target.value)} />
        </div>
        <Button
          data-testid="button-attestation-create"
          disabled={!key.trim() || !jurisdictionCode.trim() || !regimeCode.trim() || !title.trim() || !body.trim() || create.isPending}
          onClick={() => create.mutate()}
        >
          Write draft
        </Button>
      </CardContent>
    </Card>
  );
}

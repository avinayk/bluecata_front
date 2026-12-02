/**
 * MSPV Wave 0 · W0-10 · /admin/disclosures
 *
 * The counsel-approved disclosure texts: every version of every disclosure,
 * a form to write a new draft, and the actions to make a draft active (with
 * the counsel reference that approved its wording) or to retire a version.
 * Drives server/disclosureRoutes.ts. The jurisdiction choices are the
 * jurisdiction profiles the server holds (/api/admin/jurisdictions).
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
import { apiRequest, queryClient } from "@/lib/queryClient";
import { guidanceBody, useGuidance } from "@/lib/guidance";
import { ADMIN_WAVE_D_SEED } from "@/lib/adminCopy.waveD.generated";
import { useToast } from "@/hooks/use-toast";

interface DisclosureVersion {
  id: string;
  disclosureKey: string;
  version: string;
  language: string;
  jurisdictionCode: string | null;
  body: string;
  bodySha256: string;
  status: "draft" | "active" | "retired";
  counselReference: string | null;
  counselSignedAt: string | null;
  activatedAt: string | null;
  activatedBy: string | null;
  activationReason: string | null;
  retiredAt: string | null;
  retiredBy: string | null;
  retireReason: string | null;
  createdAt: string;
  createdBy: string;
}

interface ProfileOption {
  code: string;
  displayName: string;
}

const LIST_URL = "/api/admin/disclosures";
/** The Select needs a non-empty value for the every-jurisdiction choice. */
const EVERY = "__every__";
const STATUS_LABEL: Record<DisclosureVersion["status"], string> = { draft: "Draft", active: "Active", retired: "Retired" };
const when = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleString() : "Not on record");

export default function AdminDisclosures() {
  const { toast } = useToast();
  /* the explanatory paragraphs are admin guidance records, read in one request */
  const guide = useGuidance(["admin.disclosures.page.description", "disclosure.admin.activate_rule"]);
  const listQ = useQuery<{ ok: boolean; versions: DisclosureVersion[] }>({ queryKey: [LIST_URL] });
  const profilesQ = useQuery<{ ok: boolean; profiles: ProfileOption[] }>({ queryKey: ["/api/admin/jurisdictions"] });
  const profiles = profilesQ.data?.profiles ?? [];
  const scopeName = (code: string | null) =>
    code === null ? "Every jurisdiction" : (profiles.find((p) => p.code === code)?.displayName ?? code);
  const [open, setOpen] = useState<string | null>(null);
  const versions = listQ.data?.versions ?? [];
  const current = versions.find((v) => v.id === open) ?? null;

  return (
    <>
      <PageHeader title="Disclosures" description={guidanceBody(guide, "admin.disclosures.page.description", ADMIN_WAVE_D_SEED["admin.disclosures.page.description"].body)} />
      <PageBody className="space-y-6">
        <Card data-testid="card-disclosure-list">
          <CardHeader>
            <CardTitle>Versions</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="text-sm text-muted-foreground" data-testid="text-disclosure-activate-rule">
              {guidanceBody(guide, "disclosure.admin.activate_rule")}
            </p>
            {listQ.isError ? (
              <p className="text-sm" data-testid="text-disclosure-list-error">
                The disclosures could not be read. Reload the page to try again.
              </p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Disclosure</TableHead>
                    <TableHead>Version</TableHead>
                    <TableHead>Language</TableHead>
                    <TableHead>Jurisdiction</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Counsel reference</TableHead>
                    <TableHead />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {versions.map((v) => (
                    <TableRow key={v.id} data-testid={`row-disclosure-${v.id}`}>
                      <TableCell className="font-medium">{v.disclosureKey}</TableCell>
                      <TableCell>{v.version}</TableCell>
                      <TableCell>{v.language}</TableCell>
                      <TableCell>{scopeName(v.jurisdictionCode)}</TableCell>
                      <TableCell>
                        <Badge variant={v.status === "active" ? "default" : "outline"} data-testid={`badge-disclosure-${v.id}`}>
                          {STATUS_LABEL[v.status]}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-sm">{v.counselReference ?? "None"}</TableCell>
                      <TableCell>
                        <Button
                          size="sm"
                          variant={open === v.id ? "default" : "outline"}
                          data-testid={`button-disclosure-open-${v.id}`}
                          onClick={() => setOpen(v.id)}
                        >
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

        {current ? <VersionPanel key={current.id} v={current} scope={scopeName(current.jurisdictionCode)} toast={toast} /> : null}
        <NewDraft profiles={profiles} toast={toast} />
      </PageBody>
    </>
  );
}

type Toast = ReturnType<typeof useToast>["toast"];

function VersionPanel({ v, scope, toast }: { v: DisclosureVersion; scope: string; toast: Toast }) {
  const [counsel, setCounsel] = useState("");
  const [signedAt, setSignedAt] = useState("");
  const [reason, setReason] = useState("");
  const act = useMutation({
    mutationFn: async (action: "activate" | "retire") =>
      (
        await apiRequest(
          "POST",
          `/api/admin/disclosures/${v.id}/${action}`,
          action === "activate" ? { reason, counselReference: counsel, counselSignedAt: signedAt || null } : { reason },
        )
      ).json(),
    onSuccess: (_b, action) => {
      toast({ title: action === "activate" ? "Version made active" : "Version retired", description: `${v.disclosureKey}, version ${v.version}` });
      setReason("");
      queryClient.invalidateQueries({ queryKey: [LIST_URL] });
    },
    onError: (err: Error) => toast({ title: "Nothing was changed", description: err.message, variant: "destructive" }),
  });

  return (
    <Card data-testid="card-disclosure-version">
      <CardHeader>
        <CardTitle>
          {v.disclosureKey}, version {v.version} ({v.language}, {scope})
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="whitespace-pre-wrap rounded-md border p-3 text-sm" data-testid="text-disclosure-body">
          {v.body}
        </div>
        <dl className="grid gap-1 text-sm md:grid-cols-2">
          <dt className="text-muted-foreground">Text fingerprint (SHA-256)</dt>
          <dd className="break-all font-mono text-xs">{v.bodySha256}</dd>
          <dt className="text-muted-foreground">Written</dt>
          <dd>
            {when(v.createdAt)} by {v.createdBy}
          </dd>
          {v.activatedAt ? (
            <>
              <dt className="text-muted-foreground">Made active</dt>
              <dd>
                {when(v.activatedAt)} by {v.activatedBy}: {v.activationReason}
                {v.counselSignedAt ? ` (counsel signed ${v.counselSignedAt.slice(0, 10)})` : ""}
              </dd>
            </>
          ) : null}
          {v.retiredAt ? (
            <>
              <dt className="text-muted-foreground">Retired</dt>
              <dd>
                {when(v.retiredAt)} by {v.retiredBy}: {v.retireReason}
              </dd>
            </>
          ) : null}
        </dl>
        {v.status !== "retired" ? (
          <div className="space-y-3">
            {v.status === "draft" ? (
              <div className="grid gap-4 md:grid-cols-2">
                <div>
                  <Label htmlFor="disc-counsel">Counsel reference</Label>
                  <Input id="disc-counsel" data-testid="input-disclosure-counsel" value={counsel} onChange={(e) => setCounsel(e.target.value)} />
                </div>
                <div>
                  <Label htmlFor="disc-signed">Counsel signed on</Label>
                  <Input id="disc-signed" type="date" data-testid="input-disclosure-signed" value={signedAt} onChange={(e) => setSignedAt(e.target.value)} />
                </div>
              </div>
            ) : null}
            <div>
              <Label htmlFor="disc-reason">Reason for this change</Label>
              <Textarea id="disc-reason" data-testid="input-disclosure-reason" value={reason} onChange={(e) => setReason(e.target.value)} />
            </div>
            <div className="flex gap-2">
              {v.status === "draft" ? (
                <Button
                  data-testid="button-disclosure-activate"
                  disabled={!reason.trim() || !counsel.trim() || act.isPending}
                  onClick={() => act.mutate("activate")}
                >
                  Make active
                </Button>
              ) : null}
              <Button variant="outline" data-testid="button-disclosure-retire" disabled={!reason.trim() || act.isPending} onClick={() => act.mutate("retire")}>
                Retire
              </Button>
            </div>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}

function NewDraft({ profiles, toast }: { profiles: ProfileOption[]; toast: Toast }) {
  const [key, setKey] = useState("");
  const [version, setVersion] = useState("");
  const [language, setLanguage] = useState("en");
  const [jurisdiction, setJurisdiction] = useState(EVERY);
  const [body, setBody] = useState("");
  const create = useMutation({
    mutationFn: async () =>
      (
        await apiRequest("POST", LIST_URL, {
          disclosureKey: key,
          version,
          language,
          jurisdictionCode: jurisdiction === EVERY ? null : jurisdiction,
          body,
        })
      ).json(),
    onSuccess: () => {
      toast({ title: "Draft written", description: `${key}, version ${version}` });
      setVersion("");
      setBody("");
      queryClient.invalidateQueries({ queryKey: [LIST_URL] });
    },
    onError: (err: Error) => toast({ title: "Nothing was written", description: err.message, variant: "destructive" }),
  });

  return (
    <Card data-testid="card-disclosure-new">
      <CardHeader>
        <CardTitle>New draft version</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-4 md:grid-cols-4">
          <div>
            <Label htmlFor="disc-key">Disclosure</Label>
            <Input id="disc-key" data-testid="input-disclosure-key" placeholder="managed_vehicle.responsibilities" value={key} onChange={(e) => setKey(e.target.value)} />
          </div>
          <div>
            <Label htmlFor="disc-version">Version</Label>
            <Input id="disc-version" data-testid="input-disclosure-version" value={version} onChange={(e) => setVersion(e.target.value)} />
          </div>
          <div>
            <Label htmlFor="disc-language">Language</Label>
            <Input id="disc-language" data-testid="input-disclosure-language" value={language} onChange={(e) => setLanguage(e.target.value)} />
          </div>
          <div>
            <Label htmlFor="disc-jurisdiction">Jurisdiction</Label>
            <Select value={jurisdiction} onValueChange={setJurisdiction}>
              <SelectTrigger id="disc-jurisdiction" data-testid="select-disclosure-jurisdiction">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={EVERY}>Every jurisdiction</SelectItem>
                {profiles.map((p) => (
                  <SelectItem key={p.code} value={p.code}>
                    {p.displayName}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
        <div>
          <Label htmlFor="disc-body">Text</Label>
          <Textarea id="disc-body" rows={10} data-testid="input-disclosure-body" value={body} onChange={(e) => setBody(e.target.value)} />
        </div>
        <Button
          data-testid="button-disclosure-create"
          disabled={!key.trim() || !version.trim() || !body.trim() || create.isPending}
          onClick={() => create.mutate()}
        >
          Write draft
        </Button>
      </CardContent>
    </Card>
  );
}

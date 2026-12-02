/**
 * v25.47 APD-031 (HIGH-3) — Admin Collective Settings (real DB-driven form).
 *
 * Reads GET /api/admin/collective-settings and merge-patches via PUT on save.
 * Nothing is hardcoded — the form hydrates from the persisted settings row and
 * writes back through the canonical admin route. Mounted at the canonical
 * /admin/collective/settings; the legacy alias /admin/collective-settings
 * redirects there (W5.2 de-duplication). The backend API path
 * /api/admin/collective-settings is unchanged.
 */
import { useEffect, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Settings2 } from "lucide-react";
import { Link } from "wouter";
import { PageBody, PageHeader } from "@/components/AppShell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";

interface CollectiveSettings {
  applicationsOpen: boolean;
  membershipHeadline: string;
  membershipBlurb: string;
  supportEmail: string;
  internalNote: string;
}

interface SettingsResponse {
  ok: boolean;
  settings: CollectiveSettings;
  /** Collective registration W3 (3.5) — where approval places every member, read from the chapters table. */
  defaultChapter?: { id: string; name: string | null; status: string | null; readable: boolean };
}

export default function CollectiveSettings() {
  const qc = useQueryClient();
  const { toast } = useToast();

  const { data, isLoading, error } = useQuery<SettingsResponse>({
    queryKey: ["/api/admin/collective-settings"],
    queryFn: async () => (await apiRequest("GET", "/api/admin/collective-settings")).json(),
    retry: false,
  });

  const [form, setForm] = useState<CollectiveSettings | null>(null);
  useEffect(() => {
    if (data?.settings) setForm(data.settings);
  }, [data]);

  const saveMut = useMutation({
    mutationFn: async (patch: CollectiveSettings): Promise<SettingsResponse> => {
      const resp = await apiRequest("PUT", "/api/admin/collective-settings", patch);
      return resp.json();
    },
    onSuccess: (resp) => {
      /* W3 fold (Reviews A, B, C) — the PUT now answers with `defaultChapter` too; if an older
         server omits it, the fact already on screen is kept rather than replaced by nothing. */
      qc.setQueryData<SettingsResponse>(["/api/admin/collective-settings"], (prev) => ({ ...resp, defaultChapter: resp.defaultChapter ?? prev?.defaultChapter }));
      toast({ title: "Saved", description: "Collective settings updated." });
    },
    onError: (e: Error) =>
      toast({ variant: "destructive", title: "Save failed", description: e.message }),
  });

  return (
    <>
      <PageHeader
        title="Collective Settings"
        description="Admin-tunable configuration for the Collective surface. Saved to the database and reflected on the public membership page."
        breadcrumbs={[{ href: "/admin/dashboard", label: "Admin" }, { label: "Collective Settings" }]}
      />
      <PageBody>
        {/* v26.94.0 (B-WD-8) — the three Collective legal notices are guidance records; this opens them. */}
        <div className="mb-4">
          <Link
            href="/admin/guidance?key=collective.legal."
            className="text-sm font-medium underline"
            data-testid="link-collective-legal-notices"
          >
            Legal notices
          </Link>
        </div>
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Settings2 className="h-5 w-5 text-[#041e41]" /> Collective settings
            </CardTitle>
          </CardHeader>
          <CardContent>
            {isLoading || !form ? (
              <p className="text-sm text-muted-foreground" data-testid="collective-settings-loading">
                Loading settings…
              </p>
            ) : error ? (
              <p className="text-sm text-rose-600" data-testid="collective-settings-error">
                Could not load settings. Please retry.
              </p>
            ) : (
              <form
                data-testid="collective-settings-form"
                className="space-y-6 max-w-xl"
                onSubmit={(ev) => {
                  ev.preventDefault();
                  saveMut.mutate(form);
                }}
              >
                <div className="flex items-center justify-between gap-4">
                  <div>
                    {/* Collective registration W3 (3.5) — this switch gates POST /api/collective/applications,
                        the INVESTOR MEMBERSHIP application (investors and founders applying as individuals).
                        Company applications to present go through /api/founder/collective/applications,
                        which does not read it — so the label says exactly what it controls. */}
                    <Label htmlFor="applicationsOpen">Investor membership applications open</Label>
                    <p className="text-xs text-muted-foreground">
                      Whether individuals (investors, and founders applying personally) can submit a Collective
                      membership application. When off, the application form is withheld and a submit is refused
                      with a plain message; existing applications and memberships are not affected. Company
                      applications to present are not controlled by this switch.
                    </p>
                  </div>
                  <Switch
                    id="applicationsOpen"
                    checked={form.applicationsOpen}
                    onCheckedChange={(v) => setForm({ ...form, applicationsOpen: v })}
                    data-testid="input-applications-open"
                  />
                </div>

                <p className="text-xs text-muted-foreground rounded-md border bg-slate-50 p-3" data-testid="text-default-chapter">
                  {data?.defaultChapter
                    ? data.defaultChapter.readable
                      ? data.defaultChapter.name
                        ? <>New members without an existing active chapter are placed in the default chapter, <strong>{data.defaultChapter.name}</strong>{data.defaultChapter.status && data.defaultChapter.status !== "active" ? ` (status: ${data.defaultChapter.status})` : ""}. Existing active chapter placement is retained. Personal membership is paid at the membership package published for the member's category under Pricing &amp; Payments; approval itself charges nothing.</>
                        : <>New members without an existing active chapter are placed in the default chapter (id {data.defaultChapter.id}), but no chapter row with that id exists — an approval that needs this default chapter cannot complete until its row exists.</>
                      : <>New members without an existing active chapter are placed in the default chapter (id {data.defaultChapter.id}); its name could not be read right now.</>
                    : <>The default chapter could not be determined from this response.</>}
                </p>

                <div className="space-y-2">
                  <Label htmlFor="membershipHeadline">Membership headline</Label>
                  <Input
                    id="membershipHeadline"
                    value={form.membershipHeadline}
                    onChange={(ev) => setForm({ ...form, membershipHeadline: ev.target.value })}
                    data-testid="input-membership-headline"
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="membershipBlurb">Membership blurb</Label>
                  <Textarea
                    id="membershipBlurb"
                    value={form.membershipBlurb}
                    onChange={(ev) => setForm({ ...form, membershipBlurb: ev.target.value })}
                    data-testid="input-membership-blurb"
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="supportEmail">Support email</Label>
                  <Input
                    id="supportEmail"
                    type="email"
                    value={form.supportEmail}
                    onChange={(ev) => setForm({ ...form, supportEmail: ev.target.value })}
                    data-testid="input-support-email"
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="internalNote">Internal note (never shown publicly)</Label>
                  <Textarea
                    id="internalNote"
                    value={form.internalNote}
                    onChange={(ev) => setForm({ ...form, internalNote: ev.target.value })}
                    data-testid="input-internal-note"
                  />
                </div>

                <Button type="submit" disabled={saveMut.isPending} data-testid="save-collective-settings-btn">
                  {saveMut.isPending ? "Saving…" : "Save settings"}
                </Button>
              </form>
            )}
          </CardContent>
        </Card>
      </PageBody>
    </>
  );
}

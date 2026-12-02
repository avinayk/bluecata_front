/* RL2780 · W-G — /admin/release-switches. Lets an administrator change this
 * release's three platform settings without touching the database. Every change
 * needs a reason and is kept in the settings history. */
import { useEffect, useState } from "react";
import { Link } from "wouter";
import { useQuery, useMutation } from "@tanstack/react-query";
import { PageBody, PageHeader } from "@/components/AppShell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { VaultStatusPanel } from "@/components/admin/VaultStatusPanel"; /* MSPV W1-09 fix round: key state, last cutover run, pending count (GET /api/admin/vault/status) */

type SwitchValue = boolean | string | number;
interface SwitchView {
  group: string;
  key: string; label: string; description: string; kind: "boolean" | "enum" | "integer";
  value: SwitchValue; codeDefault: SwitchValue;
  allowed: { values?: Array<boolean | string>; min?: number; max?: number };
  lastChangedAt: string | null;
  impactView?: { href: string; label: string };
}
const QK = ["/api/admin/release-switches"];

function shown(s: SwitchView, v: SwitchValue): string {
  if (s.kind === "boolean") return v ? "On" : "Off";
  if (s.kind === "enum") return v === "enforce" ? "Required" : "Not required";
  return `${v} days`;
}

function SwitchCard({ s }: { s: SwitchView }) {
  const [draft, setDraft] = useState<string>(String(s.value));
  const [reason, setReason] = useState("");
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  // Keep the editor aligned with background server updates while retaining the
  // result message, especially a saved-but-audit-failed warning.
  useEffect(() => { setDraft(String(s.value)); }, [s.value]);
  const save = useMutation({
    mutationFn: async () => {
      const value: SwitchValue = s.kind === "boolean" ? draft === "true" : s.kind === "integer" ? Number(draft) : draft;
      const r = await apiRequest("POST", `/api/admin/release-switches/${s.key}`, { value, reason: reason.trim() });
      return r.json();
    },
    onSuccess: async (result: { auditWarning?: string }) => {
      setReason("");
      setMessage({ ok: !result.auditWarning, text: result.auditWarning || "Saved. The change is in the settings history." });
      await queryClient.invalidateQueries({ queryKey: QK });
    },
    onError: (e: unknown) => setMessage({ ok: false, text: e instanceof Error ? e.message : "The change could not be saved." }),
  });
  const options: Array<{ value: string; label: string }> =
    s.kind === "boolean" ? [{ value: "true", label: "On" }, { value: "false", label: "Off" }]
    : s.kind === "enum" ? [{ value: "enforce", label: "Required" }, { value: "off", label: "Not required" }]
    : [];
  const unchanged = draft === String(s.value);
  const canSave = !unchanged && reason.trim().length > 0 && draft.trim() !== "" && !save.isPending;
  return (
    <Card data-testid={`release-switch-${s.key}`}>
      <CardHeader><CardTitle className="text-base">{s.label}</CardTitle></CardHeader>
      <CardContent className="space-y-3">
        <p className="text-sm text-muted-foreground">{s.description}</p>
        {s.impactView && <Link href={s.impactView.href} className="text-sm text-primary underline" data-testid={`switch-impact-${s.key}`}>{s.impactView.label}</Link>}
        <p className="text-sm">
          Current setting: <strong>{shown(s, s.value)}</strong>
          <span className="text-muted-foreground"> · Standard setting: {shown(s, s.codeDefault)}</span>
        </p>
        <div className="space-y-1">
          <Label htmlFor={`val-${s.key}`}>New setting</Label>
          {s.kind === "integer" ? (
            <Input id={`val-${s.key}`} type="number" inputMode="numeric" min={s.allowed.min} max={s.allowed.max} step={1}
              value={draft} onChange={e => setDraft(e.target.value)} className="max-w-[10rem]" />
          ) : (
            <select id={`val-${s.key}`} value={draft} onChange={e => setDraft(e.target.value)}
              className="block h-9 rounded-md border bg-background px-3 text-sm">
              {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          )}
        </div>
        <div className="space-y-1">
          <Label htmlFor={`why-${s.key}`}>Reason for the change (required)</Label>
          <Input id={`why-${s.key}`} value={reason} maxLength={300} onChange={e => setReason(e.target.value)} />
        </div>
        <Button disabled={!canSave} onClick={() => { setMessage(null); save.mutate(); }}>Save change</Button>
        {message && <p role="status" className={message.ok ? "text-sm text-emerald-700" : "text-sm text-destructive"}>{message.text}</p>}
      </CardContent>
    </Card>
  );
}

export default function ReleaseSwitches() {
  const q = useQuery<{ switches: SwitchView[] }>({
    queryKey: QK, retry: false,
    queryFn: async () => (await apiRequest("GET", "/api/admin/release-switches")).json(),
  });
  const groups = Array.from(new Set((q.data?.switches ?? []).map(s => s.group)));
  return (
    <>
      <PageHeader title="Release switches" description="Change this release's platform settings. Every change needs a reason and is kept in the settings history." />
      <PageBody>
        <div className="space-y-4 max-w-3xl">
          {q.isLoading && <p className="text-sm text-muted-foreground">Loading…</p>}
          {q.isError && <p className="text-sm text-destructive">The switches could not be loaded. Please retry.</p>}
          {groups.map(group => (
            <section key={group} aria-label={group} className="space-y-4">
              <h2 className="text-lg font-semibold">{group}</h2>
              {q.data?.switches.filter(s => s.group === group).map(s => <SwitchCard key={s.key} s={s} />)}
            </section>
          ))}
          <VaultStatusPanel />
          <Card>
            <CardContent className="pt-6 text-sm">
              The share of a company's referral payment that the platform keeps is set separately:{" "}
              <Link href="/admin/fees" className="text-primary underline" data-testid="link-referral-retained-share">
                Open Pricing &amp; Payments
              </Link>.
            </CardContent>
          </Card>
        </div>
      </PageBody>
    </>
  );
}

/**
 * MSPV Wave 1 · W1-07 · /investor/attestations?spvId=&entityId=
 *
 * The subject is the investor personally unless the URL carries ?entityId=;
 * the entity id is kept on the read and on every signature (the server checks
 * the signatory grant).
 * The statements an investor confirms before investing, in the sets that
 * apply: the country of tax residence and, when a vehicle is named, the
 * vehicle's country (both are shown when they differ). Each statement is the
 * current approved text; signing sends its version and body fingerprint, and a
 * changed text is refused and reloaded. Drives server/lib/attestations/routes.ts.
 * Every explanatory sentence is a guidance record.
 */
import { useState } from "react";
import { Link, useSearch } from "wouter";
import { useMutation, useQuery } from "@tanstack/react-query";
import { PageBody, PageHeader } from "@/components/AppShell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ApiError, apiRequest, queryClient } from "@/lib/queryClient";
import { guidanceBody, interpolate, useGuidance, type GuidanceResult } from "@/lib/guidance";
import CollapseUnavailableRuns from "@/components/guidance/CollapseUnavailableRuns";
import { useToast } from "@/hooks/use-toast";

interface Category {
  key: string;
  label: string;
  f9_required?: true;
}

interface RequiredItem {
  typeKey: string;
  version: number;
  title: string;
  body: string;
  bodySha256: string;
  categories: Category[];
  offeringBasis: string | null;
  evidenceRequired: boolean;
  conditional: boolean;
  applies: boolean;
  state: "not_signed" | "signed" | "signed_earlier_version" | "expired";
  record: { version: number; signedAt: string; selected: string[] } | null;
}

interface RequiredSet {
  jurisdictionCode: string;
  reasons: Array<"residency" | "formation_jurisdiction" | "vehicle">;
  available: boolean;
  items: RequiredItem[];
}

interface RequiredResponse {
  ok: boolean;
  residencyBasis: "tax_residency" | "formation_jurisdiction";
  residencyState: "declared" | "not_declared" | "unavailable";
  residencyCountry: string | null;
  vehicleCountry: string | null;
  dualRegime: boolean;
  sets: RequiredSet[];
}

const BASE_URL = "/api/investor/me/attestations/required";

const STATIC_KEYS = [
  "attestation.screen.intro",
  "attestation.dual_regime.explanation",
  "attestation.residency_unknown",
  "attestation.residency_unavailable",
  "attestation.entity.formation_basis",
  "attestation.entity.formation_missing",
  "attestation.entity.open_record",
  "attestation.set_not_yet_available",
  "attestation.state.not_signed",
  "attestation.state.signed",
  "attestation.state.signed_earlier_version",
  "attestation.state.expired",
  "attestation.f9.applies",
  "attestation.f9.not_applies",
  "attestation.evidence_required",
  "attestation.sign.instruction",
  "attestation.load_failed",
  "attestation.recorded",
] as const;

export default function InvestorAttestations() {
  const search = new URLSearchParams(useSearch());
  const spvId = search.get("spvId");
  const entityId = search.get("entityId") || null;
  const url = subjectUrl(BASE_URL, spvId, entityId);
  const q = useQuery<RequiredResponse>({ queryKey: [url] });
  const typeKeys = (q.data?.sets ?? []).flatMap((s) => s.items.map((i) => i.typeKey));
  const guide = useGuidance([...STATIC_KEYS, ...typeKeys.flatMap((k) => [`attestation.${k}.why`, `attestation.${k}.example`])]);

  return (
    <>
      <PageHeader title="Investor statements" description={guidanceBody(guide, "attestation.screen.intro")} />
      <PageBody className="space-y-6">
        {q.isError ? (
          <p className="text-sm" data-testid="text-attestations-error">
            {guidanceBody(guide, "attestation.load_failed")}
          </p>
        ) : null}
        {q.data?.dualRegime ? (
          <p className="rounded-md border p-3 text-sm" data-testid="text-attestations-dual-regime">
            {guidanceBody(guide, "attestation.dual_regime.explanation")}
          </p>
        ) : null}
        {q.data?.residencyBasis === "formation_jurisdiction" ? (
          <p className="text-sm text-muted-foreground" data-testid="text-attestations-formation-basis">
            {guidanceBody(guide, "attestation.entity.formation_basis")}
          </p>
        ) : null}
        {q.data?.residencyBasis === "formation_jurisdiction" && q.data.residencyState !== "declared" ? (
          <p className="text-sm text-muted-foreground" data-testid="text-attestations-formation-missing">
            {guidanceBody(guide, "attestation.entity.formation_missing")}{" "}
            <Link href="/investor/entities" data-testid="link-attestations-entity-record">
              {guidanceBody(guide, "attestation.entity.open_record")}
            </Link>
          </p>
        ) : null}
        {q.data?.residencyBasis !== "formation_jurisdiction" && q.data?.residencyState === "not_declared" ? (
          <p className="text-sm text-muted-foreground" data-testid="text-attestations-residency-unknown">
            {guidanceBody(guide, "attestation.residency_unknown")}
          </p>
        ) : null}
        {q.data?.residencyBasis !== "formation_jurisdiction" && q.data?.residencyState === "unavailable" ? (
          <p className="text-sm text-muted-foreground" data-testid="text-attestations-residency-unavailable">
            {guidanceBody(guide, "attestation.residency_unavailable")}
          </p>
        ) : null}
        {(q.data?.sets ?? []).map((s) => (
          <section key={s.jurisdictionCode} className="space-y-4" data-testid={`section-attestation-set-${s.jurisdictionCode}`}>
            <h2 className="text-lg font-semibold">{s.jurisdictionCode}</h2>
            {!s.available ? (
              <p className="text-sm text-muted-foreground" data-testid={`text-attestation-set-unavailable-${s.jurisdictionCode}`}>
                {interpolate(guidanceBody(guide, "attestation.set_not_yet_available"), { country: s.jurisdictionCode })}
              </p>
            ) : null}
            {s.items.map((i) => (
              <ItemCard key={i.typeKey} item={i} spvId={spvId} entityId={entityId} listUrl={url} guide={guide} />
            ))}
          </section>
        ))}
      </PageBody>
    </>
  );
}

function stateText(guide: GuidanceResult, i: RequiredItem): string {
  const vars: Record<string, string | number> = i.record
    ? { version: i.record.version, date: new Date(i.record.signedAt).toLocaleDateString() }
    : {};
  return interpolate(guidanceBody(guide, `attestation.state.${i.state}`), vars);
}

/** A route with the vehicle and subject kept as query parameters. */
function subjectUrl(base: string, spvId: string | null, entityId: string | null): string {
  const params = new URLSearchParams();
  if (spvId) params.set("spvId", spvId);
  if (entityId) params.set("entityId", entityId);
  const q = params.toString();
  return q ? `${base}?${q}` : base;
}

function ItemCard({ item, spvId, entityId, listUrl, guide }: { item: RequiredItem; spvId: string | null; entityId: string | null; listUrl: string; guide: GuidanceResult }) {
  const { toast } = useToast();
  const [selected, setSelected] = useState<string[]>([]);
  const [name, setName] = useState("");
  const sign = useMutation({
    mutationFn: async () =>
      (
        await apiRequest("POST", subjectUrl("/api/investor/me/attestations", null, entityId), {
          typeKey: item.typeKey,
          version: item.version,
          bodySha256: item.bodySha256,
          selected,
          signedName: name,
          spvId,
        })
      ).json(),
    onSuccess: () => {
      toast({ title: item.title, description: guidanceBody(guide, "attestation.recorded") });
      setSelected([]);
      setName("");
      queryClient.invalidateQueries({ queryKey: [listUrl] });
    },
    onError: (err: Error) => {
      const payload = err instanceof ApiError ? (err.payload as { guidance?: unknown; error?: unknown } | null) : null;
      toast({ title: err.message, description: typeof payload?.guidance === "string" ? payload.guidance : "", variant: "destructive" });
      if (payload?.error === "ATTESTATION_VERSION_STALE") queryClient.invalidateQueries({ queryKey: [listUrl] });
    },
  });
  const needsSignature = item.state !== "signed";
  const toggle = (k: string, on: boolean) => setSelected((cur) => (on ? Array.from(new Set([...cur, k])) : cur.filter((x) => x !== k)));

  return (
    <Card data-testid={`card-attestation-${item.typeKey}`}>
      <CardHeader>
        <CardTitle>{item.title}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <CollapseUnavailableRuns />
        <p className="text-sm text-muted-foreground" data-testid={`text-attestation-why-${item.typeKey}`}>
          {guidanceBody(guide, `attestation.${item.typeKey}.why`)}
        </p>
        <p className="text-sm text-muted-foreground" data-testid={`text-attestation-example-${item.typeKey}`}>
          {guidanceBody(guide, `attestation.${item.typeKey}.example`)}
        </p>
        {item.conditional ? (
          <p className="text-sm" data-testid={`text-attestation-conditional-${item.typeKey}`}>
            {guidanceBody(guide, item.applies ? "attestation.f9.applies" : "attestation.f9.not_applies")}
          </p>
        ) : null}
        {item.evidenceRequired ? (
          <p className="text-sm" data-testid={`text-attestation-evidence-${item.typeKey}`}>
            {guidanceBody(guide, "attestation.evidence_required")}
          </p>
        ) : null}
        <div className="whitespace-pre-wrap rounded-md border p-3 text-sm" data-testid={`text-attestation-body-${item.typeKey}`}>
          {item.body}
        </div>
        <p className="text-sm font-medium" data-testid={`text-attestation-state-${item.typeKey}`}>
          {stateText(guide, item)}
        </p>
        {needsSignature ? (
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">{guidanceBody(guide, "attestation.sign.instruction")}</p>
            {item.categories.map((c) => (
              <div key={c.key} className="flex items-start gap-2">
                <Checkbox
                  id={`cat-${item.typeKey}-${c.key}`}
                  data-testid={`checkbox-attestation-${item.typeKey}-${c.key}`}
                  checked={selected.includes(c.key)}
                  onCheckedChange={(v) => toggle(c.key, v === true)}
                />
                <Label htmlFor={`cat-${item.typeKey}-${c.key}`} className="text-sm font-normal leading-snug">
                  {c.label}
                </Label>
              </div>
            ))}
            <div>
              <Label htmlFor={`name-${item.typeKey}`}>Full legal name</Label>
              <Input id={`name-${item.typeKey}`} data-testid={`input-attestation-name-${item.typeKey}`} value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <Button
              data-testid={`button-attestation-sign-${item.typeKey}`}
              disabled={!name.trim() || (item.categories.length > 0 && selected.length === 0) || sign.isPending}
              onClick={() => sign.mutate()}
            >
              Sign
            </Button>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}

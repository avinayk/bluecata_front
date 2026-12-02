import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ApiError, apiRequest } from "@/lib/queryClient";
import { GUIDANCE_UNAVAILABLE_TEXT, interpolate, useGuidance } from "@/lib/guidance";
import { formatMinor } from "@/lib/currency";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

const BASE = "/api/partner/me/verification-provider";
const P = "verification.provider.selection";
const KEYS = [
  P, `${P}.reason`, `${P}.save`, `${P}.saved`, `${P}.unavailable`, `${P}.cost`, `${P}.cost_missing`,
  `${P}.sandbox`, `${P}.no_providers`, "verification.provider.frozen_on_request",
  "verification.provider.not_selected_by_owner", "verification.provider.not_available_for_partner",
  "verification.provider.not_selected_by_partner",
] as const;

interface Payload {
  selection: { partnerId: string; providerKey: string; version: number } | null;
  providers: Array<{
    key: string; displayName: string; sandbox: boolean; sourceRefs: string[];
    cost: { providerKey: string; unitCostMinor: number; currency: string } | null;
  }>;
}

/** Mounted only for a managing partner. The server independently enforces the role and agreement. */
export function VerificationProviderCard() {
  const g = useGuidance(KEYS);
  const qc = useQueryClient();
  const [selected, setSelected] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [status, setStatus] = useState<{ key: string; alert: boolean } | null>(null);
  const read = (key: string, part: "title" | "body" = "body", vars?: Record<string, string>, fallback?: string) => {
    const record = g.records[key];
    const text = record?.[part] || (record ? GUIDANCE_UNAVAILABLE_TEXT : fallback ?? GUIDANCE_UNAVAILABLE_TEXT);
    return vars ? interpolate(text, vars) : text;
  };
  const state = useQuery<Payload>({
    queryKey: [BASE], retry: false,
    queryFn: async () => (await apiRequest("GET", BASE)).json(),
  });
  /* LD-W4-B24: a payload without a provider list is unavailable, never rendered from guessed fields (a page that
     mounts this card must not lose its other controls to a malformed answer). */
  const payload = state.data && Array.isArray(state.data.providers) ? state.data : null;
  const chosen = selected ?? payload?.selection?.providerKey ?? "";
  const save = useMutation({
    mutationFn: async () => (await apiRequest("PUT", BASE, { providerKey: chosen, reason: reason.trim() })).json() as Promise<Payload>,
    onSuccess: (data) => {
      qc.setQueryData([BASE], data);
      setSelected(null); setReason("");
      setStatus({ key: `${P}.saved`, alert: false });
    },
    onError: (e: unknown) => {
      const key = e instanceof ApiError ? (e.payload as { guidanceKey?: string } | null)?.guidanceKey : undefined;
      setStatus({ key: key && g.records[key] ? key : `${P}.unavailable`, alert: true });
    },
  });
  if (state.isLoading) return null;
  return (
    <Card data-testid="verification-provider-card">
      <CardHeader><CardTitle className="text-base">{read(P, "title", undefined, "Verification provider")}</CardTitle></CardHeader>
      <CardContent className="space-y-3 text-sm">
        <p>{read(P)}</p>
        {state.isError || !payload ? <p role="alert">{read(`${P}.unavailable`)}</p> : <>
          {!payload.selection && <p role="status">{read("verification.provider.not_selected_by_owner")}</p>}
          {payload.selection && !payload.providers.some((p) => p.key === payload.selection!.providerKey) &&
            <p role="alert">{read("verification.provider.not_available_for_partner")}</p>}
          {payload.providers.length === 0 && <p role="status">{read(`${P}.no_providers`)}</p>}
          <fieldset className="space-y-2" disabled={save.isPending || state.isFetching}>
            <legend className="font-medium">{read(P, "title", undefined, "Verification provider")}</legend>
            {payload.providers.map((p) => (
              <label key={p.key} className="flex min-h-11 items-start gap-2 rounded-md border p-3" data-source-refs={p.sourceRefs.join(",")}>
                <input type="radio" name="verification-provider" value={p.key} checked={chosen === p.key}
                  onChange={() => { setSelected(p.key); setStatus(null); }} className="mt-1"
                  data-testid={`verification-provider-${p.key}`} />
                <span className="space-y-1">
                  <span className="block font-medium">{p.displayName}</span>
                  <span className="block" data-testid={`verification-provider-cost-${p.key}`}>
                    {p.cost ? read(`${P}.cost`, "body", { amount: formatMinor(p.cost.unitCostMinor, p.cost.currency) }) : read(`${P}.cost_missing`)}
                  </span>
                  {p.sandbox && <span className="block text-xs">{read(`${P}.sandbox`)}</span>}
                </span>
              </label>
            ))}
          </fieldset>
          <label className="block space-y-1">
            <span className="block font-medium">{read(`${P}.reason`, "title")}</span>
            <input type="text" value={reason} onChange={(e) => setReason(e.target.value)} disabled={save.isPending}
              className="min-h-11 w-full rounded-md border bg-background px-3" data-testid="verification-provider-reason" />
            <span className="block text-xs text-muted-foreground">{read(`${P}.reason`)}</span>
          </label>
          <Button type="button" onClick={() => save.mutate()}
            disabled={save.isPending || state.isFetching || !reason.trim() || !payload.providers.some((p) => p.key === chosen)}
            data-testid="verification-provider-save">{read(`${P}.save`, "title", undefined, "Save provider selection")}</Button>
        </>}
        <p className="text-xs text-muted-foreground">{read("verification.provider.frozen_on_request")}</p>
        {status && <p role={status.alert ? "alert" : "status"}>{read(status.key)}</p>}
      </CardContent>
    </Card>
  );
}

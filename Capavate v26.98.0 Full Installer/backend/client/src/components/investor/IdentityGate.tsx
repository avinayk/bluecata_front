/**
 * IP2771 · A2' — nobody speaks to other members as "New contact".
 *
 * Shown inside the investor shell while GET /api/me/identity-status says the
 * account's name is a placeholder (the same rule the server gate applies, so
 * this banner disappears exactly when the 423 IDENTITY_INCOMPLETE would).
 * Writes first/last name through the EXISTING PATCH /api/auth/me and then
 * re-reads the status from the server; it never assumes the write landed.
 * Navigation is never blocked — only authoring routes are gated server-side.
 */
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { UserRound } from "lucide-react";
import { apiRequest } from "@/lib/queryClient";

interface IdentityStatus { ok: boolean; complete: boolean; missing: string[]; name: string | null }

export default function IdentityGate() {
  const qc = useQueryClient();
  const [first, setFirst] = useState("");
  const [last, setLast] = useState("");
  const [saveError, setSaveError] = useState<string | null>(null);
  const statusQ = useQuery<IdentityStatus>({ queryKey: ["/api/me/identity-status"], retry: false });

  const mut = useMutation({
    mutationFn: async () => {
      const f = first.trim();
      const l = last.trim();
      await apiRequest("PATCH", "/api/auth/me", { firstName: f, lastName: l, displayName: [f, l].filter(Boolean).join(" ") });
      const r = await fetch("/api/me/identity-status", { credentials: "include" });
      if (!r.ok) throw new Error("status_unavailable");
      const st = (await r.json()) as IdentityStatus;
      if (!st.complete) throw new Error("not_saved");
      return st;
    },
    onSuccess: () => {
      setSaveError(null);
      qc.invalidateQueries({ queryKey: ["/api/me/identity-status"] });
      qc.invalidateQueries({ queryKey: ["/api/auth/me"] });
    },
    onError: (err: Error) => {
      setSaveError(
        err.message === "not_saved"
          ? "Your name was not saved. Please try again; if this continues, contact support."
          : "Could not save your name right now. Please try again.",
      );
    },
  });

  if (statusQ.isError) {
    // The server could not verify the name (it answers 423 "unavailable" on writes); say so rather than hiding.
    return (
      <Card className="mb-4 border-amber-500/50" data-testid="identity-gate-unavailable" role="status">
        <CardContent className="p-4 text-sm">
          We could not verify how your name appears to other members right now. Sending messages may be unavailable until this clears; please try again shortly.
        </CardContent>
      </Card>
    );
  }
  if (!statusQ.data || statusQ.data.complete) return null;

  const canSave = first.trim().length > 0 && !mut.isPending; // a single name is a name

  return (
    <Card className="mb-4 border-amber-500/50 bg-amber-50/60 dark:bg-amber-950/20" data-testid="identity-gate" role="region" aria-label="Add your name">
      <CardContent className="p-4 md:p-5">
        <div className="flex items-start gap-3">
          <UserRound className="h-5 w-5 mt-0.5 text-amber-700 dark:text-amber-400 shrink-0" aria-hidden />
          <div className="flex-1 min-w-0">
            <p className="font-medium text-sm">Before you send messages, confirm how your name appears to companies and co-investors.</p>
            <p className="text-xs text-muted-foreground mt-1">
              Your account is currently shown as a placeholder. Messages, comments and questions are sent under
              your name, so add it once here. Your privacy settings still decide who sees your legal name.
            </p>
            <form
              className="mt-3 grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-2 items-end"
              onSubmit={(e) => { e.preventDefault(); if (canSave) mut.mutate(); }}
            >
              <div>
                <Label htmlFor="identity-first" className="text-xs">First name</Label>
                <Input id="identity-first" value={first} onChange={(e) => setFirst(e.target.value)} maxLength={80} autoComplete="given-name" data-testid="identity-first" />
              </div>
              <div>
                <Label htmlFor="identity-last" className="text-xs">Last name <span className="text-muted-foreground">(optional)</span></Label>
                <Input id="identity-last" value={last} onChange={(e) => setLast(e.target.value)} maxLength={80} autoComplete="family-name" data-testid="identity-last" />
              </div>
              <Button type="submit" size="sm" disabled={!canSave} data-testid="identity-save">
                {mut.isPending ? "Saving…" : "Save name"}
              </Button>
            </form>
            {saveError && <p className="text-xs text-destructive mt-2" role="alert" data-testid="identity-error">{saveError}</p>}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

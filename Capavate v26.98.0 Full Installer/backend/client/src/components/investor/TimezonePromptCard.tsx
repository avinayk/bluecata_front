/**
 * IP2773 · E2 — ONE Dashboard prompt while the investor's time zone is still the
 * platform default (`/api/auth/me.timezoneBasis === "default"`).
 *
 * Quiet hours and the daily digest (IP2772 C) run on the durable schedule row's
 * time zone; until the investor sets one, both run on UTC. This card offers the
 * SAME choices as Settings (`INVESTOR_TIMEZONES`) and uses the SAME writer
 * (`PATCH /api/auth/me { timezone }`, durable upsert into
 * `user_notification_schedule`; 503 `SCHEDULE_WRITE_FAILED` when the row could
 * not be written). The card is keyed on the RE-READ basis: it disappears only
 * when `/api/auth/me` comes back with `timezoneBasis: "row"` — a failed durable
 * write keeps it visible, so nothing is claimed that was not written.
 * No new endpoint; Settings unchanged.
 */
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "wouter";
import { Globe } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { INVESTOR_TIMEZONES } from "@/lib/timezones";

type MeBasis = { timezone?: string | null; timezoneBasis?: "row" | "default" | "unreadable" | string | null };

export function TimezonePromptCard() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const me = useQuery<MeBasis>({ queryKey: ["/api/auth/me"], staleTime: 30_000 });
  // the browser's zone is offered first even when the curated list lacks it — the server
  // validates any IANA zone (`ip2772IsValidTimeZone`), so nothing unsupported can be saved
  // (no "UTC" fallback here: when the browser reports nothing, nothing is preselected)
  const detected = (() => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || ""; } catch { return ""; } })();
  const options = detected && !INVESTOR_TIMEZONES.includes(detected) ? [detected, ...INVESTOR_TIMEZONES] : INVESTOR_TIMEZONES;
  const [tz, setTz] = useState<string>(detected);

  const save = useMutation({
    mutationFn: async (timezone: string) => {
      const r = await apiRequest("PATCH", "/api/auth/me", { timezone });
      return r.json();
    },
    onSuccess: async (_d, timezone) => {
      // the card AND the toast decide from the re-read basis, never from this response (SOL-W2-03)
      await qc.invalidateQueries({ queryKey: ["/api/auth/me"] });
      const after = qc.getQueryData<MeBasis>(["/api/auth/me"]);
      if (after?.timezoneBasis === "row" && after.timezone === timezone) {
        toast({ title: "Time zone saved", description: "Quiet hours and your daily digest now run on it." });
      } else {
        toast({ title: "Time zone not confirmed", description: "The save was accepted but the re-read does not show it yet. The prompt stays until it does.", variant: "destructive" });
      }
    },
    onError: (e: Error) => toast({ title: "Time zone not saved", description: e.message || "Please try again.", variant: "destructive" }),
  });

  if (me.data?.timezoneBasis !== "default") return null;

  return (
    <Card className="mb-6 border-[hsl(0_100%_40%/0.25)]" data-testid="timezone-prompt-card">
      <CardContent className="p-5 flex flex-col md:flex-row md:items-center gap-4">
        <Globe className="h-5 w-5 text-[hsl(0_100%_40%)] shrink-0" />
        <div className="flex-1 min-w-0">
          <div className="font-medium text-sm">Set your time zone — quiet hours and your daily digest run on it</div>
          <div className="text-xs text-muted-foreground mt-0.5">
            Until you choose one, both run on UTC. You can change it any time in{" "}
            <Link href="/investor/settings" className="underline underline-offset-2" data-testid="timezone-prompt-settings-link">Settings</Link>.
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Select value={tz} onValueChange={setTz}>
            <SelectTrigger className="w-[220px]" data-testid="timezone-prompt-select" aria-label="Your time zone">
              <SelectValue placeholder="Select time zone" />
            </SelectTrigger>
            <SelectContent>
              {options.map((z) => (
                <SelectItem key={z} value={z} data-testid={`timezone-prompt-option-${z}`}>{z}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            size="sm"
            className="bg-[hsl(0_100%_40%)] hover:bg-[hsl(0_100%_32%)] text-white"
            disabled={!tz || save.isPending}
            onClick={() => tz && save.mutate(tz)}
            data-testid="timezone-prompt-save"
          >
            {save.isPending ? "Saving…" : "Save"}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

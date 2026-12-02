/**
 * IP2771 · A3' — the two email preferences this release sends on. Reads and
 * writes GET/PATCH /api/investor/email-prefs (one durable preference store,
 * `founder_notification_preference`, shared with founders). Each switch
 * persists immediately; the card shows the server's answer, never an
 * optimistic guess.
 *
 * IP2772 · C/A/F — the same card carries the durable notification schedule
 * (GET/PATCH /api/investor/notification-schedule): quiet hours, the daily
 * digest hour, and the round-notice / data-room email switches. The timezone
 * shown is the profile timezone (one durable value, edited in the Profile card
 * above). The daily digest on/off switch lives here too (IP2771 removed the
 * inert "Email digest" switch from the Notifications card; this one drives the
 * durable `digest_enabled` flag the digest sweep reads).
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Mail } from "lucide-react";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";

interface EmailPref { key: string; label: string; enabled: boolean }
interface Schedule {
  timezone: string; quietEnabled: boolean; quietStartHour: number; quietEndHour: number;
  digestEnabled: boolean; digestHour: number; roundNoticeEmail: boolean; dataroomEmail: boolean; basis: "row" | "default";
}
const HOURS = Array.from({ length: 24 }, (_, h) => h);
const hourLabel = (h: number) => `${String(h).padStart(2, "0")}:00`;

const COPY: Record<string, { title: string; body: string }> = {
  "investor_report.published": {
    title: "Investor updates",
    body: "Email me when a company I hold a position in sends an investor update.",
  },
  "message.received": {
    title: "Direct messages",
    body: "Email me when a direct message arrives (at most one email per conversation every 15 minutes).",
  },
};

export default function EmailPreferencesCard() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const prefsQ = useQuery<{ ok: boolean; prefs: EmailPref[] }>({ queryKey: ["/api/investor/email-prefs"] });
  const mut = useMutation({
    mutationFn: async (vars: { key: string; enabled: boolean }) => {
      const r = await apiRequest("PATCH", "/api/investor/email-prefs", vars);
      return r.json() as Promise<{ ok: boolean; key: string; enabled: boolean }>;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["/api/investor/email-prefs"] }),
    onError: () => toast({ title: "Could not save email preference", variant: "destructive" }),
  });
  const schedQ = useQuery<{ ok: boolean; schedule: Schedule }>({ queryKey: ["/api/investor/notification-schedule"] });
  const schedMut = useMutation({
    mutationFn: async (patch: Partial<Schedule>) => {
      const r = await apiRequest("PATCH", "/api/investor/notification-schedule", patch);
      return r.json() as Promise<{ ok: boolean; schedule: Schedule }>;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["/api/investor/notification-schedule"] });
      qc.invalidateQueries({ queryKey: ["/api/auth/me"] });
    },
    onError: () => toast({ title: "Could not save email timing", variant: "destructive" }),
  });
  const sch = schedQ.data?.schedule;

  return (
    <Card data-testid="card-email-prefs">
      <CardHeader className="pb-2">
        <CardTitle className="text-sm flex items-center gap-2">
          <Mail className="h-4 w-4 text-muted-foreground" aria-hidden />
          Email
        </CardTitle>
      </CardHeader>
      <CardContent className="text-sm text-muted-foreground space-y-4">
        {prefsQ.isLoading && <Skeleton className="h-12 w-full" />}
        {prefsQ.isError && (
          <p data-testid="email-prefs-error">Email preferences are unavailable right now. Your current settings are unchanged.</p>
        )}
        {prefsQ.data?.prefs.map((p) => {
          const copy = COPY[p.key] ?? { title: p.label, body: "" };
          return (
            <div key={p.key} className="flex items-start justify-between gap-4">
              <div>
                <Label className="text-sm font-medium text-foreground" htmlFor={`email-pref-${p.key}`}>{copy.title}</Label>
                <p className="text-xs mt-0.5">{copy.body}</p>
              </div>
              <Switch
                id={`email-pref-${p.key}`}
                checked={p.enabled}
                disabled={mut.isPending}
                onCheckedChange={(v) => mut.mutate({ key: p.key, enabled: v })}
                data-testid={`switch-email-${p.key}`}
                aria-label={copy.title}
              />
            </div>
          );
        })}
        {/* IP2772 — round notices and data-room documents */}
        {sch && (
          <>
            <div className="flex items-start justify-between gap-4">
              <div>
                <Label className="text-sm font-medium text-foreground" htmlFor="email-sched-round">Round notices</Label>
                <p className="text-xs mt-0.5">Email me when a company I hold a position in opens or closes a round. Your position is never changed by a notice.</p>
              </div>
              <Switch id="email-sched-round" checked={sch.roundNoticeEmail} disabled={schedMut.isPending}
                onCheckedChange={(v) => schedMut.mutate({ roundNoticeEmail: v })} data-testid="switch-email-round-notice" aria-label="Round notices" />
            </div>
            <div className="flex items-start justify-between gap-4">
              <div>
                <Label className="text-sm font-medium text-foreground" htmlFor="email-sched-dataroom">Data-room documents</Label>
                <p className="text-xs mt-0.5">One email per company folder per day when new documents are shared with you. The email names the folder, never the files.</p>
              </div>
              <Switch id="email-sched-dataroom" checked={sch.dataroomEmail} disabled={schedMut.isPending}
                onCheckedChange={(v) => schedMut.mutate({ dataroomEmail: v })} data-testid="switch-email-dataroom" aria-label="Data-room documents" />
            </div>
            <div className="border-t pt-4 space-y-3" data-testid="email-timing">
              <p className="text-sm font-medium text-foreground">Timing</p>
              <p className="text-xs">Times are in your profile timezone, <span className="font-medium text-foreground" data-testid="email-timing-tz">{sch.timezone}</span> (change it in the Profile card above).</p>
              <div className="flex items-start justify-between gap-4">
                <div>
                  <Label className="text-sm font-medium text-foreground" htmlFor="email-sched-quiet">Quiet hours</Label>
                  <p className="text-xs mt-0.5">Hold non-urgent emails overnight and send them when quiet hours end.</p>
                </div>
                <Switch id="email-sched-quiet" checked={sch.quietEnabled} disabled={schedMut.isPending}
                  onCheckedChange={(v) => schedMut.mutate({ quietEnabled: v })} data-testid="switch-email-quiet" aria-label="Quiet hours" />
              </div>
              {sch.quietEnabled && (
                <div className="flex flex-wrap items-center gap-3 text-xs">
                  <span>From</span>
                  <Select value={String(sch.quietStartHour)} onValueChange={(v) => schedMut.mutate({ quietStartHour: Number(v) })}>
                    <SelectTrigger className="w-28 h-8" data-testid="select-quiet-start"><SelectValue /></SelectTrigger>
                    <SelectContent>{HOURS.map((h) => <SelectItem key={h} value={String(h)}>{hourLabel(h)}</SelectItem>)}</SelectContent>
                  </Select>
                  <span>to</span>
                  <Select value={String(sch.quietEndHour)} onValueChange={(v) => schedMut.mutate({ quietEndHour: Number(v) })}>
                    <SelectTrigger className="w-28 h-8" data-testid="select-quiet-end"><SelectValue /></SelectTrigger>
                    <SelectContent>{HOURS.map((h) => <SelectItem key={h} value={String(h)}>{hourLabel(h)}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
              )}
              <div className="flex items-start justify-between gap-4">
                <div>
                  <Label className="text-sm font-medium text-foreground" htmlFor="email-sched-digest">Daily digest</Label>
                  <p className="text-xs mt-0.5">Once a day, one email listing the unread notices of the last seven days that no other email covered. Nothing is ever sent twice.</p>
                </div>
                <Switch id="email-sched-digest" checked={sch.digestEnabled} disabled={schedMut.isPending}
                  onCheckedChange={(v) => schedMut.mutate({ digestEnabled: v })} data-testid="switch-email-digest" aria-label="Daily digest" />
              </div>
              {sch.digestEnabled && (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <Label className="text-sm font-medium text-foreground">Daily digest hour</Label>
                    <p className="text-xs mt-0.5">The digest is sent once a day at this hour.</p>
                  </div>
                  <Select value={String(sch.digestHour)} onValueChange={(v) => schedMut.mutate({ digestHour: Number(v) })}>
                    <SelectTrigger className="w-28 h-8" data-testid="select-digest-hour"><SelectValue /></SelectTrigger>
                    <SelectContent>{HOURS.map((h) => <SelectItem key={h} value={String(h)}>{hourLabel(h)}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
              )}
            </div>
          </>
        )}
        {schedQ.isError && <p data-testid="email-schedule-error">Email timing is unavailable right now. Your current settings are unchanged.</p>}
        <p className="text-xs">Emails never contain message text or report content, only a link back to Capavate.</p>
      </CardContent>
    </Card>
  );
}

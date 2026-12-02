/**
 * Partner API hub · Wave 3 · Group C — the access profile of one company a partner sent, on the
 * Companies tab (W3_INTERFACES section 4): what the company may do now, the profile on record,
 * where it came from, its version, every change made to it, and the dialog that sets it.
 *
 * Reads `GET <base>/companies/<linkId>/access-profile` and writes `POST` to the same address with
 * `{ baseProfile, reason }`. Every word is a guidance record under `partner_intake.admin.`; a
 * profile or a source the page has no record for reads "Not recognised", never the stored word.
 * A refusal is shown in the server's own words: through the record that mirrors its sentence when
 * there is one, and as the message the server sent otherwise. Nothing is assumed when the read
 * fails: the panel says the profile could not be read and shows no profile at all.
 */
import { useId, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ApiError } from "@/lib/queryClient";
import { send, useAdminRead, useRefreshAdminReads, type IntakeCompanyRow } from "@/components/admin/partnerIntegrations/api";
import { useAdminCopy, type AdminCopy } from "@/components/admin/partnerIntegrations/copy";
import { ReasonDialog } from "@/components/admin/partnerIntegrations/ReasonDialog";
import {
  AdminFact, AdminHeading, AdminHelp, AdminLabel, AdminText, EmptyLine, ErrorLine, LoadingLine, WhenText,
} from "@/components/admin/partnerIntegrations/widgets";

/** The two profiles an admin can set (W3_INTERFACES section 4: `baseProfile`). */
export const ACCESS_PROFILE_VALUES = ["full", "network"] as const;
export type AccessProfileValue = (typeof ACCESS_PROFILE_VALUES)[number];

export interface AccessProfileHistoryRow {
  id: string;
  fromProfile: string | null;
  toProfile: string;
  fromVersion: number | null;
  toVersion: number | null;
  sourceKind: string;
  planVersionId: string | null;
  reason: string | null;
  actorId: string | null;
  createdAt: string | null;
}

export interface AccessProfileAnswer {
  ok: true;
  companyId: string;
  baseProfile: string | null;
  effectiveProfile: string;
  source: string;
  overrideSource: string | null;
  version: number | null;
  reason: string | null;
  setAt: string | null;
  setBy: string | null;
  history: AccessProfileHistoryRow[];
}

export const accessProfilePath = (base: string, linkId: string) => `${base}/companies/${encodeURIComponent(linkId)}/access-profile`;

const isText = (v: unknown): v is string => typeof v === "string" && v !== "";
const isTextOrNull = (v: unknown): v is string | null => v === null || typeof v === "string";
const isVersionOrNull = (v: unknown): v is number | null => v === null || (typeof v === "number" && Number.isInteger(v) && v >= 1);

/**
 * The answer, or null when it does not have the shape of section 4. A wrong shape is shown as a
 * failed read (with its retry), never as a profile: this page does not guess a company's access.
 */
export function asAccessProfile(data: unknown): AccessProfileAnswer | null {
  if (!data || typeof data !== "object") return null;
  const d = data as Record<string, unknown>;
  if (d.ok !== true || !isText(d.companyId) || !isText(d.effectiveProfile) || !isText(d.source)) return null;
  if (!isTextOrNull(d.baseProfile) || !isTextOrNull(d.overrideSource) || !isVersionOrNull(d.version)) return null;
  if (!isTextOrNull(d.reason) || !isTextOrNull(d.setAt) || !isTextOrNull(d.setBy) || !Array.isArray(d.history)) return null;
  const history: AccessProfileHistoryRow[] = [];
  for (const item of d.history) {
    if (!item || typeof item !== "object") return null;
    const h = item as Record<string, unknown>;
    if (!isText(h.id) || !isText(h.toProfile) || !isText(h.sourceKind)) return null;
    if (!isTextOrNull(h.fromProfile) || !isVersionOrNull(h.fromVersion) || !isVersionOrNull(h.toVersion)) return null;
    if (!isTextOrNull(h.planVersionId) || !isTextOrNull(h.reason) || !isTextOrNull(h.actorId) || !isTextOrNull(h.createdAt)) return null;
    history.push({
      id: h.id, fromProfile: h.fromProfile, toProfile: h.toProfile, fromVersion: h.fromVersion, toVersion: h.toVersion,
      sourceKind: h.sourceKind, planVersionId: h.planVersionId, reason: h.reason, actorId: h.actorId, createdAt: h.createdAt,
    });
  }
  return {
    ok: true, companyId: d.companyId, baseProfile: d.baseProfile, effectiveProfile: d.effectiveProfile, source: d.source,
    overrideSource: d.overrideSource, version: d.version, reason: d.reason, setAt: d.setAt, setBy: d.setBy, history,
  };
}

const STORED_WORD = /^[a-z][a-z0-9_]*$/;

/** The record of a stored word (`access_profile.<group>_<word>`), or of "Not recognised" when the page has none for it. */
function wordKey(c: AdminCopy, group: "profile" | "source", stored: string): string {
  const key = `access_profile.${group}_${stored}`;
  return STORED_WORD.test(stored) && stored !== "unknown" && c.has(key) ? key : `access_profile.${group}_unknown`;
}

/** The name an admin reads for a stored profile: "Full access", "Network", or "Not recognised". Never the stored word. */
export function profileName(c: AdminCopy, stored: string): string {
  return c.t(wordKey(c, "profile", stored));
}

/** The name an admin reads for where a profile came from, or "Not recognised". Never the stored word. */
export function sourceName(c: AdminCopy, stored: string): string {
  return c.t(wordKey(c, "source", stored));
}

/** A profile as a chip: the name, with the stored word kept as a data attribute for tests and tools only. */
function ProfileChip({ value, testId }: { value: string; testId: string }) {
  const c = useAdminCopy();
  const key = wordKey(c, "profile", value);
  const known = key !== "access_profile.profile_unknown";
  return (
    <span className="inline-flex flex-wrap items-start gap-1.5">
      <Badge
        variant={value === "full" ? "default" : "secondary"}
        className={value === "network" ? "border-sky-300 bg-sky-50 text-sky-900" : undefined}
        data-profile-value={value}
        data-testid={`api-admin-access-profile-${testId}`}
      >
        {c.t(key)}
      </Badge>
      {known && <AdminHelp k={key} testId={`access-profile-${testId}-value`} />}
    </span>
  );
}

/** What a failed read says: the record that mirrors the server's sentence when there is one, else the general error. */
function ReadProblem({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  const c = useAdminCopy();
  const code = error instanceof ApiError && error.code ? error.code.toLowerCase() : null;
  const key = code && STORED_WORD.test(code) && c.has(`refusal.${code}`) ? `refusal.${code}` : null;
  if (!key) return <ErrorLine testId="access-profile" onRetry={onRetry} />;
  /* A record with no company yet is a settled fact, not a failure: there is nothing to try again. */
  const settled = error instanceof ApiError && error.status === 404;
  return (
    <div
      className={settled ? "rounded-md border bg-muted/40 p-3 text-sm" : "rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900"}
      role={settled ? "status" : "alert"}
      data-problem-code={code ?? undefined}
      data-testid="api-admin-access-profile-problem"
    >
      <p className="font-medium" data-testid="api-admin-access-profile-problem-title">{c.t(key)}</p>
      <p data-testid="api-admin-access-profile-problem-body">{c.b(key)}</p>
      {!settled && (
        <Button type="button" size="sm" variant="outline" className="mt-2" onClick={onRetry} data-testid="api-admin-retry-access-profile">
          {c.t("common.retry")}
        </Button>
      )}
    </div>
  );
}

/** The choice of the new profile inside the set dialog: each profile with what it means. Nothing is preselected. */
function ProfileChoice({ value, onChange }: { value: AccessProfileValue | ""; onChange: (next: AccessProfileValue) => void }) {
  const c = useAdminCopy();
  const group = useId();
  return (
    <fieldset className="space-y-2" data-testid="api-admin-access-profile-choice">
      <legend className="mb-1.5"><AdminLabel k="access_profile.set_choice" testId="access-profile-choice" /></legend>
      {ACCESS_PROFILE_VALUES.map((p) => {
        const inputId = `${group}-${p}`;
        return (
          <label
            key={p}
            htmlFor={inputId}
            className={`flex cursor-pointer items-start gap-3 rounded-md border p-3 text-sm ${value === p ? "border-primary bg-primary/5" : "border-input"}`}
            data-testid={`api-admin-access-profile-choice-${p}`}
          >
            <input
              id={inputId}
              type="radio"
              name={group}
              value={p}
              checked={value === p}
              onChange={() => onChange(p)}
              className="mt-1"
              data-testid={`api-admin-access-profile-choice-${p}-input`}
            />
            <span>
              <span className="block font-medium">{c.t(`access_profile.profile_${p}`)}</span>
              <span className="block text-xs text-muted-foreground">{c.b(`access_profile.profile_${p}`)}</span>
            </span>
          </label>
        );
      })}
    </fieldset>
  );
}

export function AccessProfilePanel({ base, row, onClose }: { base: string; row: IntakeCompanyRow; onClose: () => void }) {
  const c = useAdminCopy();
  const refresh = useRefreshAdminReads();
  const url = accessProfilePath(base, row.linkId);
  const q = useAdminRead<unknown>(url);
  const profile = q.isSuccess ? asAccessProfile(q.data) : null;
  const [setting, setSetting] = useState(false);
  const [choice, setChoice] = useState<AccessProfileValue | "">("");

  async function setProfile(reason: string) {
    await send("POST", url, { baseProfile: choice, reason });
    await refresh();
  }

  const none = c.b("common.not_available");
  /* The panel's name for assistive technology, read here: a record key is not written inside an attribute that is spoken. */
  const panelName = c.t("access_profile.panel");
  const th = (k: string, testId: string) => (
    <TableHead><span className="inline-flex items-start gap-1.5">{c.t(k)}<AdminHelp k={k} testId={`access-profile-${testId}`} /></span></TableHead>
  );

  return (
    <section className="space-y-4 border-t px-6 py-5" aria-label={panelName} data-testid="api-admin-access-profile" data-link-id={row.linkId}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-2">
          <AdminHeading k="access_profile.panel" testId="access-profile-panel" />
          <AdminFact k="access_profile.company" testId="access-profile-company">
            <span data-testid="api-admin-access-profile-company-name">
              {row.companyName ?? <span className="text-muted-foreground">{c.b("companies.name_not_kept")}</span>}
            </span>
            <span className="ml-2 font-mono text-xs text-muted-foreground" data-testid="api-admin-access-profile-company-ref">{row.externalRef}</span>
          </AdminFact>
        </div>
        <span className="inline-flex items-start gap-1.5">
          <Button type="button" size="sm" variant="outline" onClick={onClose} data-testid="api-admin-access-profile-close">
            {c.t("access_profile.close")}
          </Button>
          <AdminHelp k="access_profile.close" testId="access-profile-close" />
        </span>
      </div>

      {q.isPending ? (
        <LoadingLine testId="access-profile" />
      ) : q.isError ? (
        <ReadProblem error={q.error} onRetry={() => void q.refetch()} />
      ) : !profile ? (
        <ErrorLine testId="access-profile" onRetry={() => void q.refetch()} />
      ) : (
        <>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            <AdminFact k="access_profile.effective" testId="access-profile-effective">
              <ProfileChip value={profile.effectiveProfile} testId="effective" />
            </AdminFact>
            <AdminFact k="access_profile.base" testId="access-profile-base">
              {profile.baseProfile === null ? (
                <span className="text-muted-foreground" data-testid="api-admin-access-profile-base-none">{c.t("access_profile.source_legacy")}</span>
              ) : (
                <ProfileChip value={profile.baseProfile} testId="base" />
              )}
            </AdminFact>
            <AdminFact k="access_profile.source" testId="access-profile-source">
              <span className="font-medium" data-source-value={profile.source} data-testid="api-admin-access-profile-source">{sourceName(c, profile.source)}</span>
              <span className="block text-xs text-muted-foreground" data-testid="api-admin-access-profile-source-note">{c.b(wordKey(c, "source", profile.source))}</span>
            </AdminFact>
            <AdminFact k="access_profile.version" testId="access-profile-version">
              <span className="tabular-nums" data-testid="api-admin-access-profile-version">{profile.version === null ? c.b("common.none") : String(profile.version)}</span>
            </AdminFact>
            <AdminFact k="access_profile.set_at" testId="access-profile-set-at">
              <span data-testid="api-admin-access-profile-set-at"><WhenText value={profile.setAt} emptyKey="common.none" /></span>
            </AdminFact>
            <AdminFact k="access_profile.set_by" testId="access-profile-set-by">
              <span className="font-mono text-xs" data-testid="api-admin-access-profile-set-by">{profile.setBy ?? c.b("common.none")}</span>
            </AdminFact>
            <div className="sm:col-span-2 lg:col-span-3">
              <AdminFact k="access_profile.reason" testId="access-profile-reason">
                <span data-testid="api-admin-access-profile-reason">{profile.reason ?? c.b("common.none")}</span>
              </AdminFact>
            </div>
          </div>

          {profile.overrideSource !== null && (
            <div className="rounded-md border border-emerald-300 bg-emerald-50 p-3 text-sm text-emerald-900" role="status" data-testid="api-admin-access-profile-override">
              <p className="font-medium" data-testid="api-admin-access-profile-override-title">{c.t("access_profile.override")}</p>
              <p data-testid="api-admin-access-profile-override-body">{c.b("access_profile.override")}</p>
            </div>
          )}

          <div className="flex flex-wrap items-start gap-1.5">
            <Button
              type="button"
              size="sm"
              onClick={() => { setChoice(""); setSetting(true); }}
              data-testid="api-admin-access-profile-set"
            >
              {c.t("access_profile.set")}
            </Button>
            <AdminHelp k="access_profile.set" testId="access-profile-set" />
          </div>

          <div className="space-y-2">
            <AdminHeading k="access_profile.history" testId="access-profile-history" />
            {profile.history.length === 0 ? (
              <EmptyLine k="access_profile.history_empty" testId="access-profile-history" />
            ) : (
              <Table data-testid="api-admin-access-profile-history">
                <TableHeader>
                  <TableRow>
                    {th("access_profile.history_when", "history-when")}
                    {th("access_profile.history_change", "history-change")}
                    {th("access_profile.history_version", "history-version")}
                    {th("access_profile.history_source", "history-source")}
                    {th("access_profile.history_reason", "history-reason")}
                    {th("access_profile.history_actor", "history-actor")}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {profile.history.map((h) => (
                    <TableRow key={h.id} data-testid={`api-admin-access-profile-history-row-${h.id}`}>
                      <TableCell className="text-xs"><WhenText value={h.createdAt} /></TableCell>
                      <TableCell data-testid={`api-admin-access-profile-history-change-${h.id}`}>
                        {h.fromProfile === null
                          ? c.b("access_profile.history_first_value", { to: profileName(c, h.toProfile) })
                          : c.b("access_profile.history_change_value", { from: profileName(c, h.fromProfile), to: profileName(c, h.toProfile) })}
                      </TableCell>
                      <TableCell className="tabular-nums" data-testid={`api-admin-access-profile-history-version-${h.id}`}>
                        {h.toVersion === null ? none : String(h.toVersion)}
                      </TableCell>
                      <TableCell data-source-value={h.sourceKind} data-testid={`api-admin-access-profile-history-source-${h.id}`}>{sourceName(c, h.sourceKind)}</TableCell>
                      <TableCell className="max-w-xs text-xs" data-testid={`api-admin-access-profile-history-reason-${h.id}`}>{h.reason ?? c.b("common.none")}</TableCell>
                      <TableCell className="font-mono text-xs" data-testid={`api-admin-access-profile-history-actor-${h.id}`}>{h.actorId ?? none}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </div>

          <ReasonDialog
            id="access-profile-set"
            open={setting}
            onClose={() => setSetting(false)}
            titleKey="access_profile.set"
            validate={() => (choice === "" ? "access_profile.set_choose" : null)}
            onSubmit={setProfile}
          >
            {profile.baseProfile === null || profile.version === null ? (
              <AdminText k="access_profile.set_now_none" testId="access-profile-set-now" />
            ) : (
              <AdminText
                k="access_profile.set_now"
                testId="access-profile-set-now"
                vars={{ profile: profileName(c, profile.baseProfile), version: profile.version }}
              />
            )}
            <ProfileChoice value={choice} onChange={setChoice} />
          </ReasonDialog>
        </>
      )}
    </section>
  );
}

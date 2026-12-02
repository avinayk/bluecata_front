import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { PageBody, PageHeader } from "@/components/AppShell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { apiRequest, ApiError } from "@/lib/queryClient";
import { useEntitlement } from "@/lib/entitlement";
import {
  WISH_IMPORTANCE_LABELS, WISH_NOT_SPECIFIED_LABEL,
  type WishDetail, type WishImportance, type WishListFilter, type WishListPage,
  type WishProfile, type WishSurface, type WishlistSettings,
} from "@shared/wishlist";

const ROOT = "/api/admin/feedback";
const NONE = WISH_NOT_SPECIFIED_LABEL;

function displayTime(value: string | null) {
  return value ? new Date(value).toLocaleString() : NONE;
}
function label(value: string | null | undefined) {
  return value || NONE;
}
function failure(error: unknown) {
  return error instanceof ApiError ? error.message : "The request could not be completed. Please retry.";
}

type Filters = Omit<WishListFilter, "cursor" | "limit">;
const EMPTY_FILTERS: Filters = {};

/** Platform-admin-only route. The server rechecks reviewer authority on each read/write. */
export default function AdminWishList() {
  const qc = useQueryClient();
  const entitlement = useEntitlement();
  const userId = entitlement.data?.isAuthed ? entitlement.data.userId : "";
  const [draftFilters, setDraftFilters] = useState<Filters>(EMPTY_FILTERS);
  const [topicChoice, setTopicChoice] = useState<"all" | "none" | "code">("all");
  const [filterError, setFilterError] = useState("");
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS);
  const [cursors, setCursors] = useState<Array<string | null>>([null]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [reviewBusy, setReviewBusy] = useState(false);
  const [reviewError, setReviewError] = useState("");
  const [settingsBusy, setSettingsBusy] = useState(false);
  const [settingsError, setSettingsError] = useState("");
  const [settingsMessage, setSettingsMessage] = useState("");
  const [reason, setReason] = useState("");
  const cursor = cursors[cursors.length - 1];
  const filterKey = JSON.stringify(filters);
  const listQ = useQuery<WishListPage>({
    queryKey: ["wishlist-admin-list", userId, filterKey, cursor],
    enabled: !!userId,
    retry: false,
    queryFn: async () => {
      const params = new URLSearchParams();
      for (const [key, value] of Object.entries(filters)) if (value) params.set(key, value);
      if (cursor) params.set("cursor", cursor);
      params.set("limit", "25");
      return (await apiRequest("GET", `${ROOT}/wishes?${params}`)).json();
    },
  });
  const detailQ = useQuery<WishDetail>({
    queryKey: ["wishlist-admin-detail", userId, selectedId],
    enabled: !!selectedId && !!userId,
    retry: false,
    queryFn: async () => (await apiRequest("GET", `${ROOT}/wishes/${encodeURIComponent(selectedId!)}`)).json(),
  });
  const settingsQ = useQuery<WishlistSettings>({
    queryKey: ["wishlist-admin-settings", userId],
    enabled: !!userId,
    retry: false,
    queryFn: async () => (await apiRequest("GET", `${ROOT}/settings`)).json(),
  });

  const setFilter = <K extends keyof Filters>(key: K, value: Filters[K] | undefined) =>
    setDraftFilters((old) => ({ ...old, [key]: value || undefined }));
  const applyFilters = () => {
    if (topicChoice === "code" && !draftFilters.topic?.trim()) {
      setFilterError("Enter a topic code or choose another topic filter.");
      return;
    }
    setFilterError("");
    setFilters({ ...draftFilters, topic: topicChoice === "none" ? "none" :
      topicChoice === "code" ? draftFilters.topic?.trim() : undefined });
    setCursors([null]);
    setSelectedId(null);
  };
  const refreshReview = async () => {
    await Promise.all([
      qc.invalidateQueries({ queryKey: ["wishlist-admin-list", userId] }),
      qc.invalidateQueries({ queryKey: ["wishlist-admin-detail", userId, selectedId] }),
    ]);
  };
  const setReviewed = async () => {
    const row = detailQ.data;
    if (!row || reviewBusy) return;
    setReviewBusy(true);
    setReviewError("");
    try {
      await apiRequest("PATCH", `${ROOT}/wishes/${encodeURIComponent(row.id)}/review`, {
        reviewed: row.reviewState !== "reviewed", rowVersion: row.rowVersion,
      });
      await refreshReview();
    } catch (err) {
      setReviewError(failure(err));
      // A 409 never appears as success; fetch the current row/version before retry.
      if (err instanceof ApiError && err.status === 409) await refreshReview();
    } finally {
      setReviewBusy(false);
    }
  };
  const toggleEnabled = async () => {
    if (!settingsQ.data || !reason.trim() || [...reason.trim()].length > 500 || settingsBusy) return;
    setSettingsBusy(true);
    setSettingsError("");
    setSettingsMessage("");
    try {
      await apiRequest("PUT", `${ROOT}/settings`, {
        enabled: !settingsQ.data.enabled,
        expectedVersion: settingsQ.data.version,
        reason: reason.trim(),
      });
      setReason("");
      setSettingsMessage("Wish List setting saved.");
      await qc.invalidateQueries({ queryKey: ["wishlist-admin-settings", userId] });
    } catch (err) {
      setSettingsError(failure(err));
      if (err instanceof ApiError && err.status === 409) {
        await qc.invalidateQueries({ queryKey: ["wishlist-admin-settings", userId] });
      }
    } finally {
      setSettingsBusy(false);
    }
  };

  if (!userId) return (
    <>
      <PageHeader title="Wish List" />
      <PageBody><p role="alert">Your session has expired. Sign in again to review wishes.</p></PageBody>
    </>
  );
  return (
    <>
      <PageHeader title="Wish List" description="Private feature wishes submitted by Capavate and partner members." />
      <PageBody>
        <div className="space-y-6">
          <Card>
            <CardHeader><CardTitle>Submission setting</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              {settingsQ.isPending ? <p role="status">Loading settings…</p> : settingsQ.isError ? (
                <div role="alert">Settings unavailable. <Button variant="outline" onClick={() => void settingsQ.refetch()}>Retry settings</Button></div>
              ) : settingsQ.data && (
                <>
                  <p>Status: <strong>{settingsQ.data.enabled ? "Enabled" : "Off"}</strong></p>
                  <p className="text-sm text-muted-foreground">Submissions are {settingsQ.data.enabled ? "open" : "closed"}; the launcher remains visible.</p>
                  <Label htmlFor="wishlist-setting-reason">Reason for change (required)</Label>
                  <Input id="wishlist-setting-reason" value={reason} onChange={(e) => setReason(e.target.value)}
                    aria-invalid={[...reason.trim()].length > 500} aria-describedby="wishlist-reason-hint" />
                  <p id="wishlist-reason-hint" className="text-sm text-muted-foreground">
                    Reason must be 1–500 Unicode characters after trimming.
                  </p>
                  <Button type="button" disabled={settingsBusy || !reason.trim() || [...reason.trim()].length > 500} onClick={() => void toggleEnabled()}>
                    {settingsBusy ? "Saving…" : settingsQ.data.enabled ? "Turn submissions off" : "Enable submissions"}
                  </Button>
                </>
              )}
              {settingsError && <p role="alert" className="text-red-700">{settingsError}</p>}
              {settingsMessage && <p role="status">{settingsMessage}</p>}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Wishes</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <label className="space-y-1 text-sm">Profile
                  <select aria-label="Profile" className="w-full rounded-md border p-2" value={draftFilters.profile ?? ""}
                    onChange={(e) => setFilter("profile", (e.target.value || undefined) as WishProfile | undefined)}>
                    <option value="">All</option><option value="capavate">Capavate</option><option value="partner">Partner</option>
                  </select>
                </label>
                <label className="space-y-1 text-sm">Surface
                  <select aria-label="Surface" className="w-full rounded-md border p-2" value={draftFilters.surface ?? ""}
                    onChange={(e) => setFilter("surface", (e.target.value || undefined) as WishSurface | undefined)}>
                    <option value="">All</option>
                    {(["founder", "investor", "partner", "collective", "admin", "account"] as const).map((s) =>
                      <option key={s} value={s}>{s}</option>)}
                  </select>
                </label>
                <label className="space-y-1 text-sm">Topic
                  <select aria-label="Topic" className="w-full rounded-md border p-2" value={topicChoice}
                    onChange={(e) => { setTopicChoice(e.target.value as "all" | "none" | "code"); setFilterError(""); }}>
                    <option value="all">All</option><option value="none">{NONE}</option><option value="code">Specific code</option>
                  </select>
                </label>
                {topicChoice === "code" && <label className="space-y-1 text-sm">Topic code
                  <Input aria-label="Topic code" value={draftFilters.topic === "none" ? "" : draftFilters.topic ?? ""}
                    onChange={(e) => setFilter("topic", e.target.value)} placeholder="Enter topic code" />
                </label>}
                <label className="space-y-1 text-sm">Importance
                  <select aria-label="Importance" className="w-full rounded-md border p-2" value={draftFilters.importance ?? ""}
                    onChange={(e) => setFilter("importance", (e.target.value || undefined) as WishImportance | "none" | undefined)}>
                    <option value="">All</option><option value="none">{NONE}</option>
                    {(Object.keys(WISH_IMPORTANCE_LABELS) as WishImportance[]).map((code) =>
                      <option key={code} value={code}>{WISH_IMPORTANCE_LABELS[code]}</option>)}
                  </select>
                </label>
                <label className="space-y-1 text-sm">Review
                  <select aria-label="Review" className="w-full rounded-md border p-2" value={draftFilters.review ?? ""}
                    onChange={(e) => setFilter("review", (e.target.value || undefined) as "new" | "reviewed" | undefined)}>
                    <option value="">All</option><option value="new">New</option><option value="reviewed">Reviewed</option>
                  </select>
                </label>
                <label className="space-y-1 text-sm">From (UTC)
                  <Input aria-label="From (UTC)" type="date" value={draftFilters.from ?? ""} onChange={(e) => setFilter("from", e.target.value)} />
                </label>
                <label className="space-y-1 text-sm">To (UTC)
                  <Input aria-label="To (UTC)" type="date" value={draftFilters.to ?? ""} onChange={(e) => setFilter("to", e.target.value)} />
                </label>
              </div>
              <Button type="button" onClick={applyFilters}>Apply filters</Button>
              {filterError && <p role="alert" className="text-red-700">{filterError}</p>}
              {listQ.isPending ? <p role="status">Loading wishes…</p> : listQ.isError ? (
                <div role="alert">
                  {listQ.error instanceof ApiError && listQ.error.status === 400
                    ? `Could not apply these filters: ${failure(listQ.error)}`
                    : "Wishes unavailable."}{" "}
                  <Button variant="outline" onClick={() => void listQ.refetch()}>Retry wishes</Button>
                </div>
              ) : !listQ.data?.items.length ? <p role="status">No wishes match these filters.</p> : (
                <>
                  <p className="text-sm">{listQ.data.total} matching wishes</p>
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[650px] text-left text-sm">
                      <thead><tr className="border-b">
                        <th scope="col" className="p-2">Submitted</th><th scope="col" className="p-2">Wish</th>
                        <th scope="col" className="p-2">Profile / surface</th><th scope="col" className="p-2">Topic</th>
                        <th scope="col" className="p-2">Importance</th><th scope="col" className="p-2">Review</th>
                      </tr></thead>
                      <tbody>{listQ.data.items.map((row) => <tr className="border-b" key={row.id}>
                        <td className="p-2">{displayTime(row.createdAt)}</td>
                        <td className="max-w-xs p-2">
                          <button type="button" className="text-left underline underline-offset-2" onClick={() => { setSelectedId(row.id); setReviewError(""); }}>
                            <span className="block max-h-20 overflow-hidden whitespace-pre-wrap break-words">{row.wishText}</span>
                            <span className="sr-only">Open wish detail</span>
                          </button>
                        </td>
                        <td className="p-2">{row.profileCode} / {row.surface}</td>
                        <td className="p-2">{label(row.topicLabel)}</td>
                        <td className="p-2">{row.importanceCode ? WISH_IMPORTANCE_LABELS[row.importanceCode] : NONE}</td>
                        <td className="p-2">{row.reviewState}</td>
                      </tr>)}</tbody>
                    </table>
                  </div>
                </>
              )}
              <div className="flex gap-2">
                <Button variant="outline" disabled={cursors.length <= 1} onClick={() => setCursors((old) => old.slice(0, -1))}>Previous</Button>
                <Button variant="outline" disabled={!listQ.data?.nextCursor} onClick={() => {
                  if (listQ.data?.nextCursor) setCursors((old) => [...old, listQ.data!.nextCursor]);
                }}>Next</Button>
              </div>
            </CardContent>
          </Card>

          {selectedId && <Card>
            <CardHeader><CardTitle>Wish detail</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              {detailQ.isPending ? <p role="status">Loading wish detail…</p> : detailQ.isError ? (
                <div role="alert">Wish detail unavailable. <Button variant="outline" onClick={() => void detailQ.refetch()}>Retry detail</Button></div>
              ) : detailQ.data && (
                <>
                  <p className="whitespace-pre-wrap break-words">{detailQ.data.wishText}</p>
                  <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
                    <dt>Submitted by</dt><dd>{label(detailQ.data.authorName)}</dd>
                    <dt>Context</dt><dd>{label(detailQ.data.contextLabel)}</dd>
                    <dt>Profile / surface</dt><dd>{detailQ.data.profileCode} / {detailQ.data.surface}</dd>
                    <dt>Role</dt><dd>{label(detailQ.data.activeRoleCode)}</dd>
                    <dt>Topic</dt><dd>{label(detailQ.data.topicLabel)}</dd>
                    <dt>Importance</dt><dd>{detailQ.data.importanceCode ? WISH_IMPORTANCE_LABELS[detailQ.data.importanceCode] : NONE}</dd>
                    <dt>Submitted</dt><dd>{displayTime(detailQ.data.createdAt)}</dd>
                    <dt>Reviewed</dt><dd>{displayTime(detailQ.data.reviewedAt)}</dd>
                    <dt>Reviewed by</dt><dd>{label(detailQ.data.reviewedBy)}</dd>
                  </dl>
                  <Button disabled={reviewBusy} onClick={() => void setReviewed()}>
                    {reviewBusy ? "Saving…" : detailQ.data.reviewState === "reviewed" ? "Mark as new" : "Mark reviewed"}
                  </Button>
                </>
              )}
              {reviewError && <p role="alert" className="text-red-700">{reviewError}</p>}
            </CardContent>
          </Card>}
        </div>
      </PageBody>
    </>
  );
}

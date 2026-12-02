/**
 * W2 A6 — optional KYC document upload profile convenience.
 *
 * This card is entirely OPTIONAL: uploading a document here never gates
 * Collective access and never participates in the server or client gate
 * decisions in `CollectiveMemberGate` / `GET /api/collective/gate-state`.
 * It is a convenience surface only — real company/founder verification is
 * a separate process. Do NOT mount this inside `CollectiveMemberGate`.
 *
 * POSTs multipart `FormData` (field `file`) to `/api/collective/kyc-upload`,
 * which accepts `.pdf,.jpg,.jpeg,.png` up to 20MB and returns
 * `{ ok:true, id, url }`. We never auto-load or preview the uploaded binary
 * — only a lazy link to the returned URL is shown after a successful upload.
 *
 * v26.94.0 (B-WD-6, B-WD-7, B-WD-9, B10 item 7, B11) — when no notice is passed the card reads text 3
 * (`profile_kyc_indemnity`) itself and shows it as a tidy box (title, scroll area, label footer); an upload sends the
 * notice it displayed, which the server checks before storing the file. The card lists the member's own documents
 * from this card (`GET /api/collective/kyc-documents/mine`) with View and Remove and an inline confirm row.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { FileUp, CheckCircle2, AlertCircle, RotateCw } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { apiRequest, ApiError } from "@/lib/queryClient";
import { collectiveLegalCopyLabel, displayedNoticeOf, isServedUnavailableNotice, isUsableCollectiveNotice, splitCollectiveNoticeLead, type CollectiveLegalCopy } from "@shared/collectiveLegalCopy";
import { COLLECTIVE_KYC_ACCEPTED_COPY } from "@shared/collectiveKycUpload";
import { NoticeScrollCue, NoticeUnavailable, useScrollOverflow } from "@/components/collective/CollectiveNoticeParts";

/* v26.94.0 — retired-in-place flag (pattern of ApplyToCollective.tsx W220_RENDER_SUPERSEDED_COPY). */
const RELEASE_2694_RENDER_SUPERSEDED_COPY = false;

const NOTICE_SLOT = "profile_kyc_indemnity" as const;

interface CardDocument {
  id: string;
  name: string;
  uploadedAt: string;
  url: string;
}

function uploadedOn(iso: string): string {
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? "" : new Date(ms).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
}

type UploadState = "empty" | "validating" | "uploading" | "success" | "failure";

const ACCEPTED_EXT = [".pdf", ".jpg", ".jpeg", ".png"];

function hasAcceptedExtension(filename: string): boolean {
  const lower = filename.toLowerCase();
  return ACCEPTED_EXT.some((ext) => lower.endsWith(ext));
}

export function OptionalKycUploadCard({
  copy,
  onUploaded,
}: {
  copy?: CollectiveLegalCopy;
  onUploaded?: (doc: { id: string; url: string }) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [state, setState] = useState<UploadState>("empty");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [uploaded, setUploaded] = useState<{ id: string; url: string; name: string } | null>(null);
  /* B-WD-7, M1 — text 3, read here when the page passes none, and read again after a refused stale notice; the copy
     read here wins over a copy the page passed. The picker stays disabled until the notice is shown (View and Remove
     stay available); a failed read offers Retry and never lets a file through without the notice. */
  const [fetchedCopy, setFetchedCopy] = useState<CollectiveLegalCopy | undefined>(undefined);
  const [noticeLoad, setNoticeLoad] = useState<"loading" | "ready" | "failed">(copy ? "ready" : "loading");
  /* Re-check fix 1 — set when the server refused the notice this card reported (changed, unmatched, or a check it
     could not run). The picker stays disabled until a reload brings a valid notice. */
  const [noticeRefused, setNoticeRefused] = useState(false);
  const notice = fetchedCopy ?? copy;
  const loadNotice = useCallback(async () => {
    setNoticeLoad("loading");
    try {
      const res = await apiRequest("GET", `/api/collective/legal-copy?slots=${NOTICE_SLOT}`);
      const data = await res.json();
      const raw: unknown = data?.copy?.[NOTICE_SLOT];
      const next = raw as CollectiveLegalCopy | undefined;
      /* Only a usable notice for this exact slot re-arms the card; an unavailable notice is shown with Retry. */
      if (isUsableCollectiveNotice(raw, NOTICE_SLOT) || isServedUnavailableNotice(raw, NOTICE_SLOT)) {
        setFetchedCopy(next);
        setNoticeRefused(false);
        setNoticeLoad("ready");
      } else {
        setFetchedCopy(undefined);
        setNoticeLoad("failed");
      }
    } catch {
      setNoticeLoad("failed");
    }
  }, []);
  useEffect(() => {
    if (!copy) void loadNotice();
  }, [copy, loadNotice]);

  /* B11 — the member's own documents from this card. */
  const [documents, setDocuments] = useState<CardDocument[] | null>(null);
  const [listError, setListError] = useState<string | null>(null);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [removeError, setRemoveError] = useState<string | null>(null);
  const loadDocuments = useCallback(async (): Promise<boolean> => {
    try {
      const res = await apiRequest("GET", "/api/collective/kyc-documents/mine");
      const data = await res.json();
      setDocuments(Array.isArray(data?.documents) ? (data.documents as CardDocument[]) : []);
      setListError(null);
      return true;
    } catch (e: any) {
      setListError(e?.message || "Your documents could not be loaded. Try again.");
      return false;
    }
  }, []);
  useEffect(() => {
    void loadDocuments();
  }, [loadDocuments]);

  const removeDocument = async (id: string) => {
    setRemovingId(id);
    setRemoveError(null);
    try {
      await apiRequest("DELETE", `/api/collective/kyc-document/${encodeURIComponent(id)}`);
    } catch (e: any) {
      setRemoveError(e?.message || "The document could not be removed. Try again.");
      setRemovingId(null);
      return;
    }
    /* The removal is confirmed; a list that then fails to refresh is a list error with Retry, not a failed removal. */
    setConfirmingId(null);
    if (uploaded?.id === id) setUploaded(null);
    await loadDocuments();
    setRemovingId(null);
  };

  const doUpload = async (file: File) => {
    setState("validating");
    setErrorMessage(null);
    if (!hasAcceptedExtension(file.name)) {
      setState("failure");
      setErrorMessage("Only PDF, JPG, or PNG files are accepted.");
      return;
    }
    /* M1, re-check fix 1 — the notice this card displayed is required, from a successful read that the server has
       not refused since; the same predicate as the picker. */
    const shown = displayedNoticeOf(notice, NOTICE_SLOT);
    if (!noticeReady || !shown) {
      setState("empty");
      if (inputRef.current) inputRef.current.value = "";
      return;
    }
    setState("uploading");
    try {
      const fd = new FormData();
      fd.append("file", file);
      /* Collective registration W2 — name the slot so an administrator can tell a Profile
         upload from an application document. The server also accepts no slot at all. */
      fd.append("field", "profile_optional");
      /* B-WD-6 — the one notice this card displayed; the server checks it before storing the file. */
      fd.append("displayedNotices", JSON.stringify([shown]));
      const res = await apiRequest("POST", "/api/collective/kyc-upload", fd);
      const data = await res.json();
      if (!data?.ok) {
        setState("failure");
        setErrorMessage(data?.message || data?.error || "Upload failed. Try again.");
        return;
      }
      const doc = { id: data.id as string, url: data.url as string };
      setUploaded({ ...doc, name: file.name });
      setState("success");
      onUploaded?.(doc);
      void loadDocuments();
    } catch (e: any) {
      setState("failure");
      setErrorMessage(e?.message || "Network error — try again.");
      /* A notice the server no longer holds or could not match: nothing was stored. Read the notice again and
         ask for the file again; the server's sentence says so. */
      if (e instanceof ApiError && (e.code === "DISPLAYED_NOTICE_NOT_CURRENT" || e.code === "DISPLAYED_NOTICES_INVALID")) {
        if (inputRef.current) inputRef.current.value = "";
        setNoticeRefused(true);
        void loadNotice();
      }
      /* Re-check fix 1 — the server could not check the notice just now: nothing was stored. The picker is disarmed
         and "Try again" reads the notice again; a new file must be chosen once a valid notice is back. */
      if (e instanceof ApiError && e.code === "DISPLAYED_NOTICE_CHECK_UNAVAILABLE") {
        if (inputRef.current) inputRef.current.value = "";
        setNoticeRefused(true);
      }
    }
  };

  const noticeParts = isUsableCollectiveNotice(notice, NOTICE_SLOT) ? splitCollectiveNoticeLead(notice.body) : null;
  const [noticeScrollRef, noticeOverflows] = useScrollOverflow<HTMLDivElement>(noticeParts?.rest);
  /* Re-check fix 1 — one readiness rule for the picker and the upload: a successful read (never while a reload is in
     flight, never after a failed one), not refused since, of a usable notice for this exact slot. */
  const noticeReady = noticeLoad === "ready" && !noticeRefused && noticeParts !== null;

  const onFileChange = (files: FileList | null) => {
    const file = files?.[0];
    if (!file) return;
    void doUpload(file);
  };

  const reset = () => {
    setState("empty");
    setErrorMessage(null);
    setUploaded(null);
    if (inputRef.current) inputRef.current.value = "";
    /* Re-check fix 1 — after a refused notice, "Try again" reads the notice again rather than only clearing. */
    if (noticeRefused && noticeLoad !== "loading") void loadNotice();
  };

  return (
    <Card data-testid="optional-kyc-upload-card">
      <CardHeader className="pb-2">
        <CardTitle className="text-sm flex items-center gap-2">
          <FileUp className="h-4 w-4" /> Optional KYC documents
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <p className="text-xs text-muted-foreground" data-testid="text-optional-kyc-intro">
          Optional. Uploading is not needed for Collective access. Capavate stores what you upload here, does not check
          it, and does not pass it to any company, founder or partner.
        </p>
        {/* v26.94.0 (B10 item 7) — RETIRED IN PLACE, NOT DELETED: the superseded sentence implied a verification
            elsewhere. Kept in the source behind an identifier flag; never shown. */}
        {RELEASE_2694_RENDER_SUPERSEDED_COPY ? (
          <p hidden aria-hidden="true" data-testid="superseded-optional-kyc-intro">
            Optional KYC documents. Uploading is not required for Collective access and does not
            replace company/founder verification.
          </p>
        ) : null}

        {noticeLoad === "loading" && !notice && (
          <p className="text-xs text-muted-foreground" role="status" data-testid="optional-kyc-notice-loading">Loading the notice…</p>
        )}
        {(noticeLoad === "failed" || notice?.unavailable || (notice && !noticeParts)) && (
          <NoticeUnavailable slot={NOTICE_SLOT} copy={notice} onRetry={() => void loadNotice()} retrying={noticeLoad === "loading"} />
        )}
        {notice && noticeParts && noticeLoad !== "failed" && (() => {
          const copy = notice;
          const label = collectiveLegalCopyLabel(copy);
          return (
          <div
            className="rounded-md border p-3 text-[12px] leading-relaxed break-words"
            style={{ background: "var(--cv-surface-muted, #f8fafc)", borderColor: "var(--cv-border, #e2e8f0)", color: "var(--cv-text-muted, #475569)" }}
            data-testid={`collective-legal-copy-${copy.slot}`}
          >
            <div className="mb-1.5 flex items-center gap-2">
              {copy.status === "NON_LEGAL_ADVICE" && (
                <Badge variant="outline" className="text-[10px] uppercase tracking-wide" data-testid={`badge-non-legal-advice-${copy.slot}`}>
                  NON-LEGAL-ADVICE
                </Badge>
              )}
              {copy.title && <span className="text-xs font-semibold">{copy.title}</span>}
            </div>
            {noticeParts.lead && (
              <p className="mb-1.5 text-[11px] font-semibold tracking-wide" data-testid={`collective-legal-copy-lead-${copy.slot}`}>{noticeParts.lead}</p>
            )}
            {/* B-WD-9 — the body in a named, keyboard-focusable scroll area; the whole text stays in the page, the
                "In short" paragraph first. Taller on a phone so that paragraph is readable without scrolling. */}
            <div
              ref={noticeScrollRef}
              role="region"
              aria-label={copy.title ? `${copy.title}, full text` : undefined}
              tabIndex={0}
              className="max-h-56 sm:max-h-40 overflow-y-auto pr-1 rounded-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-400"
              data-testid={`collective-legal-copy-scroll-${copy.slot}`}
            >
              <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{noticeParts.rest}</p>
            </div>
            <NoticeScrollCue show={noticeOverflows} testId={`collective-legal-copy-scroll-cue-${copy.slot}`} />
            {label && (
              <div className="mt-2 pt-2 border-t text-[11px] text-slate-500" data-testid={`collective-legal-copy-label-${copy.slot}`}>
                {label}
              </div>
            )}
          </div>
          );
        })()}

        {/* B11 — the member's own documents from this card, each with View and Remove. */}
        <div className="space-y-1.5" data-testid="optional-kyc-documents">
          {listError ? (
            <div className="flex flex-wrap items-center gap-2 text-xs" style={{ color: "var(--cv-warn-text, #92400e)" }}>
              <p data-testid="optional-kyc-documents-error">{listError}</p>
              <Button type="button" variant="outline" size="sm" className="h-7 px-2 text-xs" onClick={() => void loadDocuments()} data-testid="button-optional-kyc-documents-retry">
                Retry
              </Button>
            </div>
          ) : documents === null ? null : documents.length === 0 ? (
            <p className="text-xs text-muted-foreground" data-testid="optional-kyc-documents-empty">
              No optional documents uploaded on this card yet.
            </p>
          ) : (
            <ul className="divide-y rounded-md border text-sm" data-testid="list-optional-kyc-documents">
              {documents.map((d) => (
                <li key={d.id} className="px-3 py-2" data-testid={`optional-kyc-document-${d.id}`}>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span className="min-w-0 flex-1 break-words [overflow-wrap:anywhere] font-medium">{d.name}</span>
                    <span className="text-xs text-muted-foreground">{uploadedOn(d.uploadedAt)}</span>
                    <a href={d.url} target="_blank" rel="noreferrer" className="text-xs underline" data-testid={`link-optional-kyc-view-${d.id}`}>
                      View
                    </a>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-7 px-2 text-xs"
                      onClick={() => { setConfirmingId(d.id); setRemoveError(null); }}
                      disabled={removingId !== null}
                      data-testid={`button-optional-kyc-remove-${d.id}`}
                    >
                      Remove
                    </Button>
                  </div>
                  {confirmingId === d.id && (
                    <div className="mt-2 flex flex-wrap items-center gap-2 rounded-md border p-2 text-xs" style={{ background: "var(--cv-warn-bg, #fffbeb)", borderColor: "var(--cv-warn-border, #fde68a)", color: "var(--cv-warn-text, #92400e)" }} data-testid={`optional-kyc-remove-confirm-${d.id}`}>
                      <span className="flex-1">Remove this document? The stored file is deleted.</span>
                      <Button size="sm" variant="destructive" className="h-7 px-2 text-xs" onClick={() => void removeDocument(d.id)} disabled={removingId === d.id} data-testid={`button-optional-kyc-remove-yes-${d.id}`}>
                        {removingId === d.id ? "Removing…" : "Remove"}
                      </Button>
                      <Button size="sm" variant="outline" className="h-7 px-2 text-xs" onClick={() => setConfirmingId(null)} disabled={removingId === d.id} data-testid={`button-optional-kyc-remove-cancel-${d.id}`}>
                        Cancel
                      </Button>
                      {removeError && <span className="basis-full" data-testid="optional-kyc-remove-error">{removeError}</span>}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>

        {state === "success" && uploaded ? (
          <div
            className="rounded-md border p-3 text-sm flex items-center gap-2"
            style={{ background: "var(--cv-ok-bg, #ecfdf5)", borderColor: "var(--cv-ok-border, #a7f3d0)", color: "var(--cv-ok-text, #065f46)" }}
            data-testid="optional-kyc-upload-success"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>
              Uploaded <span className="font-medium [overflow-wrap:anywhere]">{uploaded.name}</span> ·{" "}
              <a href={uploaded.url} className="underline" data-testid="link-optional-kyc-uploaded-doc">
                View document
              </a>
            </span>
            <Button variant="ghost" size="sm" className="ml-auto" onClick={reset} data-testid="button-optional-kyc-upload-another">
              Upload another
            </Button>
          </div>
        ) : (
          <div className="space-y-2">
            <label htmlFor="input-optional-kyc-upload" className="block text-xs font-medium" data-testid="label-optional-kyc-upload">
              Choose a file <span className="font-normal text-muted-foreground">({COLLECTIVE_KYC_ACCEPTED_COPY})</span>
              <span className="sr-only"> Optional KYC document to upload.</span>
            </label>
            <input
              id="input-optional-kyc-upload"
              ref={inputRef}
              type="file"
              accept=".pdf,.jpg,.jpeg,.png"
              onChange={(e) => onFileChange(e.target.files)}
              disabled={state === "validating" || state === "uploading" || !noticeReady}
              data-testid="input-optional-kyc-upload"
              className="block w-full max-w-full text-sm [overflow-wrap:anywhere]"
            />
            {(state === "validating" || state === "uploading") && (
              <div className="text-xs text-muted-foreground flex items-center gap-1.5" data-testid="optional-kyc-upload-progress">
                <RotateCw className="h-3.5 w-3.5 animate-spin" />
                {state === "validating" ? "Checking file…" : "Uploading…"}
              </div>
            )}
            {state === "failure" && (
              <div
                className="rounded-md border p-3 text-sm flex items-start gap-2"
                style={{ background: "var(--cv-warn-bg, #fffbeb)", borderColor: "var(--cv-warn-border, #fde68a)", color: "var(--cv-warn-text, #92400e)" }}
                data-testid="optional-kyc-upload-failure"
              >
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <div className="flex-1">
                  <div>{errorMessage ?? "Upload failed. Try again."}</div>
                  <Button variant="outline" size="sm" className="mt-2" onClick={reset} data-testid="button-optional-kyc-upload-retry">
                    Try again
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export default OptionalKycUploadCard;

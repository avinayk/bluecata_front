/**
 * MSPV Wave 0 · W0-10 · shows the active version of one counsel-approved
 * disclosure and records its acceptance.
 *
 * Reads GET /api/disclosures/:key (the active version for the language and
 * jurisdiction, and whether the signed-in user has accepted it). Accepting
 * posts to POST /api/legal/consent with the disclosure's consent id, its
 * version and the context 'disclosure', so the acceptance lands in the one
 * consent ledger. With no active version the notice says so and offers no
 * accept button: a text counsel has not approved is never shown. The notice's
 * own sentences are guidance records (NOTICE_KEYS), read in one request.
 *
 * Exported and tested in Wave 0; it is first placed on a page in W1-06.
 */
import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { ApiError, apiRequest, queryClient } from "@/lib/queryClient";
import { guidanceBody, interpolate, useGuidance } from "@/lib/guidance";
import { GuidanceHelp } from "@/components/GuidanceHelp"; /* MSPV Wave 5 (LD-W5-10) */

const NOTICE_KEYS = ["disclosure.notice.read_failed", "disclosure.notice.no_approved_text", "disclosure.notice.accept_failed"] as const;

interface DisclosurePayload {
  disclosure: {
    id: string;
    disclosureKey: string;
    version: string;
    language: string;
    jurisdictionCode: string | null;
    body: string;
    consentDocumentId: string;
  };
  accepted: boolean;
}

export interface DisclosureNoticeProps {
  disclosureKey: string;
  language?: string;
  jurisdictionCode?: string | null;
  /** Called once the user's acceptance of the version shown is on the ledger, whether recorded earlier or just now. */
  onAccepted?: (accepted: { versionId: string; version: string }) => void;
}

function readUrl(key: string, language: string, jurisdictionCode: string | null): string {
  const q = new URLSearchParams({ language });
  if (jurisdictionCode) q.set("jurisdiction", jurisdictionCode);
  return `/api/disclosures/${encodeURIComponent(key)}?${q.toString()}`;
}

export function DisclosureNotice({ disclosureKey, language = "en", jurisdictionCode = null, onAccepted }: DisclosureNoticeProps) {
  const url = readUrl(disclosureKey, language, jurisdictionCode);
  const q = useQuery<DisclosurePayload | null>({
    queryKey: [url],
    queryFn: async () => {
      try {
        return (await (await apiRequest("GET", url)).json()) as DisclosurePayload;
      } catch (err) {
        if (err instanceof ApiError && err.code === "DISCLOSURE_UNKNOWN") return null;
        throw err;
      }
    },
  });
  const guide = useGuidance(NOTICE_KEYS);
  const d = q.data?.disclosure ?? null;
  const accepted = q.data?.accepted === true;
  /* MSPV Wave 5 (LD-W5-10): an accepted version is collapsed to its version line until opened; nothing is unmounted. */
  const [expanded, setExpanded] = useState(false);
  const collapsed = accepted && !expanded;

  /* Reported once per accepted version, however often the parent re-renders. */
  const reported = useRef<string | null>(null);
  useEffect(() => {
    if (!d || !accepted || !onAccepted || reported.current === d.id) return;
    reported.current = d.id;
    onAccepted({ versionId: d.id, version: d.version });
  }, [d, accepted, onAccepted]);

  const accept = useMutation({
    mutationFn: async () =>
      (
        await apiRequest("POST", "/api/legal/consent", {
          documentIds: [d!.consentDocumentId],
          context: "disclosure",
          documentVersion: d!.version,
        })
      ).json(),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: [url] }),
  });

  if (q.isLoading) {
    return (
      <p className="text-sm text-muted-foreground" data-testid={`disclosure-loading-${disclosureKey}`}>
        Reading the disclosure.
      </p>
    );
  }
  if (q.isError) {
    return (
      <p className="text-sm" data-testid={`disclosure-error-${disclosureKey}`}>
        {guidanceBody(guide, "disclosure.notice.read_failed")}
      </p>
    );
  }
  if (!d) {
    return (
      <p className="text-sm" data-testid={`disclosure-unavailable-${disclosureKey}`}>
        {guidanceBody(guide, "disclosure.notice.no_approved_text")}
      </p>
    );
  }
  return (
    <section className={collapsed ? "space-y-3 rounded-md border p-4 disclosure-notice--collapsed" : "space-y-3 rounded-md border p-4"} data-testid={`disclosure-${disclosureKey}`}>
      {accepted ? (
        <div className="disclosure-notice-summary flex flex-wrap items-center gap-2 text-sm" data-testid={`disclosure-summary-${disclosureKey}`}>
          <span>{`Disclosure version ${d.version} accepted.`}</span>
          <button
            type="button"
            className="text-xs underline text-[color:var(--cv-color-primary)]"
            aria-expanded={expanded}
            onClick={() => setExpanded((v) => !v)}
            data-testid={`disclosure-summary-toggle-${disclosureKey}`}
          >
            {expanded ? "Hide" : "Show"}
          </button>
          <GuidanceHelp k="disclosure.collapsed.about" label="About this disclosure line" testId={`disclosure-summary-help-${disclosureKey}`} />
        </div>
      ) : null}
      <div className="whitespace-pre-wrap text-sm" data-testid={`disclosure-body-${disclosureKey}`}>
        {d.body}
      </div>
      <p className="text-xs text-muted-foreground" data-testid={`disclosure-version-${disclosureKey}`}>
        Version {d.version}
      </p>
      {accepted ? (
        <p className="text-sm" data-testid={`disclosure-accepted-${disclosureKey}`}>
          You accepted version {d.version} of this disclosure.
        </p>
      ) : (
        <div className="space-y-2">
          <Button data-testid={`button-disclosure-accept-${disclosureKey}`} disabled={accept.isPending} onClick={() => accept.mutate()}>
            I have read this and accept it
          </Button>
          {accept.isError ? (
            <p className="text-sm text-destructive" data-testid={`disclosure-accept-error-${disclosureKey}`}>
              {interpolate(guidanceBody(guide, "disclosure.notice.accept_failed"), { reason: (accept.error as Error).message })}
            </p>
          ) : null}
        </div>
      )}
    </section>
  );
}

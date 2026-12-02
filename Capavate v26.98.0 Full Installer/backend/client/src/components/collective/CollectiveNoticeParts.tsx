/**
 * v26.94.0 (B-WD-6, B-WD-9, M2, M3) — two small parts shared by the three notice boxes (the Collective entry screen's
 * two notices and the Profile upload card's notice): the "notice unavailable" state with a Retry, and the scroll cue
 * shown only while a notice's scroll area holds more text than it shows. The boxes themselves stay in their files.
 */
import { useCallback, useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { guidanceBody, guidanceTitle, useGuidance } from "@/lib/guidance";
import { waveDSeedWords } from "@/lib/legalNoticeSeed";
import { isServedUnavailableNotice, type CollectiveLegalCopy, type CollectiveLegalCopySlot } from "@shared/collectiveLegalCopy";

const NOTICE_UNAVAILABLE_KEY = "collective.legal.notice_unavailable";

/** The notice could not be shown (retired with no approved successor, or missing from the answer): this step is paused
 *  until it can be. The words come from the server's copy when it sent them, else the approved record, else its seed. */
export function NoticeUnavailable({
  slot,
  copy,
  onRetry,
  retrying = false,
}: {
  slot: CollectiveLegalCopySlot;
  copy?: CollectiveLegalCopy;
  onRetry?: () => void;
  retrying?: boolean;
}) {
  /* Lead confirmation of 725fec6e — the server's words only when they are text; otherwise the seeded words. */
  const fromServer = isServedUnavailableNotice(copy, slot) ? copy : null;
  const guide = useGuidance(fromServer ? [] : [NOTICE_UNAVAILABLE_KEY]);
  const seed = waveDSeedWords(NOTICE_UNAVAILABLE_KEY);
  const recordTitle: unknown = guidanceTitle(guide, NOTICE_UNAVAILABLE_KEY, seed?.title ?? undefined);
  const recordBody: unknown = guidanceBody(guide, NOTICE_UNAVAILABLE_KEY, seed?.body);
  const title = fromServer ? fromServer.title : typeof recordTitle === "string" ? recordTitle : seed?.title ?? null;
  const body = fromServer ? fromServer.body : typeof recordBody === "string" && recordBody.trim() ? recordBody : seed?.body;
  return (
    <div
      role="alert"
      className="mb-4 rounded-md border p-3 text-[12px] leading-relaxed break-words"
      style={{ background: "var(--cv-warn-bg, #fffbeb)", borderColor: "var(--cv-warn-border, #fde68a)", color: "var(--cv-warn-text, #92400e)" }}
      data-testid={`notice-unavailable-${slot}`}
    >
      {title && <p className="text-xs font-semibold">{title}</p>}
      <p className="mt-1">{body}</p>
      {onRetry && (
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="mt-2 h-8"
          onClick={onRetry}
          disabled={retrying}
          data-testid={`button-notice-retry-${slot}`}
        >
          <RefreshCw className={`mr-1.5 h-3.5 w-3.5 ${retrying ? "animate-spin" : ""}`} />
          Retry
        </Button>
      )}
    </div>
  );
}

/** True while the element's content is taller than its box. Integrated walkthrough fix — the measurement follows the
 *  element itself: the returned callback ref records the node when it mounts (which may be long after the text
 *  arrived, e.g. once the clause has loaded), and the measure runs then, whenever the box or its content is resized
 *  (a phone width, a reflow) and whenever `dep` (the text) changes. When the node goes away the cue is off. */
export function useScrollOverflow<T extends HTMLElement>(dep: unknown): [(node: T | null) => void, boolean] {
  const [node, setNode] = useState<T | null>(null);
  const [overflows, setOverflows] = useState(false);
  const ref = useCallback((el: T | null) => setNode(el), []);
  useEffect(() => {
    if (!node) {
      setOverflows(false);
      return;
    }
    const measure = () => setOverflows(node.scrollHeight > node.clientHeight + 1);
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    ro.observe(node);
    for (const child of Array.from(node.children)) ro.observe(child);
    return () => ro.disconnect();
  }, [node, dep]);
  return [ref, overflows];
}

/** The small visible cue under a scroll area that holds more text than it shows. */
export function NoticeScrollCue({ show, testId }: { show: boolean; testId: string }) {
  if (!show) return null;
  return (
    <p className="mt-1 text-[11px] text-slate-500" aria-hidden="true" data-testid={testId}>
      Scroll to read the full notice
    </p>
  );
}

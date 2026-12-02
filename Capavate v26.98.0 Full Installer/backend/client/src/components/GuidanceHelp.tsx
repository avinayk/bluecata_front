/**
 * MSPV Wave 5 · GC (LD-W5-14) — a focusable help control that reads ONE
 * guidance record.
 *
 * `HelpTip`'s trigger is deliberately unfocusable (tabIndex -1) for the shipped
 * field labels; a new control needs one a keyboard user can reach. This is a
 * native button (Enter and Space by the browser) with `aria-expanded`, toggling
 * a text region that stays mounted (the `hidden` attribute while closed).
 *
 * It renders NOTHING — no icon, no text — while the record is loading, missing,
 * not approved or unreadable: `GET /api/guidance` answers approved records only
 * and lists the rest under `missing`, so a draft record shows no control and no
 * "unavailable" marker until the owner approves the release drafts.
 *
 * Never place it inside a tab trigger, a button or a link (reachability rule R3).
 */
import { useId, useState } from "react";
import { Info } from "lucide-react";
import type { SessionAudience } from "@shared/guidanceKeys";
import { useGuidance } from "@/lib/guidance";

export interface GuidanceHelpProps {
  /** The guidance key whose approved body is shown. */
  k: string;
  /** The control's accessible name. */
  label?: string;
  audience?: SessionAudience;
  testId?: string;
}

export function GuidanceHelp({ k, label = "About this panel", audience, testId }: GuidanceHelpProps) {
  const g = useGuidance([k], audience ? { audience } : {});
  const [open, setOpen] = useState(false);
  const regionId = useId();
  const record = g.status === "ready" ? g.records[k] : undefined;
  if (!record) return null;
  const id = testId ?? `guidance-help-${k.replace(/[^a-z0-9]+/g, "-")}`;
  return (
    <span className="guidance-help inline-flex flex-col align-middle" data-testid={id}>
      <button
        type="button"
        className="inline-flex h-5 w-5 items-center justify-center rounded-full text-[color:var(--cv-color-primary)] focus-visible:outline focus-visible:outline-2"
        aria-expanded={open}
        aria-controls={regionId}
        onClick={(e) => { e.stopPropagation(); setOpen((v) => !v); }}
        onKeyDown={(e) => e.stopPropagation()}
        data-testid={`${id}-toggle`}
      >
        <Info className="h-3.5 w-3.5" aria-hidden="true" />
        <span className="sr-only">{label}</span>
      </button>
      <span
        id={regionId}
        role="note"
        hidden={!open}
        className={`mt-1 ${open ? "block" : "hidden"} max-w-md rounded-md border bg-[var(--cv-color-surface-2,#f6f7f9)] p-2 text-xs font-normal leading-relaxed text-[color:var(--cv-color-navy)]`}
        data-testid={`${id}-text`}
      >
        {record.body}
      </span>
    </span>
  );
}

export default GuidanceHelp;

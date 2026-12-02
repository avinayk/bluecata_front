/**
 * MSPV Wave 0 · W0-08 phase 2 · the detail-tab lessons read from guidance.
 *
 * The SPV detail tabs pass an SPV_EDU sentence to their Edu box. This names
 * the guidance record for that sentence (spv_edu.<name in snake case>, the key
 * scripts/guidance/extract_seed.mjs gave it) and shows the approved record
 * instead. Anything else passed to the box is shown as it is.
 *
 * The wind-down checklist is the structured record spv_edu.wind_down_checklist
 * (a JSON list of steps, seeded from WIND_DOWN_CHECKLIST).
 */
import type { ReactNode } from "react";
import { GUIDANCE_UNAVAILABLE_TEXT, GuidanceText, useGuidance } from "./guidance";
import { interpolateGuidance } from "@shared/guidanceKeys";
import { SPV_EDU } from "./spvEducation";

const snake = (name: string) => name.replace(/([a-z0-9])([A-Z])/g, "$1_$2").toLowerCase();

/** The record key of an SPV_EDU sentence, or null for anything that is not one. */
export function spvEduGuidanceKey(content: ReactNode): string | null {
  if (typeof content !== "string") return null;
  for (const [name, text] of Object.entries(SPV_EDU)) if (text === content) return `spv_edu.${snake(name)}`;
  return null;
}

export function SpvEduText({ children, collapsible = false }: { children: ReactNode; collapsible?: boolean }) {
  const key = spvEduGuidanceKey(children);
  if (key && collapsible) return <SpvEduDetails k={key} />;
  return key ? <GuidanceText k={key} /> : <>{children}</>;
}

const ABBREVIATIONS = new Set(["e.g", "i.e", "etc", "inc", "ltd", "corp", "co", "no", "vs", "mr", "mrs", "ms", "dr", "st", "u.s", "u.k", "approx"]);

/**
 * MSPV Wave 5 (LD-W5-10) — the first sentence of a body and the rest, so that
 * `first + rest` is exactly the body. A full stop after a known abbreviation or a
 * single letter does not end a sentence. Null when the body is one sentence.
 */
export function splitFirstSentence(body: string): { first: string; rest: string } | null {
  const re = /[.?!](?=\s+["\u201C(]?[A-Z0-9])/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(body)) !== null) {
    const before = body.slice(0, m.index);
    const word = (before.match(/([A-Za-z.]+)$/)?.[1] ?? "").toLowerCase();
    if (m[0] === "." && (word.length === 1 || ABBREVIATIONS.has(word))) continue;
    const first = body.slice(0, m.index + 1);
    const rest = body.slice(m.index + 1);
    return rest.trim() ? { first, rest } : null;
  }
  return null;
}

/**
 * MSPV Wave 5 (LD-W5-10) — an approved SPV_EDU record as a disclosure: the first
 * sentence is the `summary`, the rest of the body follows inside the same
 * `details`, so the whole approved body is in the DOM (closed by default). A
 * one-sentence body renders as plain text; nothing while loading; the
 * unavailable literal, unchanged, when the record cannot be read.
 */
function SpvEduDetails({ k }: { k: string }) {
  const g = useGuidance([k]);
  if (g.status === "loading") return null;
  const record = g.records[k];
  if (!record) return <>{GUIDANCE_UNAVAILABLE_TEXT}</>;
  const body = interpolateGuidance(record.body);
  const parts = splitFirstSentence(body);
  if (!parts) return <>{body}</>;
  return (
    <details className="spv-edu-details" data-testid="spv-edu-details">
      <summary className="cursor-pointer" data-testid="spv-edu-summary">{parts.first}</summary>
      {parts.rest}
    </details>
  );
}

const WIND_DOWN_KEY = "spv_edu.wind_down_checklist";

/** The steps of an approved checklist record, or null when its body is not a list of text. */
function checklistItems(body: string): string[] | null {
  try {
    const parsed: unknown = JSON.parse(body);
    return Array.isArray(parsed) && parsed.every((s) => typeof s === "string") ? parsed : null;
  } catch {
    return null;
  }
}

/**
 * Renders the wind-down checklist steps from their guidance record through
 * the caller's list. Nothing while loading; the unavailable literal when the
 * record cannot be read or is not a list.
 */
export function SpvWindDownChecklist({ render }: { render: (items: string[]) => ReactNode }) {
  const g = useGuidance([WIND_DOWN_KEY]);
  if (g.status === "loading") return null;
  const record = g.records[WIND_DOWN_KEY];
  const items = record ? checklistItems(record.body) : null;
  if (!items) return <p className="text-sm" data-testid="text-spv-winddown-checklist-unavailable">{GUIDANCE_UNAVAILABLE_TEXT}</p>;
  return <>{render(items)}</>;
}

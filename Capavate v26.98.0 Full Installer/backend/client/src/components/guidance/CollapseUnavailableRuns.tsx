/**
 * Wave 6 · CAP-25 · collapses repeated "guidance not available" sentences.
 *
 * When several adjacent help paragraphs each fall back to the one unavailable sentence, the screen would print it
 * over and over. Placed as the first child of a container, this hidden marker looks at the container's later
 * element children: in each run of consecutive non-interactive children whose whole text is the unavailable
 * sentence, the first stays visible and every later one is hidden with `display: none` and marked
 * `data-guidance-repeat`. Nothing is unmounted and no text changes, so the screen still says the guidance is not
 * available, and a record that arrives later shows its paragraph again (a MutationObserver recomputes the runs).
 */
import { useLayoutEffect, useRef } from "react";
import { GUIDANCE_UNAVAILABLE_TEXT } from "@/lib/guidance";

const INTERACTIVE = "a, button, input, select, textarea, label";

function isUnavailable(el: Element): boolean {
  if (el.matches(INTERACTIVE) || el.querySelector(INTERACTIVE) || el.getAttribute("role") === "alert") return false;
  return (el.textContent ?? "").trim() === GUIDANCE_UNAVAILABLE_TEXT;
}

/** Clears the marks this component set and hides each later repeat in a run of unavailable siblings after `marker`. */
export function collapseUnavailableRuns(marker: Element): void {
  let inRun = false;
  for (let el = marker.nextElementSibling; el; el = el.nextElementSibling) {
    if (!(el instanceof HTMLElement)) { inRun = false; continue; }
    if (el.hasAttribute("data-guidance-repeat")) { el.removeAttribute("data-guidance-repeat"); el.style.removeProperty("display"); }
    if (!isUnavailable(el)) { inRun = false; continue; }
    if (inRun) { el.style.display = "none"; el.setAttribute("data-guidance-repeat", ""); }
    inRun = true;
  }
}

export default function CollapseUnavailableRuns() {
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const marker = ref.current;
    const parent = marker?.parentElement;
    if (!marker || !parent) return undefined;
    collapseUnavailableRuns(marker);
    /* attributes are not observed, so the marks written above never trigger another pass */
    const observer = new MutationObserver(() => collapseUnavailableRuns(marker));
    observer.observe(parent, { childList: true, subtree: true, characterData: true });
    return () => observer.disconnect();
  });
  return <span hidden data-guidance-collapse="" ref={ref} />;
}

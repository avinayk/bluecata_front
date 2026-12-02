/**
 * Release 26.98.0 · the note shown where money is recorded on a wound-down vehicle.
 *
 * A wound-down vehicle still accepts a commitment, a capital call and a distribution, so that money which comes in
 * or goes out afterwards can be recorded. This note says so, with an example, above each control that records such
 * money. It is one component with one stored line, so the places that show it cannot drift apart.
 *
 * `show` is true only on a wound-down vehicle. When it is false nothing is drawn and the text is not requested.
 * `look` matches the note to its neighbours: the lesson box of the tabbed vehicle page, the note box of the older
 * vehicle page, or a plain bordered block in the managed distribution form. The whole text is always visible.
 */
import { usePartnerText } from "@/lib/partnerWorkspaceText";

const LOOK = {
  tab: { className: "mt-3 rounded-md p-3 text-xs leading-relaxed", style: { background: "rgba(4,30,65,0.05)", border: "1px solid rgba(4,30,65,0.15)", color: "var(--cv-color-navy)" } },
  page: { className: "text-xs rounded border border-slate-300 bg-slate-50 p-2 text-slate-800", style: undefined },
  panel: { className: "rounded border p-3 text-sm", style: undefined },
} as const;

export function WoundDownMoneyNote({ show, look, testId }: { show: boolean; look: keyof typeof LOOK; testId: string }) {
  const text = usePartnerText(["vehicle.wound_down.money_note"], show);
  if (!show) return null;
  return (
    <div role="note" className={LOOK[look].className} style={LOOK[look].style} data-testid={testId}>
      <div className="font-medium">{text.title("vehicle.wound_down.money_note")}</div>
      <div>{text.body("vehicle.wound_down.money_note")}</div>
    </div>
  );
}

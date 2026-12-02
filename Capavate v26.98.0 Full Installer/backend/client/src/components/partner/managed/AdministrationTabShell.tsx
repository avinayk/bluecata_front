/**
 * MSPV Wave 1 · W1-18 · the Administration tab shell.
 *
 * A left rail of ten panels in lifecycle order and the one panel chosen on
 * the right. The shell owns the rail, the choice and the empty state; each
 * panel is mounted from adminPanelSlots.ts and owns its own data. Every
 * sentence comes from a guidance record: the introduction and the line shown
 * for a panel that has not shipped. The rail labels are names, not sentences.
 */
import { useState } from "react";
import { GuidanceText } from "@/lib/guidance";
import { ADMIN_PANEL_SLOTS, PANEL_WRITE_CAPABILITY, type AdminPanelKey, type AdminPanelSlots } from "./adminPanelSlots";
import { useVehicleCapabilities } from "./useVehicleCapabilities";
import { GuidanceHelp } from "@/components/GuidanceHelp"; /* MSPV Wave 5 (LD-W5-14) */
import { useVehicleTabNavigator } from "../vehicleTabNavigation"; /* MSPV Wave 5 (LD-W5-13) */
import { closingEvaluationOf, closingProgress, useClosingRead } from "./closingQuery"; /* MSPV Wave 5 (LD-W5-12) */

export const ADMIN_PANEL_RAIL: ReadonlyArray<{ key: AdminPanelKey; label: string }> = [
  { key: "checklist", label: "Checklist" },
  { key: "documents", label: "Documents" },
  { key: "closing", label: "Closing" },
  { key: "fees", label: "Fees" },
  { key: "reports", label: "Reports" },
  { key: "filings", label: "Filings" },
  { key: "minute_book", label: "Minute book" },
  { key: "ledger", label: "Ledger" },
  { key: "tax", label: "Tax" },
  { key: "distributions", label: "Distributions" },
  { key: "wind_down", label: "Wind-down" },
  { key: "operations", label: "Operations" },
];

/* MSPV Wave 5 (LD-W5-12) — the rail as rendered: the same twelve panels in the same order, with three phase
   headings and the Closing readiness badge between them. Headings and the badge are not buttons. */
export const ADMIN_RAIL_PHASES: ReadonlyArray<{ before: AdminPanelKey; label: string }> = [
  { before: "checklist", label: "Prepare" },
  { before: "fees", label: "Run" },
  { before: "wind_down", label: "End" },
];

export type AdminRailItem =
  | { kind: "heading"; label: string }
  | { kind: "panel"; panel: { key: AdminPanelKey; label: string } }
  | { kind: "closing_badge" };

export function buildAdminRailItems(): AdminRailItem[] {
  const items: AdminRailItem[] = [];
  for (const panel of ADMIN_PANEL_RAIL) {
    const phase = ADMIN_RAIL_PHASES.find((h) => h.before === panel.key);
    if (phase) items.push({ kind: "heading", label: phase.label });
    items.push({ kind: "panel", panel });
    if (panel.key === "closing") items.push({ kind: "closing_badge" });
  }
  return items;
}

const ADMIN_RAIL_ITEMS = buildAdminRailItems();

/** The Closing panel's readiness on the rail, from the shared closing read; nothing on any failure or other shape. */
export function ClosingReadinessBadge({ spvId }: { spvId: string }) {
  const q = useClosingRead<unknown>(spvId);
  const ev = q.isSuccess ? closingEvaluationOf(q.data) : null;
  if (!ev) return null;
  const p = closingProgress(ev);
  return (
    <span className="-mt-1 px-3 pb-1 text-[11px] text-[var(--cv-color-text-muted)]" data-testid="admin-rail-closing-badge" data-ready={ev.ready ? "true" : "false"}>
      {`${p.satisfied} of ${p.applicable} satisfied`}
    </span>
  );
}

export const ADMIN_INTRO_KEY = "managed.admin.intro";
export const ADMIN_PANEL_LATER_KEY = "managed.admin.panel_later";

interface Props {
  spvId: string;
  canWrite: boolean;
  onChanged?: () => void;
  /** Whether the vehicle is wound down; handed on to the panel. */
  vehicleWoundDown?: boolean;
  /** Defaults to the slots the groups mount; a test passes its own. */
  slots?: AdminPanelSlots;
}

export default function AdministrationTabShell({ spvId, canWrite, onChanged, vehicleWoundDown, slots = ADMIN_PANEL_SLOTS }: Props) {
  const firstBuilt = ADMIN_PANEL_RAIL.find((p) => slots[p.key]) ?? ADMIN_PANEL_RAIL[0];
  const [selected, setSelected] = useState<AdminPanelKey>(firstBuilt.key);
  const Panel = slots[selected];
  const { can: firmCan } = useVehicleCapabilities(spvId);
  /* LD-W4-B35 (D-W3-FR3-1, review C C4): the predicate a panel receives is seat-aware, so `panelCan` cannot admit a
     read-only seat through a cached capability list; the firm's capability list alone decides nothing a seat may do. */
  const can = (capability: string): boolean => canWrite && firmCan(capability);
  /* W2-12: a panel may write only when the presentation flag allows it and the acting firm holds its capability. */
  const panelCanWrite = canWrite && firmCan(PANEL_WRITE_CAPABILITY[selected]);
  /* MSPV Wave 5 (LD-W5-13): the vehicle page's tab selector, registered by SpvDetailTabs; undefined when not mounted there. */
  const navigateVehicleTab = useVehicleTabNavigator(spvId);

  return (
    <div data-testid="admin-shell">
      <div
        className="mb-3 rounded-md p-3 text-xs leading-relaxed"
        style={{ background: "rgba(4,30,65,0.05)", border: "1px solid rgba(4,30,65,0.15)", color: "var(--cv-color-navy)" }}
        data-testid="admin-intro"
      >
        <GuidanceText k={ADMIN_INTRO_KEY} />
        <GuidanceHelp k="administration.phases.about" label="About the phases" audience="partner" testId="admin-phases-help" />
      </div>
      <div className="flex flex-col gap-4 md:flex-row">
        <nav aria-label="Administration panels" className="flex shrink-0 flex-row flex-wrap gap-1 md:w-44 md:flex-col" data-testid="admin-rail">
          {ADMIN_RAIL_ITEMS.map((item) => {
            if (item.kind === "heading") {
              return (
                <span key={`heading-${item.label}`} className="mt-2 px-3 text-[10px] font-semibold uppercase tracking-wide text-[var(--cv-color-text-muted)] first:mt-0" data-testid={`admin-rail-phase-${item.label.toLowerCase()}`}>
                  {item.label}
                </span>
              );
            }
            if (item.kind === "closing_badge") return <ClosingReadinessBadge key="closing-badge" spvId={spvId} />;
            const p = item.panel;
            return (
            <button
              key={p.key}
              type="button"
              onClick={() => setSelected(p.key)}
              aria-current={selected === p.key ? "page" : undefined}
              data-testid={`admin-rail-${p.key}`}
              className={`rounded-md px-3 py-2 text-left text-sm ${selected === p.key ? "font-semibold" : ""}`}
              style={{
                background: selected === p.key ? "rgba(4,30,65,0.10)" : "transparent",
                color: "var(--cv-color-navy)",
              }}
            >
              {p.label}
            </button>
            );
          })}
        </nav>
        <section className="min-w-0 flex-1" aria-live="polite" data-testid={`admin-panel-${selected}`}>
          {Panel ? (
            <Panel spvId={spvId} canWrite={panelCanWrite} onChanged={onChanged} vehicleWoundDown={vehicleWoundDown} onNavigateVehicleTab={navigateVehicleTab} onNavigate={setSelected} can={can} />
          ) : (
            <p className="text-sm" style={{ color: "var(--cv-color-navy)" }} data-testid="admin-panel-later">
              <GuidanceText k={ADMIN_PANEL_LATER_KEY} />
            </p>
          )}
        </section>
      </div>
    </div>
  );
}

/**
 * MSPV Wave 5 · GC (LD-W5-10) — the four-group switch above the vehicle tabs.
 *
 * Inserted immediately before `TabsList` in `SpvDetailTabs`. The groups and the
 * tabs listed under each caption are DERIVED at render from the triggers'
 * shipped `data-spv-tab-group` attributes, read from the tab list that follows
 * this element, so a trigger added later with a group attribute is listed
 * without an edit here. Only the four captions are literals.
 *
 * The selected group is the group of the active tab, read from the triggers'
 * Radix `data-state` (the tabs are uncontrolled, SPV-BUG-3, so there is no
 * value to read). Choosing a group activates that group's first trigger. The parent puts the selected group on `TabsList`
 * as `data-spv-selected-group`, and `wave5-vehicle-console.css` hides (never
 * unmounts) the triggers of the other groups. Every trigger stays mounted.
 *
 * The group buttons are plain buttons with `aria-pressed`, deliberately not
 * `role="tab"`: the tablist's tabs are the triggers, and the colour-contrast
 * pin counts those alone.
 */
import { useLayoutEffect, useRef, useState } from "react";
import { GuidanceHelp } from "@/components/GuidanceHelp";
import { activateTabTrigger } from "./vehicleTabNavigation";

export const TAB_GROUP_CAPTIONS: Readonly<Record<string, string>> = {
  vehicle: "The Vehicle",
  money: "The Money",
  paperwork: "The Paperwork",
  lifecycle: "Lifecycle",
};

const TRIGGER_TESTID_PREFIX = "spv-tab-";

export interface DerivedTabGroup {
  group: string;
  caption: string;
  tabs: Array<{ value: string; label: string }>;
}

/** The groups in first-appearance order, from the triggers of one tab list. */
export function deriveTabGroups(list: Element | null): DerivedTabGroup[] {
  if (!list) return [];
  const groups: DerivedTabGroup[] = [];
  for (const el of Array.from(list.querySelectorAll<HTMLElement>('[role="tab"][data-spv-tab-group]'))) {
    const group = el.getAttribute("data-spv-tab-group") ?? "";
    const testid = el.getAttribute("data-testid") ?? "";
    if (!group || !testid.startsWith(TRIGGER_TESTID_PREFIX)) continue;
    const value = testid.slice(TRIGGER_TESTID_PREFIX.length);
    let entry = groups.find((g) => g.group === group);
    if (!entry) {
      /* A group with no caption here is still listed, by its own key, so none of its tabs is ever unreachable. */
      entry = { group, caption: TAB_GROUP_CAPTIONS[group] ?? group, tabs: [] };
      groups.push(entry);
    }
    entry.tabs.push({ value, label: (el.textContent ?? "").trim() });
  }
  return groups;
}

const sameGroups = (a: DerivedTabGroup[], b: DerivedTabGroup[]) => JSON.stringify(a) === JSON.stringify(b);

/** The value of the active trigger in one tab list, or null. */
export function activeTabOf(list: Element | null): string | null {
  const el = list?.querySelector<HTMLElement>('[role="tab"][data-state="active"]');
  const testid = el?.getAttribute("data-testid") ?? "";
  return testid.startsWith(TRIGGER_TESTID_PREFIX) ? testid.slice(TRIGGER_TESTID_PREFIX.length) : null;
}

interface Props {
  /** Reports the group of the active tab, or null while no group can be derived. */
  onSelectedGroup: (group: string | null) => void;
}

export default function TabGroupSwitch({ onSelectedGroup }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [groups, setGroups] = useState<DerivedTabGroup[]>([]);
  const [activeTab, setActiveTab] = useState<string | null>(null);

  useLayoutEffect(() => {
    const list = ref.current?.nextElementSibling ?? null;
    const derived = deriveTabGroups(list);
    setGroups((prev) => (sameGroups(prev, derived) ? prev : derived));
    setActiveTab(activeTabOf(list));
  });

  /* The tab list re-renders on a tab change without re-rendering this element, so its triggers' state is watched. */
  useLayoutEffect(() => {
    const list = ref.current?.nextElementSibling ?? null;
    if (!list || typeof MutationObserver === "undefined") return;
    const observer = new MutationObserver(() => setActiveTab(activeTabOf(list)));
    observer.observe(list, { subtree: true, attributes: true, attributeFilter: ["data-state"] });
    return () => observer.disconnect();
  }, []);

  const selected = groups.find((g) => g.tabs.some((t) => t.value === activeTab))?.group ?? null;
  useLayoutEffect(() => { onSelectedGroup(selected); }, [selected, onSelectedGroup]);

  return (
    <div ref={ref} className="spv-tab-group-switch mb-2" data-testid="spv-tab-group-switch">
      {groups.length > 0 ? (
        <div className="flex items-start gap-2">
          <div className="grid flex-1 grid-cols-2 gap-1 rounded-md bg-[var(--cv-color-surface-2,#f1f4f8)] p-1 md:grid-cols-4">
            {groups.map((g) => (
              <button
                key={g.group}
                type="button"
                aria-pressed={selected === g.group}
                className={`rounded-md px-3 py-2 text-left text-[color:var(--cv-color-navy)] ${selected === g.group ? "bg-white font-semibold shadow-sm" : ""}`}
                onClick={() => {
                  const first = g.tabs[0];
                  const list = ref.current?.nextElementSibling ?? null;
                  if (first && list && selected !== g.group) {
                    activateTabTrigger(list.querySelector<HTMLElement>(`[role="tab"][data-testid="${TRIGGER_TESTID_PREFIX}${first.value}"]`));
                  }
                }}
                data-testid={`spv-tab-group-switch-${g.group}`}
              >
                <span className="block text-sm">{g.caption}</span>
                <span className="block text-[11px] font-normal text-[var(--cv-color-text-muted)]" data-testid={`spv-tab-group-switch-${g.group}-tabs`}>
                  {g.tabs.map((t) => t.label).join(" · ")}
                </span>
              </button>
            ))}
          </div>
          <GuidanceHelp k="vehicle.console.about" audience="partner" testId="spv-tab-group-switch-help" />
        </div>
      ) : null}
    </div>
  );
}

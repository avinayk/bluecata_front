/**
 * MSPV Wave 5 · GC (LD-W5-13) — the vehicle page's tab selector, reachable from
 * the Administration tab's panels.
 *
 * `SpvDetailTabs` registers its selector for its vehicle; `AdministrationTabShell` reads it here and hands it to the
 * panel it mounts as `onNavigateVehicleTab`, so a "Fix in …" button in the
 * Closing panel can switch the vehicle page to the tab where the item is
 * resolved. A registry rather than a new prop on the shell's mount, because the
 * mount line `<AdministrationTabShell spvId={spvId} canWrite={canManagedWrite}
 * onChanged={onChanged} />` is pinned byte for byte by
 * `AdministrationTabShell.test.tsx`; and rather than a context provider, because
 * a provider would wrap existing JSX. Nothing is registered for a vehicle whose
 * tabs are not mounted, so the hook answers undefined and no button is shown.
 *
 * The vehicle tabs stay UNCONTROLLED Radix Tabs (`defaultValue`): SPV-BUG-3
 * (pinned by `wfix2c_spvbug3_click.test.ts`) depends on there being no `value=`
 * and no `onValueChange`. A tab is therefore selected the way a person selects
 * it, by activating its trigger: `activateTabTrigger` sends the trigger the
 * primary-button mouse-down Radix selects on, then moves focus to it.
 */
import { useSyncExternalStore } from "react";

export type VehicleTabNavigator = (tab: string) => void;

const navigators = new Map<string, VehicleTabNavigator>();
const listeners = new Set<() => void>();
const notify = () => { for (const l of Array.from(listeners)) l(); };

/** Registers the selector for one vehicle; the returned function removes it (an effect cleanup). */
export function registerVehicleTabNavigator(spvId: string, navigate: VehicleTabNavigator): () => void {
  navigators.set(spvId, navigate);
  notify();
  return () => {
    if (navigators.get(spvId) === navigate) {
      navigators.delete(spvId);
      notify();
    }
  };
}

const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

/** The registered selector for this vehicle, or undefined when its tabs are not mounted. */
export function useVehicleTabNavigator(spvId: string): VehicleTabNavigator | undefined {
  return useSyncExternalStore(subscribe, () => navigators.get(spvId), () => undefined);
}

/** Selects a Radix tab by activating its trigger, as a primary-button press would; focus moves to the trigger. */
export function activateTabTrigger(trigger: HTMLElement | null): boolean {
  if (!trigger || trigger.getAttribute("data-disabled") !== null) return false;
  if (trigger.getAttribute("data-state") !== "active") {
    trigger.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true, button: 0 }));
  }
  trigger.focus();
  /* Post-build review A: when the trigger sits in a tab group that was hidden a moment ago (the
     group switch follows the active tab), focus() above lands on a still-hidden element and the
     browser drops it on <body>. Focus once more after the group state has rendered. */
  if (typeof document !== "undefined" && document.activeElement !== trigger) {
    const again = () => { if (trigger.isConnected) trigger.focus(); };
    if (typeof requestAnimationFrame === "function") requestAnimationFrame(again);
    else setTimeout(again, 0);
  }
  return trigger.getAttribute("data-state") === "active";
}

/** The trigger of one tab of one vehicle's tab list, or null when that vehicle's tabs are not mounted. */
export function vehicleTabTrigger(spvId: string, tab: string): HTMLElement | null {
  const root = Array.from(document.querySelectorAll<HTMLElement>("[data-testid]")).find(
    (el) => el.getAttribute("data-testid") === `spv-tabs-${spvId}`,
  );
  return root?.querySelector<HTMLElement>(`[role="tab"][data-testid="spv-tab-${tab}"]`) ?? null;
}

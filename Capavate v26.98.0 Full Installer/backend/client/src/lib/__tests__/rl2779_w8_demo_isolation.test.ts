import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { buildDemoComputeOpts } from "../demoReconciliationFixture";
it("retains live utilities while excluding placeholder compute from sprint3", () => {
  const live = readFileSync("client/src/lib/sprint3.ts", "utf8");
  expect(live).not.toContain("export function buildDemoComputeOpts");
  expect(live).not.toContain("founder1");
  expect(live).toContain("export function emit");
  expect(live).toContain("export function runReconciliation");
});
it("admin demonstration has explicit fixture identity and cannot use a real company id", () => {
  const demo = buildDemoComputeOpts("live-company");
  expect(demo.companyId).toBe("demonstration-not-your-company");
  expect(demo.holders.every(holder => holder.name.startsWith("Demo"))).toBe(true);
  expect(readFileSync("client/src/pages/admin/Reconciliation.tsx", "utf8")).toContain("Demonstration data — not your company");
});

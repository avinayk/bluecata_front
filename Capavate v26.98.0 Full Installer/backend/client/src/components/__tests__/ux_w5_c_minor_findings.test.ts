/**
 * MSPV Wave 5 · GC — the partner sidebar split (LD-W5-15), the Compliance
 * console table classes and the investor entity form labels (LD-W5-16), read
 * from source so the assertion is on what ships.
 */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const src = (p: string) => readFileSync(resolve(process.cwd(), p), "utf8");

/** The partner workspace groups as [title, [href, label][]], from the source of CollectiveShell. */
function partnerGroups(): Array<[string, Array<[string, string]>]> {
  const s = src("client/src/components/CollectiveShell.tsx");
  const start = s.indexOf("const PARTNER_WORKSPACE_GROUPS");
  const end = s.indexOf("\n];", start);
  const block = s.slice(start, end);
  const out: Array<[string, Array<[string, string]>]> = [];
  const re = /title: "([^"]+)"|\{ href: "([^"]+)", label: "([^"]+)"/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(block)) !== null) {
    if (m[1]) out.push([m[1], []]);
    else out[out.length - 1][1].push([m[2], m[3]]);
  }
  return out;
}

/* The eleven hrefs and labels the shipped "DEALS & SPVs" group carried, literally. */
const SHIPPED_DEALS_AND_SPVS: Array<[string, string]> = [
  ["/collective/partner/pipeline", "Pipeline"],
  ["/collective/partner/add-portfolio-company", "Add Portfolio Company"],
  ["/collective/partner/spv-engine", "SPVs"],
  ["/collective/partner/review-queue", "Review queue"],
  ["/collective/partner/incoming-appointments", "Incoming appointments"],
  ["/collective/partner/spv-templates", "SPV Templates"],
  ["/collective/partner/learning/first-managed-vehicle", "Learning"],
  ["/collective/partner/clients", "Clients"],
  ["/collective/partner/contacts", "Contacts (CRM)"],
  ["/collective/partner/portfolio", "Portfolio"],
  ["/collective/partner/relationships", "Relationship Map"],
];

describe("partner sidebar (LD-W5-15)", () => {
  it("splits DEALS & SPVs into DEALS and VEHICLES with every href and label unchanged", () => {
    const groups = partnerGroups();
    expect(groups.map(([t]) => t)).not.toContain("DEALS & SPVs");
    const deals = groups.find(([t]) => t === "DEALS")![1];
    const vehicles = groups.find(([t]) => t === "VEHICLES")![1];
    expect(deals.map(([, l]) => l)).toEqual(["Pipeline", "Add Portfolio Company", "Clients", "Contacts (CRM)", "Portfolio", "Relationship Map"]);
    expect(vehicles.map(([, l]) => l)).toEqual(["SPVs", "SPV Templates", "Review queue", "Incoming appointments", "Learning"]);
    expect([...deals, ...vehicles].sort()).toEqual([...SHIPPED_DEALS_AND_SPVS].sort());
    expect(groups.findIndex(([t]) => t === "VEHICLES")).toBe(groups.findIndex(([t]) => t === "DEALS") + 1);
  });
});

describe("Compliance console table (LD-W5-16)", () => {
  it("has a minimum width and a sticky first column, by class only", () => {
    const s = src("client/src/pages/admin/Console.tsx");
    expect(s).toContain('<table className="w-full min-w-[72rem] text-sm">');
    expect(s).toContain('<th className="px-2 sticky left-0 z-10 bg-background">Vehicle</th>');
    expect(s).toContain('<td className="px-2 py-1 align-top sticky left-0 z-10 bg-background"><span className="font-semibold">{r.name}</span>');
  });
});

describe("investor entity form labels (LD-W5-16)", () => {
  it("binds a visible Label to each field by htmlFor and id, from the same entity.label keys", () => {
    const s = src("client/src/pages/investor/Entities.tsx");
    for (const [id, key] of [
      ["entity-add-legal-name", "entity.label.legal_name"],
      ["entity-add-entity-kind", "entity.label.entity_kind"],
      ["entity-add-jurisdiction", "entity.label.jurisdiction"],
      ["entity-add-registration-number", "entity.label.registration_number"],
    ]) {
      expect(s).toContain(`<Label htmlFor="${id}" data-testid="${id}-label">{guidanceBody(guidance, "${key}")}</Label>`);
      expect(s).toMatch(new RegExp(`<(Input|select) id="${id}" aria-label=\\{guidanceBody\\(guidance, "${key.replace(/\./g, "\\.")}"\\)\\}`));
    }
  });
});

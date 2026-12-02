/**
 * WAVE 5 · W5-A — adminSections.ts behaviour: the fee-group active rule, the admin.nav.open
 * preference reader (garbage tolerated), Find a page synonyms, and the status summarisers
 * (a malformed body yields no line, so the card shows "status unavailable").
 */
import { describe, it, expect } from "vitest";
import * as fs from "node:fs";
import * as path from "node:path";
import {
  ADMIN_NAV_OPEN_STORAGE_KEY,
  ADMIN_STATUS_SOURCES,
  FEE_DEEP_LINK_TABS,
  feeNavActive,
  findAdminPages,
  readOpenSections,
  writeOpenSections,
  type FindableGroup,
} from "../adminSections";

/* The real adminNav, parsed from source (importing AppShell would pull the whole shell into a node test). */
function adminGroups(): FindableGroup[] {
  const src = fs.readFileSync(path.resolve(__dirname, "../../components/AppShell.tsx"), "utf8");
  const start = src.indexOf("export const adminNav");
  const block = src.slice(start, src.indexOf("\n];", start));
  const groups: FindableGroup[] = [];
  for (const line of block.split("\n")) {
    const k = line.match(/^\s*key: "([^"]+)",/);
    if (k) { groups.push({ key: k[1], title: "", items: [] }); continue; }
    const t = line.match(/^\s*title: "([^"]+)",/);
    if (t) { groups[groups.length - 1].title = t[1]; continue; }
    const i = line.match(/^\s*\{ href: "([^"]+)", label: "([^"]+)"/);
    if (i) (groups[groups.length - 1].items as Array<{ href: string; label: string }>).push({ href: i[1], label: i[2] });
  }
  return groups;
}

const FEE_ITEMS = ["/admin/fees", ...Object.keys(FEE_DEEP_LINK_TABS)];
const lit = (pathname: string, search: string) => FEE_ITEMS.filter((h) => feeNavActive(h, pathname, search) === true);

describe("fee-group active rule (LD-W5-01)", () => {
  it("is not consulted for any other href", () => {
    expect(feeNavActive("/admin/partners", "/admin/fees", "tab=payments")).toBeNull();
    expect(feeNavActive("/admin/mspv/fee-schedules", "/admin/mspv/fee-schedules", "")).toBeNull();
  });
  it.each([
    ["", "/admin/fees"],
    ["tab=source-map", "/admin/fees"],
    ["tab=overview", "/admin/fees"],
    ["tab=ledger-invoices", "/admin/fees"],
    ["tab=vehicle-fees", "/admin/fees/vehicle-fees"],
    ["tab=discounts-referrals", "/admin/fees/discounts-referrals"],
    ["tab=payments", "/admin/fees/money"],
    ["?tab=payments", "/admin/fees/money"],
    ["tab=payments&x=1", "/admin/fees/money"],
  ])("on /admin/fees with search %j exactly one item is lit: %s", (search, expected) => {
    expect(lit("/admin/fees", search)).toEqual([expected]);
  });
  it("follows the open tab when it changes", () => {
    expect(lit("/admin/fees", "tab=vehicle-fees")).toEqual(["/admin/fees/vehicle-fees"]);
    expect(lit("/admin/fees", "tab=config")).toEqual(["/admin/fees"]);
  });
  it("lights the deep link itself on its redirect path, and not Pricing & Payments", () => {
    for (const p of Object.keys(FEE_DEEP_LINK_TABS)) expect(lit(p, "")).toEqual([p]);
  });
  it("lights nothing in the fee group away from the console", () => {
    expect(lit("/admin/partners", "tab=payments")).toEqual([]);
  });
});

describe("admin.nav.open preference", () => {
  const mem = (value: string | null) => {
    const store: Record<string, string> = {};
    if (value !== null) store[ADMIN_NAV_OPEN_STORAGE_KEY] = value;
    return { store, getItem: (k: string) => (k in store ? store[k] : null), setItem: (k: string, v: string) => { store[k] = v; } };
  };
  it.each([
    [null, []],
    ["", []],
    ["not json", []],
    ["{\"capavate\":true}", []],
    ["42", []],
    ["null", []],
    ["[1, null, {}, \"bogus\", \"__proto__\"]", []],
    ["[\"spvs\", \"spvs\", \"legal\", \"nope\"]", ["spvs", "legal"]],
  ])("value %j reads as %j without throwing", (raw, expected) => {
    expect(readOpenSections(mem(raw as string | null))).toEqual(expected);
  });
  it("a storage that throws on read or write is tolerated", () => {
    const bad = { getItem: () => { throw new Error("denied"); }, setItem: () => { throw new Error("quota"); } };
    expect(readOpenSections(bad)).toEqual([]);
    expect(() => writeOpenSections(["home"], bad)).not.toThrow();
    expect(readOpenSections(null)).toEqual([]);
  });
  it("round-trips the section keys under the locked storage key", () => {
    const s = mem(null);
    writeOpenSections(["pricing", "platform"], s);
    expect(ADMIN_NAV_OPEN_STORAGE_KEY).toBe("admin.nav.open");
    expect(JSON.parse(s.store["admin.nav.open"])).toEqual(["pricing", "platform"]);
    expect(readOpenSections(s)).toEqual(["pricing", "platform"]);
  });
});

describe("Find a page (U3) over the real adminNav", () => {
  const groups = adminGroups();
  const hrefs = (q: string) => findAdminPages(q, groups).map((r) => r.href);
  it("parses the eight groups", () => {
    expect(groups).toHaveLength(8);
  });
  it('"refer" finds Consortium Applications and Discount codes & referrals', () => {
    expect(hrefs("refer")).toEqual(expect.arrayContaining(["/admin/consortium-applications", "/admin/fees/discounts-referrals"]));
  });
  it('"discount" and "coupon" find Discount codes & referrals', () => {
    expect(hrefs("discount")).toContain("/admin/fees/discounts-referrals");
    expect(hrefs("coupon")).toEqual(["/admin/fees/discounts-referrals"]);
    expect(hrefs("promo")).toContain("/admin/fees/discounts-referrals");
  });
  it('"K-1" (hyphen kept, as the owner types it) finds Tax packages (post-build review A)', () => {
    expect(hrefs("K-1")).toEqual(["/admin/tax-packages"]);
    expect(hrefs("schedule k-1")).toEqual(["/admin/tax-packages"]);
  });
  it('"launch" finds SPV launch check', () => {
    expect(hrefs("launch")).toEqual(["/admin/spv-launch-gate"]);
    expect(hrefs("launch check")).toEqual(["/admin/spv-launch-gate"]);
  });
  it('"contacts" and "CRM" find Investors (Contacts CRM)', () => {
    expect(hrefs("contacts")).toContain("/admin/investors");
    expect(hrefs("CRM")).toContain("/admin/investors");
  });
  it('"KYC" and "market data" find their pages', () => {
    expect(hrefs("KYC")).toContain("/admin/verification-providers");
    expect(hrefs("market data")).toContain("/admin/integrations");
  });
  it("matches by label and by section title, case-insensitive, and returns nothing for an empty query", () => {
    expect(hrefs("filing FEES")).toContain("/admin/mspv/fee-schedules");
    expect(hrefs("legal content")).toHaveLength(11);
    expect(hrefs("   ")).toEqual([]);
    expect(hrefs("zzzz-no-such-page")).toEqual([]);
  });
  it("each result carries its section title", () => {
    const r = findAdminPages("coupon", groups)[0];
    expect(r).toMatchObject({ label: "Discount codes & referrals", sectionTitle: "Pricing & Fees" });
  });
});

describe("status summarisers (LD-W5-03)", () => {
  const S = ADMIN_STATUS_SOURCES;
  it("produce a line from the documented shapes", () => {
    expect(S.partners.summarise([{ ok: true, partners: [], total: 5 }])).toBe("5 partners on record");
    expect(S.partners.summarise([{ total: 1 }])).toBe("1 partner on record");
    expect(S.collectiveApplications.summarise([{ items: [{ status: "submitted" }, { status: "reviewing" }, { status: "accepted" }], count: 3 }])).toBe("2 applications waiting for review");
    expect(S.consortiumApplications.summarise([{ rows: [], total: 2 }, { rows: [], total: 1 }])).toBe("3 applications waiting for review");
    expect(S.reviewQueue.summarise([{ ok: true, items: [{}] }])).toBe("1 open item");
    expect(S.schedulers.summarise([{ ok: true, schedulers: { off: true, jobs: [{}, {}] } }])).toBe("2 jobs · scheduled runs switched off");
    expect(S.complianceConsole.summarise([{ ok: true, console: { vehicles: { total: 0, rows: [] } } }])).toBe("0 managed vehicles");
    expect(S.discountCodes.summarise([{ models: [{ discountCodes: [{}, {}] }, { discountCodes: [] }, {}] }])).toBe("2 discount codes");
  });
  it("return null (status unavailable) for any malformed body", () => {
    for (const src of Object.values(S)) {
      for (const bad of [null, undefined, "x", 3, [], {}, { total: -1 }, { items: "x" }]) {
        expect(src.summarise(src.endpoints.map(() => bad))).toBeNull();
      }
    }
  });
  it("the console line is labelled managed vehicles (it counts managed_tier = 1 only)", () => {
    expect(S.complianceConsole.summarise([{ ok: true, console: { vehicles: { total: 4 } } }])).toContain("managed vehicles");
    /* Review A (post-build): the real wire shape is { ok, console } (operations/routes.ts); a top-level vehicles object is not it. */
    expect(S.complianceConsole.summarise([{ vehicles: { total: 4 } }])).toBeNull();
  });
});

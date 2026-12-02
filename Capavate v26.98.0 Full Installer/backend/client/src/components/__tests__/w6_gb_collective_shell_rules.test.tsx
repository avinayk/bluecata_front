/**
 * Wave 6 COL-03 and COL-04 — the Collective shell's gate exemptions and the
 * sidebar active rule.
 *
 * COL-03: the published legal pages are readable without membership: the two
 * exact paths and one document under /collective/legal/. Nothing else is newly
 * exempt (legal-looking siblings, deeper legal paths, the profile, the member
 * directory and meetings stay gated; the inbox stays exempt).
 *
 * COL-04: a nav item is active on its own page or a page beneath it, on a
 * segment boundary. Table-driven over every nav href in the shell source.
 */
import { describe, it, expect, vi } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

vi.mock("@/lib/queryClient", async () => {
  const actual = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  return { ...actual, apiRequest: vi.fn(async () => ({ json: async () => ({}) })) };
});

import {
  isMemberGateExempt,
  isNavItemActive,
  COLLECTIVE_NOTIFICATIONS_HREF,
  PARTNER_NOTIFICATIONS_HREF,
} from "@/components/CollectiveShell";

const SHELL = readFileSync(resolve(__dirname, "../CollectiveShell.tsx"), "utf8");
const NAV_HREFS = Array.from(
  new Set([
    ...Array.from(SHELL.matchAll(/href: "([^"]+)"/g)).map((m) => m[1]),
    COLLECTIVE_NOTIFICATIONS_HREF,
    PARTNER_NOTIFICATIONS_HREF,
  ]),
);

describe("Wave 6 COL-03 — legal pages are not behind the membership gate", () => {
  it.each([
    ["/collective/terms-of-service", true],
    ["/collective/privacy-policy", true],
    ["/collective/legal/member-agreement", true],
    ["/collective/legal/some-unknown-doc", true],
    ["/collective/legalish", false],
    ["/collective/legal", false],
    ["/collective/legal/", false],
    ["/collective/legal/a/b", false],
    ["/collective/terms-of-service/extra", false],
    ["/collective/privacy-policy-old", false],
    ["/collective/profile/u_1", false],
    ["/collective/members", false],
    ["/collective/meetings", false],
    ["/collective/dashboard", false],
    [COLLECTIVE_NOTIFICATIONS_HREF, true],
    ["/collective/membership", true],
    ["/collective/partner/dashboard", true],
    ["/syndicate/apply", true],
  ])("%s exempt = %s", (path, expected) => {
    expect(isMemberGateExempt(path)).toBe(expected);
  });
});

describe("Wave 6 COL-04 — sidebar active rule on a segment boundary", () => {
  it("the shell has nav hrefs to check", () => {
    expect(NAV_HREFS.length).toBeGreaterThan(30);
  });

  it.each(NAV_HREFS.map((h) => [h]))("%s is active on its own page", (href) => {
    expect(isNavItemActive(href, href)).toBe(true);
  });

  it("no nav item is active on another nav item's page unless that page is beneath it", () => {
    const wrong: string[] = [];
    for (const href of NAV_HREFS) {
      for (const other of NAV_HREFS) {
        if (other === href) continue;
        const beneath = href !== "/collective/dashboard" && other.startsWith(href + "/");
        if (isNavItemActive(other, href) !== beneath) wrong.push(`${href} on ${other}`);
      }
    }
    expect(wrong).toEqual([]);
  });

  it.each([
    ["/collective/members", "/collective/members", true],
    ["/collective/members/u_1", "/collective/members", true],
    ["/collective/membership", "/collective/members", false],
    ["/collective/membership-summary", "/collective/members", false],
    ["/collective/membership", "/collective/membership", true],
    ["/collective/membership-summary", "/collective/membership", true],
    ["/collective/meetings", "/collective/meetings", true],
    ["/collective/meetings-summary", "/collective/meetings", false],
    ["/collective/dashboard", "/collective/dashboard", true],
    ["/collective/dashboard/x", "/collective/dashboard", false],
    ["/collective/partner/clients/c_1", "/collective/partner/clients", true],
    ["/collective/partner/dashboard", "/collective/partner/dashboard", true],
  ])("location %s, href %s → %s", (location, href, expected) => {
    expect(isNavItemActive(location, href)).toBe(expected);
  });
});

import { describe, expect, it } from "vitest";
import { workspaceDashboard } from "../workspaceDashboard";

describe("S1 workspace dashboard routing without persona guessing", () => {
  it.each([
    ["/founder", "/founder/dashboard"],
    ["/founder/company", "/founder/dashboard"],
    ["/founder/rounds/new?draft=1#preview", "/founder/dashboard"],
    ["/founder/", "/founder/dashboard"],
    ["/investor/profile", "/investor/dashboard"],
    ["/admin/companies", "/admin/dashboard"],
    ["/collective", "/collective/dashboard"],
    ["/collective/dashboard", "/collective/dashboard"],
    ["/collective/partners", "/collective/dashboard"],
    ["/collective/partnerish", "/collective/dashboard"],
    ["/collective/partner", "/collective/partner/dashboard"],
    ["/collective/partner/managed-founders", "/collective/partner/dashboard"],
    ["/collective/partner?x=1#y", "/collective/partner/dashboard"],
  ])("%s resolves to %s", (path, result) => {
    expect(workspaceDashboard(path)).toBe(result);
  });
  it.each([
    "", " ", "/", "/settings", "/notifications", "/messages",
    "/ma-intel", "/syndicate/apply", "/auth/redeem", "/login", "/redeem",
    "/founder/login", "/investor/login", "/admin/login",
    "/collectives", "/founders", "/founder-invite", "/founder-old",
    "/admin-bridge", "/Founder", "/partner/pipeline", "/partner/login",
    "/partner/signup", "//evil.example", "https://evil.example/founder",
    "javascript:alert(1)",
  ])("preserves home fallback for non-workspace %s", (path) => {
    expect(workspaceDashboard(path)).toBe("/");
  });
});

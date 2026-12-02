/**
 * v23.4.11 Phase 1 (B-201) — Round-wizard "Upgrade to Pro" interstitial.
 *
 * Bug B-201: a Free-plan founder navigating to /founder/rounds/new was SILENTLY
 * redirected to /founder/subscribe with no explanation (and the header active
 * company snapped back to the auto-created Workspace). The fix replaces the
 * silent redirect with an explicit <UpgradeToProInterstitial> rendered in-place
 * by RoundNew when the active company is on a Free tier.
 *
 * The plan-tier decision lives in the pure `isPaidFounderPlan` helper, which is
 * unit-tested here against BOTH the server "code" form (founder_pro) and the
 * human label form ("Founder Pro") since the active-company billing layer emits
 * labels. The remaining assertions are source-grep checks (the repo convention,
 * mirroring v23.4.10 Phase 5) so a regression that reintroduces the silent
 * redirect, drops the testid, or stops wiring the interstitial fails loudly.
 */
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { isPaidFounderPlan } from "../UpgradeToProInterstitial";

const INTERSTITIAL_SRC = readFileSync(
  resolve(__dirname, "../UpgradeToProInterstitial.tsx"),
  "utf8",
);
const ROUNDNEW_SRC = readFileSync(
  resolve(__dirname, "../RoundNew.tsx"),
  "utf8",
);

describe("v23.4.11 Phase 1 (B-201) isPaidFounderPlan helper", () => {
  it("treats Free tiers (code + label) as NOT paid", () => {
    expect(isPaidFounderPlan("founder_free")).toBe(false);
    expect(isPaidFounderPlan("Founder Free")).toBe(false);
    expect(isPaidFounderPlan("free")).toBe(false);
    expect(isPaidFounderPlan("Free")).toBe(false);
  });

  it("treats null / undefined / empty as NOT paid (fail-closed)", () => {
    expect(isPaidFounderPlan(null)).toBe(false);
    expect(isPaidFounderPlan(undefined)).toBe(false);
    expect(isPaidFounderPlan("")).toBe(false);
    expect(isPaidFounderPlan("   ")).toBe(false);
  });

  it("treats Pro / Scale / Enterprise (code + label) as paid", () => {
    expect(isPaidFounderPlan("founder_pro")).toBe(true);
    expect(isPaidFounderPlan("Founder Pro")).toBe(true);
    expect(isPaidFounderPlan("founder_scale")).toBe(true);
    expect(isPaidFounderPlan("Founder Scale")).toBe(true);
    expect(isPaidFounderPlan("founder_enterprise")).toBe(true);
    expect(isPaidFounderPlan("Founder Enterprise")).toBe(true);
  });
});

describe("v23.4.11 Phase 1 (B-201) UpgradeToProInterstitial component", () => {
  it("exposes the required upgrade CTA testid", () => {
    expect(INTERSTITIAL_SRC).toContain(
      'data-testid="button-upgrade-active-company"',
    );
  });

  it("offers a back-to-dashboard secondary CTA", () => {
    expect(INTERSTITIAL_SRC).toContain('data-testid="button-back-to-dashboard"');
    expect(INTERSTITIAL_SRC).toContain('navigate("/founder/dashboard")');
  });

  it("primary CTA routes to /founder/subscribe (no auto-redirect)", () => {
    expect(INTERSTITIAL_SRC).toContain('navigate("/founder/subscribe")');
    // It must NOT auto-redirect on mount via <Redirect> — the whole point of
    // B-201 is that the founder stays put and is given a choice.
    expect(INTERSTITIAL_SRC).not.toMatch(/<Redirect\b/);
  });

  it("explains the gate with company name + plan label", () => {
    expect(INTERSTITIAL_SRC).toContain("Rounds require the Pro plan");
    expect(INTERSTITIAL_SRC).toContain("{safeCompanyName}");
    expect(INTERSTITIAL_SRC).toContain("{safePlanLabel}");
  });

  it("uses shadcn Card + Button primitives", () => {
    expect(INTERSTITIAL_SRC).toMatch(
      /from\s*"@\/components\/ui\/card"/,
    );
    expect(INTERSTITIAL_SRC).toMatch(
      /from\s*"@\/components\/ui\/button"/,
    );
  });
});

/* RL2779 W-9 (owner decision D-7, 2026-11-03) — AMENDED. The wizard is now free to
   build for every founder with a company; the paywall moved to registration
   (POST /api/rounds → 402). The v23.4.11 render-time interstitial is therefore no
   longer wired into RoundNew (the component above stays in the tree, untouched).
   B-201's intent is kept: the founder is never silently redirected — /founder/subscribe
   is reached only from the paywall dialog's explicit "Continue to subscribe". */
describe("v23.4.11 Phase 1 (B-201) RoundNew wiring — amended by RL2779 W-9 (D-7)", () => {
  it("no longer imports or renders the paid-plan interstitial", () => {
    expect(ROUNDNEW_SRC).not.toMatch(/import\s+UpgradeToProInterstitial/);
    expect(ROUNDNEW_SRC).not.toContain("<UpgradeToProInterstitial");
    expect(ROUNDNEW_SRC).not.toMatch(/!isPaidFounderPlan\(activePlan\)/);
  });

  it("still reads the active company via the shared active-company hook", () => {
    expect(ROUNDNEW_SRC).toContain("useActiveCompany(");
  });

  it("renders the paywall dialog and the free-to-build banner instead", () => {
    expect(ROUNDNEW_SRC).toContain("<RoundRegistrationPaywallDialog");
    expect(ROUNDNEW_SRC).toContain("FORMATION_FREE_BANNER");
  });

  it("does NOT silently redirect to /subscribe: the only navigation is the dialog's explicit continue", () => {
    const hits = ROUNDNEW_SRC.match(/navigate\(\s*["'`]\/founder\/subscribe/g) ?? [];
    expect(hits).toHaveLength(1);
    expect(ROUNDNEW_SRC).toMatch(/onContinue=\{\(\) => \{ setW9PaywallOpen\(false\); navigate\("\/founder\/subscribe"\); \}\}/);
    expect(ROUNDNEW_SRC).not.toMatch(/Redirect\s+to=["'`]\/founder\/subscribe/);
  });
});

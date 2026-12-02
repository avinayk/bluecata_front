/**
 * HP2670 — INVESTOR-FIRST HOME PAGE. Real `Home` mounted; rendered text asserted.
 *
 * Owner rulings under test: lead line as headline; audience order Partners →
 * Investors → Companies; partners APPLY, investors NOMINATE, founders REGISTER;
 * every CTA resolves to the single destination map; prices come from the
 * pricing API (and the fallback never shows a stale number); every example
 * visual carries a VISIBLE "illustrative example" caption; no prohibited or
 * synonym vocabulary; retired frozen components never render (and the W236
 * layer reports it if one ever does).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, waitFor, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Router } from "wouter";
import { memoryLocation } from "wouter/memory-location";
import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import Home from "@/pages/home/Home";
import { LegalDrawerProvider } from "@/lib/legalDrawer";
import { IF_LINKS } from "@/components/marketing/investorFirst/ifShared";
import { W236_TEXT_CORRECTIONS } from "@/components/marketing/w236MarketingClaimCorrections";

const LIVE_PRICING = {
  capavate_annual: { price_minor: 84000, currency: "USD", display: "$70.00 per month, billed annually ($840.00/yr)", annual_display: { headline: "$70.00 per month", qualifier: "billed annually ($840.00/yr)", line: "$70.00 per month, billed annually ($840.00/yr)", annualAmount: "$840.00", monthlyEquivalentMinor: 7000, approximate: false, monthlyEquivalentShown: true } },
  academy_one_time: { price_minor: 150000, currency: "USD", display: "$1,500 one-time" },
  investors_free: { display: "Free. Always." },
  partners_custom: { display: "By approval" },
  as_of: "2026-10-23T14:09:53.249Z",
  show_monthly_equivalent: true,
};

function mount(pricing: "live" | "down" = "live") {
  vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.includes("/api/pricing-public")) {
      if (pricing === "down") return new Response("boom", { status: 500 });
      return new Response(JSON.stringify(LIVE_PRICING), { status: 200, headers: { "content-type": "application/json" } });
    }
    return new Response("{}", { status: 404 });
  }));
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const { hook } = memoryLocation({ path: "/" });
  return render(<QueryClientProvider client={client}><LegalDrawerProvider><Router hook={hook}><Home /></Router></LegalDrawerProvider></QueryClientProvider>);
}

const textOf = (el: Element | null) => (el?.textContent ?? "").replace(/\s+/g, " ").trim();

beforeEach(() => {
  vi.stubGlobal("IntersectionObserver", class { observe() {} unobserve() {} disconnect() {} });
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("HP2670 · structure and destinations", () => {
  it("renders the 13 sections in the owner-directed order with the lead line as the hero headline", () => {
    const { container } = mount();
    const main = container.querySelector("main#main-content")!;
    const ids = Array.from(main.children).map((s) => s.id || s.getAttribute("data-testid") || (s.classList.contains("hero") ? "hero" : ""));
    expect(ids).toEqual(["hero", "mission", "audiences", "multiplier", "dynamic-crm", "platform", "how-it-works", "credibility-section", "trust-signals-section", "pricing", "nominate", "learn", "cta-final"]);
    expect(textOf(container.querySelector(".hero h1"))).toBe("Every cap table is a network.");
    expect(textOf(container.querySelector(".hero .eyebrow"))).toBe("The Equity Social Network");
    // the existing partner-value hook still mounts above the CTAs
    expect(container.querySelector(".hero .hero__ctas")?.previousElementSibling?.hasAttribute("data-home-partner-value-host")).toBe(true);
    // audience order Partners → Investors → Companies
    expect(Array.from(container.querySelectorAll(".audience__label")).map(textOf)).toEqual(["For Consortium Partners", "For Investors", "For Companies"]);
    // exactly one header/footer landmark pair on the page
    expect(container.querySelectorAll("footer")).toHaveLength(1);
    expect(container.querySelectorAll('nav[role="banner"]')).toHaveLength(1);
  });

  it("every call to action in the new sections resolves to the destination map; in-page anchors resolve; the old destinations are replaced as approved", () => {
    const { container } = mount();
    const allowed = new Set<string>([...Object.values(IF_LINKS), "#main-content", "#cta-final", "#audiences", "#multiplier", "#platform", "#pricing", "#ecosystem", "#how-it-works", "/"]);
    const liveRoot = container.querySelector(".home3-root")!;
    // The sweep covers the HP2670 sections (header, hero, audiences, multiplier, how-it-works, pricing,
    // nominate, final CTA). Frozen LearnSection / Footer3 / PublicLegalStrip / mission keep their own links.
    const newSections = ['nav[role="banner"]', ".hero", "#audiences", "#multiplier", "#how-it-works", "#pricing", "#nominate", "#cta-final"].map((sel) => liveRoot.querySelector(sel)!);
    for (const s of newSections) expect(s).not.toBeNull();
    const anchors = newSections.flatMap((s) => Array.from(s.querySelectorAll<HTMLAnchorElement>("a[href]")));
    expect(anchors.length).toBeGreaterThan(12);
    const hrefs = anchors.map((a) => a.getAttribute("href")!);
    const unexpected = hrefs.filter((h) => !allowed.has(h));
    expect(unexpected, `unexpected hrefs: ${unexpected.join(", ")}`).toEqual([]);
    // no new section points at the absolute marketing host (the frozen files' old habit) or /education
    for (const h of hrefs) { expect(h).not.toMatch(/^https?:\/\//); expect(h).not.toMatch(/\/education/); }
    // CTA parity table (old frozen destination → new destination)
    const byTestId = (id: string) => container.querySelector<HTMLAnchorElement>(`[data-testid="${id}"]`)?.getAttribute("href");
    expect(byTestId("hero-cta-nominate")).toBe("#nominate");                 // was Register Your Company → https://capavate.com/onboarding
    expect(byTestId("hero-cta-partner-apply")).toBe("/apply/consortium");    // was Become an Ecosystem Partner → #ecosystem
    expect(byTestId("hero-link-company-register")).toBe("/onboarding");      // founder path kept, relative
    expect(byTestId("link-header-investor-login")).toBe("/auth/login?portal=investor");
    expect(byTestId("link-header-logo")).toBe("/");                          // frozen Header3 used a dead "#"
    expect(byTestId("link-mobile-founder-register")).toBe("/auth/signup?portal=founder");
    expect(byTestId("pricing-cta-company")).toBe("/onboarding");             // was https://capavate.com/onboarding
    expect(byTestId("pricing-cta-nominate")).toBe("#nominate");              // was https://capavate.com/onboarding?portal=investor
    expect(byTestId("final-cta-partner-apply")).toBe("/apply/consortium");
    expect(byTestId("audience-partners-cta")).toBe("/apply/consortium");
    expect(byTestId("audience-investors-cta")).toBe("#nominate");
    expect(byTestId("audience-companies-cta")).toBe("/onboarding");
    // every in-page anchor on the page resolves (incl. the frozen footer's #ecosystem and the skip link)
    const inPage = Array.from(liveRoot.querySelectorAll<HTMLAnchorElement>('a[href^="#"]')).map((a) => a.getAttribute("href")!).filter((h) => h.length > 1);
    for (const h of new Set(inPage)) expect(liveRoot.querySelector(h), `anchor ${h} must resolve`).not.toBeNull();
    expect(container.querySelector("#ecosystem")).not.toBeNull();
    expect(container.querySelector('[data-testid="link-skip-to-content"]')?.getAttribute("href")).toBe("#main-content");
  });

  it("retired frozen components render nothing while the flag is off, and the W236 layer reports any reintroduction", async () => {
    const { container } = mount();
    // the retention block is not rendered at all while the flag is false
    expect(container.querySelector('[data-testid="w236-superseded-marketing"]')).toBeNull();
    // exactly one of each landmark/section the frozen files used to render
    for (const sel of [".hero", "#pricing", "#audiences", "#multiplier", "#how-it-works", "#cta-final", 'nav[role="banner"]']) expect(container.querySelectorAll(sel), sel).toHaveLength(1);
    const root = container.querySelector<HTMLElement>(".home3-root")!;
    expect(root.getAttribute("data-w236-unmatched")).toBe("");
    const retired = W236_TEXT_CORRECTIONS.filter((c) => c.retiredInWave === "HP2670");
    expect(retired).toHaveLength(16);
    // D8 mutation, ALL 16: reintroduce each retired literal after mount → corrected AND reported, sticky across a second pass
    const probes: Array<{ id: string; el: HTMLElement; replace: string }> = [];
    for (const probe of retired) {
      const p = document.createElement("p");
      p.textContent = probe.find;
      probes.push({ id: probe.id, el: p, replace: probe.replace });
      await act(async () => { root.querySelector("main")!.appendChild(p); await new Promise((r) => setTimeout(r, 20)); });
    }
    await waitFor(() => { for (const pr of probes) expect(root.getAttribute("data-w236-unmatched") ?? "").toContain(`unexpected:${pr.id}`); });
    for (const pr of probes) expect(pr.el.textContent, pr.id).toBe(pr.replace);
    await act(async () => { root.querySelector("main")!.appendChild(document.createElement("span")); await new Promise((r) => setTimeout(r, 30)); });
    for (const pr of probes) expect(root.getAttribute("data-w236-unmatched") ?? "", `sticky ${pr.id}`).toContain(`unexpected:${pr.id}`);
    const detail = JSON.parse(root.getAttribute("data-w236-applied-detail") ?? "{}") as Record<string, number>;
    for (const pr of probes) expect(detail[pr.id] ?? 0, `applied-detail ${pr.id}`).toBeGreaterThanOrEqual(1);
  });
});

describe("HP2670 · copy rules", () => {
  const HEADER_WORDS = ["verified", "verification", "verify", "verifies", "vetted", "screened", "certified", "guaranteed", "approved", "compliant"];
  /* Grok addendum list + the per-register rule (§3.1): no cross-register graph, no second-order reach,
     no follow-on/activated language, no "confirmed by" — whole words, anywhere in the live page. */
  const SYNONYMS = [/\bqualified\b/i, /\bconfirmed by\b/i, /registers? confirmed/i, /confirm (its|your) register/i, /\bpro-rata\b/i, /\bfollow-on\b/i,
    /\bactivated\b/i, /\bsecond-order\b/i, /\b2nd-degree\b/i, /\boverlap/i, /co-investors? (bring|surfaced)/i, /\bfollow you\b/i, /\bre-invest/i, /warm intro(duction)?s? (sitting|available)/i];

  const NEW_SECTIONS = ['nav[role="banner"]', ".hero", "#audiences", "#multiplier", "#how-it-works", "#pricing", "#nominate", "#cta-final"];

  function liveTextNodes(container: HTMLElement, scope: "page" | "new" = "page"): string[] {
    const root = container.querySelector(".home3-root")!;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const out: string[] = [];
    let n: Node | null;
    while ((n = walker.nextNode())) {
      const el = (n as Text).parentElement;
      if (!el || el.closest('[data-testid="w236-superseded-marketing"]')) continue;
      if (scope === "new" && !NEW_SECTIONS.some((sel) => el.closest(sel))) continue;
      const v = n.nodeValue ?? ""; if (v.trim()) out.push(v);
    }
    return out;
  }

  it("uses no prohibited whole word anywhere, and none of the per-register/addendum synonyms in the HP2670 sections", () => {
    const { container } = mount();
    // prohibited header words: the whole live page (frozen sections included)
    for (const node of liveTextNodes(container as HTMLElement, "page")) {
      for (const w of HEADER_WORDS) {
        const re = new RegExp(`\\b${w}\\b`, "i");
        if (re.test(node)) expect.fail(`prohibited word "${w}" rendered in: "${node.trim()}"`);
      }
    }
    // synonym / graph-claim sweep: the sections this wave wrote (the frozen Platform/DynamicCRM/Learn
    // copy is unchanged and remains under the W236 correction layer — not re-opened here)
    const newNodes = liveTextNodes(container as HTMLElement, "new");
    expect(newNodes.length).toBeGreaterThan(80);
    for (const node of newNodes) {
      for (const re of SYNONYMS) if (re.test(node)) expect.fail(`synonym ${re} rendered in: "${node.trim()}"`);
    }
    // badges never claim live data
    for (const b of container.querySelectorAll(".mockup__network-badge, .audience__mockup-badge")) expect(["Live", "Activated"]).not.toContain(textOf(b));
  });

  it("every example visual carries a visible caption and the legal no-offer sentence is on the page", () => {
    const { container } = mount();
    const captions = container.querySelectorAll('[data-testid="if-example-caption"]');
    expect(captions.length).toBeGreaterThanOrEqual(5); // hero card, 3 audience cards, multiplier
    for (const c of captions) {
      expect(textOf(c)).toBe("Illustrative example — not live customer data");
      expect(c.hasAttribute("hidden")).toBe(false);
      expect(c.getAttribute("aria-hidden")).toBeNull();
    }
    expect(textOf(container.querySelector('[data-testid="if-offer-notice"]'))).toContain("Nothing on this page is an offer to sell or a solicitation of an offer to buy any security");
    // free vs Collective fees are distinguished wherever "free" is claimed for investors
    expect(textOf(container.querySelector('[data-testid="pricing-card-investors"]'))).toContain("application and membership fees");
    expect(textOf(container.querySelector('[data-testid="audience-investors"] .audience__cta-note'))).toContain("application and membership fees");
  });

  it("source files carry no price literal (wave-129 fence) and no <footer> element", () => {
    const dir = resolve(process.cwd(), "client/src/components/marketing/investorFirst");
    const files = readdirSync(dir).filter((f) => /\.(tsx|ts|css)$/.test(f));
    expect(files.length).toBeGreaterThanOrEqual(10);
    for (const f of files) {
      const src = readFileSync(resolve(dir, f), "utf8");
      expect(src, `${f} must not hard-code a price`).not.toMatch(/\$\s?(70|840|1,?500)\b/);
      expect(src, `${f} must not add a footer landmark`).not.toMatch(/<footer/);
    }
  });
});

describe("HP2670 · pricing is API-driven", () => {
  it("renders the live pricing strings from /api/pricing-public in the pricing block and the company CTA note", async () => {
    const { container } = mount("live");
    await waitFor(() => expect(textOf(container.querySelector('[data-testid="pricing-companies-display"]'))).toBe("$70.00 per month, billed annually ($840.00/yr)"));
    expect(textOf(container.querySelector('[data-testid="pricing-investors-display"]'))).toBe("Free. Always.");
    expect(textOf(container.querySelector('[data-testid="pricing-partners-display"]'))).toBe("By approval");
    expect(textOf(container.querySelector('[data-testid="pricing-sub"]'))).toContain("$70.00 per month, billed annually ($840.00/yr)");
    expect(textOf(container.querySelector('[data-testid="audience-companies-price"]'))).toContain("$70.00 per month, billed annually ($840.00/yr)");
    expect(textOf(container.querySelector('[data-testid="audience-companies-price"]'))).toContain("partner referral codes when you register");
  });

  it("when the pricing API is down, no stale number is shown and the page says so", async () => {
    const { container } = mount("down");
    await waitFor(() => expect(textOf(container.querySelector('[data-testid="pricing-as-of"]'))).toContain("temporarily unavailable"), { timeout: 6000 });
    const companies = textOf(container.querySelector('[data-testid="pricing-card-companies"]'));
    expect(companies).not.toMatch(/\$\s?(70|840)/);
  });
});

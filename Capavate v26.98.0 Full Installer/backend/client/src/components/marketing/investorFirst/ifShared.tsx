/**
 * HP2670 · Investor-first home page — shared destinations, labels and icons.
 *
 * Every public call to action on the home page resolves to one of the
 * destinations below. They are named once here so a test can assert the
 * destination set and so no component invents a route.
 *
 * Owner rulings (decisions/INVESTOR_FIRST_HOMEPAGE_2026_10_22.md §7, §9, §12):
 *   - the investor is the hero; the primary action is to NOMINATE a company
 *     the investor already holds a position in (the company then registers and
 *     issues the investor's invitation itself — only a company can);
 *   - Consortium Partners APPLY (existing /apply/consortium);
 *   - companies REGISTER through the existing /onboarding chooser.
 */

import { useEffect } from "react";

export const IF_LINKS = Object.freeze({
  nominate: "#nominate",
  partnerApply: "/apply/consortium",
  companyRegister: "/onboarding",
  founderSignup: "/auth/signup?portal=founder",
  investorLogin: "/auth/login?portal=investor",
  partnerLogin: "/partner/login",
  /** W236 F1: `/education` has no route; the Knowledge Hub lives in the public #learn section. */
  learn: "#learn",
});

export const IF_LABELS = Object.freeze({
  nominate: "Nominate a company you've invested in",
  nominateShort: "Nominate a company",
  partnerApply: "Apply as a Consortium Partner",
  companyRegister: "Register Your Company",
  /** Every example visual on the page carries this exact visible caption. */
  example: "Illustrative example — not live customer data",
});

/** Visible caption placed inside every example card (owner rule: no hidden-only labels). */
export function ExampleCaption({ className = "if-example-caption" }: { className?: string }) {
  return <p className={className} data-testid="if-example-caption">{IF_LABELS.example}</p>;
}

export function CheckIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" aria-hidden="true">
      <path d="M5 13l4 4L19 7" />
    </svg>
  );
}

export function InfoIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
    </svg>
  );
}

export function ArrowIcon() {
  return (
    <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d="M5 12h14m-7-7l7 7-7 7" />
    </svg>
  );
}

export function FeatureCheck() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--color-success)" strokeWidth="3" aria-hidden="true">
      <path d="M5 13l4 4L19 7" />
    </svg>
  );
}

/**
 * Scroll reveal for the investor-first sections. Same behaviour as the frozen
 * `home3compo/useScrollReveal.js` (which cannot be imported from TypeScript
 * without a declaration file): observe every `.js-reveal`, add `is-visible`
 * once, honour `--reveal-delay`. Content is visible without JavaScript only
 * through the CSS transition end state, exactly as on the live page.
 */
export function useIfScrollReveal(): void {
  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") {
      document.querySelectorAll<HTMLElement>(".js-reveal").forEach((el) => el.classList.add("is-visible"));
      return;
    }
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        const el = entry.target as HTMLElement;
        const delay = getComputedStyle(el).getPropertyValue("--reveal-delay") || "0s";
        el.style.transitionDelay = delay;
        el.classList.add("is-visible");
        observer.unobserve(el);
      });
    }, { threshold: 0.1, rootMargin: "0px 0px -40px 0px" });
    document.querySelectorAll(".js-reveal").forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, []);
}

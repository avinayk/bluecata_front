import { Skeleton } from "@/components/Skeleton";
import { usePublicPricing } from "@/lib/usePublicPricing";
import { FeatureCheck, IF_LABELS, IF_LINKS } from "./ifShared";

/**
 * HP2670 · Pricing, investor row first. Supersedes the frozen
 * `home3compo/PricingSection.jsx` (retired in place).
 *
 * Owner rulings: investors are free (R2); the Collective keeps its application
 * and membership fee; the company plan is unchanged and shown exactly as the
 * admin's display switch renders it (PP2669 · B9 — the monthly-equivalent
 * line with the annual total, never a literal in this file); partner pricing is
 * "By approval" (R9).
 *
 * EVERY amount on this surface comes from `GET /api/pricing-public` through
 * `usePublicPricing()`; nothing here is a price literal (wave-129 fence,
 * WAVE 152 G-C10). On fetch failure the hook's fallback prints the platform's
 * "not on record" wording — never a stale number — and `isFallback` is shown.
 */
const INVESTOR_FEATURES_LEFT = [
  "Holdings on record from each company's register",
  "See the other investors on each register you're on",
  "Company updates and round notices in one feed",
];
const INVESTOR_FEATURES_RIGHT = [
  "Nominate any company you've invested in",
  "Collective deal flow by application and invitation, for admitted Collective members — cap-table members only; application and membership fees apply",
  "Syndicate through Consortium Partner vehicles, as an admitted member",
];

export default function IfPricing() {
  const { data: pricing, isLoading, isFallback } = usePublicPricing();
  const annual = pricing?.capavate_annual;
  const investors = pricing?.investors_free;
  const partners = pricing?.partners_custom;
  const asOf = pricing?.as_of;
  const companyLine = annual?.annual_display?.line ?? annual?.display;

  return (
    <section className="pricing section" id="pricing" data-testid="if-pricing">
      <div className="container">
        <div className="pricing__header">
          <div className="eyebrow"><span className="eyebrow__dot"></span> Pricing</div>
          <h2 className="section-title">Free for investors. <em>One annual plan per company.</em></h2>
          {isLoading ? (
            <Skeleton variant="line" className="h-5 w-3/5 mx-auto" />
          ) : (
            <p className="section-sub" data-testid="pricing-sub">
              Investors never pay to be on the network. Companies pay {companyLine} for the register their investors rely on. Consortium Partners join by approval.
            </p>
          )}
        </div>

        <div className="pricing__card" data-testid="pricing-card-investors">
          <div className="pricing__card-header">
            <div>
              <h3 className="pricing__card-name">For Investors</h3>
              <p className="pricing__card-desc">Your issuer-recorded positions, the investors on your registers, your network. Free to be on the network and to nominate.</p>
            </div>
            <div className="pricing__card-price-wrap">
              {isLoading ? <Skeleton variant="title" className="h-9 w-24" /> : (
                <span className="pricing__card-price" data-testid="pricing-investors-display">{investors?.display}</span>
              )}
              <span className="pricing__card-annual">Invitation issued by the company · Collective membership, if you apply later, has its own application and membership fees</span>
            </div>
          </div>
          <div className="pricing__card-features">
            <div className="pricing__feature-col">
              {INVESTOR_FEATURES_LEFT.map((f) => <div className="pricing__feature" key={f}><FeatureCheck /> {f}</div>)}
            </div>
            <div className="pricing__feature-col">
              {INVESTOR_FEATURES_RIGHT.map((f) => <div className="pricing__feature" key={f}><FeatureCheck /> {f}</div>)}
            </div>
          </div>
          <div className="pricing__card-actions">
            <a href={IF_LINKS.nominate} className="btn btn--primary btn--lg text-white" data-testid="pricing-cta-nominate">{IF_LABELS.nominate}</a>
          </div>
        </div>

        <div className="pricing__secondary">
          <div className="pricing__secondary-card" data-testid="pricing-card-companies">
            <h4 className="pricing__secondary-name">For Companies</h4>
            {isLoading ? <Skeleton variant="line" className="h-6 w-40 mx-auto" /> : (
              <div className="pricing__secondary-price" data-testid="pricing-companies-display">{companyLine}</div>
            )}
            <p className="pricing__secondary-desc">One plan per company: register on record, rounds and investor updates. Discount codes apply at checkout; partner referral codes when you register.</p>
            <ul className="pricing__secondary-features">
              <li>Issuer-recorded equity register</li>
              <li>Rounds &amp; investor CRM</li>
              <li>Shareholder updates</li>
            </ul>
            <a href={IF_LINKS.companyRegister} className="btn btn--ghost btn--sm" data-testid="pricing-cta-company">{IF_LABELS.companyRegister}</a>
          </div>
          <div className="pricing__secondary-card" data-testid="pricing-card-partners">
            <h4 className="pricing__secondary-name">For Consortium Partners</h4>
            {isLoading ? <Skeleton variant="line" className="h-6 w-32 mx-auto" /> : (
              <div className="pricing__secondary-price" data-testid="pricing-partners-display">{partners?.display}</div>
            )}
            <p className="pricing__secondary-desc">Referral fees, vehicle administration and a portfolio view across every client. Tier set at approval.</p>
            <ul className="pricing__secondary-features">
              <li>Firm-wide portfolio view</li>
              <li>Referral offers</li>
              <li>Vehicle administration</li>
            </ul>
            <a href={IF_LINKS.partnerApply} className="btn btn--ghost btn--sm" data-testid="pricing-cta-partner">{IF_LABELS.partnerApply}</a>
          </div>
        </div>

        <p className="pricing__as-of" data-testid="pricing-as-of">
          {isFallback
            ? "Current pricing is temporarily unavailable; the company price is not shown rather than shown stale."
            : asOf ? `Prices as published by the Capavate pricing console · as of ${new Date(asOf).toLocaleString()}` : ""}
        </p>
      </div>
    </section>
  );
}

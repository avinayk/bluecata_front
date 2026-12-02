import type { CSSProperties } from "react";
import { IF_LABELS, IF_LINKS, useIfScrollReveal } from "./ifShared";

/**
 * HP2670 · Final call to action, addressed to the investor, with the partner
 * application as the second action (owner: "I want them to apply more but have
 * Investors nominate their companies"). Supersedes the frozen
 * `home3compo/FinalCTA.jsx` (retired in place).
 */
export default function IfFinalCTA() {
  useIfScrollReveal();
  return (
    <section className="cta-final section" id="cta-final" data-testid="if-final-cta">
      <div className="container">
        <div className="cta-final__inner js-reveal" style={{ "--reveal-delay": "0s" } as CSSProperties}>
          <h2 className="cta-final__headline">
            The network already exists <em>inside the companies you own.</em>
            <br />
            The only question is: <em>who sees it first?</em>
          </h2>
          <p className="cta-final__sub">
            One issuer-recorded record of what you own. The other investors on each of your registers, finally visible. And, for admitted Collective members, deal flow from people on the same registers — by invitation. The value is already there — Capavate is what makes it visible, coordinated and compounding. The investors who bring their companies first, and the firms that apply first, shape the network.
          </p>
          <div className="cta-final__actions">
            <a href={IF_LINKS.nominate} className="btn btn--primary btn--lg text-white" data-testid="final-cta-nominate">{IF_LABELS.nominate}</a>
            <a href={IF_LINKS.partnerApply} className="btn btn--ghost btn--lg" data-testid="final-cta-partner-apply">{IF_LABELS.partnerApply}</a>
          </div>
          <span className="cta-final__ps">One investor. Twelve companies. A hundred and fifty co-investors. That's all it takes to start the multiplier. (Illustrative example.)</span>
          <p className="cta-final__legal" data-testid="if-offer-notice">Nothing on this page is an offer to sell or a solicitation of an offer to buy any security. Collective deal flow is available only to admitted, accredited members by invitation.</p>
        </div>
      </div>
    </section>
  );
}

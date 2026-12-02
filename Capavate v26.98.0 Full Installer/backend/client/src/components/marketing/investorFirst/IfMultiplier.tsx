import type { CSSProperties } from "react";
import { ExampleCaption, useIfScrollReveal } from "./ifShared";

/**
 * HP2670 · The multiplier, starting from one investor. Supersedes the frozen
 * `home3compo/MultiplierSection.jsx` (retired in place). The math card and the
 * three lenses are worked EXAMPLES and are labelled as such in the copy —
 * they are not platform statistics (the platform publishes none here).
 */
const LENSES = [
  { label: "For the Investor", math: <>12 portfolio companies → <em>12 registers you can see</em></>, desc: "Each seat you are invited to opens a register. Follow the people you already own alongside; hear about the next round from the company itself." },
  { label: "For the Partner", math: <>30 clients → <em>450 investors surfaced</em></>, desc: "Your book of business becomes a network of investors who need your services — and whose vehicles you administer." },
  { label: "For the Company", math: <>15 investors → <em>15 seats on record</em></>, desc: "Every investor on your register sees their seat from your register and receives your updates and round notices from you — not from a forwarded email." },
];

export default function IfMultiplier() {
  useIfScrollReveal();
  return (
    <section className="multiplier section" id="multiplier" data-testid="if-multiplier">
      <div className="container">
        <div className="multiplier__header js-reveal" style={{ "--reveal-delay": "0s" } as CSSProperties}>
          <div className="eyebrow"><span className="eyebrow__dot"></span> The Multiplier Effect</div>
          <h2 className="section-title">Every investor compounds value <em>for everyone else on the platform.</em></h2>
        </div>
        <div className="multiplier__math js-reveal" style={{ "--reveal-delay": "0.1s" } as CSSProperties}>
          <div className="math-card">
            <div className="math-card__step"><span className="math-card__num">1</span><span className="math-card__label">Investor</span></div>
            <span className="math-card__operator">×</span>
            <div className="math-card__step"><span className="math-card__num">12</span><span className="math-card__label">Portfolio companies</span></div>
            <span className="math-card__operator">=</span>
            <div className="math-card__step math-card__step--result"><span className="math-card__num">150</span><span className="math-card__label">Other investors on your registers</span></div>
          </div>
          <p className="multiplier__math-note">
            One investor with twelve issuer-recorded seats sits on registers with around 150 other investors — and on each of those registers, <strong>the other investors are visible to you.</strong> Every register that goes on record adds to what you can see.
          </p>
          <ExampleCaption />
        </div>
        <div className="multiplier__lenses js-reveal" style={{ "--reveal-delay": "0.2s" } as CSSProperties}>
          {LENSES.map((l) => (
            <div className="mult-lens" key={l.label}>
              <div className="mult-lens__label">{l.label}</div>
              <div className="mult-lens__math">{l.math}</div>
              <p className="mult-lens__desc">{l.desc}</p>
            </div>
          ))}
        </div>
        <div className="multiplier__aha js-reveal" style={{ "--reveal-delay": "0.3s" } as CSSProperties}>
          <span className="aha-icon" aria-hidden="true">💡</span>
          <p>Capavate doesn't create new relationships. It reveals the ones already inside the companies you own — and gives every participant a reason to stay, engage and compound.</p>
        </div>
      </div>
    </section>
  );
}

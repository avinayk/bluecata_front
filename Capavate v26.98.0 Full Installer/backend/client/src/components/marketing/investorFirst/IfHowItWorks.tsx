import type { CSSProperties } from "react";
import { ArrowIcon, IF_LINKS, useIfScrollReveal } from "./ifShared";

/**
 * HP2670 · How it works, told from the investor's seat. Supersedes the frozen
 * `home3compo/HowItWorks.jsx` (retired in place). The three steps describe
 * exactly the flow this wave ships and nothing more: nominate → the company
 * registers and issues the invitation itself → issuer-recorded seats compound.
 * No step promises a declared position, a portfolio view or a co-investor
 * graph (owner §10: not built).
 */
const STEPS = [
  { n: 1, title: "Nominate a portfolio company", body: "Tell us a company you've invested in and the founder's email, then confirm from your inbox. Only after you confirm does Capavate send the founder the registration invitation." },
  { n: 2, title: "The company registers and invites you", body: "The founder sets up the company, puts its register on record and issues your investor invitation from it. Your seat is issuer-recorded — never self-declared." },
  { n: 3, title: "Your network compounds", body: "Every register you are on shows you its other investors and the company's updates and round notices. Each company you bring adds another register you can see." },
];

export default function IfHowItWorks() {
  useIfScrollReveal();
  return (
    <section className="how-it-works section" id="how-it-works" data-testid="if-how-it-works">
      <div className="container">
        <div className="how-it-works__header js-reveal" style={{ "--reveal-delay": "0s" } as CSSProperties}>
          <div className="eyebrow"><span className="eyebrow__dot"></span> How It Works</div>
          <h2 className="section-title">Bring the companies you own <em>onto one network.</em></h2>
          <p className="section-sub">Three steps. The company records your seat, so the record is right from day one.</p>
        </div>
        <div className="how-it-works__steps">
          {STEPS.map((s, i) => (
            <div key={s.n} style={{ display: "contents" }}>
              {i > 0 ? <div className="hiw-step__arrow" aria-hidden="true"><ArrowIcon /></div> : null}
              <div className="hiw-step js-reveal" style={{ "--reveal-delay": `${i * 0.1}s` } as CSSProperties}>
                <div className="hiw-step__num">{s.n}</div>
                <h3 className="hiw-step__title">{s.title}</h3>
                <p className="hiw-step__desc">{s.body}</p>
              </div>
            </div>
          ))}
        </div>
        <div className="how-it-works__callout js-reveal" style={{ "--reveal-delay": "0.4s" } as CSSProperties}>
          <span className="how-it-works__callout-icon" aria-hidden="true">🤝</span>
          <p>Consortium Partners? You bring your whole client book at once. <a href={IF_LINKS.partnerApply}>Apply as a Consortium Partner →</a></p>
        </div>
      </div>
    </section>
  );
}

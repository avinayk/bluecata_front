import { ExampleCaption, IF_LABELS, IF_LINKS } from "./ifShared";

/**
 * HP2670 · Investor-first hero. Supersedes the frozen `home3compo/Hero.jsx`
 * (retired in place in Home.tsx). Owner rulings: headline is the lead line
 * "Every cap table is a network."; the investor is the hero; the primary
 * action nominates a portfolio company; partners apply.
 *
 * The visual is an EXAMPLE investor portfolio: fictional companies, invented
 * figures, a visible caption saying so, an "Example" badge, and no row shows a
 * holder-declared or follow-on state (phase 2 was not built — owner §10).
 * Vocabulary is the W236-vetted set ("issuer-recorded", "on the register"). Keeps `.hero__ctas` so the
 * existing `HeroPartnerValue` hook (Home.tsx) still mounts its line above it.
 */
const EXAMPLE_ROWS = [
  { initials: "TC", bg: "linear-gradient(135deg,#1F6FB2,#4FA3E3)", name: "TechCo Ltd", meta: "Series A · on register", pct: "1.2%", link: null },
  { initials: "GE", bg: "linear-gradient(135deg,#D4850A,#F5A623)", name: "GreenEnergy Inc", meta: "Seed · on register", pct: "2.4%", link: "3 co-investors on this register →" },
  { initials: "NR", bg: "linear-gradient(135deg,#CC0001,#FF4444)", name: "Northwind Robotics", meta: "Series A · on register", pct: "0.8%", link: null },
  { initials: "LD", bg: "linear-gradient(135deg,#2D8B4E,#4FBF74)", name: "Larkspur Diagnostics", meta: "Seed · on register", pct: "1.5%", link: null },
] as const;

export default function IfHero() {
  return (
    <section className="hero" id="hero" data-testid="if-hero">
      <div className="hero__inner">
        <div className="hero__content">
          <div className="eyebrow">
            <span className="eyebrow__dot"></span> The Equity Social Network
          </div>
          <h1 className="hero__headline">
            Every cap table <em>is a network.</em>
          </h1>
          <p className="hero__sub">
            Private-company equity is one of the few assets you can hold with no independent register of what you own — or who owns it with you.{" "}
            <strong>
              Capavate puts every position you are invited to on one record, issuer-recorded from each company's own register, shows you the other investors on each register you're on, and — for admitted Collective members — turns those seats into deal flow and syndicates, by invitation.
            </strong>{" "}
            Invitation only. Accredited investors.
          </p>
          <div className="hero__ctas">
            <a href={IF_LINKS.nominate} className="btn btn--primary btn--lg text-white" data-testid="hero-cta-nominate">
              {IF_LABELS.nominate}
            </a>
            <a href={IF_LINKS.partnerApply} className="btn btn--ghost btn--lg" data-testid="hero-cta-partner-apply">
              {IF_LABELS.partnerApply}
            </a>
          </div>
          <a href={IF_LINKS.companyRegister} className="hero__investor-link" data-testid="hero-link-company-register">
            Raising a round? Your investors may already be&nbsp;here&nbsp;→
          </a>
        </div>

        <div className="hero__visual">
          <div className="mockup">
            <div className="mockup__network">
              <div className="mockup__network-header">
                <div>
                  <div className="mockup__network-title">Your portfolio</div>
                  <div className="mockup__network-sub">4 companies · on record from each register</div>
                </div>
                <span className="mockup__network-badge">Example</span>
              </div>
              {EXAMPLE_ROWS.map((row) => (
                <div className="mockup__cap-row" key={row.name}>
                  <div className="mockup__cap-avatar" style={{ background: row.bg }}>{row.initials}</div>
                  <div className="mockup__cap-body">
                    <div className="mockup__cap-name">{row.name}</div>
                    <div className="mockup__cap-meta">{row.meta}</div>
                    {row.link ? <span className="mockup__cap-link">{row.link}</span> : null}
                  </div>
                  <span className="mockup__cap-pct">{row.pct}</span>
                </div>
              ))}
              <ExampleCaption className="if-example-caption if-example-caption--dark" />
            </div>
            <div className="mockup__float mockup__float--connection">
              <div className="notif-label">Network Signal</div>
              <div className="notif-title">Maya &amp; Jun both hold GreenEnergy with you</div>
            </div>
            <div className="mockup__float mockup__float--reveal">
              <div className="notif-label">Connection Found</div>
              <div className="notif-title">3 shared investors</div>
              <div className="notif-desc">Example — a warm introduction path on this register</div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

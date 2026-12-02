import type { CSSProperties, ReactNode } from "react";
import { usePublicPricing } from "@/lib/usePublicPricing";
import { Skeleton } from "@/components/Skeleton";
import { CheckIcon, ExampleCaption, IF_LABELS, IF_LINKS, InfoIcon, useIfScrollReveal } from "./ifShared";

/**
 * HP2670 · "Who it's for" — Consortium Partners → Investors → Companies.
 * Supersedes the frozen `home3compo/AudiencesSection.jsx` (retired in place).
 *
 * Owner rulings: investors are the network; partners come first because the
 * owner wants partners to APPLY while investors NOMINATE (home page doc §12);
 * founders are the supply side. Copy is the approved mock-up (rev 2): each card
 * states the status-quo cost the reader already pays, one consequence of
 * inaction and a true exclusivity — no invented adoption figures, no
 * superlatives, no returns language. Every number in a card is an example and
 * the card carries a visible caption saying so. Vocabulary is the W236-vetted
 * set; claims are per register (no cross-register graph — owner §10).
 *
 * The company price is read from `/api/pricing-public` (`usePublicPricing`),
 * never written here (wave-129 money-literal fence).
 */

type Point = { lead: string; body: string };
type Row = { dot: string; label: string; value: string };

function Points({ points }: { points: Point[] }) {
  return (
    <div className="audience__points">
      {points.map((p) => (
        <div className="audience__point" key={p.lead}>
          <span className="audience__point-icon"><CheckIcon /></span>
          <div><strong>{p.lead}</strong> {p.body}</div>
        </div>
      ))}
    </div>
  );
}

function Mockup({ title, sub, badge, rows, footer }: { title: string; sub: string; badge: string; rows: Row[]; footer: ReactNode }) {
  return (
    <div className="audience__visual">
      <div className="audience__mockup">
        <div className="audience__mockup-header">
          <div>
            <div className="audience__mockup-title">{title}</div>
            <div className="audience__mockup-sub">{sub}</div>
          </div>
          <span className="audience__mockup-badge">{badge}</span>
        </div>
        {rows.map((r) => (
          <div className="audience__mockup-row" key={r.label}>
            <div className="audience__mockup-row-name">
              <span className="audience__mockup-row-dot" style={{ background: r.dot }}></span>
              <span>{r.label}</span>
            </div>
            <span className="audience__mockup-row-val">{r.value}</span>
          </div>
        ))}
        <div className="audience__mockup-footer"><InfoIcon /><span>{footer}</span></div>
        <ExampleCaption className="if-example-caption if-example-caption--dark" />
      </div>
    </div>
  );
}

export default function IfAudiences() {
  useIfScrollReveal();
  const { data: pricing, isLoading } = usePublicPricing();
  const companyPrice = pricing?.capavate_annual?.display;

  return (
    <section className="audiences section" id="audiences" data-testid="if-audiences">
      <div className="container">
        <div className="audiences__transition js-reveal" style={{ "--reveal-delay": "0s" } as CSSProperties}>
          <div className="audiences__transition-line"></div>
          <div className="eyebrow eyebrow--lg"><span className="eyebrow__dot"></span> Who It's For</div>
          <h2 className="section-title">A different promise <em>for each side of the table.</em></h2>
          <p className="section-sub">
            Investors are the network. Consortium Partners bring it to scale; founders keep it truthful. Three audiences, one record of ownership — and for each, the cost of staying out is already being paid.
          </p>
        </div>

        {/* 1 · Consortium Partners */}
        <div className="audience audience--partners js-reveal" id="ecosystem" data-testid="audience-partners" style={{ "--reveal-delay": "0.1s" } as CSSProperties}>
          <div className="audience__inner">
            <div>
              <span className="audience__label audience__label--prominent">For Consortium Partners</span>
              <h3 className="audience__headline">Behind your 30 clients are 450 investors <em>you've never met.</em></h3>
              <p className="audience__edge">
                Your firm manages equity structures for founders. Behind every founder is a register of investors — each with accounting, legal, compliance and investment needs, and no relationship with your firm. With 30 clients averaging 15 investors each, that is 450 relationships already inside your book of business — an example, but the arithmetic is yours. Whoever surfaces them first keeps them. Capavate makes that your firm — with the investors' consent — and makes you the administrator of the vehicles those investors syndicate through.
              </p>
              <Points points={[
                { lead: "450 relationships you already have. Zero cold outreach.", body: "30 clients × 15 investors = 450 people who already need the services your firm sells." },
                { lead: "A revenue line, not a marketing cost.", body: "Referral fees on every company you bring. Administration fees on every vehicle your investors syndicate through — formed, run and reported by your firm." },
                { lead: "The firm that holds the register relationship holds the client.", body: "Once investors see their positions through your firm, the next round, the next vehicle and the next client come through you." },
              ]} />
            </div>
            <Mockup title="Firm Portfolio View" sub="Partner dashboard · example" badge="Example"
              rows={[
                { dot: "#CC0001", label: "Client companies", value: "30" },
                { dot: "#D4850A", label: "Investors surfaced", value: "450" },
                { dot: "#2D8B4E", label: "Vehicles administered", value: "6" },
              ]}
              footer={<><strong>12 investors</strong> appear on the registers of 3 of your client companies.</>} />
          </div>
          <div className="audience__bottom-grid">
            <div className="audience__pitch">
              <div className="audience__pitch-label">The question every partner should ask</div>
              <p className="audience__pitch-q">“Behind every client you have today is a network of investors who need accounting, legal and advisory services — and have no relationship with your firm. <em>How long are you going to leave that on the table?</em>”</p>
            </div>
            <div className="audience__losing">
              <strong>What you're losing without this:</strong> Every month without visibility into your clients' investor registers, those relationships form elsewhere — with the adviser who got there first. A register does not have two advisers of record.
            </div>
          </div>
          <div className="audience__cta-row">
            <a href={IF_LINKS.partnerApply} className="btn btn--primary text-white" data-testid="audience-partners-cta">{IF_LABELS.partnerApply}</a>
            <span className="audience__cta-note">Accounting, legal, fund administration, incubators, angel networks &amp; funds · Applications are reviewed by Capavate</span>
          </div>
        </div>

        {/* 2 · Investors */}
        <div className="audience audience--investors audience--reverse js-reveal" id="investors" data-testid="audience-investors" style={{ "--reveal-delay": "0.2s" } as CSSProperties}>
          <div className="audience__inner">
            <div>
              <span className="audience__label audience__label--prominent">For Investors</span>
              <h3 className="audience__headline">What you actually own, on record — <em>from each company's own register.</em></h3>
              <p className="audience__edge">
                After you write a cheque, you enter a black box. Your positions live in a dozen spreadsheets and other people's software. No independent register. No way to see your percentage on the record after the next round. No view of who else is on the register. Every other asset class comes with an independent register as a baseline; private company equity doesn't. Capavate is built around the investor's side of the table.
              </p>
              <Points points={[
                { lead: "Every seat you are invited to, on record from the register.", body: "Your positions come from each company's own register — not from your memory of the term sheet." },
                { lead: "See who you own alongside — and act with them.", body: "On each register you're on, the other investors are visible to you, so you can align on rounds, introductions and governance before they become disputes." },
                { lead: "Round notices and updates from the companies you own.", body: "And, for admitted Collective members, deal flow from people on the same registers — by invitation only." },
              ]} />
            </div>
            <Mockup title="Your Portfolio · From the Register" sub="5 companies · on record · example" badge="Example"
              rows={[
                { dot: "#4FA3E3", label: "TechCo Ltd · Series A", value: "1.2%" },
                { dot: "#D4850A", label: "GreenEnergy Inc · Seed", value: "2.4%" },
                { dot: "#2D8B4E", label: "Co-investors on this register", value: "14" },
              ]}
              footer={<>3 other investors are on <strong>GreenEnergy's register</strong> with you.</>} />
          </div>
          <div className="audience__bottom-grid">
            <div className="audience__pitch">
              <div className="audience__pitch-label">The question every investor should ask</div>
              <p className="audience__pitch-q">“You wouldn't close a property purchase without an independent title search. <em>Why is $50,000 in equity any different?</em>”</p>
            </div>
            <div className="audience__losing">
              <strong>What you're losing without this:</strong> You rely on the founders you backed to tell you what you own — from five different inboxes. Dilution you didn't see on the record. Rounds you heard about late. Co-investors you never met. Capavate is the infrastructure the private market never built for investors.
            </div>
          </div>
          <div className="audience__cta-row">
            <a href={IF_LINKS.nominate} className="btn btn--primary text-white" data-testid="audience-investors-cta">{IF_LABELS.nominate}</a>
            <span className="audience__cta-note">Free to be on the network and to nominate · Your invitation is issued by the company you nominate · Collective membership, if you apply later, has its own application and membership fees</span>
          </div>
        </div>

        {/* 3 · Companies */}
        <div className="audience audience--companies js-reveal" id="companies" data-testid="audience-companies" style={{ "--reveal-delay": "0.3s" } as CSSProperties}>
          <div className="audience__inner">
            <div>
              <span className="audience__label audience__label--prominent">For Companies</span>
              <h3 className="audience__headline">Your investors are already here. <em>Put your register on record.</em></h3>
              <p className="audience__edge">
                Most founders treat their investor register as a filing obligation. Investors on Capavate read it as a signal: a register on record says the company knows exactly who owns it. When an investor nominates your company, you set up once, put the register on record, invite your investors from it and run your next round where your capital already sits.
              </p>
              <Points points={[
                { lead: "Fifteen investors who already want to help.", body: "Every investor on your register has a reason to make an introduction. When the register is on record, each of them sees their seat and your updates — and knows exactly whom they are helping." },
                { lead: "Updates every shareholder actually receives.", body: "One broadcast reaches every investor on the register. You see who opened it and who engaged." },
                { lead: "A register on record is a signal investors read.", body: "Investors see which founders keep their register current. The register that isn't on record is the one that gets questioned." },
              ]} />
            </div>
            <Mockup title="Register on Record" sub="TechCo · example" badge="Example"
              rows={[
                { dot: "#CC0001", label: "Investors on record", value: "15" },
                { dot: "#D4850A", label: "Opened the last update", value: "12" },
                { dot: "#2D8B4E", label: "Round notices sent", value: "3" },
              ]}
              footer={<>Your next round notice reaches all <strong>15 investors</strong> from the register itself.</>} />
          </div>
          <div className="audience__bottom-grid">
            <div className="audience__pitch">
              <div className="audience__pitch-label">The question every founder should ask</div>
              <p className="audience__pitch-q">“If your investors are already coordinating on introductions and co-investments on Capavate, and your register isn't there — <em>how long before the gap shows?</em>”</p>
            </div>
            <div className="audience__losing">
              <strong>What you're losing without this:</strong> You have investors who would refer customers, make introductions and co-lead your next round — willingly. Every month your register is not on record is compounding value you will not get back.
            </div>
          </div>
          <div className="audience__cta-row">
            <a href={IF_LINKS.companyRegister} className="btn btn--primary text-white" data-testid="audience-companies-cta">{IF_LABELS.companyRegister}</a>
            <span className="audience__cta-note" data-testid="audience-companies-price">
              {isLoading ? <Skeleton variant="line" className="h-4 w-40 inline-block align-middle" /> : companyPrice}
              {" · Discount codes apply at checkout; partner referral codes when you register"}
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}

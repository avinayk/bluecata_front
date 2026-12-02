import { useEffect } from "react";
import { IF_LABELS, IF_LINKS } from "./ifShared";

/**
 * HP2670 · Investor-first header. Supersedes the frozen `home3compo/Header3.jsx`
 * (sacred bytes; retired in place in Home.tsx, R195.5). Behaviour is ported
 * one-for-one — skip link (Wave E E6), banner landmark (E5), Sign-In dropdown
 * with Esc-to-close and focus return (E8), nav scroll shadow, mobile menu —
 * and only the copy and the primary action change:
 *   - primary nav button: "Nominate a company" → #nominate (was Register → /onboarding);
 *   - dropdown "For Investors" subline says "issuer-recorded" (W236 vocabulary).
 * Every sign-in / apply / register destination of the frozen header is kept.
 */
const logoPath = "/assets/home/capavate-logo-dark.png";

export default function IfHeader() {
  useEffect(() => {
    const closeAll = () => {
      document.querySelectorAll(".dropdown.is-open").forEach((d) => {
        d.classList.remove("is-open");
        d.querySelector(".dropdown__trigger")?.setAttribute("aria-expanded", "false");
      });
    };
    const handleDropdown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      const trigger = target?.closest(".dropdown__trigger");
      if (trigger) {
        e.stopPropagation();
        const dd = trigger.closest(".dropdown");
        const wasOpen = dd?.classList.contains("is-open") ?? false;
        closeAll();
        if (dd && !wasOpen) {
          dd.classList.add("is-open");
          trigger.setAttribute("aria-expanded", "true");
        }
      } else {
        closeAll();
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      const openDd = document.querySelector(".dropdown.is-open");
      if (openDd) {
        openDd.classList.remove("is-open");
        const trig = openDd.querySelector<HTMLElement>(".dropdown__trigger");
        trig?.setAttribute("aria-expanded", "false");
        trig?.focus();
      }
    };
    const nav = document.getElementById("nav");
    const handleScroll = () => { nav?.classList.toggle("nav--scrolled", window.scrollY > 20); };
    const mobileToggle = document.querySelector(".nav__mobile-toggle");
    const mobileMenu = document.getElementById("mobileMenu");
    const mobileClose = document.querySelector(".nav__mobile-close");
    const openMenu = () => { mobileMenu?.classList.add("is-open"); mobileToggle?.setAttribute("aria-expanded", "true"); };
    const closeMenu = () => { mobileMenu?.classList.remove("is-open"); mobileToggle?.setAttribute("aria-expanded", "false"); };
    const menuLinks = Array.from(mobileMenu?.querySelectorAll("a:not(.dropdown__trigger)") ?? []);

    document.addEventListener("click", handleDropdown);
    document.addEventListener("keydown", handleEsc);
    window.addEventListener("scroll", handleScroll, { passive: true });
    mobileToggle?.addEventListener("click", openMenu);
    mobileClose?.addEventListener("click", closeMenu);
    menuLinks.forEach((a) => a.addEventListener("click", closeMenu));
    return () => {
      document.removeEventListener("click", handleDropdown);
      document.removeEventListener("keydown", handleEsc);
      window.removeEventListener("scroll", handleScroll);
      mobileToggle?.removeEventListener("click", openMenu);
      mobileClose?.removeEventListener("click", closeMenu);
      menuLinks.forEach((a) => a.removeEventListener("click", closeMenu));
    };
  }, []);

  return (
    <>
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:top-4 focus:left-4 focus:z-50 focus:bg-white focus:text-black focus:px-4 focus:py-2 focus:rounded"
        data-testid="link-skip-to-content"
      >
        Skip to content
      </a>
      <nav className="nav" id="nav" role="banner" aria-label="Primary" data-testid="if-header">
        <div className="nav__inner">
          <a href="/" className="nav__logo" aria-label="Capavate Home" data-testid="link-header-logo">
            <img src={logoPath} alt="Capavate" className="nav-logo-img" id="nav-logo-img" />
          </a>
          <ul className="nav__links" role="list">
            <li><a href="#audiences">Who It's For</a></li>
            <li><a href="#multiplier">Multiplier Effect</a></li>
            <li><a href="#platform">Platform</a></li>
            <li><a href="#pricing">Pricing</a></li>
            <li><a href={IF_LINKS.learn}>Knowledge Hub</a></li>
          </ul>
          <div className="nav__actions">
            <div className="dropdown">
              <button
                className="dropdown__trigger btn btn--ghost btn--sm"
                aria-expanded="false"
                aria-haspopup="menu"
                aria-controls="header-signin-menu"
                type="button"
              >
                Sign In
                <svg width={10} height={10} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} aria-hidden="true" style={{ marginLeft: 6 }}>
                  <path d="M6 9l6 6 6-6" />
                </svg>
              </button>
              <div className="dropdown__menu" id="header-signin-menu" role="menu">
                <a href={IF_LINKS.investorLogin} className="dropdown__item" data-testid="link-header-investor-login">
                  <span className="dropdown__icon">📊</span>
                  <div>
                    <strong>For Investors</strong>
                    <small>Your issuer-recorded portfolio and network</small>
                  </div>
                </a>
                <a href={IF_LINKS.founderSignup} className="dropdown__item" data-testid="link-header-founder-signup">
                  <span className="dropdown__icon">🏢</span>
                  <div>
                    <strong>For Founders</strong>
                    <small>Manage your investor network</small>
                  </div>
                </a>
                <a href={IF_LINKS.partnerLogin} className="dropdown__item" data-testid="link-header-partner-login">
                  <span className="dropdown__icon">🤝</span>
                  <div>
                    <strong>Consortium Partners</strong>
                    <small>Manage your portfolio &amp; pipeline</small>
                  </div>
                </a>
              </div>
            </div>
            <a href={IF_LINKS.nominate} className="btn btn--primary btn--sm text-white" data-testid="link-header-nominate">
              {IF_LABELS.nominateShort}
            </a>
          </div>
          <button className="nav__mobile-toggle" aria-label="Open menu" aria-expanded="false" type="button">
            <svg width={24} height={24} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden="true">
              <path d="M4 7h16M4 12h16M4 17h16" />
            </svg>
          </button>
        </div>
        <div className="nav__mobile-menu" id="mobileMenu">
          <button className="nav__mobile-close" aria-label="Close menu" type="button">×</button>
          <div className="d-flex flex-column text-center gap-2 ">
            <a href="#audiences">Who It's For</a>
            <a href="#multiplier">Multiplier Effect</a>
            <a href="#platform">Platform</a>
            <a href="#pricing">Pricing</a>
            <a href={IF_LINKS.learn}>Knowledge Hub</a>
            <hr style={{ width: 60, border: "none", borderTop: "1px solid var(--color-divider)", margin: "var(--space-2) 0" }} />
            <a href={IF_LINKS.investorLogin} data-testid="link-mobile-investor-login">For Investors</a>
            <a href={IF_LINKS.founderSignup} data-testid="link-mobile-founder-signup">For Founders</a>
            <a href={IF_LINKS.partnerLogin} data-testid="link-mobile-partner-login">Consortium Partner Sign In</a>
            <a href={IF_LINKS.partnerApply} data-testid="link-mobile-partner-apply">Apply: Consortium Partners</a>
            <a href={IF_LINKS.founderSignup} data-testid="link-mobile-founder-register">{IF_LABELS.companyRegister}</a>
            <a href={IF_LINKS.nominate} className="btn btn--primary text-white" data-testid="link-mobile-nominate">
              {IF_LABELS.nominate}
            </a>
          </div>
        </div>
      </nav>
    </>
  );
}

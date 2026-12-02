import { useState, type CSSProperties, type FormEvent } from "react";
import { apiRequest, ApiError } from "@/lib/queryClient";
import {
  NOMINATION_LIMITS,
  NOMINATION_PUBLIC_PATH,
  type NominationSubmitRequest,
  type NominationSubmitResponse,
} from "@shared/companyNomination";
import { useIfScrollReveal } from "./ifShared";

/**
 * HP2670 · "Nominate a company you've invested in" — the investor-first entry
 * point. Owner rulings (home page doc §9–10): only a company can issue an
 * investor's invitation; an investor may INITIATE one by nominating a
 * portfolio company; the company registers through the existing path and
 * invites the investor from its register. This form does exactly that and
 * nothing else — no position is recorded (owner §10).
 *
 * Truthfulness rules on this surface:
 *   - step 1 only asks the nominator to confirm their own email; the founder's
 *     invitation is sent AFTER that confirmation (double opt-in), so the only
 *     promise made here is "check your inbox";
 *   - the server answers step 1 identically whether it stored the row or
 *     refused it (no oracle for "has this founder already been nominated?");
 *   - the position/accreditation checkbox is a DECLARATION, labelled as one,
 *     recorded with a timestamp and never shown as a checked status;
 *   - the hidden `hp_trap` field is a honeypot; a filled honeypot is
 *     accepted silently by the server and stores nothing.
 */
type Phase = "idle" | "submitting" | "done" | "error";

const EMPTY: NominationSubmitRequest = {
  nominatorName: "", nominatorEmail: "", companyName: "", founderEmail: "", note: "", consentDeclared: false, hp_trap: "",
};

export default function IfNominate() {
  useIfScrollReveal();
  const [form, setForm] = useState<NominationSubmitRequest>(EMPTY);
  const [phase, setPhase] = useState<Phase>("idle");
  const [error, setError] = useState<string>("");
  const [result, setResult] = useState<NominationSubmitResponse | null>(null);

  const set = (k: keyof NominationSubmitRequest) => (e: { target: { value: string } }) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (phase === "submitting") return;
    setError("");
    if (!form.nominatorName.trim() || !form.nominatorEmail.trim() || !form.companyName.trim() || !form.founderEmail.trim()) {
      setError("Please fill in your name, your email, the company and the founder's email.");
      setPhase("error");
      return;
    }
    if (!form.consentDeclared) {
      setError("Please tick the declaration that you hold a position in this company and are an accredited investor.");
      setPhase("error");
      return;
    }
    setPhase("submitting");
    try {
      const res = await apiRequest("POST", NOMINATION_PUBLIC_PATH, form);
      const body = (await res.json()) as NominationSubmitResponse;
      setResult(body);
      setPhase("done");
    } catch (err) {
      const msg = err instanceof ApiError
        ? (err.message || "The nomination could not be recorded. Please retry.")
        : "The nomination could not be recorded. Please retry.";
      setError(msg);
      setPhase("error");
    }
  }

  return (
    <section className="nominate section" id="nominate" data-testid="if-nominate">
      <div className="container">
        <div className="nominate__inner js-reveal" style={{ "--reveal-delay": "0s" } as CSSProperties}>
          <div className="nominate__copy">
            <div className="eyebrow"><span className="eyebrow__dot"></span> Start here</div>
            <h2 className="section-title">Nominate a company <em>you've invested in.</em></h2>
            <p className="section-sub">
              Capavate is invitation-only, and only a company can issue an investor's invitation. Tell us one company you hold a position in. After you confirm your email, we send the founder the standard registration invitation; once the company registers and puts its register on record, your invitation comes from it.
            </p>
            <ul className="nominate__facts">
              <li>Free to nominate, and free to be on the network. Collective membership, if you apply later, has its own application and membership fees.</li>
              <li>Nothing is published about you or the company. This form records no position: your seat appears only when the company puts you on its register and invites you.</li>
              <li>Your name and email are shared with the founder after you confirm. The founder's address is stored to send the invitation and to honour opt-out.</li>
            </ul>
          </div>

          {phase === "done" && result ? (
            <div className="nominate__form nominate__form--done" role="status" data-testid="nominate-success">
              <h3 className="nominate__done-title">Check your inbox.</h3>
              <p className="nominate__done-body">
                We sent a confirmation link to <strong>{form.nominatorEmail.trim()}</strong>. The founder of {form.companyName.trim()} receives the registration invitation only after you confirm. If nothing arrives within a few minutes, check your spam folder.
              </p>
              <p className="nominate__fine">Reference <code data-testid="nominate-receipt">{result.receiptId}</code>. {result.nextStep}</p>
            </div>
          ) : (
            <form className="nominate__form" onSubmit={onSubmit} noValidate data-testid="nominate-form">
              <label>Your name
                <input type="text" name="nominatorName" autoComplete="name" required maxLength={NOMINATION_LIMITS.name} value={form.nominatorName} onChange={set("nominatorName")} placeholder="Jane Investor" data-testid="nominate-name" />
              </label>
              <label>Your email
                <input type="email" name="nominatorEmail" autoComplete="email" required maxLength={NOMINATION_LIMITS.email} value={form.nominatorEmail} onChange={set("nominatorEmail")} placeholder="jane@example.com" data-testid="nominate-email" />
              </label>
              <label>Company you've invested in
                <input type="text" name="companyName" autoComplete="organization" required maxLength={NOMINATION_LIMITS.company} value={form.companyName} onChange={set("companyName")} placeholder="TechCo Ltd" data-testid="nominate-company" />
              </label>
              <label>Founder's email
                <input type="email" name="founderEmail" required maxLength={NOMINATION_LIMITS.email} value={form.founderEmail} onChange={set("founderEmail")} placeholder="founder@techco.com" data-testid="nominate-founder-email" />
              </label>
              <label>Note for the Capavate team — not sent to the founder
                <textarea name="note" rows={3} maxLength={NOMINATION_LIMITS.note} value={form.note ?? ""} onChange={set("note")} placeholder="Optional — e.g. Series A, 2024." data-testid="nominate-note" />
              </label>
              {/* Honeypot: hidden from people, filled by bots. Server accepts silently and stores nothing. */}
              <label className="nominate__hp" aria-hidden="true">Reference
                <input type="text" name="hp_trap" tabIndex={-1} autoComplete="off" value={form.hp_trap ?? ""} onChange={set("hp_trap")} data-testid="nominate-honeypot" />
              </label>
              <label className="nominate__consent">
                <input type="checkbox" name="consentDeclared" checked={form.consentDeclared} onChange={(e) => setForm((f) => ({ ...f, consentDeclared: e.target.checked }))} data-testid="nominate-consent" />
                <span>I declare that I hold a position in this company and that I am an accredited investor. Capavate records this declaration and does not check it.</span>
              </label>
              <button type="submit" className="btn btn--primary btn--lg text-white" disabled={phase === "submitting"} data-testid="nominate-submit">
                {phase === "submitting" ? "Sending…" : "Send me the confirmation link"}
              </button>
              {phase === "error" && error ? <p className="nominate__error" role="alert" data-testid="nominate-error">{error}</p> : null}
              <p className="nominate__fine">The founder decides whether to register. Nothing is published, and no position is recorded, until the company puts you on its register.</p>
            </form>
          )}
        </div>
      </div>
    </section>
  );
}

/**
 * RL2779 W-9 (owner decision D-7) — the REAL wizard, mounted, for a company with no
 * subscription.
 *
 *   U-1  unpaid: the wizard renders (no paid-plan interstitial) with the free-to-build
 *        banner; paid: no banner
 *   U-2  ?type=foundation initialises the round type
 *   P-1  402 on "Create round" → the paywall dialog (tier text from /api/billing/tiers,
 *        referral + discount copy, "nothing registered yet"); the draft is in BOTH
 *        stores with the envelope and WITHOUT the attestation; the resume marker is
 *        written; "Continue to subscribe" navigates to /founder/subscribe
 *   R-1  ?resume=1 restores the draft to the Review step; the attestation is empty so
 *        Create is inert until the founder signs again; the re-sent POST carries the
 *        restored round; success clears the draft and the marker
 *   R-2  corrupt storage on resume → discarded with a notice; draft of another
 *        company (company switch) → discarded with a notice
 *   A-1  a 402 on the add-on POST (parent registered) → the paywall in its
 *        "parent registered" form; the draft names the parent round and keeps the add-on
 */
import { ROUND_CREATE_TERM_KEYS } from "@shared/roundWizardTerms";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { RoleProvider } from "@/lib/role";
import { TooltipProvider } from "@/components/ui/tooltip";
import { w212SignOff } from "./_w212SignOff";

const navigate = vi.fn();
vi.mock("wouter", async () => {
  const actual = await vi.importActual<typeof import("wouter")>("wouter");
  return { ...actual, useLocation: () => [window.location.pathname, navigate] };
});

const CO = "co_w9_wizard";
const USER = "u_w9_wizard";
let activeCompanyId = CO;
vi.mock("@/lib/useActiveCompany", () => ({
  useActiveCompanyId: () => activeCompanyId,
  useActiveCompany: () => ({
    isLoading: false,
    data: { company: { id: activeCompanyId, companyName: "W9 Co", defaultCurrency: "USD", billing: { plan: "Founder Free" } } },
  }),
}));

import RoundNew from "../RoundNew";
import { roundDraftKey, RESUME_MARKER_KEY, saveRoundDraft } from "@/lib/roundDraftStorage";

let hasAccess = false;
let isAdmin = false;
let posts: Array<Record<string, any>> = [];
let postPlan: Array<{ status: number; body: unknown }> = [];

function res(status: number, body: unknown): Response {
  const text = JSON.stringify(body);
  return { ok: status >= 200 && status < 300, status, statusText: String(status), text: async () => text, json: async () => JSON.parse(text), clone: () => res(status, body) } as unknown as Response;
}
const PAYWALL_BODY = { ok: false, error: "SUBSCRIPTION_REQUIRED", companyId: CO, subscribeUrl: "/founder/subscribe", message: "Registering a round needs an active Capavate subscription for this company." };

function installFetch() {
  vi.stubGlobal("fetch", vi.fn(async (url: unknown, init?: RequestInit) => {
    const u = String(url);
    const method = (init?.method ?? "GET").toUpperCase();
    if (u === "/api/rounds" && method === "POST") {
      posts.push(JSON.parse(String(init?.body ?? "{}")));
      const next = postPlan.shift() ?? { status: 200, body: { id: "rnd_w9_new" } };
      return res(next.status, next.body);
    }
    if (u === "/api/auth/me") return res(200, { isAuthed: true, userId: USER, isAdmin });
    if (u.startsWith("/api/founder/companies/") && u.endsWith("/billing")) return res(200, { standing: { hasAccess, state: hasAccess ? "active_annual" : "unsubscribed" } });
    if (u === "/api/billing/tiers") return res(200, { ok: true, tiers: [{ id: "tier_annual", name: "Capavate Annual", status: "live", annualPriceCents: 84000, currency: "USD", description: "Registered rounds, the cap table and investor updates for one company.", annualDisplay: { line: "$840.00 per year" } }] });
    if (u.startsWith("/api/rounds/name-availability")) return res(200, { available: true });
    if (u.includes("/securities")) return res(200, []);
    if (u.includes("investor-crm")) return res(200, { contacts: [] });
    return res(200, {});
  }));
}

function renderWizard() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}><RoleProvider><TooltipProvider><RoundNew /><Toaster /></TooltipProvider></RoleProvider></QueryClientProvider>,
  );
}

async function walkToReview(name = "W9 Formation SAFE") {
  fireEvent.change(await screen.findByTestId("input-round-name"), { target: { value: name } });
  fireEvent.click(screen.getByTestId("round-category-unpriced"));
  fireEvent.click(await screen.findByTestId("instrument-safe_post"));
  fireEvent.click(screen.getByTestId("button-next"));
  fireEvent.change(await screen.findByTestId("input-cap"), { target: { value: "8000000" } });
  fireEvent.change(screen.getByTestId("input-target"), { target: { value: "500000" } });
  fireEvent.click(screen.getByTestId("button-next"));
  fireEvent.change(await screen.findByTestId("input-open"), { target: { value: "2026-09-01" } });
  fireEvent.change(screen.getByTestId("input-close"), { target: { value: "2026-12-31" } });
  fireEvent.click(screen.getByTestId("button-next"));
  await screen.findByTestId("step-investors");
  fireEvent.click(screen.getByTestId("button-next"));
  return screen.findByTestId("button-create");
}

function setUrl(search: string) {
  window.history.replaceState({}, "", `/founder/rounds/new${search}`);
}
const draft = () => JSON.parse(window.localStorage.getItem(roundDraftKey(USER, CO)) ?? "null");

describe("RL2779 W-9 — the wizard is free to build; the paywall is at registration", () => {
  beforeEach(() => {
    hasAccess = false; isAdmin = false; posts = []; postPlan = []; activeCompanyId = CO;
    navigate.mockClear();
    window.sessionStorage.clear(); window.localStorage.clear();
    setUrl("");
    installFetch();
  });
  afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

  for (const instrument of ["warrant", "option_pool"]) {
    it(`RL2781 S12: canonical admin sees the reason and sends it on parent and ${instrument} add-on POSTs`, async () => {
      isAdmin = true;
      postPlan = [
        { status: 200, body: { id: "rnd_reason_parent", termsStored: [...ROUND_CREATE_TERM_KEYS] } },
        { status: 200, body: { id: "rnd_reason_child", termsStored: [...ROUND_CREATE_TERM_KEYS] } },
      ];
      renderWizard();
      const create = await walkToReview(`Admin support ${instrument}`);
      fireEvent.change(await screen.findByLabelText("Reason for registering without a subscription"), { target: { value: "  Approved support registration  " } });
      if (instrument === "warrant") {
        fireEvent.click(screen.getByTestId("addon-warrant-toggle"));
        fireEvent.change(await screen.findByTestId("addon-warrant-shares"), { target: { value: "1000" } });
        fireEvent.change(screen.getByTestId("addon-warrant-strike"), { target: { value: "0.01" } });
      } else {
        fireEvent.click(screen.getByTestId("addon-pool-toggle"));
        fireEvent.change(await screen.findByTestId("addon-pool-size"), { target: { value: "1000" } });
      }
      w212SignOff();
      fireEvent.click(create);
      await waitFor(() => expect(posts).toHaveLength(2));
      expect(posts[1].instrument).toBe(instrument);
      for (const post of posts) expect(post.adminBypassReason).toBe("Approved support registration");
    });
  }

  it("U-1 unpaid: the wizard renders with the free-to-build banner (no interstitial); paid: no banner", async () => {
    renderWizard();
    expect(await screen.findByTestId("input-round-name")).toBeTruthy();
    expect((await screen.findByTestId("text-formation-free")).textContent).toBe("Build your Formation round for free; you pay when you register it.");
    expect(screen.queryByText(/Upgrade to/i)).toBeNull();
    cleanup();
    hasAccess = true;
    renderWizard();
    await screen.findByTestId("input-round-name");
    await waitFor(() => expect((fetch as any).mock.calls.some((c: any[]) => String(c[0]).endsWith("/billing"))).toBe(true));
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.queryByTestId("banner-formation-free")).toBeNull();
  });

  it("U-2 ?type=foundation initialises the round type", async () => {
    setUrl("?type=foundation");
    renderWizard();
    const trigger = await screen.findByTestId("select-round-type");
    expect(trigger.textContent).toContain("Foundation (Round 0)");
    cleanup();
    setUrl("?type=not_a_type");
    renderWizard();
    expect((await screen.findByTestId("select-round-type")).textContent).not.toContain("Foundation (Round 0)");
  });

  it("P-1 402 → paywall dialog; draft kept in both stores without the attestation; marker written; continue → /founder/subscribe", async () => {
    postPlan = [{ status: 402, body: PAYWALL_BODY }];
    renderWizard();
    const create = await walkToReview();
    expect(screen.queryByTestId("admin-round-registration-reason")).toBeNull();
    w212SignOff();
    fireEvent.click(create);
    const dialog = await screen.findByTestId("dialog-round-paywall");
    expect(dialog.textContent).toContain("Nothing has been registered yet");
    expect(screen.getByTestId("text-round-paywall-what").textContent).toMatch(/come straight back/);
    expect((await screen.findByTestId("text-round-paywall-plan-name")).textContent).toContain("Capavate Annual");
    expect(screen.getByTestId("text-round-paywall-plan-name").textContent).toContain("$840.00 per year");
    expect(screen.getByTestId("text-round-paywall-codes").textContent).toMatch(/referral codes and discount codes/);
    expect(screen.getByTestId("text-round-paywall-codes").textContent).toMatch(/enter your discount code again/);
    expect(screen.queryByTestId("text-round-paywall-draft-not-kept")).toBeNull();

    const env = draft();
    expect(env).toMatchObject({ schemaVersion: 1, companyId: CO, actorUserId: USER });
    expect(env.payload.form.name).toBe("W9 Formation SAFE");
    expect(env.payload.step).toBe(5);
    const raw = window.localStorage.getItem(roundDraftKey(USER, CO))!;
    expect(raw).not.toMatch(/attestation|w212|Test Founder/i);
    expect(window.sessionStorage.getItem(roundDraftKey(USER, CO))).toBe(raw);
    expect(JSON.parse(window.localStorage.getItem(RESUME_MARKER_KEY)!)).toEqual({ path: "/founder/rounds/new?resume=1", companyId: CO, actorUserId: USER });
    /* Not shown as a creation failure. */
    expect(screen.queryByText("Failed to create round")).toBeNull();

    fireEvent.click(screen.getByTestId("button-round-paywall-continue"));
    expect(navigate).toHaveBeenCalledWith("/founder/subscribe");
  });

  it("P-2 (integration, SOL-07) marker-only failure: the draft is kept but the dialog no longer promises an automatic return; total storage failure: the dialog says the round is NOT kept", async () => {
    const quota = Object.assign(new Error("full"), { name: "QuotaExceededError" });
    const realSet = Storage.prototype.setItem;
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (this: Storage, k: string, v: string) {
      if (k === RESUME_MARKER_KEY) throw quota;
      return realSet.call(this, k, v);
    });
    postPlan = [{ status: 402, body: PAYWALL_BODY }];
    renderWizard();
    { const create = await walkToReview("W9 Marker fails"); w212SignOff(); fireEvent.click(create); }
    await screen.findByTestId("dialog-round-paywall");
    expect(screen.getByTestId("text-round-paywall-what").textContent).toMatch(/open New round to pick it up/);
    expect(screen.getByTestId("text-round-paywall-what").textContent).not.toMatch(/straight back/);
    expect(screen.queryByTestId("text-round-paywall-draft-not-kept")).toBeNull();
    expect(draft().payload.form.name).toBe("W9 Marker fails");
    expect(window.localStorage.getItem(RESUME_MARKER_KEY)).toBeNull();
    vi.restoreAllMocks();
    cleanup();
    window.localStorage.clear(); window.sessionStorage.clear();

    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw quota; });
    postPlan = [{ status: 402, body: PAYWALL_BODY }];
    renderWizard();
    { const create = await walkToReview("W9 Storage denied"); w212SignOff(); fireEvent.click(create); }
    await screen.findByTestId("dialog-round-paywall");
    expect(screen.getByTestId("text-round-paywall-what").textContent).toMatch(/could not keep a copy/);
    expect(screen.getByTestId("text-round-paywall-what").textContent).not.toMatch(/is kept in this browser/);
    expect(screen.getByTestId("text-round-paywall-draft-not-kept").textContent).toMatch(/enter it again after subscribing/);
    vi.restoreAllMocks();
  });

  it("R-1 ?resume=1 restores to Review; the founder signs again; the re-sent round registers; storage is cleared", async () => {
    postPlan = [{ status: 402, body: PAYWALL_BODY }];
    renderWizard();
    const create0 = await walkToReview("W9 Resumed SAFE");
    w212SignOff();
    fireEvent.click(create0);
    await screen.findByTestId("dialog-round-paywall");
    cleanup();

    hasAccess = true;
    posts = [];
    postPlan = [{ status: 200, body: { id: "rnd_w9_resumed", termsStored: [...ROUND_CREATE_TERM_KEYS] } }];
    setUrl("?resume=1");
    renderWizard();
    expect(await screen.findByTestId("banner-round-draft-restored")).toBeTruthy();
    const create = await screen.findByTestId("button-create");
    /* attestation not carried over: the control is inert until signed again */
    expect((create as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByTestId("input-round-attestation-legalname") as HTMLInputElement).value).toBe("");
    w212SignOff();
    await waitFor(() => expect((screen.getByTestId("button-create") as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(screen.getByTestId("button-create"));
    await waitFor(() => expect(posts.length).toBe(1));
    expect(posts[0]).toMatchObject({ companyId: CO, name: "W9 Resumed SAFE", instrument: "safe_post", creationAttestationAccepted: true });
    await waitFor(() => expect(navigate).toHaveBeenCalledWith("/founder/rounds/rnd_w9_resumed"));
    expect(window.localStorage.getItem(roundDraftKey(USER, CO))).toBeNull();
    expect(window.sessionStorage.getItem(roundDraftKey(USER, CO))).toBeNull();
    expect(window.localStorage.getItem(RESUME_MARKER_KEY)).toBeNull();
  });

  it("R-2 corrupt storage → discarded with a notice; a draft from another company (company switch) → discarded with a notice", async () => {
    window.localStorage.setItem(roundDraftKey(USER, CO), "{corrupt");
    setUrl("?resume=1");
    renderWizard();
    expect((await screen.findByTestId("text-round-draft-notice")).textContent).toMatch(/could not be read, so it was discarded/);
    expect((screen.getByTestId("input-round-name") as HTMLInputElement).value).toBe("");
    expect(window.localStorage.getItem(roundDraftKey(USER, CO))).toBeNull();
    cleanup();

    /* SOL-06 (integration): structurally corrupt but VALID JSON — a non-string round name inside an
       otherwise valid envelope — is discarded with the notice, never spread into live state (no crash). */
    saveRoundDraft({ userId: USER, companyId: CO, payload: {
      step: 5, form: { type: "seed", name: 42, targetAmount: null }, termsheetChoice: "skip", attachToRound: "",
      addonWarrant: false, addonWarrantDraft: { sharesAuthorized: "", strikePrice: "", expiryYears: "10" }, addonPool: false, addonPoolDraft: {},
      pricePerShareOverridden: false, selectedShareholders: [], currencyTouched: false, manualDraft: {}, parentRoundId: null,
    } });
    setUrl("?resume=1");
    renderWizard();
    expect((await screen.findByTestId("text-round-draft-notice")).textContent).toMatch(/could not be read, so it was discarded/);
    expect((screen.getByTestId("input-round-name") as HTMLInputElement).value).toBe("");
    expect(window.localStorage.getItem(roundDraftKey(USER, CO))).toBeNull();
    cleanup();

    /* The founder saved on company A, then switched to company B before resuming. */
    saveRoundDraft({ userId: USER, companyId: "co_w9_A", payload: { step: 5 } });
    activeCompanyId = "co_w9_B";
    /* and a tampered copy under B's key that names A */
    window.localStorage.setItem(roundDraftKey(USER, "co_w9_B"), window.localStorage.getItem(roundDraftKey(USER, "co_w9_A"))!);
    renderWizard();
    expect((await screen.findByTestId("text-round-draft-notice")).textContent).toMatch(/different company or account/);
    expect(window.localStorage.getItem(roundDraftKey(USER, "co_w9_B"))).toBeNull();
    /* A's own draft is untouched. */
    expect(window.localStorage.getItem(roundDraftKey(USER, "co_w9_A"))).not.toBeNull();
  });

  it("A-1 add-on 402 after the parent registered → the 'parent registered' paywall; the draft keeps only the add-on and names the parent", async () => {
    hasAccess = true;
    postPlan = [{ status: 200, body: { id: "rnd_w9_parent", termsStored: [...ROUND_CREATE_TERM_KEYS] } }, { status: 402, body: PAYWALL_BODY }];
    renderWizard();
    const create = await walkToReview("W9 Parent SAFE");
    /* choose a warrant add-on on the Review step */
    const toggle = screen.queryByTestId("addon-warrant-toggle") ?? screen.queryByTestId("checkbox-addon-warrant");
    if (!toggle) throw new Error("warrant add-on control not found");
    fireEvent.click(toggle);
    fireEvent.change(await screen.findByTestId("addon-warrant-shares"), { target: { value: "1000" } });
    fireEvent.change(screen.getByTestId("addon-warrant-strike"), { target: { value: "0.01" } });
    w212SignOff();
    fireEvent.click(create);
    await waitFor(() => expect(posts.length).toBe(2));
    expect(posts[1]).toMatchObject({ instrument: "warrant", parentRoundId: "rnd_w9_parent" });
    expect((await screen.findByTestId("text-round-paywall-title")).textContent).toBe("Subscribe to add the rest of this round");
    const env = draft();
    expect(env.payload).toMatchObject({ parentRoundId: "rnd_w9_parent", addonWarrant: true, addonPool: false, selectedShareholders: [] });
    expect(navigate).not.toHaveBeenCalledWith("/founder/rounds/rnd_w9_parent");

    /* RL2779 integration (Sol post-build BLOCK): "Keep editing", then Create again in the SAME mounted
       wizard, must send ONLY the refused add-on — never a second parent round, never the investor
       picks again — and a second 402 must keep the parent id in the saved draft. */
    fireEvent.click(screen.getByTestId("button-round-paywall-stay"));
    await waitFor(() => expect(screen.queryByTestId("text-round-paywall-title")).toBeNull());
    expect((await screen.findByTestId("banner-round-draft-restored")).textContent).toMatch(/Your round is registered/);
    postPlan = [{ status: 402, body: PAYWALL_BODY }];
    /* same mount: the attestation signed above is still in state (no restore happened) */
    expect((screen.getByTestId("button-create") as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(screen.getByTestId("button-create"));
    await waitFor(() => expect(posts.length).toBe(3));
    expect(posts[2]).toMatchObject({ instrument: "warrant", parentRoundId: "rnd_w9_parent" });
    expect(posts.filter(p => (p as { parentRoundId?: unknown }).parentRoundId == null)).toHaveLength(1);
    await screen.findByTestId("text-round-paywall-title");
    expect(draft().payload).toMatchObject({ parentRoundId: "rnd_w9_parent", addonWarrant: true, selectedShareholders: [] });
  });

  async function addWarrant() {
    const toggle = screen.queryByTestId("addon-warrant-toggle") ?? screen.queryByTestId("checkbox-addon-warrant");
    if (!toggle) throw new Error("warrant add-on control not found");
    fireEvent.click(toggle);
    fireEvent.change(await screen.findByTestId("addon-warrant-shares"), { target: { value: "1000" } });
    fireEvent.change(screen.getByTestId("addon-warrant-strike"), { target: { value: "0.01" } });
  }

  it("A-2 (integration, SOL-04) an add-on that answers 200 without acknowledging its terms is named in the read-back banner; no navigation, no second issuance", async () => {
    hasAccess = true;
    postPlan = [
      { status: 200, body: { id: "rnd_w9_parent2", termsStored: [...ROUND_CREATE_TERM_KEYS] } },
      { status: 200, body: { id: "rnd_w9_warrant2", termsStored: [] } },
    ];
    renderWizard();
    const create = await walkToReview("W9 Parent ack");
    await addWarrant();
    w212SignOff();
    fireEvent.click(create);
    await waitFor(() => expect(posts.length).toBe(2));
    const banner = await screen.findByTestId("created-terms-not-stored");
    expect(banner.textContent).toMatch(/Warrant round rnd_w9_warrant2: not stored — /);
    expect(banner.textContent).toMatch(/Strike price|strikePrice/);
    expect(navigate).not.toHaveBeenCalled();
    expect((screen.getByTestId("button-create") as HTMLButtonElement).disabled).toBe(true);
  });

  it("A-3 (integration, SOL-05) a parent read-back gap survives the add-on paywall and the payment detour: it is shown again after ?resume=1", async () => {
    hasAccess = true;
    const stored = ROUND_CREATE_TERM_KEYS.filter(k => k !== "safeType");
    postPlan = [{ status: 200, body: { id: "rnd_w9_parent3", termsStored: stored } }, { status: 402, body: PAYWALL_BODY }];
    renderWizard();
    const create = await walkToReview("W9 Parent gap");
    await addWarrant();
    w212SignOff();
    fireEvent.click(create);
    await screen.findByTestId("text-round-paywall-title");
    expect(draft().payload.termGap).toMatchObject({ id: "rnd_w9_parent3", fields: ["safeType"] });
    cleanup();

    setUrl("?resume=1");
    renderWizard();
    const notice = await screen.findByTestId("restored-terms-not-stored");
    expect(notice.textContent).toMatch(/Still to complete on your registered round: SAFE cap convention/);
    expect((await screen.findByTestId("banner-round-draft-restored")).textContent).toMatch(/Your round is registered/);
  });
});

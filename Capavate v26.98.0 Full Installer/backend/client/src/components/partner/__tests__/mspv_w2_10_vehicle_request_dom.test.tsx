/**
 * MSPV Wave 2 · G2b · W2-10 · DOM: the purpose picker reads the lookup, the formation fields appear for the
 * formation purpose and are posted with the request, a link-only company can ask its linked partner, the round
 * page card sends a formation request and shows it once sent, an unlinked member is offered the partner directory
 * and a non-member is not (fix round 1, C-09), and the partner's formation card shows the
 * round's four allow-listed facts only, with the form-vehicle and decline actions.
 */
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const apiRequestMock = vi.fn();
vi.mock("@/lib/queryClient", async () => {
  const actual = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  return { ...actual, apiRequest: (...args: unknown[]) => apiRequestMock(...args) };
});

import { FounderReferralProgram, FounderVehicleRequestCard, PartnerReferralRequests } from "../CompanyReferralRequests";

const V = "founder.vehicle_request";
const LABELS: Record<string, { title: string | null; body: string }> = {
  "help_request.purpose.round_preparation.label": { title: "Round preparation", body: "Round preparation" },
  "help_request.purpose.advisory.label": { title: "Advisory", body: "Advisory" },
  "help_request.purpose.vehicle_formation.label": { title: "Form a vehicle", body: "Form a vehicle" },
  "help_request.purpose.vehicle_formation.description": { title: "Form a vehicle", body: "Ask the partner to set up a managed vehicle." },
  [`${V}.ask`]: { title: "Ask your partner for help", body: "x" },
  [`${V}.round`]: { title: "Round", body: "x" },
  [`${V}.choose_round`]: { title: "Choose a round", body: "x" },
  [`${V}.investor_count`]: { title: "Expected number of investors", body: "Leave it empty if you do not know yet." },
  [`${V}.company_pays`]: { title: "The company pays the formation fee", body: "x" },
  [`${V}.fee_quote`]: { title: "Formation fee quote", body: "The fee is frozen with your request." },
  [`${V}.fee_set_at_creation`]: { title: "Formation fee set later", body: "The fee is set at vehicle creation." },
  [`${V}.fee_payer`]: { title: "Accept the disclosure first", body: "Read and accept the founder disclosure first." },
  [`${V}.what`]: { title: "Ask a partner to form a vehicle", body: "Choose the round." },
  [`${V}.message`]: { title: "Message to your partner", body: "x" },
  [`${V}.contact_sharing`]: { title: "Contact details you share", body: "The partner receives these." },
  [`${V}.contact_consent`]: { title: "I agree to share these contact details with the partner", body: "x" },
  [`${V}.send`]: { title: "Send request", body: "x" },
  [`${V}.sent`]: { title: "Request sent", body: "Your request has been sent to the partner." },
  [`${V}.status`]: { title: "Your request", body: "x" },
  [`${V}.cancel`]: { title: "Cancel request", body: "x" },
  [`${V}.no_linked_partner`]: { title: "No linked partner yet", body: "Your company is not linked with a partner." },
  [`${V}.directory`]: { title: "Open the partner directory", body: "As a Collective member you can find a partner in the directory." },
  [`${V}.card.round_name`]: { title: "Round", body: "x" },
  [`${V}.card.instrument`]: { title: "Instrument", body: "x" },
  [`${V}.card.target`]: { title: "Target", body: "x" },
  [`${V}.card.close_date`]: { title: "Close date", body: "x" },
  [`${V}.card.not_set`]: { title: "Not set", body: "x" },
  [`${V}.form_vehicle`]: { title: "Form the vehicle", body: "Start a managed vehicle draft." },
  [`${V}.draft_created`]: { title: "Draft created", body: "A managed vehicle draft has been created from the request." },
  [`${V}.card.decline`]: { title: "Decline request", body: "Declining closes this request." },
  [`${V}.card.decline_reason`]: { title: "Reason (optional)", body: "The founder sees this reason." },
  [`${V}.card.declined`]: { title: "Request declined", body: "You declined this request." },
  "help_request.state.requested": { title: "Sent", body: "Waiting for the partner." },
  "help_request.state.declined": { title: "Declined", body: "The partner declined the request." },
};

const future = () => new Date(Date.now() + 86_400_000).toISOString();
const preview = { companyName: "Linked Company", contactName: "Founder Person", contactEmail: "founder@example.invalid", contactPhone: null };
const purposes = ["round_preparation", "advisory", "vehicle_formation"].map((key, sort) => ({
  key, labelGuidanceKey: `help_request.purpose.${key}.label`, descriptionGuidanceKey: `help_request.purpose.${key}.description`, sort,
}));
const quote = { formationFeeMinor: 250_000, currency: "USD", templatesSha256: "a".repeat(64), quotedAt: "2026-11-01T00:00:00.000Z" };

function context(extra: Record<string, unknown> = {}) {
  return {
    ok: true, canManage: true, referral: null,
    display: { kind: "consortium_link", label: "Linked Partner", partnerId: "ptr_1", referralId: null, engagementId: null },
    contactPreview: preview, purposes, linkedPartner: { partnerId: "ptr_1", partnerName: "Linked Partner" },
    formationQuote: quote, requests: [], engagements: [], ...extra,
  };
}

function json(body: unknown) { return { ok: true, status: 200, json: async () => body } as unknown as Response; }

type Write = { method: string; url: string; body: unknown };
function route(ctx: () => unknown, writes: Write[], extra: (method: string, url: string) => unknown = () => undefined) {
  apiRequestMock.mockImplementation(async (method: string, url: string, body?: unknown) => {
    if (url.startsWith("/api/guidance")) {
      const keys = decodeURIComponent(new URL(url, "http://x").searchParams.get("keys") ?? "").split(",");
      const records: Record<string, unknown> = {};
      for (const k of keys) if (LABELS[k]) records[k] = { ...LABELS[k], why: null, example: null, ruleReference: null, glossaryKeys: null, version: 1 };
      return json({ ok: true, records, missing: keys.filter((k) => !LABELS[k]) });
    }
    if (url.startsWith("/api/disclosures/")) {
      if (method === "GET") return json({ disclosure: { id: "dv_founder_1", disclosureKey: "managed_vehicle.founder_notice", version: "1", language: "en", jurisdictionCode: null, body: "Founder notice text.", consentDocumentId: "cd_1" }, accepted: true });
      return json({ ok: true });
    }
    if (url.includes("/referral-help-context")) return json(ctx());
    if (url.startsWith("/api/rounds?companyId=")) return json([{ id: "r_seed", name: "Seed" }, { id: "r_a", name: "Series A" }]);
    const other = extra(method, url);
    if (other !== undefined) { writes.push({ method, url, body }); return json(other); }
    writes.push({ method, url, body });
    return json({ ok: true });
  });
}

const clients: QueryClient[] = [];
function mount(ui: JSX.Element) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  clients.push(client);
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

afterEach(() => { cleanup(); clients.splice(0).forEach((c) => c.clear()); apiRequestMock.mockReset(); });

describe("W2-10 founder purpose picker and formation fields", () => {
  it("lists the purposes from the lookup and posts the formation fields for a link-only company", async () => {
    const writes: Write[] = [];
    route(() => context(), writes);
    mount(<FounderReferralProgram companyId="co_1" legacyBadge={<span>Linked badge</span>} />);
    expect(await screen.findByText("Linked badge")).toBeTruthy();
    fireEvent.click(await screen.findByText("Ask your partner for help"));
    const select = await screen.findByLabelText("Referral help purpose") as HTMLSelectElement;
    await waitFor(() => expect(Array.from(select.options).map((o) => o.textContent)).toEqual(["Choose a purpose", "Round preparation", "Advisory", "Form a vehicle"]));
    expect(Array.from(select.options).map((o) => o.value)).toEqual(["", "round_preparation", "advisory", "vehicle_formation"]);
    fireEvent.change(select, { target: { value: "vehicle_formation" } });
    expect((await screen.findByTestId("purpose-description")).textContent).toBe("Ask the partner to set up a managed vehicle.");
    expect(await screen.findByTestId("vehicle-formation-fields")).toBeTruthy();
    expect((await screen.findByTestId("formation-fee-quote")).textContent).toContain("$2,500.00");
    const roundSelect = await screen.findByTestId("select-formation-round") as HTMLSelectElement;
    await waitFor(() => expect(roundSelect.options.length).toBe(3));
    fireEvent.change(roundSelect, { target: { value: "r_a" } });
    fireEvent.change(screen.getByTestId("input-formation-investor-count"), { target: { value: "12" } });
    fireEvent.click(screen.getByTestId("checkbox-formation-company-pays"));
    fireEvent.change(screen.getByLabelText("Briefly describe the help you want"), { target: { value: "Please form a vehicle." } });
    fireEvent.click(screen.getByRole("checkbox", { name: /I consent to sharing/ }));
    const send = screen.getByText("Send introduction request") as HTMLButtonElement;
    await waitFor(() => expect(send.disabled).toBe(false));
    fireEvent.click(send);
    await waitFor(() => expect(writes.find((w) => w.method === "POST")).toBeTruthy());
    expect(writes.find((w) => w.method === "POST")).toEqual({
      method: "POST", url: "/api/companies/co_1/referral-help-requests", body: {
        purpose: "vehicle_formation", message: "Please form a vehicle.", operationKey: expect.any(String),
        shareContactConfirmed: true, contactPreview: preview,
        roundId: "r_a", intendedInvestorCount: 12, companyPaysFormation: true, disclosureVersionId: "dv_founder_1",
      },
    });
  });

  it("keeps the legacy widget when the company has neither a referral nor a linked partner", async () => {
    route(() => context({ linkedPartner: null, contactPreview: null }), []);
    mount(<FounderReferralProgram companyId="co_1" legacyBadge={<span>Original widget</span>} />);
    expect(await screen.findByText("Original widget")).toBeTruthy();
    expect(screen.queryByText("Ask your partner for help")).toBeNull();
  });
});

describe("W2-10 founder round page card", () => {
  it("sends a formation request for this round with the round fixed, then shows it", async () => {
    const writes: Write[] = [];
    let sent = false;
    route(() => context({ formationQuote: null, requests: sent ? [{
      id: "help_1", companyId: "co_1", purpose: "vehicle_formation", purposeKey: "vehicle_formation", roundId: "r_seed",
      message: "m", state: "requested", version: 1, responseDueAt: future(), expiresAt: future(), overdue: false,
      createdAt: "2026-11-01T00:00:00.000Z", feeQuote: quote, conversion: null, acceptedScope: [],
    }] : [] }), writes, (method, url) => {
      if (method === "POST" && url.endsWith("/referral-help-requests")) { sent = true; return { ok: true }; }
      return undefined;
    });
    mount(<FounderVehicleRequestCard companyId="co_1" roundId="r_seed" />);
    expect(await screen.findByText("Ask a partner to form a vehicle")).toBeTruthy();
    expect(screen.queryByTestId("select-formation-round")).toBeNull();
    expect((await screen.findByTestId("formation-fee-quote")).textContent).toBe("The fee is set at vehicle creation.");
    const send = screen.getByTestId("button-send-vehicle-request") as HTMLButtonElement;
    expect(send.disabled).toBe(true);
    fireEvent.change(screen.getByTestId("input-vehicle-request-message"), { target: { value: "Form one for the seed." } });
    fireEvent.click(screen.getByTestId("checkbox-vehicle-request-consent"));
    await waitFor(() => expect(send.disabled).toBe(false));
    fireEvent.click(send);
    await waitFor(() => expect(screen.getByTestId("vehicle-request-status-line").textContent).toBe("Your request has been sent to the partner."));
    expect(writes.find((w) => w.method === "POST")?.body).toEqual({
      purpose: "vehicle_formation", message: "Form one for the seed.", operationKey: expect.any(String),
      shareContactConfirmed: true, contactPreview: preview,
      roundId: "r_seed", intendedInvestorCount: null, companyPaysFormation: false, disclosureVersionId: "dv_founder_1",
    });
    expect((await screen.findByTestId("vehicle-request-state")).textContent).toBe("Sent");
    expect(screen.getByTestId("vehicle-request-fee").textContent).toContain("$2,500.00");
    expect(screen.queryByTestId("vehicle-request-form")).toBeNull();
    expect(screen.getByTestId("button-cancel-vehicle-request")).toBeTruthy();
  });

  it("says the company has no linked partner when it has no referral and no link", async () => {
    route(() => context({ linkedPartner: null, contactPreview: null }), []);
    mount(<FounderVehicleRequestCard companyId="co_1" roundId="r_seed" />);
    expect((await screen.findByTestId("vehicle-request-not-eligible")).textContent).toBe("Your company is not linked with a partner.");
    expect(screen.queryByTestId("vehicle-request-form")).toBeNull();
    expect(screen.queryByTestId("link-vehicle-request-directory")).toBeNull();
  });

  it("offers an unlinked member the partner directory beside the explanation, and a non-member no link (C-09)", async () => {
    route(() => context({ linkedPartner: null, contactPreview: null, directoryAccess: true }), []);
    mount(<FounderVehicleRequestCard companyId="co_1" roundId="r_seed" />);
    expect((await screen.findByTestId("vehicle-request-not-eligible")).textContent).toBe("Your company is not linked with a partner.");
    const link = await screen.findByTestId("link-vehicle-request-directory");
    expect(link.getAttribute("href")).toBe("/collective/partners");
    expect(link.textContent).toBe("Open the partner directory");
    expect(screen.getByTestId("vehicle-request-directory").textContent).toContain("As a Collective member you can find a partner in the directory.");
    cleanup();
    route(() => context({ linkedPartner: null, contactPreview: null, directoryAccess: false }), []);
    mount(<FounderVehicleRequestCard companyId="co_1" roundId="r_seed" />);
    expect(await screen.findByTestId("vehicle-request-not-eligible")).toBeTruthy();
    expect(screen.queryByTestId("vehicle-request-directory")).toBeNull();
  });

  it("never offers the directory to a company that already has a partner (C-09)", async () => {
    route(() => context({ directoryAccess: true }), []);
    mount(<FounderVehicleRequestCard companyId="co_1" roundId="r_seed" />);
    expect(await screen.findByTestId("vehicle-request-form")).toBeTruthy();
    expect(screen.queryByTestId("vehicle-request-directory")).toBeNull();
  });
});

describe("W2-10 partner formation card", () => {
  it("shows the round's name, instrument, target and close date only, and forms the vehicle", async () => {
    const writes: Write[] = [];
    let formed = false;
    const card = {
      id: "help_9", companyId: "co_1", companyName: "Linked Company", purpose: "vehicle_formation",
      message: "PRIVATE MESSAGE TEXT", contact: { contactName: "Hidden Name", contactEmail: "hidden@example.invalid", contactPhone: null },
      version: 3, responseDueAt: future(), expiresAt: future(), overdue: false, declineReason: null,
      formation: { roundId: "r_seed", roundName: "Seed", instrument: "safe_post", targetAmount: 1_000_000, currency: "USD", closeDate: "2026-12-31" },
    };
    apiRequestMock.mockReset();
    route(() => ({}), writes, (method, url) => {
      if (url === "/api/partner/me/referral-help-requests") return { ok: true, requests: [{ ...card, state: formed ? "fulfilled" : "requested" }] };
      if (method === "POST" && url.endsWith("/form-vehicle")) { formed = true; return { ok: true }; }
      return undefined;
    });
    mount(<PartnerReferralRequests />);
    const section = await screen.findByTestId("partner-formation-card-help_9");
    await waitFor(() => expect(screen.getByTestId("button-form-vehicle-help_9").textContent).toBe("Form the vehicle"));
    expect(Array.from(section.querySelectorAll("dt")).map((d) => d.textContent)).toEqual(["Round", "Instrument", "Target", "Close date"]);
    expect(screen.getByTestId("formation-fact-round_name-help_9").textContent).toBe("Seed");
    expect(screen.getByTestId("formation-fact-instrument-help_9").textContent).toBe("safe_post");
    expect(screen.getByTestId("formation-fact-target-help_9").textContent).toBe("$1,000,000.00");
    expect(screen.getByTestId("formation-fact-close_date-help_9").textContent).not.toBe("Not set");
    const text = section.textContent ?? "";
    for (const hidden of ["PRIVATE MESSAGE TEXT", "Hidden Name", "hidden@example.invalid", "Respond by", "Expires"]) expect(text).not.toContain(hidden);
    expect(section.querySelectorAll("dt").length).toBe(4);
    fireEvent.click(screen.getByTestId("button-form-vehicle-help_9"));
    await waitFor(() => expect(writes.find((w) => w.url.endsWith("/form-vehicle"))).toEqual({
      method: "POST", url: "/api/company-referrals/help-requests/help_9/form-vehicle", body: { expectedVersion: 3 },
    }));
    expect((await screen.findByTestId("partner-referral-notice")).textContent).toBe("A managed vehicle draft has been created from the request.");
  });

  it("declines a formation request with its reason through the existing respond action and shows the reason after", async () => {
    const writes: Write[] = [];
    let declined = false;
    const card = {
      id: "help_7", companyId: "co_1", companyName: "Linked Company", purpose: "vehicle_formation",
      message: "x", contact: { contactName: "n", contactEmail: "n@example.invalid", contactPhone: null },
      version: 2, responseDueAt: future(), expiresAt: future(), overdue: false,
      formation: { roundId: "r_seed", roundName: "Seed", instrument: null, targetAmount: null, currency: null, closeDate: null },
    };
    route(() => ({}), writes, (method, url) => {
      if (url === "/api/partner/me/referral-help-requests") return { ok: true, requests: [declined
        ? { ...card, state: "declined", version: 3, declineReason: "Outside our practice." }
        : { ...card, state: "requested", declineReason: null }] };
      if (method === "POST" && url.endsWith("/respond")) { declined = true; return { ok: true }; }
      return undefined;
    });
    mount(<PartnerReferralRequests />);
    await waitFor(() => expect(screen.getByTestId("button-formation-decline-help_7").textContent).toBe("Decline request"));
    fireEvent.change(screen.getByTestId("input-formation-decline-reason-help_7"), { target: { value: "Outside our practice." } });
    fireEvent.click(screen.getByTestId("button-formation-decline-help_7"));
    await waitFor(() => expect(writes.find((w) => w.url.endsWith("/respond"))).toEqual({
      method: "POST", url: "/api/company-referrals/help-requests/help_7/respond",
      body: { action: "decline", reason: "Outside our practice.", expectedVersion: 2 },
    }));
    expect((await screen.findByTestId("partner-referral-notice")).textContent).toBe("You declined this request.");
    fireEvent.change(screen.getByLabelText("Referral request view"), { target: { value: "all" } });
    expect((await screen.findByTestId("formation-decline-reason-help_7")).textContent).toBe("Outside our practice.");
    expect(screen.queryByTestId("button-formation-decline-help_7")).toBeNull();
    expect(screen.queryByTestId("button-form-vehicle-help_7")).toBeNull();
  });
});

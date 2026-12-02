/**
 * MSPV Wave 2 · G2b · W2-05 · DOM: the founder's round verification card shows the settings, the quote for the
 * selected checks (or that no cost is configured), keeps saving an opt-in closed until the founder notice is
 * accepted, sends the settings with the notice version and the quote identity, and lists each check with its
 * status from guidance. Fix round 1: the quote is asked for again when the checks change and a stale quote is
 * refused, shown again and confirmed by a second save (C-01); every linked firm is offered as reviewer and a saved
 * partner reviewer stays selected (C-08); a check held because its quote changed says so (A-05).
 */
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const apiRequestMock = vi.fn();
vi.mock("@/lib/queryClient", async () => {
  const actual = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  return { ...actual, apiRequest: (...args: unknown[]) => apiRequestMock(...args) };
});

import { queryClient } from "@/lib/queryClient";
import { VerificationOptInCard } from "../VerificationOptInCard";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const P = "founder.verification_optin";
/* The held-check status reads the record's own wording, so the fixture follows the record (fix round 2, C-R01). */
const W205: unknown = JSON.parse(readFileSync(join(process.cwd(), "scripts/guidance/seed_inputs/wave2/items/W2-05.json"), "utf8"));
const record = (key: string) => (W205 as Array<{ key: string; title: string | null; body: string }>).find((r) => r.key === key)!;
const LABELS: Record<string, { title: string | null; body: string }> = {
  [`${P}.what`]: { title: "Investor verification for this round", body: "Each investor who commits is checked." },
  [`${P}.enable`]: { title: "Verify investors in this round", body: "x" },
  [`${P}.checks_run`]: { title: "Which checks run", body: "Only the checks you selected run." },
  [`${P}.check.identity`]: { title: "Identity check", body: "x" },
  [`${P}.check.screening_sanctions`]: { title: "Sanctions screening", body: "x" },
  [`${P}.check.screening_pep`]: { title: "Politically exposed person screening", body: "x" },
  [`${P}.who_reviews`]: { title: "Who reviews the results", body: "x" },
  [`${P}.reviewer.founder_team`]: { title: "Your team", body: "x" },
  [`${P}.reviewer.partner`]: { title: "Your linked partner", body: "x" },
  [`${P}.cost`]: { title: "What verification costs", body: "Billed once per investor." },
  [`${P}.unit_cost`]: { title: "Cost per investor", body: "Each investor check costs {amount}." },
  [`${P}.cost_not_configured`]: { title: "No cost configured", body: "The provider has no cost set up." },
  [`${P}.disclosure`]: { title: "Accept the disclosure first", body: "Read and accept the founder disclosure first." },
  [`${P}.save`]: { title: "Save settings", body: "x" },
  [`${P}.settings_saved`]: { title: "Settings saved", body: "Your verification settings are saved." },
  [`${P}.requests`]: { title: "Checks for this round", body: "x" },
  [`${P}.no_requests`]: { title: "No checks yet", body: "No investor has been checked yet." },
  [`${P}.status.queued`]: { title: "Waiting to start", body: "This check is waiting for the next verification run." },
  [`${P}.pending`]: { title: "Check in progress", body: "The provider has started this check." },
  [`${P}.quote_stale`]: { title: "The quote changed", body: "The verification quote changed after it was shown to you." },
  [`${P}.quote_provider`]: { title: "Verification provider", body: "These checks are run by {provider}." },
  [`${P}.status.quote_changed`]: { title: record(`${P}.status.quote_changed`).title, body: record(`${P}.status.quote_changed`).body },
  [`${P}.status.quote_unavailable`]: { title: record(`${P}.status.quote_unavailable`).title, body: record(`${P}.status.quote_unavailable`).body },
  [`${P}.reviewer_not_eligible`]: { title: "That reviewer cannot be chosen", body: "The reviewer must be your team or a linked partner." },
};

function json(body: unknown, status = 200) { return { ok: status < 400, status, json: async () => body } as unknown as Response; }

type Reviewer = { partnerId: string; partnerName: string | null };
type Saved = { version: number; enabled: boolean; reviewerKind: "founder_team" | "partner"; reviewerPartnerId: string | null; checks: string[] };
type Setup = {
  costMinor?: number | null; reviewers?: Reviewer[]; saved?: Saved; requests?: unknown[];
  noticeAccepted?: boolean; putFails?: boolean;
};
/* The server double: the quote follows the checks asked for and the provider cost of the moment; a save whose
   quote hash differs from the current one is refused as stale, as the store does. */
function mount(setup: Setup, writes: Array<{ url: string; body: unknown }> = [], gets: string[] = []) {
  let noticeAccepted = setup.noticeAccepted ?? false;
  const state = { costMinor: setup.costMinor === undefined ? 1500 : setup.costMinor };
  const quoteOf = (checks: string[]) => {
    const sorted = [...checks].sort();
    return { checks: sorted, providerKey: state.costMinor === null ? null : "prov_a", providerName: state.costMinor === null ? null : "Provider A",
      currency: state.costMinor === null ? null : "USD", costMinor: state.costMinor, quoteHash: `h:${sorted.join(",")}:${state.costMinor}` };
  };
  apiRequestMock.mockImplementation(async (method: string, url: string, body?: unknown) => {
    if (url.startsWith("/api/guidance")) {
      const keys = decodeURIComponent(new URL(url, "http://x").searchParams.get("keys") ?? "").split(",");
      const records: Record<string, unknown> = {};
      for (const k of keys) if (LABELS[k]) records[k] = { ...LABELS[k], why: null, example: null, ruleReference: null, glossaryKeys: null, version: 1 };
      return json({ ok: true, records, missing: keys.filter((k) => !LABELS[k]) });
    }
    if (url.startsWith("/api/disclosures/")) {
      if (method === "GET") return json({ disclosure: { id: "dv_founder_1", disclosureKey: "managed_vehicle.founder_notice", version: "1", language: "en", jurisdictionCode: null, body: "Founder notice text.", consentDocumentId: "cd_1" }, accepted: noticeAccepted });
      return json({ ok: true });
    }
    if (url === "/api/legal/consent") {
      noticeAccepted = true;
      return json({ ok: true });
    }
    if (url.includes("/verification-optin") && method === "GET") {
      gets.push(url);
      const asked = new URL(url, "http://x").searchParams.get("checks");
      const checks = asked ? asked.split(",") : setup.saved?.checks ?? ["identity"];
      return json({ ok: true, optin: setup.saved ? { ...setup.saved, enabledAt: null, quoteSnapshot: null } : null,
        checksSupported: ["identity", "screening_sanctions", "screening_pep"], quote: quoteOf(checks), reviewers: setup.reviewers ?? [], disclosureVersionId: "dv_founder_1" });
    }
    if (url.endsWith("/verification-costs")) return json({ ok: true, requests: setup.requests ?? [] });
    if (method === "PUT") {
      writes.push({ url, body });
      const { ApiError } = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
      if (setup.putFails) throw new ApiError(409, "That reviewer cannot be chosen", "VERIFICATION_REVIEWER_NOT_ELIGIBLE", { guidanceKey: `${P}.reviewer_not_eligible` });
      const b = body as { checks: string[]; quoteHash: string };
      if (b.quoteHash !== quoteOf(b.checks).quoteHash) throw new ApiError(409, "The quote changed", "VERIFICATION_QUOTE_STALE", { guidanceKey: `${P}.quote_stale` });
      return json({ ok: true, optin: null, guidanceKey: `${P}.settings_saved` });
    }
    return json({});
  });
  const view = render(<QueryClientProvider client={queryClient as unknown as QueryClient}><VerificationOptInCard roundId="r_1" /></QueryClientProvider>);
  return { view, state };
}

afterEach(() => { cleanup(); (queryClient as unknown as QueryClient).clear(); apiRequestMock.mockReset(); });

const saveButton = () => screen.getByTestId("button-save-verification") as HTMLButtonElement;

describe("W2-05 founder verification opt-in card", () => {
  it("shows the quote, asks again when the checks change, keeps saving closed until the notice is accepted, then saves with the quote identity", async () => {
    const writes: Array<{ url: string; body: unknown }> = [];
    const gets: string[] = [];
    mount({}, writes, gets);
    expect((await screen.findByTestId("verification-quote-cost")).textContent).toBe("Each investor check costs $15.00.");
    expect(screen.getByTestId("verification-quote-provider").textContent).toBe("These checks are run by Provider A.");
    expect(screen.queryByTestId(/^radio-reviewer-partner/)).toBeNull();
    expect(saveButton().disabled).toBe(true);
    fireEvent.click(screen.getByTestId("checkbox-verification-enabled"));
    expect((await screen.findByTestId("verification-notice-first")).textContent).toBe("Read and accept the founder disclosure first.");
    expect(saveButton().disabled).toBe(true);
    fireEvent.click(screen.getByTestId("checkbox-verification-check-screening_sanctions"));
    await waitFor(() => expect(gets).toContain("/api/founder/me/rounds/r_1/verification-optin?checks=identity%2Cscreening_sanctions"));
    fireEvent.click(await screen.findByTestId("button-disclosure-accept-managed_vehicle.founder_notice"));
    await waitFor(() => expect(saveButton().disabled).toBe(false));
    fireEvent.click(saveButton());
    await waitFor(() => expect(writes).toHaveLength(1));
    expect(writes[0]).toEqual({ url: "/api/founder/me/rounds/r_1/verification-optin", body: {
      enabled: true, reviewerKind: "founder_team", reviewerPartnerId: null,
      checks: ["identity", "screening_sanctions"], disclosureVersionId: "dv_founder_1", quoteHash: "h:identity,screening_sanctions:1500",
    } });
    expect((await screen.findByTestId("verification-optin-status")).textContent).toBe("Your verification settings are saved.");
    expect(screen.getByText("No investor has been checked yet.")).toBeTruthy();
    expect(apiRequestMock.mock.calls.some((c) => String(c[1]).includes("/referral-help-context"))).toBe(false);
  });

  it("refuses a save against a quote that changed, shows the new quote, and stores it on the founder's second save (C-01)", async () => {
    const writes: Array<{ url: string; body: unknown }> = [];
    const { state } = mount({ noticeAccepted: true }, writes);
    expect((await screen.findByTestId("verification-quote-cost")).textContent).toBe("Each investor check costs $15.00.");
    fireEvent.click(screen.getByTestId("checkbox-verification-enabled"));
    await waitFor(() => expect(saveButton().disabled).toBe(false));
    state.costMinor = 2000;
    fireEvent.click(saveButton());
    expect((await screen.findByTestId("verification-optin-status")).textContent).toBe("The verification quote changed after it was shown to you.");
    expect(writes).toHaveLength(1);
    expect((writes[0].body as { quoteHash: string }).quoteHash).toBe("h:identity:1500");
    await waitFor(() => expect(screen.getByTestId("verification-quote-cost").textContent).toBe("Each investor check costs $20.00."));
    expect(writes).toHaveLength(1);
    await waitFor(() => expect(saveButton().disabled).toBe(false));
    fireEvent.click(saveButton());
    await waitFor(() => expect(writes).toHaveLength(2));
    expect((writes[1].body as { quoteHash: string }).quoteHash).toBe("h:identity:2000");
    expect((await screen.findByTestId("verification-optin-status")).textContent).toBe("Your verification settings are saved.");
  });

  it("offers every linked firm as reviewer and sends the one chosen (C-08)", async () => {
    const writes: Array<{ url: string; body: unknown }> = [];
    mount({ noticeAccepted: true, reviewers: [{ partnerId: "ptr_1", partnerName: "First Partner" }, { partnerId: "ptr_2", partnerName: "Second Partner" }] }, writes);
    expect((await screen.findByTestId("radio-reviewer-partner-ptr_1")).parentElement!.textContent).toBe("Your linked partner: First Partner");
    fireEvent.click(screen.getByTestId("radio-reviewer-partner-ptr_2"));
    fireEvent.click(screen.getByTestId("checkbox-verification-enabled"));
    await waitFor(() => expect(saveButton().disabled).toBe(false));
    fireEvent.click(saveButton());
    await waitFor(() => expect(writes).toHaveLength(1));
    expect(writes[0].body).toMatchObject({ reviewerKind: "partner", reviewerPartnerId: "ptr_2" });
  });

  it("keeps an already enabled partner reviewer selected and shows a refusal from its guidance record (C-08)", async () => {
    const writes: Array<{ url: string; body: unknown }> = [];
    mount({ noticeAccepted: true, putFails: true,
      saved: { version: 3, enabled: true, reviewerKind: "partner", reviewerPartnerId: "ptr_2", checks: ["identity"] },
      reviewers: [{ partnerId: "ptr_1", partnerName: "First Partner" }, { partnerId: "ptr_2", partnerName: "Second Partner" }] }, writes);
    await waitFor(() => expect((screen.getByTestId("radio-reviewer-partner-ptr_2") as HTMLInputElement).checked).toBe(true));
    expect((screen.getByTestId("radio-reviewer-partner-ptr_1") as HTMLInputElement).checked).toBe(false);
    expect((screen.getByTestId("radio-reviewer-founder_team") as HTMLInputElement).checked).toBe(false);
    await waitFor(() => expect(saveButton().disabled).toBe(false));
    fireEvent.click(saveButton());
    await waitFor(() => expect(writes).toHaveLength(1));
    expect(writes[0].body).toMatchObject({ reviewerKind: "partner", reviewerPartnerId: "ptr_2", quoteHash: "h:identity:1500" });
    expect((await screen.findByTestId("verification-optin-status")).textContent).toBe("The reviewer must be your team or a linked partner.");
  });

  it("says when no cost is configured and lists checks with their status, including a check held because its quote changed", async () => {
    mount({ costMinor: null, requests: [
      { id: "rvr_1", investorId: "u_1", status: "queued", costState: "pending", quoteCostMinor: 1500, quoteCurrency: "USD", createdAt: "2026-11-01T00:00:00.000Z" },
      { id: "rvr_2", investorId: "u_2", status: "running", costState: "pending", quoteCostMinor: 1500, quoteCurrency: "USD", createdAt: "2026-11-02T00:00:00.000Z" },
      { id: "rvr_3", investorId: "u_3", status: "not_configured", costState: "quote_exceeds_disclosure", quoteCostMinor: 1500, quoteCurrency: "USD", createdAt: "2026-11-03T00:00:00.000Z" },
      { id: "rvr_4", investorId: "u_4", status: "not_configured", costState: "not_configured", quoteCostMinor: null, quoteCurrency: null, createdAt: "2026-11-04T00:00:00.000Z" },
    ] });
    expect((await screen.findByTestId("verification-cost")).textContent).toContain("The provider has no cost set up.");
    expect(screen.queryByTestId("verification-quote-provider")).toBeNull();
    expect((await screen.findByTestId("verification-request-status-rvr_1")).textContent).toBe("Waiting to start");
    expect(screen.getByText("This check is waiting for the next verification run.")).toBeTruthy();
    expect(screen.getByTestId("verification-request-status-rvr_2").textContent).toBe("Check in progress");
    expect(screen.getByTestId("verification-request-rvr_1").textContent).toContain("$15.00");
    // No current quote is shown, so the held check says a new quote is not available yet (fix round 3, C-R01).
    expect(screen.getByTestId("verification-request-status-rvr_3").textContent).toBe(record(`${P}.status.quote_unavailable`).title);
    const held = screen.getByTestId("verification-request-rvr_3").textContent ?? "";
    expect(held).toContain("This check did not start");
    expect(held).toContain("Nothing was billed.");
    expect(held).toContain("A new quote is not available yet. This check will not restart.");
    expect(held).not.toContain("Review the new quote shown on this card");
    expect(screen.getByTestId("verification-request-status-rvr_4").textContent).toBe("No cost configured");
  });

  it("asks the founder to review the quote shown and save again when a held check has a current quote (fix round 3, C-R01)", async () => {
    mount({ requests: [
      { id: "rvr_5", investorId: "u_5", status: "not_configured", costState: "quote_exceeds_disclosure", quoteCostMinor: 1000, quoteCurrency: "USD", createdAt: "2026-11-05T00:00:00.000Z" },
    ] });
    expect((await screen.findByTestId("verification-quote-cost")).textContent).toBe("Each investor check costs $15.00.");
    expect((await screen.findByTestId("verification-request-status-rvr_5")).textContent).toBe(record(`${P}.status.quote_changed`).title);
    const held = screen.getByTestId("verification-request-rvr_5").textContent ?? "";
    expect(held).toContain("This check did not start");
    expect(held).toContain("Nothing was billed.");
    expect(held).toContain("Review the new quote shown on this card and save again to confirm it");
    expect(held).not.toContain("A new quote is not available yet");
  });
});

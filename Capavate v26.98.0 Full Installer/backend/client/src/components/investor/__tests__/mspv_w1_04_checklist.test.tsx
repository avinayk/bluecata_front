// @vitest-environment jsdom
import React from "react";
import { readFileSync } from "node:fs";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, expect, it, vi } from "vitest";
import { ManagedSubscriptionChecklist } from "../ManagedSubscriptionChecklist";

const state = vi.hoisted(() => ({
  managed: true, frozen: false, allowed: false,
  reads: [] as string[], writes: [] as Array<{ method: string; url: string; body: any }>,
}));
const wording = "Fixture approved consent wording read from the server.";
const records = JSON.parse(readFileSync("scripts/guidance/seed_inputs/wave1/items/W1-04.json", "utf8")) as Array<{ key: string; body: string }>;
const bodyFor = (key: string) => records.find((record) => record.key === key)?.body ?? key;
vi.mock("@/lib/guidance", () => ({
  GuidanceText: ({ k }: { k: string }) => <span>{bodyFor(k)}</span>,
  useGuidance: (keys: string[]) => ({ keys }),
  guidanceBody: (_result: unknown, key: string) => bodyFor(key),
}));
// Lead integration (I-W1-14) mounts G4's document checklist and the W1-06 disclosure notice inside this
// component. They have their own tests (mspv_w1_11_document_copies, mspv_w0_10_disclosure_notice); here
// they are stubbed so this test keeps measuring the requirements checklist only.
vi.mock("@/components/investor/SubscriptionDocumentChecklist", () => ({
  SubscriptionDocumentChecklist: ({ spvId, documentInstanceId }: { spvId: string; documentInstanceId: string | null }) =>
    <div data-testid="stub-subscription-document-checklist" data-spv={spvId} data-instance={documentInstanceId ?? ""} />,
}));
vi.mock("@/components/DisclosureNotice", () => ({
  DisclosureNotice: ({ disclosureKey }: { disclosureKey: string }) => <div data-testid="stub-disclosure-notice" data-key={disclosureKey} />,
}));
vi.mock("@/lib/queryClient", () => ({
  apiRequest: async (method: string, url: string, body?: unknown) => {
    if (method !== "GET") {
      state.writes.push({ method, url, body });
      if (url.includes("reuse-consent")) state.allowed = true;
      return { json: async () => ({ ok: true }) };
    }
    state.reads.push(url);
    if (url.includes("admission-questionnaire")) return { json: async () => ({
      managed: true, frozen: state.frozen,
      questionnaire: state.frozen ? { frozen_at: "2026-11-06T00:00:00.000Z", relationship_basis: "Stored relationship", answers_json: "{}" } : null,
      source: { residency: "CA", residencyBasis: url.includes("entityId=") ? "formation_jurisdiction" : "tax_residency", amountMinor: 123400, currency: "CAD", unitPriceMinor: null },
    }) };
    return { json: async () => ({
      managed: state.managed, reuseAllowed: state.allowed,
      evaluation: { items: [{
        key: "residency", kind: "residency_declared", state: "satisfied", guidanceKey: "requirements.evidence.record",
        record: { table: "profilestore_investor_profile", id: "usr_fixture", at: "2026-11-06T00:00:00.000Z" }, performedBy: "usr_fixture",
      }, {
        key: "renew", kind: "accreditation_declared", state: "expired", guidanceKey: "requirements.state.expired",
        record: { table: "accreditation_declarations", id: "acd_fixture", at: "2025-01-01T00:00:00.000Z" }, performedBy: "usr_fixture",
      }, {
        key: "holders", kind: "holder_cap_within_limit", state: "satisfied", guidanceKey: "requirements.evidence.record",
        detail: JSON.stringify({ postWriteCount: 73, cap: 250, policy: { count_entities_as: "one" } }),
      }, {
        key: "portfolio_vote_policy_recorded", kind: "residency_declared", state: "satisfied", guidanceKey: "requirements.evidence.record",
        record: { table: "spv", id: "spv_fixture", at: "2026-11-06T00:00:00.000Z" }, performedBy: "usr_fixture",
      }] },
      consent: { text: "Fixture approved consent wording read from the server.", textSha256: "a".repeat(64), disclosureVersionId: "dsv_fixture", disclosureBody: "Fixture current disclosure read from its record." },
    }) };
  },
}));
function mount() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(<QueryClientProvider client={client}><ManagedSubscriptionChecklist spvId="spv_fixture" /></QueryClientProvider>);
}
afterEach(() => {
  cleanup(); state.managed = true; state.frozen = false; state.allowed = false; state.reads = []; state.writes = [];
  window.history.replaceState({}, "", "/");
});
it("renders nothing for an unmanaged vehicle", async () => {
  state.managed = false;
  const view = mount();
  await waitFor(() => expect(state.reads).toHaveLength(1));
  expect(view.container.textContent).toBe("");
});
it("shows record-backed evidence and renewal guidance without inventing a unit price", async () => {
  mount();
  await screen.findByTestId("managed-subscription-checklist");
  expect(screen.getByText("profilestore_investor_profile:usr_fixture")).toBeTruthy();
  expect(screen.getByText("73")).toBeTruthy(); expect(screen.getByText("250")).toBeTruthy();
  expect(screen.getAllByRole("link", { name: bodyFor("requirements.link.record") })).toHaveLength(4);
  expect(screen.getByText(bodyFor("requirements.portfolio_vote_policy.what"))).toBeTruthy();
  expect(screen.getByText(bodyFor("requirements.what_now.expired"))).toBeTruthy();
  expect(await screen.findByText(bodyFor("requirements.questionnaire.unit_price_unavailable"))).toBeTruthy();
  expect(state.writes).toEqual([]);
});
it("requires explicit consent and submits current hashes for the selected entity in the query only", async () => {
  window.history.replaceState({}, "", "/investor/companies/spv_fixture?entityId=ine_fixture");
  mount();
  const button = await screen.findByRole("button", { name: bodyFor("requirements.reuse_consent.grant") });
  expect((button as HTMLButtonElement).disabled).toBe(true);
  fireEvent.click(button); expect(state.writes).toEqual([]);
  fireEvent.click(screen.getByLabelText(wording));
  fireEvent.click(button);
  await waitFor(() => expect(state.writes).toHaveLength(1));
  expect(state.writes[0]).toEqual({
    method: "POST", url: "/api/investor/me/spv/spv_fixture/reuse-consent?entityId=ine_fixture",
    body: { accepted: true, consentTextSha256: "a".repeat(64), disclosureVersionId: "dsv_fixture" },
  });
  expect(state.reads.some((url) => url.includes("action=commit&entityId=ine_fixture"))).toBe(true);
});
it("switches subject queries without carrying personal consent selection or questionnaire edits into an entity", async () => {
  mount();
  const checkbox = await screen.findByRole("checkbox");
  fireEvent.click(checkbox);
  const relationship = await screen.findByRole("textbox", { name: bodyFor("requirements.questionnaire.relationship") });
  fireEvent.change(relationship, { target: { value: "Personal-only description" } });
  act(() => window.history.pushState({}, "", "/investor/companies/spv_fixture?entityId=ine_other"));
  await waitFor(() => expect(state.reads.some((url) => url.includes("requirements?action=commit&entityId=ine_other"))).toBe(true));
  expect((await screen.findByRole("checkbox") as HTMLInputElement).checked).toBe(false);
  expect((await screen.findByRole("textbox", { name: bodyFor("requirements.questionnaire.relationship") }) as HTMLInputElement).value).toBe("");
  expect(screen.getByRole("link", { name: bodyFor("requirements.link.attestations") }).getAttribute("href")).toBe("/investor/attestations?spvId=spv_fixture&entityId=ine_other");
  expect(screen.getByRole("link", { name: bodyFor("requirements.link.consents") }).getAttribute("href")).toBe("/investor/consents?entityId=ine_other");
  expect(await screen.findByText(bodyFor("requirements.questionnaire.formation_jurisdiction"))).toBeTruthy();
  expect(screen.queryByText(bodyFor("requirements.questionnaire.residency"))).toBeNull();
  expect(state.writes).toEqual([]);
});
it("focuses the selected document slot and prevents edits to a frozen questionnaire", async () => {
  state.frozen = true;
  window.history.replaceState({}, "", "/investor/companies/spv_fixture?documentInstance=dpi_fixture");
  mount();
  await screen.findByTestId("managed-subscription-checklist");
  await waitFor(() => expect(document.activeElement?.id).toBe("document-item-dpi_fixture"));
  const basis = await screen.findByLabelText(bodyFor("requirements.questionnaire.relationship"));
  expect((basis as HTMLInputElement).disabled).toBe(true);
  expect(screen.queryByRole("button", { name: bodyFor("requirements.questionnaire.save") })).toBeNull();
});

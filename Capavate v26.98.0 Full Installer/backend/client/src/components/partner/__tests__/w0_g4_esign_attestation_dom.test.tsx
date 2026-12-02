import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { SpvDetailTabs } from "../SpvDetailTabs";
import { GUIDANCE_UNAVAILABLE_TEXT } from "@/lib/guidance";
import { readFileSync } from "node:fs";

const state = vi.hoisted(() => ({
  missing: false, unavailable: false, requires: undefined as boolean | undefined,
  signed: false,
  partnerLabel: "",
  calls: [] as Array<{ method: string; url: string; body?: any }>,
  body: "I confirm that I am recording this signature on behalf of the named recipient, who signed the document outside the platform, and that I hold their written instruction to do so.",
}));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock("@/lib/queryClient", async () => ({
  ...await vi.importActual<object>("@/lib/queryClient"),
  apiRequest: async (method: string, url: string, body?: any) => {
    state.calls.push({ method, url, body });
    let payload: any = {};
    if (url.startsWith("/api/guidance?")) {
      if (state.unavailable) throw new Error("GUIDANCE_UNAVAILABLE");
      payload = {
        ok: true,
        records: state.missing ? {} : { "esign.on_behalf.attestation": { body: state.body, title: null, why: null, example: null, version: 1 } },
        missing: state.missing ? ["esign.on_behalf.attestation"] : [],
      };
    } else if (url.includes("/esignature/config")) payload = { provider: "internal_attestation" };
    else if (url.endsWith("/esignature")) payload = {
      schemaInstalled: true, spvId: "spv_g4",
      envelopes: [{
        envelope: {
          id: "env_g4", documentKind: "lpa", documentRef: "doc_g4", documentTitle: "G4 agreement",
          documentSha256: "a".repeat(64), provider: "internal_attestation", status: state.signed ? "completed" : "sent",
          createdAt: "2026-01-01", sentAt: "2026-01-01",
        },
        recipients: [{
          id: "recipient_g4", role: "signer", signingOrder: 1, fullName: "Named recipient", email: "recipient@example.test",
          requiresAttestation: state.requires, status: state.signed ? "signed" : "sent", signedAt: state.signed ? "2026-01-02" : null,
          signatureAttribution: state.signed ? { authMethod: "partner_attested_on_behalf", recordedByLabel: state.partnerLabel } : null,
        }],
        events: [], documentHashBound: true, nextAction: "sign",
      }],
    };
    return { ok: true, status: 200, json: async () => payload, text: async () => JSON.stringify(payload) };
  },
}));

beforeEach(() => {
  state.calls = []; state.missing = false; state.unavailable = false; state.requires = undefined; state.signed = false;
  const keys = JSON.parse(readFileSync("scripts/guidance/seed_inputs/group_keys/g4.json", "utf8")) as Array<{ key: string; body: string }>;
  state.partnerLabel = keys.find((row) => row.key === "esign.attribution.partner.on_behalf")!.body.replace("{name}", "Partner User");
});
afterEach(cleanup);

async function mount() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, queryFn: async () => ({}) } } });
  const detail: any = {
    spv: { name: "G4 vehicle", status: "open", jurisdiction: "delaware", lpVisibility: "own_only", terms: {} },
    mandate: { mode: "deal_specific" }, fees: [], register: [], documents: [], deployments: [], distributions: [], transfers: [], subscriptions: [],
  };
  render(<QueryClientProvider client={qc}><SpvDetailTabs spvId="spv_g4" detail={detail} currency="USD" canWrite={true} canReleaseToLps={true} initialTab="overview" onChanged={vi.fn()} /></QueryClientProvider>);
  const tab = screen.getByTestId("spv-tab-esignature");
  fireEvent.mouseDown(tab); fireEvent.click(tab);
  await screen.findByTestId("spv-esign-recipient");
}

function expressIntent() {
  fireEvent.change(screen.getByTestId("spv-esign-typed-name"), { target: { value: "Named recipient" } });
  fireEvent.click(screen.getByTestId("spv-esign-intent"));
}

describe("W0-14 on-behalf client attestation", () => {
  it("requires a separate unchecked control and posts the shown approved body and version", async () => {
    await mount();
    const checkbox = await screen.findByTestId("spv-esign-attestation-checkbox") as HTMLInputElement;
    await waitFor(() => expect(checkbox.disabled).toBe(false));
    expect(checkbox.checked).toBe(false);
    expect(screen.getByTestId("spv-esign-attestation-recipient_g4").textContent).toBe(state.body);
    expressIntent();
    const button = screen.getByTestId("spv-esign-sign-btn") as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    fireEvent.click(checkbox);
    expect(button.disabled).toBe(false);
    fireEvent.click(button);
    await waitFor(() => expect(state.calls.find((call) => call.url.endsWith("/sign"))?.body).toMatchObject({
      attestationText: state.body, attestationGuidanceVersion: 1, intentAcknowledged: true,
    }));
  });

  it.each(["missing", "unavailable"] as const)("blocks on-behalf signing when guidance is %s", async (mode) => {
    state[mode] = true;
    await mount();
    expressIntent();
    await screen.findByText(GUIDANCE_UNAVAILABLE_TEXT);
    expect((screen.getByTestId("spv-esign-attestation-checkbox") as HTMLInputElement).disabled).toBe(true);
    expect((screen.getByTestId("spv-esign-sign-btn") as HTMLButtonElement).disabled).toBe(true);
    expect(state.calls.some((call) => call.url.endsWith("/sign"))).toBe(false);
  });

  it("allows an explicit server-declared self signature without the on-behalf checkbox", async () => {
    state.requires = false; state.unavailable = true;
    await mount(); expressIntent();
    expect(screen.queryByTestId("spv-esign-attestation-checkbox")).toBeNull();
    expect((screen.getByTestId("spv-esign-sign-btn") as HTMLButtonElement).disabled).toBe(false);
  });

  it("shows the server-projected attribution after signing", async () => {
    state.signed = true;
    await mount();
    expect(screen.getByText(/recorded by Partner User on the named recipient's behalf/)).toBeTruthy();
    expect(screen.queryByText(/on behalf of you/)).toBeNull();
    expect(screen.queryByTestId("spv-esign-sign-btn")).toBeNull();
  });
});

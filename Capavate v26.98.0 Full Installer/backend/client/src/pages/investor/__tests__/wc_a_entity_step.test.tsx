/**
 * Wave C Group A (R-C-18, A-WC-16) — the entity step of the investor application, mounted for real.
 *
 * A category whose registry row has `requiresEntity` gets the entity step after the profile (entity name, jurisdiction
 * from the canonical country list, authorised signatory, a separate entity document); the wizard and the draft are
 * keyed by step name; the review shows the document's file name as a link; entity fields are sent only when required.
 * The harness is the one collreg_w2_apply_wizard.test.tsx uses.
 */
import { COLLECTIVE_ENTITY_TEXT_MAX } from "@shared/schema";
import type { ReactNode } from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup, fireEvent, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { RoleProvider } from "@/lib/role";
import { TooltipProvider } from "@/components/ui/tooltip";
import { companyTaxonomyKey } from "@/lib/companyTaxonomy";

const navigateSpy = vi.fn();
vi.mock("wouter", async (importOriginal) => {
  const actual = await importOriginal<typeof import("wouter")>();
  return { ...actual, useLocation: () => ["/investor/apply-to-collective", navigateSpy] as const };
});

let spineEligible = true;
vi.mock("@/lib/investor/investorSpine", () => ({
  useInvestorSpine: () => ({ eligibilitySignals: { eligible: spineEligible }, isLoading: false }),
}));

const USER_ID = "u_wc_a_entity";
vi.mock("@/lib/entitlement", async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  return { ...actual, useEntitlement: () => ({ data: { userId: USER_ID }, userId: USER_ID, isLoading: false }) };
});

const toastSpy = vi.fn();
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: toastSpy }) }));

/* The accreditation signing component is a separate, separately-tested surface; here it
   only has to be the ONE flow on Step 4, so it renders a marker. */
vi.mock("@/components/investor/AccreditationDeclaration", async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  return {
    ...actual,
    AccreditationDeclaration: (props: { hideOptionalKycUpload?: boolean }) => (
      <div data-testid="accreditation-card" data-hide-kyc={String(!!props.hideOptionalKycUpload)}>signing component</div>
    ),
  };
});

type FetchStub = (url: string, init?: RequestInit) => Promise<{ status: number; body: unknown }> | { status: number; body: unknown };
let fetchStub: FetchStub = () => ({ status: 200, body: {} });
const json = (status: number, body: unknown) =>
  ({ ok: status < 400, status, statusText: String(status), json: async () => body, text: async () => JSON.stringify(body) }) as unknown as Response;

vi.mock("@/lib/queryClient", async () => {
  const actual = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  return {
    ...actual,
    apiRequest: async (method: string, url: string, body?: unknown) => {
      const r = await fetchStub(url, { method, body: body === undefined ? undefined : JSON.stringify(body) });
      if (r.status >= 400) {
        const b = (r.body ?? {}) as { message?: string; code?: string; error?: string };
        const err = new Error(b.message || `${r.status}`) as Error & { status: number; code: string | null; payload: unknown };
        err.status = r.status;
        err.code = b.code ?? b.error ?? null;
        err.payload = r.body;
        throw err;
      }
      return json(r.status, r.body);
    },
  };
});

import ApplyToCollective, { wizardStepOrder } from "../ApplyToCollective";
import { loadCollectiveApplyDraft, saveCollectiveApplyDraft, clearAllCollectiveApplyDrafts } from "@/lib/collectiveApplyDraft";
import { COLLECTIVE_KYC_MAX_BYTES, COLLECTIVE_KYC_TOO_LARGE_MESSAGE } from "@shared/collectiveKycUpload";
import { COLLECTIVE_WAVE_C_SEED } from "@/lib/collectiveCopy.waveC.generated";

function wrap(qc: QueryClient) {
  return ({ children }: { children: ReactNode }) => (
    <RoleProvider>
      <QueryClientProvider client={qc}>
        <TooltipProvider>{children}</TooltipProvider>
      </QueryClientProvider>
    </RoleProvider>
  );
}
const newQc = () => new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0, staleTime: Infinity } } });

const NOW = "2026-11-15T10:00:00.000Z";
const GATE_NONE = { readable: true, status: "none", source: "none", jurisdiction: null, scope: "none", signedAt: null, validUntil: null, declaration: null };
const GATE_SIGNED = {
  readable: true, status: "self_certified", source: "declaration", jurisdiction: "CA", scope: "declaration", signedAt: NOW, validUntil: "2027-11-15T10:00:00.000Z",
  declaration: { id: "decl_1", clauseVersion: "v0.3", signedAt: NOW, signedAtReadable: true, validUntil: "2027-11-15T10:00:00.000Z", current: true, jurisdiction: "CA" },
};


const FORM = {
  thesis: "A thesis of more than twenty characters so the step opens.", minCheckUsd: 25000, maxCheckUsd: 50000,
  sectors: ["Fintech"], stages: ["Seed"], geoFocus: ["North America"], referralCode: "",
  passportFilename: "/api/collective/kyc-document/p", proofOfAddressFilename: "/api/collective/kyc-document/a", additionalDocs: [],
  documentNames: { "/api/collective/kyc-document/p": "p.pdf", "/api/collective/kyc-document/a": "a.pdf" },
  jurisdiction: "CA", accreditationDeclaration: "",
};
const ENTITY = { entityName: "Harbour Family Office Ltd", entityJurisdiction: "KY", authorisedSignatoryName: "Mira Chen" };

function mount() {
  const qc = newQc();
  qc.setQueryData(["/api/collective/eligibility"], { eligible: true, passes: { investorOnCapTable: true }, reasons: [], collectiveStatus: "none" });
  qc.setQueryData(["/api/collective/applications/mine"], null);
  qc.setQueryData(["/api/collective/waitlist/mine"], { items: [], count: 0 });
  qc.setQueryData(companyTaxonomyKey("company_sector"), [
    { namespace: "company_sector", value: "Fintech", label: "Fintech", active: true, sortOrder: 1, createdAt: NOW, updatedAt: NOW },
  ]);
  qc.setQueryData(["/api/collective/member-categories"], {
    ok: true,
    categories: [
      { slug: "individual", label: "Individual investor", description: null, sortOrder: 1 },
      { slug: "fund", label: "Fund / SPV / Family office", description: null, sortOrder: 2, requiresEntity: true },
    ],
    defaultCategory: "individual",
  });
  qc.setQueryData(["/api/collective/applications/availability"], { ok: true, open: true });
  qc.setQueryData(["/api/collective/network"], { activeDeals: [] });
  qc.setQueryData(["/api/collective/applicant/me"], { ok: true, membershipStatus: "none", memberCategory: null, chapterId: null, applicationFee: null, pending: null });
  qc.setQueryData(["/api/investor/compliance/accreditation-declaration"], {
    ok: true, clause: { version: "v0.3", text: "clause", ack: "ack", criteria: [], validityDays: 365 },
    accredited: false, signedCurrent: false, declaration: null, gate: GATE_SIGNED,
  });
  for (const category of ["individual", "fund"]) {
    qc.setQueryData(["/api/collective/member-tier", { category }], { amountMinor: 30000, currency: "USD", billingPeriod: "annual", source: "admin", fromDb: true });
  }
  const utils = render(<ApplyToCollective />, { wrapper: wrap(qc) });
  return { qc, ...utils };
}
const stepLabels = (c: HTMLElement) => Array.from(c.querySelectorAll('[data-step-name]')).map((el) => el.getAttribute("data-step-name"));

let posted: Record<string, unknown> | null = null;
beforeEach(() => {
  navigateSpy.mockReset();
  toastSpy.mockReset();
  clearAllCollectiveApplyDrafts();
  posted = null;
  fetchStub = (url, init) => {
    if (url.includes("/api/collective/kyc-upload")) return { status: 200, body: { ok: true, id: "doc_entity", url: "/api/collective/kyc-document/doc_entity", name: "register-extract.pdf", field: "additional" } };
    if (url === "/api/collective/applications" && init?.method === "POST") {
      posted = JSON.parse(String(init.body));
      return { status: 200, body: { ok: true, application: { id: "app_new", status: "submitted" } } };
    }
    return { status: 200, body: {} };
  };
  (globalThis as { fetch: unknown }).fetch = async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input instanceof Request ? input.url : input);
    const r = await fetchStub(url, init);
    return json(r.status, r.body);
  };
  if (!(Element.prototype as unknown as { scrollIntoView?: unknown }).scrollIntoView) {
    (Element.prototype as unknown as { scrollIntoView: () => void }).scrollIntoView = () => {};
  }
});
afterEach(() => cleanup());

describe("Wave C A-WC-16 — the entity step, keyed by name", () => {
  it("the order inserts the entity step after the profile only when the category requires it", () => {
    expect(wizardStepOrder(false)).toEqual(["eligibility", "profile", "identity", "accreditation", "pay", "review", "submitted"]);
    expect(wizardStepOrder(true)).toEqual(["eligibility", "profile", "entity", "identity", "accreditation", "pay", "review", "submitted"]);
  });

  it("a fund applicant gets the entity step: guidance copy, Continue blocked until every field and a separate document are given; the draft names the step", async () => {
    saveCollectiveApplyDraft(USER_ID, 3, { ...FORM, memberCategory: "fund", entityJurisdiction: "KY", wizardStep: "entity" });
    const { container } = mount();
    await waitFor(() => expect(screen.getByTestId("step-entity")).toBeTruthy());
    expect(stepLabels(container)).toEqual(wizardStepOrder(true));
    expect(container.querySelector('[data-step-name="entity"]')?.textContent).toMatch(/Entity details/);
    expect(screen.getByTestId("text-entity-help").textContent).toMatch(/separate entity document/);
    expect((screen.getByTestId("button-next") as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByTestId("text-step-still-needed").textContent).toMatch(/Entity name/);
    fireEvent.change(screen.getByTestId("input-entity-name"), { target: { value: ENTITY.entityName } });
    fireEvent.change(screen.getByTestId("input-entity-signatory"), { target: { value: ENTITY.authorisedSignatoryName } });
    expect((screen.getByTestId("button-next") as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(screen.getByTestId("upload-entity-document"), { target: { files: [new File(["%PDF-1.4"], "register-extract.pdf", { type: "application/pdf" })] } });
    await waitFor(() => expect(screen.getByTestId("upload-entity-document-done").textContent).toMatch(/register-extract\.pdf/));
    expect(container.textContent).not.toMatch(/doc_entity/);
    await waitFor(() => expect((screen.getByTestId("button-next") as HTMLButtonElement).disabled).toBe(false));
    await waitFor(() => expect((loadCollectiveApplyDraft<{ wizardStep?: string; entityName?: string }>(USER_ID)?.form.entityName)).toBe(ENTITY.entityName));
    expect(loadCollectiveApplyDraft<{ wizardStep?: string }>(USER_ID)?.form.wizardStep).toBe("entity");
    expect(loadCollectiveApplyDraft(USER_ID)?.step).toBe(3);
    fireEvent.click(screen.getByTestId("button-next"));
    await waitFor(() => expect(screen.getByTestId("upload-passport")).toBeTruthy());
    await waitFor(() => expect(loadCollectiveApplyDraft<{ wizardStep?: string }>(USER_ID)?.form.wizardStep).toBe("identity"));
    expect(loadCollectiveApplyDraft(USER_ID)?.step).toBe(4);
  });

  it("the review shows the entity details with the document's file name as a link (never its id); the submission carries the entity fields", async () => {
    saveCollectiveApplyDraft(USER_ID, 7, {
      ...FORM, memberCategory: "fund", ...ENTITY, entityDocumentRef: "/api/collective/kyc-document/doc_entity",
      documentNames: { ...FORM.documentNames, "/api/collective/kyc-document/doc_entity": "register-extract.pdf" }, wizardStep: "review",
    });
    const { container } = mount();
    await waitFor(() => expect(screen.getByTestId("review-entity")).toBeTruthy());
    expect(screen.getByTestId("review-entity-name").textContent).toBe(ENTITY.entityName);
    expect(screen.getByTestId("review-entity-jurisdiction").textContent).toBe("Cayman Islands");
    expect(screen.getByTestId("review-entity-signatory").textContent).toBe(ENTITY.authorisedSignatoryName);
    const link = screen.getByTestId("review-entity-document").querySelector("a") as HTMLAnchorElement;
    expect(link.textContent).toBe("register-extract.pdf");
    expect(link.getAttribute("href")).toBe("/api/collective/kyc-document/doc_entity");
    /* Wave C fold (review 12): a download, not an inline open in a new window. */
    expect(link.getAttribute("download")).toBe("register-extract.pdf");
    expect(link.getAttribute("target")).toBeNull();
    expect(container.textContent).not.toMatch(/doc_entity/);
    await waitFor(() => expect((screen.getByTestId("button-next") as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(screen.getByTestId("button-next"));
    await waitFor(() => expect(posted).not.toBeNull());
    const p = posted as unknown as Record<string, unknown>;
    expect(p.entityName).toBe(ENTITY.entityName);
    expect(p.entityJurisdiction).toBe("KY");
    expect(p.authorisedSignatoryName).toBe(ENTITY.authorisedSignatoryName);
    expect(p.entityDocumentRef).toBe("/api/collective/kyc-document/doc_entity");
    expect(p.wizardStep).toBeUndefined();
  });

  it("post-build fold (review A SF-2): a document refusal naming the entity slot says entity document, never the raw token", async () => {
    saveCollectiveApplyDraft(USER_ID, 7, {
      ...FORM, memberCategory: "fund", ...ENTITY, entityDocumentRef: "/api/collective/kyc-document/doc_entity",
      documentNames: { ...FORM.documentNames, "/api/collective/kyc-document/doc_entity": "register-extract.pdf" }, wizardStep: "review",
    });
    fetchStub = (url, init) => (url === "/api/collective/applications" && init?.method === "POST"
      ? { status: 400, body: { ok: false, error: "DOCUMENT_NOT_FOUND", code: "DOCUMENT_NOT_FOUND", message: "x", slots: ["entity"] } }
      : { status: 200, body: {} });
    mount();
    await waitFor(() => expect((screen.getByTestId("button-next") as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(screen.getByTestId("button-next"));
    await waitFor(() => expect(toastSpy).toHaveBeenCalled());
    const arg = toastSpy.mock.calls.at(-1)?.[0] as { description: string };
    expect(arg.description).toContain("Affected: entity document.");
    expect(arg.description).not.toMatch(/Affected: entity\b(?! document)/);
  });

  it("a category that does not require an entity: no entity step, and entity fields left in a draft are not sent", async () => {
    saveCollectiveApplyDraft(USER_ID, 6, { ...FORM, memberCategory: "individual", ...ENTITY, wizardStep: "review" });
    const { container } = mount();
    await waitFor(() => expect(container.textContent).toMatch(/Review your application/));
    expect(stepLabels(container)).toEqual(wizardStepOrder(false));
    expect(screen.queryByTestId("review-entity")).toBeNull();
    await waitFor(() => expect((screen.getByTestId("button-next") as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(screen.getByTestId("button-next"));
    await waitFor(() => expect(posted).not.toBeNull());
    const p = posted as unknown as Record<string, unknown>;
    for (const k of ["entityName", "entityJurisdiction", "authorisedSignatoryName", "entityDocumentRef", "wizardStep"]) expect(p[k]).toBeUndefined();
  });

  /* Wave C fold (review 12): the jurisdiction label is associated with its control; a restored draft whose file name
     is not on record asks for a new upload and does not pass; a failed store is worded from its key (not the id). */
  it("the jurisdiction label names its control; a document without a recorded file name asks for a new upload", async () => {
    saveCollectiveApplyDraft(USER_ID, 3, { ...FORM, memberCategory: "fund", ...ENTITY, entityDocumentRef: "/api/collective/kyc-document/doc_lost", wizardStep: "entity" });
    const { container } = mount();
    await waitFor(() => expect(screen.getByTestId("step-entity")).toBeTruthy());
    const trigger = screen.getByTestId("select-entity-jurisdiction");
    const labelId = trigger.getAttribute("aria-labelledby");
    expect(labelId).toBeTruthy();
    expect(document.getElementById(labelId as string)?.textContent).toMatch(/Jurisdiction/);
    expect(screen.getByTestId("text-entity-upload-again")).toBeTruthy();
    expect(container.textContent).not.toMatch(/doc_lost/);
    expect((screen.getByTestId("button-next") as HTMLButtonElement).disabled).toBe(true);
    /* IR-B8 (lead): the literal is gone; the limit is the shared schema's COLLECTIVE_ENTITY_TEXT_MAX. */
    expect(screen.getByTestId("input-entity-name").getAttribute("maxlength")).toBe(String(COLLECTIVE_ENTITY_TEXT_MAX));
  });

  it("an entity upload the server could not store: the toast carries the keyed title, Continue stays blocked", async () => {
    saveCollectiveApplyDraft(USER_ID, 3, { ...FORM, memberCategory: "fund", ...ENTITY, wizardStep: "entity" });
    fetchStub = (url) => (url.includes("/api/collective/kyc-upload") ? { status: 500, body: {} } : { status: 200, body: {} });
    mount();
    await waitFor(() => expect(screen.getByTestId("step-entity")).toBeTruthy());
    fireEvent.change(screen.getByTestId("upload-entity-document"), { target: { files: [new File(["%PDF-1.4"], "x.pdf", { type: "application/pdf" })] } });
    await waitFor(() => expect(toastSpy).toHaveBeenCalled());
    const arg = toastSpy.mock.calls.at(-1)?.[0] as { title: string; description: string; variant?: string };
    expect(arg.variant).toBe("destructive");
    expect(arg.title).toBe("File not accepted"); /* pre-fold wording until the key is seeded */
    expect(arg.description).toBe("The upload could not be stored. Please try again.");
    expect((screen.getByTestId("button-next") as HTMLButtonElement).disabled).toBe(true);
  });

  it("fold round 2 (item 5): a refused entity upload never shows the server's text", async () => {
    saveCollectiveApplyDraft(USER_ID, 3, { ...FORM, memberCategory: "fund", ...ENTITY, wizardStep: "entity" });
    fetchStub = (url) => (url.includes("/api/collective/kyc-upload")
      ? { status: 400, body: { error: "SQLITE_CONSTRAINT kyc_documents.id doc_internal_123", message: "SQLITE_CONSTRAINT kyc_documents.id doc_internal_123" } }
      : { status: 200, body: {} });
    mount();
    await waitFor(() => expect(screen.getByTestId("step-entity")).toBeTruthy());
    fireEvent.change(screen.getByTestId("upload-entity-document"), { target: { files: [new File(["%PDF-1.4"], "x.pdf", { type: "application/pdf" })] } });
    await waitFor(() => expect(toastSpy).toHaveBeenCalled());
    const arg = toastSpy.mock.calls.at(-1)?.[0] as { title: string; description: string };
    expect(`${arg.title} ${arg.description}`).not.toMatch(/SQLITE|doc_internal|kyc_documents/);
    /* PIN MOVE (lead, phase 4): 0321 seeds collective.apply.entity.file_refused, which a refused upload shows first. */
    expect(arg.description).toBe((COLLECTIVE_WAVE_C_SEED as Record<string, { body?: string } | undefined>)["collective.apply.entity.file_refused"]?.body);
    expect((screen.getByTestId("button-next") as HTMLButtonElement).disabled).toBe(true);
  });

  it("fold round 3 (item 4): an oversized entity file, refused in the browser or answered 413, is worded from its key", async () => {
    const expected = (COLLECTIVE_WAVE_C_SEED as Record<string, { body?: string } | undefined>)["collective.apply.entity.file_too_large"]?.body
      || COLLECTIVE_KYC_TOO_LARGE_MESSAGE;
    saveCollectiveApplyDraft(USER_ID, 3, { ...FORM, memberCategory: "fund", ...ENTITY, wizardStep: "entity" });
    let uploads = 0;
    fetchStub = (url) => {
      if (!url.includes("/api/collective/kyc-upload")) return { status: 200, body: {} };
      uploads += 1;
      return { status: 413, body: { ok: false, error: "FILE_TOO_LARGE", message: "multer LIMIT_FILE_SIZE server_detail_413" } };
    };
    mount();
    await waitFor(() => expect(screen.getByTestId("step-entity")).toBeTruthy());
    /* in the browser: nothing is sent */
    const big = new File(["%PDF-1.4"], "big.pdf", { type: "application/pdf" });
    Object.defineProperty(big, "size", { value: COLLECTIVE_KYC_MAX_BYTES + 1 });
    fireEvent.change(screen.getByTestId("upload-entity-document"), { target: { files: [big] } });
    await waitFor(() => expect(toastSpy).toHaveBeenCalled());
    expect((toastSpy.mock.calls.at(-1)?.[0] as { description: string }).description).toBe(expected);
    expect(uploads).toBe(0);
    /* the server's 413: its text is never shown */
    toastSpy.mockClear();
    fireEvent.change(screen.getByTestId("upload-entity-document"), { target: { files: [new File(["%PDF-1.4"], "x.pdf", { type: "application/pdf" })] } });
    await waitFor(() => expect(toastSpy).toHaveBeenCalled());
    const arg = toastSpy.mock.calls.at(-1)?.[0] as { title: string; description: string };
    expect(uploads).toBe(1);
    expect(arg.description).toBe(expected);
    expect(`${arg.title} ${arg.description}`).not.toMatch(/multer|server_detail/);
    expect((screen.getByTestId("button-next") as HTMLButtonElement).disabled).toBe(true);
  });

  it("an older draft that only has a number resumes in the base order", async () => {
    saveCollectiveApplyDraft(USER_ID, 3, { ...FORM, memberCategory: "individual" });
    mount();
    await waitFor(() => expect(screen.getByTestId("upload-passport")).toBeTruthy());
  });
});

/* Phase 5a fold (review C 1): every "an upload to finish" blocker reads collective.apply.upload_in_progress. */
describe("upload-in-progress blocker", () => {
  it("is keyed on the entity, identity and review steps alike", async () => {
    const { readFileSync } = await import("node:fs");
    const { resolve } = await import("node:path");
    const src = readFileSync(resolve(__dirname, "../ApplyToCollective.tsx"), "utf8");
    expect(src).not.toMatch(/out\.push\("an upload to finish"\)/);
    expect(src.match(/keyedTitle\(entityCopy, "collective\.apply\.upload_in_progress"/g)?.length).toBe(3);
  });
});

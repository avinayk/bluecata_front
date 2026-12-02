/**
 * v26.94.0 (B-WD-6, B-WD-7, B-WD-9, B9, B10 items 5 to 7, B11) — the Collective entry screen and the optional upload
 * card, mounted. Each notice is a box with its title, the body in a scroll area that holds the whole text, and the
 * label as a footer line; the entry card ends with one cue; the corrected sentences render and the superseded ones do
 * not; the declaration's submit waits for both notices and sends the two it displayed; the upload card reads its own
 * notice, sends it with the file, lists the member's documents with View and Remove, and removes only after the
 * inline confirm.
 */
// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup, fireEvent, waitFor } from "@testing-library/react";
import { createHash } from "node:crypto";
import { QueryClient, QueryClientProvider, onlineManager } from "@tanstack/react-query";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { getQueryFn, queryClient as appQueryClient } from "@/lib/queryClient";
import { reloadQueriesFresh } from "@/lib/freshQueryReload";
import { COLLECTIVE_LEGAL_COPY_SEED } from "@/lib/collectiveLegalCopy.generated";
import { splitCollectiveNoticeLead, type CollectiveLegalCopy, type CollectiveLegalCopySlot } from "@shared/collectiveLegalCopy";
import { COLLECTIVE_WAVE_D_SEED } from "@/lib/collectiveCopy.waveD.generated";
import { COLLECTIVE_KYC_ACCEPTED_COPY } from "@shared/collectiveKycUpload";
import {
  ACCREDITATION_CLAUSE_VERSION,
  ACCREDITATION_CLAUSE_TEXT,
  ACCREDITATION_JURISDICTION_CRITERIA,
  ACCREDITATION_JURISDICTIONS_V0_3,
  ACCREDITATION_JURISDICTION_CODES,
  ACCREDITATION_CLAUSE_ACK,
  ACCREDITATION_VALIDITY_DAYS,
} from "@shared/accreditationClause";
import { CollectiveAccreditationBlocker } from "../CollectiveAccreditationBlocker";
import { OptionalKycUploadCard } from "../OptionalKycUploadCard";
import { AccreditationDeclaration } from "@/components/investor/AccreditationDeclaration";

const ROOT = resolve(__dirname, "../../../../..");

function copyOf(slot: CollectiveLegalCopySlot): CollectiveLegalCopy {
  const seed = COLLECTIVE_LEGAL_COPY_SEED[slot];
  return {
    slot,
    title: seed.title,
    body: seed.body,
    version: String(seed.version),
    status: "OWNER_ADOPTED",
    source: "builtin",
    recordId: null,
    adoptedAt: seed.adoptedAt,
    environmentCopyIgnored: false,
  } as CollectiveLegalCopy;
}

function servedPayload(overrides: Record<string, unknown> = {}) {
  const criteriaByJurisdiction: Record<string, unknown> = {};
  for (const code of ACCREDITATION_JURISDICTION_CODES) criteriaByJurisdiction[code] = ACCREDITATION_JURISDICTION_CRITERIA[code];
  return {
    ok: true, accredited: false, signedCurrent: false, declaration: null, signedClause: null,
    clause: {
      version: ACCREDITATION_CLAUSE_VERSION, text: ACCREDITATION_CLAUSE_TEXT, ack: ACCREDITATION_CLAUSE_ACK,
      validityDays: ACCREDITATION_VALIDITY_DAYS,
      criteria: ACCREDITATION_JURISDICTION_CODES.flatMap((c) => ACCREDITATION_JURISDICTION_CRITERIA[c]),
      jurisdictions: ACCREDITATION_JURISDICTIONS_V0_3, criteriaByJurisdiction,
      posture: "records_declaration_does_not_verify",
      clauseTextSha256: createHash("sha256").update(ACCREDITATION_CLAUSE_TEXT).digest("hex"),
    },
    ...overrides,
  };
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

let requests: Array<{ method: string; url: string; body: any }> = [];
let documents: Array<{ id: string; name: string; mime: string; uploadedAt: string; url: string }> = [];
let declarationPayload: Record<string, unknown> = servedPayload();
/* Per-test answers: the signature POST, the upload card's notice read, the list read. */
let signResponse: (() => Response) | null = null;
let legalCopyResponse: (() => Response) | null = null;
let listResponse: (() => Response) | null = null;

beforeEach(() => {
  requests = [];
  documents = [];
  declarationPayload = servedPayload();
  signResponse = null;
  legalCopyResponse = null;
  listResponse = null;
  vi.stubGlobal("fetch", vi.fn(async (input: any, init?: any) => {
    const url = typeof input === "string" ? input : String(input?.url ?? "");
    const method = String(init?.method ?? "GET").toUpperCase();
    let body: any = init?.body ?? null;
    if (typeof body === "string") { try { body = JSON.parse(body); } catch { /* keep */ } }
    requests.push({ method, url, body });
    if (url.startsWith("/api/collective/legal-copy")) return legalCopyResponse ? legalCopyResponse() : json({ copy: { profile_kyc_indemnity: copyOf("profile_kyc_indemnity") } });
    if (url.startsWith("/api/guidance")) return json({ records: [] });
    if (url.startsWith("/api/collective/kyc-documents/mine")) return listResponse ? listResponse() : json({ documents });
    if (method === "DELETE" && url.startsWith("/api/collective/kyc-document/")) {
      const id = decodeURIComponent(url.split("/").pop() ?? "");
      documents = documents.filter((d) => d.id !== id);
      return json({ ok: true });
    }
    if (method === "POST" && url === "/api/collective/kyc-upload") {
      documents = [...documents, { id: "kyc_new", name: "id.pdf", mime: "application/pdf", uploadedAt: "2026-11-20T10:00:00.000Z", url: "/api/collective/kyc-document/kyc_new" }];
      return json({ ok: true, id: "kyc_new", url: "/api/collective/kyc-document/kyc_new", name: "id.pdf", field: "profile_optional" });
    }
    if (method === "POST") return signResponse ? signResponse() : json({ ok: true, declaration: {} }, 201);
    return json(declarationPayload);
  }));
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function withQuery(node: React.ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0, queryFn: getQueryFn({ on401: "returnNull" }) as any } } });
  return <QueryClientProvider client={qc}>{node}</QueryClientProvider>;
}

async function fillDeclaration() {
  const select = await screen.findByTestId("select-accred-jurisdiction", {}, { timeout: 4000 });
  fireEvent.change(select, { target: { value: "US" } });
  fireEvent.change(screen.getByTestId("input-accred-signature"), { target: { value: "Entry Screen Signer" } });
  fireEvent.click(screen.getByTestId("checkbox-accred-us_income"));
  fireEvent.click(screen.getByTestId("checkbox-accred-accept"));
}

describe("entry screen — notice boxes, sentences and cue", () => {
  it("shows each notice as a box: title, the whole body inside a scroll area, the label as a footer", async () => {
    render(withQuery(<CollectiveAccreditationBlocker onDeclared={() => {}} gateCopy={copyOf("collective_gate_indemnity")} declarationCopy={copyOf("accreditation_declaration_indemnity")} />));
    for (const slot of ["collective_gate_indemnity", "accreditation_declaration_indemnity"] as const) {
      const seed = COLLECTIVE_LEGAL_COPY_SEED[slot];
      const scroll = await screen.findByTestId(`collective-legal-copy-scroll-${slot}`);
      expect(scroll.className).toContain("overflow-y-auto");
      /* The heading line sits above the scroll area; the scroll area's first paragraph is "In short"; together they
         are the whole body, unchanged. */
      const { lead, rest } = splitCollectiveNoticeLead(seed.body);
      expect(scroll.textContent).toBe(rest);
      expect(scroll.textContent!.startsWith("In short")).toBe(true);
      if (lead) expect(screen.getByTestId(`collective-legal-copy-lead-${slot}`).textContent).toBe(lead);
      expect(lead ? `${lead}\n\n${rest}` : rest).toBe(seed.body);
      /* Named, reachable by keyboard, long words wrap, taller on a phone. */
      expect(scroll.getAttribute("role")).toBe("region");
      expect(scroll.getAttribute("tabindex")).toBe("0");
      expect(scroll.getAttribute("aria-label")).toBe(`${seed.title}, full text`);
      expect(scroll.firstElementChild!.className).toContain("[overflow-wrap:anywhere]");
      expect(scroll.className).toContain("max-h-60");
      expect(scroll.className).toContain("sm:max-h-48");
      const box = screen.getByTestId(`collective-legal-copy-${slot}`);
      if (seed.title) expect(box.textContent).toContain(seed.title);
      const label = screen.getByTestId(`collective-legal-copy-label-${slot}`).textContent ?? "";
      expect(label).toMatch(/^Version 1 · Adopted 22 November 2026 · Issued by .+, incorporated in Hong Kong$/);
    }
  });

  it("renders the corrected sentences and the cue; the superseded sentences do not render but stay in source", async () => {
    render(withQuery(<CollectiveAccreditationBlocker onDeclared={() => {}} gateCopy={copyOf("collective_gate_indemnity")} declarationCopy={copyOf("accreditation_declaration_indemnity")} />));
    expect(screen.getByTestId("text-blocker-membership-active").textContent!.replace(/\s+/g, " ").trim()).toBe(
      "Your Collective membership is active. Before you enter the Collective member area, complete the accredited-investor self-declaration below. It lasts twelve months; after that you are asked to confirm it again.",
    );
    expect(screen.getByTestId("text-blocker-not-kyc").textContent!.replace(/\s+/g, " ").trim()).toBe(
      "This declaration is not a KYC/AML identity check. Capavate does not run these checks for Collective membership. A company you invest in, or the Consortium Partner running a vehicle, may ask you for its own checks; those never block your Collective access.",
    );
    expect(screen.getByTestId("text-blocker-entry-cue").textContent!.replace(/\s+/g, " ").trim()).toBe(
      "Read both notices below. Then select your jurisdiction, tick the criteria that apply to you and type your full legal name to enter the Collective. If you are confirming an earlier declaration, tick the box and select Confirm you are still accredited.",
    );
    const page = document.body.textContent!.replace(/\s+/g, " ");
    expect(page).not.toContain("one-time accredited-investor self-declaration");
    expect(page).not.toContain("directly between you and the company/founder");
    expect(screen.queryByTestId("superseded-blocker-copy")).toBeNull();
    const src = readFileSync(resolve(ROOT, "client/src/components/collective/CollectiveAccreditationBlocker.tsx"), "utf8");
    expect(src).toContain("experience you need to complete a one-time accredited-investor self-declaration below.");
    expect(src).toContain("const RELEASE_2694_RENDER_SUPERSEDED_COPY = false;");
  });

  it("sends the two notices the screen displayed with the signature", async () => {
    render(withQuery(<CollectiveAccreditationBlocker onDeclared={() => {}} gateCopy={copyOf("collective_gate_indemnity")} declarationCopy={copyOf("accreditation_declaration_indemnity")} />));
    await fillDeclaration();
    const button = screen.getByTestId("button-sign-accreditation") as HTMLButtonElement;
    expect(button.disabled).toBe(false);
    fireEvent.click(button);
    await waitFor(() => expect(requests.some((r) => r.method === "POST")).toBe(true));
    const post = requests.find((r) => r.method === "POST")!;
    expect(post.body.displayedNotices).toEqual([
      { slot: "collective_gate_indemnity", version: "1", source: "builtin" },
      { slot: "accreditation_declaration_indemnity", version: "1", source: "builtin" },
    ]);
  });

  it("cannot be submitted while one of the two notices is missing", async () => {
    render(withQuery(<CollectiveAccreditationBlocker onDeclared={() => {}} declarationCopy={copyOf("accreditation_declaration_indemnity")} />));
    await fillDeclaration();
    expect((screen.getByTestId("button-sign-accreditation") as HTMLButtonElement).disabled).toBe(true);
    /* M2 — the tick waits for both notices, and the missing one says so with its own Retry. */
    expect((screen.getByTestId("checkbox-accred-accept") as HTMLInputElement).disabled).toBe(true);
    const missing = screen.getByTestId("notice-unavailable-collective_gate_indemnity");
    expect(missing.textContent).toContain(COLLECTIVE_WAVE_D_SEED["collective.legal.notice_unavailable"].body);
    expect(screen.getByTestId("button-notice-retry-collective_gate_indemnity")).toBeTruthy();
  });

  it("a notice served as unavailable pauses signing with its own words and Retry", async () => {
    const unavailable = { slot: "accreditation_declaration_indemnity", version: "", status: "OWNER_ADOPTED", title: "This notice is not available right now", body: "Server words for an unavailable notice.", updatedAt: null, unavailable: true, recordId: null, adoptedAt: null } as CollectiveLegalCopy;
    const onReload = vi.fn(async () => {});
    render(withQuery(<AccreditationDeclaration legalCopy={unavailable} entryGateCopy={copyOf("collective_gate_indemnity")} requireEntryNotices onReloadNotices={onReload} />));
    const box = await screen.findByTestId("notice-unavailable-accreditation_declaration_indemnity", {}, { timeout: 4000 });
    expect(box.textContent).toContain("Server words for an unavailable notice.");
    expect(screen.queryByTestId("collective-legal-copy-scroll-accreditation_declaration_indemnity")).toBeNull();
    fireEvent.click(screen.getByTestId("button-notice-retry-accreditation_declaration_indemnity"));
    expect(onReload).toHaveBeenCalledTimes(1);
    await fillDeclaration();
    expect((screen.getByTestId("checkbox-accred-accept") as HTMLInputElement).disabled).toBe(true);
    expect((screen.getByTestId("button-sign-accreditation") as HTMLButtonElement).disabled).toBe(true);
  });

  it("a stale notice: nothing recorded, the tick is cleared, the form waits for fresh notices, then can be ticked again", async () => {
    const refusal = COLLECTIVE_WAVE_D_SEED["collective.legal.refusal.notice_not_current"].body;
    signResponse = () => json({ ok: false, error: "DISPLAYED_NOTICE_NOT_CURRENT", message: refusal }, 400);
    let release!: (ok: boolean) => void;
    const onReload = vi.fn(() => new Promise<boolean>((r) => { release = r; }));
    render(withQuery(<AccreditationDeclaration legalCopy={copyOf("accreditation_declaration_indemnity")} entryGateCopy={copyOf("collective_gate_indemnity")} requireEntryNotices onReloadNotices={onReload} />));
    await fillDeclaration();
    fireEvent.click(screen.getByTestId("button-sign-accreditation"));
    const shown = await screen.findByTestId("accreditation-notice-refusal");
    expect(shown.textContent).toBe(refusal);
    expect(onReload).toHaveBeenCalledTimes(1);
    const tick = screen.getByTestId("checkbox-accred-accept") as HTMLInputElement;
    expect(tick.checked).toBe(false);
    expect(tick.disabled).toBe(true);
    release(true);
    await waitFor(() => expect((screen.getByTestId("checkbox-accred-accept") as HTMLInputElement).disabled).toBe(false));
    signResponse = null;
    fireEvent.click(screen.getByTestId("checkbox-accred-accept"));
    fireEvent.click(screen.getByTestId("button-sign-accreditation"));
    await waitFor(() => expect(requests.filter((r) => r.method === "POST").length).toBe(2));
  });

  it("re-check fix 1: a check the server could not run disarms the form; the refusal's Retry reloads and re-arms on a valid answer", async () => {
    const refusal = COLLECTIVE_WAVE_D_SEED["collective.legal.refusal.notice_check_unavailable"].body;
    signResponse = () => json({ ok: false, error: "DISPLAYED_NOTICE_CHECK_UNAVAILABLE", message: refusal }, 503);
    let release!: (ok: boolean) => void;
    const onReload = vi.fn(() => new Promise<boolean>((r) => { release = r; }));
    render(withQuery(<AccreditationDeclaration legalCopy={copyOf("accreditation_declaration_indemnity")} entryGateCopy={copyOf("collective_gate_indemnity")} requireEntryNotices onReloadNotices={onReload} />));
    await fillDeclaration();
    fireEvent.click(screen.getByTestId("button-sign-accreditation"));
    expect((await screen.findByTestId("accreditation-notice-refusal")).textContent).toBe(refusal);
    const tick = () => screen.getByTestId("checkbox-accred-accept") as HTMLInputElement;
    expect(tick().checked).toBe(false);
    expect(tick().disabled).toBe(true);
    expect(onReload).not.toHaveBeenCalled();
    /* Pressing Sign again cannot resend the old list. */
    fireEvent.click(screen.getByTestId("button-sign-accreditation"));
    expect(requests.filter((r) => r.method === "POST").length).toBe(1);
    fireEvent.click(screen.getByTestId("button-accreditation-notice-retry"));
    expect(onReload).toHaveBeenCalledTimes(1);
    expect(tick().disabled).toBe(true);
    release(true);
    await waitFor(() => expect(tick().disabled).toBe(false));
    expect(screen.queryByTestId("accreditation-notice-refusal")).toBeNull();
    signResponse = null;
    fireEvent.click(tick());
    fireEvent.click(screen.getByTestId("button-sign-accreditation"));
    await waitFor(() => expect(requests.filter((r) => r.method === "POST").length).toBe(2));
  });

  it("re-check fix 1: a reload that fails keeps the form disarmed and the Retry on screen", async () => {
    signResponse = () => json({ ok: false, error: "DISPLAYED_NOTICE_CHECK_UNAVAILABLE", message: COLLECTIVE_WAVE_D_SEED["collective.legal.refusal.notice_check_unavailable"].body }, 503);
    const onReload = vi.fn(async () => false);
    render(withQuery(<AccreditationDeclaration legalCopy={copyOf("accreditation_declaration_indemnity")} entryGateCopy={copyOf("collective_gate_indemnity")} requireEntryNotices onReloadNotices={onReload} />));
    await fillDeclaration();
    fireEvent.click(screen.getByTestId("button-sign-accreditation"));
    await screen.findByTestId("accreditation-notice-refusal");
    fireEvent.click(screen.getByTestId("button-accreditation-notice-retry"));
    await waitFor(() => expect(onReload).toHaveBeenCalledTimes(1));
    await new Promise((r) => setTimeout(r, 20));
    expect((screen.getByTestId("checkbox-accred-accept") as HTMLInputElement).disabled).toBe(true);
    expect(screen.getByTestId("button-accreditation-notice-retry")).toBeTruthy();
  });

  it("re-check fix 1: a successful answer with a malformed notice is shown as unavailable with Retry and cannot be signed", async () => {
    const good = copyOf("accreditation_declaration_indemnity");
    const malformed: Array<[string, unknown]> = [
      ["blank body", { ...good, body: "   " }],
      ["body not text", { ...good, body: 42 }],
      ["bad version", { ...good, version: "v1" }],
      ["no source", { ...good, source: undefined }],
      ["wrong slot", { ...good, slot: "collective_gate_indemnity" }],
    ];
    for (const [label, copy] of malformed) {
      const onReload = vi.fn(async () => true);
      render(withQuery(<AccreditationDeclaration legalCopy={copy as CollectiveLegalCopy} entryGateCopy={copyOf("collective_gate_indemnity")} requireEntryNotices onReloadNotices={onReload} />));
      await screen.findByTestId("notice-unavailable-accreditation_declaration_indemnity", {}, { timeout: 4000 });
      expect(screen.queryByTestId("collective-legal-copy-scroll-accreditation_declaration_indemnity"), label).toBeNull();
      fireEvent.click(screen.getByTestId("button-notice-retry-accreditation_declaration_indemnity"));
      expect(onReload, label).toHaveBeenCalledTimes(1);
      await fillDeclaration();
      expect((screen.getByTestId("checkbox-accred-accept") as HTMLInputElement).disabled, label).toBe(true);
      expect((screen.getByTestId("button-sign-accreditation") as HTMLButtonElement).disabled, label).toBe(true);
      cleanup();
    }
  });

  it("re-check fix 1: the entry screen's gate notice box uses the same rule", async () => {
    const badGate = { ...copyOf("collective_gate_indemnity"), body: "" } as CollectiveLegalCopy;
    render(withQuery(<CollectiveAccreditationBlocker onDeclared={() => {}} gateCopy={badGate} declarationCopy={copyOf("accreditation_declaration_indemnity")} />));
    await screen.findByTestId("notice-unavailable-collective_gate_indemnity", {}, { timeout: 4000 });
    expect(screen.queryByTestId("collective-legal-copy-scroll-collective_gate_indemnity")).toBeNull();
    await fillDeclaration();
    expect((screen.getByTestId("checkbox-accred-accept") as HTMLInputElement).disabled).toBe(true);
  });

  it("a notice that changes after the tick clears the tick", async () => {
    const view = render(withQuery(<AccreditationDeclaration legalCopy={copyOf("accreditation_declaration_indemnity")} entryGateCopy={copyOf("collective_gate_indemnity")} requireEntryNotices />));
    await fillDeclaration();
    expect((screen.getByTestId("checkbox-accred-accept") as HTMLInputElement).checked).toBe(true);
    const changed = { ...copyOf("accreditation_declaration_indemnity"), version: "2", source: "record", recordId: "g_new" } as CollectiveLegalCopy;
    view.rerender(withQuery(<AccreditationDeclaration legalCopy={changed} entryGateCopy={copyOf("collective_gate_indemnity")} requireEntryNotices />));
    await waitFor(() => expect((screen.getByTestId("checkbox-accred-accept") as HTMLInputElement).checked).toBe(false));
  });

  it("the Confirm path sends the same two notices", async () => {
    const signedAt = new Date(Date.now() - 30 * 86_400_000).toISOString();
    declarationPayload = servedPayload({
      declaration: { id: "d1", clauseVersion: ACCREDITATION_CLAUSE_VERSION, signedAt, signatureName: "Old Signer", criteria: ["us_income"], jurisdiction: "US" },
      signedCurrent: false,
      signedClause: { version: ACCREDITATION_CLAUSE_VERSION, text: ACCREDITATION_CLAUSE_TEXT, textSha256: createHash("sha256").update(ACCREDITATION_CLAUSE_TEXT).digest("hex"), criteria: [], supersededByCurrentVersion: false },
    });
    render(withQuery(<AccreditationDeclaration legalCopy={copyOf("accreditation_declaration_indemnity")} entryGateCopy={copyOf("collective_gate_indemnity")} requireEntryNotices />));
    const tick = await screen.findByTestId("checkbox-accred-reaffirm-accept", {}, { timeout: 4000 });
    fireEvent.click(tick);
    fireEvent.click(screen.getByTestId("button-confirm-accreditation"));
    await waitFor(() => expect(requests.some((r) => r.method === "POST")).toBe(true));
    expect(requests.find((r) => r.method === "POST")!.body.displayedNotices).toEqual([
      { slot: "collective_gate_indemnity", version: "1", source: "builtin" },
      { slot: "accreditation_declaration_indemnity", version: "1", source: "builtin" },
    ]);
  });

  it("other callers of the declaration are unchanged: no notice list is sent", async () => {
    render(withQuery(<AccreditationDeclaration />));
    await fillDeclaration();
    fireEvent.click(screen.getByTestId("button-sign-accreditation"));
    await waitFor(() => expect(requests.some((r) => r.method === "POST")).toBe(true));
    expect("displayedNotices" in requests.find((r) => r.method === "POST")!.body).toBe(false);
  });
});

describe("declaration card — the twelve months have ended (B9)", () => {
  it("says when the twelve months ended, only when the gate reads the declaration as no longer current", async () => {
    const signedAt = "2025-10-01T10:00:00.000Z";
    const validUntil = "2026-10-01T10:00:00.000Z";
    declarationPayload = servedPayload({
      declaration: { id: "d1", clauseVersion: ACCREDITATION_CLAUSE_VERSION, signedAt, signatureName: "Old Signer", criteria: ["us_income"], jurisdiction: "US" },
      signedClause: null,
      gate: { readable: true, status: "none", source: "none", jurisdiction: null, scope: "x", signedAt: null, validUntil: null,
        declaration: { id: "d1", clauseVersion: ACCREDITATION_CLAUSE_VERSION, signedAt, signedAtReadable: true, validUntil, current: false, jurisdiction: "US" } },
    });
    render(withQuery(<AccreditationDeclaration />));
    const line = await screen.findByTestId("accreditation-declaration-ended", {}, { timeout: 4000 });
    expect(line.textContent!.replace(/\s+/g, " ")).toMatch(/Its twelve months ended on .+\. Confirm it again below to continue\./);
  });

  it("does not show the line for a current declaration", async () => {
    declarationPayload = servedPayload({
      declaration: { id: "d1", clauseVersion: ACCREDITATION_CLAUSE_VERSION, signedAt: "2026-10-01T10:00:00.000Z", signatureName: "Signer", criteria: ["us_income"], jurisdiction: "US" },
      gate: { readable: true, status: "self_certified", source: "declaration", jurisdiction: "US", scope: "x", signedAt: null, validUntil: null,
        declaration: { id: "d1", clauseVersion: ACCREDITATION_CLAUSE_VERSION, signedAt: "2026-10-01T10:00:00.000Z", signedAtReadable: true, validUntil: "2027-10-01T10:00:00.000Z", current: true, jurisdiction: "US" } },
    });
    render(withQuery(<AccreditationDeclaration />));
    await screen.findByTestId("accreditation-signed", {}, { timeout: 4000 });
    expect(screen.queryByTestId("accreditation-declaration-ended")).toBeNull();
  });
});

describe("optional upload card", () => {
  it("reads its own notice, shows the box with its label, and sends that notice with the file", async () => {
    render(<OptionalKycUploadCard />);
    const scroll = await screen.findByTestId("collective-legal-copy-scroll-profile_kyc_indemnity");
    expect(scroll.textContent).toBe(splitCollectiveNoticeLead(COLLECTIVE_LEGAL_COPY_SEED.profile_kyc_indemnity.body).rest);
    expect(scroll.textContent!.startsWith("In short")).toBe(true);
    expect(scroll.getAttribute("role")).toBe("region");
    expect(scroll.className).toContain("max-h-56");
    /* The picker has a label and a visible cue with the formats. */
    const label = screen.getByTestId("label-optional-kyc-upload");
    expect(label.getAttribute("for")).toBe("input-optional-kyc-upload");
    expect(label.textContent).toContain(`Choose a file (${COLLECTIVE_KYC_ACCEPTED_COPY})`);
    expect(screen.getByTestId("collective-legal-copy-label-profile_kyc_indemnity").textContent).toMatch(/^Version 1 · Adopted 22 November 2026/);
    const file = new File([new Uint8Array([0x25, 0x50, 0x44, 0x46])], "id.pdf", { type: "application/pdf" });
    fireEvent.change(screen.getByTestId("input-optional-kyc-upload"), { target: { files: [file] } });
    await waitFor(() => expect(requests.some((r) => r.method === "POST")).toBe(true));
    const fd = requests.find((r) => r.method === "POST")!.body as FormData;
    expect(JSON.parse(String(fd.get("displayedNotices")))).toEqual([{ slot: "profile_kyc_indemnity", version: "1", source: "builtin" }]);
    await screen.findByTestId("optional-kyc-document-kyc_new");
  });

  it("shows the corrected intro sentence and not the superseded one", async () => {
    render(<OptionalKycUploadCard />);
    expect(screen.getByTestId("text-optional-kyc-intro").textContent!.replace(/\s+/g, " ").trim()).toBe(
      "Optional. Uploading is not needed for Collective access. Capavate stores what you upload here, does not check it, and does not pass it to any company, founder or partner.",
    );
    expect(document.body.textContent).not.toContain("does not replace company/founder verification");
    expect(screen.queryByTestId("superseded-optional-kyc-intro")).toBeNull();
    await screen.findByTestId("optional-kyc-documents-empty");
  });

  it("lists documents with View and Remove; Remove asks first, Cancel keeps the document, Confirm removes it", async () => {
    documents = [{ id: "kyc_a", name: "passport.pdf", mime: "application/pdf", uploadedAt: "2026-11-01T09:00:00.000Z", url: "/api/collective/kyc-document/kyc_a" }];
    render(<OptionalKycUploadCard />);
    await screen.findByTestId("optional-kyc-document-kyc_a");
    expect(screen.getByTestId("optional-kyc-document-kyc_a").textContent).toContain("passport.pdf");
    expect(screen.getByTestId("optional-kyc-document-kyc_a").textContent).toContain("1 November 2026");
    expect(screen.getByTestId("link-optional-kyc-view-kyc_a").getAttribute("href")).toBe("/api/collective/kyc-document/kyc_a");
    fireEvent.click(screen.getByTestId("button-optional-kyc-remove-kyc_a"));
    expect(screen.getByTestId("optional-kyc-remove-confirm-kyc_a")).toBeTruthy();
    expect(requests.some((r) => r.method === "DELETE")).toBe(false);
    fireEvent.click(screen.getByTestId("button-optional-kyc-remove-cancel-kyc_a"));
    expect(screen.queryByTestId("optional-kyc-remove-confirm-kyc_a")).toBeNull();
    fireEvent.click(screen.getByTestId("button-optional-kyc-remove-kyc_a"));
    fireEvent.click(screen.getByTestId("button-optional-kyc-remove-yes-kyc_a"));
    await screen.findByTestId("optional-kyc-documents-empty");
    expect(requests.filter((r) => r.method === "DELETE").map((r) => r.url)).toEqual(["/api/collective/kyc-document/kyc_a"]);
  });
});

describe("optional upload card — the notice comes first (M1)", () => {
  it("the picker is disabled while the notice loads; View and Remove stay available", async () => {
    documents = [{ id: "kyc_a", name: "a-very-long-file-name-without-any-spaces-at-all-0123456789.pdf", mime: "application/pdf", uploadedAt: "2026-11-01T09:00:00.000Z", url: "/api/collective/kyc-document/kyc_a" }];
    let answer!: (r: Response) => void;
    legalCopyResponse = () => undefined as any;
    const pending = new Promise<Response>((r) => { answer = r; });
    legalCopyResponse = (() => pending) as any;
    render(withQuery(<OptionalKycUploadCard />));
    expect(screen.getByTestId("optional-kyc-notice-loading")).toBeTruthy();
    expect((screen.getByTestId("input-optional-kyc-upload") as HTMLInputElement).disabled).toBe(true);
    await screen.findByTestId("optional-kyc-document-kyc_a");
    expect((screen.getByTestId("button-optional-kyc-remove-kyc_a") as HTMLButtonElement).disabled).toBe(false);
    expect(screen.getByTestId("link-optional-kyc-view-kyc_a")).toBeTruthy();
    answer(json({ copy: { profile_kyc_indemnity: copyOf("profile_kyc_indemnity") } }));
    await waitFor(() => expect((screen.getByTestId("input-optional-kyc-upload") as HTMLInputElement).disabled).toBe(false));
  });

  it("a failed notice read offers Retry and never lets a file through; Retry loads it", async () => {
    legalCopyResponse = () => json({ message: "unavailable" }, 500);
    render(withQuery(<OptionalKycUploadCard />));
    await screen.findByTestId("notice-unavailable-profile_kyc_indemnity");
    const input = screen.getByTestId("input-optional-kyc-upload") as HTMLInputElement;
    expect(input.disabled).toBe(true);
    const file = new File([new Uint8Array([0x25, 0x50, 0x44, 0x46])], "id.pdf", { type: "application/pdf" });
    fireEvent.change(input, { target: { files: [file] } });
    await new Promise((r) => setTimeout(r, 20));
    expect(requests.some((r) => r.method === "POST")).toBe(false);
    legalCopyResponse = null;
    fireEvent.click(screen.getByTestId("button-notice-retry-profile_kyc_indemnity"));
    await screen.findByTestId("collective-legal-copy-scroll-profile_kyc_indemnity");
    expect((screen.getByTestId("input-optional-kyc-upload") as HTMLInputElement).disabled).toBe(false);
  });

  it("a notice served as unavailable keeps the picker disabled", async () => {
    legalCopyResponse = () => json({ copy: { profile_kyc_indemnity: { slot: "profile_kyc_indemnity", version: "", status: "OWNER_ADOPTED", title: "Not available", body: "Server words.", updatedAt: null, unavailable: true, recordId: null, adoptedAt: null } } });
    render(withQuery(<OptionalKycUploadCard />));
    const box = await screen.findByTestId("notice-unavailable-profile_kyc_indemnity");
    expect(box.textContent).toContain("Server words.");
    expect((screen.getByTestId("input-optional-kyc-upload") as HTMLInputElement).disabled).toBe(true);
  });

  it("a stale notice at upload: no file stored, the notice is read again, the file must be chosen again", async () => {
    let posts = 0;
    const realFetch = (globalThis as any).fetch;
    (globalThis as any).fetch = vi.fn(async (input: any, init?: any) => {
      if (String(init?.method ?? "GET").toUpperCase() === "POST") {
        posts += 1;
        return json({ ok: false, error: "DISPLAYED_NOTICE_NOT_CURRENT", message: COLLECTIVE_WAVE_D_SEED["collective.kyc.refusal.notice_not_current"].body }, 400);
      }
      return realFetch(input, init);
    });
    legalCopyResponse = () => json({ copy: { profile_kyc_indemnity: { ...copyOf("profile_kyc_indemnity"), version: "2", source: "record", recordId: "g_v2", adoptedAt: "2026-11-21T10:00:00.000Z" } } });
    render(withQuery(<OptionalKycUploadCard copy={copyOf("profile_kyc_indemnity")} />));
    await screen.findByTestId("collective-legal-copy-scroll-profile_kyc_indemnity");
    const file = new File([new Uint8Array([0x25, 0x50, 0x44, 0x46])], "id.pdf", { type: "application/pdf" });
    fireEvent.change(screen.getByTestId("input-optional-kyc-upload"), { target: { files: [file] } });
    const failure = await screen.findByTestId("optional-kyc-upload-failure");
    expect(failure.textContent).toContain(COLLECTIVE_WAVE_D_SEED["collective.kyc.refusal.notice_not_current"].body);
    expect(posts).toBe(1);
    await waitFor(() => expect(requests.some((r) => r.url.startsWith("/api/collective/legal-copy"))).toBe(true));
    expect((screen.getByTestId("input-optional-kyc-upload") as HTMLInputElement).value).toBe("");
    /* The notice read again wins over the one the page supplied: the next try sends the refreshed version. */
    await waitFor(() => expect(screen.getByTestId("collective-legal-copy-label-profile_kyc_indemnity").textContent).toMatch(/^Version 2 /));
    fireEvent.click(screen.getByTestId("button-optional-kyc-upload-retry"));
    fireEvent.change(screen.getByTestId("input-optional-kyc-upload"), { target: { files: [file] } });
    await waitFor(() => expect(posts).toBe(2));
    const sent = ((globalThis as any).fetch as ReturnType<typeof vi.fn>).mock.calls.filter((c: any[]) => String(c[1]?.method).toUpperCase() === "POST").pop()![1].body as FormData;
    expect(JSON.parse(String(sent.get("displayedNotices")))[0].version).toBe("2");
  });

  it("re-check fix 1: while a stale notice is read again the picker stays disabled; it re-arms on the new notice", async () => {
    const realFetch = (globalThis as any).fetch;
    (globalThis as any).fetch = vi.fn(async (input: any, init?: any) => {
      if (String(init?.method ?? "GET").toUpperCase() === "POST") {
        return json({ ok: false, error: "DISPLAYED_NOTICE_NOT_CURRENT", message: COLLECTIVE_WAVE_D_SEED["collective.kyc.refusal.notice_not_current"].body }, 400);
      }
      return realFetch(input, init);
    });
    let answer!: (r: Response) => void;
    legalCopyResponse = (() => new Promise<Response>((r) => { answer = r; })) as any;
    render(withQuery(<OptionalKycUploadCard copy={copyOf("profile_kyc_indemnity")} />));
    const input = () => screen.getByTestId("input-optional-kyc-upload") as HTMLInputElement;
    await waitFor(() => expect(input().disabled).toBe(false));
    const file = new File([new Uint8Array([0x25, 0x50, 0x44, 0x46])], "id.pdf", { type: "application/pdf" });
    fireEvent.change(input(), { target: { files: [file] } });
    await screen.findByTestId("optional-kyc-upload-failure");
    await waitFor(() => expect(requests.some((r) => r.url.startsWith("/api/collective/legal-copy"))).toBe(true));
    /* The old notice is still on screen, but the picker must not re-enable against it. */
    await new Promise((r) => setTimeout(r, 20));
    expect(input().disabled).toBe(true);
    answer(json({ copy: { profile_kyc_indemnity: { ...copyOf("profile_kyc_indemnity"), version: "2", source: "record", recordId: "g_v2", adoptedAt: "2026-11-21T10:00:00.000Z" } } }));
    await waitFor(() => expect(input().disabled).toBe(false));
  });

  it("re-check fix 1: a check the server could not run disarms the picker; Try again reads the notice and re-arms it", async () => {
    /* The upload card's own sentence (no file was uploaded), from the generated seed; never the signing sentence. */
    const sentence = COLLECTIVE_WAVE_D_SEED["collective.kyc.refusal.notice_check_unavailable"].body;
    const realFetch = (globalThis as any).fetch;
    (globalThis as any).fetch = vi.fn(async (input: any, init?: any) => {
      if (String(init?.method ?? "GET").toUpperCase() === "POST") {
        return json({ ok: false, error: "DISPLAYED_NOTICE_CHECK_UNAVAILABLE", message: sentence }, 503);
      }
      return realFetch(input, init);
    });
    render(withQuery(<OptionalKycUploadCard copy={copyOf("profile_kyc_indemnity")} />));
    const input = () => screen.getByTestId("input-optional-kyc-upload") as HTMLInputElement;
    await waitFor(() => expect(input().disabled).toBe(false));
    const file = new File([new Uint8Array([0x25, 0x50, 0x44, 0x46])], "id.pdf", { type: "application/pdf" });
    fireEvent.change(input(), { target: { files: [file] } });
    const failureBox = await screen.findByTestId("optional-kyc-upload-failure");
    expect(failureBox.textContent).toContain(sentence);
    expect(screen.getByTestId("optional-kyc-upload-card").textContent).not.toContain(COLLECTIVE_WAVE_D_SEED["collective.legal.refusal.notice_check_unavailable"].body);
    expect(input().disabled).toBe(true);
    expect(input().value).toBe("");
    const reads = () => requests.filter((r) => r.url.startsWith("/api/collective/legal-copy")).length;
    expect(reads()).toBe(0);
    fireEvent.click(screen.getByTestId("button-optional-kyc-upload-retry"));
    await waitFor(() => expect(reads()).toBe(1));
    await waitFor(() => expect(input().disabled).toBe(false));
  });

  it("re-check fix 1: a successful read with a malformed notice is unavailable with Retry; Retry with a valid notice re-arms", async () => {
    const good = copyOf("profile_kyc_indemnity");
    for (const bad of [{ ...good, body: "  " }, { ...good, version: "0" }, { ...good, slot: "collective_gate_indemnity" }, { ...good, source: "env" }]) {
      legalCopyResponse = () => json({ copy: { profile_kyc_indemnity: bad } });
      render(withQuery(<OptionalKycUploadCard />));
      await screen.findByTestId("notice-unavailable-profile_kyc_indemnity");
      expect((screen.getByTestId("input-optional-kyc-upload") as HTMLInputElement).disabled).toBe(true);
      expect(screen.queryByTestId("collective-legal-copy-scroll-profile_kyc_indemnity")).toBeNull();
      legalCopyResponse = null;
      fireEvent.click(screen.getByTestId("button-notice-retry-profile_kyc_indemnity"));
      await screen.findByTestId("collective-legal-copy-scroll-profile_kyc_indemnity");
      await waitFor(() => expect((screen.getByTestId("input-optional-kyc-upload") as HTMLInputElement).disabled).toBe(false));
      cleanup();
    }
  });

  it("a removal whose list refresh fails offers Retry and is not called a failed removal", async () => {
    documents = [{ id: "kyc_a", name: "passport.pdf", mime: "application/pdf", uploadedAt: "2026-11-01T09:00:00.000Z", url: "/api/collective/kyc-document/kyc_a" }];
    render(withQuery(<OptionalKycUploadCard />));
    await screen.findByTestId("optional-kyc-document-kyc_a");
    listResponse = () => json({ message: "Your documents could not be loaded. Try again." }, 500);
    fireEvent.click(screen.getByTestId("button-optional-kyc-remove-kyc_a"));
    fireEvent.click(screen.getByTestId("button-optional-kyc-remove-yes-kyc_a"));
    await screen.findByTestId("optional-kyc-documents-error");
    expect(screen.queryByTestId("optional-kyc-remove-error")).toBeNull();
    listResponse = null;
    fireEvent.click(screen.getByTestId("button-optional-kyc-documents-retry"));
    await screen.findByTestId("optional-kyc-documents-empty");
  });
});

/* Lead confirmation of 725fec6e — a cached "success" is not a fresh answer, and served words are rendered only when
   they are text. */
describe("confirmation follow-up — offline Retry and served words that are not text", () => {
  const GATE_KEY = ["/api/collective/gate-state"];
  const unavailableSeed = COLLECTIVE_WAVE_D_SEED["collective.legal.notice_unavailable"];
  afterEach(() => {
    onlineManager.setOnline(true);
    appQueryClient.removeQueries({ queryKey: GATE_KEY });
  });

  it("the reload helper: offline it resolves false with the old data kept; online, a new answer resolves true", async () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    let n = 0;
    await qc.fetchQuery({ queryKey: GATE_KEY, queryFn: async () => ({ answer: ++n }), gcTime: Infinity });
    onlineManager.setOnline(false);
    expect(await reloadQueriesFresh(qc, GATE_KEY)).toBe(false);
    const q = qc.getQueryCache().find({ queryKey: GATE_KEY })!;
    expect(q.state.status).toBe("success");
    expect(q.state.fetchStatus).toBe("paused");
    expect(q.state.data).toEqual({ answer: 1 });
    onlineManager.setOnline(true);
    expect(await reloadQueriesFresh(qc, GATE_KEY)).toBe(true);
    expect(q.state.fetchStatus).toBe("idle");
    expect((q.state.data as { answer: number }).answer).toBeGreaterThan(1);
    expect(await reloadQueriesFresh(new QueryClient(), GATE_KEY)).toBe(false);
    qc.clear();
  });

  it("entry screen, offline Retry: the reload resolves paused with the old data; the form stays disarmed and the refusal stays", async () => {
    const refusal = COLLECTIVE_WAVE_D_SEED["collective.legal.refusal.notice_check_unavailable"].body;
    signResponse = () => json({ ok: false, error: "DISPLAYED_NOTICE_CHECK_UNAVAILABLE", message: refusal }, 503);
    await appQueryClient.fetchQuery({ queryKey: GATE_KEY, queryFn: async () => ({ old: true }), gcTime: Infinity });
    render(withQuery(<CollectiveAccreditationBlocker onDeclared={() => {}} gateCopy={copyOf("collective_gate_indemnity")} declarationCopy={copyOf("accreditation_declaration_indemnity")} />));
    await fillDeclaration();
    fireEvent.click(screen.getByTestId("button-sign-accreditation"));
    expect((await screen.findByTestId("accreditation-notice-refusal")).textContent).toBe(refusal);
    onlineManager.setOnline(false);
    fireEvent.click(screen.getByTestId("button-accreditation-notice-retry"));
    await waitFor(() => expect(appQueryClient.getQueryCache().find({ queryKey: GATE_KEY })!.state.fetchStatus).toBe("paused"));
    await new Promise((r) => setTimeout(r, 30));
    expect(appQueryClient.getQueryCache().find({ queryKey: GATE_KEY })!.state.data).toEqual({ old: true });
    expect((screen.getByTestId("checkbox-accred-accept") as HTMLInputElement).disabled).toBe(true);
    expect(screen.getByTestId("accreditation-notice-refusal").textContent).toBe(refusal);
    expect(screen.getByTestId("button-accreditation-notice-retry")).toBeTruthy();
    expect(requests.filter((r) => r.method === "POST").length).toBe(1);
  });

  it("a served title that is not text is never rendered: each notice box shows the unavailable box instead", async () => {
    const badTitle = { title: { words: "not text" } } as unknown as Partial<CollectiveLegalCopy>;
    render(withQuery(<CollectiveAccreditationBlocker onDeclared={() => {}} gateCopy={{ ...copyOf("collective_gate_indemnity"), ...badTitle } as CollectiveLegalCopy} declarationCopy={{ ...copyOf("accreditation_declaration_indemnity"), ...badTitle } as CollectiveLegalCopy} />));
    for (const slot of ["collective_gate_indemnity", "accreditation_declaration_indemnity"] as const) {
      const box = await screen.findByTestId(`notice-unavailable-${slot}`, {}, { timeout: 4000 });
      expect(box.textContent).toContain(unavailableSeed.body);
      expect(screen.queryByTestId(`collective-legal-copy-scroll-${slot}`)).toBeNull();
    }
    cleanup();
    legalCopyResponse = () => json({ copy: { profile_kyc_indemnity: { ...copyOf("profile_kyc_indemnity"), title: ["not", "text"] } } });
    render(withQuery(<OptionalKycUploadCard />));
    const box = await screen.findByTestId("notice-unavailable-profile_kyc_indemnity");
    expect(box.textContent).toContain(unavailableSeed.body);
    expect((screen.getByTestId("input-optional-kyc-upload") as HTMLInputElement).disabled).toBe(true);
  });

  it("an unavailable notice whose served body or title is not text shows the seeded unavailable words", async () => {
    const base = { slot: "profile_kyc_indemnity", version: "", status: "OWNER_ADOPTED", updatedAt: null, unavailable: true, recordId: null, adoptedAt: null };
    const cases: Array<[string, Record<string, unknown>]> = [
      ["body an object", { ...base, title: "Served title", body: { words: "not text" } }],
      ["body blank", { ...base, title: "Served title", body: "  " }],
      ["title an object", { ...base, title: { words: "not text" }, body: "Served words." }],
    ];
    for (const [label, served] of cases) {
      legalCopyResponse = () => json({ copy: { profile_kyc_indemnity: served } });
      render(withQuery(<OptionalKycUploadCard />));
      const box = await screen.findByTestId("notice-unavailable-profile_kyc_indemnity");
      expect(box.textContent, label).toContain(unavailableSeed.body);
      expect(box.textContent, label).not.toContain("Served");
      expect((screen.getByTestId("input-optional-kyc-upload") as HTMLInputElement).disabled, label).toBe(true);
      cleanup();
    }
    const declBad = { ...base, slot: "accreditation_declaration_indemnity", title: "Served title", body: 42 } as unknown as CollectiveLegalCopy;
    render(withQuery(<AccreditationDeclaration legalCopy={declBad} entryGateCopy={copyOf("collective_gate_indemnity")} requireEntryNotices onReloadNotices={async () => true} />));
    const box = await screen.findByTestId("notice-unavailable-accreditation_declaration_indemnity", {}, { timeout: 4000 });
    expect(box.textContent).toContain(unavailableSeed.body);
    expect(box.textContent).not.toContain("Served title");
  });
});

/* Integrated walkthrough — the scroll cue follows the box being mounted, not only the text arriving. jsdom does no
   layout, so each notice scroll area reports the walkthrough's sizes (702 of text in a 192 box). */
describe("walkthrough fix — the scroll cue appears when the box mounts after its text", () => {
  const scrollDesc = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "scrollHeight");
  const clientDesc = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "clientHeight");
  const isNoticeScroll = (el: HTMLElement) => /^collective-legal-copy-scroll-[a-z_]+$/.test(el.getAttribute("data-testid") ?? "");
  beforeEach(() => {
    Object.defineProperty(HTMLElement.prototype, "scrollHeight", { configurable: true, get(this: HTMLElement) { return isNoticeScroll(this) ? 702 : 0; } });
    Object.defineProperty(HTMLElement.prototype, "clientHeight", { configurable: true, get(this: HTMLElement) { return isNoticeScroll(this) ? 192 : 0; } });
  });
  afterEach(() => {
    if (scrollDesc) Object.defineProperty(HTMLElement.prototype, "scrollHeight", scrollDesc); else delete (HTMLElement.prototype as any).scrollHeight;
    if (clientDesc) Object.defineProperty(HTMLElement.prototype, "clientHeight", clientDesc); else delete (HTMLElement.prototype as any).clientHeight;
  });

  it("declaration notice: the copy arrives first, the box mounts once the clause has loaded, and the cue appears", async () => {
    const realFetch = (globalThis as any).fetch;
    let releaseClause!: () => void;
    const clauseHeld = new Promise<void>((r) => { releaseClause = r; });
    (globalThis as any).fetch = vi.fn(async (input: any, init?: any) => {
      const url = typeof input === "string" ? input : String(input?.url ?? "");
      if (url.startsWith("/api/investor/compliance/accreditation-declaration") && String(init?.method ?? "GET").toUpperCase() === "GET") await clauseHeld;
      return realFetch(input, init);
    });
    render(withQuery(<AccreditationDeclaration legalCopy={copyOf("accreditation_declaration_indemnity")} entryGateCopy={copyOf("collective_gate_indemnity")} requireEntryNotices onReloadNotices={async () => true} />));
    await new Promise((r) => setTimeout(r, 30));
    expect(screen.queryByTestId("collective-legal-copy-scroll-accreditation_declaration_indemnity")).toBeNull();
    releaseClause();
    await screen.findByTestId("collective-legal-copy-scroll-accreditation_declaration_indemnity", {}, { timeout: 4000 });
    expect((await screen.findByTestId("collective-legal-copy-scroll-cue-accreditation_declaration_indemnity")).textContent).toMatch(/scroll/i);
  });

  it("entry screen: both notice boxes show the cue", async () => {
    render(withQuery(<CollectiveAccreditationBlocker onDeclared={() => {}} gateCopy={copyOf("collective_gate_indemnity")} declarationCopy={copyOf("accreditation_declaration_indemnity")} />));
    await screen.findByTestId("collective-legal-copy-scroll-cue-collective_gate_indemnity", {}, { timeout: 4000 });
    await screen.findByTestId("collective-legal-copy-scroll-cue-accreditation_declaration_indemnity", {}, { timeout: 4000 });
  });

  it("upload card: the box leaves on a failed reload and returns with the same text; the cue returns with it", async () => {
    const realFetch = (globalThis as any).fetch;
    (globalThis as any).fetch = vi.fn(async (input: any, init?: any) => {
      if (String(init?.method ?? "GET").toUpperCase() === "POST") {
        return json({ ok: false, error: "DISPLAYED_NOTICE_NOT_CURRENT", message: COLLECTIVE_WAVE_D_SEED["collective.kyc.refusal.notice_not_current"].body }, 400);
      }
      return realFetch(input, init);
    });
    render(withQuery(<OptionalKycUploadCard />));
    await screen.findByTestId("collective-legal-copy-scroll-cue-profile_kyc_indemnity");
    legalCopyResponse = () => json({ message: "unavailable" }, 500);
    const file = new File([new Uint8Array([0x25, 0x50, 0x44, 0x46])], "id.pdf", { type: "application/pdf" });
    fireEvent.change(screen.getByTestId("input-optional-kyc-upload"), { target: { files: [file] } });
    await screen.findByTestId("notice-unavailable-profile_kyc_indemnity");
    expect(screen.queryByTestId("collective-legal-copy-scroll-profile_kyc_indemnity")).toBeNull();
    legalCopyResponse = null;
    fireEvent.click(screen.getByTestId("button-notice-retry-profile_kyc_indemnity"));
    await screen.findByTestId("collective-legal-copy-scroll-profile_kyc_indemnity");
    await screen.findByTestId("collective-legal-copy-scroll-cue-profile_kyc_indemnity");
  });
});

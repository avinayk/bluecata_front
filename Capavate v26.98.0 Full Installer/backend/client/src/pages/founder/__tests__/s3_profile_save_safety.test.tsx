/** S3 test-author contract. Mounts the actual Company page. Only network,
 * active-company selection, toast observer and the unrelated investor-preview
 * child are isolated. No replacement wizard/queue or fake schema is rendered. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClientProvider } from "@tanstack/react-query";
import { TooltipProvider } from "@/components/ui/tooltip";
import { LegalDrawerProvider } from "@/lib/legalDrawer";
import { RoleProvider } from "@/lib/role";
import { getQueryFn, queryClient } from "@/lib/queryClient";
import { SEED_COMPANY_PROFILE } from "@/lib/profile/seed";
import Company from "../Company";

let activeId = "co_s3_a";
const navigate = vi.fn();
const toast = vi.fn();
vi.mock("@/lib/useActiveCompany", async () => {
  const actual = await vi.importActual<typeof import("@/lib/useActiveCompany")>("@/lib/useActiveCompany");
  return { ...actual, useActiveCompanyId: () => activeId };
});
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast }) }));
vi.mock("wouter", async () => {
  const actual = await vi.importActual<typeof import("wouter")>("wouter");
  return { ...actual, useLocation: () => ["/founder/company", navigate] };
});
vi.mock("@/pages/investor/CompanyDetail", () => ({ default: () => null }));

const route = (id: string) => `/api/companies/${id}/profile`;
const success = (payload: unknown, status = 200) =>
  new Response(JSON.stringify(payload), { status, headers: { "content-type": "application/json" } });
type PatchCall = { url: string; body: Record<string, any> };
let patches: PatchCall[];
let patchHandler: (url: string, body: Record<string, any>) => Promise<Response>;
let consentHandler: () => Promise<Response>;
let consentCalls: number;

function profileFor(id: string) {
  return { ...SEED_COMPANY_PROFILE, id, tenantId: `tenant_co_${id}`, updatedAt: "2026-09-01T10:00:00.000Z",
    contact: { ...SEED_COMPANY_PROFILE.contact, companyName: id === "co_s3_a" ? "Company A" : "Company B" },
    address: { ...SEED_COMPANY_PROFILE.address } };
}
function mount() {
  return render(<QueryClientProvider client={queryClient}><RoleProvider><TooltipProvider><LegalDrawerProvider><Company /></LegalDrawerProvider></TooltipProvider></RoleProvider></QueryClientProvider>);
}
async function ready() { await screen.findByTestId("input-company-name"); }
function edit(id: string, value: string) { fireEvent.change(screen.getByTestId(id), { target: { value } }); }
function step(n: 1 | 2 | 3 | 4) { fireEvent.click(screen.getByTestId(`step-button-${n}`)); }
function draft() { fireEvent.click(screen.getByTestId("button-save-draft")); }

beforeEach(() => {
  vi.stubGlobal("ResizeObserver", class {
    observe() {}
    unobserve() {}
    disconnect() {}
  });
  activeId = "co_s3_a";
  navigate.mockClear(); toast.mockClear();
  patches = []; consentCalls = 0;
  queryClient.clear();
  queryClient.setDefaultOptions({ queries: { queryFn: getQueryFn({ on401: "throw" }), retry: false, staleTime: 0 }, mutations: { retry: false } });
  patchHandler = async (url) => success(profileFor(url.includes("/co_s3_b/") ? "co_s3_b" : "co_s3_a"));
  consentHandler = async () => success({ ok: true });
  vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method ?? "GET";
    if (method === "PATCH" && /^\/api\/companies\/co_s3_[ab]\/profile$/.test(url)) {
      const body = JSON.parse(String(init?.body)) as Record<string, any>;
      patches.push({ url, body });
      return patchHandler(url, body);
    }
    if (url.endsWith("/api/legal/consent") && method === "POST") {
      consentCalls++;
      return consentHandler();
    }
    if (url === "/api/founder/companies") return success({ companies: [
      { id: "co_s3_a", name: "Company A" }, { id: "co_s3_b", name: "Company B" },
    ] });
    if (url === route("co_s3_a") && method === "GET") return success(profileFor("co_s3_a"));
    if (url === route("co_s3_b") && method === "GET") return success(profileFor("co_s3_b"));
    if (url.includes("/billing")) return success({ subscriptionStatus: "active" });
    // Other read-only child queries (legal corpus, shell) are not the subject.
    return success({});
  }));
});
afterEach(() => { cleanup(); queryClient.clear(); vi.unstubAllGlobals(); });

describe("S3 mounted company profile draft and receipt", () => {
  it("normalizes a typed bare website on blur, keeps the visible canonical value and sends only its dirty field", async () => {
    mount(); await ready();
    const website = screen.getByTestId("input-website") as HTMLInputElement;
    edit("input-website", " example.org/path?ref=1 ");
    expect(website.value).toContain("example.org");
    fireEvent.blur(website);
    await waitFor(() => expect(website.value).toBe("https://example.org/path?ref=1"));
    draft();
    await waitFor(() => expect(patches).toHaveLength(1));
    expect(patches[0]).toEqual({ url: route("co_s3_a"), body: { contact: { companyWebsiteUrl: "https://example.org/path?ref=1" } } });
    expect(toast.mock.calls.filter(([p]) => /save failed/i.test(String(p.title)))).toHaveLength(0);
  });

  it("merges rapid cross-section dirty fields, without resending untouched siblings or a toast per key", async () => {
    mount(); await ready();
    edit("input-company-email", "new@example.org");
    step(2);
    edit("input-city", "Toronto");
    draft();
    await waitFor(() => expect(patches).toHaveLength(1));
    expect(patches[0].body).toEqual({
      contact: { companyEmail: "new@example.org" },
      address: { city: "Toronto" },
    });
    expect(toast.mock.calls.filter(([p]) => /save failed/i.test(String(p.title)))).toHaveLength(0);
  });

  it("does not say Saved for an edited revision while an older request remains in flight or fails", async () => {
    let rejectFirst!: (response: Response) => void;
    const first = new Promise<Response>((resolve) => { rejectFirst = resolve; });
    patchHandler = async () => first;
    mount(); await ready();
    edit("input-phone-number", "+1 415 555 0199");
    draft();
    await waitFor(() => expect(patches).toHaveLength(1));
    edit("input-company-email", "later@example.org");
    expect(screen.getByTestId("text-saved-at").textContent).not.toMatch(/^Saved/);
    rejectFirst(success({ ok: false, error: "VALIDATION_FAILED", message: "Invalid patch",
      errors: { "contact.phoneNumber": "Needs review" } }, 400));
    await waitFor(() => expect(screen.getByTestId("text-saved-at").textContent).not.toMatch(/^Saved/));
    expect(screen.getByTestId("input-company-email")).toHaveProperty("value", "later@example.org");
    expect(navigate).not.toHaveBeenCalled();
  });

  it("holds an invalid dirty URL while saving a different field, rather than claiming all changes saved", async () => {
    mount(); await ready();
    edit("input-website", "javascript:private");
    fireEvent.blur(screen.getByTestId("input-website"));
    step(2); edit("input-city", "Montreal"); draft();
    expect(screen.getByTestId("text-saved-at").textContent).not.toMatch(/^Saved/);
    await new Promise((r) => setTimeout(r, 900));
    expect(patches).toHaveLength(0);
    expect(toast.mock.calls.filter(([p]) => /save failed/i.test(String(p.title)))).toHaveLength(0);
  });

  it("keeps a saved profile on-page if consent receipt fails and retries receipt without a second profile PATCH", async () => {
    consentHandler = async () => success({ ok: false, error: "CONSENT_NOT_RECORDED" }, 500);
    mount(); await ready();
    step(4);
    fireEvent.click(screen.getByTestId("checkbox-legal-consent"));
    fireEvent.click(screen.getByTestId("button-save-profile"));
    await waitFor(() => expect(patches).toHaveLength(1));
    expect(patches[0].body.final).toBe(true);
    await waitFor(() => expect(consentCalls).toBe(1));
    expect(navigate).not.toHaveBeenCalled();
    expect(document.body.textContent).toMatch(/profile saved.*consent.*not recorded/i);
    consentHandler = async () => success({ ok: true });
    fireEvent.click(screen.getByRole("button", { name: /retry.*consent/i }));
    await waitFor(() => expect(consentCalls).toBe(2));
    expect(patches).toHaveLength(1);
  });

  it("drops an untransmitted old-company timer on switch and never retargets that draft", async () => {
    const view = mount(); await ready();
    edit("input-company-email", "company-a-only@example.org");
    activeId = "co_s3_b";
    view.rerender(<QueryClientProvider client={queryClient}><RoleProvider><TooltipProvider><LegalDrawerProvider><Company /></LegalDrawerProvider></TooltipProvider></RoleProvider></QueryClientProvider>);
    await waitFor(() => expect((screen.getByTestId("input-company-name") as HTMLInputElement).value).toBe("Company B"));
    await new Promise((r) => setTimeout(r, 900));
    expect(patches).toHaveLength(0);
    expect(navigate).not.toHaveBeenCalled();
  });
});

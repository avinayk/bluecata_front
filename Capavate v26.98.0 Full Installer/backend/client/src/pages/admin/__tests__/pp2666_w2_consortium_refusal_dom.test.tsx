/**
 * PP2666 · WAVE 2 (Wave B) — refused partner approval guidance, proven on the REAL mounted page.
 *
 * DRAFT STATE: written source-only; NOT executed, NOT typechecked. It must not be counted as passing
 * until a run receipt says so.
 *
 * WHAT THIS FILE MOUNTS. The real default export of `ConsortiumApplicationsPage` (real PageHeader,
 * AdminPageIntro, table, review panel, fetchJson, serverRefusalText). Only the network is faked: the
 * global `fetch`, answering with REAL `Response` objects (so `clone()`/`text()` behave as in a
 * browser) and recording every request.
 *
 * EVIDENCE CLASS. Mocked-network jsdom DOM. Not a browser, not layout proof, not a real API/DB
 * test (the server contract is covered by the isolated approval-contract server test).
 *
 * The wrapper sentence below is copied LITERALLY from `server/consortiumApplyStore.ts` (409 branch);
 * it is intentionally not imported, so a silent change to either side fails here.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor, cleanup, fireEvent, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

type Call = { method: string; url: string; body: string | undefined; init: RequestInit | undefined };
const calls: Call[] = [];
type Handler = (c: Call) => Response | Promise<Response>;
let handler: Handler;

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

const APPS = [
  { id: "app-a", contactName: "Ada Contact", contactEmail: "ada@example.invalid", orgName: "Alpha Org", partnerType: "vc", status: "submitted", reviewNotes: null, createdAt: "2026-10-01T00:00:00Z", updatedAt: "2026-10-01T00:00:00Z" },
  { id: "app-b", contactName: "Bo Contact", contactEmail: "bo@example.invalid", orgName: "Beta Org", partnerType: "syndicate", status: "submitted", reviewNotes: null, createdAt: "2026-10-02T00:00:00Z", updatedAt: "2026-10-02T00:00:00Z" },
];

const WRAPPER = "partner_approval_invoice_refused";
const WRAPPER_MESSAGE =
  "The approval was refused and rolled back because the annual partner subscription invoice could not be raised. " +
  "The application is unchanged, no partner was provisioned and no invoice exists. An approval is never recorded without " +
  "an invoice: resolve the partner's price (or record an explicit $0 override if this partner is exempt) and retry the approval.";
const BANNER = `${WRAPPER_MESSAGE} (refusal code: ${WRAPPER})`;
const REVIEW_A = "/api/admin/consortium/applications/app-a/review";

const SIX: ReadonlyArray<[string, string]> = [
  ["PARTNER_APPROVAL_PRICE_UNRESOLVED", "could not be resolved. A missing price is one possible cause"],
  ["PARTNER_APPROVAL_ZERO_WITHOUT_OVERRIDE", "did not come from an explicit per-partner zero override"],
  ["PARTNER_APPROVAL_GRANDFATHER_WITHOUT_ZERO_OVERRIDE", "A live grandfather grant exists"],
  ["PARTNER_APPROVAL_INVOICE_NOT_RECORDED", "could not verify that the required invoice recording was complete"],
  ["PARTNER_APPROVAL_NON_INTEGER_MINOR", "not a whole number of minor currency units"],
  ["PARTNER_APPROVAL_NEGATIVE_MINOR", "was negative"],
];

const wrapperBody = (over: Record<string, unknown> = {}) => ({
  error: WRAPPER,
  reason: "REASON_TEXT",
  code: "PARTNER_APPROVAL_PRICE_UNRESOLVED",
  detail: "DETAIL_TEXT",
  applicationUnchanged: true,
  invoiceRaised: false,
  message: WRAPPER_MESSAGE,
  ...over,
});

/** Default routes; `reviewResponse` decides what a review POST returns. */
function route(reviewResponse: (c: Call) => Response | Promise<Response>): Handler {
  return (c) => {
    if (c.method === "GET" && c.url.startsWith("/api/admin/consortium/applications")) return json(200, { rows: APPS, total: APPS.length });
    if (c.method === "GET" && c.url.startsWith("/api/admin/partner/promotions/queue")) return json(200, { rows: [], total: 0 });
    if (c.method === "POST" && /\/review$/.test(c.url)) return reviewResponse(c);
    if (c.method === "POST" && /\/withdraw$/.test(c.url)) return reviewResponse(c);
    return json(404, { error: "unexpected_route_in_fixture" });
  };
}

const fetchMock = vi.fn(async (input: unknown, init?: RequestInit) => {
  const url = typeof input === "string" ? input : String((input as { url?: string })?.url ?? input);
  const call: Call = { method: String(init?.method ?? "GET").toUpperCase(), url, body: typeof init?.body === "string" ? init.body : undefined, init };
  calls.push(call);
  return handler(call);
});

import AdminConsortiumApplicationsPage from "../ConsortiumApplicationsPage";
import AdminFeesConsolidated from "../AdminFeesConsolidated";
import { RoleProvider } from "@/lib/role";
import { TooltipProvider } from "@/components/ui/tooltip";

const posts = () => calls.filter((c) => c.method !== "GET");
const banner = () => screen.getByTestId("error-banner");
const guidance = () => screen.queryByTestId("approval-refusal-guidance");

function mountPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <RoleProvider>
        <TooltipProvider>
          <AdminConsortiumApplicationsPage />
        </TooltipProvider>
      </RoleProvider>
    </QueryClientProvider>,
  );
}
async function openApp(id: string) {
  fireEvent.click(await screen.findByTestId(`button-review-${id}`));
  await screen.findByTestId("button-approve");
}
async function approveAndWait() {
  fireEvent.click(screen.getByTestId("button-approve"));
  await screen.findByTestId("error-banner");
}
async function refuseWith(body: unknown, status = 409) {
  handler = route(() => json(status, body));
  mountPage();
  await openApp("app-a");
  await approveAndWait();
}

beforeEach(() => {
  calls.length = 0;
  fetchMock.mockClear();
  vi.stubGlobal("fetch", fetchMock);
  (window as unknown as { __xss?: number }).__xss = 0;
  handler = route(() => json(200, { ok: true }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("PP2666 W2 — structured approval refusal on the real page", () => {
  describe("all six typed codes", () => {
    it.each(SIX)("%s: exact banner, sibling guidance, supplied diagnostics", async (code, note) => {
      await refuseWith(wrapperBody({ code, reason: `${code}:app-a:p1:{}`, detail: "app-a:p1:{}" }));
      expect(banner().textContent).toBe(BANNER);
      const g = screen.getByTestId("approval-refusal-guidance");
      expect(screen.getByTestId("approval-refusal-code").textContent).toBe(code);
      expect(screen.getByTestId("approval-refusal-reason").textContent).toBe(`${code}:app-a:p1:{}`);
      expect(screen.getByTestId("approval-refusal-detail").textContent).toBe("app-a:p1:{}");
      expect(screen.getByTestId("approval-refusal-application-unchanged").textContent).toBe("Yes");
      expect(screen.getByTestId("approval-refusal-invoice-raised").textContent).toBe("No");
      expect(screen.getByTestId("approval-refusal-subtype-note").textContent).toContain(note);
      expect(banner().contains(g)).toBe(false);
      expect(g.contains(banner())).toBe(false);
      expect(banner().children.length).toBe(0);
    });
  });

  describe("code notes never over-claim", () => {
    const noteFor = async (code: string) => {
      await refuseWith(wrapperBody({ code }));
      return screen.getByTestId("approval-refusal-subtype-note").textContent ?? "";
    };
    it("PRICE_UNRESOLVED does not assert there is no override or advertised price", async () => {
      const t = await noteFor("PARTNER_APPROVAL_PRICE_UNRESOLVED");
      expect(t).toContain("also covers other resolver failures");
      expect(t).toContain("read the reason and detail below before changing any price");
      expect(t).not.toMatch(/no (per-partner )?override|no advertised|has no price/i);
    });
    it("ZERO says an accepted explicit zero is an exemption with no invoice, never a zero-invoice promise", async () => {
      const t = await noteFor("PARTNER_APPROVAL_ZERO_WITHOUT_OVERRIDE");
      expect(t).toContain("exemption that raises no invoice");
      expect(t).not.toMatch(/zero invoice[^.]*(allowed|permitted|is issued)|only (path|way|allowed)/i);
    });
    it("INVOICE_NOT_RECORDED says verification failed and does not claim any invoice is absent", async () => {
      const t = await noteFor("PARTNER_APPROVAL_INVOICE_NOT_RECORDED");
      expect(t).toContain("could not verify");
      expect(t).toContain("do not change prices blindly");
      expect(t).not.toMatch(/no invoice (exists|was)|always absent|does not exist/i);
    });
  });

  describe("wrapper vs code, unknown and missing data", () => {
    it("generic wrapper without a code makes no cause claim", async () => {
      await refuseWith({ error: WRAPPER, message: WRAPPER_MESSAGE });
      expect(banner().textContent).toBe(BANNER);
      expect(screen.getByTestId("approval-refusal-code").textContent).toBe("Unavailable");
      expect(screen.getByTestId("approval-refusal-subtype-note").textContent).toContain("did not supply a specific code");
      expect(screen.getByTestId("approval-refusal-subtype-note").textContent).not.toMatch(/missing price|no price|unpriced/i);
      expect(screen.getByTestId("approval-refusal-reason").textContent).toBe("Unavailable");
      expect(screen.getByTestId("approval-refusal-detail").textContent).toBe("Unavailable");
    });
    it("an unrecognised code is shown as supplied with no invented diagnosis", async () => {
      await refuseWith(wrapperBody({ code: "PARTNER_APPROVAL_SOMETHING_NEW" }));
      expect(screen.getByTestId("approval-refusal-code").textContent).toBe("PARTNER_APPROVAL_SOMETHING_NEW");
      expect(screen.getByTestId("approval-refusal-subtype-note").textContent).toContain("not one this page recognises");
    });
    it.each(["constructor", "toString", "__proto__", "hasOwnProperty", "valueOf"])(
      "adversarial inherited-member code %s is shown as text with the unknown note and does not crash",
      async (code) => {
        /* JSON.parse creates `__proto__` as an own data property, as the real wire would. */
        handler = route(() =>
          new Response(
            JSON.stringify({ error: WRAPPER, code: "@@", reason: "r", detail: null, message: WRAPPER_MESSAGE }).replace("@@", code),
            { status: 409, headers: { "Content-Type": "application/json" } },
          ),
        );
        mountPage();
        await openApp("app-a");
        await approveAndWait();
        expect(banner().textContent).toBe(BANNER);
        expect(screen.getByTestId("approval-refusal-code").textContent).toBe(code);
        expect(screen.getByTestId("approval-refusal-subtype-note").textContent).toContain("not one this page recognises");
        expect(screen.getByTestId("approval-refusal-guidance").textContent).not.toMatch(/function|\[object|native code/i);
      },
    );
    it("flags: real false is No, absent or non-boolean is Unavailable; detail null vs wrong type", async () => {
      await refuseWith(wrapperBody({ applicationUnchanged: false, invoiceRaised: "false", detail: null }));
      expect(screen.getByTestId("approval-refusal-application-unchanged").textContent).toBe("No");
      expect(screen.getByTestId("approval-refusal-invoice-raised").textContent).toBe("Unavailable");
      expect(screen.getByTestId("approval-refusal-detail").textContent).toBe("None supplied");
      cleanup();
      calls.length = 0;
      await refuseWith(wrapperBody({ invoiceRaised: true, applicationUnchanged: undefined, detail: 42, code: 7, reason: 9 }));
      expect(screen.getByTestId("approval-refusal-application-unchanged").textContent).toBe("Unavailable");
      expect(screen.getByTestId("approval-refusal-invoice-raised").textContent).toBe("Yes");
      expect(screen.getByTestId("approval-refusal-detail").textContent).toBe("Unavailable");
      expect(screen.getByTestId("approval-refusal-code").textContent).toBe("Unavailable");
      expect(screen.getByTestId("approval-refusal-reason").textContent).toBe("Unavailable");
    });
  });

  describe("failures that must NOT show approval guidance", () => {
    it("non-JSON 409 keeps the prior fallback text", async () => {
      handler = route(() => new Response("<html>boom</html>", { status: 409 }));
      mountPage();
      await openApp("app-a");
      await approveAndWait();
      expect(banner().textContent).toBe("HTTP 409: <html>boom</html>");
      expect(guidance()).toBeNull();
    });
    it("another 409 code and the provisioning 500 get no guidance", async () => {
      await refuseWith({ error: "something_else", message: "Other refusal." });
      expect(banner().textContent).toBe("Other refusal. (refusal code: something_else)");
      expect(guidance()).toBeNull();
      cleanup();
      calls.length = 0;
      await refuseWith({ error: "partner_provisioning_failed", reason: "X", applicationUnchanged: true, message: "Provisioning failed." }, 500);
      expect(banner().textContent).toBe("Provisioning failed. (refusal code: partner_provisioning_failed)");
      expect(guidance()).toBeNull();
    });
    it("network failure on the POST shows the thrown message only, one request, no retry", async () => {
      handler = route(() => {
        throw new TypeError("network down");
      });
      mountPage();
      await openApp("app-a");
      await approveAndWait();
      expect(banner().textContent).toBe("network down");
      expect(guidance()).toBeNull();
      await new Promise((r) => setTimeout(r, 60));
      expect(posts().length).toBe(1);
    });
    it("a wrapper-shaped body on a GET shows no guidance", async () => {
      handler = (c) => (c.method === "GET" && c.url.startsWith("/api/admin/consortium/applications") ? json(409, wrapperBody()) : json(200, { rows: [], total: 0 }));
      mountPage();
      await screen.findByTestId("error-banner");
      expect(banner().textContent).toBe(BANNER);
      expect(guidance()).toBeNull();
    });
    it("a rejection or a withdrawal returning the wrapper shows no guidance", async () => {
      handler = route(() => json(409, wrapperBody()));
      mountPage();
      await openApp("app-a");
      fireEvent.click(screen.getByTestId("button-reject"));
      await screen.findByTestId("error-banner");
      expect(banner().textContent).toBe(BANNER);
      expect(guidance()).toBeNull();
      fireEvent.click(screen.getByTestId("button-withdraw"));
      await waitFor(() => expect(posts().length).toBe(2));
      await new Promise((r) => setTimeout(r, 30));
      expect(guidance()).toBeNull();
    });
  });

  describe("success path", () => {
    it("shows no error or guidance, makes exactly one POST and reloads", async () => {
      handler = route(() => json(200, { ok: true }));
      mountPage();
      await openApp("app-a");
      fireEvent.click(screen.getByTestId("button-approve"));
      await waitFor(() => expect(screen.queryByTestId("button-approve")).toBeNull());
      expect(screen.queryByTestId("error-banner")).toBeNull();
      expect(guidance()).toBeNull();
      expect(posts().length).toBe(1);
      expect(calls.filter((c) => c.method === "GET" && c.url.startsWith("/api/admin/consortium/applications")).length).toBeGreaterThanOrEqual(2);
    });
  });

  describe("clearing and stale details", () => {
    it("selecting a different application clears the structured details and never shows A's details for B", async () => {
      await refuseWith(wrapperBody());
      expect(screen.getByTestId("approval-refusal-application").textContent).toBe("Alpha Org (app-a)");
      fireEvent.click(screen.getByTestId("button-review-app-b"));
      await screen.findByText("Beta Org", { selector: "div.text-base" });
      expect(guidance()).toBeNull();
      expect(screen.queryByTestId("approval-refusal-application")).toBeNull();
      expect(banner().textContent).toBe(BANNER);
    });
    it("a refusal that arrives after the selection moved shows no guidance for the new selection", async () => {
      let release: (r: Response) => void = () => {};
      const pending = new Promise<Response>((res) => {
        release = res;
      });
      handler = route(() => pending);
      mountPage();
      await openApp("app-a");
      fireEvent.click(screen.getByTestId("button-approve"));
      await waitFor(() => expect(posts().length).toBe(1));
      fireEvent.click(screen.getByTestId("button-review-app-b"));
      await screen.findByText("Beta Org", { selector: "div.text-base" });
      release(json(409, wrapperBody()));
      await waitFor(() => expect(banner().textContent).toBe(BANNER));
      expect(guidance()).toBeNull();
      expect(screen.queryByTestId("approval-refusal-application")).toBeNull();
      /* returning to A must not resurrect it either */
      fireEvent.click(screen.getByTestId("button-review-app-a"));
      await screen.findByText("Alpha Org", { selector: "div.text-base" });
      expect(guidance()).toBeNull();
    });
    it("a refusal that arrives after Close shows no guidance", async () => {
      let release: (r: Response) => void = () => {};
      const pending = new Promise<Response>((res) => {
        release = res;
      });
      handler = route(() => pending);
      mountPage();
      await openApp("app-a");
      fireEvent.click(screen.getByTestId("button-approve"));
      await waitFor(() => expect(posts().length).toBe(1));
      fireEvent.click(screen.getByRole("button", { name: /^Close$/ }));
      await waitFor(() => expect(screen.queryByTestId("button-approve")).toBeNull());
      release(json(409, wrapperBody()));
      await waitFor(() => expect(banner().textContent).toBe(BANNER));
      expect(guidance()).toBeNull();
      expect(posts().length).toBe(1);
    });
    it("closing the panel clears the details", async () => {
      await refuseWith(wrapperBody());
      fireEvent.click(screen.getByRole("button", { name: /^Close$/ }));
      await waitFor(() => expect(guidance()).toBeNull());
    });
    it("a different error replaces the details", async () => {
      await refuseWith(wrapperBody());
      handler = route(() => json(409, { error: "other", message: "Different." }));
      fireEvent.click(screen.getByTestId("button-reject"));
      await waitFor(() => expect(banner().textContent).toBe("Different. (refusal code: other)"));
      expect(guidance()).toBeNull();
    });
    it("a new refusal replaces the previous details, not merges them", async () => {
      await refuseWith(wrapperBody({ code: "PARTNER_APPROVAL_NEGATIVE_MINOR", reason: "FIRST", detail: "FIRST_D" }));
      handler = route(() => json(409, { error: WRAPPER, code: "PARTNER_APPROVAL_NON_INTEGER_MINOR", message: WRAPPER_MESSAGE }));
      fireEvent.click(screen.getByTestId("button-approve"));
      await waitFor(() => expect(screen.getByTestId("approval-refusal-code").textContent).toBe("PARTNER_APPROVAL_NON_INTEGER_MINOR"));
      expect(screen.getByTestId("approval-refusal-reason").textContent).toBe("Unavailable");
      expect(screen.getByTestId("approval-refusal-detail").textContent).toBe("Unavailable");
      expect(document.body.textContent).not.toContain("FIRST");
    });
    it("Reload clears the banner and the details", async () => {
      await refuseWith(wrapperBody());
      handler = route(() => json(200, { ok: true }));
      fireEvent.click(screen.getByTestId("button-reload"));
      await waitFor(() => expect(screen.queryByTestId("error-banner")).toBeNull());
      expect(guidance()).toBeNull();
    });
  });

  describe("safety and exact contracts", () => {
    it("XSS-looking strings render as text, never as nodes", async () => {
      const evil = `<img src=x onerror="window.__xss=1"><script>window.__xss=2</script>`;
      await refuseWith(wrapperBody({ code: evil, reason: evil, detail: evil, message: evil }));
      const g = screen.getByTestId("approval-refusal-guidance");
      expect(g.querySelector("img, script")).toBeNull();
      expect(banner().querySelector("img, script")).toBeNull();
      expect(banner().textContent).toBe(`${evil} (refusal code: ${WRAPPER})`);
      expect(screen.getByTestId("approval-refusal-reason").textContent).toBe(evil);
      expect(screen.getByTestId("approval-refusal-detail").textContent).toBe(evil);
      expect((window as unknown as { __xss?: number }).__xss).toBe(0);
    });
    it("a very long unbroken code, reason and detail are retained in full (text only, not a layout proof)", async () => {
      const longCode = "PARTNER_APPROVAL_" + "X".repeat(400);
      const longReason = `${longCode}:app-a:partner-` + "y".repeat(600);
      const longDetail = "z".repeat(1200) + ':{"k":"' + "w".repeat(800) + '"}';
      await refuseWith(wrapperBody({ code: longCode, reason: longReason, detail: longDetail }));
      expect(screen.getByTestId("approval-refusal-code").textContent).toBe(longCode);
      expect(screen.getByTestId("approval-refusal-reason").textContent).toBe(longReason);
      expect(screen.getByTestId("approval-refusal-detail").textContent).toBe(longDetail);
      expect(screen.getByTestId("approval-refusal-subtype-note").textContent).toContain("not one this page recognises");
      expect(banner().textContent).toBe(BANNER);
    });
    it("sends exactly one unchanged review POST and never retries", async () => {
      handler = route(() => json(409, wrapperBody()));
      mountPage();
      await openApp("app-a");
      fireEvent.change(screen.getByTestId("textarea-review-notes"), { target: { value: "  looks fine  " } });
      await approveAndWait();
      await new Promise((r) => setTimeout(r, 60));
      expect(posts().length).toBe(1);
      const p = posts()[0];
      expect(p.method).toBe("POST");
      expect(p.url).toBe(REVIEW_A);
      expect(p.body).toBe(JSON.stringify({ status: "approved", review_notes: "looks fine" }));
      expect(p.init?.credentials).toBe("include");
      expect(p.init?.headers).toEqual({ "Content-Type": "application/json" });
    });
    it("omits review_notes exactly as before when blank", async () => {
      handler = route(() => json(409, wrapperBody()));
      mountPage();
      await openApp("app-a");
      await approveAndWait();
      expect(posts()[0].body).toBe(JSON.stringify({ status: "approved" }));
    });
    it("rejection keeps its own body and endpoint", async () => {
      handler = route(() => json(200, { ok: true }));
      mountPage();
      await openApp("app-a");
      fireEvent.click(screen.getByTestId("button-reject"));
      await waitFor(() => expect(posts().length).toBe(1));
      expect(posts()[0].url).toBe(REVIEW_A);
      expect(posts()[0].body).toBe(JSON.stringify({ status: "rejected" }));
    });
    it("the guidance links only to the annual catalogue editor, makes no request, names no price or tier", async () => {
      await refuseWith(wrapperBody({ reason: "r", detail: null }));
      const before = calls.length;
      const g = screen.getByTestId("approval-refusal-guidance");
      const anchors = Array.from(g.querySelectorAll("a"));
      expect(anchors.length).toBe(1);
      expect(anchors[0].getAttribute("href")).toBe("/admin/fees?tab=tier-prices");
      expect(screen.getByTestId("approval-refusal-tier-prices-link").getAttribute("href")).toBe("/admin/fees?tab=tier-prices");
      expect(g.querySelectorAll("button, input, form").length).toBe(0);
      expect(calls.length).toBe(before);
      const staticText = [
        "approval-refusal-subtype-note",
        "approval-refusal-catalogue-note",
        "approval-refusal-no-exemption-note",
        "approval-refusal-persistence-note",
      ].map((id) => screen.getByTestId(id).textContent ?? "").join(" ");
      expect(staticText).not.toMatch(/\d/);
      expect(staticText).not.toMatch(/[$€£]/);
      expect(staticText).toContain("not a per-partner override for this application");
    });
    it("points to explicit membership setup and keeps persistence failures separate from price problems", async () => {
      await refuseWith(wrapperBody({ code: "PARTNER_APPROVAL_INVOICE_NOT_RECORDED" }));
      const ex = screen.getByTestId("approval-refusal-no-exemption-note").textContent ?? "";
      expect(ex).toContain("annual per-partner exemption is not the same as a tier's free-price attestation");
      expect(ex).toContain("genuinely new partner whose creation was rolled back, there is no partner record to edit");
      expect(ex).toContain("This application screen now offers explicit membership setup below");
      expect(ex).toContain("The Arrangement editor is not a remedy");
      expect(ex).not.toMatch(/new applicant has no partner record|until an approval succeeds/i);
      const pe = screen.getByTestId("approval-refusal-persistence-note").textContent ?? "";
      expect(pe).toContain("Investigate invoice recording and the supplied detail");
      expect(pe).toContain("Do not use price edits or repeated retries as a substitute for diagnosis");
      expect(pe).not.toMatch(/not fixed by changing prices/i);
      expect(within(screen.getByTestId("approval-refusal-guidance")).queryByRole("link", { name: /arrangement/i })).toBeNull();
    });
  });
});

/* ── Console guide (AdminFeesConsolidated), real component, recorded fetch only. ───────────────
 * Only the default tab (Price Source Map) is mounted. Link destinations are covered by the existing
 * Wave A navigation test and the compiled browser runner; nothing is followed here. */
describe("PP2666 W2 — Pricing & Payments console guide", () => {
  const SOURCE_MAP_BODY = { ok: true, prices: [], caches: [] };
  function mountConsole(path: string) {
    window.history.pushState({}, "", path);
    handler = (c) => {
      if (c.method === "GET" && c.url.includes("/api/admin/pricing-console/source-map")) return json(200, SOURCE_MAP_BODY);
      return json(200, { ok: true });
    };
    const qc = new QueryClient({
      defaultOptions: {
        queries: {
          retry: false,
          staleTime: Infinity,
          queryFn: async ({ queryKey }) => {
            const res = await fetch(String(queryKey.join("/")), { credentials: "include" });
            if (!res.ok) throw new Error(`${queryKey.join("/")} → ${res.status}`);
            return res.json();
          },
        },
        mutations: { retry: false },
      },
    });
    return render(
      <QueryClientProvider client={qc}>
        <RoleProvider>
          <TooltipProvider>
            <AdminFeesConsolidated initialTab="source-map" />
          </TooltipProvider>
        </RoleProvider>
      </QueryClientProvider>,
    );
  }
  afterEach(() => {
    window.history.pushState({}, "", "/");
  });

  it("is a single native collapsed details with a summary and no headings", async () => {
    mountConsole("/admin/fees");
    const guides = await screen.findAllByTestId("admin-fees-pricing-guide");
    expect(guides.length).toBe(1);
    const guide = guides[0];
    expect(guide.tagName).toBe("DETAILS");
    expect((guide as HTMLDetailsElement).open).toBe(false);
    expect(guide.querySelectorAll(":scope > summary").length).toBe(1);
    expect(guide.querySelectorAll("h1, h2, h3, h4, h5, h6").length).toBe(0);
  });

  it("precedes the sr-only label, which is still immediately before the Tabs root", async () => {
    mountConsole("/admin/fees");
    const guide = await screen.findByTestId("admin-fees-pricing-guide");
    const label = document.getElementById("admin-fees-sections-label");
    expect(label).not.toBeNull();
    const tabsRoot = screen.getByTestId("admin-fees-tablist").parentElement;
    expect(label!.nextElementSibling).toBe(tabsRoot);
    expect(guide.compareDocumentPosition(label!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(guide.contains(tabsRoot)).toBe(false);
    expect(tabsRoot!.contains(guide)).toBe(false);
  });

  it.each([
    ["/admin/fees", "/admin/fees?tab=tier-prices"],
    ["/admin/partner-fees", "/admin/partner-fees?tab=tier-prices"],
  ])("on %s expanding the guide exposes the exact Tier Prices href %s and makes no request", async (path, href) => {
    mountConsole(path);
    const guide = (await screen.findByTestId("admin-fees-pricing-guide")) as HTMLDetailsElement;
    await screen.findByTestId("admin-fees-tablist");
    await new Promise((r) => setTimeout(r, 30));
    const before = calls.length;
    guide.open = true;
    fireEvent(guide, new Event("toggle"));
    expect(guide.open).toBe(true);
    expect(screen.getByTestId("admin-fees-guide-tier-prices-link").getAttribute("href")).toBe(href);
    expect(guide.querySelectorAll("a").length).toBe(1);
    expect(screen.getByTestId("admin-fees-guide-promotions").textContent).toContain("Promotions can also update supported tier prices");
    await new Promise((r) => setTimeout(r, 30));
    expect(calls.length).toBe(before);
    expect(posts().length).toBe(0);
    expect(window.location.pathname).toBe(path);
    expect(window.location.search).toBe("");
  });
});

/**
 * Release 26.97.0 · the private portfolio profile window is used only on what it has read.
 *
 * The form can be typed in, saved or removed only once the window's own read of the company has filled it, and only
 * while that read's latest answer has not failed. A failed read shows a notice in place of the fields, also when an
 * earlier answer is still held. The check is made again at the press of a button, on the live state of the read.
 *
 * The real `PartnerPortfolioProfileDialog` and the real `RemoveRecordDialog` are rendered, as
 * `ss96_portfolio_remove.test.tsx` renders them. Only the transport and the toast are stubbed; nothing is asked of a
 * live server. Expected words are read from the bundled seeds of the records, not typed here.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor, cleanup, fireEvent } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { PartnerPortfolioProfileDialog } from "@/components/partner/PartnerPortfolioProfileDialog";
import { ApiError, queryClient } from "@/lib/queryClient";
import { PARTNER_WAVE_E_SEED } from "@/lib/partnerCopy.waveE.generated";
import { PARTNER_WAVE_G_SEED } from "@/lib/partnerCopy.waveG.generated";

const toast = vi.hoisted(() => vi.fn());
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast }) }));

const apiRequestMock = vi.fn();
vi.mock("@/lib/queryClient", async () => {
  const actual = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  return { ...actual, apiRequest: (...args: unknown[]) => apiRequestMock(...args) };
});

function jsonResponse(body: unknown): Response {
  return { ok: true, status: 200, statusText: "200", text: async () => JSON.stringify(body), json: async () => body } as unknown as Response;
}

/* ── Fixtures ──────────────────────────────────────────────────────────────── */

const NOTICE_KEY = "partner.workspace.portfolio.profile_load_failed";
const NOTICE = PARTNER_WAVE_G_SEED[NOTICE_KEY];
const REMOVE = (key: string) => PARTNER_WAVE_E_SEED[`partner.workspace.remove.${key}`];

const CO = "co_97f5b6c7d8e9";
const KEY = ["/api/partner/me/portfolio", CO];
const URL_ONE = `/api/partner/me/portfolio/${CO}`;
const STORED_AT = "2026-11-01T10:00:00.000Z";
const STORED_EMAIL = "stored@partner.example";

const SCORES = { ipDueDiligence: 40, customerContracts: 70, financialAudit: 55, dataRoomOrganization: 20, regulatoryFilings: 10, esgDisclosure: 5 };

function storedProfile(over: { ipDueDiligence?: number; email?: string; updatedAt?: string | null } = {}) {
  return {
    companyId: CO,
    companyName: "R97 Stored Company",
    profile: {
      contact: { companyEmail: over.email ?? STORED_EMAIL },
      ma: { readiness: { ...SCORES, ...(over.ipDueDiligence === undefined ? {} : { ipDueDiligence: over.ipDueDiligence }), transactionStatus: "exploring" } },
    },
    updatedAt: over.updatedAt === undefined ? STORED_AT : over.updatedAt,
    source: { sector: "Fintech" },
    canViewFounderInvitation: false,
  };
}

const unavailable = () =>
  new ApiError(503, "COMPANY_ONBOARDING_UNAVAILABLE", "COMPANY_ONBOARDING_UNAVAILABLE", { error: "COMPANY_ONBOARDING_UNAVAILABLE" });

/** What the window's read answers next: a profile, or a failure to throw. */
let read: () => unknown = () => storedProfile();
let guidance: Record<string, { title: string | null; body: string }> | null = null;

function install() {
  apiRequestMock.mockImplementation(async (method: string, url: string) => {
    if (method === "GET" && url === URL_ONE) {
      const answer = read();
      if (answer instanceof Error) throw answer;
      return jsonResponse(answer);
    }
    if (method === "PATCH" && url === URL_ONE) return jsonResponse({ ok: true });
    if (method === "DELETE" && url === URL_ONE) return jsonResponse({ ok: true });
    if (url.startsWith("/api/guidance?")) {
      const keys = (new URLSearchParams(url.slice(url.indexOf("?") + 1)).get("keys") ?? "").split(",");
      const records: Record<string, unknown> = {};
      const missing: string[] = [];
      for (const k of keys) {
        const g = guidance?.[k];
        if (g) records[k] = { body: g.body, title: g.title, why: null, example: null, ruleReference: null, glossaryKeys: null, version: 1 };
        else missing.push(k);
      }
      return jsonResponse({ ok: true, records, missing });
    }
    return jsonResponse({});
  });
}

const sent = (method: string) => apiRequestMock.mock.calls.filter((c) => c[0] === method);
const patches = () => sent("PATCH");
const deletes = () => sent("DELETE");
const reads = () => apiRequestMock.mock.calls.filter((c) => c[0] === "GET" && c[1] === URL_ONE).length;

type Patch = { contact?: { companyEmail?: string }; ma?: { readiness?: Record<string, unknown> } };
const patchBody = (i: number) => patches()[i][2] as Patch;

function renderWindow(props: { canEdit?: boolean; canRemove?: boolean; client?: QueryClient } = {}) {
  const onOpenChange = vi.fn();
  render(
    <QueryClientProvider client={props.client ?? queryClient}>
      <PartnerPortfolioProfileDialog
        companyId={CO}
        companyName="R97 Stored Company"
        canEdit={props.canEdit ?? true}
        canRemove={props.canRemove ?? true}
        open
        onOpenChange={onOpenChange}
      />
    </QueryClientProvider>,
  );
  return onOpenChange;
}

/** Reads the window's query again and waits for the answer. */
async function readAgain(client: QueryClient = queryClient) {
  const before = reads();
  await client.refetchQueries({ queryKey: KEY });
  expect(reads()).toBe(before + 1);
}

const save = () => screen.getByTestId("portfolio-save") as HTMLButtonElement;
const email = () => screen.getByTestId("pf-contact-email") as HTMLInputElement;

/** The notice is drawn, with the given words, and nothing of the form is. */
function expectNotice(title: string | null | undefined = NOTICE.title, body: string = NOTICE.body) {
  const notice = screen.getByTestId("portfolio-profile-load-failed");
  expect(notice.getAttribute("role")).toBe("alert");
  expect(Array.from(notice.children).map((el) => el.textContent)).toEqual([title, body]);
  expect(screen.queryByTestId("pf-contact-email")).toBeNull();
  expect(screen.queryByTestId("pf-ma-status")).toBeNull();
}

beforeEach(() => {
  read = () => storedProfile();
  guidance = null;
  toast.mockReset();
  apiRequestMock.mockReset();
  queryClient.clear();
  install();
});
afterEach(() => {
  cleanup();
  queryClient.clear();
});

describe("r97 the profile window is used only on what it has read", () => {
  it("(a) a first read that fails shows the notice and no form; after the read succeeds, Save sends the stored scores", async () => {
    read = unavailable;
    renderWindow();
    await screen.findByTestId("portfolio-profile-load-failed");
    expectNotice();
    expect(NOTICE.title).toBe("Profile not loaded");
    expect(screen.getByTestId("portfolio-canonical-sector").textContent).toBe("—");
    expect(save().disabled).toBe(true);
    expect(screen.queryByTestId("portfolio-remove")).toBeNull();
    fireEvent.click(save());
    await new Promise((r) => setTimeout(r, 20));
    expect(patches().length).toBe(0);

    read = () => storedProfile();
    await readAgain();
    await waitFor(() => expect(screen.queryByTestId("portfolio-profile-load-failed")).toBeNull());
    fireEvent.click(screen.getByTestId("portfolio-step-4"));
    const status = (await screen.findByTestId("pf-ma-status")) as HTMLSelectElement;
    expect(status.value).toBe("exploring");
    fireEvent.change(status, { target: { value: "outbound" } });
    await waitFor(() => expect(save().disabled).toBe(false));
    fireEvent.click(save());
    await waitFor(() => expect(patches().length).toBe(1));
    expect(patches()[0][1]).toBe(URL_ONE);
    expect(patchBody(0).ma?.readiness).toEqual({ ...SCORES, transactionStatus: "outbound" });
    await new Promise((r) => setTimeout(r, 20));
    expect(patches().length).toBe(1);
    expect(deletes().length).toBe(0);
  });

  it("(b) after a successful read, an edited email is saved by one request and the message is the same as before", async () => {
    const onOpenChange = renderWindow();
    await waitFor(() => expect(email().value).toBe(STORED_EMAIL));
    expect(screen.queryByTestId("portfolio-profile-load-failed")).toBeNull();
    fireEvent.change(email(), { target: { value: "edited@partner.example" } });
    expect(save().disabled).toBe(false);
    fireEvent.click(save());
    await waitFor(() => expect(toast).toHaveBeenCalledWith({ title: "Portfolio profile saved" }));
    expect(patches().length).toBe(1);
    expect(patches()[0][1]).toBe(URL_ONE);
    expect(patchBody(0).contact?.companyEmail).toBe("edited@partner.example");
    expect(patchBody(0).ma?.readiness).toEqual({ ...SCORES, transactionStatus: "exploring" });
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(deletes().length).toBe(0);
  });

  it("(c) after a successful read, a managing partner removes a stored profile with one request", async () => {
    const onOpenChange = renderWindow();
    await waitFor(() => expect(email().value).toBe(STORED_EMAIL));
    fireEvent.click(await screen.findByTestId("portfolio-remove"));
    await screen.findByTestId("remove-profile-dialog");
    fireEvent.click(screen.getByTestId("remove-profile-confirm"));
    await waitFor(() => expect(toast).toHaveBeenCalledTimes(1));
    expect(toast).toHaveBeenCalledWith({ title: REMOVE("portfolio_profile.done").title, description: REMOVE("portfolio_profile.done").body });
    expect(deletes().map((c) => `${c[0]} ${c[1]}`)).toEqual([`DELETE ${URL_ONE}`]);
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    expect(patches().length).toBe(0);
  });

  it("(d) a role that cannot edit sees the notice, and neither Save nor Remove", async () => {
    read = unavailable;
    renderWindow({ canEdit: false, canRemove: false });
    await screen.findByTestId("portfolio-profile-load-failed");
    expectNotice();
    expect(screen.queryByTestId("portfolio-save")).toBeNull();
    expect(screen.queryByTestId("portfolio-remove")).toBeNull();
    const buttons = Array.from(screen.getByTestId("portfolio-profile-modal").querySelectorAll("button"));
    expect(buttons.some((b) => b.textContent === "Close")).toBe(true);
    expect(patches().length).toBe(0);
    expect(deletes().length).toBe(0);
  });

  it("(e) an approved record with different words replaces the bundled notice", async () => {
    guidance = { [NOTICE_KEY]: { title: "Approved notice title", body: "Approved notice words, different from the bundled ones." } };
    read = unavailable;
    renderWindow();
    await screen.findByTestId("portfolio-profile-load-failed");
    await waitFor(() => expectNotice("Approved notice title", "Approved notice words, different from the bundled ones."));
    expect(screen.getByTestId("portfolio-profile-load-failed").textContent).not.toContain(NOTICE.body);
  });

  it("(f) a held answer, then a failed read, then recovery: nothing is sent on a failed or a newer unread answer, and the last Save sends what is stored", async () => {
    renderWindow();
    await waitFor(() => expect(email().value).toBe(STORED_EMAIL));
    await screen.findByTestId("portfolio-remove");
    fireEvent.change(email(), { target: { value: "typed@partner.example" } });
    expect(email().value).toBe("typed@partner.example");

    /* The same stored profile again: an equal answer keeps what was typed. */
    await readAgain();
    await new Promise((r) => setTimeout(r, 20));
    expect(email().value).toBe("typed@partner.example");
    expect(save().disabled).toBe(false);
    expect(screen.queryByTestId("portfolio-profile-load-failed")).toBeNull();

    /* The read fails while the earlier answer is still held. */
    read = unavailable;
    await readAgain();
    await screen.findByTestId("portfolio-profile-load-failed");
    expectNotice();
    expect(save().disabled).toBe(true);
    expect(screen.queryByTestId("portfolio-remove")).toBeNull();
    fireEvent.click(save());
    await new Promise((r) => setTimeout(r, 20));
    expect(patches().length).toBe(0);
    expect(deletes().length).toBe(0);

    /* The read recovers with the profile as a teammate changed it. */
    read = () => storedProfile({ ipDueDiligence: 90, updatedAt: "2026-11-02T10:00:00.000Z" });
    await readAgain();
    await waitFor(() => expect(screen.queryByTestId("portfolio-profile-load-failed")).toBeNull());
    await waitFor(() => expect(save().disabled).toBe(false));
    expect(screen.getByTestId("portfolio-remove")).toBeTruthy();
    expect(email().value).toBe(STORED_EMAIL);
    expect(patches().length).toBe(0);

    /* A press before the form holds a newer answer. The three steps run in one synchronous step, so the window is
       not drawn again between them: the read is put into error, then given a changed successful answer, then Save
       is pressed. The read's status is "success", but its answer is not the one the form was filled from. */
    const third = storedProfile({ ipDueDiligence: 95, email: "third@partner.example", updatedAt: "2026-11-03T10:00:00.000Z" });
    queryClient.getQueryCache().find({ queryKey: KEY })!.setState({ status: "error", error: new Error("503") });
    queryClient.setQueryData(KEY, third);
    /* The window has not been drawn again: Save is still enabled and the form still holds the earlier answer. */
    expect(save().disabled).toBe(false);
    expect(email().value).toBe(STORED_EMAIL);
    fireEvent.click(save());
    expect(queryClient.getQueryState(KEY)?.status).toBe("success");
    expect(patches().length).toBe(0);
    await new Promise((r) => setTimeout(r, 20));
    expect(patches().length).toBe(0);

    /* Once the window is drawn again it holds the newest answer, and one press saves exactly that. */
    await waitFor(() => expect(email().value).toBe("third@partner.example"));
    expect(screen.queryByTestId("portfolio-profile-load-failed")).toBeNull();
    await waitFor(() => expect(save().disabled).toBe(false));
    fireEvent.click(save());
    await waitFor(() => expect(patches().length).toBe(1));
    expect(patchBody(0).ma?.readiness).toEqual({ ...SCORES, ipDueDiligence: 95, transactionStatus: "exploring" });
    expect(patchBody(0).contact?.companyEmail).toBe("third@partner.example");
    await new Promise((r) => setTimeout(r, 20));
    expect(patches().length).toBe(1);
    expect(deletes().length).toBe(0);
  });

  it("(g) the confirmation window open when the read fails: confirming sends nothing, says so once, and Remove returns after recovery", async () => {
    renderWindow();
    await waitFor(() => expect(email().value).toBe(STORED_EMAIL));
    fireEvent.click(await screen.findByTestId("portfolio-remove"));
    await screen.findByTestId("remove-profile-dialog");

    read = unavailable;
    await readAgain();
    fireEvent.click(screen.getByTestId("remove-profile-confirm"));
    await waitFor(() => expect(toast).toHaveBeenCalledTimes(1));
    expect(deletes().length).toBe(0);
    await waitFor(() => expect(screen.queryByTestId("remove-profile-dialog")).toBeNull());
    expectNotice();
    expect(REMOVE("refused").title).toBe("Not done");
    expect(toast).toHaveBeenCalledWith({ title: REMOVE("refused").title, description: NOTICE.body });
    expect(toast.mock.calls.some((c) => (c[0] as { title?: unknown }).title === REMOVE("portfolio_profile.done").title)).toBe(false);
    expect(screen.queryByTestId("portfolio-remove")).toBeNull();

    read = () => storedProfile();
    await readAgain();
    await screen.findByTestId("portfolio-remove");
    expect(screen.queryByTestId("portfolio-profile-load-failed")).toBeNull();
    expect(toast).toHaveBeenCalledTimes(1);
    expect(deletes().length).toBe(0);
    expect(patches().length).toBe(0);
  });
});

/* The checks made at a press ask the client the window's own read lives in, so they hold when the window is mounted
   in a client that is not the application's. */
describe("r97 the profile window's checks hold in a query client of its own", () => {
  const ownClient = () => new QueryClient({ defaultOptions: { queries: { retry: false } } });

  it("a failed read blocks Save and blocks the removal: no request is sent", async () => {
    const client = ownClient();
    renderWindow({ client });
    await waitFor(() => expect(email().value).toBe(STORED_EMAIL));
    fireEvent.click(await screen.findByTestId("portfolio-remove"));
    await screen.findByTestId("remove-profile-dialog");
    /* The application's client holds nothing for this window. */
    expect(queryClient.getQueryState(KEY)).toBeUndefined();

    /* The read fails. The failure is written into this client's read in one synchronous step, so the window is not
       drawn again before the press: Save is still enabled, the form still holds the earlier answer, and no notice
       is shown. Only the check made at the press can stop the request. */
    read = unavailable;
    client.getQueryCache().find({ queryKey: KEY })!.setState({ status: "error", error: unavailable() });
    expect(client.getQueryState(KEY)?.status).toBe("error");
    expect(save().disabled).toBe(false);
    expect(email().value).toBe(STORED_EMAIL);
    expect(screen.queryByTestId("portfolio-profile-load-failed")).toBeNull();
    fireEvent.click(save());
    expect(patches().length).toBe(0);
    fireEvent.click(screen.getByTestId("remove-profile-confirm"));
    await waitFor(() => expect(toast).toHaveBeenCalledTimes(1));
    expect(toast).toHaveBeenCalledWith({ title: REMOVE("refused").title, description: NOTICE.body });
    await screen.findByTestId("portfolio-profile-load-failed");
    expectNotice();
    expect(save().disabled).toBe(true);
    fireEvent.click(save());
    await new Promise((r) => setTimeout(r, 20));
    expect(patches().length).toBe(0);
    expect(deletes().length).toBe(0);
  });

  it("a current read lets Save send its request", async () => {
    const client = ownClient();
    renderWindow({ client });
    await waitFor(() => expect(email().value).toBe(STORED_EMAIL));
    expect(queryClient.getQueryState(KEY)).toBeUndefined();
    fireEvent.change(email(), { target: { value: "own-client@partner.example" } });
    fireEvent.click(save());
    await waitFor(() => expect(patches().length).toBe(1));
    expect(patches()[0][1]).toBe(URL_ONE);
    expect(patchBody(0).contact?.companyEmail).toBe("own-client@partner.example");
    expect(patchBody(0).ma?.readiness).toEqual({ ...SCORES, transactionStatus: "exploring" });
    expect(deletes().length).toBe(0);
  });
});

/**
 * Release 26.96.0 · Remove from portfolio, in the shared profile editor.
 *
 * The real `PartnerPortfolioProfileDialog` and the real `RemoveRecordDialog` are
 * rendered, on their own and through both pages that mount the editor (the
 * Portfolio page and the Pipeline board). Only the transport is stubbed. The
 * editor refreshes through the application's own query client, so that is the
 * client everything is rendered in.
 */
import type { ReactNode } from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor, cleanup, fireEvent } from "@testing-library/react";
import { QueryClientProvider } from "@tanstack/react-query";
import { PartnerPortfolioProfileDialog } from "@/components/partner/PartnerPortfolioProfileDialog";
import PartnerPortfolio from "@/pages/partner/PartnerPortfolio";
import PartnerPipeline from "@/pages/partner/PartnerPipeline";
import { ApiError, queryClient } from "@/lib/queryClient";
import { PARTNER_WAVE_E_SEED } from "@/lib/partnerCopy.waveE.generated";
import { PARTNER_WAVE_H_SEED } from "@/lib/partnerCopy.waveH.generated";

let subRole = "managing_partner";
const toast = vi.hoisted(() => vi.fn());

vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast }) }));

vi.mock("@/components/partner/PartnerShell", () => ({
  PartnerShell: ({ children }: { children?: ReactNode }) => <div>{children}</div>,
  PartnerEmptyState: ({ title }: { title?: string }) => <div data-testid="empty-state">{title}</div>,
}));

vi.mock("@/lib/partner/useRequirePartnerRole", () => ({
  useRequirePartnerRole: () => ({
    ready: true,
    error: null,
    identity: {
      partnerId: "p_ss96",
      tier: "builder",
      subRole,
      identity: { userId: "u_ss96", email: "ss96@example.com", name: "SS96 Partner" },
    },
  }),
}));

const apiRequestMock = vi.fn();
vi.mock("@/lib/queryClient", async () => {
  const actual = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  return { ...actual, apiRequest: (...args: unknown[]) => apiRequestMock(...args) };
});

function jsonResponse(body: unknown): Response {
  return { ok: true, status: 200, statusText: "200", text: async () => JSON.stringify(body), json: async () => body } as unknown as Response;
}
function apiError(status: number, code: string): ApiError {
  return new ApiError(status, code, code, { error: code });
}

/* ── Fixtures ──────────────────────────────────────────────────────────────── */

const P = "partner.workspace.remove.";
const seed = (key: string) => PARTNER_WAVE_E_SEED[`${P}${key}`];

const CO = "co_e60238e18fd2";       // a stored profile
const CO_BLANK = "co_fcd01b41dfd3"; // on the page, no stored profile
const STORED_AT = "2026-11-01T10:00:00.000Z";

function profileReply(companyId: string, updatedAt: string | null) {
  return {
    companyId,
    companyName: companyId === CO ? "Stored Co" : "Blank Co",
    profile: updatedAt ? { contact: { companyEmail: "private@partner.example" } } : {},
    updatedAt,
    source: { sector: "Fintech" },
    canViewFounderInvitation: false,
  };
}

type Handler = (method: string, url: string, body?: unknown) => Promise<Response> | Response | undefined;
let extra: Handler = () => undefined;
let storedAt: Record<string, string | null> = { [CO]: STORED_AT, [CO_BLANK]: null };

function install() {
  apiRequestMock.mockImplementation(async (method: string, url: string, body?: unknown) => {
    const own = await extra(method, url, body);
    if (own !== undefined) return own;
    if (method === "GET" && url === "/api/partner/me/portfolio") {
      return jsonResponse({
        portfolio: [
          { companyId: CO, companyName: "Stored Co", updatedAt: storedAt[CO], onboarding: { state: "registered" } },
          { companyId: CO_BLANK, companyName: "Blank Co", updatedAt: storedAt[CO_BLANK], onboarding: { state: "registered" } },
        ],
      });
    }
    if (method === "GET" && url.startsWith("/api/partner/me/portfolio/")) {
      const id = url.slice("/api/partner/me/portfolio/".length).split(/[/?]/)[0];
      return jsonResponse(profileReply(id, storedAt[id] ?? null));
    }
    if (method === "GET" && url === "/api/partner/me/pipeline") {
      return jsonResponse({
        pipeline: [
          { id: "ppl_stored", dealName: "Stored Co", stage: "invited", estCheckSizeMinor: null, currency: null, ownerUserId: "u_ss96", sector: "Fintech", companyId: CO },
        ],
        stages: [],
      });
    }
    if (method === "GET" && url === "/api/partner/me/promotions") return jsonResponse({ promotions: [] });
    if (method === "GET" && url === "/api/partner/me/spv") return jsonResponse({ spvs: [] });
    if (method === "GET" && url === "/api/partner/me/following") return jsonResponse({ following: [] });
    return jsonResponse({});
  });
}

const calls = (method: string, url: string) => apiRequestMock.mock.calls.filter((c) => c[0] === method && c[1] === url);
const deletes = () => apiRequestMock.mock.calls.filter((c) => c[0] === "DELETE");

function renderEditor(props: { companyId?: string; canEdit?: boolean; canRemove?: boolean; onOpenChange?: (o: boolean) => void }) {
  const onOpenChange = props.onOpenChange ?? vi.fn();
  const rest = props.canRemove === undefined ? {} : { canRemove: props.canRemove };
  render(
    <QueryClientProvider client={queryClient}>
      <PartnerPortfolioProfileDialog
        companyId={props.companyId ?? CO}
        companyName="Stored Co"
        canEdit={props.canEdit ?? true}
        {...rest}
        open
        onOpenChange={onOpenChange}
      />
    </QueryClientProvider>,
  );
  return onOpenChange;
}

/** Waits until the editor has read its profile. */
async function editorLoaded(companyId: string = CO) {
  await waitFor(() => expect(calls("GET", `/api/partner/me/portfolio/${companyId}`).length).toBeGreaterThan(0));
  await waitFor(() => expect(screen.getByTestId("portfolio-canonical-sector").textContent).toContain("Fintech"));
}

async function openRemoveWindow() {
  fireEvent.click(await screen.findByTestId("portfolio-remove"));
  await screen.findByTestId("remove-profile-dialog");
}

beforeEach(() => {
  subRole = "managing_partner";
  extra = () => undefined;
  storedAt = { [CO]: STORED_AT, [CO_BLANK]: null };
  toast.mockReset();
  apiRequestMock.mockReset();
  queryClient.clear();
  install();
});
afterEach(() => {
  cleanup();
  queryClient.clear();
});

describe("Remove from portfolio · when the button is offered", () => {
  it("the button only for MP with a stored profile", async () => {
    /* A managing partner and a stored profile: offered. */
    renderEditor({ canRemove: true });
    await editorLoaded();
    const btn = await screen.findByTestId("portfolio-remove");
    expect(btn.textContent).toBe("Remove from portfolio");
    expect(btn.textContent).toBe(seed("portfolio_profile.button").body);
    cleanup();
    queryClient.clear();

    /* A managing partner, no stored profile: not offered. */
    renderEditor({ companyId: CO_BLANK, canRemove: true });
    await editorLoaded(CO_BLANK);
    expect(screen.queryByTestId("portfolio-remove")).toBeNull();
    cleanup();
    queryClient.clear();

    /* A stored profile, not a managing partner: not offered. */
    renderEditor({ canRemove: false });
    await editorLoaded();
    expect(screen.queryByTestId("portfolio-remove")).toBeNull();
    cleanup();
    queryClient.clear();

    /* A mount that does not pass the prop: not offered. */
    renderEditor({});
    await editorLoaded();
    expect(screen.queryByTestId("portfolio-remove")).toBeNull();
  });

  it("not offered while the profile is loading or when it could not be read", async () => {
    extra = (m, url) => (m === "GET" && url === `/api/partner/me/portfolio/${CO}` ? new Promise<Response>(() => {}) : undefined);
    renderEditor({ canRemove: true });
    await waitFor(() => expect(calls("GET", `/api/partner/me/portfolio/${CO}`).length).toBe(1));
    expect(screen.queryByTestId("portfolio-remove")).toBeNull();
    cleanup();
    queryClient.clear();

    extra = (m, url) => {
      if (m === "GET" && url === `/api/partner/me/portfolio/${CO}`) throw apiError(500, "INTERNAL");
      return undefined;
    };
    renderEditor({ canRemove: true });
    await waitFor(() => expect(calls("GET", `/api/partner/me/portfolio/${CO}`).length).toBe(2));
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.queryByTestId("portfolio-remove")).toBeNull();
  });

  it("the editor's existing buttons are unchanged", async () => {
    renderEditor({ canRemove: true });
    await editorLoaded();
    await screen.findByTestId("portfolio-remove");
    /* The footer keeps Close and Save profile, in that order; the new button follows them in the markup. */
    const footer = screen.getByTestId("portfolio-save").parentElement as HTMLElement;
    expect(Array.from(footer.querySelectorAll("button")).map((x) => x.textContent)).toEqual([
      "Close", "Save profile", seed("portfolio_profile.button").body,
    ]);
    /* Save still sends its own request and shows its own message. */
    extra = (m, url) => (m === "PATCH" && url === `/api/partner/me/portfolio/${CO}` ? jsonResponse({ ok: true }) : undefined);
    fireEvent.click(screen.getByTestId("portfolio-save"));
    await waitFor(() => expect(toast).toHaveBeenCalledWith({ title: "Portfolio profile saved" }));
    expect(deletes().length).toBe(0);
  });
});

describe("Remove from portfolio · both mounts", () => {
  it("the Portfolio page passes the role: a managing partner gets the button, others do not", async () => {
    render(<QueryClientProvider client={queryClient}><PartnerPortfolio /></QueryClientProvider>);
    fireEvent.click(await screen.findByTestId(`portfolio-edit-${CO}`));
    await editorLoaded();
    expect((await screen.findByTestId("portfolio-remove")).textContent).toBe(seed("portfolio_profile.button").body);
    cleanup();
    queryClient.clear();

    /* A company on the page with no stored profile: no button, even for a managing partner. */
    render(<QueryClientProvider client={queryClient}><PartnerPortfolio /></QueryClientProvider>);
    fireEvent.click(await screen.findByTestId(`portfolio-edit-${CO_BLANK}`));
    await editorLoaded(CO_BLANK);
    expect(screen.queryByTestId("portfolio-remove")).toBeNull();
    cleanup();
    queryClient.clear();

    for (const other of ["associate", "bd"]) {
      subRole = other;
      render(<QueryClientProvider client={queryClient}><PartnerPortfolio /></QueryClientProvider>);
      fireEvent.click(await screen.findByTestId(`portfolio-edit-${CO}`));
      await editorLoaded();
      expect(screen.queryByTestId("portfolio-remove"), other).toBeNull();
      cleanup();
      queryClient.clear();
    }
  });

  it("the Pipeline board passes the role: a managing partner gets the button, others do not", async () => {
    render(<QueryClientProvider client={queryClient}><PartnerPipeline /></QueryClientProvider>);
    fireEvent.click(await screen.findByTestId("portfolio-profile-btn-ppl_stored"));
    await editorLoaded();
    expect((await screen.findByTestId("portfolio-remove")).textContent).toBe(seed("portfolio_profile.button").body);
    cleanup();
    queryClient.clear();

    subRole = "associate";
    render(<QueryClientProvider client={queryClient}><PartnerPipeline /></QueryClientProvider>);
    fireEvent.click(await screen.findByTestId("portfolio-profile-btn-ppl_stored"));
    await editorLoaded();
    expect(screen.queryByTestId("portfolio-remove")).toBeNull();
  });

  it("done on the Portfolio page: the editor closes and the page's list is read again", async () => {
    extra = (m, url) => (m === "DELETE" && url === `/api/partner/me/portfolio/${CO}` ? jsonResponse({ ok: true }) : undefined);
    render(<QueryClientProvider client={queryClient}><PartnerPortfolio /></QueryClientProvider>);
    fireEvent.click(await screen.findByTestId(`portfolio-edit-${CO}`));
    await editorLoaded();
    await openRemoveWindow();
    const listReads = calls("GET", "/api/partner/me/portfolio").length;
    fireEvent.click(screen.getByTestId("remove-profile-confirm"));
    await waitFor(() => expect(toast).toHaveBeenCalledTimes(1));
    expect(toast).toHaveBeenCalledWith({ title: seed("portfolio_profile.done").title, description: seed("portfolio_profile.done").body });
    await waitFor(() => expect(screen.queryByTestId("portfolio-save")).toBeNull());
    expect(screen.queryByTestId("remove-profile-dialog")).toBeNull();
    await waitFor(() => expect(calls("GET", "/api/partner/me/portfolio").length).toBeGreaterThan(listReads));
    /* The page itself is still there. */
    expect(screen.getByTestId("portfolio-table")).toBeTruthy();
  });
});

describe("Remove from portfolio · the window and its outcomes", () => {
  it("the window's text is the profile's own, with the seat lines", async () => {
    renderEditor({ canRemove: true });
    await editorLoaded();
    await openRemoveWindow();
    expect(screen.getByText(seed("portfolio_profile.dialog").title as string)).toBeTruthy();
    expect(screen.getByTestId("remove-profile-does").textContent).toBe(seed("portfolio_profile.dialog").body);
    expect(screen.getByTestId("remove-profile-stays").textContent).toBe(seed("portfolio_profile.stays").body);
    /* Release 26.98.0 revises this line; the window shows the copy of this release. */
    expect(screen.getByTestId("remove-profile-undo").textContent).toBe(PARTNER_WAVE_H_SEED[`${P}portfolio_profile.undo`].body);
    const seat = screen.getByTestId("remove-profile-extra");
    expect(seat.textContent).toContain(seed("seat_line").body);
    expect(seat.textContent).toContain(seed("seat_zero").body);
    /* Cancelling sends nothing and leaves the editor open. */
    fireEvent.click(screen.getByTestId("remove-profile-cancel"));
    await waitFor(() => expect(screen.queryByTestId("remove-profile-dialog")).toBeNull());
    expect(deletes().length).toBe(0);
    expect(screen.getByTestId("portfolio-save")).toBeTruthy();
  });

  it("done closes the editor", async () => {
    extra = (m, url) => (m === "DELETE" && url === `/api/partner/me/portfolio/${CO}` ? jsonResponse({ ok: true }) : undefined);
    const onOpenChange = renderEditor({ canRemove: true });
    await editorLoaded();
    await openRemoveWindow();
    const profileReads = calls("GET", `/api/partner/me/portfolio/${CO}`).length;
    fireEvent.click(screen.getByTestId("remove-profile-confirm"));
    await waitFor(() => expect(toast).toHaveBeenCalledTimes(1));
    expect(toast).toHaveBeenCalledWith({ title: seed("portfolio_profile.done").title, description: seed("portfolio_profile.done").body });
    expect(deletes().map((c) => `${c[0]} ${c[1]}`)).toEqual([`DELETE /api/partner/me/portfolio/${CO}`]);
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    /* The profile's own read is refreshed. */
    await waitFor(() => expect(calls("GET", `/api/partner/me/portfolio/${CO}`).length).toBeGreaterThan(profileReads));
  });

  it("404 PORTFOLIO_NOT_FOUND and 500 each show \"couldn't confirm\"", async () => {
    for (const err of [apiError(404, "PORTFOLIO_NOT_FOUND"), apiError(500, "PORTFOLIO_ARCHIVE_FAILED"), new TypeError("Failed to fetch")]) {
      toast.mockReset();
      extra = (m, url) => {
        if (m === "DELETE" && url === `/api/partner/me/portfolio/${CO}`) throw err;
        return undefined;
      };
      const onOpenChange = renderEditor({ canRemove: true });
      await editorLoaded();
      await openRemoveWindow();
      const profileReads = calls("GET", `/api/partner/me/portfolio/${CO}`).length;
      fireEvent.click(screen.getByTestId("remove-profile-confirm"));
      await waitFor(() => expect(toast).toHaveBeenCalledTimes(1));
      expect(toast).toHaveBeenCalledWith({ title: seed("unconfirmed").title, description: seed("unconfirmed").body });
      /* Nothing says the profile was removed, and the editor is not closed. */
      expect(onOpenChange).not.toHaveBeenCalledWith(false);
      expect(screen.getByTestId("portfolio-save")).toBeTruthy();
      /* The profile is read again, so the screen shows what is stored. */
      await waitFor(() => expect(calls("GET", `/api/partner/me/portfolio/${CO}`).length).toBeGreaterThan(profileReads));
      cleanup();
      queryClient.clear();
      apiRequestMock.mockClear();
    }
  });

  it("a 200 reply that is not { ok: true } shows \"couldn't confirm\" and keeps the editor open", async () => {
    for (const reply of [{}, { ok: false }, null]) {
      toast.mockReset();
      extra = (m, url) => (m === "DELETE" && url === `/api/partner/me/portfolio/${CO}` ? jsonResponse(reply) : undefined);
      const onOpenChange = renderEditor({ canRemove: true });
      await editorLoaded();
      await openRemoveWindow();
      fireEvent.click(screen.getByTestId("remove-profile-confirm"));
      await waitFor(() => expect(toast).toHaveBeenCalledTimes(1));
      expect(toast).toHaveBeenCalledWith({ title: seed("unconfirmed").title, description: seed("unconfirmed").body });
      expect(onOpenChange).not.toHaveBeenCalledWith(false);
      cleanup();
      queryClient.clear();
    }
  });

  it("the write was not stored: \"Not saved\", and both the window and the editor stay open", async () => {
    extra = (m, url) => {
      if (m === "DELETE" && url === `/api/partner/me/portfolio/${CO}`) throw apiError(503, "WRITE_NOT_DURABLE");
      return undefined;
    };
    const onOpenChange = renderEditor({ canRemove: true });
    await editorLoaded();
    await openRemoveWindow();
    fireEvent.click(screen.getByTestId("remove-profile-confirm"));
    await waitFor(() => expect(toast).toHaveBeenCalledTimes(1));
    expect(toast).toHaveBeenCalledWith({ variant: "destructive", title: seed("not_saved").title, description: seed("not_saved").body });
    expect(screen.getByTestId("remove-profile-dialog")).toBeTruthy();
    expect(onOpenChange).not.toHaveBeenCalledWith(false);
  });

  it("a role the route refuses: the role message, and nothing is said to be removed", async () => {
    extra = (m, url) => {
      if (m === "DELETE" && url === `/api/partner/me/portfolio/${CO}`) throw apiError(403, "PARTNER_SUB_ROLE_INSUFFICIENT");
      return undefined;
    };
    const onOpenChange = renderEditor({ canRemove: true });
    await editorLoaded();
    await openRemoveWindow();
    fireEvent.click(screen.getByTestId("remove-profile-confirm"));
    await waitFor(() => expect(toast).toHaveBeenCalledTimes(1));
    expect(toast).toHaveBeenCalledWith({ variant: "destructive", title: seed("role_refused").title, description: seed("role_refused").body });
    expect(onOpenChange).not.toHaveBeenCalledWith(false);
  });
});

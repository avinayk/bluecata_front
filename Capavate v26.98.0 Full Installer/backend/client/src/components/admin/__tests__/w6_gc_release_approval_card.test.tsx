/**
 * Wave 6 · G-01 part 1 · the release approval card reads the list of releases
 * with drafts waiting from the server, selects the oldest first, lets the
 * administrator pick another, and says so when nobody is listed as an approver
 * or when the signed-in administrator is not on the list.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import ReleaseApprovalCard from "../ReleaseApprovalCard";

type Release = { tag: string; count: number; confirmation: string };
const state = vi.hoisted(() => ({
  calls: [] as Array<{ method: string; url: string; body: unknown }>,
  releases: [] as Release[],
  approverCount: 1,
  actorIsApprover: true,
}));

vi.mock("@/lib/queryClient", async () => {
  const actual = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  return {
    ...actual,
    apiRequest: async (method: string, url: string, body?: unknown) => {
      state.calls.push({ method, url, body });
      if (url.startsWith("/api/guidance")) return { json: async () => ({ ok: true, records: {}, missing: [] }) };
      if (url === "/api/admin/guidance/release-drafts") {
        return { json: async () => ({ ok: true, releases: state.releases, approverCount: state.approverCount, actorIsApprover: state.actorIsApprover }) };
      }
      if (url.startsWith("/api/admin/guidance/release-drafts?tag=")) {
        const tag = decodeURIComponent(url.slice(url.indexOf("=") + 1));
        const r = state.releases.find((x) => x.tag === tag)!;
        return { json: async () => ({ ok: true, tag, confirmation: r.confirmation, count: r.count, keys: [] }) };
      }
      if (url === "/api/admin/guidance/approve-release") return { json: async () => ({ ok: true, approved: 1, keys: ["a"] }) };
      return { json: async () => ({ ok: true }) };
    },
  };
});

afterEach(() => { cleanup(); state.calls = []; state.releases = []; state.approverCount = 1; state.actorIsApprover = true; });
const mount = () =>
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><ReleaseApprovalCard /></QueryClientProvider>);

const TWO: Release[] = [
  { tag: "v26.82.0", count: 3, confirmation: "Approve all drafts from release v26.82.0" },
  { tag: "v26.83.0", count: 1, confirmation: "Approve all drafts from release v26.83.0" },
];

describe("release approval card with several releases", () => {
  it("selects the oldest release first, and switching changes the title, the button and the posted tag", async () => {
    state.releases = TWO;
    mount();
    const button = await screen.findByTestId("button-approve-release");
    await waitFor(() => expect(button.textContent).toBe("Approve all drafts from release v26.82.0"));
    expect(screen.getByTestId("card-release-approval").textContent).toContain("Release v26.82.0");
    await waitFor(() => expect(screen.getByTestId("release-draft-count").textContent).toBe("3"));
    expect(screen.getByTestId("release-option-v26.82.0").getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(screen.getByTestId("release-option-v26.83.0"));
    await waitFor(() => expect(button.textContent).toBe("Approve all drafts from release v26.83.0"));
    await waitFor(() => expect(screen.getByTestId("release-draft-count").textContent).toBe("1"));
    expect(screen.getByTestId("release-option-v26.83.0").getAttribute("aria-pressed")).toBe("true");
    fireEvent.change(screen.getByTestId("input-release-confirmation"), { target: { value: "Approve all drafts from release v26.83.0" } });
    fireEvent.change(screen.getByTestId("input-release-reason"), { target: { value: "reviewed" } });
    expect((button as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(button);
    await screen.findByTestId("release-approved");
    expect(state.calls.find((c) => c.method === "POST")!.body).toEqual({ tag: "v26.83.0", confirmation: "Approve all drafts from release v26.83.0", reason: "reviewed" });
    expect(screen.queryByTestId("release-none")).toBeNull();
    expect(screen.queryByTestId("release-approvers-empty")).toBeNull();
    expect(screen.queryByTestId("release-not-approver")).toBeNull();
  });
});

describe("release approval card states", () => {
  it("says no release has drafts waiting, keeps the form mounted and the button disabled", async () => {
    mount();
    expect((await screen.findByTestId("release-none")).textContent).toBe("No release has drafts waiting for approval.");
    expect((screen.getByTestId("button-approve-release") as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByTestId("input-release-confirmation")).toBeTruthy();
    expect(state.calls.some((c) => c.url.includes("?tag="))).toBe(false);
  });

  it("says nobody is listed as an approver, links to the Approvers section and keeps the button disabled", async () => {
    state.releases = TWO; state.approverCount = 0; state.actorIsApprover = false;
    mount();
    const notice = await screen.findByTestId("release-approvers-empty");
    expect(notice.getAttribute("role")).toBe("alert");
    expect(notice.textContent).toBe("No approvers are listed, so no release can be approved. Add an approver in the Approvers section of this page.");
    expect(notice.querySelector("a")!.getAttribute("href")).toBe("#guidance-approvers");
    expect(screen.queryByTestId("release-not-approver")).toBeNull();
    await waitFor(() => expect(screen.getByTestId("release-draft-count").textContent).toBe("3"));
    fireEvent.change(screen.getByTestId("input-release-confirmation"), { target: { value: TWO[0].confirmation } });
    fireEvent.change(screen.getByTestId("input-release-reason"), { target: { value: "reviewed" } });
    expect((screen.getByTestId("button-approve-release") as HTMLButtonElement).disabled).toBe(true);
  });

  it("tells an administrator who is not on the approver list, and keeps the button disabled", async () => {
    state.releases = TWO; state.approverCount = 2; state.actorIsApprover = false;
    mount();
    const notice = await screen.findByTestId("release-not-approver");
    expect(notice.textContent).toBe("You are not on the approver list, so you cannot approve a release. A listed approver can, or an administrator can add you in the Approvers section.");
    expect(notice.querySelector("a")!.getAttribute("href")).toBe("#guidance-approvers");
    expect(screen.queryByTestId("release-approvers-empty")).toBeNull();
    await waitFor(() => expect(screen.getByTestId("release-draft-count").textContent).toBe("3"));
    fireEvent.change(screen.getByTestId("input-release-confirmation"), { target: { value: TWO[0].confirmation } });
    fireEvent.change(screen.getByTestId("input-release-reason"), { target: { value: "reviewed" } });
    expect((screen.getByTestId("button-approve-release") as HTMLButtonElement).disabled).toBe(true);
  });
});

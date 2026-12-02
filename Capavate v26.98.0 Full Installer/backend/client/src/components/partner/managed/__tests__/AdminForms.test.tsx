/**
 * MSPV Wave 1 · G5 · W1-18 · the template edit form on the Email page and the
 * release approval card on the Guidance page.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import EmailTemplateEditForm from "../../../admin/EmailTemplateEditForm";
import ReleaseApprovalCard from "../../../admin/ReleaseApprovalCard";

const state = vi.hoisted(() => ({ calls: [] as Array<{ method: string; url: string; body: unknown }>, refuse: false }));

vi.mock("@/lib/queryClient", async () => {
  const actual = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  return {
    ...actual,
    apiRequest: async (method: string, url: string, body?: unknown) => {
      state.calls.push({ method, url, body });
      if (url.startsWith("/api/guidance")) {
        const keys = (new URLSearchParams(url.slice(url.indexOf("?") + 1)).get("keys") ?? "").split(",");
        return { json: async () => ({ ok: true, records: Object.fromEntries(keys.map((k) => [k, { body: `[${k}]`, title: null, why: null, example: null, ruleReference: null, glossaryKeys: null, version: 1 }])), missing: [] }) };
      }
      if (method === "PUT" && state.refuse) {
        throw new actual.ApiError(422, "refused", "EMAIL_TEMPLATE_PROHIBITED_TERM", { error: "EMAIL_TEMPLATE_PROHIBITED_TERM", hits: [{ field: "bodyHtml", term: "verified" }] });
      }
      if (url === "/api/admin/guidance/release-drafts") return { json: async () => ({ ok: true, releases: [{ tag: "v26.82.0", count: 3, confirmation: "APPROVE 3 DRAFTS" }], approverCount: 1, actorIsApprover: true }) };
      if (url.startsWith("/api/admin/guidance/release-drafts")) return { json: async () => ({ ok: true, tag: "v26.82.0", confirmation: "APPROVE 3 DRAFTS", count: 3, keys: ["a", "b", "c"] }) };
      if (url === "/api/admin/guidance/approve-release") return { json: async () => ({ ok: true, approved: 3, keys: ["a", "b", "c"] }) };
      return { json: async () => ({ ok: true }) };
    },
  };
});

afterEach(() => { cleanup(); state.calls = []; state.refuse = false; });
const mount = (ui: React.ReactElement) =>
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{ui}</QueryClientProvider>);

const props = { slug: "managed_closing_complete", subject: "Closed", bodyHtml: "<p>Hello</p>", bodyText: "Hello", variables: ["name"], category: "managed" };

describe("template edit form", () => {
  it("saves through the existing template route", async () => {
    mount(<EmailTemplateEditForm {...props} />);
    fireEvent.change(screen.getByTestId("input-template-subject"), { target: { value: "Closing complete" } });
    fireEvent.click(screen.getByTestId("button-template-save"));
    await waitFor(() => expect(state.calls.some((c) => c.method === "PUT")).toBe(true));
    const put = state.calls.find((c) => c.method === "PUT")!;
    expect(put.url).toBe("/api/admin/email/templates/managed_closing_complete");
    expect((put.body as { subject: string }).subject).toBe("Closing complete");
  });

  it("shows the guidance sentence and the refused term when the honesty rule refuses the text", async () => {
    state.refuse = true;
    mount(<EmailTemplateEditForm {...props} />);
    fireEvent.click(screen.getByTestId("button-template-save"));
    const box = await screen.findByTestId("template-refused");
    await waitFor(() => expect(box.textContent).toContain("[email_template.refused]"));
    expect(screen.getByTestId("template-refused-term").textContent).toContain("verified");
  });
});

describe("release approval card", () => {
  it("keeps the action disabled until the typed confirmation and a reason are given, then approves", async () => {
    mount(<ReleaseApprovalCard />);
    const button = await screen.findByTestId("button-approve-release");
    await waitFor(() => expect(screen.getByTestId("release-draft-count").textContent).toBe("3"));
    expect(button.textContent).toBe("Approve all drafts from release v26.82.0");
    expect((button as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(screen.getByTestId("input-release-confirmation"), { target: { value: "APPROVE 3 DRAFTS" } });
    fireEvent.change(screen.getByTestId("input-release-reason"), { target: { value: "reviewed" } });
    expect((button as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(button);
    await screen.findByTestId("release-approved");
    expect(state.calls.find((c) => c.method === "POST")!.body).toEqual({ tag: "v26.82.0", confirmation: "APPROVE 3 DRAFTS", reason: "reviewed" });
  });
});

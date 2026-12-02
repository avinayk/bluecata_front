/**
 * Partner API hub · Wave 1 · Group C — the shared parts of the Partner integrations admin pages on
 * their own: the rules the pages lean on (a list answer is complete or it is not a list, a count is a
 * number or it is "Not available", a reason is 3 to 500 characters, a refusal is said in the seeded
 * sentence of its reason code) and the reason dialog.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";

const api = vi.fn();
vi.mock("@/lib/queryClient", async () => {
  const actual = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  return { ...actual, apiRequest: (...args: unknown[]) => api(...args) };
});

import { ApiError } from "@/lib/queryClient";
import {
  asList, integrationHref, INTEGRATION_TABS, LINK_STATES, PARTNER_SCOPES, partnerHref, PATHS, reasonIsValid, refusalText, SCOPE_COPY_KEY,
} from "../admin/partnerIntegrations/api";
import { PARTNER_INTAKE_ADMIN_SEED } from "../admin/partnerIntegrations/adminCopy.generated";
import { useAdminCopy, type AdminCopy } from "../admin/partnerIntegrations/copy";
import { ReasonDialog } from "../admin/partnerIntegrations/ReasonDialog";
import { AdminFact, AdminSelect, CountText, StateChip, WhenText } from "../admin/partnerIntegrations/widgets";
import { activityCursor } from "@/pages/admin/partnerIntegrations/ActivityTab";
import { domainsOf, EMPTY_LIMITS, limitsBody, limitsProblem } from "@/pages/admin/partnerIntegrations/LimitFields";
import { awaitingFirstSignIn } from "@/pages/admin/partnerIntegrations/OverviewCard";
import { integrationStatusActionsFor } from "@/pages/admin/partnerIntegrations/OverviewTab";
import { statusActionsFor } from "@/pages/admin/partnerIntegrations/PartnerDetail";
import { partnerFormIncomplete, EMPTY_PARTNER_FORM } from "@/pages/admin/partnerIntegrations/PartnersList";

const seed = (key: string) => PARTNER_INTAKE_ADMIN_SEED[`partner_intake.admin.${key}`];

beforeEach(() => {
  api.mockReset();
  /* an empty guidance store: nothing approved */
  api.mockImplementation(async (_method: string, url: string) => {
    const keys = (new URLSearchParams(url.slice(url.indexOf("?") + 1)).get("keys") ?? "").split(",");
    return { ok: true, status: 200, json: async () => ({ ok: true, records: {}, missing: keys }) } as Response;
  });
});
afterEach(() => cleanup());

function show(ui: ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

describe("the rules the pages lean on", () => {
  it("a list answer has an items array and a numeric total, or it is not a list", () => {
    expect(asList({ items: [1], total: 1 })).toEqual({ items: [1], total: 1 });
    expect(asList({ items: [], total: 0 })).toEqual({ items: [], total: 0 });
    for (const notAList of [null, undefined, [], "x", {}, { items: [] }, { total: 0 }, { items: null, total: 0 }, { items: [], total: null }, { items: [], total: "0" }, { items: [], total: Number.NaN }]) {
      expect(asList(notAList)).toBeNull();
    }
  });

  it("companies awaiting first sign-in is invited plus held over every integration, or null: never a guessed zero", () => {
    const counts = (invited: unknown, held: unknown) => ({ companyCounts: { invited, held, accepted: 9, declined: 9, expired: 9, revoked: 9 } });
    expect(awaitingFirstSignIn({ items: [counts(3, 1), counts(0, 2)], total: 2 })).toBe(6);
    expect(awaitingFirstSignIn({ items: [], total: 0 })).toBe(0);
    expect(awaitingFirstSignIn({ items: [counts(3, 1)], total: 2 })).toBeNull();
    expect(awaitingFirstSignIn({ items: [counts(3, 1), { companyCounts: null }], total: 2 })).toBeNull();
    expect(awaitingFirstSignIn({ items: [counts(3, null)], total: 1 })).toBeNull();
    expect(awaitingFirstSignIn({ items: [counts(Number.NaN, 1)], total: 1 })).toBeNull();
    expect(awaitingFirstSignIn(null)).toBeNull();
    expect(awaitingFirstSignIn({ error: "INTERNAL" })).toBeNull();
  });

  it("a reason is 3 to 500 characters once trimmed", () => {
    expect(["", "  ", "ab", " ab ", "a".repeat(501)].map(reasonIsValid)).toEqual([false, false, false, false, false]);
    expect(["abc", " abc ", "a".repeat(500)].map(reasonIsValid)).toEqual([true, true, true]);
  });

  it("the limits must be whole numbers above zero and the claim window 7 to 90 days; nothing is defaulted", () => {
    const good = { ...EMPTY_LIMITS, readLimit: "600", writeLimit: "120", rateWindowSeconds: "60", invitationsPerDay: "200", openBatchesMax: "2", claimWindowDays: "60" };
    expect(limitsProblem(EMPTY_LIMITS)).toBe("integration.limits_invalid");
    expect(limitsProblem(good)).toBeNull();
    for (const bad of ["", "0", "-1", "1.5", "1e3", "ten"]) expect(limitsProblem({ ...good, writeLimit: bad })).toBe("integration.limits_invalid");
    for (const bad of ["", "6", "91", "7.5"]) expect(limitsProblem({ ...good, claimWindowDays: bad })).toBe("integration.claim_window_invalid");
    for (const ok of ["7", "90"]) expect(limitsProblem({ ...good, claimWindowDays: ok })).toBeNull();
    expect(limitsBody({ ...good, testRecipientDomains: "A.example, b.example\na.example" }, "test")).toEqual({
      readLimit: 600, writeLimit: 120, rateWindowSeconds: 60, invitationsPerDay: 200, openBatchesMax: 2, claimWindowDays: 60, testRecipientDomains: ["a.example", "b.example"],
    });
    expect(Object.keys(limitsBody(good, "live"))).not.toContain("testRecipientDomains");
    expect(domainsOf("  ")).toEqual([]);
  });

  it("the status buttons offered never include the current status, and an ended partner is offered none", () => {
    expect(statusActionsFor("draft")).toEqual(["active", "ended"]);
    expect(statusActionsFor("suspended")).toEqual(["active", "ended"]);
    expect(statusActionsFor("active")).toEqual(["suspended", "ended"]);
    expect(statusActionsFor("ended")).toEqual([]);
    expect(integrationStatusActionsFor("disabled")).toEqual(["active"]);
    expect(integrationStatusActionsFor("active")).toEqual(["disabled", "suspended"]);
    expect(integrationStatusActionsFor("suspended")).toEqual(["active", "disabled"]);
  });

  it("the page addresses carry ids and tab names only, and the paths are the admin routes", () => {
    expect(partnerHref("ip 1")).toBe("/admin/partner-integrations?partner=ip%201");
    expect(integrationHref("int_1")).toBe("/admin/partner-integrations?integration=int_1&tab=overview");
    expect(integrationHref("int_1", "failed_sends")).toBe("/admin/partner-integrations?integration=int_1&tab=failed_sends");
    expect([...INTEGRATION_TABS]).toEqual(["overview", "keys", "companies", "batches", "held", "activity", "failed_sends", "sponsorships", "receivables", "webhooks", "deliveries"]); // Wave 2 Group C item 3: four tabs appended, the seven Wave 1 tabs first and in order
    expect(PATHS.partner("a/b")).toBe("/api/admin/intake-partners/a%2Fb");
    expect(PATHS.integration("int_1")).toBe("/api/admin/partner-integrations/int_1");
    expect(PATHS.environmentLock).toBe("/api/admin/partner-api/environment-lock");
    expect(activityCursor([])).toBeNull();
    expect(activityCursor([{ id: "a_9" }, { id: "a_3" }] as never)).toBe("a_3");
    expect(partnerFormIncomplete(EMPTY_PARTNER_FORM)).toBe(true);
    expect(partnerFormIncomplete({ legalName: "L", displayName: "D", websiteUrl: "", billingEmail: "e@x.example", billingContactName: "C" })).toBe(false);
  });

  it("every scope and every onboarding state has its seeded name", () => {
    for (const scope of PARTNER_SCOPES) expect(seed(SCOPE_COPY_KEY[scope])?.title, scope).toBeTruthy();
    for (const state of LINK_STATES) expect(seed(`state.link_${state}`)?.body, state).toBeTruthy();
    for (const k of ["partner_draft", "partner_active", "partner_suspended", "partner_ended", "integration_disabled", "integration_active", "integration_suspended",
      "key_pending", "key_active", "key_revoked", "send_owed", "send_handed_off", "send_failed", "send_cancelled", "mode_test", "mode_live"]) {
      expect(seed(`state.${k}`)?.body, k).toBeTruthy();
    }
  });
});

describe("what a refusal says", () => {
  function Probe({ err, onCopy }: { err: unknown; onCopy: (c: AdminCopy) => void }) {
    const c = useAdminCopy();
    onCopy(c);
    const r = refusalText(c, err);
    return <p data-testid="probe">{[r.title, r.body, r.detail ?? "(none)"].join(" | ")}</p>;
  }
  const said = (err: unknown) => {
    show(<Probe err={err} onCopy={() => {}} />);
    const out = screen.getByTestId("probe").textContent as string;
    cleanup();
    return out;
  };

  it("the seeded sentence of the reason code when there is one, without the server's code text", () => {
    for (const code of ["AGREEMENT_REQUIRED", "ENVIRONMENT_LOCKED", "ENVIRONMENT_MISMATCH", "ENVIRONMENT_LOCK_REQUIRED", "INTAKE_PARTNER_NOT_ACTIVE", "LIMIT_ABOVE_CEILING", "NOTHING_TO_RECONCILE", "NOTHING_TO_RETRY",
      "REASON_REQUIRED", "AGREEMENT_VERSION_UNCHANGED", "STATUS_CHANGE_NOT_ALLOWED", "INTEGRATION_EXISTS", "ACTIVE_KEY_LIMIT", "KEY_NOT_PENDING",
      "KEY_ALREADY_REVOKED", "OPERATION_NOT_HELD", "RECONCILE_INSTEAD"]) {
      const record = seed(`refusal.${code.toLowerCase()}`);
      expect(record, code).toBeTruthy();
      expect(said(new ApiError(409, "refused", code, { error: code, message: "raw server text" }))).toBe(`${record.title} | ${record.body} | (none)`);
    }
  });

  it("the general sentence, with the server's own message, for any other refusal; a code is never used as a path", () => {
    const general = seed("common.save_failed");
    expect(said(new ApiError(422, "refused", "VALIDATION_FAILED", { error: "VALIDATION_FAILED", message: "Enter a billing email." }))).toBe(`${general.title} | ${general.body} | Enter a billing email.`);
    expect(said(new ApiError(500, "refused", null, null))).toBe(`${general.title} | ${general.body} | (none)`);
    expect(said(new Error("network down"))).toBe(`${general.title} | ${general.body} | (none)`);
    expect(said(new ApiError(409, "refused", "../common.page", { message: 7 }))).toBe(`${general.title} | ${general.body} | (none)`);
    expect(said(new ApiError(409, "refused", "__proto__", {}))).toBe(`${general.title} | ${general.body} | (none)`);
  });

  it("a record that does not exist reads as empty and is reported as missing", () => {
    let copy: AdminCopy | null = null;
    show(<Probe err={null} onCopy={(c) => { copy = c; }} />);
    const c = copy as unknown as AdminCopy;
    expect(c.has("common.page")).toBe(true);
    expect(c.has("common.no_such_record")).toBe(false);
    expect(c.has("toString")).toBe(false);
    expect(c.b("common.no_such_record")).toBe("");
    expect(c.t("common.not_available")).toBe("Not available"); /* a record without a title answers its body */
    expect(c.b("common.help", { name: "Keys" })).toBe("Help for Keys");
  });
});

describe("the small parts", () => {
  it("a state the page has no record for is shown as the server sent it; a missing state reads Not available", () => {
    show(<><StateChip kind="link" value="invited" testId="a" /><StateChip kind="link" value="quarantined" testId="b" /><StateChip kind="send" value={null} testId="c" /></>);
    expect(screen.getByTestId("api-admin-chip-a").textContent).toBe("Invited");
    expect(screen.getByTestId("api-admin-chip-a").getAttribute("data-state-value")).toBe("invited");
    expect(screen.getByTestId("api-admin-chip-b").textContent).toBe("quarantined");
    expect(screen.getByTestId("api-admin-chip-c").textContent).toBe("Not available");
  });

  it("a count is a number or Not available, never a zero that was not answered", () => {
    show(<><p data-testid="n0"><CountText value={0} /></p><p data-testid="n7"><CountText value={7} /></p><p data-testid="nn"><CountText value={null} /></p>
      <p data-testid="nu"><CountText value={undefined} /></p><p data-testid="ns"><CountText value={"5" as unknown as number} /></p><p data-testid="nx"><CountText value={Number.NaN} /></p></>);
    expect(["n0", "n7", "nn", "nu", "ns", "nx"].map((id) => screen.getByTestId(id).textContent)).toEqual(["0", "7", "Not available", "Not available", "Not available", "Not available"]);
  });

  it("a time that was not answered reads Not available, or the sentence the caller names", () => {
    show(<><p data-testid="w1"><WhenText value={null} /></p><p data-testid="w2"><WhenText value={null} emptyKey="keys.never_used" /></p><p data-testid="w3"><WhenText value="2026-11-02T11:30:00.000Z" /></p></>);
    expect(screen.getByTestId("w1").textContent).toBe("Not available");
    expect(screen.getByTestId("w2").textContent).toBe(seed("keys.never_used").body);
    expect(screen.getByTestId("w3").textContent).toContain("2026");
  });

  it("a fact and a choice list are labelled by their record, and the label is tied to the control", () => {
    function Choice() {
      const [v, setV] = useState("");
      return <AdminSelect k="companies.filter" testId="s" value={v} onChange={setV} options={[{ value: "", label: "All" }, { value: "held", label: "Held" }]} />;
    }
    show(<><AdminFact k="integration.read_limit" testId="f">600</AdminFact><Choice /></>);
    expect(screen.getByTestId("api-admin-label-f").textContent).toBe(seed("integration.read_limit").title);
    expect(screen.getByTestId("api-admin-fact-f").textContent).toBe("600");
    expect(screen.getByTestId("api-admin-help-f-text").textContent).toBe(seed("integration.read_limit").body);
    const select = screen.getByTestId("api-admin-select-s") as HTMLSelectElement;
    expect(screen.getByTestId("api-admin-label-s").getAttribute("for")).toBe(select.id);
    fireEvent.change(select, { target: { value: "held" } });
    expect(select.value).toBe("held");
  });
});

describe("the reason dialog", () => {
  function Host({ onSubmit, validate }: { onSubmit: (reason: string) => Promise<void>; validate?: () => string | null }) {
    const [open, setOpen] = useState(true);
    return (
      <>
        <p data-testid="open">{String(open)}</p>
        <ReasonDialog id="t" open={open} onClose={() => setOpen(false)} titleKey="keys.revoke" validate={validate} onSubmit={onSubmit} />
      </>
    );
  }
  const type = (value: string) => fireEvent.change(screen.getByTestId("api-admin-dialog-t-reason"), { target: { value } });
  const submit = () => fireEvent.click(screen.getByTestId("api-admin-dialog-t-submit"));

  it("shows the record's title and body, checks the form before the reason, and sends the trimmed reason once", async () => {
    const sent: string[] = [];
    let formOk = false;
    show(<Host validate={() => (formOk ? null : "keys.label_required")} onSubmit={async (r) => { sent.push(r); }} />);
    expect(screen.getByTestId("api-admin-dialog-t-title").textContent).toBe(seed("keys.revoke").title);
    expect(screen.getByTestId("api-admin-dialog-t-description").textContent).toBe(seed("keys.revoke").body);
    expect(screen.getByTestId("api-admin-dialog-t-submit").textContent).toBe(seed("common.save").title);
    expect(screen.getByTestId("api-admin-dialog-t-cancel").textContent).toBe(seed("common.cancel").title);
    type("A good reason");
    submit();
    expect(screen.getByTestId("api-admin-dialog-t-problem").textContent).toBe(seed("keys.label_required").body);
    formOk = true;
    type("  ");
    submit();
    expect(screen.getByTestId("api-admin-dialog-t-problem").textContent).toBe(seed("common.reason_required").body);
    expect(screen.getByTestId("api-admin-dialog-t-problem").getAttribute("role")).toBe("alert");
    expect(sent).toEqual([]);
    type("  A good reason ");
    submit();
    await waitFor(() => expect(screen.getByTestId("open").textContent).toBe("false"));
    expect(sent).toEqual(["A good reason"]);
    expect(screen.queryByTestId("api-admin-dialog-t-title")).toBeNull();
  });

  it("stays open with the refusal when the server refuses, can be sent again, and cannot be sent twice at once", async () => {
    let attempt = 0;
    let release: () => void = () => {};
    const onSubmit = vi.fn(async () => {
      attempt += 1;
      if (attempt === 1) throw new ApiError(409, "refused", "NOTHING_TO_RECONCILE", { error: "NOTHING_TO_RECONCILE" });
      await new Promise<void>((resolve) => { release = resolve; });
    });
    show(<Host onSubmit={onSubmit} />);
    type("Checked with the partner");
    submit();
    await waitFor(() => expect(screen.getByTestId("api-admin-dialog-t-problem").textContent).toContain(seed("refusal.nothing_to_reconcile").body));
    expect(screen.getByTestId("open").textContent).toBe("true");
    expect((screen.getByTestId("api-admin-dialog-t-submit") as HTMLButtonElement).disabled).toBe(false);
    submit();
    await waitFor(() => expect((screen.getByTestId("api-admin-dialog-t-submit") as HTMLButtonElement).disabled).toBe(true));
    expect(screen.queryByTestId("api-admin-dialog-t-problem")).toBeNull();
    expect(onSubmit).toHaveBeenCalledTimes(2);
    release();
    await waitFor(() => expect(screen.getByTestId("open").textContent).toBe("false"));
  });

  it("forgets the reason when it is closed", async () => {
    function Reopen() {
      const [open, setOpen] = useState(true);
      return (
        <>
          <button type="button" data-testid="reopen" onClick={() => setOpen(true)} />
          <ReasonDialog id="t" open={open} onClose={() => setOpen(false)} titleKey="keys.revoke" onSubmit={async () => {}} />
        </>
      );
    }
    show(<Reopen />);
    type("Something typed");
    fireEvent.click(screen.getByTestId("api-admin-dialog-t-cancel"));
    await waitFor(() => expect(screen.queryByTestId("api-admin-dialog-t-title")).toBeNull());
    fireEvent.click(screen.getByTestId("reopen"));
    expect((screen.getByTestId("api-admin-dialog-t-reason") as HTMLTextAreaElement).value).toBe("");
  });
});

// @vitest-environment jsdom
import React from "react";
import { readFileSync } from "node:fs";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { interpolateGuidance } from "../../../shared/guidanceKeys";
import { createRulePayload, type RequirementFormOptions } from "../pages/admin/requirementForm";
const state = vi.hoisted(() => ({ bodies: {} as Record<string, string> }));
vi.mock("@/lib/guidance", () => ({
  GuidanceText: ({ k, vars }: { k: string; vars?: Record<string, string | number> }) => {
    if (!state.bodies[k]) throw new Error(`Missing fixture guidance ${k}`);
    return React.createElement(React.Fragment, null, interpolateGuidance(`SUBSTITUTED ${state.bodies[k]}`, vars));
  },
}));
import Requirements from "../pages/admin/Requirements";
const inputs = JSON.parse(readFileSync("scripts/guidance/seed_inputs/wave1/items/W1-03.json", "utf8")) as { key: string; body: string }[];
for (const item of inputs) state.bodies[item.key] = item.body;
const text = (name: string, vars?: Record<string, string | number>) =>
  interpolateGuidance(`SUBSTITUTED ${state.bodies[`requirements.admin.form.${name}`]}`, vars);
const options: RequirementFormOptions = {
  ruleSets: [{ key: "counsel_set", version: 7 }], jurisdictions: [{ code: "fixture_jurisdiction", label: "Stored jurisdiction" }],
  legalForms: [{ code: "fixture_form", label: "Registered legal form" }],
  requirementKinds: ["holder_cap_within_limit", "identity_verified", "relationship_eligibility", "accreditation_declared", "residency_declared"],
  actions: ["soft_circle", "subscribe", "commit", "fund"], evidenceOwners: ["investor", "partner", "administrator"],
  investorKinds: ["individual", "entity", "any"], residencies: [{ code: "CA", label: "Canada" }],
  offeringBases: ["any", "506c"], capSources: ["legal_us_ica", "fixed", "counsel_required"], entityCountModes: ["one", "look_through"],
};
const capRule = (status = "draft", params: unknown = { cap_source: "counsel_required" }) => ({
  id: "r1", rule_set_key: "counsel_set", version: 7, status, requirement_key: "holder_cap",
  requirement_kind: "holder_cap_within_limit", guidance_key: "requirements.item.holder_cap",
  params_json: params === null ? null : JSON.stringify(params), action: "commit",
});
type Rule = ReturnType<typeof capRule>;
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
function show(initial: Rule[] = [], failOptions = false) {
  let rules = initial;
  const writes: { path: string; method: string; body: any }[] = [];
  const fetch = vi.fn(async (path: string, init?: RequestInit) => {
    if (init?.method) {
      const body = JSON.parse(String(init.body)); writes.push({ path, method: init.method, body });
      if (init.method === "PATCH") rules = rules.map(rule => ({ ...rule, params_json: body.params_json }));
      if (path.endsWith("/approve")) rules = rules.map(rule => ({ ...rule, status: "approved" }));
      return { ok: true, json: async () => ({ ok: true }) };
    }
    return { ok: !(failOptions && path.endsWith("/options")), json: async () => path.endsWith("/options") ? options : { rules } };
  });
  vi.stubGlobal("fetch", fetch);
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><Requirements /></QueryClientProvider>);
  return { writes, fetch };
}
const change = (scope: HTMLElement, label: string, value: string) => fireEvent.change(within(scope).getByLabelText(text(label)), { target: { value } });

describe("W1-03 guided rule administration", () => {
  it("keeps new fields empty and obtains choices from the server without inventing policy values", async () => {
    const { fetch } = show();
    const form = await screen.findByRole("form", { name: text("new_rule") });
    expect((within(form).getByLabelText(text("jurisdiction")) as HTMLSelectElement).value).toBe("");
    expect((within(form).getByLabelText(text("max_age")) as HTMLInputElement).value).toBe("");
    expect(within(form).getByRole("option", { name: text("value", { value: "Stored jurisdiction" }) })).toBeTruthy();
    expect(within(form).getByRole("option", { name: text("coded_value", { label: "Registered legal form", code: "fixture_form" }) })).toBeTruthy();
    expect(screen.getByText(`SUBSTITUTED ${state.bodies["requirements.admin.empty"]}`)).toBeTruthy();
    change(form, "kind", "holder_cap_within_limit");
    expect((within(form).getByLabelText(text("param.cap")) as HTMLInputElement).value).toBe("");
    expect((within(form).getByLabelText(text("param.cap_source")) as HTMLSelectElement).value).toBe("");
    expect((within(form).getByLabelText(text("param.count_entities_as")) as HTMLSelectElement).value).toBe("");
    expect(screen.getByText(text("cap_help"))).toBeTruthy();
    expect(fetch.mock.calls.some(([path]) => path.endsWith("/options"))).toBe(true);
    expect(document.querySelector("textarea")).toBeNull();
  });
  it("saves a cap policy through labelled inputs, preserves unknown parameters and reads the new stored JSON back", async () => {
    const unknown = { future: { policy: [1, "retained"] }, when: { founder_initiated: 1 } };
    const { writes } = show([capRule("draft", { cap_source: "counsel_required", ...unknown })]);
    await screen.findByText(text("set", { key: "counsel_set", version: 7 }), { selector: "h2" });
    const article = document.querySelector("article")!;
    change(article, "param.cap_source", "fixed"); change(article, "param.cap", "137"); change(article, "param.count_entities_as", "look_through");
    fireEvent.click(within(article).getByRole("button", { name: text("save") }));
    await waitFor(() => expect(writes[0]?.method).toBe("PATCH"));
    expect(writes[0].body).toEqual({ params_json: JSON.stringify({ cap_source: "fixed", ...unknown, cap: 137, count_entities_as: "look_through" }), reason: "" });
    await waitFor(() => expect(document.querySelector("pre")?.textContent).toContain('\\"cap\\":137'));
    const disclosure = document.querySelector("article > details") as HTMLDetailsElement;
    expect(disclosure.open).toBe(false);
    fireEvent.click(within(disclosure).getByText(text("stored")));
    expect(disclosure.querySelector("pre")?.textContent).toContain("retained");
    expect(disclosure.querySelector("input,textarea,[contenteditable]")).toBeNull();
  });
  it("produces the tested POST contract for a new set without a JSON editing surface", async () => {
    const { writes } = show();
    const form = await screen.findByRole("form", { name: text("new_rule") });
    change(form, "rule_set", "__new"); change(form, "set_key", "new_counsel_set"); change(form, "version", "3");
    for (const [name, value] of Object.entries({
      jurisdiction: "fixture_jurisdiction", legal_form: "__all", investor_kind: "entity", residency: "CA",
      offering_basis: "506c", action: "subscribe", kind: "holder_cap_within_limit",
      requirement_key: "counsel_holder_cap", max_age: "61", owner: "administrator", guidance_key: "requirements.item.holder_cap",
      "param.cap_source": "fixed", "param.cap": "137", "param.count_entities_as": "one", reason: "Counsel instructed this draft",
    })) change(form, name, value);
    fireEvent.submit(form);
    await waitFor(() => expect(writes[0]?.method).toBe("POST"));
    expect(writes[0].body).toEqual(createRulePayload({
      ruleSetKey: "new_counsel_set", version: "3", jurisdiction: "fixture_jurisdiction", legalForm: "__all",
      investorKind: "entity", residency: "CA", offeringBasis: "506c", action: "subscribe",
      kind: "holder_cap_within_limit", key: "counsel_holder_cap", maxAgeDays: "61",
      evidenceOwner: "administrator", guidanceKey: "requirements.item.holder_cap",
    }, { cap_source: "fixed", cap: 137, count_entities_as: "one" }, "Counsel instructed this draft"));
  });
  it("keeps approval beside its set with every draft listed and its own counsel reference and reason", async () => {
    const { writes } = show([capRule(), { ...capRule(), id: "r2", requirement_key: "identity", requirement_kind: "identity_verified", params_json: null }]);
    const section = await screen.findByRole("region", { name: text("set", { key: "counsel_set", version: 7 }) });
    expect(within(section).getByText(text("approval_rule", { key: "holder_cap", kind: "holder_cap_within_limit", action: "commit" }))).toBeTruthy();
    expect(within(section).getByText(text("approval_rule", { key: "identity", kind: "identity_verified", action: "commit" }))).toBeTruthy();
    const approve = within(section).getByRole("button", { name: text("approve_set") }) as HTMLButtonElement;
    expect(approve.disabled).toBe(true);
    const form = approve.closest("form")!;
    change(form, "counsel_reference", "Opinion ref 73"); change(form, "reason", "Reviewed both requirements");
    fireEvent.submit(form);
    await waitFor(() => expect(writes[0]?.path).toBe("/api/admin/requirements/approve"));
    expect(writes[0].body).toEqual({ key: "counsel_set", version: 7, counselReference: "Opinion ref 73", reason: "Reviewed both requirements" });
  });
  it("shows no-parameter kinds explicitly and keeps approved rows and audit details read-only", async () => {
    show([{ ...capRule("approved"), requirement_kind: "identity_verified", params_json: null }]);
    const section = await screen.findByRole("region", { name: text("set", { key: "counsel_set", version: 7 }) });
    expect(within(section).getByText(text("no_parameters"))).toBeTruthy();
    expect(section.querySelector("fieldset")?.disabled).toBe(true);
    expect(within(section).queryByRole("button", { name: text("save") })).toBeNull();
    expect(within(section).queryByRole("button", { name: text("approve_set") })).toBeNull();
    expect(within(section).getByText(text("stored"))).toBeTruthy();
  });
  it("does not show invented options when the option-list request fails", async () => {
    show([], true);
    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(screen.queryByRole("form", { name: text("new_rule") })).toBeNull();
  });
  it("preserves unedited null parameters rather than silently changing the stored value", async () => {
    const { writes } = show([capRule("draft", null)]);
    const save = await screen.findByRole("button", { name: text("save") });
    fireEvent.click(save);
    await waitFor(() => expect(writes[0]?.body.params_json).toBeNull());
  });
  it("replaces an unsupported parameter shape only after an explicit replacement action", async () => {
    const { writes } = show([capRule("draft", ["legacy", 4])]);
    const replace = await screen.findByRole("button", { name: text("replace_parameters") });
    expect(writes).toHaveLength(0);
    fireEvent.click(replace);
    const article = document.querySelector("article")!;
    change(article, "param.cap_source", "fixed"); change(article, "param.cap", "137"); change(article, "param.count_entities_as", "one");
    fireEvent.click(within(article).getByRole("button", { name: text("save") }));
    await waitFor(() => expect(writes[0]?.body.params_json).toBe(JSON.stringify({ cap_source: "fixed", cap: 137, count_entities_as: "one" })));
  });
  it("does not overwrite a stored condition when its field is renamed to a duplicate", async () => {
    const original = { cap_source: "counsel_required", when: { founder_initiated: 1, portfolio_vote_policy: "similarly_situated" } };
    const { writes } = show([capRule("draft", original)]);
    await screen.findByRole("button", { name: text("save") });
    const article = document.querySelector("article")!;
    fireEvent.change(within(article).getAllByLabelText(text("condition_key"))[0], { target: { value: "portfolio_vote_policy" } });
    expect(within(article).getByRole("alert").textContent).toBe(text("condition_duplicate"));
    fireEvent.click(within(article).getByRole("button", { name: text("save") }));
    await waitFor(() => expect(writes[0]?.body.params_json).toBe(JSON.stringify(original)));
  });
});

import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { TooltipProvider } from "@/components/ui/tooltip";
import {
 emptyTerms, MONEY_FIELDS, recordedMinor, PRIVATE_HOLDER, DETAIL_UNPROVED,
 DISPLAY_UNAVAILABLE, STORED_VALUE_BASIS, PREVIEW_MONEY_UNPROVED, type DisplayMoneyV1,
} from "@shared/capTableDisplayTruth";
import type { ProvenSecurity } from "@/lib/captable/displayTruth";
import { AS_OF_ELIGIBILITY_UNVERIFIED, viewerTimeZone } from "@/lib/captable/displayTruth";
import { includedAsOf, validCalendarDate } from "@shared/capTableDisplayTruth";

type ObservedCall = {
 args?: unknown[]; input?: unknown; view?: string; region?: string;
 outcome: "returned" | "threw"; result?: any; error?: unknown; incomplete: string[];
};
const observation = vi.hoisted(() => ({
 // Local injected observer seams only; never replace global structuredClone.
 invoke(original: (...args: any[]) => any, receiver: unknown, args: any[], records: ObservedCall[],
  capture: (value: any) => any = structuredClone,
  insert: (record: ObservedCall) => void = record => { records.push(record); }) {
  const event: ObservedCall = { outcome: "returned", incomplete: [] };
  try { event.args = capture(args); event.input = event.args![0]; event.view = event.args![1] as string; event.region = event.args![2] as string; }
  catch { event.incomplete.push("arguments"); }
  let result: any, thrown: unknown, threw = false;
  try { result = Reflect.apply(original, receiver, args); }
  catch (error) { threw = true; thrown = error; event.outcome = "threw"; }
  try { if (threw) event.error = capture(thrown); else event.result = capture(result); }
  catch { event.incomplete.push("outcome"); }
  try { insert(event); }
  catch {
   event.incomplete.push("insertion");
   // Owned ordinary array: retain an explicit incomplete call even if injected insertion fails.
   if (!records.includes(event)) records[records.length] = event;
  }
  if (threw) throw thrown;
  return result;
 },
}));
const seam = vi.hoisted(() => ({
 company: "co_c1c_a", api: vi.fn(), toast: vi.fn(), qc: null as QueryClient | null,
 calls: [] as ObservedCall[],
 realRun: null as null | ((...args: any[]) => any),
 // A separate action-contract fixture, NOT a claim that the engine emits these IDs.
 actionDto: false,
}));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: seam.toast }) }));
vi.mock("@/lib/useActiveCompany", () => ({
 useActiveCompanyId: () => seam.company,
 useActiveCompany: () => ({ data: { company: { companyName: "C1C Synthetic", defaultCurrency: "USD" } } }),
}));
vi.mock("@/components/AppShell", () => ({
 PageBody: ({ children }: any) => <div>{children}</div>,
 PageHeader: ({ actions, children }: any) => <header>{actions}{children}</header>,
}));
vi.mock("@/components/founder/CapTableSnapshots", () => ({ default: () => null }));
vi.mock("@/components/founder/CapTableInterim", () => ({ CapTableInterim: () => null }));
vi.mock("@/components/founder/ShareholderRegisterPanel", () => ({ ShareholderRegisterPanel: () => null }));
vi.mock("@/components/founder/MilestoneBroadcastPanel", () => ({ MilestoneBroadcastPanel: () => null }));
vi.mock("@/lib/queryClient", async () => {
 const actual = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
 return { ...actual, apiRequest: (...a: unknown[]) => seam.api(...a),
  queryClient: { invalidateQueries: (...a: any[]) => (seam.qc!.invalidateQueries as any)(...a) } };
});
vi.mock("@/lib/engineDemo", async () => {
 const actual = await vi.importActual<typeof import("@/lib/engineDemo")>("@/lib/engineDemo");
 seam.realRun = actual.runEngine;
 return { ...actual, runEngine: function (this: unknown, ...a: Parameters<typeof actual.runEngine>) {
  const result: ReturnType<typeof actual.runEngine> = observation.invoke(actual.runEngine, this, a, seam.calls);
  return seam.actionDto ? { ...result, rows: result.rows.map((r, i) => ({
   ...r, companyId: seam.company, ...(i === 0 ? { investorUserId: "existing-action-principal" } : {}),
  })) } : result;
 }};
});
import CapTable from "../CapTable";

function security(id = "s1", extra: Partial<ProvenSecurity> = {}): ProvenSecurity {
 const proof = {
  version: 1, companyId: seam.company, source: { kind: "base", securityId: id }, scope: "company",
  ...Object.fromEntries(MONEY_FIELDS.map(k => [k, { state: "unrecorded" }])),
  amount: recordedMinor("0", "CAD", 2), pricePerShare: recordedMinor("0", "CAD", 2),
  sourceTerms: { ...emptyTerms(), privacyLabel: "recorded", issueDate: "recorded",
   certificateNumber: "recorded", drag: "recorded", sideLetter: "recorded" },
 } as DisplayMoneyV1;
 return {
  id, companyId: seam.company, holderName: "Inherited Engine Token", holderType: "investor",
  instrument: "common", series: null, shares: 120, pricePerShare: 0, investmentAmount: 0,
  cap: null, discount: null, issuedAt: "2025-01-01", investorId: "private-source-principal",
  holderVisibility: { screenName: "Safe Screen", screenNameSet: true,
   visibleToCoMembers: true, visibleToCollectiveNetwork: false },
  certificateNumber: "=PRIVATE-CERT,\"quoted\"\tend", sideLetter: "=PRIVATE-LETTER\nnext",
  drag: false, displayMoney: proof, ...extra,
 };
}
function response(body: unknown, proved = true): Response {
 return { ok: true, status: 200,
  headers: new Headers(proved ? { "X-CapTable-Display-Truth": "1", "Cache-Control": "no-store" } : {}),
  json: async () => structuredClone(body), blob: async () => new Blob(["%PDF-synthetic-transport-only"]),
 } as Response;
}
let rows: ProvenSecurity[], downloads: { filename: string; blob: Blob }[], blobs: Blob[];
let oldCreate: typeof URL.createObjectURL, oldRevoke: typeof URL.revokeObjectURL;
beforeEach(() => {
 seam.company = "co_c1c_a"; seam.calls = []; seam.actionDto = false; seam.api.mockReset(); seam.toast.mockReset();
 rows = [security()]; downloads = []; blobs = [];
 seam.qc = new QueryClient({ defaultOptions: { queries: {
  retry: false, gcTime: Infinity, queryFn: async ({ queryKey }) =>
   queryKey[0] === "/api/auth/me" ? { id: "viewer", displayName: "Viewer" } :
   queryKey[0] === "/api/rounds" ? [] : {},
 }, mutations: { retry: false } } });
 seam.api.mockImplementation(async (method: string, url: string) => {
  if (url.endsWith("/securities?displayTruth=1")) return response(rows);
  if (url.endsWith("/attribution")) return response({ attributedPartner: null });
  if (method === "POST" && url.endsWith("/warrants/exercise"))
   return response({ sharesIssued: "2", cashPaid: "999999", ledgerAmount: "888888", ppsBasis: "777777" });
  return response({});
 });
 oldCreate = URL.createObjectURL; oldRevoke = URL.revokeObjectURL;
 URL.createObjectURL = (blob: Blob) => { blobs.push(blob); return `blob:c1c/${blobs.length - 1}`; };
 URL.revokeObjectURL = () => {};
 vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
  downloads.push({ filename: this.download, blob: blobs[Number(this.href.split("/").at(-1))] });
 });
});
afterEach(() => {
 cleanup(); seam.qc?.clear(); vi.restoreAllMocks();
 URL.createObjectURL = oldCreate; URL.revokeObjectURL = oldRevoke; localStorage.clear();
});
function page() {
 return <QueryClientProvider client={seam.qc!}><TooltipProvider><CapTable /></TooltipProvider></QueryClientProvider>;
}
function select(id: string) {
 const el = screen.getByTestId(id);
 fireEvent.pointerDown(el, { button: 0, ctrlKey: false });
 fireEvent.mouseDown(el, { button: 0, ctrlKey: false }); fireEvent.click(el);
}
async function loaded() {
 await waitFor(() => expect(screen.queryByTestId("captable-display-unavailable")).toBeNull());
 select("tab-basic");
 await waitFor(() => expect(screen.getByTestId("captable-denominator-view").getAttribute("data-view")).toBe("basic"));
}
async function bytes() {
 const out = [];
 for (const item of downloads) out.push({ filename: item.filename, text: await item.blob.text() });
 return out;
}
function transcript(label: string) {
 completeObservationFamily();
 const call = [...seam.calls].reverse().find(c => c.view === "basic");
 expect(call).toBeDefined();
 expect(call!.outcome).toBe("returned");
 const expected = seam.realRun!(...call!.args!);
 expect(call!.result).toEqual(expected);
 console.info("C1C executed synthetic engine transcript", JSON.stringify({ label, ...call },
  (_key, value) => typeof value === "bigint" ? value.toString() : value));
 return call!;
}
function completeObservationFamily() {
 expect(seam.calls.length, "nonempty real-engine observation family").toBeGreaterThan(0);
 for (const call of seam.calls) {
  expect(call.incomplete, "incomplete engine observation is not numerical evidence").toEqual([]);
  expect(call.args).toBeDefined();
 }
}
function chronologyWitness(label: string, asOf: string) {
 completeObservationFamily();
 const call = [...seam.calls].reverse().find(c => c.view === "basic");
 expect(call).toBeDefined();
 const original = rows.map(({ displayMoney: _proof, ...row }) => row);
 // RL2779 W-2 — the page's engine filter is the shared calendar-day predicate in
 // the viewer's zone: only a holding issued AFTER the as-of day is left out.
 expect(call!.args![0]).toEqual(original.filter(s => validCalendarDate(asOf) &&
  includedAsOf(s.issuedAt, asOf, viewerTimeZone()) !== "excluded"));
 // Direct comparison invokes the real engine, not a manufactured numeric oracle.
 let actual: unknown, failure: unknown, threw = false;
 try { actual = seam.realRun!(...call!.args!); } catch (error) { threw = true; failure = error; }
 if (call!.outcome === "threw") {
  expect(threw).toBe(true);
  expect(failure).toEqual(call!.error);
 } else {
  expect(threw).toBe(false); expect(actual).toEqual(call!.result);
 }
 const encode = (value: unknown) => JSON.stringify(value, (_key, v) => typeof v === "bigint" ? `${v}n` : v);
 const families = new Map<string, string>();
 for (const observed of seam.calls) {
  const key = encode(observed.args), value = encode({ outcome: observed.outcome,
   value: observed.outcome === "returned" ? observed.result : observed.error });
  if (families.has(key)) expect(value).toBe(families.get(key));
  else families.set(key, value);
 }
 console.info("C1C actual chronology engine witness", encode({ label, asOf, calls: seam.calls }));
}

describe("C1C mounted source display, actual engine and captured export bytes", () => {
 it.each(["arguments", "outcome", "insertion", "none"] as const)(
  "observer infrastructure preserves the actual return on %s capture failure", phase => {
   const receiver = {}, arg = {}, result = {}, records: ObservedCall[] = [];
   const original = vi.fn(function (this: unknown, received: unknown) {
    expect(this).toBe(receiver); expect(received).toBe(arg); return result;
   });
   let captures = 0;
   const capture = (value: unknown) => {
    captures++;
    if ((phase === "arguments" && captures === 1) || (phase === "outcome" && captures === 2)) throw new Error("observer only");
    return structuredClone(value);
   };
   expect(observation.invoke(original, receiver, [arg], records, capture, record => {
    if (phase === "insertion") throw new Error("insertion only"); records.push(record);
   })).toBe(result);
   expect(original).toHaveBeenCalledTimes(1); expect(records).toHaveLength(1);
   expect(records[0].outcome).toBe("returned");
   expect(records[0].incomplete).toEqual(phase === "none" ? [] : [phase]);
   seam.calls = records;
   if (phase === "none") completeObservationFamily();
   else expect(() => completeObservationFamily()).toThrow();
  });
 it.each([undefined, null, false, 0, "", { observerSentinel: true }])(
  "observer infrastructure preserves original thrown identity %# despite capture failure", thrown => {
   const records: ObservedCall[] = [], original = vi.fn(() => { throw thrown; });
   let caught: unknown, caughtPresent = false;
   try { observation.invoke(original, undefined, [], records, () => { throw new Error("capture only"); }); }
   catch (error) { caughtPresent = true; caught = error; }
   expect(caughtPresent).toBe(true); expect(caught).toBe(thrown);
   expect(original).toHaveBeenCalledTimes(1);
   expect(records).toHaveLength(1); expect(records[0].outcome).toBe("threw");
   expect(records[0].incomplete).toEqual(["arguments", "outcome"]);
  });
 it("refuses an empty observation family rather than certifying it", () => {
  expect(() => completeObservationFamily()).toThrow();
 });
 it("keeps engine inputs/results exact while table, CSV and TSV share the safe label and exact zero", async () => {
  render(page()); await loaded();
  const table = screen.getByTestId("table-captable");
  expect(table.textContent).toContain("Safe Screen"); expect(table.textContent).not.toContain("Inherited Engine Token");
  expect(table.textContent).toContain("CAD 0.00"); expect(table.textContent).toContain("Drag: No");
  expect(screen.getByTestId("captable-invested-total").textContent).toBe("Recorded investment: CAD 0.00");
  const call = transcript("basic known zero");
  expect(call.input).toEqual(rows.map(({ displayMoney: _p, ...r }) => r));
  expect(JSON.stringify(call.input)).not.toContain("displayMoney");
  fireEvent.click(screen.getByTestId("button-export-csv")); fireEvent.click(screen.getByTestId("button-export-xlsx"));
  expect(downloads).toHaveLength(2);
  const files = await bytes();
  expect(files[0].filename).toMatch(/-basic-\d{4}-\d{2}-\d{2}\.csv$/);
  expect(files[1].filename).toMatch(/-basic-\d{4}-\d{2}-\d{2}\.xls$/);
  for (const f of files) {
   expect(f.text).toContain('"Safe Screen"'); expect(f.text).toContain('"CAD 0.00"');
   expect(f.text).not.toContain("Inherited Engine Token"); expect(f.text).not.toContain("private-source-principal");
   expect(f.text).toContain('"\'=PRIVATE-CERT,""quoted""\tend"');
   expect(f.text).toContain("Ownership % (Basic view"); expect(f.text).toContain('"No"');
   expect(f.text).toContain(STORED_VALUE_BASIS);
  }
  expect(files[0].text).toContain('"\'=PRIVATE-LETTER\nnext"');
  expect(files[0].text.split("\n")[1].split(",")).toHaveLength(18);
  expect(files[1].text.split("\n")[1].split("\t")).toHaveLength(15);
  const basis = screen.getByTestId("captable-stored-money-basis");
  expect(basis.textContent).toBe(STORED_VALUE_BASIS);
  expect(basis.closest(".print\\:hidden")).toBeNull();
  expect(screen.getByTestId("captable-print-attribution").textContent).toContain("Basic view");
 });
 /* RL2779 W-2 — association is no longer Basic-only: the FD row the engine built
    from security s1 names s1, and every same-source check agrees, so it is
    certified exactly as in Basic. The inherited intelligence/chart/action tokens
    are still untouched, and the raw engine identity still never reaches the table. */
 it("certifies FD rows by source id without removing the inherited engine intelligence, chart or action tokens", async () => {
  render(page()); await loaded(); select("tab-fd");
  await waitFor(() => expect(screen.getByTestId("table-captable").textContent).toContain("Safe Screen"));
  const table = screen.getByTestId("table-captable");
  expect(table.textContent).not.toContain(PRIVATE_HOLDER);
  expect(table.textContent).not.toMatch(/Inherited Engine Token/);
  const intelligence = screen.getByTestId("card-member-value-intelligence");
  expect(intelligence.textContent).toContain("Inherited Engine Token");
  const links = Array.from(intelligence.querySelectorAll("a")).map(a => a.getAttribute("href"));
  expect(links).toContain("/founder/messages?to=Inherited%20Engine%20Token");
  expect(links).toContain("/founder/network-posts?compose=1&audience=Inherited%20Engine%20Token");
  expect(screen.getByTestId("bar-ownership").innerHTML).toContain("Inherited Engine Token");
  fireEvent.click(screen.getByTestId("button-export-csv"));
  const [file] = await bytes();
  expect(file.text).toContain('"Safe Screen"');
  expect(file.text).not.toMatch(/private-source-principal|Inherited Engine Token/);
  fireEvent.click(screen.getByTestId("button-bulk-message"));
  fireEvent.change(screen.getByTestId("textarea-bulk-body"), { target: { value: " synthetic message " } });
  fireEvent.click(screen.getByTestId("button-send-bulk"));
  expect(seam.toast).toHaveBeenCalledWith(expect.objectContaining({ title: "No company selected" }));
  expect(seam.api.mock.calls.filter(c => c[0] === "POST")).toEqual([]);
 });
 it("retains exact broadcast payload for an explicitly labeled pre-existing action DTO seam", async () => {
  seam.actionDto = true;
  render(page()); await loaded();
  fireEvent.click(screen.getByTestId("button-bulk-message"));
  fireEvent.change(screen.getByTestId("input-bulk-subject"), { target: { value: "not a new payload field" } });
  fireEvent.change(screen.getByTestId("textarea-bulk-body"), { target: { value: " exact body " } });
  fireEvent.click(screen.getByTestId("button-send-bulk"));
  await waitFor(() => expect(seam.api).toHaveBeenCalledWith("POST", "/api/founder/investor-crm/broadcast", {
   companyId: "co_c1c_a", message: "exact body", recipientIds: ["existing-action-principal"],
  }));
  expect(seam.api.mock.calls.find(c => c[0] === "POST")![2]).not.toHaveProperty("subject");
 });
 /* RL2779 W-2 — two same-name holdings used to be refused because a name match
    could not tell them apart. Each engine row now names its own security, so each
    is matched to ITS record — the second certificate appears on the second row
    only — and the engine aggregation is still unchanged (transcript). */
 it("tells same-name holdings apart by source id without changing actual engine aggregation", async () => {
  rows.push(security("s2", { certificateNumber: "SECOND-PRIVATE-CERT" }));
  render(page()); await loaded(); transcript("same-name sources, matched by id");
  const table = screen.getByTestId("table-captable");
  expect(table.textContent).not.toContain(PRIVATE_HOLDER);
  const certs = Array.from(table.querySelectorAll("tbody tr")).map(tr => tr.textContent ?? "")
   .filter(t => t.includes("SECOND-PRIVATE-CERT"));
  expect(certs).toHaveLength(1);
  fireEvent.click(screen.getByTestId("button-export-xlsx"));
  expect((await bytes())[0].text).toContain("SECOND-PRIVATE-CERT");
 });
 it("does not turn a former masked privacy row into raw engine identity on the owned table", async () => {
  rows[0].displayMoney.sourceTerms.privacyLabel = "unproved";
  render(page()); await loaded();
  expect(screen.getByTestId("table-captable").textContent).toContain(PRIVATE_HOLDER);
  expect(screen.getByTestId("table-captable").textContent).not.toContain("Inherited Engine Token");
 });
 it("shows mixed and partial source totals without borrowing the company default denomination", async () => {
  rows.push(security("s2", { holderName: "Second", displayMoney: {
   ...security("s2").displayMoney, amount: recordedMinor("500", "EUR", 2),
  } }));
  render(page()); await loaded();
  expect(screen.getByTestId("captable-invested-total").textContent).toContain("CAD 0.00");
  expect(screen.getByTestId("captable-invested-total").textContent).toContain("EUR 5.00");
  expect(screen.getByTestId("captable-invested-total").textContent).not.toContain("USD");
  rows = rows.map((r, i) => i ? { ...r, displayMoney: { ...r.displayMoney, amount: { state: "unrecorded" } } } : r);
  await seam.qc!.invalidateQueries({ queryKey: ["/api/companies", seam.company, "securities"] });
  await waitFor(() => expect(screen.getByTestId("captable-invested-total").textContent).toContain("known currency buckets are partial"));
 });
 it("keeps warrant card/dialog labels equal and preview/confirm payloads and disabled behavior intact", async () => {
  rows.push(security("w1", { instrument: "warrant", holderName: "Warrant private name",
   roundId: "r-warrant", investorId: "u-warrant", shares: 2, fmv: 7, strike: 3 }));
  rows[1].displayMoney.sourceTerms.privacyLabel = "unproved";
  render(page()); await loaded();
  expect(screen.getByTestId("card-warrants").textContent).toContain(PRIVATE_HOLDER);
  fireEvent.click(screen.getByTestId("warrant-exercise-open-w1"));
  const dialog = screen.getByRole("dialog");
  expect(within(dialog).getByRole("heading").textContent).toBe(`Exercise warrant — ${PRIVATE_HOLDER}`);
  fireEvent.change(screen.getByTestId("warrant-exercise-qty"), { target: { value: "0" } });
  expect((screen.getByTestId("warrant-exercise-preview-btn") as HTMLButtonElement).disabled).toBe(true);
  fireEvent.change(screen.getByTestId("warrant-exercise-qty"), { target: { value: "2" } });
  fireEvent.click(screen.getByTestId("warrant-exercise-preview-btn"));
  await waitFor(() => expect(screen.getByTestId("warrant-exercise-preview")).toBeTruthy());
  expect(within(screen.getByTestId("warrant-exercise-preview")).getAllByText(PREVIEW_MONEY_UNPROVED)).toHaveLength(3);
  expect(screen.getByTestId("warrant-exercise-preview").textContent).not.toMatch(/999999|888888|777777/);
  expect(seam.api).toHaveBeenCalledWith("POST", "/api/companies/co_c1c_a/warrants/exercise", {
   roundId: "r-warrant", investorId: "u-warrant", quantity: "2", mode: "cash", fmv: "7", preview: true,
  });
  fireEvent.click(screen.getByTestId("warrant-exercise-confirm-btn"));
  await waitFor(() => expect(seam.api).toHaveBeenCalledWith("POST", "/api/companies/co_c1c_a/warrants/exercise", {
   roundId: "r-warrant", investorId: "u-warrant", quantity: "2", mode: "cash", fmv: "7",
  }));
 });
 it("retains the convertible card and makes each recorded or refused contractual field explicit", async () => {
  const note = security("safe1", {
   instrument: "safe", holderName: "Private SAFE token", shares: 0, investmentAmount: 10,
   cap: 1000, discount: 0.2, safeCapType: "post_money_cap", interestRate: 7,
   accruedInterest: 0, maturityMonths: 12, maturityDate: "2026-01-01",
  });
  note.displayMoney = { ...note.displayMoney,
   amount: recordedMinor("1000", "CAD", 2), accruedInterest: recordedMinor("0", "CAD", 2),
   valuationCap: recordedMinor("100000", "CAD", 2),
   sourceTerms: { ...note.displayMoney.sourceTerms, discountPercent: "recorded",
    interestAprPercent: "recorded", maturityMonths: "recorded", maturityDate: "recorded", safeCapType: "recorded" },
  };
  // DTO-consumer positive only: server tests separately prove supported writer units.
  rows.push(note);
  render(page()); await loaded();
  const card = screen.getByTestId("card-convertibles");
  for (const value of ["CAD 10.00", "CAD 0.00", "CAD 1000.00", "0.2%", "7% APR", "2026-01-01"])
   expect(card.textContent).toContain(value);
  expect(card.closest(".print\\:hidden")).toBeNull();
  const before = transcript("convertible contractual consumer positive");
  rows = rows.map(r => r.id !== "safe1" ? r : { ...r, displayMoney: {
   ...r.displayMoney, accruedInterest: { state: "unrecorded" }, valuationCap: { state: "unproved" },
   sourceTerms: { ...r.displayMoney.sourceTerms, discountPercent: "unproved",
    interestAprPercent: "unrecorded", maturityDate: "unproved", maturityMonths: "unrecorded" },
  } });
  await seam.qc!.invalidateQueries({ queryKey: ["/api/companies", seam.company, "securities"] });
  await waitFor(() => expect(within(screen.getByTestId("card-convertibles")).getByText("APR").parentElement?.textContent)
   .toBe("APRNot on record"));
  expect(screen.getByTestId("card-convertibles").textContent).toContain("Amount not verified");
  const after = transcript("convertible display proof refusal only");
  expect(after.input).toEqual(before.input); expect(after.result).toEqual(before.result);
 });
 it("shows one source option status, then refuses competing sources without dropping the card", async () => {
  const pool = security("pool1", { instrument: "option", holderName: "Option Pool", holderType: "pool", shares: 0,
   optionStatus: { granted: 0, available: 0, exercised: 0, cancelled: 0 } });
  pool.displayMoney.sourceTerms.optionStatus = "recorded";
  rows.push(pool);
  render(page()); await loaded();
  expect(screen.getByTestId("card-pool-breakdown").textContent).toContain("Total reserved");
  expect(screen.getByTestId("card-pool-breakdown").textContent).not.toContain(DETAIL_UNPROVED);
  rows.push({ ...pool, id: "pool2", displayMoney: { ...pool.displayMoney,
   source: { ...pool.displayMoney.source, securityId: "pool2" } } });
  await seam.qc!.invalidateQueries({ queryKey: ["/api/companies", seam.company, "securities"] });
  await waitFor(() => expect(screen.getByTestId("card-pool-breakdown").textContent).toContain(DETAIL_UNPROVED));
  transcript("competing option source refusal");
 });
 it("keeps legacy cache untrusted, rejects missing proof headers and prevents both file sinks", async () => {
  seam.qc!.setQueryData(["/api/companies", seam.company, "securities"], rows);
  seam.api.mockImplementation(async (_m, url) => response(url.includes("securities") ? rows : {}, false));
  render(page());
  await waitFor(() => expect(seam.qc!.getQueryState(["/api/companies", seam.company, "securities", "display-truth", 1])?.status).toBe("error"));
  const refusal = screen.getByTestId("captable-display-unavailable");
  expect(refusal.textContent).toBe(DISPLAY_UNAVAILABLE); expect(refusal.closest(".print\\:hidden")).toBeNull();
  fireEvent.click(screen.getByTestId("button-export-csv")); fireEvent.click(screen.getByTestId("button-export-xlsx"));
  expect(downloads).toEqual([]); expect(seam.calls).toEqual([]);
 });
 it("does not reuse A's completed envelope on an A → B → A visit with delayed responses", async () => {
  const mounted = render(page()); await loaded();
  const delayed: { company: string; resolve: (r: Response) => void }[] = [];
  seam.api.mockImplementation((_m, url: string) => url.includes("securities?") ?
   new Promise<Response>(resolve => delayed.push({ company: url.split("/")[3], resolve })) :
   Promise.resolve(response({ attributedPartner: null })));
  seam.company = "co_c1c_b"; mounted.rerender(page());
  await waitFor(() => expect(delayed.some(d => d.company === "co_c1c_b")).toBe(true));
  seam.company = "co_c1c_a"; mounted.rerender(page());
  await waitFor(() => expect(delayed.some(d => d.company === "co_c1c_a")).toBe(true));
  expect(screen.getByTestId("captable-display-unavailable").textContent).toBe(DISPLAY_UNAVAILABLE);
  fireEvent.click(screen.getByTestId("button-export-csv")); expect(downloads).toEqual([]);
  delayed.find(d => d.company === "co_c1c_b")!.resolve(response([security("foreign", { companyId: "co_c1c_b" })]));
  expect(screen.getByTestId("captable-display-unavailable")).toBeTruthy();
  delayed.find(d => d.company === "co_c1c_a")!.resolve(response(rows));
  await loaded();
  fireEvent.click(screen.getByTestId("button-export-csv")); expect(downloads).toHaveLength(1);
  expect((await bytes())[0].text).not.toContain("foreign");
 });
 it("withholds details on invalid or missing source dates while preserving inherited engine selection", async () => {
  rows[0].issuedAt = null;
  render(page()); await loaded();
  const call = transcript("missing source date");
  expect((call.input as any[])[0].issuedAt).toBeNull();
  // RL2779 W-2 — one compact "Not verified" per cell; the reason is in its tooltip.
  const table = screen.getByTestId("table-captable");
  expect(table.textContent).toContain("Not verified");
  expect(table.querySelector("[data-not-verified='1']")?.getAttribute("aria-label")).toMatch(/^Not verified\. /);
  expect(table.textContent).not.toContain("PRIVATE-CERT");
 });
 it.each(["2025-02-30", "not-a-date", null, undefined, 42, {}])(
  "date uncertainty reaches all owned totals and absence cards without changing engine selection %#", async issuedAt => {
    const uncertain = security("uncertain", { holderName: "Uncertain Source", issuedAt: issuedAt as never,
     investmentAmount: 9876543.21 });
    uncertain.displayMoney.amount = recordedMinor("987654321", "CAD", 2);
    rows.push(uncertain);
    render(page()); await loaded();
    fireEvent.change(screen.getByTestId("input-asof"), { target: { value: "2026-01-01" } });
    /* RL2779 W-2 — a non-string date (42, {}) used to vanish from the page by a
       string-comparison accident. No source is dropped any more, so the actual
       engine sees it and refuses the view — exactly like the array-valued case
       below — and every export stays blocked. */
    if (issuedAt !== null && typeof issuedAt !== "string" && issuedAt !== undefined) {
     await waitFor(() => expect(screen.getByTestId("captable-view-refusal").textContent)
      .toContain("could not be calculated"));
     expect(screen.queryByTestId("table-captable")).toBeNull();
     for (const id of ["button-export-csv", "button-export-xlsx", "button-export-pdf", "button-print"])
      fireEvent.click(screen.getByTestId(id));
     expect(downloads).toHaveLength(0);
     chronologyWitness(`source date ${JSON.stringify(issuedAt)}`, "2026-01-01");
     return;
    }
    await waitFor(() => expect(screen.getByTestId("captable-invested-total").textContent)
     .toContain(AS_OF_ELIGIBILITY_UNVERIFIED));
    for (const id of ["captable-invested-total", "captable-invested-unknown-statement",
     "card-pool-breakdown", "card-convertibles", "card-warrants"]) {
     const text = screen.getByTestId(id).textContent ?? "";
     expect(text).toContain(AS_OF_ELIGIBILITY_UNVERIFIED);
     expect(text).not.toMatch(/No holdings recorded|None outstanding\.|No option pool reserved\./);
    }
    const total = screen.getByTestId("captable-invested-total").textContent ?? "";
    expect(total).toContain("CAD 0.00"); expect(total).not.toContain("9876543.21");
    const group = screen.getByTestId("group-investor");
    expect(group.textContent).toContain(AS_OF_ELIGIBILITY_UNVERIFIED);
    expect(group.textContent).not.toContain("9876543.21");
    fireEvent.click(screen.getByTestId("button-toggle-grouping"));
    const footer = screen.getByTestId("table-captable").querySelector("tbody > tr:last-child")!;
    expect(footer.textContent).toContain(AS_OF_ELIGIBILITY_UNVERIFIED);
    expect(footer.textContent).not.toContain("9876543.21");
    chronologyWitness(`source date ${JSON.stringify(issuedAt)}`, "2026-01-01");
  });
 it("refuses an impossible array-valued source date and blocks every export instead of drawing another view", async () => {
  const malformed = security("array-date", { holderName: "Malformed Source", issuedAt: [] as never,
   investmentAmount: 9876543.21 });
  rows.push(malformed);
  render(page()); await loaded();
  fireEvent.change(screen.getByTestId("input-asof"), { target: { value: "2026-01-01" } });
  await waitFor(() => expect(screen.getByTestId("captable-view-refusal").textContent)
   .toContain("could not be calculated"));
  expect(screen.queryByTestId("table-captable")).toBeNull();
  for (const id of ["button-export-csv", "button-export-xlsx", "button-export-pdf", "button-print"]) {
   fireEvent.click(screen.getByTestId(id));
  }
  expect(downloads).toHaveLength(0);
 });
 it.each([false, true])("invalid selected as-of refuses even an empty population (%s), without dated buckets", async empty => {
  if (empty) rows = [];
  render(page()); await loaded();
  fireEvent.change(screen.getByTestId("input-asof"), { target: { value: "" } });
  await waitFor(() => expect(screen.getByTestId("captable-invested-total").textContent)
   .toBe(`Recorded investment: ${AS_OF_ELIGIBILITY_UNVERIFIED}`));
  for (const id of ["card-pool-breakdown", "card-convertibles", "card-warrants"])
   expect(screen.getByTestId(id).textContent).toContain(AS_OF_ELIGIBILITY_UNVERIFIED);
  expect(screen.getByTestId("captable-invested-unknown-statement").textContent)
   .toBe(AS_OF_ELIGIBILITY_UNVERIFIED);
  const emptyState = screen.getByTestId("captable-empty-state");
  expect(emptyState.textContent).toContain(AS_OF_ELIGIBILITY_UNVERIFIED);
  expect(emptyState.textContent).not.toContain("No securities recorded yet.");
  fireEvent.click(screen.getByTestId("button-toggle-grouping"));
  expect(screen.getByTestId("captable-flat-total-empty-note").textContent)
   .toBe(AS_OF_ELIGIBILITY_UNVERIFIED);
  expect(screen.getByTestId("table-captable").querySelector("tbody > tr:last-child")?.textContent)
   .toContain(AS_OF_ELIGIBILITY_UNVERIFIED);
  chronologyWitness(empty ? "invalid as-of empty" : "invalid as-of nonempty", "");
 });
 it.each(["empty", "future", "past"])("keeps the genuine %s chronological positive distinct from uncertainty", async kind => {
  rows = kind === "empty" ? [] : [security("s1", { issuedAt: kind === "future" ? "2099-01-01" : "2025-01-01" })];
  render(page()); await loaded();
  fireEvent.change(screen.getByTestId("input-asof"), { target: { value: "2026-01-01" } });
  await waitFor(() => expect(screen.getByTestId("captable-invested-total").textContent)
   .toBe(kind === "past" ? "Recorded investment: CAD 0.00" : "Recorded investment: No holdings recorded in this view"));
  expect(screen.getByTestId("card-pool-breakdown").textContent).toContain("No option pool reserved.");
  for (const id of ["card-convertibles", "card-warrants"])
   expect(screen.getByTestId(id).textContent).toContain("None outstanding.");
  if (kind !== "past") {
   expect(screen.getByTestId("captable-empty-state").textContent).toContain("No securities recorded yet.");
   fireEvent.click(screen.getByTestId("button-toggle-grouping"));
   expect(screen.getByTestId("captable-flat-total-empty-note").textContent)
    .toBe("no securities recorded on this view — there is nothing to total, and this is not a 0% ownership figure");
  }
  chronologyWitness(`genuine ${kind}`, "2026-01-01");
 });
 it("keeps proved pool counts and SAFE principal beside an explicitly incomplete card aggregate", async () => {
  const option = security("pool", { instrument: "option", holderType: "pool", holderName: "Pool",
   optionStatus: { granted: 2, available: 3, exercised: 0, cancelled: 0 } });
  option.displayMoney.sourceTerms.optionStatus = "recorded";
  const safe = security("safe", { instrument: "safe", holderName: "SAFE source", investmentAmount: 5 });
  safe.displayMoney.amount = recordedMinor("500", "CAD", 2);
  safe.displayMoney.accruedInterest = recordedMinor("0", "CAD", 2);
  rows.push(option, safe, security("excluded", { issuedAt: "not-a-date" }));
  render(page()); await loaded();
  const pool = screen.getByTestId("card-pool-breakdown");
  for (const [label, value] of [["Granted (outstanding)", "2"], ["Available (unallocated)", "3"],
   ["Exercised", "0"], ["Cancelled / forfeited", "0"], ["Total reserved", AS_OF_ELIGIBILITY_UNVERIFIED]])
   expect(within(pool).getByText(label).parentElement?.textContent).toBe(`${label}${value}`);
  const convertibles = screen.getByTestId("card-convertibles");
  expect(convertibles.textContent).toContain("CAD 5.00");
  expect(convertibles.textContent).toContain(AS_OF_ELIGIBILITY_UNVERIFIED);
  expect(convertibles.textContent).not.toContain("None outstanding.");
  chronologyWitness("individual facts with incomplete card inventory", (screen.getByTestId("input-asof") as HTMLInputElement).value);
 });
 it.each([
  ["none", false], ["none", true], ["unproved", false], ["unproved", true],
  ["competing", false], ["competing", true],
 ] as const)("preserves exact pool refusal/warning occurrences for %s with unknown chronology=%s", async (kind, unknownDate) => {
  if (kind !== "none") {
   const option = security("pool1", { instrument: "option", holderType: "pool", shares: 0,
    optionStatus: { granted: 0, available: 0, exercised: 0, cancelled: 0 } });
   option.displayMoney.sourceTerms.optionStatus = kind === "unproved" ? "unproved" : "recorded";
   rows.push(option);
   if (kind === "competing") {
    const other = security("pool2", { instrument: "option", holderType: "pool", shares: 0,
     optionStatus: { granted: 0, available: 0, exercised: 0, cancelled: 0 } });
    other.displayMoney.sourceTerms.optionStatus = "recorded"; rows.push(other);
   }
  }
  if (unknownDate) rows.push(security("unknown-date-neighbor", { issuedAt: "not-a-date" }));
  render(page()); await loaded();
  fireEvent.change(screen.getByTestId("input-asof"), { target: { value: "2026-01-01" } });
  const card = screen.getByTestId("card-pool-breakdown");
  await waitFor(() => expect(within(card).queryAllByText(AS_OF_ELIGIBILITY_UNVERIFIED, { exact: true }))
   .toHaveLength(unknownDate ? 1 : 0));
  expect(within(card).queryAllByText(DETAIL_UNPROVED, { exact: true })).toHaveLength(kind === "none" ? 0 : 1);
  expect(within(card).queryAllByText("No option pool reserved.", { exact: true }))
   .toHaveLength(kind === "none" && !unknownDate ? 1 : 0);
  expect(within(card).queryByText("Total reserved", { exact: true })).toBeNull();
  chronologyWitness(`pool ${kind}/${unknownDate}`, "2026-01-01");
 });
 it.each([false, true])("retains warrant actions under global uncertainty; warrant date itself unknown=%s", async ownDateUnknown => {
  rows.push(security("w1", { instrument: "warrant", holderName: "Warrant",
   issuedAt: ownDateUnknown ? null : "2025-01-01", roundId: "r-warrant", investorId: "u-warrant",
   shares: 2, fmv: 7, strike: 3 }));
  // RL2779 W-2 — an unreadable date no longer drops a holding by a string
  // comparison accident: "not-a-date" stays on the table (its facts withdrawn).
  rows.push(security("excluded", { instrument: "warrant", issuedAt: "not-a-date",
   roundId: "r-excluded", investorId: "u-excluded" }));
  render(page()); await loaded();
  const card = screen.getByTestId("card-warrants");
  expect(card.textContent).toContain(AS_OF_ELIGIBILITY_UNVERIFIED);
  expect(screen.queryByTestId("warrant-exercise-open-excluded")).not.toBeNull();
  fireEvent.click(screen.getByTestId("warrant-exercise-open-w1"));
  fireEvent.change(screen.getByTestId("warrant-exercise-qty"), { target: { value: "0" } });
  expect((screen.getByTestId("warrant-exercise-preview-btn") as HTMLButtonElement).disabled).toBe(true);
  fireEvent.change(screen.getByTestId("warrant-exercise-qty"), { target: { value: "2" } });
  fireEvent.click(screen.getByTestId("warrant-exercise-preview-btn"));
  await waitFor(() => expect(seam.api).toHaveBeenCalledWith("POST", "/api/companies/co_c1c_a/warrants/exercise", {
   roundId: "r-warrant", investorId: "u-warrant", quantity: "2", mode: "cash", fmv: "7", preview: true,
  }));
  await waitFor(() => expect(screen.getByTestId("warrant-exercise-preview")).toBeTruthy());
  fireEvent.click(screen.getByTestId("warrant-exercise-confirm-btn"));
  await waitFor(() => expect(seam.api).toHaveBeenCalledWith("POST", "/api/companies/co_c1c_a/warrants/exercise", {
   roundId: "r-warrant", investorId: "u-warrant", quantity: "2", mode: "cash", fmv: "7",
  }));
  chronologyWitness("uncertain chronology preserves inherited exercise payload", (screen.getByTestId("input-asof") as HTMLInputElement).value);
 });
});

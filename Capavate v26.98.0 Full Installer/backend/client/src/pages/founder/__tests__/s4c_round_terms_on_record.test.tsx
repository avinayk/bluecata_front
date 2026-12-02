/**
 * S4c · mounted founder round list and edit dialog — C01–C08.
 *
 * This suite mounts the real Rounds component. Only network responses, the
 * authenticated active-company hook and router navigation are substituted;
 * neither the form nor its amount parser is mocked.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { TooltipProvider } from "@/components/ui/tooltip";
import { RoleProvider } from "@/lib/role";
import { getQueryFn } from "@/lib/queryClient";
import Rounds from "../Rounds";
import { roundMoneyOnRecord } from "../../../../../server/lib/roundRaisedTotals";

const COMPANY_ID = "co_s4c_fictional";
const ROUND_ID = "rnd_s4c_fictional";
const MONEY_KEYS = ["minTicket", "preMoney", "postMoney", "pricePerShare"] as const;
type MoneyKey = (typeof MONEY_KEYS)[number];
const TEST_IDS: Record<MoneyKey, string> = {
  minTicket: "input-min-ticket",
  preMoney: "input-pre-money",
  postMoney: "input-post-money",
  pricePerShare: "input-pps",
};
const BOOK_UNAVAILABLE = {
  determined: false,
  refusal: "no_rows_on_record",
  statement: "No money is recorded in this round's subscription book.",
};
const toastSpy = vi.hoisted(() => vi.fn());
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: toastSpy }) }));

vi.mock("@/lib/useActiveCompany", () => ({
  useActiveCompanyId: () => COMPANY_ID,
  useActiveCompany: () => ({
    isLoading: false,
    data: { company: { id: COMPANY_ID, companyName: "Fictional Testing Co", billing: { plan: "founder_pro" } } },
  }),
}));
vi.mock("wouter", async () => {
  const actual = await vi.importActual<Record<string, unknown>>("wouter");
  return {
    ...actual,
    useLocation: () => ["/founder/rounds", vi.fn()],
    // Keep the real Link so the test does not replace real navigation with spans.
  };
});

function fixture(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: ROUND_ID,
    companyId: COMPANY_ID,
    company: "Fictional Testing Co",
    name: "Synthetic Seed",
    type: "seed",
    instrument: "preferred",
    state: "active",
    archivedAt: null,
    currency: "USD",
    targetAmount: 600_000,
    raisedAmount: 0,
    preMoney: 2_000_000,
    postMoney: 2_700_000, // purposely NOT pre + target
    pricePerShare: 0.125,
    minTicket: 10_000,
    closeDate: "2027-12-31",
    termsSummary: "Recorded terms, not a calculation.",
    notes: "Original narrative",
    optionPoolPostPercent: null,
    createdAt: "2026-09-01T00:00:00.000Z",
    moneyOnRecord: BOOK_UNAVAILABLE,
    ...overrides,
  };
}

let stored: Record<string, unknown>;
let patchBodies: Record<string, unknown>[];
let patchStatus: 200 | 400;
let patchOutcome: { savedFields: string[]; removedFields: string[]; notStoredFields: string[] } | null;
let securities: unknown[];

function response(status: number, body: unknown): Response {
  const text = JSON.stringify(body);
  return {
    ok: status >= 200 && status < 300,
    status,
    statusText: String(status),
    text: async () => text,
    json: async () => JSON.parse(text),
    clone: () => response(status, body),
  } as unknown as Response;
}

function installNetwork() {
  vi.stubGlobal("fetch", vi.fn(async (url: unknown, init?: RequestInit) => {
    const path = String(url);
    const method = String(init?.method ?? "GET").toUpperCase();
    if (method === "GET" && path.startsWith(`/api/rounds?companyId=${COMPANY_ID}`)) {
      return response(200, [stored]);
    }
    if (method === "PATCH" && path.includes(`/api/rounds/${ROUND_ID}/terms`)) {
      const submitted = JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>;
      patchBodies.push(submitted);
      if (patchStatus === 400) {
        return response(400, { error: "invalid_minTicket", message: "Minimum ticket was not accepted." });
      }
      // An HTTP fixture, not a replacement implementation: return the route's
      // actual {ok,round,savedFields,removedFields,notStoredFields} envelope.
      const beforePatch = stored;
      stored = { ...stored, ...submitted };
      // An HTTP dropped-field fixture returns the old canonical value.
      for (const key of patchOutcome?.notStoredFields ?? []) {
        if (Object.prototype.hasOwnProperty.call(submitted, key)) {
          stored[key] = beforePatch[key];
        }
      }
      return response(200, {
        ok: true,
        round: stored,
        ...(patchOutcome ?? {
          savedFields: Object.keys(submitted),
          removedFields: [],
          notStoredFields: [],
        }),
      });
    }
    if (path.includes("/securities")) return response(200, securities);
    if (path.includes("/api/auth/me")) return response(200, { id: "u_s4c_founder", role: "founder", displayName: "Founder" });
    if (path.includes("/crm/contacts") || path.includes("investor-crm")) return response(200, []);
    return response(200, {});
  }));
}

function mount(round: Record<string, unknown> = fixture()) {
  stored = round;
  const qc = new QueryClient({
    defaultOptions: {
      queries: { queryFn: getQueryFn({ on401: "throw" }), retry: false, refetchOnWindowFocus: false },
      mutations: { retry: false },
    },
  });
  return render(
    <QueryClientProvider client={qc}>
      <RoleProvider>
        <TooltipProvider>
          <Rounds />
        </TooltipProvider>
      </RoleProvider>
    </QueryClientProvider>,
  );
}

async function edit() {
  fireEvent.click(await screen.findByTestId(`button-edit-${ROUND_ID}`));
  return screen.findByTestId("dialog-edit-terms");
}

function input(key: MoneyKey): HTMLInputElement {
  return screen.getByTestId(TEST_IDS[key]) as HTMLInputElement;
}

function sendSave() {
  fireEvent.click(screen.getByTestId("button-save-terms"));
}

function assertNoMoneyKeys(body: Record<string, unknown>) {
  for (const key of MONEY_KEYS) expect(body).not.toHaveProperty(key);
}

beforeEach(() => {
  stored = fixture();
  patchBodies = [];
  patchStatus = 200;
  patchOutcome = null;
  securities = [];
  toastSpy.mockReset();
  installNetwork();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("S4c C01–C03 · displayed money is the recorded term, not an invented number", () => {
  it("keeps the long edit dialog viewport-bounded and scrollable without removing its fields or Save", async () => {
    mount(fixture());
    const dialog = await edit();
    expect(dialog.classList.contains("max-w-2xl")).toBe(true);
    expect(dialog.classList.contains("max-h-[85vh]")).toBe(true);
    expect(dialog.classList.contains("overflow-y-auto")).toBe(true);
    for (const id of [...Object.values(TEST_IDS), "input-target", "button-save-terms"]) {
      expect(dialog.contains(screen.getByTestId(id))).toBe(true);
    }
    // Class/structure proof only; ordinary pointer reachability requires the compiled browser.
    expect(patchBodies).toHaveLength(0);
  });

  it.each([
    ["USD", /USD|\$/, /USD|\$/],
    ["CAD", /CAD|CA\$/, /CAD|CA\$/],
    ["JPY", /JPY|¥/, /JPY|¥/],
  ] as const)("C01: priced %s preserves stored post-money and round currency", async (currency, symbol, targetSymbol) => {
    mount(fixture({ currency }));
    const post = await screen.findByTestId(`post-money-${ROUND_ID}`);
    expect(post.textContent).toMatch(/2[,.]7/);
    expect(post.textContent).not.toMatch(/2[,.]6/);
    expect(post.textContent).toMatch(symbol);
    const card = screen.getByTestId(`card-round-${ROUND_ID}`);
    const target = screen.getByTestId(`round-money-not-recorded-${ROUND_ID}`);
    expect(target.textContent).toMatch(targetSymbol);
    await edit();
    expect(input("pricePerShare").value).toContain("0.125");
    expect(screen.getByTestId("input-target")).toBeTruthy();
    expect(screen.getByTestId("input-min-ticket")).toBeTruthy();
    expect(screen.getByTestId("input-pre-money")).toBeTruthy();
    expect(screen.getByTestId("input-post-money")).toBeTruthy();
    expect(screen.getByTestId("input-pps")).toBeTruthy();
    const dialog = screen.getByTestId("dialog-edit-terms");
    if (currency !== "USD") expect(dialog.textContent).not.toContain("Min ticket (USD)");
  }, 90000);

  it("C02: four null terms are blank/not on record; four genuine zeros are visible zero", async () => {
    const mounted = mount(fixture({
      currency: null, preMoney: null, postMoney: null, pricePerShare: null, minTicket: null,
    }));
    const card = await screen.findByTestId(`card-round-${ROUND_ID}`);
    expect(screen.getByTestId(`post-money-${ROUND_ID}`).textContent).toMatch(/Not on record/i);
    expect(card.textContent).not.toMatch(/\$0\b|\$undefined|\$NaN/);
    expect(card.textContent).toMatch(/Pre-money.*Not on record.*Post-money.*Not on record.*Price\/share.*Not on record/s);
    expect(card.textContent).toMatch(/Min ticket.*Not on record/s);
    await edit();
    for (const key of MONEY_KEYS) expect(input(key).value).toBe("");
    expect(screen.getByTestId("dialog-edit-terms").textContent).toContain("Min ticket (currency not on record)");
    mounted.unmount();

    mount(fixture({
      preMoney: 0, postMoney: 0, pricePerShare: 0, minTicket: 0,
    }));
    await screen.findByTestId(`card-round-${ROUND_ID}`);
    expect(screen.getByTestId(`post-money-${ROUND_ID}`).textContent).toMatch(/0/);
    expect(screen.getByTestId(`post-money-${ROUND_ID}`).textContent).not.toMatch(/Not on record/i);
    await edit();
    for (const key of MONEY_KEYS) expect(input(key).value).toBe("0");
  }, 90000);

  it("C03: post-money SAFE null is not computed from its CAD target or patched as priced terms", async () => {
    mount(fixture({
      name: "Synthetic post-money SAFE",
      instrument: "safe_post",
      currency: "CAD",
      targetAmount: 250_000,
      preMoney: null,
      postMoney: null,
      pricePerShare: null,
      minTicket: null,
      valuationCap: null,
      discount: null,
    }));
    const card = await screen.findByTestId(`card-round-${ROUND_ID}`);
    expect(screen.getByTestId(`post-money-${ROUND_ID}`).textContent).toMatch(/Not on record/i);
    expect(card.textContent).not.toMatch(/Post-money.*(?:250[,.]?000|250K|0)/s);
    await edit();
    expect(screen.getByTestId("dialog-edit-terms").textContent).toMatch(/fundraising goal.*not a limit/is);
    for (const key of ["input-pre-money", "input-post-money", "input-pps"]) {
      expect(screen.queryByTestId(key)).toBeNull();
    }
    expect(screen.getByTestId("input-valuation-cap")).toBeTruthy();
    fireEvent.change(screen.getByTestId("input-round-name"), { target: { value: "Renamed SAFE" } });
    sendSave();
    await waitFor(() => expect(patchBodies).toHaveLength(1));
    assertNoMoneyKeys(patchBodies[0]);
    expect(patchBodies[0]).toHaveProperty("name", "Renamed SAFE");
  }, 90000);

  it("C01: a sub-cent PPS is displayed with all four recorded fractional digits", async () => {
    mount(fixture({ currency: "CAD", pricePerShare: 0.0045 }));
    const card = await screen.findByTestId(`card-round-${ROUND_ID}`);
    expect(card.textContent).toContain("0.0045 (CAD)");
    await edit();
    expect(input("pricePerShare").value).toBe("0.0045");
    fireEvent.change(screen.getByTestId("input-round-name"), { target: { value: "Renamed sub-cent round" } });
    sendSave();
    await waitFor(() => expect(patchBodies).toHaveLength(1));
    expect(patchBodies[0]).not.toHaveProperty("pricePerShare");
    await waitFor(() => expect(toastSpy).toHaveBeenCalledWith(expect.objectContaining({
      title: "Terms saved",
      description: expect.stringContaining("price per share 0.0045 (CAD)"),
    })));
  }, 90000);

  it("C02: an unsupported recorded three-letter code is not disguised as an absent code or USD", async () => {
    mount(fixture({ currency: "ZZZ" }));
    const post = await screen.findByTestId(`post-money-${ROUND_ID}`);
    expect(post.textContent).toContain("ZZZ — unsupported recorded code");
    expect(post.textContent).not.toContain("$");
    await edit();
    expect(screen.getByTestId("dialog-edit-terms").textContent).toContain("ZZZ — unsupported recorded code");
  }, 90000);
});

describe("S4c C04–C06 · only intentional nullable-money edits reach PATCH", () => {
  it.each([
    ["missing terms", fixture({ preMoney: null, postMoney: null, pricePerShare: null, minTicket: null })],
    ["stored terms", fixture()],
  ])("C04: unrelated edits preserve %s and omit all four money keys", async (_name, round) => {
    mount(round);
    await edit();
    fireEvent.change(screen.getByTestId("input-round-name"), { target: { value: "Renamed intentionally" } });
    fireEvent.change(screen.getByTestId("textarea-round-notes"), { target: { value: "A genuinely changed sibling." } });
    sendSave();
    await waitFor(() => expect(patchBodies).toHaveLength(1));
    expect(patchBodies[0]).toMatchObject({
      name: "Renamed intentionally", notes: "A genuinely changed sibling.",
    });
    assertNoMoneyKeys(patchBodies[0]);
    expect(stored.minTicket).toBe(round.minTicket);
    expect(stored.preMoney).toBe(round.preMoney);
    expect(stored.postMoney).toBe(round.postMoney);
    expect(stored.pricePerShare).toBe(round.pricePerShare);
  }, 90000);

  it.each(MONEY_KEYS)("C05: explicit numeric zero for %s is sent alone, not omitted or replaced by null", async (key) => {
    mount(fixture({ [key]: null }));
    await edit();
    expect(input(key).value).toBe("");
    fireEvent.change(input(key), { target: { value: "0" } });
    expect(input(key).value).toBe("0");
    sendSave();
    await waitFor(() => expect(patchBodies).toHaveLength(1));
    expect(patchBodies[0]).toHaveProperty(key, 0);
    for (const sibling of MONEY_KEYS) {
      if (sibling !== key) expect(patchBodies[0]).not.toHaveProperty(sibling);
    }
    await waitFor(() => expect(stored[key]).toBe(0));
  }, 90000);

  it.each(MONEY_KEYS)("C06: clearing stored %s refuses the WHOLE save, even with a sibling edit", async (key) => {
    mount(fixture());
    await edit();
    fireEvent.change(input(key), { target: { value: "" } });
    fireEvent.blur(input(key));
    expect(input(key).value).toBe("");
    fireEvent.change(screen.getByTestId("input-round-name"), { target: { value: "Must not be saved" } });
    sendSave();
    // A disabled button or a synchronous mutation refusal is permitted.
    await waitFor(() => expect(screen.getByTestId("dialog-edit-terms")).toBeTruthy());
    expect(patchBodies).toHaveLength(0);
    expect(document.body.textContent).toMatch(/(?:cannot clear|can't clear|not saved|unsupported)/i);
    expect(toastSpy).not.toHaveBeenCalledWith(expect.objectContaining({ title: "Terms saved" }));
    fireEvent.change(input(key), { target: { value: String(fixture()[key]) } });
    sendSave();
    await waitFor(() => expect(patchBodies).toHaveLength(1));
    expect(patchBodies[0]).toHaveProperty("name", "Must not be saved");
    expect(patchBodies[0]).not.toHaveProperty(key);
  }, 90000);

  it("C06: a blank edited and restored to blank is a no-op; restoring a stored value removes the refusal", async () => {
    mount(fixture({ minTicket: null, preMoney: null }));
    await edit();
    fireEvent.change(input("minTicket"), { target: { value: "500" } });
    fireEvent.change(input("minTicket"), { target: { value: "" } });
    fireEvent.change(input("preMoney"), { target: { value: "123" } });
    fireEvent.change(input("preMoney"), { target: { value: "" } });
    fireEvent.change(screen.getByTestId("input-round-name"), { target: { value: "Only rename" } });
    sendSave();
    await waitFor(() => expect(patchBodies).toHaveLength(1));
    assertNoMoneyKeys(patchBodies[0]);
    expect(patchBodies[0]).toHaveProperty("name", "Only rename");
  }, 90000);
});

describe("S4c C07 · bad input and server outcomes are not false confirmations", () => {
  it.each(["-5", ".", "1.", "1.2.3", "1e5", "Infinity", "1,2"])(
    "C07: %s remains invalid; it is not stripped or sent as stale/positive money",
    async (raw) => {
      mount(fixture({ minTicket: null }));
      await edit();
      fireEvent.change(input("minTicket"), { target: { value: raw } });
      expect(input("minTicket").value).toBe(raw);
      fireEvent.blur(input("minTicket"));
      fireEvent.change(screen.getByTestId("input-round-name"), { target: { value: "Cannot save draft" } });
      sendSave();
      await waitFor(() => expect(screen.getByTestId("edit-save-server-refusal").textContent).toMatch(/minimum ticket/i));
      expect(patchBodies).toHaveLength(0);
      expect(toastSpy).not.toHaveBeenCalledWith(expect.objectContaining({ title: "Terms saved" }));
    },
    90000,
  );

  it("C07: abc is invalid and blocks the entire PATCH, not merely the money key", async () => {
    mount(fixture({ minTicket: null }));
    await edit();
    fireEvent.change(input("minTicket"), { target: { value: "abc" } });
    expect(input("minTicket").value).toBe("abc");
    fireEvent.blur(input("minTicket"));
    fireEvent.change(screen.getByTestId("input-round-name"), { target: { value: "Only valid sibling" } });
    sendSave();
    await waitFor(() => expect(screen.getByTestId("edit-save-server-refusal").textContent).toMatch(/minimum ticket/i));
    expect(patchBodies).toHaveLength(0);
    expect(screen.getByTestId("dialog-edit-terms")).toBeTruthy();
    expect(toastSpy).not.toHaveBeenCalledWith(expect.objectContaining({ title: "Terms saved" }));
  }, 90000);

  it("C07: clearing a blank draft and blurring cannot turn it into a zero-money write", async () => {
    mount(fixture({ minTicket: null, postMoney: null }));
    await edit();
    fireEvent.change(input("minTicket"), { target: { value: "37" } });
    fireEvent.change(input("minTicket"), { target: { value: "" } });
    fireEvent.blur(input("minTicket"));
    expect(input("minTicket").value).toBe("");
    fireEvent.change(screen.getByTestId("input-round-name"), { target: { value: "Preserve missing values" } });
    sendSave();
    await waitFor(() => expect(patchBodies).toHaveLength(1));
    assertNoMoneyKeys(patchBodies[0]);
    expect(patchBodies[0]).not.toHaveProperty("minTicket", 0);
  }, 90000);

  it("C07: a 400 keeps the dialog open and does not announce a saved round", async () => {
    patchStatus = 400;
    mount(fixture({ minTicket: null }));
    await edit();
    fireEvent.change(input("minTicket"), { target: { value: "250" } });
    sendSave();
    await waitFor(() => expect(patchBodies).toHaveLength(1));
    expect(await screen.findByTestId("edit-save-server-refusal")).toBeTruthy();
    expect(screen.getByTestId("dialog-edit-terms")).toBeTruthy();
    expect(toastSpy).not.toHaveBeenCalledWith(expect.objectContaining({ title: "Terms saved" }));
  }, 90000);

  it("C07: a 200 that reports a dropped numeric field must visibly say NOT STORED", async () => {
    patchOutcome = {
      savedFields: ["name"],
      removedFields: [],
      notStoredFields: ["minTicket"],
    };
    mount(fixture({ minTicket: null }));
    await edit();
    fireEvent.change(input("minTicket"), { target: { value: "250" } });
    sendSave();
    await waitFor(() => expect(patchBodies).toHaveLength(1));
    await waitFor(() => expect(toastSpy).toHaveBeenCalledWith(expect.objectContaining({
      title: "Saved — but some values were NOT stored",
      description: expect.stringMatching(/NOT STORED.*minimum ticket/i),
    })));
  }, 90000);
});

describe("S4c C08 · round target denomination remains separate from book figures", () => {
  it("uses CAD for a CAD target alongside a USD-labelled bucket and no absent-progress bar", async () => {
    mount(fixture({
      currency: "CAD",
      targetAmount: 250_000,
      moneyOnRecord: roundMoneyOnRecord({
        roundId: ROUND_ID, roundCurrency: "CAD", targetAmount: 250_000,
        rows: [{ id: "sc_s4c_usd", roundId: ROUND_ID, status: "intent",
          currency: "USD", amountMinor: 2_500_800 }],
      }),
    }));
    const card = await screen.findByTestId(`card-round-${ROUND_ID}`);
    expect(card.textContent).toContain("250,000 (CAD) target");
    expect(card.textContent).toMatch(/\$25,008\.00/);
    expect(screen.getByTestId(`round-progress-unavailable-${ROUND_ID}`)).toBeTruthy();
    expect(card.textContent).not.toContain("$250,000");
  }, 90000);

  it("names CAD, not a dollar glyph, on actual-valued pool derivation and contradiction", async () => {
    mount(fixture({
      currency: "CAD", preMoney: 2_000_000, pricePerShare: 0.125,
      fdPreMoneyShares: 8_000_000,
      optionPoolPostPercent: "10", optionPoolMode: "pre_money",
    }));
    await edit();
    fireEvent.change(screen.getByTestId("edit-pool-percent"), { target: { value: "12" } });
    const derived = await screen.findByTestId("edit-pool-derived-pps");
    expect(derived.textContent).toContain("(CAD)");
    const warning = await screen.findByTestId("edit-pool-price-contradiction");
    expect(warning.textContent).toContain("(CAD)");
    expect(warning.textContent).not.toMatch(/\$\s*0\.125/);
    expect(patchBodies).toHaveLength(0);
  }, 90000);
});

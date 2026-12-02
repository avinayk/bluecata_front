/**
 * v23.4.13 GROUP A regression guards
 *
 * A.1 — B-302: Round name included in create payload
 * A.2 — select-invite-expiry: expiryDays wired into sendInviteMut
 * A.3 — K-201: Card expiry display uses stored value, not hardcoded 12/28
 */
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const ROUND_NEW_SRC = readFileSync(
  resolve(__dirname, "../RoundNew.tsx"),
  "utf8",
);

const ROUND_DETAIL_SRC = readFileSync(
  resolve(__dirname, "../RoundDetail.tsx"),
  "utf8",
);

const BILLING_SRC = readFileSync(
  resolve(__dirname, "../Billing.tsx"),
  "utf8",
);

// ---- A.1 B-302: round name in create payload --------------------------------

describe("v23.4.13 A.1 — B-302: round name in create payload", () => {
  it("has marker comment B-302 fix v23.4.13", () => {
    expect(ROUND_NEW_SRC).toContain("B-302 fix v23.4.13");
  });

  it("payload includes name field from form state", () => {
    // The payload object must include 'name: form.name'
    expect(ROUND_NEW_SRC).toMatch(/name:\s*form\.name/);
  });

  it("form state has a name field (input-round-name wired)", () => {
    expect(ROUND_NEW_SRC).toContain(`data-testid="input-round-name"`);
    // The input must be bound to form.name via update("name", ...)
    expect(ROUND_NEW_SRC).toMatch(/update\("name",/);
  });

  it("payload object appears inside createRoundMut mutationFn", () => {
    // Confirm the payload const is inside the mutation function
    const mutIdx = ROUND_NEW_SRC.indexOf("createRoundMut = useMutation(");
    const payloadIdx = ROUND_NEW_SRC.indexOf("B-302 fix v23.4.13");
    expect(mutIdx).toBeGreaterThan(-1);
    expect(payloadIdx).toBeGreaterThan(mutIdx);
  });
});

// ---- A.2 select-invite-expiry fix -------------------------------------------

describe("v23.4.13 A.2 — select-invite-expiry wired into sendInviteMut", () => {
  it("has marker comment select-invite-expiry fix v23.4.13", () => {
    expect(ROUND_DETAIL_SRC).toContain("select-invite-expiry fix v23.4.13");
  });

  it("inviteExpiry state is declared", () => {
    expect(ROUND_DETAIL_SRC).toMatch(/inviteExpiry.*useState/);
    // W-SHADIE 3a reconciliation: this previously asserted a bare `"30"` was
    // present anywhere in the file, which was satisfied by the option list and
    // said nothing about the default. The dialog default is now 7 — assert it
    // tied to the state declaration so the assertion is meaningful.
    // RL2780 W-E (A3): the default is the shared 14 (and then the server-configured value), not a literal.
    expect(ROUND_DETAIL_SRC).toContain("const [inviteExpiry, setInviteExpiry] = useState(String(DEFAULT_INVITE_EXPIRY_DAYS))");
  });

  it("select-invite-expiry element is wired to inviteExpiry state", () => {
    expect(ROUND_DETAIL_SRC).toContain('value={inviteExpiry}');
    // W-SHADIE 3a reconciliation: this assertion was ALREADY RED on the
    // baseline before this wave. A later wave made the handler multi-statement
    // (it also clears the cached preview) but never updated the assertion. The
    // handler is correct; the assertion was stale. Matched loosely on the
    // setInviteExpiry call so a future statement added to the same handler
    // does not turn this red again.
    // RL2780 W-E: the select is now the shared InviteExpiryField, whose onChange hands the chosen days string over.
    expect(ROUND_DETAIL_SRC).toMatch(/onChange=\{\(v\) => \{ setInviteExpiryTouched\(true\); setInviteExpiry\(v\);/);
  });

  it("sendInviteMut includes expiryDays in request body", () => {
    expect(ROUND_DETAIL_SRC).toContain("expiryDaysVal");
    expect(ROUND_DETAIL_SRC).toContain("expiryDays: expiryDaysVal");
  });

  it("select has numeric value options (not bare text)", () => {
    // RL2780 W-E (A3): options are numeric day counts from the shared list; "never expires" was removed.
    const field = readFileSync(resolve(__dirname, "../../../components/InviteExpiryField.tsx"), "utf8");
    const lib = readFileSync(resolve(__dirname, "../../../lib/inviteExpiry.ts"), "utf8");
    expect(field).toContain("INVITE_EXPIRY_OPTIONS");
    expect(lib).toMatch(/INVITE_EXPIRY_OPTIONS\s*=\s*\[7, 14, 30, 60, 90, 180, 365\]/);
    expect(ROUND_DETAIL_SRC).not.toContain('value="never"');
  });

  it("inviteExpiry is reset in onSuccess handler", () => {
    // RL2780 W-E: the post-send reset restores the shared (server-configured) default.
    expect(ROUND_DETAIL_SRC).toContain("setInviteExpiry(String(serverInviteExpiryDefault))");
  });
});

// ---- A.3 K-201 (re-pointed in v26.95.0): honest no-stored-card explanation ---

describe("v23.4.13 A.3 — K-201: Billing shows no stored card digits or expiry", () => {
  it("does NOT contain hardcoded Expires 12/28 or masked card digits", () => {
    expect(BILLING_SRC).not.toContain("Expires 12/28");
    expect(BILLING_SRC).not.toContain("••••");
    expect(BILLING_SRC).not.toContain("cardExpiry");
    expect(BILLING_SRC).not.toContain("cardLast4");
  });

  it("sends no PATCH /api/founder/subscription/payment-method", () => {
    expect(BILLING_SRC).not.toContain("/api/founder/subscription/payment-method");
  });

  it("shows the honest no-stored-card sentence on the Payment method card", () => {
    expect(BILLING_SRC).toContain("No card is stored on Capavate.");
  });
});

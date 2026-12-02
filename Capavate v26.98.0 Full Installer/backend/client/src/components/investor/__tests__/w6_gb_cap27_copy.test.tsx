/**
 * Wave 6 CAP-27 (copy subset) — rendered copy.
 *
 * 1. The pro-rata card's formula note reads in plain words and states the
 *    units the card really uses (round size in millions of dollars, result in
 *    dollars). The calculator itself is unchanged.
 * 2. The accreditation card has the plain title "Accredited-investor
 *    declaration" before the version element; the version string is shown
 *    unchanged, as a secondary line.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import React from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { createHash } from "node:crypto";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Router } from "wouter";
import { TooltipProvider } from "@/components/ui/tooltip";
import { RoleProvider } from "@/lib/role";
import {
  ACCREDITATION_CLAUSE_VERSION,
  ACCREDITATION_CLAUSE_TEXT,
  ACCREDITATION_JURISDICTION_CRITERIA,
  ACCREDITATION_JURISDICTIONS_V0_3,
  ACCREDITATION_JURISDICTION_CODES,
  ACCREDITATION_CLAUSE_ACK,
  ACCREDITATION_VALIDITY_DAYS,
} from "@shared/accreditationClause";

vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock("@/lib/entitlement", async () => {
  const actual = await vi.importActual<typeof import("@/lib/entitlement")>("@/lib/entitlement");
  return { ...actual, useEntitlement: () => ({ data: { userId: "u_cap27", isAuthed: true }, isLoading: false, isError: false }) };
});

import { PortfolioCompanyOverview } from "@/components/investor/PortfolioCompanyOverview";
import { AccreditationDeclaration } from "@/components/investor/AccreditationDeclaration";

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

function wrap(c: QueryClient, ui: React.ReactNode) {
  return render(
    <QueryClientProvider client={c}>
      <RoleProvider>
        <TooltipProvider>
          <Router>{ui}</Router>
        </TooltipProvider>
      </RoleProvider>
    </QueryClientProvider>,
  );
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("CAP-27 — pro-rata formula note", () => {
  it("reads in plain words and keeps the code element", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => json(200, null)));
    const c = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0, staleTime: Infinity, queryFn: async () => null } } });
    c.setQueryData(["/api/investor/portfolio2"], [
      {
        id: "p", companyId: "co_cap27", company: "Harbour Robotics", sector: null, stage: null, instrument: null,
        lastRoundLabel: null, lastRoundDate: null, investedMinor: "2500000", vehicleKind: "company", currency: "USD",
        investedExceedsSafeRange: false, currentValueMinor: null, shares: "1000", ownershipPct: 2.5, vintageYear: null,
        unknown: [], matchedVia: "canonical",
      },
    ]);
    wrap(c, <PortfolioCompanyOverview companyId="co_cap27" />);
    const code = await screen.findByText(
      "Your ownership percentage ÷ 100 × the new round size. The size is entered in millions of dollars, and the result is in dollars.",
    );
    expect(code.tagName).toBe("CODE");
    const note = code.parentElement!;
    expect(note.textContent).toContain("How this is calculated:");
    expect(note.textContent).toContain("The result is the investment needed to keep the same ownership percentage.");
    expect(note.textContent).not.toContain("Math:");
    expect(note.textContent).not.toContain("proRataCheck");
    expect(note.textContent).not.toContain("fraction space");
  });
});

describe("CAP-27 — accreditation title", () => {
  it("shows the plain title before the version element; the version string is unchanged", async () => {
    const criteriaByJurisdiction: Record<string, unknown> = {};
    for (const code of ACCREDITATION_JURISDICTION_CODES) criteriaByJurisdiction[code] = ACCREDITATION_JURISDICTION_CRITERIA[code];
    vi.stubGlobal("fetch", vi.fn(async () => json(200, {
      ok: true, accredited: false, signedCurrent: false, declaration: null, signedClause: null,
      clause: {
        version: ACCREDITATION_CLAUSE_VERSION, text: ACCREDITATION_CLAUSE_TEXT, ack: ACCREDITATION_CLAUSE_ACK,
        validityDays: ACCREDITATION_VALIDITY_DAYS,
        criteria: ACCREDITATION_JURISDICTION_CODES.flatMap((c) => ACCREDITATION_JURISDICTION_CRITERIA[c]),
        jurisdictions: ACCREDITATION_JURISDICTIONS_V0_3, criteriaByJurisdiction,
        posture: "records_declaration_does_not_verify",
        clauseTextSha256: createHash("sha256").update(ACCREDITATION_CLAUSE_TEXT).digest("hex"),
      },
    })));
    const c = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
    wrap(c, <AccreditationDeclaration />);
    await screen.findByTestId("select-accred-jurisdiction", {}, { timeout: 4000 });
    const title = screen.getByTestId("accreditation-title");
    const version = screen.getByTestId("accreditation-version");
    expect(title.textContent?.trim()).toBe("Accredited-investor declaration");
    expect(title.nextElementSibling).toBe(version);
    expect(version.textContent?.trim()).toBe(ACCREDITATION_CLAUSE_VERSION);
    expect(version.className).not.toContain("text-lg");
    expect(title.className).toContain("text-lg");
  });
});

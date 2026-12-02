/**
 * Release 26.98.0 · the partner workspace writes a date as day, month, year ("25 Nov 2026").
 *
 * This file reads source and draws nothing. It holds the 21 files that draw a date for a partner to the two date
 * functions of the format file, and it holds the places that were left as they are to their present expression, so
 * that a later change to either is seen.
 */
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const SRC = join(__dirname, "..", "..", "..");
const read = (file: string) => readFileSync(join(SRC, file), "utf8");

/** The 21 files, each with the lines it holds after this release, as many times as the number says. */
const FILES: Record<string, Array<[string, number]>> = {
  "pages/partner/PartnerBilling.tsx": [["  return fmtDayMonthYear(value, value);", 1]],
  "pages/partner/PartnerTaxForm.tsx": [["  return fmtDayMonthYear(value);", 1]],
  "pages/partner/PartnerAgreementSign.tsx": [["  return fmtDayMonthYear(value, value);", 1]],
  "pages/partner/PartnerCheckoutReturn.tsx": [
    ["{fmtDayMonthYear(status.data.subscription.currentPeriodEnd)}", 1],
    ["{fmtDayMonthYearTime(e.emittedAt)}", 1],
  ],
  "pages/partner/PartnerManagedFounders.tsx": [
    ["<dd>{fmtDayMonthYear(e.authorityExpiresAt)}</dd>", 1],
    [">Created</dt><dd>{fmtDayMonthYear(e.createdAt)}</dd>", 1],
    ["{fmtDayMonthYear(l.updated_at)}", 1],
    ["{fmtDayMonthYear(r.created_at)}", 1],
    ['<td className="p-3 text-[var(--cv-color-text-muted)]">{fmtDayMonthYear(e.createdAt)}</td>', 1],
    ['h.createdAt ? ` · ${fmtDayMonthYear(h.createdAt)}` : ""', 2],
    ["{fmtDayMonthYearTime(ev.createdAt)}", 1],
  ],
  "pages/partner/PartnerRelationships.tsx": [["  return fmtDayMonthYear(v);", 1]],
  "pages/partner/PartnerContacts.tsx": [
    ["{fmtDayMonthYear(n.createdAt)} · </span>{n.body}", 1],
    ['{t.dueDate ? ` · due ${fmtDayMonthYear(t.dueDate)}` : ""}', 1],
    ['{t.due ? ` · due ${fmtDayMonthYear(t.due)}` : ""}', 1],
  ],
  "pages/partner/PartnerClients.tsx": [['{fmtDayMonthYear(c.attributedAt, "Date not recorded")}', 1]],
  "pages/partner/PartnerClientDetail.tsx": [
    ['{snapshot?.lastRaiseDate ? fmtDayMonthYear(snapshot.lastRaiseDate) : "—"}', 1],
    ["{fmtDayMonthYearTime(a.occurredAt)}", 1],
  ],
  "components/partner/AttributionProvenancePanel.tsx": [['· On: {fmtDayMonthYearTime(a.attributedAt, "Time not recorded")}', 1]],
  "pages/partner/PartnerPortfolio.tsx": [
    ["{fmtDayMonthYear(r.updatedAt)}", 1],
    ["{fmtDayMonthYear(h.updatedAt)}", 1],
  ],
  "pages/partner/PartnerNotes.tsx": [
    ["{fmtDayMonthYear(n.updatedAt)}", 1],
    ["{fmtDayMonthYear(e.createdAt)}", 1],
  ],
  "pages/partner/PartnerFiles.tsx": [["{fmtDayMonthYear(f.uploadedAt)}", 1]],
  "pages/partner/PartnerTeam.tsx": [["{fmtDayMonthYear(i.expiresAt)}", 1]],
  "pages/partner/PartnerPipeline.tsx": [["Submitted for review ({fmtDayMonthYear(listingRequests![s.id]!.requestedAt)})", 1]],
  "components/partner/PartnerPipelineActivityDialog.tsx": [['  return fmtDayMonthYearTime(iso, "Time not recorded");', 1]],
  "components/partner/Lock1NoticePanel.tsx": [["? `Wording supplied ${fmtDayMonthYear(q.data.setAt, q.data.setAt)}.`", 1]],
  "pages/partner/PartnerTasks.tsx": [
    ['{t.dueDate ? ` · due ${fmtDayMonthYear(t.dueDate, t.dueDate)}` : ""}', 1],
    ['<span className="font-mono text-xs mr-2">{fmtDayMonthYear(t.dueDate, t.dueDate ?? undefined)}</span>', 1],
  ],
  "components/partner/PartnerShell.tsx": [["Your firm keeps full access until {fmtDayMonthYear(ag.data.deadline)}; a managing partner must accept the new version by then.", 1]],
  "components/partner/CompanyReferralPanels.tsx": [["Reference {r.id} · {r.state} · Benefit deadline {fmtDayMonthYear(r.endsAt)}</li>", 1]],
  "components/partner/CompanyReferralRequests.tsx": [
    ["facts.closeDate ? fmtDayMonthYear(facts.closeDate) : notSet", 1],
    ["Respond by {fmtDayMonthYearTime(r.responseDueAt)} · Expires {fmtDayMonthYearTime(r.expiresAt)}", 1],
  ],
};

/**
 * The lines of the 21 files that still hold the browser's own date form, each left on purpose: a comment that quotes
 * the old fault, the founder's helper, and the two lines of the administrator's panel.
 */
const LEFT_IN_THE_21: Record<string, string[]> = {
  "pages/partner/PartnerTaxForm.tsx": ["The body was `new Date(value).toLocaleDateString(…)`. For a DATE-ONLY value"],
  "components/partner/CompanyReferralRequests.tsx": ["const at = (s: string) => new Date(s).toLocaleString();"],
  "components/partner/CompanyReferralPanels.tsx": [
    '<p>{r.state} · Offer version {r.codeVersion} · {r.boundAt ? `Accepted ${new Date(r.boundAt).toLocaleDateString()}` : "Acceptance pending"}</p>',
    '<p className="text-xs text-muted-foreground">Company {r.companyId} · Benefit deadline {new Date(r.endsAt).toLocaleDateString()}</p>',
  ],
};

const count = (text: string, part: string) => text.split(part).length - 1;
/** The text of a function, from its first line to the first line that closes it at the same depth. */
function bodyOf(text: string, firstLine: string, closing: string): string {
  const start = text.indexOf(firstLine);
  expect(start, firstLine).toBeGreaterThan(-1);
  const end = text.indexOf(closing, start);
  expect(end, firstLine).toBeGreaterThan(start);
  return text.slice(start, end);
}

describe("the 21 files that draw a date for a partner", () => {
  it("are 21, and the page no person can open is not one of them", () => {
    expect(Object.keys(FILES)).toHaveLength(21);
    expect(Object.keys(FILES)).not.toContain("pages/partner/PartnerSubscribe.tsx");
    expect(Object.values(FILES).reduce((n, lines) => n + lines.reduce((m, [, times]) => m + times, 0), 0)).toBe(36);
  });

  it("none holds the browser's own date form outside the lines left on purpose", () => {
    for (const file of Object.keys(FILES)) {
      const held = read(file)
        .split("\n")
        .filter((line) => line.includes(".toLocaleDateString(") || line.includes(".toLocaleString()"))
        .map((line) => line.trim());
      expect(held, file).toEqual(LEFT_IN_THE_21[file] ?? []);
    }
  });

  it("each imports one of the two date functions from the format file and calls what it imports", () => {
    for (const file of Object.keys(FILES)) {
      const text = read(file);
      const imports = text.match(/^import \{([^}]*)\} from "@\/lib\/format";/m);
      expect(imports, file).not.toBeNull();
      const names = imports![1].split(",").map((n) => n.trim()).filter((n) => n === "fmtDayMonthYear" || n === "fmtDayMonthYearTime");
      expect(names.length, file).toBeGreaterThan(0);
      for (const name of names) {
        expect(count(text, `${name}(`), `${file}, ${name}`).toBeGreaterThan(0);
      }
    }
  });

  it("each place holds its date through one of the two functions, as often as the release changed it", () => {
    for (const [file, lines] of Object.entries(FILES)) {
      const text = read(file);
      for (const [line, times] of lines) {
        expect(count(text, line), `${file}: ${line}`).toBe(times);
      }
    }
  });

  it("no file reads a date for a partner through the two older functions of the shared display file", () => {
    for (const file of Object.keys(FILES)) {
      const text = read(file);
      expect(count(text, "formatTimestamp"), file).toBe(0);
      expect(count(text, "formatDateOnly"), file).toBe(0);
    }
  });
});

describe("Billing", () => {
  const text = read("pages/partner/PartnerBilling.tsx");

  it("the download writes its date through its own function, which keeps the form the file has always held", () => {
    const download = bodyOf(text, "  const downloadCsv = () => {", "\n  };");
    expect(download).toContain("formatDateForDownload(l.date)");
    expect(download).not.toContain("formatDate(");
    const forDownload = bodyOf(text, "function formatDateForDownload(value: string | null) {", "\n}");
    expect(forDownload).toContain('if (!value) return "—";');
    expect(forDownload).toContain('fmtLocaleDate(value, undefined, { year: "numeric", month: "short", day: "numeric" }, value)');
    expect(forDownload).not.toContain("fmtDayMonthYear");
    expect(count(text, "formatDateForDownload(")).toBe(2);
  });

  it("the page's own date function keeps the dash for no value and writes day, month, year", () => {
    const forPage = bodyOf(text, "function formatDate(value: string | null) {", "\n}");
    expect(forPage).toContain('if (!value) return "—";');
    expect(forPage).toContain("return fmtDayMonthYear(value, value);");
    expect(forPage).not.toContain("fmtLocaleDate");
  });
});

describe("Tasks", () => {
  it("draws no due day as the stored characters", () => {
    const text = read("pages/partner/PartnerTasks.tsx");
    expect(text).not.toContain("{t.dueDate}");
    expect(text).not.toContain("due ${t.dueDate}");
  });
});

describe("the places that were left", () => {
  it("still hold their present expression", () => {
    const left: Array<[string, string]> = [
      ["pages/partner/PartnerMessages.tsx", "open the question</a> · {new Date(r.createdAt).toLocaleDateString()}"],
      ["pages/NotificationCenter.tsx", "{new Date(n.createdAt).toLocaleString()}"],
      ["components/comms/MessagesPage.tsx", '{c.lastMessage ? new Date(c.lastMessage.ts).toLocaleDateString() : ""}'],
      ["components/comms/PostsFeed.tsx", "`Scheduled for ${new Date(scheduledFor).toLocaleString()}.`"],
      ["pages/partner/PartnerSpvDetail.tsx", "<div>Created: {formatTimestamp(s.createdAt)}</div>"],
    ];
    for (const [file, line] of left) {
      expect(count(read(file), line), `${file}: ${line}`).toBe(1);
    }
  });

  it("the founder's helper and the administrator's panel are as they were", () => {
    const requests = read("components/partner/CompanyReferralRequests.tsx");
    expect(count(requests, "const at = (s: string) => new Date(s).toLocaleString();")).toBe(1);
    expect(requests).toContain("Response due {at(r.responseDueAt)} · Request expires {at(r.expiresAt)}");
  });
});

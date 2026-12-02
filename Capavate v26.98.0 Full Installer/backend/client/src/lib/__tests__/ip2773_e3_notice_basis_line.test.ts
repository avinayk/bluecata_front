/** IP2773 · E3 — the fixed map from fan-out source type to the one muted line; everything else is silent. */
import { describe, it, expect } from "vitest";
import { noticeBasisLine } from "@/lib/useNotifications";

describe("IP2773 · E3 — noticeBasisLine", () => {
  it("one line per known source type, with the durable company label", () => {
    expect(noticeBasisLine({ sourceType: "milestone_broadcast", companyLabel: "BluePrint Catalyst Limited" })).toBe("Because you hold a position in BluePrint Catalyst Limited");
    expect(noticeBasisLine({ sourceType: "dataroom_upload", companyLabel: "Acme" })).toBe("Because Acme shared new documents in a folder you can view");
    expect(noticeBasisLine({ sourceType: "dataroom_folder_grant", companyLabel: "Acme" })).toBe("Because Acme gave you access to a data-room folder");
    expect(noticeBasisLine({ sourceType: "qa_company_reply", companyLabel: "Acme" })).toBe("Because Acme replied in a question thread you can read");
  });
  it("silent for: no basis, unavailable basis, unknown source type, missing label, report_send (no fan-out source exists)", () => {
    expect(noticeBasisLine(undefined)).toBeNull();
    expect(noticeBasisLine({ unavailable: true })).toBeNull();
    expect(noticeBasisLine({ sourceType: "round_opened", companyLabel: "Acme" })).toBeNull();
    expect(noticeBasisLine({ sourceType: "report_send", companyLabel: "Acme" })).toBeNull();
    expect(noticeBasisLine({ sourceType: "milestone_broadcast", companyLabel: null })).toBeNull();
    expect(noticeBasisLine({ sourceType: "milestone_broadcast", companyLabel: "   " })).toBeNull();
  });
});

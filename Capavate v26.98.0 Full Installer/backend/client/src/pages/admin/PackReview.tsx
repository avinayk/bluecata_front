/**
 * MSPV Wave 2 · G5 · W2-11 · /admin/jurisdiction-packs/review
 *
 * Read-only list of every draft jurisdiction pack taken from Appendix A, with
 * its jurisdiction, legal forms, component counts, counsel status and the forms
 * and jurisdictions that were not seeded. It reads
 * GET /api/admin/jurisdiction-packs/review and changes nothing. Counts and
 * names are stored rows; sentences are guidance records.
 */
import ReadUnavailable from "@/components/partner/managed/ReadUnavailable";
import { ReadShapeError, expectArray, expectRecord, fieldBoolean, fieldNumber, fieldString, fieldStringArray, fieldStringOrNull } from "@/components/partner/managed/readShape";
import { useQuery } from "@tanstack/react-query";
import { PageBody, PageHeader } from "@/components/AppShell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { apiRequest } from "@/lib/queryClient";
import { GuidanceText, guidanceBody, useGuidance } from "@/lib/guidance";

interface ReviewPack {
  id: string;
  legalForm: string;
  version: number;
  status: string;
  counselReference: string | null;
  componentCounts: { ruleSet: number; attestationTypes: number; documentTemplates: number; filingRules: number; taxPackage: number; distributionSequence: number };
  missing: string[];
}
interface ReviewRow {
  jurisdictionCode: string;
  appendixLabel: string;
  headline: string;
  regulator: string;
  counselGaps: string;
  notSeededForms: string[];
  packs: ReviewPack[];
}
interface NotSeeded { jurisdiction: string; typicalForms: string }
interface ReviewResponse {
  ok: boolean;
  review: { manifestPresent: boolean; rows: ReviewRow[]; notSeededJurisdictions: NotSeeded[]; packCount: number };
}

/** Checks every member of the review the page prints, row by row; anything else is an unreadable payload. */
function readReview(raw: unknown): ReviewResponse {
  const W = "pack review";
  const r = expectRecord(raw, W);
  if (r.ok !== true) throw new ReadShapeError(W);
  const review = expectRecord(r.review, W);
  fieldBoolean(review, "manifestPresent", W);
  fieldNumber(review, "packCount", W);
  for (const j of expectArray(review.notSeededJurisdictions, W)) {
    const entry = expectRecord(j, W);
    fieldString(entry, "jurisdiction", W);
    fieldString(entry, "typicalForms", W);
  }
  for (const row of expectArray(review.rows, W)) {
    const x = expectRecord(row, W);
    for (const key of ["jurisdictionCode", "appendixLabel", "headline", "regulator", "counselGaps"]) fieldString(x, key, W);
    fieldStringArray(x, "notSeededForms", W);
    for (const p of expectArray(x.packs, W)) {
      const pack = expectRecord(p, W);
      for (const key of ["id", "legalForm", "status"]) fieldString(pack, key, W);
      fieldStringOrNull(pack, "counselReference", W);
      const counts = expectRecord(pack.componentCounts, W);
      for (const key of ["ruleSet", "attestationTypes", "filingRules"]) fieldNumber(counts, key, W);
      fieldStringArray(pack, "missing", W);
    }
  }
  return raw as ReviewResponse;
}

const KEYS = ["packs.review.what", "packs.review.draft_not_approval", "packs.review.not_seeded_forms"];

export default function PackReview() {
  const page = useGuidance(KEYS, { audience: "admin" });
  const q = useQuery<ReviewResponse>({
    queryKey: ["/api/admin/jurisdiction-packs/review"],
    retry: false,
    queryFn: async () => readReview(await (await apiRequest("GET", "/api/admin/jurisdiction-packs/review")).json()),
  });
  const review = q.isError ? undefined : q.data?.review;
  return (
    <>
      <PageHeader title="Draft pack review" description={guidanceBody(page, "packs.review.what")} />
      <PageBody className="space-y-6">
        <p className="text-sm" data-testid="pack-review-draft-note"><GuidanceText k="packs.review.draft_not_approval" audience="admin" /></p>
        {q.isError ? <ReadUnavailable error={q.error} onRetry={() => { void q.refetch(); }} testId="pack-review-unavailable" /> : null}
        {review ? (
          <>
            <p className="text-sm" data-testid="pack-review-count">{review.packCount} draft packs in {review.rows.length} jurisdictions</p>
            {review.rows.map((row) => (
              <Card key={row.jurisdictionCode} data-testid={`pack-review-${row.jurisdictionCode}`}>
                <CardHeader><CardTitle>{row.appendixLabel} ({row.jurisdictionCode})</CardTitle></CardHeader>
                <CardContent className="space-y-2 text-sm">
                  <p>{row.headline}</p>
                  <p>Regulator: {row.regulator}</p>
                  <p>Counsel gaps: {row.counselGaps}</p>
                  <table className="w-full" data-testid={`pack-review-table-${row.jurisdictionCode}`}>
                    <thead><tr className="text-left text-xs"><th className="pr-2">Legal form</th><th className="pr-2">Status</th><th className="pr-2">Counsel reference</th><th className="pr-2">Rule sets</th><th className="pr-2">Attestation types</th><th className="pr-2">Filing rules</th><th>Missing</th></tr></thead>
                    <tbody>
                      {row.packs.map((p) => (
                        <tr key={p.id} className="border-t" data-testid={`pack-review-pack-${p.id}`}>
                          <td className="pr-2">{p.legalForm}</td>
                          <td className="pr-2"><Badge variant="outline">{p.status}</Badge></td>
                          <td className="pr-2">{p.counselReference ?? "None"}</td>
                          <td className="pr-2">{p.componentCounts.ruleSet}</td>
                          <td className="pr-2">{p.componentCounts.attestationTypes}</td>
                          <td className="pr-2">{p.componentCounts.filingRules}</td>
                          <td>{p.missing.length === 0 ? "Nothing" : p.missing.join(", ")}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {row.notSeededForms.length > 0 ? (
                    <div data-testid={`pack-review-not-seeded-${row.jurisdictionCode}`}>
                      <p><GuidanceText k="packs.review.not_seeded_forms" audience="admin" /></p>
                      <p>{row.notSeededForms.join(", ")}</p>
                    </div>
                  ) : null}
                </CardContent>
              </Card>
            ))}
            {review.notSeededJurisdictions.length > 0 ? (
              <Card data-testid="pack-review-not-seeded-jurisdictions">
                <CardHeader><CardTitle>Jurisdictions without a pack</CardTitle></CardHeader>
                <CardContent className="space-y-1 text-sm">
                  <p><GuidanceText k="packs.review.not_seeded_forms" audience="admin" /></p>
                  <ul className="list-disc pl-5">
                    {review.notSeededJurisdictions.map((j) => <li key={j.jurisdiction}>{j.jurisdiction}: {j.typicalForms}</li>)}
                  </ul>
                </CardContent>
              </Card>
            ) : null}
          </>
        ) : null}
      </PageBody>
    </>
  );
}

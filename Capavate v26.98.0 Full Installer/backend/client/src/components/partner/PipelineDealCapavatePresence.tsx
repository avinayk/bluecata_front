/**
 * NUMBERS BAND · WAVE D · W326 — ONE SYMPTOM, THREE CAUSES. THIS COMPONENT
 * ANSWERS, FOR EVERY PIPELINE CARD, THE ONE QUESTION THE BOARD NEVER ANSWERED:
 * IS THERE A CAPAVATE COMPANY BEHIND THIS DEAL, AND IF SO, WHY IS IT NOT IN
 * PORTFOLIO OR CLIENTS?
 *
 * THE SYMPTOM AS THE OWNER READ IT. Ten pipeline deals; several have no
 * counterpart in Portfolio or Clients, and the board gives a partner no way to
 * tell a deliberate pipeline-only deal from an orphaned card. Re-measured on
 * live: FIVE of the ten have no counterpart, not four (see NB_D_BUILD.md §1).
 * They are not one problem. They are three:
 *
 *  1. THREE ROWS HAVE NO `companyId` AT ALL. Two of them already say so, via
 *     the pre-existing "Add to Capavate first" link. ONE DOES NOT, because the
 *     visibility predicate tests for a live collective promotion FIRST, and a
 *     deal that has been published to the Collective takes the "Make Private"
 *     branch and never reaches the prompt. That deal is published to the
 *     Collective while having NO Capavate company — which contradicts the
 *     invariant written in that very block: "the company must be ON CAPAVATE
 *     (cap table + rounds operating) before it can be published." The predicate
 *     is the defect; this component supplies the branch it was missing.
 *
 *  2. TWO ROWS HAVE A `companyId` AND NO COUNTERPART. Those are legitimate
 *     pipeline-only deals and they are LEFT ALONE. What was missing was not a
 *     fix but a STATEMENT: the company genuinely exists on Capavate, it is
 *     simply not in Portfolio or Clients. Said out loud, a partner can tell it
 *     apart from an orphan at a glance.
 *
 *  3. ONE ROW WAS W327 AND WAS HANDLED IN WAVE B. Re-measured: it now HAS a
 *     counterpart in both Portfolio and Clients. NOT TOUCHED.
 *
 * WHY A COMPONENT AND NOT A ONE-LINE TERNARY. The distinction in cause 2 needs
 * the Portfolio and Clients company sets, which the pipeline board does not
 * fetch. Both queries are PAGE-LEVEL and react-query dedupes them by key, so
 * the whole board costs TWO extra requests in total, not two per card. Nothing
 * is fetched per row (contrast wave C, where a per-row fetch was refused).
 *
 * NOTHING IS INVENTED. Every note this component draws is a restatement of a
 * stored fact (since release 26.96.0 the sentences are guidance records and are
 * no longer written in this file):
 * whether `companyId` is null, whether that id appears in the Portfolio list,
 * whether it appears in the Clients list. WHERE A FACT CANNOT BE READ THE
 * COMPONENT SAYS SO AND STOPS — it never downgrades an unread counterpart into
 * "no counterpart", because that would turn a failed lookup into an accusation
 * against a legitimate deal (R224.1, and rule 12: a truthful zero is not the
 * same thing as an uncomputable one).
 *
 * NO CURRENCY VALUE IS READ, CONVERTED, SUMMED OR SILENTLY DEFAULTED HERE, and
 * no ISO code is substituted for a missing one (rule 13).
 */
import { useQuery } from "@tanstack/react-query";
import { usePartnerText } from "@/lib/partnerWorkspaceText";
import { PARTNER_WAVE_F_SEED } from "@/lib/partnerCopy.waveF.generated";

/* Release 26.96.0 · THE FIVE NOTES ARE GUIDANCE RECORDS NOW. The component reads
   `partner.workspace.pipeline.card.*` through `usePartnerText`, so an approved
   record is what a partner reads. The five exported names stay, and each holds
   the bundled wording of its record, which is what the card shows while no
   approved record can be read. No sentence is written in this file.

   Each note says only what this component has found: linked or not, submitted
   or not, on a list or not, lists read or not. */

/* THE PROMPT THE DEFECTIVE PREDICATE SWALLOWED. Deliberately NOT the string
   "Add to Capavate first": that literal belongs to the pre-existing <a> in
   PartnerPipeline.tsx, is watched by w128_finding3_finding4, and is left exactly
   where it is. This note is a second, differently-worded line on the same
   card, appended as a sibling; it states that the card is not linked to a
   company on Capavate. */
export const PIPELINE_NO_CAPAVATE_COMPANY =
  PARTNER_WAVE_F_SEED["partner.workspace.pipeline.card.no_company"].body;

/* Rendered ONLY when a deal with no Capavate company has nevertheless been
   submitted to the Collective (its submission is live, pending or awaiting
   review) — the exact case the predicate pre-empted. Drawn under the note above. */
export const PIPELINE_PUBLISHED_WITHOUT_COMPANY =
  PARTNER_WAVE_F_SEED["partner.workspace.pipeline.card.published_no_company"].body;

export const PIPELINE_ONLY_BY_DESIGN =
  PARTNER_WAVE_F_SEED["partner.workspace.pipeline.card.linked_not_listed"].body;

export const PIPELINE_COUNTERPART_PRESENT =
  PARTNER_WAVE_F_SEED["partner.workspace.pipeline.card.linked_listed"].body;

export const PIPELINE_PRESENCE_UNREADABLE =
  PARTNER_WAVE_F_SEED["partner.workspace.pipeline.card.lists_unread"].body;

export const PIPELINE_ADD_COMPANY_LINK_TEXT = "Add this company on Capavate";

/* SPVW2778 F-6 (3 Nov live walkthrough): while the two lists are still being read the card said they "could not be
   read" — a failure wording for a normal loading moment. Loading now says so; the unreadable wording is reserved
   for a finished read that did not produce a list. */
export const PIPELINE_PRESENCE_LOADING =
  "Checking your Portfolio and Clients for this company…";

type CompanyRow = { companyId?: string | null };

export default function PipelineDealCapavatePresence({
  companyId,
  isPublishedToCollective,
  testid,
}: {
  companyId: string | null | undefined;
  isPublishedToCollective: boolean;
  testid: string;
}) {
  /* Page-level, deduped by key across every card on the board. */
  const portfolioQ = useQuery<{ portfolio?: CompanyRow[] }>({
    queryKey: ["/api/partner/me/portfolio"],
  });
  const clientsQ = useQuery<{ clients?: CompanyRow[] }>({
    queryKey: ["/api/partner/me/clients"],
  });
  /* Drawn only inside the Pipeline page's body, after that page knows the
     partner identity, so the records are always requested here. One request
     for the whole board: the reader's query is deduped by key like the two above. */
  const t = usePartnerText(
    [
      "pipeline.card.no_company",
      "pipeline.card.published_no_company",
      "pipeline.card.linked_not_listed",
      "pipeline.card.linked_listed",
      "pipeline.card.lists_unread",
    ],
    true,
  );

  if (!companyId) {
    /* CAUSE 1. Unconditional for every company-less deal, whatever the promo
       state — that is the whole predicate correction. */
    return (
      <div className="mt-2 text-[10px] leading-tight text-[var(--cv-color-text-muted)]" data-testid={`${testid}-no-company`}>
        <div data-testid={`${testid}-no-company-note`}>{t.body("pipeline.card.no_company")}</div>
        {isPublishedToCollective ? (
          <div data-testid={`${testid}-published-without-company`}>{t.body("pipeline.card.published_no_company")}</div>
        ) : null}
        <a
          href="/collective/partner/add-portfolio-company"
          className="underline text-[color:var(--cv-color-primary)]"
          data-testid={`${testid}-add-company-link`}
        >{PIPELINE_ADD_COMPANY_LINK_TEXT}</a>
      </div>
    );
  }

  /* CAUSES 2 and 3. A verdict is stated ONLY when both lists were actually
     read. `isSuccess` plus a real array is required: a resolved query with an
     unrecognised body must not be read as an empty list, or every legitimate
     deal would be relabelled an orphan by a payload change. */
  const portfolioRows = portfolioQ.isSuccess && Array.isArray(portfolioQ.data?.portfolio) ? portfolioQ.data!.portfolio! : null;
  const clientRows = clientsQ.isSuccess && Array.isArray(clientsQ.data?.clients) ? clientsQ.data!.clients! : null;

  const stillLoading = portfolioQ.isPending || clientsQ.isPending;
  let verdict = stillLoading ? PIPELINE_PRESENCE_LOADING : t.body("pipeline.card.lists_unread");
  if (portfolioRows && clientRows) {
    const inPortfolio = portfolioRows.some((r) => r?.companyId === companyId);
    const inClients = clientRows.some((r) => r?.companyId === companyId);
    verdict = inPortfolio || inClients ? t.body("pipeline.card.linked_listed") : t.body("pipeline.card.linked_not_listed");
  }

  return (
    <div className="mt-2 text-[10px] leading-tight text-[var(--cv-color-text-muted)]" data-testid={`${testid}-with-company`}>
      <div data-testid={`${testid}-presence-verdict`} aria-busy={stillLoading || undefined}>{verdict}</div>
    </div>
  );
}

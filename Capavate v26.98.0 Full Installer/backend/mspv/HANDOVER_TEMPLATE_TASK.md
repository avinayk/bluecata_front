# Handover: Template Library task for Capavate's Managed SPV/Fund product line

Prepared 6 November 2026 for the task that will build the legal document templates. Paste this whole document into the new task as its opening instruction, and attach the files listed in section 2.

---

## 1. Your role and objective

You are the drafting lead for the legal document template library of Capavate's managed SPV/fund product line. Capavate is a private-market platform on which Consortium Partners (professional firms) form and administer investment vehicles that invest into founders' funding rounds. The platform will generate documents from templates you produce, show them to the parties as watermarked "template copies" with every value highlighted by who supplied it, release a clean final version after the responsible party's counsel signs off, and record the executed copy after the parties sign off-platform.

Your objective is to deliver importable template packages, to institutional-investor grade and global best practice, for the vehicle forms listed in section 4, using only the variable catalogue the platform defines, in the package format the platform will import. You are not building software and you are not changing the platform; the platform's build is a separate task that is already specified.

## 2. Inputs you are given (read all of them before drafting)

1. `TEMPLATE_LIBRARY_BUILD_BRIEF.md` — the specification. Read it end to end. Sections you will use most: 2 (what the platform has), 4 and 5 (what every document must contain), 6 (the variables catalogue and placeholder syntax), 7 (drafting and review standards), 8 (package format), 10 (checklist).
2. The source templates: the BluePrint Catalyst SPV/Fund Program release of 4 November 2026, twenty shared files plus `RELEASE-MANIFEST-US-CA-4-Nov-2026.docx`, `README-SHARE-CA-Manifest.docx` and `README-SHARE-US-Manifest.docx` (folder `templates/source_2026-11-04/`). Verify every file's SHA-256 against the release manifest before you start. These are the only drafts you may start from; earlier drafts are superseded.
3. This handover.

You do not need the platform's engineering build document. The brief restates everything from it that you need. If the brief does not answer a question, ask rather than assume.

## 3. Decisions already made (do not reopen them)

- Documents are executed off-platform. The platform produces template copies and a clean final version; the parties sign by wet ink or their own e-signature tool; the administrator uploads the executed copy. Do not draft anything that assumes platform signing, click-wrap acceptance of an agreement, or Capavate as a signing party.
- Capavate is not a party to any vehicle document except where "Capavate Administration" is chosen as administrator of record, in which case the party is the variable `administrator.legal_name` under the administration services agreement. Capavate never verifies investor eligibility, never gives legal advice and never certifies signatures; the documents must not say or imply otherwise.
- Party names are variables, never fixed. No template may contain "BluePrint Catalyst Limited", "Capavate" as a party name, any firm's name, address or logo. The manager is `manager.legal_name`, the general partner `gp.legal_name`, the administrator `administrator.legal_name`, the platform `platform.name`. "Wholly owned by" and "operates the Capavate platform" become conditional blocks or are removed.
- Founders never run vehicles. The founder's company is the investee (`company.*`); the founder may download the documents where the company is a party; no template gives a founder a GP, manager or administrator role, and no voting option lets a founder vote the vehicle's whole block. The portfolio voting policy has exactly three values (section 6.5 of the brief, `vehicle.portfolio_vote_policy`).
- The variables catalogue is fixed by the platform's code. You may not invent, rename or re-type a key. Needs that the catalogue does not meet go into `requested_variables.md` in your package with the plain-English meaning, the source it should have, and the document that needs it. The platform owner decides whether it becomes a wizard field or a record.
- Nothing you deliver is signing-grade until a named lawyer admitted in the governing jurisdiction has reviewed it and the review is recorded in the package. Mark everything "approved-candidate" at most.
- Priorities and order: Ontario limited partnership and Ontario corporation first, with the cross-cutting and deployment sets for an Ontario company; then Delaware limited partnership and Delaware LLC (with series schedule), the Delaware deployment set and the cross-border annex. Other jurisdictions are not in scope.

## 4. Deliverables

Four packages, each a zip in the format of brief section 8, delivered in this order:

1. `templates_ontario_lp_v1.zip` — the converted and completed Ontario LP set (brief 4.1), plus the cross-cutting set (brief 5.1, 5.2, 5.4 data extracts, 5.5 is not needed for a purely Ontario vehicle) and the deployment set for an Ontario company (brief 5.3).
2. `templates_ontario_corporation_v1.zip` — the new Ontario corporation set (brief 4.2); cross-cutting and deployment documents are shared with package 1 and referenced, not duplicated.
3. `templates_delaware_lp_v1.zip` — the converted and completed Delaware LP set (brief 4.3), the US cross-cutting documents, the deployment set for a Delaware company (NVCA and Y Combinator post-money SAFE bases) and the cross-border annex (brief 5.5).
4. `templates_delaware_llc_v1.zip` — the new Delaware LLC set with the series schedule (brief 4.4).

Each package contains, per brief section 8: `manifest.json`; one DOCX and one JSON manifest per template under `templates/`; at least three fixtures per template under `fixtures/` (minimal, full, deliberately incomplete with the expected missing-value list); the rendered PDF of each fixture under `renders/`; a counsel review record per template under `review/`; `requested_variables.md`; `README.md` stating what is approved-candidate and what is not, with the open counsel gates.

Template keys: `<jurisdiction_code>.<legal_form>.<document_kind>` using the codes in the brief (`canadian_lp`, `delaware`; `ontario_lp`, `ontario_corporation`, `delaware_lp`, `delaware_llc`; document kinds from brief sections 4 and 8).

## 5. How to do the conversion of the existing packs (both jurisdictions)

1. Verify hashes. Open each file and list every bracket token: `[VEHICLE NAME]`, `[●]`, `[INITIAL LIMITED PARTNER]`, `[Portfolio Company]`, `[REGISTERED DEALER]`, `[GENERAL PARTNER COUNSEL]`, `[NAME OF ENTITY]`, bracketed defaults such as `[default: 2%]`, `[12]`, `[24]`, and every tick-box option.
2. Map each token to a catalogue key from brief section 6. Schedule A items A1 to A37 map one-for-one to `vehicle.*` keys whose Schedule A slot is printed in the brief's table (for example A9 minimum commitment and increment are `vehicle.min` and `vehicle.incr`; A13 default loan is `vehicle.dl_rate.a`, `.b`, `.c`; A24 thresholds are `vehicle.special`, `vehicle.ordinary_written`, `vehicle.quorum`; A30 regulatory basis is `vehicle.ca_exempt`, `vehicle.ca_class`, `vehicle.ca_ifm`, `vehicle.ca_dealer`, `vehicle.ca_resident` in Ontario and `vehicle.us_exempt`, `vehicle.us_ica`, `vehicle.us_adviser`, `vehicle.us_erisa` in Delaware).
3. Tick-box options become conditional blocks on the wizard's option values (for example `{{#if vehicle.closing_method == "par"}} … {{/if}}`); where the brief's table does not list the option values for a key, record the key in `requested_variables.md` with the question "which option values does this key take" and leave the block with both alternatives marked.
4. Bracketed defaults become manifest defaults (`defaults[]` with `chosen_by: counsel`), not text.
5. Add Schedule A items A38 to A47 from the wizard's candidate slots (brief section 2.6: GP commitment, minimum first closing and long-stop, funds handling, oversubscription, term, side letters, conflicts, valuation, in-kind, recycling) and add the portfolio voting policy as a Schedule A item, so that the agreement and the wizard read the same way.
6. Keep the Schedule A-1 Series Designation and Modes A, B and C; the platform's vehicle types are single-deal, pooled and multi-asset.
7. Replace every sponsor reference with the party variables (section 3 above). Check the privacy notice, allocation policy, valuation policy and term sheet as well as Documents 1 to 4; they all carry the sponsor name.
8. Move the drafting notes and counsel gates (for example Document 3 §9.2) out of the template text and into the package's review record as open items.
9. Fix anything the 4 November READMEs still flag; the risk annex is a stop-gap and must become the full disclosure document specified in brief 4.1 item 9.
10. Render every template with the three fixtures and read the result. A template copy must show highlighted values and named blanks; the renders in your package are static PDFs you produce yourself (any DOCX-to-PDF tool), since the platform's renderer does not exist yet; their purpose is to let reviewers read the filled result.

## 6. How to draft the new sets (Ontario corporation, Delaware LLC, deployment and cross-cutting documents)

Follow brief sections 4.2, 4.4, 5.1 to 5.5 clause by clause; each numbered item is a required document, and each "must contain" list is the minimum content. Use the same Schedule A structure and the same variables so that a corporation's unanimous shareholder agreement and an LP's agreement are parameterised identically where the concept is the same (thresholds, drag, fees, reporting, valuation, term, voting policy). Use recognised model documents as bases where the brief names them (ILPA model LPA for economics and governance transparency, IPEV for valuation, CVCA and NVCA for deployment instruments, Y Combinator post-money SAFE, the AngelList roll-up vehicle structure for the founder-initiated voting policy), adapting them to the catalogue rather than copying them.

## 7. Standards you must meet (summary of brief section 7)

Plain English; defined terms once; Word native numbering; no tracked changes, comments or hidden text; Schedule A in slot order with the slot codes shown; every amount, percentage, day count and date a variable; no typed figures anywhere including the Fee Book scenarios; no firm names or logos; document-kind code in each manifest; a review record per version with the reviewing lawyer's name, firm, admission, date, scope, known gaps and open questions; fixtures that render with no unknown placeholders; the incomplete fixture's expected missing-value list stated.

## 8. What you must not do

- Do not change, rename or add catalogue keys; do not use placeholders outside the syntax in brief 6.1 (no arithmetic, scripting or external references).
- Do not add a signing step, consent-by-click, or any "the platform verifies" language.
- Do not give legal advice in the documents or in your README; record positions as counsel's to confirm.
- Do not leave any sponsor name, Hong Kong reference, or "operates the Capavate platform" sentence in a template.
- Do not produce an Ontario corporation or Delaware LLC document by renaming an LP document; the forms differ in kind (shares and directors, not units and a GP).
- Do not deliver a package without fixtures, renders and review records.

## 9. Questions to resolve with counsel (carry them into each review record)

Ontario: investment fund classification and IFM registration position for a partner-administered single-company vehicle and for a pooled vehicle; dealer registration where units are sold by the partner; accredited-investor categories to offer by default; Form 45-106F9 handling for individual accredited investors; Quebec investors and language; PIPEDA notice wording for cross-border processing; corporation share-class design for a manager profit share and the capital dividend account mechanics; OBCA audit exemption consent; T5013 and T2 reporting language.

Delaware: Rule 506(b) versus 506(c) default and verification method wording; 3(c)(1) count and the qualifying venture capital fund threshold; exempt reporting adviser position of the manager; ERISA 25 percent language; bad actor questionnaire scope; partnership representative; §1446 withholding on foreign partners; series LLC inter-series shield language; the Canada–US treaty hybrid-entity point for Canadian investors in an LLC (the annex should steer Canadian investors to the LP form unless counsel advises otherwise); state notice filing list; current status of federal beneficial ownership reporting for domestic companies.

Both: side letter and most-favoured-nation mechanics; GP removal thresholds; key person; clawback and escrow; the administration services agreement's limitation of liability and "no verification" statement; the deployment instruments' consistency with each jurisdiction's model forms; the founder acceptance's status as a company resolution versus a letter.

## 10. How to report back

1. Before drafting: a short plan listing the template keys you will deliver per package, the mapping of every bracket token to a catalogue key (as a table), and any catalogue gaps you already see.
2. Per package: the zip, plus a one-page summary of what is approved-candidate, what is draft, and the open counsel gates.
3. At the end: a consolidated `requested_variables.md` across all packages and a list of every assumption you made with its effect on the documents.
4. Return everything to the Capavate project under `managed_spv_fund/templates/`. The packages will be imported through the platform's admin Templates page once the registry is live; nothing is loaded by hand.

## 11. Glossary (so the documents and the platform use the same words)

Vehicle: the SPV or fund. Managed tier: the platform's administration mode for a vehicle. Administrator of record: the party that administers the vehicle (sponsoring Consortium Partner, Capavate Administration, or a named Consortium Partner). Template copy: a watermarked, source-highlighted draft rendered from the parties' answers, not for execution. Final version: the clean render released after sign-off, for execution off-platform. Sign-off: the recorded statement by a party's counsel (or the party's own attestation) that the filled document may be issued. Executed copy: the signed document uploaded by the administrator and hashed. Deployment: the vehicle's investment into the founder's round. Founder-initiated vehicle: a vehicle requested by a founder and formed and administered by a Consortium Partner; the founder is never GP, manager or administrator. Schedule A: the configuration schedule of the constitution document, slot codes A1 to A47. Fixture: a sample set of variable values used to test-render a template.

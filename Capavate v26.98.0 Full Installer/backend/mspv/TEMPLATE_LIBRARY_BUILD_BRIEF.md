# Capavate Managed SPV/Fund — Template Library Build Brief

Purpose: a self-contained brief that another task can take away and use to build the legal document templates for Capavate's managed vehicles, to institutional-investor grade and global best practice, in a form that can be imported into the platform's template registry and later maintained from the admin area. Everything in sections 1 to 3 is verified against the code at commit ebe93be (v26.80.0) and the live bundle (v26.79.0) on 6 November 2026. Sections 4 to 9 are the specification the template-building task must meet.

Companion: `MANAGED_SPV_FUND_BUILD_DOCUMENT.md` version 2.1 (Part E, E5; work items W1-11, W1-12, W2-07, W4-03; decisions D-24 and D-27). This brief does not change that document's scope; it describes the content that will be loaded into the registry the build creates.

Standing rules for the template-building task: plain English in every document; no firm names inside any template (parties are variables); nothing is signing-grade until a named lawyer in the governing jurisdiction has reviewed it and the review is recorded; Capavate authors no legal wording itself; every number in a template is a variable or a counsel-chosen default that is marked as such.

---

## 1. Can the templates be updated for future use?

Yes, and this is a design requirement rather than an afterthought. The registry is versioned and admin-maintained (build document W1-11):

- A template is a row in `document_template` keyed by jurisdiction, legal form and document kind, with a version number, a title, the uploaded DOCX, the list of placeholders it uses, the preparing firm (`source_label`), the counsel reference and review date, and a status of `draft`, `approved` or `retired`.
- Uploading a new file for the same key creates a new version; previous versions are never deleted or overwritten, because every generated document instance pins the version it was rendered from and its content hash.
- Upload validates every placeholder against the variables catalogue (section 6) and refuses unknown ones, so a template can never ask for a value the platform does not hold.
- A version becomes usable for issuing documents only when an admin records counsel's approval (name, firm, date, reference). Template copies may render from a draft version because they are watermarked and not for execution; the final version and issue require an approved version.
- Retiring a version stops new renders; existing instances are unaffected.
- The admin Templates page shows a jurisdiction-by-form coverage grid, the validation report for each upload, and (added by this brief, see section 9) a test render against the template's fixture, an effective-from date, a changelog note per version, and a side-by-side placeholder diff between versions.

So the workflow the owner asked for is: the other task produces a package (section 8); an admin uploads it through the Templates page; validation and a test render run; counsel approval is recorded; the version is activated. Later improvements repeat the same steps and produce a new version. No release is needed to change a template.

## 2. What the platform has today (verified)

### 2.1 Jurisdictions

The engine's strict jurisdiction enum has sixteen persisted codes (`shared/spvEngine.ts:82–95`): `delaware`, `cayman`, `bvi`, `canadian_lp`, `united_kingdom`, `singapore`, `luxembourg`, `ireland`, `hong_kong`, `uae`, `jersey`, `guernsey`, `netherlands`, `mauritius`, `australia`, `other`. The wizard offers all sixteen (`shared/spvWizardCatalogue.ts:232, 274`). Document and compliance logic distinguishes only three branches: `delaware` (US wording, Form D, blue sky), `canadian_lp` (Canadian wording, Form 45-106F1, F9) and a neutral branch for everything else (`shared/spvWizardDocuments.ts:7–8, 68`).

The display layer separately offers fifteen countries with entity-structure dropdowns (`SPV_JURISDICTION_ENTITY_STRUCTURES`, `shared/spvEngine.ts:258–274`); for Canada these are "Limited Partnership", "Corporation (Inc.)", "Ontario LP", "Other"; for the United States "Delaware LLC", "Delaware LP", "Delaware Series LLC", "Delaware C-Corp", "Other". This is display metadata stored as free text on `terms.legalEntityStructure`; it does not drive documents.

### 2.2 Legal forms

A `legal_form` column exists on `spv` (migration 0214) with coded values only for the tax-reporting jurisdictions added in wave 179 (`shared/spvLegalForm.ts:67–110`): Singapore (limited partnership, variable capital company), Ireland (investment limited partnership, regulated fund), Australia (ordinary partnership, corporate limited partnership, AMIT), UAE (three partnership variants), Jersey (partnership, LLC, company), Guernsey (limited partnership, company, collective investment vehicle), Luxembourg (limited partnership, corporate vehicle). There are no coded legal forms for Delaware or Canada today; the build document's W1-02 adds `ontario_corporation`, `ontario_lp`, `delaware_llc`, `delaware_lp`.

### 2.3 Vehicle types

Three (`SPV_TYPE_OPTIONS`, `shared/spvWizardCatalogue.ts:233–237`): single-deal SPV, pooled fund, multi-asset vehicle. The wizard's "deal" answer maps these onto the engine's `spvType` and mandate mode.

### 2.4 Document kinds and checklist rows

The engine knows 34 document types (`shared/spvEngine.ts:1388–1405`): `formation`, `operating_agreement`, `subscription`, `formd`, `blue_sky`, `kyc`, `tax`, `management_agreement`, `fee_book`, `fee_letter`, `gp_kit`, `initial_lp_record`, `bank_confirmation`, `bo_register`, `investor_deck`, `allocation_confirmation`, `regulatory_filing`, `gp_shareholders_agreement`, `gp_constitution`, `tax_registration`, `offering_memorandum`, `side_letter_template`, `escrow_or_admin_agreement`, `f9_risk_acknowledgement`, and ten `evidence_*` types. The wizard's checklist builds 18 to 21 rows from them (`shared/spvWizardDocuments.ts:50–78`), all "upload" or "external"; the wording is limited-partnership-centric (Declaration or Certificate of Limited Partnership, LPA, GP kit, initial limited partner record) and a corporation has no rows of its own.

### 2.5 Templates on the platform

None. The platform generates no legal document today and says so (`shared/spvWizardDocuments.ts:4–9`). Six server PDF paths exist (invoice, term sheet, cap table, investor statement, dataroom sample, markdown helper) and PDFKit is a dependency; there is no DOCX merge library and no placeholder engine (`findings/addendum_documents_findings.md`).

### 2.6 Templates the owner holds outside the platform: the 4 November 2026 release (the baseline for this brief)

The owner's current set is the BluePrint Catalyst SPV/Fund Program release of 4 November 2026 (release manifest `RELEASE-MANIFEST-US-CA-4-Nov-2026.docx`, with per-pack READMEs). It supersedes the earlier four-document drafts. The shared (investor-facing) packs are, per jurisdiction, ten files; the INTERNAL review files listed in the manifest (closing checklists, per-document reviews, consolidated review, normalisation crosswalk, executive summaries, calculator review) are the owner's and counsel's and are not attached here. Copies of the shared files are staged in this project under `managed_spv_fund/templates/source_2026-11-04/` with the manifest's SHA-256 values so the template task starts from exactly these bytes.

| File (SHARE-CA, Ontario; SHARE-US, Delaware has the same ten) | Status per the README | What it covers |
|---|---|---|
| Document 1 Limited Partnership Agreement Template (Ontario 53,656 bytes; Delaware 55,092) | Tier 0 repaired 4 Nov 2026: numbering, resolution definitions, removal mechanics, merge artefacts | master LPA; Schedule A items A1 to A37; Schedule A-1 Series Designation for Mode C; structure Modes A (single), B (pooled), C (series); notices, capital call notice and signature pages |
| Document 2 Subscription Agreement and Investor Questionnaire | spacing artefact fixed | subscription, representations, accredited-investor questionnaire, Part II risk acknowledgement |
| Document 3 Management Agreement and Manager Fee Schedule | cover approval standard corrected to Special Resolution; artefacts fixed | manager services, standard of care, fee options (fixed, carry, hybrid), allocation policy reference (Section 5.1), counsel gates in 9.2 |
| Document 4 Fee, Expense and Scenario Book | as-at date note; Part E valuation policy pointer | fee lines, expense allocation, scenarios, budget |
| Risk Factors and Conflicts Annex | new draft; described as a stop-gap until a full disclosure document exists | investment, structure, regulatory and conflict risks; acknowledged in Document 2 |
| Subscription Pack Supplement | new draft | Parts A to J: registration-status acknowledgement, risk annex acknowledgement, series acknowledgement, PIPEDA privacy notice and consent (Ontario), e-delivery consent, Form 45-106F1 information, beneficial ownership, tax-residency forms (RC518 to RC521), source of funds, signature blocks by investor type |
| Term Sheet (two pages) | new draft | summary of principal terms for investors |
| Investment Allocation Policy (shared US and CA) | new | allocation across vehicles, referenced by Document 3 §5.1 |
| Valuation Policy (shared US and CA) | new | IPEV-based fair value and NAV, adopted under LPA 8.8, Document 4 Part E |
| Fee and Expense Calculator v2.0 (xlsx, shared) | recalculated; Waterfall, Equalisation and Series Allocation sheets added | working model behind Document 4 |

Facts about the release that the template task must work from:
- Every file still names the sponsor: the manager is "BluePrint Catalyst Limited, a company incorporated in Hong Kong", the general partner is "[VEHICLE NAME] GP Inc." (Ontario) or "[VEHICLE NAME] GP, LLC" (Delaware), "wholly owned by BluePrint Catalyst Limited"; the privacy notice refers to the Manager in Hong Kong and the Capavate platform; the allocation policy says the Manager operates the Capavate platform. All of these become variables (`manager.legal_name`, `gp.legal_name`, `administrator.legal_name`, `platform.name`) and the ownership sentence becomes a conditional block, because on Capavate the manager is the Consortium Partner's or Capavate's entity, not BluePrint.
- Placeholders are bracket tokens, not catalogue keys: `[VEHICLE NAME]` (16 uses in the LPA), `[●]` (56), `[INITIAL LIMITED PARTNER]`, `[Portfolio Company]`, `[REGISTERED DEALER]`, `[GENERAL PARTNER COUNSEL]`, bracketed defaults such as `[default: 2%]`, `[12]`, `[24]`, and tick-boxes for options. Section 6 gives the key each must become; the conversion is mechanical for the Schedule A items because the wizard carries the same A-codes.
- Schedule A runs A1 to A37; the wizard already holds candidate items A38 to A47 (GP commitment, minimum first closing and long-stop, funds handling, oversubscription, term, side letters, conflicts, valuation, in-kind, recycling) that the LPA does not yet have as slots. The template task adds them to Schedule A so the wizard and the agreement read the same way.
- Every file carries "requires review by Ontario [or Delaware] securities counsel before first use"; Document 3 §9.2 lists the open counsel gates (Hong Kong SFC licensing of a manager operating from Hong Kong among them). None of this is signing-grade.
- Coverage is limited partnership only, both jurisdictions. There is no corporation or LLC pack, no administration services agreement, no side letter template, no resolutions or closing memorandum templates, no transfer or wind-down instruments, no deployment set (SAFE, share subscription, note, founder acceptance, information-rights letter) and no cross-border annex. The risk annex is a stop-gap and not yet the full disclosure document section 4.1 item 9 asks for.

### 2.7 Summary of coverage

| Jurisdiction and form | In the engine enum | Coded legal form | Document logic | Templates on platform | Drafts held by owner |
|---|---|---|---|---|---|
| Ontario limited partnership | `canadian_lp` | after W1-02 | Canadian branch | none | 4 Nov 2026 pack, ten files, draft |
| Ontario corporation | `canadian_lp` (shared code) | after W1-02 | none (LP-centric rows) | none | none |
| Delaware limited partnership | `delaware` | after W1-02 | US branch | none | 4 Nov 2026 pack, ten files, draft |
| Delaware LLC (including series) | `delaware` | after W1-02 | US branch (LP wording) | none | none |
| Cayman, BVI, UK, Singapore, Luxembourg, Ireland, Hong Kong, UAE, Jersey, Guernsey, Netherlands, Mauritius, Australia | yes | seven of them, tax-only | neutral branch | none | none |

## 3. What the programme needs, in priority order

The build document's launch sequence is Ontario first (Wave 1), Delaware in Wave 4, other jurisdictions only when a partner needs one (data-only jurisdiction packs, W2-11 and W4-02). The template library follows the same order:

- Priority 1 (needed for the first live managed vehicle): Ontario limited partnership full set; Ontario corporation full set; the cross-cutting set (section 5); the deployment set (section 5.3) for an Ontario company.
- Priority 2 (Wave 4): Delaware limited partnership full set; Delaware LLC full set, with a series-LLC schedule; the deployment set for a Delaware company; cross-border annex for Canadian investors in a Delaware vehicle.
- Priority 3 (on demand): any other enum jurisdiction, starting from the neutral-branch document list and a jurisdiction-specific annex. Not part of this brief beyond the structure in section 4.5.

The owner's 4 November 2026 Ontario LP and Delaware LP packs (section 2.6) are the starting material for those two forms once the named party is replaced by variables, the bracket tokens become catalogue keys, Schedule A gains A38 to A47 and the open counsel gates are closed; the Ontario corporation and Delaware LLC sets are drafted new. All four sets must be produced to the same standard and the same variable catalogue so that the platform's checklist, requirement rules and closing evaluator behave identically across forms.

## 4. Documents by vehicle form: what each must contain

The lists below are the specification for counsel. "Must contain" items are clause-level requirements drawn from established institutional practice (ILPA Principles 3.0 and the ILPA model limited partnership agreement for economics and governance transparency; IPEV valuation guidelines for valuation policy; NVCA and CVCA model documents for the deployment instruments; the AngelList roll-up vehicle structure for the founder-initiated voting policy). Where a statute is named, the drafter must confirm the current text; this brief does not replace legal research.

### 4.1 Ontario limited partnership (Limited Partnerships Act (Ontario), with a corporate general partner under the OBCA or CBCA)

Constitution and formation
1. Declaration of limited partnership (Form 3 under the Act) data sheet: name (must end with "Limited Partnership" or "LP"), general partner name and address, principal place of business, business activity. Rendered as a filing data sheet, not as the filing itself (the filing is made by counsel or the partner; the platform records the registration number and date).
2. Limited Partnership Agreement with Schedule A. Must contain: formation and name; term and dissolution triggers (fixed term with extensions or auto-dissolution after the last disposition, per `vehicle.term` and `vehicle.auto_dissolve`); purpose and mandate (single deal, pooled or multi-asset, with the investment restrictions in Schedule A); capital contributions, units, issue price, commitments, initial funding percentage and capital calls with notice days and default remedies (interest, cure period, forfeiture or buy-out, `vehicle.dl_rate`, `vehicle.default_cancel`); subsequent closings and the equalisation charge (`vehicle.closing_method`, `vehicle.eq_basis`, `vehicle.eq_rate`); allocations and distributions with the waterfall (return of capital, preferred return, catch-up, carried interest, carry basis, recycling, in-kind, `vehicle.carry`, `vehicle.carry_basis`, `vehicle.pref`, `vehicle.catchup`, `vehicle.recycling`, `vehicle.inkind`); clawback and escrow for carried interest; management and limited partners' non-participation in control (the Act's loss-of-limited-liability rule); GP powers, standard of care and the liability floor (`vehicle.liability_floor`), indemnification and its exclusions, insurance; conflicts of interest and the LPAC (`vehicle.conflicts`, `vehicle.lpac`); fees and expenses by reference to the Fee, Expense and Scenario Book, organisational expense cap (`vehicle.org_cap`), broken-deal costs (`vehicle.broken_deal`), fee offsets (`vehicle.fee_offsets`), reserve (`vehicle.reserve`); borrowing limits (`vehicle.borrow_pct`); voting thresholds, quorum, written resolutions (`vehicle.special`, `vehicle.ordinary_written`, `vehicle.quorum`); GP removal for cause and without cause (`vehicle.removal`); key-person provisions (`vehicle.key_person`); transfers and the GP consent regime, right of first refusal where chosen (`vehicle.transfers`); drag-along (`vehicle.drag`); books, records, accounting standard, audit and reporting cadence (`vehicle.acct`, `vehicle.audit`, `vehicle.fs_days`, `vehicle.reporting`); valuation policy (`vehicle.valuation`, IPEV); tax matters including the T5013 partnership information return, allocation of income for tax, withholding on non-resident partners, and a confidentiality and privacy clause referencing PIPEDA; side letters and most-favoured-nation treatment (`vehicle.side_letters`); electronic delivery; the portfolio voting policy for shares the vehicle holds in the company (`vehicle.portfolio_vote_policy`, three permitted values, no founder option); amendment thresholds; governing law Ontario, dispute resolution; execution by counterparts.
3. Schedule A, configuration variables: the full slot list A1 to A47 (section 6) with the counsel-chosen default for each where the wizard offers one, and the sentence "This Schedule is completed from the information entered on the platform; blank items are to be completed by hand before signing."
4. Initial limited partner record and withdrawal: the initial LP's subscription for one unit and withdrawal on the first closing (`vehicle.initial_lp_name`).
5. GP kit: organisational resolutions of the general partner authorising the partnership, the LPA, the bank account mandate (`vehicle.bank_*`), the officers who sign, and the indemnity; directors' and officers' insurance statement (`vehicle.insurance`).
6. GP constating documents list (constitution or by-laws, shareholders' agreement where several people own the GP): checklist items only; not templated here because they belong to the GP entity, not the vehicle.

Investor documents
7. Subscription Agreement and Investor Questionnaire. Must contain: the subscription (amount, units, currency, payment instructions by reference to the vehicle's recorded bank account, never typed into the document); representations and warranties of the subscriber; the Canadian exemption representations with the accredited investor categories of NI 45-106 s.1.1 and s.2.3 as a tick-list, the minimum amount exemption, the private issuer and family, friends and business associates exemptions where chosen (`vehicle.ca_exempt`); the Form 45-106F9 risk acknowledgement requirement for individual accredited investors (the form itself is a prescribed form and is a separate document instance, section 5.4); residency and the all-Canadian-residents statement (`vehicle.ca_resident`); beneficial ownership, politically exposed person and sanctions declarations; FATCA and CRS self-certification by reference (section 5.4); privacy consent and electronic delivery consent (`vehicle.edelivery`); the risk acknowledgement (Part II) listing the vehicle's selected risk keys and free-text risks (`vehicle.deal_risk_keys`, `vehicle.deal_risks`); acknowledgement of fees and expenses by reference to Document 4; acknowledgement of the portfolio voting policy and, where a proxy to the company is chosen, the disclosure sentence; power of attorney to the GP for the partnership filings; the Quebec language clause where any investor is a Quebec resident (`vehicle.french`); acceptance block for the GP; schedule for entity investors (authorised signatory, constating documents list, beneficial owners).
8. Side letter template with the most-favoured-nation mechanics and the list of permitted side-letter subjects.
9. Risk factors and conflicts of interest disclosure (the 4 November release's annex is the stop-gap; this is the full document): vehicle-level risks, company-specific risks (from the founder's round data), conflicts (GP and manager roles, fees, allocation, administrator of record and its relationship to the platform, any finder's fee `vehicle.finders`), no-regulatory-review statement, resale restrictions and hold periods under NI 45-102, statutory rights of action where applicable, forward-looking statement caution.
10. Offering memorandum or deal summary wrapper, only where the manager elects to produce one or where a chosen exemption requires it (`vehicle.marketing`, `vehicle.ca_exempt`); otherwise the checklist row stays "not needed".
10a. Retained from the 4 November release as library documents in their own right: the two-page term sheet (document kind `term_sheet`, rendered from the same variables as Schedule A so it can never disagree with the LPA), the subscription pack supplement (`subscription_supplement`, with its Parts A to J as conditional blocks: Quebec, series, dealer, entity subscriber), the investment allocation policy (`allocation_policy`) and the valuation policy (`valuation_policy`), each with the sponsor name replaced by variables.

Manager and administrator documents
11. Management agreement (where the manager is not the GP): services, standard of care, liability floor, fees by reference to the Fee Book, fee offsets, expenses, term and termination, key persons, professional indemnity cover (`vehicle.pi_cover`, `vehicle.pi_amount`), confidentiality, non-exclusivity and allocation policy, compliance with the registration position recorded (`vehicle.ca_ifm`, `vehicle.ca_dealer`).
12. Fee letter (where fees were negotiated offline, recorded as external evidence; a template for the letter is useful but optional).
13. Fee, Expense and Scenario Book: every fee line M1 to M10 (`vehicle.m1` to `vehicle.m8`, platform and launch fees as recorded), who pays and when, the organisational expense cap and reserve, worked scenarios at three outcomes (loss, base, strong) showing gross and net to investors with the waterfall applied, the budget. All figures come from variables; no number is typed.
14. Administration services agreement: between the vehicle (or the GP) and the administrator of record (`administrator.legal_name`): scope (register, capital accounts, statements, filings calendar, minute book, tax package preparation, distributions processing), standard of care, limitation of liability, data handling and privacy, the statement that the administrator does not verify investor eligibility (the GP does), term, fees (zero where the sponsor self-administers), termination and hand-over.

Closing and after
15. Closing memorandum: parties, documents executed with their content hashes, conditions satisfied, commitments admitted, units issued, bank confirmation reference, resolutions passed, filings due and dates.
16. Resolutions: admission of limited partners; subsequent closing; capital call; distribution; transfer approval; GP removal and replacement; amendment; dissolution and wind-down; each with the approval threshold variable.
17. Transfer instrument and admission deed for a transferee.
18. Wind-down plan and final distribution statement outline.

### 4.2 Ontario corporation (Business Corporations Act (Ontario))

Why a corporation at all: some founders and small angel groups prefer a holding corporation (no partnership information return, familiar governance, possible capital dividend account treatment on exits), and the owner's business plan contemplates it. Its documents are different in kind from the LP's; the platform's checklist today has none of them.

Constitution and formation
1. Articles of incorporation data sheet (name, registered office, directors, share classes and rights, restrictions on transfer, other provisions): rendered as data for counsel's filing; the platform records the Ontario Business Number and incorporation date.
2. By-law No. 1 (general by-law): directors, officers, meetings, signing authority, banking, indemnity, records, electronic meetings and e-signature permissions.
3. Share terms: one class of voting participating shares for investors is the simplest institutional-grade design; where a manager "carry" is wanted, a separate class of participating non-voting shares with a distribution preference ordering that replicates the waterfall, or a bonus mechanism in the unanimous shareholder agreement. Counsel chooses; the template parameterises the chosen design.
4. Unanimous shareholder agreement. Must contain: purpose and mandate; funding and share issuance at the recorded price; director appointment and the manager's role (an unanimous shareholder agreement may restrict directors' powers); reserved matters and thresholds (`vehicle.special`, `vehicle.quorum`); transfer restrictions, right of first refusal, drag-along (`vehicle.drag`) and tag-along; distribution policy (dividends and returns of capital in the waterfall order, with the capital dividend account election where applicable); fees and expenses by reference to the Fee Book; conflicts and the advisory committee; information rights and reporting; valuation policy; term and dissolution; portfolio voting policy for shares the corporation holds in the company; dispute resolution; governing law Ontario.
5. Organisational resolutions of the directors and the sole incorporator: adoption of by-laws, issuance of shares, officers, auditor or exemption from audit (OBCA s.148 consent of all shareholders), banking, fiscal year end (`vehicle.fye`), register of individuals with significant control.
6. Registers to be kept (rendered from platform records at closing): securities register, directors' register, officers' register, register of individuals with significant control; shareholder ledger.

Investor documents
7. Share subscription agreement and investor questionnaire: as 4.1 item 7 with corporate wording (shares, not units; no partnership power of attorney; the unanimous shareholder agreement joinder in place of the LPA accession).
8. Side letter template, risk factors and conflicts disclosure, optional offering memorandum wrapper: as 4.1 items 8 to 10.

Manager and administrator documents
9. Management agreement with the corporation (the manager is never a director in a corporate form unless counsel so designs); fee letter; Fee, Expense and Scenario Book with corporate tax lines (T2, capital gains inclusion, refundable taxes where relevant); administration services agreement: as 4.1 items 11 to 14 adapted.

Closing and after
10. Closing memorandum; directors' and shareholders' resolutions (share issuance at each closing, dividends, capital dividend election T2054 data, redemptions, transfers, amalgamation or dissolution); share transfer form and transferee joinder; dissolution plan: as 4.1 items 15 to 18 adapted.

### 4.3 Delaware limited partnership (Delaware Revised Uniform Limited Partnership Act, 6 Del. C. §17-101 et seq.)

Constitution and formation
1. Certificate of limited partnership data sheet (name, registered agent and office `vehicle.reg_agent`, GP name and address) and the annual franchise tax note; the platform records the file number and date.
2. Limited Partnership Agreement with Schedule A: as 4.1 item 2, with Delaware law provisions (freedom of contract and the modification of fiduciary duties to the extent permitted by §17-1101, with the implied covenant of good faith preserved; the limited partner safe-harbour activities under §17-303; indemnification and advancement; electronic signatures), US tax provisions (partnership for US federal tax purposes, capital accounts under Treasury Regulations §1.704-1(b), allocations, the partnership representative under the BBA audit rules `vehicle.ptr_rep_*`, withholding under §1446 for foreign partners, K-1 timing, the election under §754 where chosen), the Investment Company Act position (`vehicle.us_ica`: 3(c)(1) with the beneficial-owner count, the qualifying venture capital fund variant, or 3(c)(7) with qualified purchasers), the adviser position (`vehicle.us_adviser`: exempt reporting adviser under the venture capital or private fund adviser exemptions, or registered), ERISA plan-asset limit (`vehicle.us_erisa`, the 25 percent test or VCOC), bad actor disqualification representations for Rule 506(d), the cross-border annex (section 5.5) where any investor is Canadian or otherwise non-US.
3. Schedule A, initial limited partner record and withdrawal, GP kit (LLC agreement of the GP is a GP document; the kit holds the resolutions, banking mandate, indemnity, EIN confirmation reference): as 4.1 items 3 to 6.

Investor documents
4. Subscription Agreement and Investor Questionnaire: as 4.1 item 7 with US wording: Rule 501(a) accredited investor categories as a tick-list with the Rule 506(c) verification method where general solicitation is used (`vehicle.us_exempt`); qualified purchaser and qualified client questions where relevant; US person and FATCA status; W-9 or W-8 collection by reference; ERISA and benefit-plan investor questions; bad actor questionnaire for any 20 percent beneficial owner; state of residence for blue sky notices; e-delivery and privacy (Regulation S-P where applicable).
5. Side letter template; risk factors and conflicts disclosure (including the Investment Company Act and Advisers Act positions in plain English and the no-SEC-review legend); private placement memorandum where 506(b) non-accredited investors are admitted (the checklist already distinguishes this): as 4.1 items 8 to 10.

Manager and administrator documents, closing and after
6. As 4.1 items 11 to 18, with Form D (within 15 days of first sale) and state notice filings on the filing calendar, and K-1 delivery dates in the reporting clause.

### 4.4 Delaware limited liability company, including a series LLC (Delaware Limited Liability Company Act, 6 Del. C. §18-101 et seq.; series under §18-215 and registered series under §18-218)

Constitution and formation
1. Certificate of formation data sheet (and, for a registered series, the certificate of registered series); registered agent; franchise tax note.
2. Operating agreement (manager-managed) with Schedule A: the LLC counterpart of 4.3 item 2. Must additionally contain: manager-managed structure with the manager's authority and the members' non-management; units or membership interests and the capital account mechanics; the series schedule where used (each series with its own assets, liabilities, members, records and the separate-records requirement that preserves the inter-series liability shield; a per-series Schedule A); allocation and distribution waterfall per series; tax classification (partnership by default; the cross-border annex explains why Canadian investors should normally be routed to an LP rather than an LLC, because Canada treats a US LLC as a corporation and the Canada–US treaty's hybrid-entity rule can deny treaty benefits on distributions, a point for counsel to confirm for each vehicle); the Investment Company Act, Advisers Act, ERISA and bad actor provisions as in 4.3.
3. Manager and member resolutions kit, banking mandate, EIN reference: as 4.3 item 3.

Investor documents
4. Subscription agreement and investor questionnaire for membership interests (per series where used); side letter template; risk factors and conflicts disclosure with the series-specific risk that the inter-series shield is untested in some non-Delaware courts; PPM where required: as 4.3 items 4 and 5.

Manager and administrator documents, closing and after
5. As 4.3 item 6, with per-series closing memoranda and resolutions where a series LLC is used.

### 4.5 Other jurisdictions (structure only; not in this brief's deliverable)

Each later jurisdiction follows the same shape: a constitution document with Schedule A, a subscription agreement and questionnaire with the local exemption categories, a disclosure document, management and administration agreements, the Fee Book, resolutions and a closing memorandum, plus a jurisdiction annex (regulator, filings, tax forms, language). The neutral branch of the wizard already lists the generic checklist rows for these. Build them only when a partner needs one, from the data-only jurisdiction pack.

## 5. Cross-cutting documents (all forms)

### 5.1 Administration services agreement
Already specified in 4.1 item 14. One template for all forms with a jurisdiction clause; the party is `administrator.legal_name` and the fee schedule comes from the managed fee plan (`plan.*` variables): formation fee, closing fee, annual administration fee, per-investor onboarding fee, filing fee, distribution processing fee, wind-down fee, each with who pays and when, and the statement that fees are recorded and settled off-platform.

### 5.2 Disclosure, acknowledgement and consent set
Risk factors and conflicts disclosure (per form, 4.x); portfolio voting policy disclosure (one paragraph per permitted value); the template-copy responsibility notice (the text the platform shows on every template copy cover: prepared from your answers, not for execution, review by your counsel required, the party accepts responsibility for the final version); e-delivery consent; privacy notice (PIPEDA for Canada; US state privacy and Regulation S-P where applicable); the founder's acceptance of a vehicle deployment (section 5.3 item 4).

### 5.3 Deployment set (between the vehicle and the founder's company; the founder downloads these)
1. Share subscription agreement for a priced round (Canada: CVCA model subscription agreement as the base; US: NVCA stock purchase agreement as the base), parameterised by the round's recorded terms (`round.*`), with the vehicle as subscriber and the vehicle's legal name on the company's cap table.
2. Simple agreement for future equity (Canada: the Canadian post-money SAFE variants in common use; US: the Y Combinator post-money SAFE), with valuation cap, discount, most-favoured-nation and pro-rata side letter as recorded on the round (`round.instrument`, `round.cap_minor`, `round.discount_pct`).
3. Convertible note, where the round uses one (`round.interest_pct`, `round.maturity_months`, conversion mechanics).
4. Founder acceptance of the vehicle's deployment: the company confirms the vehicle, amount, instrument, administrator of record, voting policy and the conditions; signed by an authorised officer; the platform's W1-19 record is the data source.
5. Information-rights and consent letter: the company agrees to deliver the reports the vehicle passes on to investors (`vehicle.info_rights`), confirms any board or observer rights (`vehicle.fic_rights`), and acknowledges the vehicle's portfolio voting policy.
6. Allocation confirmation letter (where the company confirms the vehicle's allocation before the closing, `vehicle.alloc`).

### 5.4 Prescribed and standard forms (not drafted; referenced and stored as records)
Form 45-106F9 risk acknowledgement; Form 45-106F1 report of exempt distribution data extract; Form D data extract and state notice list; W-9, W-8BEN, W-8BEN-E, W-8IMY; CRS self-certification (individual and entity) and FATCA classification; Canadian residency declaration; T2054 capital dividend election data (corporation); T5013 slip data (LP); K-1 data (US partnership). The template task produces the data-extract layouts for the F1, Form D, T2054 and slip extracts so that the platform can render them for counsel and the accountant; it does not reproduce prescribed forms.

### 5.5 Cross-border annex
For a Delaware vehicle with Canadian investors or an Ontario vehicle with US investors: tax residency representations, withholding and treaty positions, the LLC caution in 4.4, the US "offshore" and Canadian "foreign issuer" exemption interplay, and the filings each side triggers. Counsel in both jurisdictions sign this annex.

## 6. The variables catalogue: what the templates may reference

The platform's merge engine will accept only placeholders that exist in this catalogue (build document W1-11). The catalogue is generated from the platform's data, so its keys are fixed by the code, not by the drafter. Templates must use these keys exactly. Every variable has a source, which the template copy highlights so the founder and the manager can see whose statement each value is.

### 6.1 Placeholder syntax the renderer will support

- Value: `{{vehicle.name}}`
- Formatted value: `{{round.price_minor | money:round.currency}}`, `{{vehicle.round_close | date:long}}`, `{{vehicle.carry | pct}}`
- Conditional block: `{{#if vehicle.side_letters}} … {{/if}}` and `{{#unless …}} … {{/unless}}`; equality: `{{#if vehicle.manager == "firm"}} … {{/if}}`
- Repeating block over a list: `{{#each investors}} {{this.legal_name}} … {{/each}}` (available only in documents rendered at closing or per instance where the list is in scope: `investors`, `commitments`, `documents`, `resolutions`, `fee_lines`, `risk_items`)
- Counsel blank: `{{counsel.<name>}}` renders as an underscored blank in the final version and as a highlighted "left for counsel" blank in the template copy; every `counsel.*` placeholder must be declared in the template's manifest with a plain-English label.
- Nothing else: no arithmetic, no scripting, no external references. Computed values (totals, unit counts, percentages of commitments, dates derived from other dates) are `platform.*` variables the engine supplies.

### 6.2 Sources and highlight legend

| Source | Meaning | Highlight in template copy |
|---|---|---|
| `founder` | entered by the founder on the company or round (`company.*`, `round.*`) | founder colour |
| `manager` | entered by the Consortium Partner in the wizard (`vehicle.*`, `gp.*`, `manager.*`, `administrator.*`, `plan.*`) | manager colour |
| `investor` | the LP's own facts per subscription (`investor.*`, `subscription.*`) | investor colour |
| `platform` | computed or recorded by the engine (`platform.*`, `closing.*`, `registers.*`) | neutral grey |
| `counsel` | left for the lawyer (`counsel.*`) | counsel colour, blank |

### 6.3 Party variables (manager source unless stated)

`vehicle.name`, `vehicle.legal_form`, `vehicle.jurisdiction`, `vehicle.jur_other`, `vehicle.structure`, `vehicle.registration_number` (platform, recorded at closing), `vehicle.registration_date` (platform), `vehicle.principal_office` (address block), `vehicle.registered_agent`, `vehicle.fye`, `vehicle.currency`; `gp.legal_name`, `gp.entity_type`, `gp.jurisdiction`, `gp.address`, `gp.signatory_name`, `gp.signatory_title`; `manager.legal_name`, `manager.address`, `manager.registration_status`, `manager.signatory_name`, `manager.signatory_title`; `administrator.legal_name`, `administrator.kind` (sponsor_partner, capavate_operations, named_partner), `administrator.address`, `administrator.services_agreement_ref`; `counsel_firm.name` (the advising firm, record), `accountant.name`; `company.legal_name` (founder), `company.jurisdiction` (founder), `company.address` (founder), `company.signatory_name` (founder), `company.signatory_title` (founder); `investor.legal_name`, `investor.kind` (individual, entity), `investor.address`, `investor.residence_country`, `investor.residence_region`, `investor.tax_residences[]`, `investor.entity_type`, `investor.authorised_signatory`, `investor.beneficial_owners[]`, `investor.accreditation_category`, `investor.verification_method` (all investor source; the platform never supplies a tax identification number into a document; identifiers stay in the vault).

### 6.4 Round and deployment variables (founder source)

`round.name`, `round.instrument` (shares, safe, note), `round.currency`, `round.price_minor` or `round.cap_minor`, `round.discount_pct`, `round.interest_pct`, `round.maturity_months`, `round.target_minor`, `round.close_date`, `round.security_class`, `round.pro_rata`, `round.mfn`, `round.board_rights`, `round.information_rights_summary`; `deployment.amount_minor` (manager), `deployment.units_or_shares` (platform), `deployment.status` (platform), `deployment.accepted_by` and `deployment.accepted_at` (platform, from the founder's acceptance).

### 6.5 Vehicle configuration variables (manager source), derived from the wizard catalogue

The following keys are derived one-for-one from the wizard's field keys (`shared/spvWizardCatalogue.ts`), prefixed `vehicle.`; the Schedule A slot is the BluePrint Schedule A code the wizard already carries. Static display rows and platform-only rows are excluded. Types: money values are integer minor units with a `| money` filter; percentages are numbers with `| pct`; pairs and triples expand to `.a`, `.b`, `.c`.

| Variable | Wizard question | Type | Schedule A slot | Source |
|---|---|---|---|---|
| `vehicle.operator` | Who will run the vehicle day to day? | radio | G0 | manager |
| `vehicle.operator_partner_name` | Which consortium partner will operate it? | text | G0 | manager |
| `vehicle.entity` | Does the vehicle already exist as a legal entity? | radio | G0 | manager |
| `vehicle.deal` | What will it invest in? | radio | G0 | manager |
| `vehicle.creator_for` | Who are you creating this for? | radio | G0 | manager |
| `vehicle.name` | What is the vehicle's legal name? | text | A1 | manager |
| `vehicle.jur` | Where will it be set up? | select | — | manager |
| `vehicle.jur_other` | Which jurisdiction? | text | — | manager |
| `vehicle.structure` | What legal form will it take? | select | — | manager |
| `vehicle.structure_other` | Describe the legal form | text | — | manager |
| `vehicle.spv_type` | Vehicle type | select | — | manager |
| `vehicle.vintage` | Vintage year | number | — | manager |
| `vehicle.ccy` | Which currency will investors pay in? | select | A5 | manager |
| `vehicle.ccy_confirmed` | I confirm the currency above is final | radio | — | manager |
| `vehicle.gp_name` | General partner — legal name | text | A2 | manager |
| `vehicle.initial_lp_name` | Initial limited partner (the first investor on day one) | text | A3 | manager |
| `vehicle.gp_type` | General partner — type of entity | select | — | manager |
| `vehicle.manager` | Who does the day-to-day work? | select | A2 | manager |
| `vehicle.office` | Principal office address | address | A4 | manager |
| `vehicle.fye` | Financial year end | select | A25 | manager |
| `vehicle.approver2` | Who will be the second approver? (a person, not you — recorded only; no platform effect yet) | select | — | manager |
| `vehicle.branding` | Whose name and logo do investors see? | radio | — | manager |
| `vehicle.counsel` | Which law firm is advising on this vehicle? | text | — | manager |
| `vehicle.accountant` | Who will keep the books and prepare tax slips? | text | A26 | manager |
| `vehicle.administrator_mode` | Will a fund administrator be used? | radio | — | manager |
| `vehicle.administrator` | Administrator firm name | text | — | manager |
| `vehicle.bank_name` | Bank for the vehicle's account | text | — | manager |
| `vehicle.bank_status` | Account status | radio | — | manager |
| `vehicle.bank_account_name` | Account name (must be the vehicle's legal name) | text | Document 2, Appendix 5 | manager |
| `vehicle.ptr_rep_kind` | Who will be the partnership representative for the IRS? | radio | — | manager |
| `vehicle.ptr_rep_entity` | Company acting as representative | text | — | manager |
| `vehicle.ptr_rep_individual` | Representative (full legal name) | text | — | manager |
| `vehicle.ptr_rep_us_contact` | Does this person have a US street address and US phone number? | radio | — | manager |
| `vehicle.hst` | HST on manager fees | radio | M-schedule | manager |
| `vehicle.fatca` | Tax-reporting classification of the vehicle (FATCA / CRS) | radio | — | manager |
| `vehicle.ir_email` | Investor contact email | text | — | manager |
| `vehicle.insurance` | Directors' and officers' insurance for the GP | radio | Fee book | manager |
| `vehicle.pi_cover` | Professional indemnity insurance for the manager | radio | Document 3 §6 | manager |
| `vehicle.pi_amount` | PI cover amount | money | Document 3 §6 | manager |
| `vehicle.liability_floor` | Manager liability: the standard below which the manager is not excused | radio | A29 / Document 3 §5 | manager |
| `vehicle.company` | Which business will it invest in? | select | A7 | manager |
| `vehicle.company_other` | Or enter the company ID directly (a company you are linked to through a pipeline deal, sponsor link or existing vehicle) | text | A7 | manager |
| `vehicle.security` | What type of share or instrument will it buy? | select | A7/A8 | manager |
| `vehicle.round` | Round name | text | A7 | manager |
| `vehicle.amount` | How much will the vehicle invest? | money | A7 | manager |
| `vehicle.alloc` | Has the company confirmed your allocation? | radio | A7 (evidence) | manager |
| `vehicle.round_close` | When does the company's round close? | date | A14 (driver) | manager |
| `vehicle.followon` | Keep money back for a later round in the same company? | radio | A7 | manager |
| `vehicle.info_rights` | Will the vehicle receive company updates to pass on to investors? | radio | A7 | manager |
| `vehicle.geo` | Where may it invest? (geography) | multi | A7 | manager |
| `vehicle.geo_other` | Which other countries? | countries | A7 | manager |
| `vehicle.sector` | Which industries? | sectors | A7 | manager |
| `vehicle.sub_sector` | Sub-sector or focus (optional) | text | A7 | manager |
| `vehicle.stage` | Which stages? | multi | A7 | manager |
| `vehicle.concentration` | Most you will put into any one company (% of total commitments) | pct | A7 | manager |
| `vehicle.min_co` | How many companies do you intend to invest in? (minimum / maximum) | pair | A7 | manager |
| `vehicle.invest_period` | How long can new investments be made? (months from first closing) | number | A7 / A15 | manager |
| `vehicle.cheque_min` | Cheque size per company: smallest / largest | pair | A7 | manager |
| `vehicle.picked` | Companies already identified (optional) | companies | A7 | manager |
| `vehicle.mandate_text` | Describe the mandate in your own words | textarea | A7 (narrative) | manager |
| `vehicle.offering` | How long will you keep raising money after the first closing? (months) | number | A14 | manager |
| `vehicle.lp_approval` | Do investors vote on each investment? | radio | A33 | manager |
| `vehicle.mandate_mode` | Platform mandate mode (advanced) | select | — | manager |
| `vehicle.fic_screen` | Check every deal under foreign-investment rules? | radio | A37 | manager |
| `vehicle.deal_risk_keys` | Key risks you want every investor to acknowledge (click to select) | risks | Document 2, Part II (risk acknowledgement) | manager |
| `vehicle.deal_risks` | Anything else investors should acknowledge? (optional, one per line) | textarea | Document 2, Part II (risk acknowledgement) | manager |
| `vehicle.fic_rights` | Board seats, observer seats and technical information from the company | radio | A37 | manager |
| `vehicle.fee_option` | Which shape of fees will this vehicle use? | radio | A21 | manager |
| `vehicle.m1` | Set-up fee (one time) | feeline | M1 | manager |
| `vehicle.m1_included` | What does the set-up fee include? | textarea | M1 | manager |
| `vehicle.m2` | Yearly running fee | feeline | M2 | manager |
| `vehicle.m2_frequency` | When is the yearly fee paid? | select | M2 | manager |
| `vehicle.m3` | Fee per investment made | feeline | M3 | manager |
| `vehicle.m4` | Fee for admitting a later investor | money | M4 | manager |
| `vehicle.m5` | Transfer fee | money | M5 | manager |
| `vehicle.m5_payer` | Who pays the transfer fee? | radio | M5 | manager |
| `vehicle.m6` | Default handling fee | money | M6 | manager |
| `vehicle.m7` | Distribution / exit fee | money | M7 | manager |
| `vehicle.m8` | Wind-down fee | money | M8 | manager |
| `vehicle.carry` | Manager's share of profits (carried interest) % | pct | A20 / M10 | manager |
| `vehicle.carry_basis` | How is profit counted for the profit share? | radio | A20 | manager |
| `vehicle.pref` | Preferred return — investors' priority return before any profit share (% per year) | pct | A20 | manager |
| `vehicle.catchup` | Catch-up for the manager after that minimum | radio | A20 | manager |
| `vehicle.pref_compounding` | How does the preferred return accrue? | radio | A20 | manager |
| `vehicle.catchup_pct` | Catch-up percentage (share of profit to the manager during the catch-up) | pct | A20 | manager |
| `vehicle.gp_commit` | How much will the manager or GP invest alongside investors? (% of total) | pct | A8 (proposed A38) | manager |
| `vehicle.gp_commit_amount` | GP commitment as an amount (optional) | money | A8 | manager |
| `vehicle.fee_offsets` | If the manager receives board or transaction fees from a company, do they reduce the vehicle's fees? | radio | Document 3 §3.1 | manager |
| `vehicle.broken_deal` | Who pays costs of a deal that falls through? | radio | Fee book E-lines | manager |
| `vehicle.target` | How much do you aim to raise in total? | money | A8 | manager |
| `vehicle.max` | Hard maximum (optional) | money | A8 | manager |
| `vehicle.min_close` | Minimum you need before holding the first closing (set a deadline below) | money | proposed A39 | manager |
| `vehicle.min_close_fallback` | If the minimum is not reached by the deadline | radio | proposed A39 | manager |
| `vehicle.min_close_longstop` | Deadline to reach that minimum (long-stop date) | date | proposed A39 | manager |
| `vehicle.min` | Smallest amount one investor may commit | money | A9 | manager |
| `vehicle.incr` | In steps of | money | A9 | manager |
| `vehicle.initial_pct` | Share of the commitment paid when an investor joins (%) | pct | A10 | manager |
| `vehicle.call_days` | Notice investors get before each payment is due (days) | number | A12 | manager |
| `vehicle.funds_handling` | Where does investors' money sit before the closing? | radio | proposed A40 | manager |
| `vehicle.oversub` | If investors want to commit more than you can take | radio | proposed A41 | manager |
| `vehicle.closing_method` | How do later investors buy in? | radio | A36 | manager |
| `vehicle.eq_basis` | How is the fairness charge set? | radio | A17 | manager |
| `vehicle.eq_rate` | Fairness charge for later investors (% per year on their late amount) | pct | A17 | manager |
| `vehicle.reserve_basis` | How is the running-cost reserve expressed? | radio | A18 | manager |
| `vehicle.reserve_flat` | Reserve amount | money | A18 | manager |
| `vehicle.reserve` | Cash held back for running costs (% of commitments) | pct | A18 | manager |
| `vehicle.org_cap` | Cap on set-up costs charged to investors (optional) | money | A19 | manager |
| `vehicle.term` | How long will the vehicle exist? | select | LPA Section 10 / proposed A42 | manager |
| `vehicle.dl_rate` | If an investor misses a payment: interest % / days to cure / buy-out price | triple | A13 | manager |
| `vehicle.special` | Share of votes needed for big decisions (%) | pct | A24 | manager |
| `vehicle.ordinary_meeting` | Everyday decisions at a meeting | text | A24 | manager |
| `vehicle.ordinary_written` | Everyday decisions by written vote (% of all units) | pct | A24 | manager |
| `vehicle.quorum` | Minimum participation for a vote to count (%) | pct | A24 | manager |
| `vehicle.drag` | Share that can force everyone to sell together (%) | pct | A23 | manager |
| `vehicle.borrow_pct` | May the vehicle borrow? Limit % / maximum days | pair | A22 | manager |
| `vehicle.removal` | Can investors remove the GP? | radio | A34 | manager |
| `vehicle.key_person` | Key-person rule: who must stay involved? | radio | A34 (lawyer wording) | manager |
| `vehicle.key_person_names` | Key people (names, one per line) | textarea | A34 | manager |
| `vehicle.acct` | Accounting standard | select | A26 | manager |
| `vehicle.audit` | Annual audit by an outside accountant? | radio | A26 | manager |
| `vehicle.fs_days` | Annual statements due within (days after year end) | number | A27 | manager |
| `vehicle.auto_dissolve` | Close the vehicle automatically after the last investment is sold? | radio | A28 | manager |
| `vehicle.lpac` | Investor advisory committee (number of members, 0 = none) | number | A29 | manager |
| `vehicle.default_cancel` | May the vehicle cancel a non-paying investor's units if nobody buys them? | radio | A35 | manager |
| `vehicle.side_letters` | Will any investor get different terms from the others? | radio | proposed A43 | manager |
| `vehicle.conflicts` | How are conflicts of interest handled? | radio | LPA 7.x (fixed) / proposed A44 | manager |
| `vehicle.valuation` | How will holdings be valued in reports? | radio | proposed A45 | manager |
| `vehicle.reporting` | How often will investors hear from you? | radio | A27 (extended) | manager |
| `vehicle.inkind` | May investors be paid in shares instead of cash? | radio | proposed A46 | manager |
| `vehicle.recycling` | May money from an exit be reinvested instead of paid out? | radio | proposed A47 | manager |
| `vehicle.inv_types` | Which kinds of investors may join? | multi | Questionnaire | manager |
| `vehicle.distribution_account_policy` | When must investors give you a bank account for money coming back? | radio | Document 2, Appendix 5 | manager |
| `vehicle.lp_discovery` | May fellow investors discover each other on this vehicle? (Holdings are always private.) | lp_discovery | A33 | manager |
| `vehicle.transfers` | Can an investor sell their position to someone else? | radio | LPA Article 4 (fixed) | manager |
| `vehicle.french` | Will any investor be resident in Québec? | radio | — | manager |
| `vehicle.us_exempt` | Private invitations or public advertising? | radio | A30 | manager |
| `vehicle.us_ica` | How many investors may the vehicle legally have? | radio | A30 / A16 | manager |
| `vehicle.us_adviser` | Manager's regulatory status (your lawyer confirms) | select | A30 | manager |
| `vehicle.us_erisa` | Pension and retirement money limit | radio | NQP definition | manager |
| `vehicle.ca_exempt` | Which Canadian exemption will you rely on? | radio | A30 | manager |
| `vehicle.ca_class` | Is this vehicle an "investment fund" under Canadian law? (your lawyer decides) | radio | A30 | manager |
| `vehicle.ca_ifm` | Registration status of the manager | select | A30 | manager |
| `vehicle.ca_resident` | All investors resident in Canada? | radio | A30 / 2.9 | manager |
| `vehicle.ca_dealer` | Who will be selling the units, and do they need to be registered as a dealer? | select | A30 (separate conclusion) | manager |
| `vehicle.inv_geo` | Where will the investors live? | multi | A30 (route) | manager |
| `vehicle.inv_geo_countries` | Which other countries will investors live in? | countries | A30 (route) | manager |
| `vehicle.cap_admin` | Your own maximum number of investors | number | A16 | manager |
| `vehicle.finders` | Will anyone be paid for introducing investors? | radio | — | manager |
| `vehicle.finder_name` | Who will be paid? (person or firm) | text | Document 2 disclosure | manager |
| `vehicle.marketing` | Will you send investors a deck or summary besides the documents? | radio | — | manager |
| `vehicle.edelivery` | Investors agree to receive documents and notices electronically | radio | Questionnaire | manager |
| `vehicle.scope` | Who may see this vehicle once it is created? | radio | — | manager |
| `vehicle.close_date` | Target closing date (optional) | date | A10 | manager |
| `vehicle.terms_doc_ref` | Reference to the signed terms document (optional) | text | — | manager |
| `vehicle.signoff_legal_name` | Your full legal name, as the person signing off the launch | text | — | manager |
| `vehicle.signoff_accepted` | I have read the launch attestation and accept it | radio | — | manager |

### 6.6 Platform variables (platform source)

`platform.today`, `platform.render_date`, `platform.template_version`, `platform.content_hash`, `platform.missing_values[]`, `platform.total_commitments_minor`, `platform.units_issued`, `platform.investor_count`, `platform.unit_price_minor`, `platform.ownership_pct_for_subscription`, `platform.closing_number`, `platform.closing_date`, `closing.documents[]` (title, version, content hash), `closing.resolutions[]`, `closing.conditions[]`, `registers.securities[]`, `registers.directors[]`, `registers.officers[]`, `registers.significant_control[]`, `fee_lines[]` (code, label, amount or rate, payer, trigger), `risk_items[]` (key, text), `investors[]` (within closing documents only), `plan.formation_fee_minor`, `plan.closing_fee_minor`, `plan.annual_fee_minor`, `plan.per_investor_fee_minor`, `plan.filing_fee_minor`, `plan.distribution_fee_minor`, `plan.wind_down_fee_minor`, `plan.payer_rules[]`.

### 6.7 Rule for new variables

If a template needs a value that is not in the catalogue, the template task must not invent a placeholder. It records the need in the package's `requested_variables.md` with the plain-English meaning, the source it should have and the document that needs it. Whether to add it is then a platform decision (a wizard field or a record), and the template is updated in a later version.

## 7. Drafting and review standards

1. Plain English throughout, defined terms capitalised and defined once, no Latin where English will do; consistent with the platform's screen language so the same concept has the same name in the wizard and in the agreement (use the wizard's labels in section 6.5 as the vocabulary).
2. Numbering: Word native multilevel lists, no manual numbers; cross-references as Word fields or plain "Section 4.2" text; no tracked changes, comments or hidden text in the delivered file; one style set.
3. Schedule A in every constitution document, in slot order A1 to A47 with the slot code shown, so the platform's wizard and the document read the same way.
4. Defaults: where a template needs a value the wizard may leave empty, the manifest declares either a counsel-chosen default (shown as such in the template copy) or a `counsel.*` blank; never a hidden assumption in the text.
5. Numbers: every amount, percentage, day count and date is a variable; the Fee Book's scenarios are tables of variables; no typed figures anywhere.
6. No firm names, logos, addresses or signatures inside a template; branding is applied by the renderer from the vehicle's branding mode.
7. Each document carries a document-kind code from section 4 in its manifest so it binds to the platform's checklist row and the closing evaluator.
8. Review record per template version: reviewing lawyer, firm, bar admission jurisdiction, date, scope of review, known gaps and open questions, the statement that the template is suitable for use as a precedent subject to vehicle-level review; a separate record for the cross-border annex by counsel in each jurisdiction.
9. Fixtures: every template ships with at least two fixture value sets (a minimal vehicle and a full-featured vehicle) that render with no missing required values, and one deliberately incomplete fixture whose expected missing-value list is stated, so the platform's validation and test render can be checked.
10. Acceptance: the package renders every template with every fixture to PDF without unknown placeholders; the delivered PDFs are included so reviewers can read the result without the platform.

## 8. Deliverable package format (what comes back to this project)

One zip per jurisdiction and form (for example `templates_ontario_lp_v1.zip`) containing:

```
manifest.json                 package-level: jurisdiction_code, legal_form, package_version, prepared_by, review_record
templates/<template_key>.docx one DOCX per document kind, placeholders per section 6
templates/<template_key>.json per-template manifest: template_key, document_kind, title, version,
                              placeholders[] (key, required true/false), counsel_blanks[] (key, label),
                              defaults[] (key, value, chosen_by), changelog, effective_from (optional)
fixtures/<template_key>.<name>.json  fixture value sets (minimal, full, incomplete with expected_missing[])
renders/<template_key>.<fixture>.pdf the rendered result for each fixture, for review without the platform
review/<template_key>.md      counsel review record per section 7 item 8
requested_variables.md        any values the templates need that the catalogue lacks (section 6.7)
README.md                     what is in the package, what is signing-grade and what is not, and the import steps
```

Template keys follow `<jurisdiction_code>.<legal_form>.<document_kind>` (for example `canadian_lp.ontario_lp.subscription`, `canadian_lp.ontario_corporation.unanimous_shareholder_agreement`, `delaware.delaware_llc.operating_agreement`). Document kinds not in the engine's current 34 (for example `unanimous_shareholder_agreement`, `by_law`, `articles_data_sheet`, `administration_services_agreement`, `risk_disclosure`, `closing_memorandum`, `resolution_admission`, `deployment_safe`, `deployment_share_subscription`, `deployment_note`, `information_rights_letter`, `founder_acceptance`, `transfer_instrument`, `wind_down_plan`, `cross_border_annex`, `term_sheet`, `subscription_supplement`, `allocation_policy`, `valuation_policy`) are listed in the package README so the build adds them to the document-kind catalogue as data before import.

### Wave 1 importer implementation notes

The G4 importer accepts this package layout through the administrator upload, validation, fixture-render and apply endpoints. The package's jurisdiction code and legal form are authoritative; descriptive aliases do not create platform jurisdiction codes.

- Source versions are retained in `manifest_json.source_version` and the original descriptor in `source_descriptor`. Platform versions are per-template-key integer import ordinals; an empty seeded slot is filled before a new ordinal is allocated.
- Descriptor scopes map as data: `vehicle` to `vehicle`, `investor` to `subscription`, `deal` with `founder_downloadable: true` to `company_party`, `deal` with false to `deployment`, and `closing` to `administration`. Native platform scopes and the earlier `founder` alias are also accepted. Array scopes must all map to the same platform scope. Descriptor-derived kind metadata must agree for every template of the same kind; missing or conflicting metadata blocks apply.
- Array changelogs are joined with newlines in the queryable column, while the original array remains in the source descriptor. Package review material remains evidence rather than approval.
- Catalogue keys are derived from the wizard and record declarations plus the declared keys in section 6. Declared keys with no current source produce warnings and named blanks; required unsourced values prevent issue. Unknown keys block import.
- Complete and incomplete fixtures may carry nested `inputs` and `expected_missing`, or the delivered flat `values` format with expected missing values in the descriptor's `fixture_reports`. Fixture test-renders are administrator audit events, not synthetic document instances.
- Import receipts expire after seven days. Expiry disables pending use and retains the immutable uploaded evidence; object deletion is not part of this workflow.
- The central directory is inspected for every entry. Only the section 8 package inputs are inflated; `renders/` and other outside-layout entries are listed with their declared sizes under "Not imported (owner evidence kept outside the platform)" in the validation report. The 2,000-entry limit covers the whole archive, and the 20 MiB expanded-data limit covers only imported entries. The DOCX safety limit is unchanged.

The acceptance fixture is generated by `server/__tests__/fixtures/w1_documentPackage.ts`: two synthetic short templates with one complete and one incomplete fixture each. It contains no legal approval and no real party names.

Each per-template descriptor may alternatively supply an explicit `kind_metadata` object. The object uses platform scope names, must agree with any descriptor scope and download flag, and has this shape:

```json
{
  "kind_metadata": {
    "label": "Deployment instrument",
    "party_scope": "company_party",
    "founder_downloadable": true,
    "checklist_row": null,
    "closing_item": null
  }
}
```

A bare `new_document_kinds` package list needs no metadata object when the per-template descriptors consistently supply `party_scope`, `founder_downloadable` and `checklist_code`. `document_kind` remains the template's foreign key; `platform_doc_type` is compatibility metadata. Closing bindings are explicit: `subscription` and `subscription_agreement` bind to `subscription_agreement`; `gp_kit` to `resolutions`; both services-agreement kinds to `services_agreement`; `closing_memorandum` to itself. A subscription supplement has no closing binding.

## 9. What this brief adds to the build (admin maintainability)

The build document's W1-11 already specifies the versioned registry, placeholder validation, approval and retirement. To make the admin area the place where templates are maintained without a release, the build adds, as data and admin screens inside W1-11:

- Package import: upload the zip from section 8; the manifest creates or versions every template in it; validation runs per template; fixtures and renders are stored with the version.
- Test render: "Render with fixture" on any version, producing a watermarked PDF and the missing-value report, before approval.
- Version metadata: `effective_from`, `supersedes_version`, `changelog`, `fixture_json`, `review_record_json` on `document_template`.
- Diff: a placeholder-level and text-level comparison between two versions of the same key.
- Document-kind catalogue as data: `document_kind` (STRICT): `code`, `label`, `party_scope` (vehicle, investor, deployment, administrator), `founder_downloadable INTEGER`, `checklist_row_code` (binding to the wizard checklist), `closing_evaluator_item` (binding to W1-13), so a new kind from a package is added by an admin, not a release.
- Coverage grid by jurisdiction, legal form and document kind with approved, draft, missing states and the counsel reference on hover.

These are small additions to W1-11 (recorded in the build document as a delta) and do not change the lifecycle rules: nothing waits on a template, template copies may render from drafts, the final version requires an approved version and a sign-off, and execution is off-platform.

## 10. Checklist for the task that builds the templates

1. Start from the 4 November 2026 release staged at `managed_spv_fund/templates/source_2026-11-04/` and verify the SHA-256 values against `RELEASE-MANIFEST-US-CA-4-Nov-2026.docx` before touching anything; do not use any earlier draft.
2. Conversion of the existing packs (both jurisdictions): replace every sponsor reference with variables (`manager.legal_name`, `gp.legal_name`, `administrator.legal_name`, `platform.name`) and make "wholly owned by" a conditional block; replace `[VEHICLE NAME]` with `{{vehicle.name}}`; map every Schedule A item A1 to A37 to its `vehicle.*` key from section 6.5 and every other `[●]` to a catalogue key or a declared `counsel.*` blank; convert tick-box options to conditional blocks on the wizard's option values; add Schedule A items A38 to A47 from the wizard's candidate slots; keep the Schedule A-1 series designation and Modes A, B and C; convert bracketed defaults into manifest defaults; keep the counsel-gate drafting notes as review-record items, not as text in the template.
3. Priority 1 (Ontario): finish the LP set (full disclosure document replacing the stop-gap annex; side letter template; administration services agreement; resolutions; closing memorandum; transfer and admission; wind-down), draft the Ontario corporation set new (section 4.2), and the cross-cutting and deployment sets for an Ontario company (section 5).
4. Use only the catalogue keys in section 6; record any missing value in `requested_variables.md`.
5. Follow section 7 for drafting, defaults, fixtures and the review record; obtain a named Ontario lawyer's review before marking anything approved-candidate; carry the release's open counsel gates (Document 3 §9.2) into the review record and close each one.
6. Deliver the package in section 8's format with rendered fixtures.
7. Priority 2 (Delaware): convert the Delaware LP pack the same way, draft the Delaware LLC set with the series schedule new (section 4.4), the Delaware deployment set and the cross-border annex, reviewed by a Delaware-admitted lawyer and, for the annex, Canadian counsel.
8. Return the packages to this project under `managed_spv_fund/templates/` for import through the admin Templates page once W1-11 is live.

/**
 * SPVW2777 (v26.76.0) · plain-English content layer for the SPV / Fund Creation Wizard v2.
 * Ported from the owner's prototype content.js with the GAP-report dispositions applied:
 * no document preparation / Document Pack, no paid managed administration service (the
 * managed tier of MSPV W1-01 is the separate Administration answer), second approver
 * recorded only, compartments draft-only, vehicle opens at creation. Everyday words first;
 * the technical term follows once; the glossary carries it.
 */
export interface WizardStepCopy { id: string; t: string; q: string; mins: number; intro: string }
export interface CompareCard { title: string; cols: string[]; rows: string[][] }
export const SPV_WIZARD_STEP_COPY: readonly WizardStepCopy[] = [
  {
    "id": "ready",
    "t": "Before you start",
    "q": "What this is and what you will need",
    "mins": 3,
    "intro": "An SPV pools money from several investors to make one or more investments together: investors own a share of the vehicle, the vehicle owns the shares in the business. This wizard sets one up step by step. Nothing is final until you sign off, and no investor sees anything until you invite them."
  },
  {
    "id": "start",
    "t": "Quick questions",
    "q": "Who runs it, does it exist yet, what will it invest in?",
    "mins": 1,
    "intro": "These four answers choose the path: which questions follow and which documents you will need. You can change most answers later from the vehicle's Configuration tab; name, jurisdiction, currency, amounts and scope are edited on their own tabs."
  },
  {
    "id": "identity",
    "t": "Name and structure",
    "q": "What is it called and where is it set up?",
    "mins": 3,
    "intro": "Where the vehicle is set up decides which law applies, which forms are filed and which documents your lawyer prepares. The platform records your answers; it does not prepare the documents."
  },
  {
    "id": "team",
    "t": "Team, advisers and tax set-up",
    "q": "Who is involved and what registrations are needed?",
    "mins": 4,
    "intro": "Who is involved: the general partner, the day-to-day manager, a second approver, your lawyer, your accountant, the bank account and the tax number. Tell us what is in place; the rest becomes a reminder. None of it is needed to save a draft."
  },
  {
    "id": "scope",
    "t": "What it invests in",
    "q": "One business, several, or several kept separate?",
    "mins": 3,
    "intro": "Describe what the vehicle may invest in. For a single named business we also ask about the deal itself, because the deal timeline drives your fundraising timeline."
  },
  {
    "id": "economics",
    "t": "Fees and profit share",
    "q": "What does running it cost, and who gets what?",
    "mins": 5,
    "intro": "Pick a fee shape, then adjust the numbers. The set-up fee or profit share you choose is applied by the platform; the other fee lines are shown to investors on the fee sheet and collected under your documents. The panel on the right shows what your choices mean for one investor."
  },
  {
    "id": "commitments",
    "t": "Money in and closings",
    "q": "How much, in what steps, and when?",
    "mins": 4,
    "intro": "A commitment is an investor's promise to invest a set amount: part is paid on joining, the rest when called. A closing is the moment a group of investors is formally admitted. These answers set that mechanism."
  },
  {
    "id": "governance",
    "t": "Decision rules",
    "q": "How do investors vote and what needs their approval?",
    "mins": 3,
    "intro": "The house rules: what share of investors approves big decisions, how the accounts are kept, and what happens at the end. Everything is pre-filled with common defaults; keeping them is a valid choice."
  },
  {
    "id": "protections",
    "t": "Investor protections",
    "q": "What promises do you make to investors about fairness?",
    "mins": 4,
    "intro": "Professional investors expect clear answers on side deals, conflicts of interest, how holdings are valued, how often they hear from you and who may join. Sensible defaults are offered; most vehicles keep them."
  },
  {
    "id": "regulatory",
    "t": "Rules that apply",
    "q": "Which securities rules will the vehicle rely on?",
    "mins": 4,
    "intro": "Selling a share in a vehicle is regulated. Small private vehicles rely on exemptions: rules that let you raise from suitable investors without a public filing. Not sure of an answer? Choose \"Pending\" and carry on; your lawyer confirms it later on the Configuration tab."
  },
  {
    "id": "documents",
    "t": "Documents",
    "q": "What you have, what is still to come, what does not apply",
    "mins": 5,
    "intro": "Every vehicle needs the same core documents. For each one: attach a copy already registered on the vehicle, mark it as still to come, or mark it not applicable (must-have documents cannot be). The platform records the status; it does not prepare documents."
  },
  {
    "id": "review",
    "t": "Review and create",
    "q": "Check everything, then sign off",
    "mins": 3,
    "intro": "Every answer in one place, with how the platform uses it. Creating the vehicle records your sign-off and opens the vehicle on the platform. No money moves and nothing is sent to anyone. Investors who later commit see a short terms summary on their investor page."
  },
  {
    "id": "investors",
    "t": "Investors",
    "q": "Invite people, or bring in an existing list",
    "mins": 4,
    "intro": "Invite investors from the vehicle's Investors tab exactly as today. They see the summary terms, documents only once released, and commit only when they choose to."
  },
  {
    "id": "next",
    "t": "What happens next",
    "q": "Who does what, in what order",
    "mins": 2,
    "intro": "A simple timeline of what happens from here, who is responsible for each part, and what you can still change."
  }
];
export const SPV_WIZARD_GLOSSARY: Record<string, string> = {
  "SPV": "Special purpose vehicle. A small legal entity created for one job: pooling investors' money to make an investment. Investors own a slice of the SPV; the SPV owns the investment.",
  "Limited partnership (LP)": "The legal form most SPVs use. Investors are \"limited partners\": they put in money and have limited liability. One \"general partner\" runs it and carries the responsibility.",
  "General Partner (GP)": "The entity legally in charge of the vehicle. It signs contracts and makes decisions. It is usually a small company set up just for this role, so that liability stays contained.",
  "Manager": "The firm that does the day-to-day work for the GP: paperwork, investor onboarding, reporting. It can be your GP itself, your own firm or another consortium partner (recorded only).",
  "Commitment": "The total amount an investor promises to invest. Part is paid when they join; the rest is paid later when the vehicle asks for it.",
  "Capital call": "A request to investors to pay in part of their commitment. The notice period is how many days' warning they get.",
  "Closing": "The moment investors are formally admitted and their money is accepted. The first one is the \"initial closing\"; later ones are \"subsequent closings\".",
  "Offering period": "How long after the first closing the vehicle stays open to new investors. After that it closes to new money.",
  "Investment period": "For pooled vehicles: how long the manager has to find and make investments. After that, no new investments, only follow-ons and exits.",
  "Carried interest (carry)": "The manager's share of the profit, paid only if investors make money. \"20% carry\" means the manager keeps 20 cents of every dollar of profit after investors get their money back.",
  "Preferred return (hurdle)": "Gives investors priority over the manager's profit share if there is enough money to distribute: for example 8% a year must be paid out to investors first. It changes the order of payments; it does not promise a return. Many SPVs have none.",
  "Catch-up": "After investors receive their preferred return, a rule that lets the manager receive profit faster until it has its agreed share. Only matters if there is a preferred return.",
  "Management fee": "A fee for running the vehicle each year. It can be a flat amount or a percentage of what investors committed; funds usually charge 1.5–2.5% a year, SPVs often a flat amount or nothing.",
  "Set-up fee": "A one-time fee for creating the vehicle, preparing documents and onboarding investors. Flat, or a percentage of what is raised.",
  "Platform fee": "What Capavate charges for providing the software and workflows. It is a flat amount or based on the number of investors, never a percentage of the money raised.",
  "Expense reserve": "Cash held back from investors' money to pay the vehicle's running costs (filings, accountant, bank). It is not a fee; unspent amounts return to investors.",
  "Organisational expenses": "The one-time costs of creating the vehicle: lawyer, filings, registered agent. A cap limits how much of this investors bear.",
  "Equalisation charge": "A fairness charge paid by investors who join at a later closing, so that early investors are not disadvantaged for having put their money in first. Usually an interest-like rate on the late amount.",
  "Par method": "Later investors buy in at the same price as the first ones (one dollar per unit), allowed only while every investment is still held at cost and nothing has been distributed; a same-round follow-on at the same price also counts.",
  "Operating partner": "The consortium partner that runs a vehicle day to day for the firm that organised it. It is named as Manager in the management agreement; the organising firm keeps its GP and its approvals.",
  "Waterfall": "The order in which money coming back is paid out: costs first, then investors' money back, then any minimum return, then the manager's catch-up, then the profit split. The platform applies the profit split; a minimum return is shown on previews and a catch-up is recorded for your documents — you apply those two under your agreements.",
  "Distribution": "A payment of cash (or, if allowed, shares) from the vehicle to its investors, after an exit, a dividend or a partial sale.",
  "Live vehicle": "A vehicle that has held its first closing: investors are admitted, their money is in the vehicle's account and they appear on the cap table. Before that it is a draft or open for commitments.",
  "NAV method": "Later investors buy in at (net asset value plus expenses paid to date) divided by the number of units. Needed once an investment has been revalued or a distribution made. Not available until the unit register exists.",
  "Unit": "One share of the vehicle. Holdings are recorded by the platform's register; your documents set the issue price and any later fairness charge.",
  "Default": "When an investor fails to pay a capital call on time. The documents set out what happens: interest, a loan, or in the worst case losing the position.",
  "Drag-along": "If a large enough majority of investors agree to sell, the rest must sell too on the same terms. Prevents one holdout from blocking an exit.",
  "Special resolution": "A vote that needs a high majority (66% here) to pass. Used for big changes such as amending the agreement or removing the GP.",
  "Ordinary resolution": "A vote that passes with more than half of the votes cast, counted by units held (not by heads) unless the agreement says otherwise.",
  "Quorum": "The minimum share of units (not people) that must take part for a vote to count.",
  "Advisory committee (LPAC)": "A small group of investor representatives who review conflicts and give advice. It does not run the vehicle.",
  "Accredited investor": "A person or entity meeting income, asset or professional tests that allow them to buy private securities. The tests differ between the US and Canada; your lawyer confirms which applies.",
  "Rule 506(b)": "US private-offering route with no public advertising. You need a reasonable basis to believe each investor is accredited: a checked box alone is not enough; a documented relationship and a substantive questionnaire support it, and your lawyer confirms.",
  "Rule 506(c)": "US exemption. You may advertise publicly, but you must verify each investor's accredited status with documents or a third-party letter.",
  "Section 3(c)(1)": "US rule that lets a private vehicle avoid registering as an investment company if it has no more than 100 beneficial owners. Some investor entities are counted by looking through to their owners; your lawyer confirms the counting method.",
  "Qualifying venture capital fund (QVCF)": "A US venture vehicle of US$12 million or less (counting commitments and contributions) that may have up to 250 beneficial owners instead of 100, provided it only makes venture-style investments and borrows very little. Your lawyer confirms eligibility.",
  "Exempt reporting adviser (ERA)": "US status for a manager that advises only venture or small private funds. It files a short form with the SEC but is not fully registered.",
  "NI 45-106": "The Canadian rule listing the exemptions that let you sell securities privately, including the accredited investor exemption.",
  "Investment fund (Canada)": "A Canadian legal label. If a vehicle counts as an \"investment fund\", its manager may need to register. Whether an SPV counts depends on the facts, so a lawyer confirms it.",
  "Investment Canada Act": "Canadian law that reviews investments by non-Canadians in Canadian businesses. Relevant when the GP or manager is foreign-controlled.",
  "CFIUS": "The US committee that reviews foreign investment in US businesses on national-security grounds.",
  "KYC / AML": "Identity and anti-money-laundering checks every investor must pass before money is accepted.",
  "Beneficial owner": "Two uses. For identity checks: the real person who ultimately owns or controls an investor entity or the GP. For the US 100-investor count: each person counted as owning the vehicle's securities, sometimes looking through entities. Your lawyer confirms the count.",
  "Side letter": "A private agreement giving one investor different terms. Best practice is none, or full disclosure with the same terms offered to others (\"most-favoured nation\").",
  "Most-favoured nation (MFN)": "A promise that if one investor gets a better term, others may claim it too.",
  "In-kind distribution": "Paying investors with shares instead of cash, for example after a listing.",
  "Recycling": "Reinvesting money from an exit instead of paying it out.",
  "Partnership representative": "The person a US partnership must name to deal with the tax authority on its behalf.",
  "EIN / Business Number": "The vehicle's tax identification number: EIN in the US, Business Number (BN) in Canada. Needed to open a bank account.",
  "Escrow": "Money held by a third party (often a lawyer or escrow agent) under written release conditions until the closing. It separates subscription money from operating cash; its protection depends on the holder, the terms and local law.",
  "FATCA": "US tax-information rules. Vehicles may have to identify US account holders and report them. The vehicle's classification decides what must be filed; your accountant records it.",
  "Common Reporting Standard (CRS)": "The international version of FATCA used by Canada and many other countries. Investors give their tax residence; the vehicle may report it.",
  "GIIN": "The registration number a vehicle gets if it must register under FATCA. Not every SPV needs one.",
  "HST": "Canadian sales tax (harmonised GST). Management fees charged to a Canadian vehicle may attract it; your accountant confirms registration and recovery.",
  "T5013": "The Canadian partnership information return and the slip each investor receives for their tax filing.",
  "NR4": "The Canadian slip reporting payments to non-resident investors and any tax withheld.",
  "Schedule K-1": "The US form each investor receives from a partnership showing their share of income, gains and losses for their tax return.",
  "Partnership representative (BBA)": "The person or entity a US partnership must name to deal with the IRS; if an entity, a named individual must be designated. Its decisions bind all partners.",
  "Qualified client": "A stricter US test than accredited investor. If the manager is an SEC-registered adviser, only qualified clients may be charged a profit share.",
  "Benefit-plan investor": "US pension and retirement money. If it makes up 25% or more of a class of units, special fiduciary rules can apply, so many vehicles cap it.",
  "Clawback (giveback)": "The manager's promise to return profit share it received early if, by the end, investors did not get what the waterfall promised.",
  "ASPE / US GAAP / IFRS": "The accounting rule-books. ASPE is for private Canadian companies; US GAAP for US entities; IFRS is international. The choice affects how investments are valued and shown in the statements.",
  "Fair value": "The price an investment would fetch in an orderly sale today. Harder to judge for private companies, so vehicles say how and when they estimate it.",
  "Professional indemnity (PI) insurance": "Covers the manager if it makes a professional mistake. Different from D&O insurance, which covers directors and officers personally.",
  "Removal for cause": "Investors may replace the GP after serious misconduct, usually by a simple majority. \"Without cause\" (no-fault) removal needs no reason but a higher vote and often compensation.",
  "Excused investor": "An investor allowed to skip a particular investment (for example a legal or policy conflict) without being in default.",
  "Valuation date": "The fixed date on which the vehicle values its holdings for statements and any unit pricing.",
  "Source of wealth": "Where an investor's money originally came from. Asked in identity checks for larger amounts.",
  "Withholding tax": "Tax the vehicle must deduct from payments to certain investors (especially non-residents) and send to the tax authority.",
  "Maker-checker": "A control where one person prepares an action and a different person approves it. Recorded as an intention on this platform (second approver) but not enforced yet.",
  "Form D": "US notice filed with the SEC within 15 days after the first sale of securities.",
  "Form 45-106F1": "Canadian report of exempt distribution filed within 10 days after selling securities.",
  "Mode A / B / C": "A: one investment. B: several investments from one pool. C: several investments each kept in its own compartment (series) — recorded as a draft only; creation is not available yet."
};
export const SPV_WIZARD_COMPARE: Record<string, CompareCard> = {
  "fee_option": {
    "title": "Which fee option suits this vehicle?",
    "cols": [
      "Option 1 — Fixed",
      "Option 2 — Profit share",
      "Option 3 — Mixed",
      "Custom — as agreed"
    ],
    "rows": [
      [
        "Set-up fee",
        "Full",
        "Reduced",
        "Middle",
        "Whatever was agreed"
      ],
      [
        "Yearly fee",
        "Yes",
        "None (nil by definition)",
        "Reduced",
        "As agreed, or nil"
      ],
      [
        "Profit share (carry)",
        "None",
        "Suggested 20% — you confirm",
        "Suggested 10% — you confirm",
        "As agreed (no suggestion)"
      ],
      [
        "Best when",
        "Investors want the manager's own fees specified up front; short-lived single deal",
        "Investors want more of the manager's pay linked to profits",
        "Multi-year pooled vehicles",
        "A negotiated or already-signed schedule that fits none of the three shapes"
      ],
      [
        "Investor sees",
        "Specified manager fees; outside costs (lawyer, accountant, bank) still vary",
        "Fewer running fees, but set-up, transaction and event fees may still apply; profit shared later",
        "Both, smaller",
        "Exactly the agreed lines — read the line-by-line disclosure next to this table"
      ]
    ]
  },
  "us_exempt": {
    "title": "Private invitations or public advertising?",
    "cols": [
      "Rule 506(b)",
      "Rule 506(c)"
    ],
    "rows": [
      [
        "Can you advertise publicly?",
        "No",
        "Yes"
      ],
      [
        "Who may invest",
        "Investors you already know; accredited (and up to 35 others with more disclosure — not supported here)",
        "Verified accredited investors only"
      ],
      [
        "How status is proven",
        "Issuer needs a reasonable basis to believe it; a bare tick-box is not enough",
        "Documents or a third-party letter, checked (verification required)"
      ],
      [
        "Investor effort",
        "Lower",
        "Higher"
      ],
      [
        "Platform scope allowed",
        "Private, invite-only, Collective",
        "Adds Network (general solicitation)"
      ]
    ]
  },
  "deal": {
    "title": "Three ways to structure what it invests in",
    "cols": [
      "One business",
      "Several, one pool",
      "Several, kept separate"
    ],
    "rows": [
      [
        "Investors approve each deal?",
        "Investors already know the deal; an approval right is a documents-only term",
        "Default no (you decide within the mandate)",
        "Documents-only, per compartment"
      ],
      [
        "Risk sharing",
        "All in one",
        "Spread across the pool",
        "Each compartment stands alone"
      ],
      [
        "Typical life",
        "Until that business exits",
        "Several years",
        "Open-ended"
      ],
      [
        "Ready today?",
        "Yes",
        "Yes",
        "Draft only — compartment accounting is not available"
      ]
    ]
  },
  "closing_method": {
    "title": "How do later investors buy in?",
    "cols": [
      "Same price (par)",
      "Current value (NAV)"
    ],
    "rows": [
      [
        "Price per unit",
        "One dollar, like the first investors (only while nothing has been revalued and no distribution has been made)",
        "(Net asset value + expenses paid to date) ÷ units"
      ],
      [
        "Fairness to early investors",
        "A small equalisation charge compensates them",
        "Price itself reflects any change in value"
      ],
      [
        "When it works",
        "While investments are still held at cost",
        "After an investment has been revalued"
      ],
      [
        "Available now?",
        "Yes",
        "Not yet — needs the unit register"
      ]
    ]
  },
  "funds_handling": {
    "title": "Where does investors' money sit before the closing?",
    "cols": [
      "Vehicle account after signing",
      "Escrow / trust account"
    ],
    "rows": [
      [
        "Who holds it",
        "The vehicle's own bank account",
        "A lawyer or escrow agent"
      ],
      [
        "Investor protection",
        "Depends on money being called only after signing and bank details being verified",
        "Separates the money until release conditions are met; depends on the holder and terms"
      ],
      [
        "Cost",
        "No separate holder fee; bank charges apply",
        "Escrow fee (fee book line)"
      ],
      [
        "Typical for",
        "Most SPVs",
        "Larger first closings or unfamiliar investor groups"
      ]
    ]
  }
};
/** What to have ready, by path (P1 = bring your own vehicle, P2 = build it yourself). */
export const SPV_WIZARD_NEEDS: Record<string, string[]> = {
  "common": [
    "The legal name you want (your lawyer confirms the suffix rules)",
    "Who at your firm will be the second approver (recorded only)",
    "Your lawyer's and accountant's names (or \"not yet\")",
    "The fee option you prefer",
    "A target amount and a minimum per investor"
  ],
  "P1": [
    "Your signed partnership agreement and the values in it",
    "Your registration certificate",
    "Bank account details",
    "Your current investor list (if investors are already in)"
  ],
  "P2": [
    "A lawyer lined up to prepare or review documents (the platform does not prepare documents)",
    "Your GP company details"
  ]
};
/** [when, what, who, detail, state, investorSees] */
export const SPV_WIZARD_TIMELINE: ReadonlyArray<readonly string[]> = [
  [
    "Today",
    "Vehicle created and opened",
    "You",
    "Your sign-off is recorded and the vehicle exists; it opens at creation, as today. Nothing is shown to any investor until you invite them; nothing is binding for an investor until they commit; every configuration change creates a new numbered version of your answers.",
    "draft",
    "Nothing yet"
  ],
  [
    "Days 1–5",
    "Documents prepared by your lawyer and attached",
    "You · your lawyer",
    "Your lawyer prepares the documents from the answers recorded here; you register each one on the vehicle and attach it to the checklist. Release to investors is a separate, explicit step per document.",
    "draft",
    "Nothing yet"
  ],
  [
    "Days 3–10",
    "GP formed, tax number obtained, bank account opened",
    "You",
    "The general partner company is registered, the tax number applied for, and a bank account opened in the vehicle's own name. Bank details are verified by a call-back before anyone is asked to send money.",
    "draft",
    "Nothing yet"
  ],
  [
    "Days 5–20",
    "Investors invited; identity and status checks",
    "You · your investors · the platform",
    "You invite people from your CRM or by email. They see the summary terms, complete identity checks, confirm their investor status and tell you how much they intend to invest (a soft circle). They cannot see the documents until released, and cannot commit yet.",
    "draft",
    "Summary terms; indicate interest"
  ],
  [
    "Day 20–30",
    "Investors commit (the vehicle is already open)",
    "You (the second approver is recorded, not enforced)",
    "Commitments are recorded on the existing register; the second approver is recorded as an intention only.",
    "open",
    "Documents; sign; commit"
  ],
  [
    "First closing",
    "THE VEHICLE IS LIVE — money in, investors admitted",
    "You · your bank · the cap-table engine",
    "This is the moment the vehicle becomes live: the minimum to proceed is reached (or waived), subscription money has arrived in the vehicle's account, and the admitted investors appear on the cap table with their commitments and funded amounts. Set-up fees are collected. The securities notice is filed within the deadline (US 15 days, Canada 10 days). After this point, Schedule A terms change only by amendment.",
    "live (first closing)",
    "Their position on the cap table; confirmations; receipts"
  ],
  [
    "Offering period",
    "Later closings (if you allowed them)",
    "You · later investors",
    "New investors join at the same price (or with an equalisation memo) until the offering period ends. Each closing is recorded the same way as the first.",
    "live",
    "Updated cap table"
  ],
  [
    "After closing",
    "Investment made",
    "The GP / manager",
    "Funds are wired to the business (or to the first companies of a pool); the shares are recorded; the per-investment fee, if any, is collected; investors are notified with the investment record.",
    "deployed",
    "Investment record; portfolio"
  ],
  [
    "Ongoing",
    "Reporting, statements and tax slips",
    "Manager · accountant · (administrator if named)",
    "Updates at the cadence you chose, annual statements within the deadline you set, tax slips (K-1 or T5013) each year, yearly fee collected if any. Investors see everything in their own portal; they never see each other unless they opt in.",
    "deployed",
    "Reports; statements; tax slips"
  ],
  [
    "Exit or distribution",
    "Money comes back",
    "The GP / manager · the cap-table and fee engines",
    "When the business is sold or pays out: costs and the distribution fee (if any) come off first, investors get their money back, then any minimum return, then the manager's catch-up (if any), then the remaining profit is split at the profit-share percentage. On the platform, the profit split is applied automatically; the minimum return appears on distribution previews and the catch-up is a documents term you apply yourself. For a pooled vehicle this can happen several times; for a single deal usually once.",
    "distributing",
    "Distribution statement; cash"
  ],
  [
    "Wind-down",
    "Vehicle closed",
    "The GP / manager · accountant",
    "Final statements and tax slips, the wind-down fee if any, dissolution filing, records kept for the retention period. Investors keep access to their documents, statements and tax records.",
    "wound down",
    "Final statements; archive access"
  ]
];

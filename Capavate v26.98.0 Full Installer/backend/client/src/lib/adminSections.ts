/**
 * WAVE 5 · W5-A — admin sections: the metadata behind the admin sidebar's product-area
 * headings, the "Find a page" filter and the six section overview pages.
 *
 * The page LIST is not here. It is `adminNav` in `client/src/components/AppShell.tsx`
 * (LD-W5-01, LD-W5-02): the sidebar, the filter and the overview cards all read that one
 * array, so they cannot disagree. This file only carries what `adminNav` does not:
 *   - per section: the overview path, a one-sentence description, related pages that live
 *     in another section but belong on this overview (pricing cards, legal bridges);
 *   - per page (keyed by the nav href): a one-sentence purpose, a plain-language name where
 *     the shipped label is not the owner's word, search synonyms, secondary buttons, and the
 *     status source where an EXISTING endpoint supplies a fact (LD-W5-03; no new endpoint);
 *   - the pricing deep links → `/admin/fees?tab=` mapping and the fee-group active rule;
 *   - the tolerant reader/writer for the `admin.nav.open` preference.
 *
 * This module imports nothing from AppShell (AppShell imports it), so there is no cycle.
 */

export type AdminSectionKey =
  | "home"
  | "capavate"
  | "collective"
  | "partners"
  | "spvs"
  | "legal"
  | "pricing"
  | "platform";

export const ADMIN_SECTION_KEYS: readonly AdminSectionKey[] = [
  "home",
  "capavate",
  "collective",
  "partners",
  "spvs",
  "legal",
  "pricing",
  "platform",
];

export function isAdminSectionKey(v: unknown): v is AdminSectionKey {
  return typeof v === "string" && (ADMIN_SECTION_KEYS as readonly string[]).includes(v);
}

/** The six sections that have an overview page (LD-W5-02). Home and Pricing & Fees have none. */
export type AdminOverviewSectionKey = "capavate" | "collective" | "partners" | "spvs" | "legal" | "platform";

export const ADMIN_OVERVIEW_SECTIONS: readonly AdminOverviewSectionKey[] = [
  "capavate",
  "collective",
  "partners",
  "spvs",
  "legal",
  "platform",
];

export interface AdminSectionInfo {
  /** The overview route, or null for a section without one. */
  overviewHref: string | null;
  /** One sentence under the overview title. Admin-only literal (LD-W5-14). */
  description: string;
  /** Pages from OTHER sections shown as a second card group on this overview. Each must be an adminNav href. */
  related: readonly string[];
  /** Heading for the related group. */
  relatedTitle?: string;
}

/* v26.94.0 — retired-in-place flag (pattern of ApplyToCollective.tsx W220_RENDER_SUPERSEDED_COPY). */
const RELEASE_2694_RENDER_SUPERSEDED_COPY = false;

export const ADMIN_SECTIONS: Record<AdminSectionKey, AdminSectionInfo> = {
  home: {
    overviewHref: null,
    description: "The admin dashboard and your own inbox.",
    related: [],
  },
  capavate: {
    overviewHref: "/admin/sections/capavate",
    description:
      "The founder and investor product: companies, contacts, nominations and requests, and the engine's formulas, regions and telemetry.",
    related: ["/admin/fees"],
    relatedTitle: "Prices for this section live in Pricing & Fees",
  },
  collective: {
    overviewHref: "/admin/sections/collective",
    description:
      "The members' network: who applies, who waits, who is a member, what they post, and the Collective's own settings.",
    related: ["/admin/fees"],
    relatedTitle: "Prices for this section live in Pricing & Fees",
  },
  partners: {
    overviewHref: "/admin/sections/partners",
    description:
      "Firms that bring companies and run vehicles on Capavate: who they are, how they are classified and how they are charged.",
    related: ["/admin/fees/vehicle-fees", "/admin/fees/discounts-referrals"],
    relatedTitle: "Money for this section lives in Pricing & Fees",
  },
  spvs: {
    overviewHref: "/admin/sections/spvs",
    description:
      "Running vehicles: the compliance console, review items, the launch check, events and scheduled jobs, and the managed-vehicle registers.",
    related: ["/admin/mspv/fee-schedules", "/admin/fees/vehicle-fees", "/admin/jurisdictions", "/admin/templates", "/admin/filing-rules"],
    relatedTitle: "Related pages in Pricing & Fees and Legal content & rules",
  },
  legal: {
    overviewHref: "/admin/sections/legal",
    /* v26.94.0 (B15) — RETIRED IN PLACE, NOT DELETED: the superseded description called every item counsel-approved. */
    description: RELEASE_2694_RENDER_SUPERSEDED_COPY
      ? "The counsel-approved content and rules the platform applies: jurisdictions, filing and tax rules, templates, requirements, attestations, disclosures and guidance wording."
      : "The content and rules the platform applies, each with its own status and approval record: jurisdictions, filing and tax rules, templates, requirements, attestations, disclosures and guidance wording.",
    related: [],
  },
  pricing: {
    overviewHref: null,
    description: "Every price and payment, behind one console.",
    related: [],
  },
  platform: {
    overviewHref: "/admin/sections/platform",
    description:
      "Accounts and access, release settings, email and notifications, the Capavate and Collective bridge, and the audit records.",
    related: [],
  },
};

/** Status sources (LD-W5-03). Each names the EXISTING endpoint(s) it reads; `summarise` returns the
 *  line to show, or null when the response does not have the expected shape (shown as unavailable). */
export type AdminStatusKey =
  | "partners"
  | "collectiveApplications"
  | "consortiumApplications"
  | "reviewQueue"
  | "schedulers"
  | "complianceConsole"
  | "discountCodes";

export interface AdminStatusSource {
  endpoints: readonly string[];
  summarise: (bodies: readonly unknown[]) => string | null;
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const isCount = (v: unknown): v is number => typeof v === "number" && Number.isSafeInteger(v) && v >= 0;
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export const ADMIN_STATUS_SOURCES: Record<AdminStatusKey, AdminStatusSource> = {
  /* GET /api/admin/partners — the response total (not a page length). */
  partners: {
    endpoints: ["/api/admin/partners"],
    summarise: ([b]) => (isObj(b) && isCount(b.total) ? plural(b.total, "partner on record", "partners on record") : null),
  },
  /* GET /api/admin/collective/applications — items still submitted or under review. */
  collectiveApplications: {
    endpoints: ["/api/admin/collective/applications"],
    summarise: ([b]) => {
      if (!isObj(b) || !Array.isArray(b.items)) return null;
      const n = b.items.filter((i) => isObj(i) && (i.status === "submitted" || i.status === "reviewing")).length;
      return plural(n, "application waiting for review", "applications waiting for review");
    },
  },
  /* GET /api/admin/consortium/applications — totals for submitted and under_review. */
  consortiumApplications: {
    endpoints: [
      "/api/admin/consortium/applications?status=submitted&limit=1",
      "/api/admin/consortium/applications?status=under_review&limit=1",
    ],
    summarise: ([a, b]) => {
      if (!isObj(a) || !isObj(b) || !isCount(a.total) || !isCount(b.total)) return null;
      return plural(a.total + b.total, "application waiting for review", "applications waiting for review");
    },
  },
  /* GET /api/admin/review-queue?status=open — open items on every vehicle. */
  reviewQueue: {
    endpoints: ["/api/admin/review-queue?status=open"],
    summarise: ([b]) => (isObj(b) && Array.isArray(b.items) ? plural(b.items.length, "open item", "open items") : null),
  },
  /* GET /api/admin/mspv/schedulers — the off flag and the job count (operations/routes.ts). */
  schedulers: {
    endpoints: ["/api/admin/mspv/schedulers"],
    summarise: ([b]) => {
      if (!isObj(b) || !isObj(b.schedulers)) return null;
      const s = b.schedulers;
      if (typeof s.off !== "boolean" || !Array.isArray(s.jobs)) return null;
      return `${plural(s.jobs.length, "job", "jobs")} · scheduled runs ${s.off ? "switched off" : "switched on"}`;
    },
  },
  /* GET /api/admin/mspv/console — the wire shape is `{ ok, console }` (operations/routes.ts:53);
     console.vehicles.total is the MANAGED vehicle count (operations/console.ts:352). Post-build
     review A: the first version read `vehicles` at the top level and always showed unavailable. */
  complianceConsole: {
    endpoints: ["/api/admin/mspv/console?limit=1&offset=0"],
    summarise: ([b]) =>
      isObj(b) && isObj(b.console) && isObj(b.console.vehicles) && isCount(b.console.vehicles.total)
        ? plural(b.console.vehicles.total, "managed vehicle", "managed vehicles")
        : null,
  },
  /* GET /api/admin/pricing-models — discount codes across every pricing model. */
  discountCodes: {
    endpoints: ["/api/admin/pricing-models"],
    summarise: ([b]) => {
      if (!isObj(b) || !Array.isArray(b.models)) return null;
      let n = 0;
      for (const m of b.models) {
        if (!isObj(m)) return null;
        if (m.discountCodes === undefined || m.discountCodes === null) continue;
        if (!Array.isArray(m.discountCodes)) return null;
        n += m.discountCodes.length;
      }
      return plural(n, "discount code", "discount codes");
    },
  },
};

export interface AdminPageAction {
  label: string;
  href: string;
}

export interface AdminPageMeta {
  /** One sentence: what the page is for. */
  purpose: string;
  /** The owner's word for the page where it differs from the shipped nav label (U2). */
  plainName?: string;
  /** Extra words "Find a page" matches. */
  synonyms?: readonly string[];
  /** Secondary buttons on the overview card. */
  secondary?: readonly AdminPageAction[];
  /** Status line source, only where an existing endpoint supplies the fact (LD-W5-03). */
  status?: AdminStatusKey;
}

/** Keyed by the adminNav href. Every key must be an adminNav href (tested). */
export const ADMIN_PAGE_META: Record<string, AdminPageMeta> = {
  /* Home */
  "/admin/dashboard": { purpose: "Platform-wide health, fundraising flow and recent activity.", synonyms: ["home", "overview"] },
  "/admin/inbox": { purpose: "Notices addressed to you as the signed-in administrator.", synonyms: ["my notices", "messages"] },

  /* Capavate */
  "/admin/companies": { purpose: "Every company on the platform; open one for its profile and history.", synonyms: ["founders", "tenants"] },
  "/admin/investors": {
    purpose: "The admin contact list for investors, founders and partners; every change is audited.",
    plainName: "Contacts CRM",
    synonyms: ["contacts", "crm", "people"],
    secondary: [{ label: "Bulk import", href: "/admin/investors/import" }],
  },
  "/admin/nominations": { purpose: "Companies and people nominated by users, waiting for a decision.", synonyms: ["nominate"] },
  "/admin/wishlist": { purpose: "Requests and ideas users sent through the Wish List.", synonyms: ["feedback", "feature requests"] },
  "/admin/crm-dedup-review": {
    purpose: "Contacts that share an email address; decide whether to merge them or keep them apart.",
    synonyms: ["duplicates", "merge contacts", "crm"],
  },
  "/admin/formulas": { purpose: "The versioned formulas behind the cap-table engine; built-in ones are read-only.", synonyms: ["cap table", "math"] },
  "/admin/regions": { purpose: "Add and review operating regions and their regional rules.", synonyms: ["countries", "region extensions"] },
  "/admin/reconciliation": {
    purpose: "A demonstration of the engine checked against the reference computation; not live company records.",
    plainName: "Reconciliation (demo)",
    synonyms: ["demo", "engine check"],
  },
  "/admin/telemetry": { purpose: "The recorded stream of cap-table and round events.", synonyms: ["events", "analytics"] },
  "/admin/pulse-symbols": { purpose: "The market symbols shown in the Pulse index; members see only the enabled ones.", synonyms: ["market data", "ticker", "watchlist"] },

  /* Collective */
  "/admin/collective/applications": {
    purpose: "Applications to join the Collective: review, approve or reject them.",
    plainName: "Applications",
    synonyms: ["join requests", "membership applications"],
    status: "collectiveApplications",
  },
  "/admin/collective/waitlist": { purpose: "Sign-ups collected while the Collective is invite-only.", plainName: "Waitlist", synonyms: ["beta", "signups"] },
  "/admin/collective/members": { purpose: "Current Collective members and their standing.", plainName: "Members", synonyms: ["membership"] },
  "/admin/posts": { purpose: "Review, flag, hide or restore network posts; every action is audited.", synonyms: ["moderation", "posts", "feed"] },
  "/admin/integrations": {
    purpose: "Choose and configure the live provider for the Collective market data widget.",
    plainName: "Market Data widget",
    synonyms: ["market data", "provider", "api key"],
  },
  "/admin/collective/settings": { purpose: "Configuration for the Collective, reflected on the public membership page.", synonyms: ["collective config"] },

  /* Consortium Partners */
  "/admin/partners": {
    purpose: "Every Consortium Partner: tier, subscription, signed agreement and tax-form state. Open one for its detail page.",
    synonyms: ["firms", "roster", "consortium"],
    secondary: [{ label: "Referral queue", href: "/admin/consortium-applications" }],
    status: "partners",
  },
  "/admin/consortium-applications": {
    purpose: "New firm applications, partner promotions and the referral queue, where a partner's request to refer a company is decided.",
    plainName: "Applications & referrals",
    synonyms: ["referral", "referrals", "refer a company", "promotions", "partner applications"],
    status: "consortiumApplications",
  },
  "/admin/comped-memberships": {
    purpose: "Give a company or a partner membership standing without a payment; never counted as revenue.",
    synonyms: ["complimentary", "free membership", "grant"],
  },
  "/admin/partner-taxonomy": { purpose: "The kinds of firm a partner can be, and their sub-types.", synonyms: ["partner types", "classification"] },
  "/admin/company-taxonomy": { purpose: "The sector and stage labels partners apply to the companies they bring in.", synonyms: ["sectors", "industries"] },
  "/admin/partner-responders": { purpose: "Partners available to answer members' Ask-an-Expert questions.", synonyms: ["ask an expert", "experts"] },
  "/admin/partner-integrations": { purpose: "Intake partners, their API integrations and keys, and the companies they send to Capavate.", synonyms: ["api", "api keys", "intake", "accelerator"] },

  /* SPVs & vehicles */
  "/admin/mspv/console": {
    purpose: "Compliance state across every managed vehicle, with the platform-wide items beside it.",
    synonyms: ["compliance", "managed vehicles", "spv"],
    status: "complianceConsole",
  },
  "/admin/review-queue": { purpose: "Review items on every vehicle; close any open item.", synonyms: ["review", "tasks"], status: "reviewQueue" },
  "/admin/spv-launch-gate": { purpose: "The SPV launch check and its administrator override.", synonyms: ["launch", "launch check", "gate"] },
  "/admin/vehicle-events": { purpose: "Vehicle events: the outbox, deliveries, the on-demand cycle and reasoned retries.", synonyms: ["outbox", "deliveries"] },
  "/admin/mspv/schedulers": { purpose: "Scheduled jobs, their recent runs, and running a job now.", synonyms: ["jobs", "cron", "scheduler"], status: "schedulers" },
  "/admin/mspv/distribution-sequences": { purpose: "Counsel-approved distribution order rules for each legal form.", synonyms: ["waterfall", "distributions"] },
  "/admin/managed-time": { purpose: "Time budgets and time entries for managed vehicles.", synonyms: ["hours", "timesheet"] },
  "/admin/verification-providers": { purpose: "Identity verification providers and their webhook state.", synonyms: ["kyc", "identity", "verification"] },
  "/admin/bank-details": { purpose: "Bank detail records waiting for dual-control confirmation.", synonyms: ["bank", "banking", "payout details"] },
  "/admin/managed-fees": { purpose: "Managed fee charges, settlements and disbursements recorded outside the platform.", synonyms: ["settlements", "administration fee"] },

  /* Legal content & rules */
  "/admin/jurisdictions": { purpose: "Which jurisdictions and legal forms are open for managed vehicles.", synonyms: ["countries", "legal forms"] },
  "/admin/jurisdiction-packs/review": { purpose: "Draft jurisdiction packs waiting for counsel review.", synonyms: ["packs", "counsel review"] },
  "/admin/filing-rules": { purpose: "Counsel-approved filing rule sets behind the vehicle filing calendar, and holiday calendars.", synonyms: ["filings", "calendar", "deadlines"] },
  "/admin/tax-packages": { purpose: "Tax package contents and account mappings prepared for accountant review.", synonyms: ["tax", "gifi", "cpa", "k-1", "schedule k-1", "k1", "t5013", "tax forms"] },
  "/admin/tax-identity/residue": { purpose: "Tax identity records that still need a decision.", synonyms: ["tax id", "tin"] },
  "/admin/templates": { purpose: "The document template library: import, approve, retire and kinds.", synonyms: ["documents", "forms"] },
  "/admin/requirements": { purpose: "Counsel rule sets behind the managed requirement checks.", synonyms: ["rules", "checks", "kyc"] },
  "/admin/attestations": { purpose: "Statements investors confirm, by residency and vehicle jurisdiction.", synonyms: ["accreditation", "investor statements"] },
  /* v26.94.0 (B15) — RETIRED IN PLACE, NOT DELETED: the superseded purpose called every text counsel-approved. */
  "/admin/disclosures": {
    purpose: RELEASE_2694_RENDER_SUPERSEDED_COPY
      ? "Counsel-approved disclosure texts and their versions."
      : "Disclosure texts and their versions, with the status and counsel reference of each.",
    synonyms: ["legal text", "notices"],
  },
  "/admin/guidance": { purpose: "The approved wording behind help, notices, refusals, glossary and lessons.", synonyms: ["help text", "wording", "copy"] },

  /* Pricing & Fees */
  "/admin/fees": {
    purpose: "The one console for every price and payment across Capavate, the Collective and Consortium Partners.",
    synonyms: ["pricing", "prices", "fees", "payments", "billing"],
  },
  "/admin/fees/vehicle-fees": { purpose: "What each vehicle pays, opened on the vehicle fees view of the pricing console.", synonyms: ["spv fees", "deployment fee", "annual fee"] },
  "/admin/fees/discounts-referrals": {
    purpose: "Discount codes, the referral queue and referral earnings on one page.",
    synonyms: ["discount", "coupon", "promo", "promo code", "referral", "referrals"],
    status: "discountCodes",
  },
  "/admin/mspv/fee-schedules": { purpose: "Counsel-approved filing fee schedules behind the filing calendar.", synonyms: ["government fees", "filing costs"] },
  "/admin/fees/money": { purpose: "Payments in and out, opened on the Payments tab of the pricing console; the ledger and invoices sit beside it.", synonyms: ["payments", "ledger", "invoices", "payouts"] },

  /* Platform & security */
  "/admin/users": { purpose: "Every account that can sign in: roles, suspension, sign-out and password reset.", synonyms: ["accounts", "auth", "login", "roles"] },
  "/admin/release-switches": { purpose: "This release's platform settings; every change needs a reason and is kept in history.", synonyms: ["settings", "flags", "switches"] },
  "/admin/lifecycle-policies": { purpose: "Thresholds that apply across the workspace; saving sends the change on to the Collective.", synonyms: ["thresholds", "policies"] },
  "/admin/platform-surfaces": { purpose: "The live route list, data rulings, audit incidents and the bridge mode statement.", synonyms: ["routes", "integrity"] },
  "/admin/email": { purpose: "Email campaigns, system templates and delivery.", synonyms: ["mail", "smtp", "templates"] },
  "/admin/notifications": { purpose: "Author, target, schedule and monitor notification campaigns.", plainName: "Notification campaigns", synonyms: ["campaigns", "alerts"] },
  "/admin/bridge": { purpose: "The signed event bridge between Capavate and the Collective, with its outbox.", synonyms: ["outbox", "events"] },
  "/admin/bridge-history": { purpose: "Resolved bridge events, filterable by event type.", synonyms: ["event history"] },
  "/admin/sync": { purpose: "Capavate and Collective sync health, drift and replay.", synonyms: ["drift", "replay"] },
  "/admin/migration": { purpose: "The migration walk-through over seed data, where enabled.", synonyms: ["import"] },
  "/admin/audit-log": { purpose: "The hash-chained admin audit log and event log.", synonyms: ["audit", "history"] },
  "/admin/audit-chain-verify": { purpose: "Verify the audit hash chain and resolve chain incidents.", synonyms: ["audit", "integrity", "hash chain"] },
};

/* ---------------------------------------------------------------------------------------------
 * Pricing deep links (LD-W5-01). Path routes in App.tsx redirect to /admin/fees?tab=<tab>.
 * ------------------------------------------------------------------------------------------- */

export const FEES_PATH = "/admin/fees";

export const FEE_DEEP_LINK_TABS: Readonly<Record<string, string>> = {
  "/admin/fees/vehicle-fees": "vehicle-fees",
  "/admin/fees/discounts-referrals": "discounts-referrals",
  "/admin/fees/money": "payments",
};

function tabFromSearch(search: string): string | null {
  try {
    return new URLSearchParams(search.startsWith("?") ? search.slice(1) : search).get("tab");
  } catch {
    return null;
  }
}

/**
 * The fee-group active rule. Returns true/false for the four fee-console entries, or null for any
 * other href (the caller then applies the shipped rule). Exactly one fee entry is lit on /admin/fees:
 * the deep link whose tab is open, otherwise "Pricing & Payments".
 */
export function feeNavActive(href: string, pathname: string, search: string): boolean | null {
  const deepTab = Object.prototype.hasOwnProperty.call(FEE_DEEP_LINK_TABS, href) ? FEE_DEEP_LINK_TABS[href] : undefined;
  if (deepTab === undefined && href !== FEES_PATH) return null;
  const tab = tabFromSearch(search);
  const claimed = tab !== null && Object.values(FEE_DEEP_LINK_TABS).includes(tab);
  if (deepTab !== undefined) {
    /* the redirect path itself (one render before the Redirect lands) or the console on that tab */
    return pathname === href || (pathname === FEES_PATH && tab === deepTab);
  }
  /* href === /admin/fees */
  if (Object.prototype.hasOwnProperty.call(FEE_DEEP_LINK_TABS, pathname)) return false;
  if (pathname === FEES_PATH) return !claimed;
  return pathname.startsWith(FEES_PATH);
}

/* ---------------------------------------------------------------------------------------------
 * The admin.nav.open preference: an array of section keys. Anything else is ignored.
 * ------------------------------------------------------------------------------------------- */

export const ADMIN_NAV_OPEN_STORAGE_KEY = "admin.nav.open";

type StorageLike = Pick<Storage, "getItem" | "setItem">;

function defaultStorage(): StorageLike | null {
  try {
    return typeof window !== "undefined" && window.localStorage ? window.localStorage : null;
  } catch {
    return null;
  }
}

/** Reads the open sections. Missing, corrupt or foreign values yield an empty list; never throws. */
export function readOpenSections(storage: StorageLike | null = defaultStorage()): AdminSectionKey[] {
  if (!storage) return [];
  let raw: string | null;
  try {
    raw = storage.getItem(ADMIN_NAV_OPEN_STORAGE_KEY);
  } catch {
    return [];
  }
  if (raw === null) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];
  const out: AdminSectionKey[] = [];
  for (const v of parsed) if (isAdminSectionKey(v) && !out.includes(v)) out.push(v);
  return out;
}

/** Writes the open sections; a storage failure (quota, privacy mode) is ignored. */
export function writeOpenSections(keys: readonly AdminSectionKey[], storage: StorageLike | null = defaultStorage()): void {
  if (!storage) return;
  try {
    storage.setItem(ADMIN_NAV_OPEN_STORAGE_KEY, JSON.stringify(keys.filter(isAdminSectionKey)));
  } catch {
    /* presentation preference only */
  }
}

/* ---------------------------------------------------------------------------------------------
 * Find a page (U3): matches label, plain name, section title and synonyms.
 * ------------------------------------------------------------------------------------------- */

export interface FindableGroup {
  key?: string;
  title: string;
  items: ReadonlyArray<{ href: string; label: string }>;
}

export interface FindResult {
  href: string;
  label: string;
  plainName?: string;
  sectionTitle: string;
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

export function findAdminPages(query: string, groups: readonly FindableGroup[]): FindResult[] {
  const tokens = norm(query).split(" ").filter(Boolean);
  if (tokens.length === 0) return [];
  const out: FindResult[] = [];
  const seen = new Set<string>();
  for (const g of groups) {
    for (const item of g.items) {
      if (seen.has(item.href)) continue;
      const meta = Object.prototype.hasOwnProperty.call(ADMIN_PAGE_META, item.href) ? ADMIN_PAGE_META[item.href] : undefined;
      const hay = norm([item.label, meta?.plainName ?? "", g.title, ...(meta?.synonyms ?? [])].join(" "));
      if (tokens.every((t) => hay.includes(t))) {
        seen.add(item.href);
        out.push({ href: item.href, label: item.label, plainName: meta?.plainName, sectionTitle: g.title });
      }
    }
  }
  return out;
}

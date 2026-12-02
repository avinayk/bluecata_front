/**
 * Wave C-3 — Collective Member Directory
 * PII-filtered: no emails, no AUM, no check sizes.
 */

import { useState } from "react";
import { Link } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { apiRequest, ApiError } from "@/lib/queryClient";
/* Wave C (R-C-8) — the partner affiliation label and the directory-unavailable sentence come from
   seeded guidance records, with the seeded wording as the fallback while no record can be read. */
import { guidanceBody, useGuidance } from "@/lib/guidance";
import { COLLECTIVE_WAVE_C_SEED } from "@/lib/collectiveCopy.waveC.generated";
import { isCollectiveMembershipError, CollectiveMembershipNotice } from "@/lib/collectiveGateError";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Search, Users } from "lucide-react";
import { safeExternalHref } from "@/lib/safeUrl"; /* v25.17 Lane D NC3 — block javascript: URL XSS */
/* WAVE 87 · ITEM 1 — a DATE-ONLY value must not be parsed by `new Date()`:
   `new Date("2026-06-15")` is UTC midnight, which prints ONE DAY EARLY in every
   zone west of UTC (the owner is in New York). `fmtLocaleDate` keeps the exact
   rendered format of the call it replaces and removes only the shift.
   Shape evidence for each field is in build_log/wave87/W87_DATE_CENSUS.md §2. */
import { fmtLocaleDate } from "@/lib/format";

interface Member {
  id: string;
  displayName: string;
  kind: string;
  type: string;
  status: string;
  region: string;
  hqCountry: string;
  industries: string[];
  stages: string[];
  partnerWeight: number | null;
  partnerSince: string | null;
  website?: string | null;
  linkedinUrl?: string | null;
  tags: string[];
  initials: string;
  /* LD2776 · LD-4/LD-5 — sectors this member holds positions in (full list for a
     proven cap-table co-member; k-anonymous list otherwise); `coMember` marks a
     fellow cap-table member who is also a Collective member. */
  sectorsHeld?: string[];
  coMember?: boolean;
  /* Wave C (R-C-8) — present only for an approved member whose seat is held at an active, non-test
     partner; the server omits it otherwise (it also appears on masked rows, owner ruling W3 A).
     `sentence` is the completed approved sentence, rendered once by the server; `partnerLabel` is the
     partner's display name. Neither is an id. */
  partnerAffiliation?: PartnerAffiliation | null;
  /* The viewer's own row (the server's existing marker); the profile page resolves "me" through it. */
  self?: boolean;
}

/** The one wire shape of a row's partner affiliation: the completed approved sentence (rendered once, by the
 *  server) and the partner's name. Both are required; a row missing either carries no affiliation. */
export interface PartnerAffiliation { sentence: string; partnerLabel: string }

const DIRECTORY_UNAVAILABLE_KEY = "collective.directory.unavailable";
/** The directory's organisation placeholder; it is never an affiliation. */
const ORGANISATION_PLACEHOLDER = "Private Investor";

/** The row's affiliation sentence, shown exactly as the server sent it, or null. Anything other than the one
 *  wire shape (a string, a name-only object, a blank sentence or name) and the organisation placeholder
 *  is suppressed; the client never completes a sentence itself. */
export function affiliationSentence(a: unknown): string | null {
  if (!a || typeof a !== "object") return null;
  const { sentence, partnerLabel } = a as { sentence?: unknown; partnerLabel?: unknown };
  if (typeof sentence !== "string" || typeof partnerLabel !== "string") return null;
  const text = sentence.trim();
  const label = partnerLabel.trim();
  if (!text || !label || label === ORGANISATION_PLACEHOLDER) return null;
  return text;
}

const KIND_COLORS: Record<string, string> = {
  investor: "bg-blue-100 text-blue-700",
  consortium_partner: "bg-purple-100 text-purple-700",
  founder: "bg-emerald-100 text-emerald-700",
};

export default function CollectiveMembers() {
  const [search, setSearch] = useState("");
  const [kindFilter, setKindFilter] = useState("all");
  const [regionFilter, setRegionFilter] = useState("all");
  const [selectedMember, setSelectedMember] = useState<Member | null>(null);

  const { data, isLoading, error } = useQuery<{ members: Member[]; total: number }>({
    queryKey: ["/api/collective/members"],
    queryFn: async () => {
      /* LD2776 W2 R2 (Sol §8): a 200 that is not the contract is a READ FAILURE, never "No members found". */
      const j = await (await apiRequest("GET", "/api/collective/members")).json().catch(() => { throw new Error("malformed directory response"); });
      if (!j || !Array.isArray(j.members)) throw new Error("malformed directory response: members missing");
      return j as { members: Member[]; total: number };
    },
  });

  const members = data?.members ?? [];
  const copy = useGuidance([DIRECTORY_UNAVAILABLE_KEY], { audience: "investor" });
  const affiliationLabel = (m: Member): string | null => affiliationSentence(m.partnerAffiliation);
  const directoryUnavailable = error instanceof ApiError && error.code === "DIRECTORY_UNAVAILABLE";

  const filtered = members.filter((m) => {
    if (search && !m.displayName.toLowerCase().includes(search.toLowerCase())) return false;
    if (kindFilter !== "all" && m.kind !== kindFilter) return false;
    if (regionFilter !== "all" && m.region !== regionFilter) return false;
    return true;
  });

  const allRegions = Array.from(new Set(members.map((m) => m.region).filter(Boolean)));

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1
            className="text-xl font-semibold flex items-center gap-2"
            style={{ color: "#1A1A2E" }}
            data-testid="heading-members"
          >
            <Users className="h-5 w-5 text-[#cc0001]" />
            Member Directory
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Investors and consortium partners in the Collective.
          </p>
        </div>
        <Badge className="bg-[#cc0001]/10 text-[#cc0001] border-0" data-testid="badge-total-members">
          {data?.total ?? 0} members
        </Badge>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-3 items-center">
        <div className="relative flex-1 min-w-48 max-w-72">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
          <Input
            placeholder="Search members…"
            className="pl-9 text-sm h-9"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            data-testid="input-search-members"
          />
        </div>
        <Select value={kindFilter} onValueChange={setKindFilter}>
          <SelectTrigger className="w-40 h-9 text-sm" data-testid="select-filter-kind">
            <SelectValue placeholder="Kind" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All kinds</SelectItem>
            <SelectItem value="investor">Investor</SelectItem>
            <SelectItem value="consortium_partner">Partner</SelectItem>
          </SelectContent>
        </Select>
        <Select value={regionFilter} onValueChange={setRegionFilter}>
          <SelectTrigger className="w-36 h-9 text-sm" data-testid="select-filter-region">
            <SelectValue placeholder="Region" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All regions</SelectItem>
            {allRegions.map((r) => (
              <SelectItem key={r} value={r}>{r}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Member grid */}
      {error && (
        isCollectiveMembershipError(error) ? <CollectiveMembershipNotice /> : <div className="rounded-md bg-red-50 border border-red-200 p-4 text-sm text-red-700" data-testid="error-members">
          {directoryUnavailable
            ? guidanceBody(copy, DIRECTORY_UNAVAILABLE_KEY, COLLECTIVE_WAVE_C_SEED[DIRECTORY_UNAVAILABLE_KEY].body)
            : "The member directory could not be loaded right now. Nothing is shown; please retry."}
        </div>
      )}

      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[...Array(6)].map((_, i) => (
            <Skeleton key={i} className="h-24 w-full" />
          ))}
        </div>
      ) : error ? null /* LD2776 (W2 review): unavailable and "No members found" are mutually exclusive */ : filtered.length === 0 ? (
        <Card>
          <CardContent className="py-16 text-center text-slate-500" data-testid="empty-members">
            <Users className="h-10 w-10 mx-auto mb-3 text-slate-300" />
            <p className="text-sm font-medium">No members found</p>
            <p className="text-xs mt-1">Adjust your filters or check back later.</p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((member) => (
            <Card
              key={member.id}
              className="cursor-pointer hover:border-[#cc0001]/30 transition-colors"
              onClick={() => setSelectedMember(member)}
              data-testid={`card-member-${member.id}`}
            >
              <CardContent className="p-4">
                <div className="flex items-start gap-3">
                  <Avatar className="h-9 w-9 shrink-0">
                    <AvatarFallback
                      className="text-sm font-semibold text-white"
                      style={{ backgroundColor: "#cc0001" }}
                      data-testid={`avatar-${member.id}`}
                    >
                      {member.initials}
                    </AvatarFallback>
                  </Avatar>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="text-sm font-medium text-slate-800 truncate" data-testid={`name-${member.id}`}>
                        {member.displayName}
                      </p>
                      <Badge
                        className={`text-[10px] capitalize shrink-0 ${KIND_COLORS[member.kind] ?? "bg-slate-100 text-slate-500"}`}
                        data-testid={`badge-kind-${member.id}`}
                      >
                        {member.kind.replace("_", " ")}
                      </Badge>
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">{member.region} · {member.hqCountry}</p>
                    {affiliationLabel(member) && (
                      <p className="text-xs text-slate-600 mt-0.5" data-testid={`partner-affiliation-${member.id}`}>{affiliationLabel(member)}</p>
                    )}
                    {member.coMember && (
                      <p className="text-[10px] text-[#cc0001] mt-0.5" data-testid={`comember-${member.id}`}>Fellow cap-table member</p>
                    )}
                    {(member.sectorsHeld?.length ?? 0) > 0 && (
                      <div className="flex flex-wrap gap-1 mt-2" data-testid={`sectors-held-${member.id}`}>
                        <span className="text-[10px] text-slate-400">Holds positions in</span>
                        {member.sectorsHeld!.slice(0, 4).map((sec) => (
                          <span key={sec} className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] bg-[#cc0001]/10 text-[#cc0001]" data-testid={`chip-sector-held-${member.id}`}>
                            {sec}
                          </span>
                        ))}
                        {member.sectorsHeld!.length > 4 && (
                          <span className="text-[10px] text-slate-400">+{member.sectorsHeld!.length - 4}</span>
                        )}
                      </div>
                    )}
                    {member.industries.length > 0 && (
                      <div className="flex flex-wrap gap-1 mt-2">
                        {member.industries.slice(0, 3).map((ind) => (
                          <span
                            key={ind}
                            className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] bg-slate-100 text-slate-600"
                            data-testid={`chip-industry-${member.id}`}
                          >
                            {ind}
                          </span>
                        ))}
                        {member.industries.length > 3 && (
                          <span className="text-[10px] text-slate-400">+{member.industries.length - 3}</span>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Member detail drawer */}
      <Sheet open={!!selectedMember} onOpenChange={(open) => !open && setSelectedMember(null)}>
        <SheetContent side="right" className="w-80" data-testid="sheet-member-detail">
          {selectedMember && (
            <>
              <SheetHeader>
                <SheetTitle className="flex items-center gap-3" style={{ color: "#1A1A2E" }}>
                  <Avatar className="h-10 w-10">
                    <AvatarFallback
                      className="text-sm font-semibold text-white"
                      style={{ backgroundColor: "#cc0001" }}
                    >
                      {selectedMember.initials}
                    </AvatarFallback>
                  </Avatar>
                  <span data-testid="text-detail-name">{selectedMember.displayName}</span>
                </SheetTitle>
              </SheetHeader>
              {/* WAVE 8 / ORP-048 (DEF-048) — /collective/profile/:userId was
                  routed (App.tsx:1077 in this tree; the audit cited :1038 — the
                  line drifted, the finding held) and linked from NOWHERE, so the
                  member public-profile page shipped unreachable. PublicProfile
                  resolves its member from the SAME directory list this page
                  reads (GET /api/collective/members, matched on `id`), so
                  `selectedMember.id` is exactly the key it expects — this link
                  lands on a resolvable profile, not a not-found. */}
              <Link
                href={`/collective/profile/${selectedMember.id}`}
                className="mt-2 inline-block text-xs underline text-[#cc0001]"
                data-testid="link-member-public-profile"
              >
                View full profile →
              </Link>
              <div className="mt-4 space-y-3 text-sm">
                <div>
                  <span className="text-xs text-slate-500">Kind</span>
                  <Badge
                    className={`ml-2 text-[10px] capitalize ${KIND_COLORS[selectedMember.kind] ?? ""}`}
                    data-testid="badge-detail-kind"
                  >
                    {selectedMember.kind.replace("_", " ")}
                  </Badge>
                </div>
                {affiliationLabel(selectedMember) && (
                  <div>
                    <span className="text-slate-700" data-testid="text-detail-partner-affiliation">{affiliationLabel(selectedMember)}</span>
                  </div>
                )}
                <div>
                  <span className="text-xs text-slate-500">Region</span>
                  <span className="ml-2 text-slate-700" data-testid="text-detail-region">{selectedMember.region}</span>
                </div>
                <div>
                  <span className="text-xs text-slate-500">Country</span>
                  <span className="ml-2 text-slate-700" data-testid="text-detail-country">{selectedMember.hqCountry}</span>
                </div>
                {selectedMember.industries.length > 0 && (
                  <div>
                    <p className="text-xs text-slate-500 mb-1">Industries</p>
                    <div className="flex flex-wrap gap-1">
                      {selectedMember.industries.map((ind) => (
                        <Badge key={ind} variant="outline" className="text-[10px]" data-testid={`chip-detail-industry-${ind}`}>
                          {ind}
                        </Badge>
                      ))}
                    </div>
                  </div>
                )}
                {(selectedMember.sectorsHeld?.length ?? 0) > 0 && (
                  <div>
                    <p className="text-xs text-slate-500 mb-1">Holds positions in</p>
                    <div className="flex flex-wrap gap-1">
                      {selectedMember.sectorsHeld!.map((sec) => (
                        <Badge key={sec} variant="outline" className="text-[10px]" data-testid={`chip-detail-sector-held-${sec}`}>
                          {sec}
                        </Badge>
                      ))}
                    </div>
                    {!selectedMember.coMember && (
                      <p className="text-[10px] text-slate-400 mt-1">Sectors only — Capavate never shows another member’s positions.</p>
                    )}
                  </div>
                )}
                {selectedMember.partnerSince && (
                  <div>
                    <span className="text-xs text-slate-500">Partner since</span>
                    <span className="ml-2 text-slate-700" data-testid="text-detail-partner-since">
                      {fmtLocaleDate(selectedMember.partnerSince)}
                    </span>
                  </div>
                )}
                {/* v25.17 Lane D NC3 — only render link when URL has http/https protocol */}
                {safeExternalHref(selectedMember.website) && (
                  <a
                    href={safeExternalHref(selectedMember.website)!}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs text-[#cc0001] hover:underline block"
                    data-testid="link-detail-website"
                  >
                    {selectedMember.website}
                  </a>
                )}
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}

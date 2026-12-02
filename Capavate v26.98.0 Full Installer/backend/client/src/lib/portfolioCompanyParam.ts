/** Hash routing has one canonical company parameter; old search links migrate once. */
export function getCompanyParam(): string | null {
  if (typeof window === "undefined") return null;
  const hash = window.location.hash || "#/investor/portfolio";
  const qIdx = hash.indexOf("?");
  const fromHash = new URLSearchParams(qIdx < 0 ? "" : hash.slice(qIdx + 1)).get("company");
  const fromSearch = new URLSearchParams(window.location.search).get("company");
  const company = fromHash || fromSearch;
  if (fromSearch !== null) writeCompanyParam(company);
  return company;
}

function writeCompanyParam(companyId: string | null): void {
  const hash = window.location.hash || "#/investor/portfolio";
  const qIdx = hash.indexOf("?");
  const base = qIdx < 0 ? hash : hash.slice(0, qIdx);
  const params = new URLSearchParams(qIdx < 0 ? "" : hash.slice(qIdx + 1));
  if (companyId) params.set("company", companyId);
  else params.delete("company");
  const search = new URLSearchParams(window.location.search);
  search.delete("company");
  window.history.replaceState({}, "", `${window.location.pathname}${search.size ? `?${search}` : ""}${base}${params.size ? `?${params}` : ""}`);
}

export function setCompanyParam(companyId: string): void {
  if (typeof window !== "undefined") writeCompanyParam(companyId);
}

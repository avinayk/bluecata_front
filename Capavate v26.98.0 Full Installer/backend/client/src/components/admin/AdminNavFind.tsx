/**
 * WAVE 5 · W5-A — "Find a page" in the admin sidebar (U3, LD-W5-02).
 *
 * Reads the groups it is given (the shell passes the exported `adminNav`) plus the plain names and
 * synonyms in `adminSections.ts`. It filters nothing out of the sidebar: matches are listed under the
 * box as links, and the groups below stay exactly as they are. No request is made.
 */
import { useId, useState } from "react";
import { Link } from "wouter";
import { Search } from "lucide-react";
import { findAdminPages, type FindableGroup } from "@/lib/adminSections";

export function AdminNavFind({ groups, onNavigate }: { groups: readonly FindableGroup[]; onNavigate?: () => void }) {
  const [q, setQ] = useState("");
  const uid = useId();
  const inputId = `${uid}-admin-nav-find`;
  const listId = `${uid}-admin-nav-find-results`;
  const query = q.trim();
  const results = query ? findAdminPages(query, groups) : [];

  return (
    <div className="shrink-0 px-1" data-testid="admin-nav-find">
      <label htmlFor={inputId} className="sr-only">
        Find a page
      </label>
      <div className="relative">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-sidebar-foreground/60" aria-hidden="true" />
        <input
          id={inputId}
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape") setQ("");
          }}
          placeholder="Find a page"
          autoComplete="off"
          aria-controls={query ? listId : undefined}
          data-testid="admin-nav-find-input"
          className="w-full rounded-md border border-sidebar-border bg-sidebar-accent/40 py-2 pl-8 pr-2 text-sm text-sidebar-foreground placeholder:text-sidebar-foreground/60 focus:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring"
        />
      </div>
      <p className="sr-only" aria-live="polite" data-testid="admin-nav-find-count">
        {query ? (results.length === 1 ? "1 page found" : `${results.length} pages found`) : ""}
      </p>
      {query && results.length > 0 && (
        <ul id={listId} className="mt-2 space-y-1" data-testid="admin-nav-find-results">
          {results.map((r) => (
            <li key={r.href}>
              <Link
                href={r.href}
                onClick={() => {
                  setQ("");
                  onNavigate?.();
                }}
                data-testid={`admin-nav-find-result-${r.href.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "")}`}
                className="block rounded-md px-3 py-1.5 text-sm text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring"
              >
                <span className="block">{r.label}</span>
                <span className="block text-[11px] text-sidebar-foreground/70">
                  {r.plainName ? `${r.plainName} · ${r.sectionTitle}` : r.sectionTitle}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {query && results.length === 0 && (
        <p className="mt-2 px-3 text-xs text-sidebar-foreground/70" data-testid="admin-nav-find-empty">
          No page matches that. Try another word, or open a section below.
        </p>
      )}
    </div>
  );
}

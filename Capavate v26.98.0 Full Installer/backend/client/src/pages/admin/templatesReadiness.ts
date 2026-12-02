/**
 * Render readiness per document kind after a package import (Wave 1 fix round,
 * O6). Importable is not issuable: a template whose required values have no
 * source cannot be issued. This reads only data G4 already provides: the
 * placeholders stored on each template record, the counsel blanks in its
 * manifest and the variables catalogue, whose state is declared_unsourced for
 * a value nothing supplies. Nothing is computed beyond that comparison.
 */
import type { KindRow, TemplateRow } from "./TemplatesShared";

export interface CatalogueVariable { key: string; state: string }

export interface TemplateReadiness {
  id: string;
  title: string;
  version: number;
  /** Required values with no source, by key, in the order the template lists them. */
  unsourced: string[];
}

export interface KindReadiness {
  kind: string;
  label: string;
  templates: TemplateReadiness[];
  /** Every distinct unsourced key across the kind's templates. */
  unsourced: string[];
  ready: boolean;
}

function counselBlanks(row: TemplateRow): Set<string> {
  try {
    const manifest = row.manifest_json ? JSON.parse(row.manifest_json) : null;
    const blanks: Array<{ key?: unknown }> = Array.isArray(manifest?.counsel_blanks) ? manifest.counsel_blanks : [];
    return new Set(blanks.map((b) => String(b.key)));
  } catch {
    return new Set();
  }
}

function requiredKeys(row: TemplateRow): string[] {
  try {
    const list: Array<{ key?: unknown; required?: unknown }> = JSON.parse(row.placeholders_json);
    return list.filter((p) => p.required === true && typeof p.key === "string").map((p) => p.key as string);
  } catch {
    return [];
  }
}

export function templateReadiness(row: TemplateRow, catalogue: readonly CatalogueVariable[]): TemplateReadiness {
  const blanks = counselBlanks(row);
  const unsourcedInCatalogue = new Set(catalogue.filter((v) => v.state === "declared_unsourced").map((v) => v.key));
  return {
    id: row.id,
    title: row.title,
    version: row.version,
    unsourced: requiredKeys(row).filter((key) => blanks.has(key) || unsourcedInCatalogue.has(key)),
  };
}

export function readinessByKind(rows: readonly TemplateRow[], kinds: readonly KindRow[], catalogue: readonly CatalogueVariable[]): KindReadiness[] {
  const codes = [...new Set(rows.map((r) => r.document_kind))];
  return codes.map((code) => {
    const templates = rows.filter((r) => r.document_kind === code).map((r) => templateReadiness(r, catalogue));
    const unsourced = [...new Set(templates.flatMap((t) => t.unsourced))];
    return { kind: code, label: kinds.find((k) => k.code === code)?.label ?? code, templates, unsourced, ready: unsourced.length === 0 };
  });
}

/**
 * Render readiness by document kind, shown after a package import (Wave 1 fix
 * round, O6). Importable is not issuable: a kind whose required values have no
 * source is listed as not issuable until those values exist. The comparison is
 * in templatesReadiness.ts; every sentence here comes from a guidance record.
 */
import { G, type KindRow, type TemplateRow } from "./TemplatesShared";
import { readinessByKind, type CatalogueVariable } from "./templatesReadiness";

interface Props {
  /** The templates this import created or updated. */
  rows: readonly TemplateRow[];
  kinds: readonly KindRow[];
  /** The variables catalogue; null when it could not be read. */
  catalogue: readonly CatalogueVariable[] | null;
  loading: boolean;
}

export function TemplateReadinessSection({ rows, kinds, catalogue, loading }: Props) {
  const readiness = catalogue ? readinessByKind(rows, kinds, catalogue) : null;
  return (
    <section className="space-y-2 rounded border p-4" data-testid="template-readiness">
      <h2 className="font-medium"><G k="admin.templates.readiness.heading" fallback="Render readiness by document kind" /></h2>
      <p className="text-sm"><G k="admin.templates.readiness.what" /></p>
      {readiness === null && !loading ? <p className="text-sm" data-testid="readiness-unavailable"><G k="admin.templates.readiness.unavailable" /></p> : null}
      {(readiness ?? []).map((kind) => (
        <div key={kind.kind} className="text-sm" data-testid={`readiness-${kind.kind}`} data-ready={kind.ready ? "true" : "false"}>
          <p>
            <span className="font-medium" title={kind.kind}>{kind.label}: </span>
            <G k={kind.ready ? "admin.templates.readiness.ready" : "admin.templates.readiness.not_issuable"} vars={{ values: kind.unsourced.join(", ") }} />
          </p>
        </div>
      ))}
    </section>
  );
}

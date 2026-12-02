/**
 * Partner API hub · Wave 1 · Group C — the list of intake partners, with "New partner".
 */
import { useState } from "react";
import { Link, useLocation } from "wouter";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  asList, partnerHref, PATHS, send, useAdminRead, useRefreshAdminReads, type IntakePartner,
} from "@/components/admin/partnerIntegrations/api";
import { useAdminCopy } from "@/components/admin/partnerIntegrations/copy";
import { FieldInput, ReasonDialog } from "@/components/admin/partnerIntegrations/ReasonDialog";
import {
  AdminHeading, AdminHelp, CountText, EmptyLine, ErrorLine, LoadingLine, StateChip, WhenText,
} from "@/components/admin/partnerIntegrations/widgets";

export interface PartnerFormValues { legalName: string; displayName: string; websiteUrl: string; billingEmail: string; billingContactName: string }

export const EMPTY_PARTNER_FORM: PartnerFormValues = { legalName: "", displayName: "", websiteUrl: "", billingEmail: "", billingContactName: "" };

export function partnerFormIncomplete(f: PartnerFormValues): boolean {
  return !f.legalName.trim() || !f.displayName.trim() || !f.billingEmail.trim() || !f.billingContactName.trim();
}

/** The five detail fields of a partner, shared by "New partner" and "Edit details". */
export function PartnerFields({ form, onChange, idPrefix }: { form: PartnerFormValues; onChange: (next: PartnerFormValues) => void; idPrefix: string }) {
  const set = (field: keyof PartnerFormValues) => (value: string) => onChange({ ...form, [field]: value });
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <FieldInput k="partners.legal_name" testId={`${idPrefix}-legal-name`} value={form.legalName} onChange={set("legalName")} />
      <FieldInput k="partners.display_name" testId={`${idPrefix}-display-name`} value={form.displayName} onChange={set("displayName")} />
      <FieldInput k="partners.website" testId={`${idPrefix}-website`} type="url" value={form.websiteUrl} onChange={set("websiteUrl")} />
      <FieldInput k="partners.billing_email" testId={`${idPrefix}-billing-email`} type="email" value={form.billingEmail} onChange={set("billingEmail")} />
      <FieldInput k="partners.billing_contact" testId={`${idPrefix}-billing-contact`} value={form.billingContactName} onChange={set("billingContactName")} />
    </div>
  );
}

export function PartnersList() {
  const c = useAdminCopy();
  const [, navigate] = useLocation();
  const refresh = useRefreshAdminReads();
  const q = useAdminRead<unknown>(PATHS.partners);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState<PartnerFormValues>(EMPTY_PARTNER_FORM);
  const list = q.isSuccess ? asList<IntakePartner>(q.data) : null;

  async function create(reason: string) {
    const created = await send<{ id?: unknown } | null>("POST", PATHS.partners, {
      legalName: form.legalName.trim(),
      displayName: form.displayName.trim(),
      ...(form.websiteUrl.trim() ? { websiteUrl: form.websiteUrl.trim() } : {}),
      billingEmail: form.billingEmail.trim(),
      billingContactName: form.billingContactName.trim(),
      reason,
    });
    await refresh();
    setForm(EMPTY_PARTNER_FORM);
    if (created && typeof created.id === "string") navigate(partnerHref(created.id));
  }

  return (
    <Card data-testid="api-admin-partners">
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 pb-2">
        <CardTitle><AdminHeading k="partners.list" testId="partners-list" /></CardTitle>
        <span className="inline-flex items-start gap-1.5">
          <Button type="button" onClick={() => setCreating(true)} data-testid="api-admin-partners-new">
            <Plus className="mr-2 h-4 w-4" aria-hidden="true" />
            {c.t("partners.new")}
          </Button>
          <AdminHelp k="partners.new" testId="partners-new" />
        </span>
      </CardHeader>
      <CardContent>
        {q.isPending ? (
          <LoadingLine testId="partners" />
        ) : !list ? (
          <ErrorLine testId="partners" onRetry={() => void q.refetch()} />
        ) : list.items.length === 0 ? (
          <EmptyLine k="partners.empty" testId="partners" />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{c.t("partners.display_name")}</TableHead>
                <TableHead>{c.t("partners.legal_name")}</TableHead>
                <TableHead><span className="inline-flex items-start gap-1.5">{c.t("partners.status")}<AdminHelp k="partners.status" testId="partners-status" /></span></TableHead>
                <TableHead><span className="inline-flex items-start gap-1.5">{c.t("partners.agreement")}<AdminHelp k="partners.agreement" testId="partners-agreement" /></span></TableHead>
                <TableHead><span className="inline-flex items-start gap-1.5">{c.t("partners.integrations")}<AdminHelp k="partners.integrations" testId="partners-integrations" /></span></TableHead>
                <TableHead><span className="inline-flex items-start gap-1.5">{c.t("partners.updated")}<AdminHelp k="partners.updated" testId="partners-updated" /></span></TableHead>
                <TableHead><span className="sr-only">{c.t("common.open")}</span></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {list.items.map((p) => (
                <TableRow key={p.id} data-testid={`api-admin-partner-row-${p.id}`}>
                  <TableCell className="font-medium" data-testid={`api-admin-partner-name-${p.id}`}>{p.displayName}</TableCell>
                  <TableCell>{p.legalName}</TableCell>
                  <TableCell><StateChip kind="partner" value={p.status} testId={`partner-status-${p.id}`} /></TableCell>
                  <TableCell data-testid={`api-admin-partner-agreement-${p.id}`}>{p.agreementVersion ?? c.b("partners.agreement_none")}</TableCell>
                  <TableCell data-testid={`api-admin-partner-integrations-${p.id}`}><CountText value={p.integrationCount} /></TableCell>
                  <TableCell className="text-xs"><WhenText value={p.updatedAt} /></TableCell>
                  <TableCell>
                    <Button asChild size="sm" variant="outline">
                      <Link href={partnerHref(p.id)} data-testid={`api-admin-partner-open-${p.id}`}>{c.t("common.open")}</Link>
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
      <ReasonDialog
        id="partner-new"
        open={creating}
        onClose={() => setCreating(false)}
        titleKey="partners.new"
        submitKey="partners.create"
        validate={() => (partnerFormIncomplete(form) ? "partners.form_incomplete" : null)}
        onSubmit={create}
      >
        <PartnerFields form={form} onChange={setForm} idPrefix="partner-new" />
      </ReasonDialog>
    </Card>
  );
}

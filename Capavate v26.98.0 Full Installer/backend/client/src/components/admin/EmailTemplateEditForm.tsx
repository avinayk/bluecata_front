/**
 * MSPV Wave 1 · G5 · W1-18 · the edit form of one system email template on the
 * Templates tab. The save goes to the existing template route. When the honesty
 * rule refuses the text, the page shows the guidance sentence and the wording
 * that was refused. The server keeps the previous text in the history.
 */
import { useEffect, useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ApiError, apiRequest } from "@/lib/queryClient";
import { GuidanceBlock, ManagedErrorText } from "@/components/partner/managed/managedApi";

interface Props { slug: string; subject: string; bodyHtml: string; bodyText: string; variables: string[]; category: string }
interface Hit { field: string; term: string }

export default function EmailTemplateEditForm(p: Props) {
  const qc = useQueryClient();
  const [subject, setSubject] = useState(p.subject);
  const [bodyHtml, setBodyHtml] = useState(p.bodyHtml);
  const [bodyText, setBodyText] = useState(p.bodyText);
  useEffect(() => { setSubject(p.subject); setBodyHtml(p.bodyHtml); setBodyText(p.bodyText); }, [p.slug, p.subject, p.bodyHtml, p.bodyText]);
  const save = useMutation({
    mutationFn: async () => (await apiRequest("PUT", `/api/admin/email/templates/${p.slug}`, { subject, bodyHtml, bodyText, variables: p.variables, category: p.category })).json(),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ["/api/admin/email/templates"] }); },
  });
  const refused = save.error instanceof ApiError && save.error.code === "EMAIL_TEMPLATE_PROHIBITED_TERM";
  const hits: Hit[] = refused ? ((save.error as ApiError).payload as { hits?: Hit[] } | undefined)?.hits ?? [] : [];
  const submit = (e: FormEvent) => { e.preventDefault(); save.mutate(); };

  return (
    <Card className="p-4" data-testid="card-template-edit">
      <GuidanceBlock k="email_template.edit.what" />
      <form onSubmit={submit} className="mt-2 space-y-2">
        <label className="block text-xs"><span className="block">Subject</span>
          <Input value={subject} onChange={(e) => setSubject(e.target.value)} data-testid="input-template-subject" />
        </label>
        <label className="block text-xs"><span className="block">Body (HTML)</span>
          <Textarea rows={8} value={bodyHtml} onChange={(e) => setBodyHtml(e.target.value)} data-testid="input-template-body-html" />
        </label>
        <label className="block text-xs"><span className="block">Body (text)</span>
          <Textarea rows={6} value={bodyText} onChange={(e) => setBodyText(e.target.value)} data-testid="input-template-body-text" />
        </label>
        <Button type="submit" size="sm" disabled={save.isPending} data-testid="button-template-save">Save template</Button>
      </form>
      {refused ? (
        <div role="alert" data-testid="template-refused">
          <GuidanceBlock k="email_template.refused" />
          <ul className="mt-1 list-disc pl-5 text-sm">
            {hits.map((h, i) => <li key={`${h.field}-${h.term}-${i}`} data-testid="template-refused-term">{h.field}: {h.term}</li>)}
          </ul>
        </div>
      ) : save.isError ? <ManagedErrorText error={save.error} /> : null}
    </Card>
  );
}

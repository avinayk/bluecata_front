import { useState } from "react";
import { useFieldArray, useForm } from "react-hook-form";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { PageBody, PageHeader } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Form } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { GuidanceText, guidanceBody, useGuidance } from "@/lib/guidance";
import { apiRequest } from "@/lib/queryClient";
import { RecordsError } from "@/components/partner/managed/FilingsPanel";

interface Rule {
  filingKey: string; title: string; trigger: string; offsetDays: number | null; offsetMonths: number | null;
  authority: string; guidanceKey: string; conditional: boolean;
  /* W4 G4 (0299): absent on a Wave 2 response, where the server defaults are none, once and no fixed date. */
  fixedMonth?: number | null; fixedDay?: number | null; businessDayPolicy?: string; holidayCalendarKey?: string | null; periodKind?: string;
}
interface RuleSet {
  id: string; jurisdictionCode: string; legalForm: string; ruleSetKey: string; title: string; version: number;
  status: string; counselReference: string | null; counselNotes: string | null; rules: Rule[];
}
interface DraftInputs {
  ruleSetKey: string; title: string; counselReference: string; counselNotes: string;
  rules: Array<Omit<Rule, "offsetDays" | "offsetMonths" | "fixedMonth" | "fixedDay" | "businessDayPolicy" | "holidayCalendarKey" | "periodKind"> & {
    offsetDays: string; offsetMonths: string; fixedMonth: string; fixedDay: string; businessDayPolicy: string; holidayCalendarKey: string; periodKind: string;
  }>;
}
const TRIGGERS = ["incorporation", "fiscal_year_end", "change_event", "distribution", "closing", "counsel_to_confirm", "first_sale", "fixed_date"];
/* Each option names its full guidance key, so every key these screens show is a literal the seed check can find. */
const BUSINESS_DAY_POLICIES: Record<string, string> = {
  none: "filing.rules.business_day_policy.none", next_business_day: "filing.rules.business_day_policy.next_business_day",
  previous_business_day: "filing.rules.business_day_policy.previous_business_day",
};
const PERIOD_KINDS: Record<string, string> = { once: "filing.rules.period_kind.once", calendar_year: "filing.rules.period_kind.calendar_year" };
const HOLIDAY_BASE = "/api/admin/mspv/filing-holiday-calendars";
const blankOrNumber = (value: string) => value.trim() === "" ? null : Number(value);
const numberText = (value: number | null | undefined) => value == null ? "" : String(value);
const BASE = "/api/admin/filing-rule-sets";
/**
 * LD-W4-B36: whether the calendar leaves this rule pending, as calendar.ts decides it. A counsel_to_confirm rule is
 * never dated; a fixed_date rule is dated by its month and day; any other trigger is dated by an offset.
 */
const timingNotFixed = (row: Rule) => row.trigger === "counsel_to_confirm"
  || (row.trigger === "fixed_date" ? row.fixedMonth == null || row.fixedDay == null : row.offsetDays == null && row.offsetMonths == null);
const fieldGuidanceKey = (field: string) => `filing.rules.field.${field.replace(/[A-Z]/g, letter => `_${letter.toLowerCase()}`)}`;
function P({ k, fallback }: { k: string; fallback?: string }) { return <GuidanceText k={k} audience="admin" fallback={fallback} />; }
function RuleSetEditor({ source, saved }: { source: RuleSet; saved: () => Promise<void> }) {
  const form = useForm<DraftInputs>({ defaultValues: {
    ruleSetKey: source.ruleSetKey, title: source.title, counselReference: source.counselReference ?? "", counselNotes: source.counselNotes ?? "",
    rules: source.rules.map(row => ({ ...row, offsetDays: numberText(row.offsetDays), offsetMonths: numberText(row.offsetMonths),
      fixedMonth: numberText(row.fixedMonth), fixedDay: numberText(row.fixedDay), businessDayPolicy: row.businessDayPolicy ?? "none",
      holidayCalendarKey: row.holidayCalendarKey ?? "", periodKind: row.periodKind ?? "once" })),
  } });
  const rows = useFieldArray({ control: form.control, name: "rules" });
  const create = useMutation({
    mutationFn: async (values: DraftInputs) => (await apiRequest("POST", BASE, {
      ...values, jurisdictionCode: source.jurisdictionCode, legalForm: source.legalForm,
      rules: values.rules.map(row => ({
        filingKey: row.filingKey, title: row.title, trigger: row.trigger, authority: row.authority,
        guidanceKey: row.guidanceKey, conditional: row.conditional,
        offsetDays: blankOrNumber(row.offsetDays), offsetMonths: blankOrNumber(row.offsetMonths),
        fixedMonth: blankOrNumber(row.fixedMonth), fixedDay: blankOrNumber(row.fixedDay), businessDayPolicy: row.businessDayPolicy,
        holidayCalendarKey: row.holidayCalendarKey.trim() === "" ? null : row.holidayCalendarKey.trim(), periodKind: row.periodKind,
      })),
    })).json(),
    onSuccess: saved,
  });
  return <Form {...form}><form className="space-y-4" data-testid="filing-rule-set-editor" onSubmit={form.handleSubmit(values => create.mutate(values))}>
    <p className="text-sm"><P k="filing.rules.admin.copy_help" /></p>
    <p className="text-sm">{source.jurisdictionCode}: {source.legalForm}</p>
    <RecordsError error={create.error} />
    <div className="grid gap-3 sm:grid-cols-2">{(["ruleSetKey", "title", "counselReference", "counselNotes"] as const).map(key => <div key={key}>
      <Label htmlFor={`rules-${key}`}><P k={fieldGuidanceKey(key)} /></Label>
      <Input id={`rules-${key}`} data-testid={`rules-${key}`} required={key === "ruleSetKey" || key === "title"} {...form.register(key)} />
    </div>)}</div>
    {rows.fields.map((row, index) => <fieldset key={row.id} className="space-y-3 rounded border p-3" data-testid={`filing-rule-editor-${index}`}>
      <legend className="text-sm font-semibold">{form.watch(`rules.${index}.title`)}</legend>
      <div className="grid gap-3 sm:grid-cols-2">
        {(["filingKey", "title", "authority", "guidanceKey", "offsetDays", "offsetMonths", "fixedMonth", "fixedDay", "holidayCalendarKey"] as const).map(key => {
          const numeric = key.startsWith("offset") || key.startsWith("fixed"), optional = numeric || key === "holidayCalendarKey";
          return <div key={key}>
            <Label htmlFor={`rule-${index}-${key}`}><P k={fieldGuidanceKey(key)} /></Label>
            <Input id={`rule-${index}-${key}`} data-testid={`rule-${index}-${key}`} type={numeric ? "number" : "text"}
              min={key === "fixedMonth" || key === "fixedDay" ? 1 : numeric ? 0 : undefined} max={key === "fixedMonth" ? 12 : key === "fixedDay" ? 31 : undefined}
              step={numeric ? 1 : undefined} required={!optional} {...form.register(`rules.${index}.${key}`)} />
          </div>;
        })}
        {([["businessDayPolicy", BUSINESS_DAY_POLICIES], ["periodKind", PERIOD_KINDS]] as const).map(([key, options]) =>
          <div key={key}><Label htmlFor={`rule-${index}-${key}`}><P k={fieldGuidanceKey(key)} /></Label>
            <select id={`rule-${index}-${key}`} data-testid={`rule-${index}-${key}`} className="min-h-11 w-full rounded border bg-background px-3 text-sm" {...form.register(`rules.${index}.${key}`)}>
              {Object.entries(options).map(([option, k]) => <option value={option} key={option}><P k={k} /></option>)}
            </select>
          </div>)}
        <div><Label htmlFor={`rule-${index}-trigger`}><P k="filing.rules.field.trigger" /></Label>
          <select id={`rule-${index}-trigger`} className="min-h-11 w-full rounded border bg-background px-3 text-sm" {...form.register(`rules.${index}.trigger`)}>
            {TRIGGERS.map(trigger => <option value={trigger} key={trigger}><P k={`filing.rules.trigger.${trigger}`} /></option>)}
          </select>
        </div>
        <Label className="flex min-h-11 items-center gap-2" htmlFor={`rule-${index}-conditional`}>
          <input id={`rule-${index}-conditional`} type="checkbox" {...form.register(`rules.${index}.conditional`)} /><P k="filing.rules.field.conditional" />
        </Label>
      </div>
      <Button type="button" variant="outline" disabled={rows.fields.length === 1} onClick={() => rows.remove(index)}><P k="filing.rules.admin.remove" fallback="Remove this rule from the new draft" /></Button>
    </fieldset>)}
    <div className="flex flex-wrap gap-2">
      <Button type="button" variant="outline" onClick={() => rows.append({ filingKey: "", title: "", authority: "", guidanceKey: "", trigger: "counsel_to_confirm", conditional: false, offsetDays: "", offsetMonths: "",
        fixedMonth: "", fixedDay: "", businessDayPolicy: "none", holidayCalendarKey: "", periodKind: "once" })}><P k="filing.rules.admin.add" fallback="Add a rule to the draft" /></Button>
      <Button type="submit" disabled={create.isPending}><P k="filing.rules.admin.create" fallback="Save new draft version" /></Button>
    </div>
    {create.isSuccess ? <p role="status"><P k="filing.saved" /></p> : null}
  </form></Form>;
}

function Approval({ source, saved }: { source: RuleSet; saved: () => Promise<void> }) {
  const form = useForm({ defaultValues: { reason: "", counselReference: source.counselReference ?? "" } });
  const approve = useMutation({
    mutationFn: async (values: { reason: string; counselReference: string }) => (await apiRequest("POST", `${BASE}/${encodeURIComponent(source.id)}/approve`, values)).json(),
    onSuccess: saved,
  });
  return <Form {...form}><form className="space-y-3 border-t pt-4" onSubmit={form.handleSubmit(values => approve.mutate(values))} data-testid="filing-rule-set-approval">
    <p className="text-sm"><P k="filing.rules.admin.approve" /></p>
    <RecordsError error={approve.error} />
    {(["reason", "counselReference"] as const).map(key => <div key={key}>
      <Label htmlFor={`approve-${key}`}><P k={key === "reason" ? "filing.field.reason" : "filing.rules.field.counsel_reference"} /></Label>
      <Input id={`approve-${key}`} required {...form.register(key)} />
    </div>)}
    <Button type="submit" disabled={approve.isPending}><P k="filing.rules.admin.approve_action" fallback="Approve this stored rule-set version" /></Button>
  </form></Form>;
}

interface HolidayCalendar {
  calendarKey: string; jurisdictionCode: string; status: string; counselReference: string | null; approvedAt: string | null;
  holidays: Array<{ date: string; label: string }>;
}
/**
 * W4 G4 (LD-W4-B15): the stored holiday calendars. A draft calendar is approved here with a counsel reference, like a
 * rule set; approval regenerates the calendar of every managed vehicle so provisional dates are resolved in place.
 * LD-W4-B29: a new draft, or a draft copy of an approved calendar, is recorded with the form below the list.
 */
function HolidayCalendarApproval({ calendar, saved }: { calendar: HolidayCalendar; saved: () => Promise<void> }) {
  const form = useForm({ defaultValues: { reason: "", counselReference: calendar.counselReference ?? "" } });
  const approve = useMutation({
    mutationFn: async (values: { reason: string; counselReference: string }) =>
      (await apiRequest("POST", `${HOLIDAY_BASE}/${encodeURIComponent(calendar.calendarKey)}/approve`, values)).json(),
    onSuccess: saved,
  });
  return <form className="space-y-3" data-testid={`holiday-calendar-approval-${calendar.calendarKey}`} onSubmit={form.handleSubmit(values => approve.mutate(values))}>
    <RecordsError error={approve.error} />
    {(["reason", "counselReference"] as const).map(key => <div key={key}>
      <Label htmlFor={`holiday-${calendar.calendarKey}-${key}`}><P k={key === "reason" ? "filing.field.reason" : "filing.rules.field.counsel_reference"} /></Label>
      <Input id={`holiday-${calendar.calendarKey}-${key}`} required {...form.register(key)} />
    </div>)}
    <Button type="submit" disabled={approve.isPending}><P k="filing.holiday_calendar.ui.approve_action" fallback="Approve this holiday calendar" /></Button>
  </form>;
}
interface HolidayDraftInputs { calendarKey: string; jurisdictionCode: string; fromYear: string; toYear: string; holidays: string; reason: string }
/* Each field names its full guidance key, so every key these screens show is a literal the seed check can find. */
const HOLIDAY_DRAFT_FIELDS: Record<Exclude<keyof HolidayDraftInputs, "holidays" | "reason">, string> = {
  calendarKey: "filing.holiday_calendar.field.calendar_key", jurisdictionCode: "filing.holiday_calendar.field.jurisdiction_code",
  fromYear: "filing.holiday_calendar.field.from_year", toYear: "filing.holiday_calendar.field.to_year",
};
const holidayLines = (holidays: HolidayCalendar["holidays"]) => holidays.map(day => `${day.date} ${day.label}`).join("\n");
/** One holiday per line: the date, a space, then the name. The server validates every row; nothing is guessed here. */
const parseHolidayLines = (text: string) => text.split("\n").map(line => line.trim()).filter(Boolean).map(line => {
  const space = line.indexOf(" ");
  return space < 0 ? { date: line, label: "" } : { date: line.slice(0, space), label: line.slice(space + 1).trim() };
});
/**
 * W4 G4 (LD-W4-B29): record a draft holiday calendar, which counsel then approves above. An approved calendar is never
 * edited; its correction or a further year is a draft copy, which starts from the approved rows and names its source.
 */
function HolidayCalendarDraft({ source, saved, done }: { source: HolidayCalendar | null; saved: () => Promise<void>; done: () => void }) {
  const years = source?.holidays.map(day => Number(day.date.slice(0, 4))) ?? [];
  const form = useForm<HolidayDraftInputs>({ defaultValues: {
    calendarKey: "", jurisdictionCode: source?.jurisdictionCode ?? "", fromYear: years.length ? String(Math.min(...years)) : "",
    toYear: years.length ? String(Math.max(...years)) : "", holidays: source ? holidayLines(source.holidays) : "", reason: "",
  } });
  const create = useMutation({
    mutationFn: async (values: HolidayDraftInputs) => (await apiRequest("POST", HOLIDAY_BASE, {
      calendarKey: values.calendarKey.trim(), jurisdictionCode: values.jurisdictionCode.trim(), fromYear: Number(values.fromYear), toYear: Number(values.toYear),
      holidays: parseHolidayLines(values.holidays), copyOf: source?.calendarKey ?? null, reason: values.reason,
    })).json(),
    onSuccess: async () => { await saved(); done(); },
  });
  return <form className="space-y-3 rounded border p-3" data-testid="holiday-calendar-draft" onSubmit={form.handleSubmit(values => create.mutate(values))}>
    <h3 className="font-semibold"><P k="filing.holiday_calendar.ui.create" fallback="Record a draft holiday calendar" /></h3>
    <p className="text-sm"><P k="filing.holiday_calendar.ui.create_help" /></p>
    {source ? <p className="text-sm" data-testid="holiday-calendar-draft-source"><P k="filing.holiday_calendar.ui.copy_of" />: <span className="font-mono">{source.calendarKey}</span></p> : null}
    <RecordsError error={create.error} />
    <div className="grid gap-3 sm:grid-cols-2">{Object.entries(HOLIDAY_DRAFT_FIELDS).map(([key, k]) => <div key={key}>
      <Label htmlFor={`holiday-draft-${key}`}><P k={k} /></Label>
      <Input id={`holiday-draft-${key}`} data-testid={`holiday-draft-${key}`} required readOnly={key === "jurisdictionCode" && !!source}
        type={key.endsWith("Year") ? "number" : "text"} step={key.endsWith("Year") ? 1 : undefined} {...form.register(key as keyof HolidayDraftInputs)} />
    </div>)}</div>
    <div><Label htmlFor="holiday-draft-holidays"><P k="filing.holiday_calendar.field.holidays" /></Label>
      <textarea id="holiday-draft-holidays" data-testid="holiday-draft-holidays" required rows={8}
        className="w-full rounded border bg-background p-3 font-mono text-sm" {...form.register("holidays")} /></div>
    <div><Label htmlFor="holiday-draft-reason"><P k="filing.field.reason" /></Label>
      <Input id="holiday-draft-reason" data-testid="holiday-draft-reason" required {...form.register("reason")} /></div>
    <div className="flex flex-wrap gap-2">
      <Button type="submit" disabled={create.isPending}><P k="filing.holiday_calendar.ui.create_action" fallback="Save draft holiday calendar" /></Button>
      <Button type="button" variant="outline" onClick={done}><P k="filing.rules.admin.cancel_edit" fallback="Discard unsaved draft edits" /></Button>
    </div>
  </form>;
}
function HolidayCalendars() {
  const qc = useQueryClient();
  const [drafting, setDrafting] = useState<{ source: HolidayCalendar | null } | null>(null);
  const query = useQuery<{ calendars: HolidayCalendar[] }>({ queryKey: [HOLIDAY_BASE], queryFn: async () => (await apiRequest("GET", HOLIDAY_BASE)).json() });
  const saved = async () => { await qc.invalidateQueries({ queryKey: [HOLIDAY_BASE] }); };
  return <section className="space-y-3 border-t pt-4" data-testid="holiday-calendars">
    <h2 className="text-lg font-semibold"><P k="filing.holiday_calendar.ui.heading" fallback="Holiday calendars" /></h2>
    <p className="text-sm"><P k="filing.holiday_calendar.what" /></p>
    <RecordsError error={query.error} />
    {query.data && !query.data.calendars.length ? <p><P k="filing.holiday_calendar.ui.none" /></p> : null}
    {query.data?.calendars.map(calendar => <div key={calendar.calendarKey} className="space-y-2 rounded border p-3 text-sm" data-testid={`holiday-calendar-${calendar.calendarKey}`}>
      <p className="font-medium"><span className="font-mono">{calendar.calendarKey}</span> ({calendar.jurisdictionCode})</p>
      <p><P k={`filing.rules.status.${calendar.status}`} /></p>
      {calendar.counselReference ? <p><P k="filing.rules.field.counsel_reference" />: {calendar.counselReference}</p> : null}
      <ul className="divide-y">{calendar.holidays.map(day => <li key={day.date} className="py-1"><span className="font-mono">{day.date}</span> {day.label}</li>)}</ul>
      {calendar.status === "draft" ? <HolidayCalendarApproval calendar={calendar} saved={saved} /> : null}
      {calendar.status === "approved" ? <Button type="button" variant="outline" data-testid={`holiday-calendar-copy-${calendar.calendarKey}`}
        onClick={() => setDrafting({ source: calendar })}><P k="filing.holiday_calendar.ui.copy_action" fallback="Copy to a new draft" /></Button> : null}
    </div>)}
    {drafting ? <HolidayCalendarDraft key={drafting.source?.calendarKey ?? "new"} source={drafting.source} saved={saved} done={() => setDrafting(null)} />
      : <Button type="button" variant="outline" data-testid="holiday-calendar-new" onClick={() => setDrafting({ source: null })}><P k="filing.holiday_calendar.ui.create" fallback="Record a draft holiday calendar" /></Button>}
  </section>;
}

export default function FilingRules() {
  const qc = useQueryClient(), [selected, setSelected] = useState(""), [editing, setEditing] = useState(false);
  const guidance = useGuidance(["filing.rules.admin.heading"], { audience: "admin" });
  const query = useQuery<{ ruleSets: RuleSet[] }>({ queryKey: [BASE], queryFn: async () => (await apiRequest("GET", BASE)).json() });
  const refresh = async () => { await qc.invalidateQueries({ queryKey: [BASE] }); };
  const run = useMutation({ mutationFn: async () => (await apiRequest("POST", "/api/admin/filings/run-daily", {})).json() });
  const source = query.data?.ruleSets.find(row => row.id === selected);
  return <><PageHeader title={guidanceBody(guidance, "filing.rules.admin.heading", "Filing rules")} /><PageBody>
    <div className="min-w-0 space-y-4" data-testid="filing-rules-page">
      <p className="text-sm"><P k="filing.rules.admin.what" /></p>
      <RecordsError error={query.error || run.error} />
      {query.isPending ? <p role="status"><P k="filing.loading" /></p> : null}
      <Label htmlFor="filing-rule-set"><P k="filing.rules.pack.choose" /></Label>
      <select id="filing-rule-set" data-testid="admin-filing-rule-set" className="min-h-11 w-full rounded border bg-background px-3 text-sm"
        value={selected} onChange={event => { setSelected(event.target.value); setEditing(false); }}>
        <option value=""><P k="filing.rules.pack.none" /></option>
        {query.data?.ruleSets.map(row => <option key={row.id} value={row.id}>{row.title} ({row.jurisdictionCode}, {row.legalForm}, {row.version})</option>)}
      </select>
      {source ? <section className="space-y-3" data-testid="filing-rule-set-detail">
        <h2 className="text-lg font-semibold">{source.title}</h2>
        <p><P k={`filing.rules.status.${source.status}`} /></p>
        <ul className="divide-y">{source.rules.map((row, index) => <li key={`${source.id}-${index}`} className="space-y-1 py-2 text-sm" data-testid={`filing-rule-${row.filingKey}`}>
          <p className="font-medium">{row.title}</p><p><P k={`filing.rules.trigger.${row.trigger}`} /></p>
          <p><P k="filing.rules.field.authority" />: {row.authority}</p>
          <p><P k="filing.rules.field.offset_days" />: {row.offsetDays ?? <P k="filing.rules.offset_none" />}</p>
          <p><P k="filing.rules.field.offset_months" />: {row.offsetMonths ?? <P k="filing.rules.offset_none" />}</p>
          {timingNotFixed(row) ? <p data-testid={`filing-rule-pending-${row.filingKey}`}><P k="filing.pending.counsel_to_confirm" /></p> : null}
          {row.conditional ? <p><P k="filing.rules.field.conditional" /></p> : null}
          {row.fixedMonth != null && row.fixedDay != null ? <p><P k="filing.rules.field.fixed_month" />: {row.fixedMonth}, <P k="filing.rules.field.fixed_day" />: {row.fixedDay}</p> : null}
          <p><P k="filing.rules.field.business_day_policy" />: <P k={BUSINESS_DAY_POLICIES[row.businessDayPolicy ?? "none"]} /></p>
          {row.holidayCalendarKey ? <p><P k="filing.rules.field.holiday_calendar_key" />: <span className="font-mono">{row.holidayCalendarKey}</span></p> : null}
          <p><P k="filing.rules.field.period_kind" />: <P k={PERIOD_KINDS[row.periodKind ?? "once"]} /></p>
        </li>)}</ul>
        <Button variant="outline" onClick={() => setEditing(!editing)}><P k={editing ? "filing.rules.admin.cancel_edit" : "filing.rules.admin.copy"} fallback={editing ? "Discard unsaved draft edits" : "Prepare a new draft from this version"} /></Button>
        {editing ? <RuleSetEditor key={`editor:${source.id}`} source={source} saved={refresh} /> : null}
        {source.status === "draft" ? <Approval key={`approval:${source.id}`} source={source} saved={refresh} /> : null}
      </section> : null}
      <HolidayCalendars />
      <section className="space-y-2 border-t pt-4">
        <p className="text-sm"><P k="filing.jobs_off" /></p>
        <Button onClick={() => run.mutate()} disabled={run.isPending}><P k="filing.rules.admin.run_daily" fallback="Run filing-calendar reconciliation now" /></Button>
        {run.isSuccess ? <p role="status"><P k="filing.rules.admin.job_recorded" /></p> : null}
      </section>
    </div>
  </PageBody></>;
}

/**
 * SPVW2777 (v26.76.0) · typed client for the wizard server surface.
 * Every call goes through the platform's `apiRequest` (session cookie, ApiError on non-2xx).
 */
import { apiRequest } from "@/lib/queryClient";
import type { WizardValues } from "@shared/spvWizardCatalogue";
import type { WizardCheck } from "@shared/spvWizardChecks";
import type { ChecklistRowDef } from "@shared/spvWizardDocuments";

export const WZ = "/api/partner/me/spv-wizard";

export interface DraftDTO {
  id: string; partnerId: string; createdBy: string; state: string; phase: string | null;
  values: WizardValues; frozenValues?: WizardValues | null; step: number; revision: number; templateId: string | null; cloneFromSpvId: string | null;
  createdSpvId: string | null; latchedSpvId: string | null; attentionReason: string | null; createdAt: string; updatedAt: string;
}
export interface EvaluationDTO {
  required: string[];
  missingByStep: Record<string, string[]>;
  invalidOptions?: Array<{ k: string; value: unknown; step: number }>;
  recommendedMissing: string[];
  checks: { stops: WizardCheck[]; warnings: WizardCheck[]; info: WizardCheck[] };
  docRows: ChecklistRowDef[];
  feeLines: Array<{ code: string; label: string; basis: string; amountState: string; fixedAmountMinor: number | null; rateBps: number | null; currency: string | null; payer: string; timingClass: string; engine: boolean }>;
  createBody: Record<string, unknown> | null;
  createBodyError: { code: string; message: string } | null;
  canCreate: boolean;
}
export interface CreateOutcomeDTO { state: string; draftId: string; spvId: string | null; attentionReason: string | null; launch: Record<string, unknown> | null; configVersionId: string | null }

const j = async <T,>(p: Promise<Response>): Promise<T> => (await p).json() as Promise<T>;

export const wizardApi = {
  catalogue: () => j<Record<string, unknown> & { flag: boolean }>(apiRequest("GET", `${WZ}/catalogue`)),
  listDrafts: () => j<{ drafts: DraftDTO[] }>(apiRequest("GET", `${WZ}/drafts`)),
  createDraft: (body: { templateId?: string | null; cloneFromSpvId?: string | null; values?: WizardValues | null }) => j<{ draft: DraftDTO; droppedKeys: string[]; cloneNotes?: string[] }>(apiRequest("POST", `${WZ}/drafts`, body)),
  getDraft: (id: string) => j<{ draft: DraftDTO; evaluation: EvaluationDTO }>(apiRequest("GET", `${WZ}/drafts/${encodeURIComponent(id)}`)),
  patchDraft: (id: string, body: { revision: number; values?: WizardValues; step?: number }) => j<{ draft: DraftDTO; evaluation: EvaluationDTO }>(apiRequest("PATCH", `${WZ}/drafts/${encodeURIComponent(id)}`, body)),
  /* MSPV W2-02: fill the draft from one active round of the chosen company. */
  prefill: (id: string, roundId: string) => j<{ draft: DraftDTO; prefill: unknown }>(apiRequest("POST", `${WZ}/drafts/${encodeURIComponent(id)}/prefill`, { roundId })),
  abandonDraft: (id: string) => j<{ ok: boolean }>(apiRequest("DELETE", `${WZ}/drafts/${encodeURIComponent(id)}`)),
  create: (id: string) => j<CreateOutcomeDTO>(apiRequest("POST", `${WZ}/drafts/${encodeURIComponent(id)}/create`)),
  complete: (id: string) => j<CreateOutcomeDTO>(apiRequest("POST", `${WZ}/drafts/${encodeURIComponent(id)}/complete`)),
  config: (spvId: string) => j<Record<string, unknown>>(apiRequest("GET", `/api/partner/me/spv/${encodeURIComponent(spvId)}/config`)),
  saveConfig: (spvId: string, values: WizardValues) => j<Record<string, unknown>>(apiRequest("POST", `/api/partner/me/spv/${encodeURIComponent(spvId)}/config`, { values })),
  feeLines: (spvId: string) => j<Record<string, unknown>>(apiRequest("GET", `/api/partner/me/spv/${encodeURIComponent(spvId)}/fee-lines`)),
  checklist: (spvId: string) => j<Record<string, unknown>>(apiRequest("GET", `/api/partner/me/spv/${encodeURIComponent(spvId)}/documents/checklist`)),
  patchChecklist: (spvId: string, code: string, body: { source?: string; naReason?: string | null }) => j<Record<string, unknown>>(apiRequest("PATCH", `/api/partner/me/spv/${encodeURIComponent(spvId)}/documents/checklist/${encodeURIComponent(code)}`, body)),
  attachChecklist: (spvId: string, code: string, documentId: string) => j<Record<string, unknown>>(apiRequest("POST", `/api/partner/me/spv/${encodeURIComponent(spvId)}/documents/checklist/${encodeURIComponent(code)}/attach`, { documentId })),
  readiness: (spvId: string) => j<Record<string, unknown>>(apiRequest("GET", `/api/partner/me/spv/${encodeURIComponent(spvId)}/readiness`)),
  listTemplates: () => j<{ templates: Array<{ id: string; name: string; spvType: string; jurisdiction: string; currency: string; isArchived: boolean }> }>(apiRequest("GET", "/api/partner/me/spv-templates")),
  templateValues: (templateId: string) => j<{ values: WizardValues | null }>(apiRequest("GET", `/api/partner/me/spv-templates/${encodeURIComponent(templateId)}/values`)),
  saveTemplateValues: (templateId: string, values: WizardValues) => j<{ kept: string[]; droppedKeys: string[] }>(apiRequest("PUT", `/api/partner/me/spv-templates/${encodeURIComponent(templateId)}/values`, { values })),
};

/** Error body of an ApiError thrown by apiRequest. */
export function apiErrorBody(e: unknown): { error?: string; message?: string; detail?: unknown; status?: number } {
  const anyE = e as { status?: number; code?: string | null; payload?: unknown; message?: string };
  const payload = anyE?.payload && typeof anyE.payload === "object" ? (anyE.payload as Record<string, unknown>) : null;
  if (payload) return { error: String(payload.error ?? anyE.code ?? ""), message: typeof payload.message === "string" ? payload.message : undefined, detail: payload.detail, status: anyE.status };
  return { error: anyE?.code ?? String(anyE?.message ?? "ERROR"), status: anyE?.status };
}

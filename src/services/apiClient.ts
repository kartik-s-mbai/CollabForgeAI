import type {
  ApiErrorPayload,
  BrandIntelligenceProfile,
  BusinessBrief,
  CollaborationConcept,
  CollaborationType,
  ConceptEvaluation,
  ConceptPrototype,
  CreativityTechniqueId,
  CriterionId,
  DevilsAdvocateCritique,
  DiscoveryQuestion,
  GroundedSource,
  PartnerPreferenceMode,
  RefinementMethod,
  RefinementScope,
  RiskTier,
  UserEvidenceItem,
} from '../core/types';

export class ApiClientError extends Error {
  public readonly code: ApiErrorPayload['code'];
  public readonly retryable: boolean;
  public readonly retryAfterSec?: number;
  public readonly details?: string;

  constructor(payload: ApiErrorPayload) {
    super(payload.error);
    this.code = payload.code;
    this.retryable = payload.retryable;
    this.retryAfterSec = payload.retryAfterSec;
    this.details = payload.details;
  }
}

let inMemoryAuthToken: string | null = null;
const inFlightKeys = new Set<string>();

export function setAuthToken(token: string | null): void {
  inMemoryAuthToken = token;
}

export function hasAuthToken(): boolean {
  return Boolean(inMemoryAuthToken);
}

async function postJson<T>(
  endpoint: string,
  body: unknown,
  dedupKey?: string,
  timeoutMs = 180000
): Promise<T> {
  const lockKey = dedupKey || endpoint;
  if (inFlightKeys.has(lockKey)) {
    throw new ApiClientError({
      error: 'A request for this operation is already in progress. Please wait for it to complete.',
      code: 'VALIDATION_ERROR',
      retryable: false,
    });
  }

  inFlightKeys.add(lockKey);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (inMemoryAuthToken) {
      headers.Authorization = `Bearer ${inMemoryAuthToken}`;
    }

    const res = await fetch(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    const rawJson = (await res.json().catch(() => null)) as Record<string, unknown> | null;

    if (!res.ok) {
      const nestedErr =
        rawJson && typeof rawJson.error === 'object' && rawJson.error !== null
          ? (rawJson.error as Record<string, unknown>)
          : null;
      const errMessage =
        (typeof rawJson?.error === 'string' && rawJson.error) ||
        (typeof nestedErr?.message === 'string' && nestedErr.message) ||
        (typeof rawJson?.message === 'string' && rawJson.message) ||
        `Server returned status ${res.status}. Please check server configuration and retry.`;
      const errCode = (
        (typeof rawJson?.code === 'string' && rawJson.code) ||
        (typeof nestedErr?.code === 'string' && nestedErr.code) ||
        (res.status === 401 ? 'UNAUTHORIZED' : res.status === 429 ? 'RATE_LIMITED' : 'INTERNAL_ERROR')
      ) as ApiErrorPayload['code'];
      const errRetryable =
        typeof rawJson?.retryable === 'boolean'
          ? rawJson.retryable
          : typeof nestedErr?.retryable === 'boolean'
            ? nestedErr.retryable
            : res.status >= 500;
      const errRetryAfterSec =
        typeof rawJson?.retryAfterSec === 'number'
          ? rawJson.retryAfterSec
          : typeof nestedErr?.retryAfterSec === 'number'
            ? nestedErr.retryAfterSec
            : undefined;
      const errDetails =
        (typeof rawJson?.details === 'string' && rawJson.details) ||
        (typeof nestedErr?.details === 'string' && nestedErr.details) ||
        undefined;

      throw new ApiClientError({
        error: errMessage,
        code: errCode,
        retryable: errRetryable,
        retryAfterSec: errRetryAfterSec,
        details: errDetails,
      });
    }

    const json = rawJson as T | null;

    if (!json) {
      throw new ApiClientError({
        error: 'Server returned an empty JSON response.',
        code: 'MALFORMED_AI_OUTPUT',
        retryable: true,
      });
    }

    return json as T;
  } catch (err) {
    if (err instanceof ApiClientError) {
      throw err;
    }
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new ApiClientError({
        error: 'Request timed out waiting for the AI service. Please retry.',
        code: 'TIMEOUT',
        retryable: true,
      });
    }
    throw new ApiClientError({
      error:
        err instanceof Error
          ? `Network failure: ${err.message}`
          : 'Network error communicating with CollabForgeAI backend.',
      code: 'NETWORK_ERROR',
      retryable: true,
    });
  } finally {
    clearTimeout(timer);
    inFlightKeys.delete(lockKey);
  }
}

export async function fetchHealthStatus(): Promise<{
  status: string;
  aiConfigured: boolean;
  model: string;
  teamProtectionEnabled: boolean;
  promptVersions: Record<string, string>;
}> {
  const res = await fetch('/api/health');
  if (!res.ok) {
    throw new ApiClientError({
      error: 'Unable to reach CollabForgeAI server.',
      code: 'NETWORK_ERROR',
      retryable: true,
    });
  }
  return res.json();
}

export async function verifyTeamAccess(passcode: string): Promise<{
  authenticated: boolean;
  protected: boolean;
  token?: string;
}> {
  const data = await postJson<{
    authenticated: boolean;
    protected: boolean;
    token?: string;
  }>('/api/auth/verify', { passcode }, 'auth-verify', 15000);
  if (data.token) {
    setAuthToken(data.token);
  }
  return data;
}

export function apiDiscoveryQuestions(brief: BusinessBrief) {
  return postJson<{
    questions: DiscoveryQuestion[];
    modelUsed: string;
    promptVersion: string;
  }>('/api/ai/discovery-questions', { brief }, 'discovery-questions');
}

export function apiBrandResearch(
  brief: BusinessBrief,
  discoveryQuestions: DiscoveryQuestion[]
) {
  return postJson<{
    profile: BrandIntelligenceProfile;
    promptVersion: string;
  }>('/api/ai/brand-research', { brief, discoveryQuestions }, 'brand-research');
}

export function apiGenerateCollaborations(params: {
  brief: BusinessBrief;
  brandProfile: BrandIntelligenceProfile | null;
  techniques: CreativityTechniqueId[];
  suggestedPartner?: string;
  partnerPreferenceMode?: PartnerPreferenceMode;
  count?: number;
  regenerateTier?: RiskTier;
  excludePartners?: string[];
  groundedResearch?: boolean;
  dedupKey?: string;
}) {
  return postJson<{
    concepts: CollaborationConcept[];
    techniqueRationale: string;
    recommendedTechniques: CreativityTechniqueId[];
    modelUsed: string;
    promptVersion: string;
    rubricVersion?: string;
    sources: GroundedSource[];
    researchFailed?: boolean;
    researchDisclosure?: string;
    rawOutputSnapshot?: string;
  }>(
    '/api/ai/generate-collaborations',
    params,
    params.dedupKey || 'generate-collaborations'
  );
}

export interface CollaborativeDraftPayload {
  partnerBrand?: string;
  conceptName?: string;
  collaborationType?: CollaborationType;
  riskTier?: RiskTier;
  initialDirection: string;
  targetAudience?: string;
  additionalNotes?: string;
  userEvidence?: UserEvidenceItem[];
}

export function apiCollaborativeQuestions(params: {
  brief: BusinessBrief;
  brandProfile: BrandIntelligenceProfile | null;
  draft: CollaborativeDraftPayload;
}) {
  return postJson<{
    questions: DiscoveryQuestion[];
    modelUsed: string;
    promptVersion: string;
  }>('/api/ai/collaborative-questions', params, 'collaborative-questions');
}

export function apiCollaborativeExpand(params: {
  brief: BusinessBrief;
  brandProfile: BrandIntelligenceProfile | null;
  draft: CollaborativeDraftPayload;
  followUpAnswers: DiscoveryQuestion[];
}) {
  return postJson<{
    concept: CollaborationConcept;
    creativeIntentPreservationNote: string;
    challenges: string[];
    modelUsed: string;
    promptVersion: string;
    sources: GroundedSource[];
    researchFailed?: boolean;
    researchDisclosure?: string;
  }>('/api/ai/collaborative-expand', params, 'collaborative-expand');
}

export function apiEvaluateConcept(params: {
  brief: BusinessBrief;
  brandProfile: BrandIntelligenceProfile | null;
  concept: CollaborationConcept;
}) {
  return postJson<{
    evaluation: ConceptEvaluation;
    promptVersion: string;
  }>(
    '/api/ai/evaluate-concept',
    params,
    `evaluate-${params.concept.id}`
  );
}

export function apiReassessCriterion(params: {
  brief: BusinessBrief;
  brandProfile: BrandIntelligenceProfile | null;
  concept: CollaborationConcept;
  existingEvaluation: ConceptEvaluation;
  criterionId: CriterionId;
  fetchFreshWebResearch?: boolean;
}) {
  return postJson<{
    evaluation: ConceptEvaluation;
    reassessedCriterionId: CriterionId;
    newSourcesAddedCount: number;
    usedFreshWebResearch?: boolean;
    promptVersion: string;
  }>(
    '/api/ai/reassess-criterion',
    params,
    `reassess-${params.concept.id}-${params.criterionId}`
  );
}

export function apiDevilsAdvocate(params: {
  brief: BusinessBrief;
  concept: CollaborationConcept;
  evaluation?: ConceptEvaluation;
}) {
  return postJson<{
    critique: DevilsAdvocateCritique;
    promptVersion: string;
  }>('/api/ai/devils-advocate', params, `advocate-${params.concept.id}`);
}

export function apiRefineConcept(params: {
  brief: BusinessBrief;
  brandProfile: BrandIntelligenceProfile | null;
  concept: CollaborationConcept;
  previousEvaluation?: ConceptEvaluation;
  method?: RefinementMethod;
  scope?: RefinementScope;
  allowPartnerPivot?: boolean;
  selectedWeaknesses?: string[];
  feedback?: string;
  updatedConstraints?: string;
}) {
  return postJson<{
    refinedConcept: CollaborationConcept;
    changeSummary: string;
    whyChanged: string;
    strategicTradeOffs: string[];
    evidenceVsConceptChanges: string;
    newEvaluation: ConceptEvaluation;
    partnerChanged: boolean;
    scopeApplied: RefinementScope;
    methodApplied: RefinementMethod;
    promptVersion: string;
  }>('/api/ai/refine-concept', params, `refine-${params.concept.id}`);
}

export function apiGeneratePrototype(params: {
  brief: BusinessBrief;
  brandProfile: BrandIntelligenceProfile | null;
  concept: CollaborationConcept;
  evaluation?: ConceptEvaluation;
}) {
  return postJson<{
    prototype: ConceptPrototype;
    promptVersion: string;
  }>('/api/ai/concept-prototype', params, `prototype-${params.concept.id}`);
}

export function apiGenerateReportSummary(params: {
  brief: BusinessBrief;
  concept?: CollaborationConcept;
  evaluation?: ConceptEvaluation;
}) {
  return postJson<{
    summary: string;
    modelUsed: string;
    promptVersion: string;
  }>('/api/ai/report-summary', params, 'report-summary');
}

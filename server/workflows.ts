import crypto from 'node:crypto';
import { ThinkingLevel, Type } from '@google/genai';
import {
  EVALUATION_RUBRIC,
  isStructuredCreativityTechniqueId,
  RUBRIC_VERSION,
  TECHNIQUE_METADATA,
} from '../src/core/rubric.ts';
import { normalizeCriterionLinkedFinding } from '../src/core/presentation.ts';
import { validateSubcriterionRating } from '../src/core/scoring.ts';
import {
  enforceRefinementPartnerScope,
  validateRefinementRequestInput,
} from '../src/core/refinementRules.ts';
import {
  getBusinessSizeLabel,
  normalizeBusinessSize,
} from '../src/core/businessProfile.ts';
import {
  doesPartnerMatchPreferred,
  filterExcludePartnersForConstraint,
  getActivePreferredPartner,
  resolveIdeationPartnerConstraint,
  type ResolvedPartnerMode,
  validatePortfolioPartnerConstraint,
} from '../src/core/partnerPreference.ts';
import {
  computeBriefFingerprint,
  createBriefSnapshot,
  getConceptEffectiveBrief,
  getConceptPrimaryBrand,
  stampConceptContext,
  validateBrandProfileMatchesBrief,
  validatePortfolioBrandConsistency,
} from '../src/core/sessionContext.ts';
import type {
  BrandIntelligenceProfile,
  BriefAlignmentCheck,
  BusinessBrief,
  BusinessOutcomeFramework,
  ClaimEvidenceQuality,
  CollaborationConcept,
  CollaborationType,
  ConceptContribution,
  ConceptEvaluation,
  ConceptPrototype,
  ConditionalFeasibilityAssessment,
  CreativityTechniqueId,
  CriterionAssessment,
  CriterionId,
  CriterionLinkedFinding,
  DevilsAdvocateCritique,
  DiscoveryQuestion,
  EvidenceClassification,
  EvidenceQualityRating,
  GroundedSource,
  OriginalityPrecedentCheck,
  PartnerPreferenceMode,
  PartnerReplacementCheck,
  RefinementMethod,
  RefinementScope,
  RiskTier,
  StrategicValidationPlan,
  SubcriterionAssessment,
  UserEvidenceItem,
} from '../src/core/types.ts';
import {
  ApiWorkflowError,
  filterValidSourceIds,
  type GroundedResearchOutput,
  runGroundedResearch,
  runStructuredJson,
  wrapUntrustedResearch,
} from './geminiClient.ts';
import { PROMPT_VERSIONS, SYSTEM_PROMPTS } from './prompts.ts';

export interface CollaborativeDraftInput {
  partnerBrand?: string;
  conceptName?: string;
  collaborationType?: CollaborationType;
  riskTier?: RiskTier;
  initialDirection: string;
  targetAudience?: string;
  additionalNotes?: string;
  userEvidence?: UserEvidenceItem[];
}

export function formatUserEvidenceForPrompt(
  brandProfile: BrandIntelligenceProfile | null,
  concept?: CollaborationConcept,
  extraEvidence?: UserEvidenceItem[]
): string {
  const combined: Array<UserEvidenceItem & { scope: string }> = [
    ...(brandProfile?.userEvidence || []).map((u) => ({ ...u, scope: 'Brand Profile' })),
    ...(concept?.userEvidence || []).map((u) => ({ ...u, scope: 'Concept' })),
    ...(extraEvidence || []).map((u) => ({ ...u, scope: 'Draft' })),
  ];
  if (combined.length === 0) {
    return 'USER-PROVIDED EVIDENCE & INSIGHTS: None provided.';
  }
  const lines = combined.map(
    (item, i) =>
      `[USER-${i + 1}] (${item.scope} · ${item.insightType}) ${item.title}${
        item.url ? ` | URL: ${item.url}` : ''
      }\n  Summary: ${item.summary}`
  );
  return `<user_provided_evidence>
NOTE: The items below were supplied directly by the strategist. Distinguish them clearly from independently retrieved Google Search sources; treat them as user-supplied claims/context unless corroborated independently.
${lines.join('\n')}
</user_provided_evidence>`;
}

function asNonEmptyString(val: unknown, fallback = ''): string {
  return typeof val === 'string' && val.trim().length > 0 ? val.trim() : fallback;
}

function asStringArray(val: unknown): string[] {
  if (!Array.isArray(val)) return [];
  return val
    .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
    .map((item) => item.trim());
}

function parseEvidenceClassification(val: unknown): EvidenceClassification {
  if (
    val === 'Source-supported' ||
    val === 'Inferred' ||
    val === 'Assumed' ||
    val === 'Unknown'
  ) {
    return val;
  }
  return 'Inferred';
}

function sanitizeBrandProfileForBrief(
  brandProfile: BrandIntelligenceProfile | null,
  brief: BusinessBrief
): { profile: BrandIntelligenceProfile | null; rejectedBrand?: string } {
  if (!brandProfile) return { profile: null };
  const check = validateBrandProfileMatchesBrief(brandProfile, brief);
  if (!check.valid) {
    console.warn(
      `[CollabForgeAI ContextGuard] Dropping mismatched brandProfile: ${check.reason || 'brand mismatch'}`
    );
    return {
      profile: null,
      rejectedBrand: check.profileBrand,
    };
  }
  return { profile: brandProfile };
}

export function formatBriefForPrompt(
  brief: BusinessBrief,
  context?: { sessionId?: string; briefId?: string }
): string {
  const activePartner = getActivePreferredPartner(brief);
  const modeDesc = !activePartner
    ? 'Autonomous open discovery'
    : brief.preferredPartnerMode === 'explore-alternatives'
      ? 'Explore Alternatives (prioritize preferred partner while allowing relevant alternatives)'
      : 'Preferred Partner Only (mandatory partner constraint: do not substitute unrelated brands)';
  const contextLine =
    context?.sessionId || context?.briefId
      ? `\n- Context Scope: Session=${context.sessionId || 'ephemeral'} | Brief=${context.briefId || computeBriefFingerprint(brief)}`
      : '';
  const sizeLabel = getBusinessSizeLabel(brief.businessSize);
  const resourceLines: string[] = [];
  if (sizeLabel) {
    resourceLines.push(`- Business Size: ${sizeLabel}`);
  }
  resourceLines.push(
    `- Estimated Collaboration Budget: ${brief.budgetRange || 'Unknown'} (Flexibility: ${brief.budgetFlexibility})`
  );
  if (brief.availableResources?.trim()) {
    resourceLines.push(`- Available Resources & Capabilities: ${brief.availableResources.trim()}`);
  }
  if (brief.operationalConstraints?.trim()) {
    resourceLines.push(`- Operational Constraints: ${brief.operationalConstraints.trim()}`);
  }
  const manualOverviewBlock = brief.manualBusinessOverview?.trim()
    ? `\n\n<user_provided_business_context>
PROVENANCE NOTE: The following business description was supplied directly by the user (often when public online data is limited). Treat it transparently as User-Provided Business Information, strictly distinct from verified external web sources ([SRC-n]) and AI-generated assumptions.
${brief.manualBusinessOverview.trim()}
</user_provided_business_context>`
    : '';

  return `BUSINESS BRIEF:${contextLine}
- Primary Brand (AUTHORITATIVE): ${brief.primaryBrand}
- Preferred Partner: ${activePartner || (brief.preferredPartnerUnknown ? 'Unknown / Open to discovery' : 'None specified')}
- Partner Preference Mode: ${modeDesc}
- Business Objective: ${brief.businessObjective}
- Target Audience: ${brief.targetAudienceUnknown ? 'Unknown / Needs research' : brief.targetAudience || 'Not specified'}
- Geographic Market: ${brief.geographicMarketUnknown ? 'Unknown / Global or open' : brief.geographicMarket || 'Not specified'}
${resourceLines.join('\n')}
- Timeline / Time Requirements: ${brief.timeRequirements || 'Flexible / not specified'}
- Risk Tolerance: ${brief.riskTolerance}
- Desired Collaboration Type: ${brief.collaborationType}
- Brand Values & Non-Negotiable Constraints: ${brief.brandValuesAndConstraints || 'None specified'}
- Additional Context: ${brief.additionalContext || 'None'}${manualOverviewBlock}`;
}

export function validateBriefInput(raw: unknown): BusinessBrief {
  if (!raw || typeof raw !== 'object') {
    throw new ApiWorkflowError(400, 'VALIDATION_ERROR', 'Business brief payload is required.', false);
  }
  const b = raw as Partial<BusinessBrief>;
  const primaryBrand = asNonEmptyString(b.primaryBrand);
  const businessObjective = asNonEmptyString(b.businessObjective);

  if (!primaryBrand) {
    throw new ApiWorkflowError(400, 'VALIDATION_ERROR', 'Primary brand name is required.', false);
  }
  if (!businessObjective) {
    throw new ApiWorkflowError(400, 'VALIDATION_ERROR', 'Business objective is required.', false);
  }

  return {
    primaryBrand,
    preferredPartner: asNonEmptyString(b.preferredPartner),
    preferredPartnerUnknown: Boolean(b.preferredPartnerUnknown),
    preferredPartnerMode:
      b.preferredPartnerMode === 'explore-alternatives'
        ? 'explore-alternatives'
        : 'preferred-only',
    businessObjective,
    targetAudience: asNonEmptyString(b.targetAudience),
    targetAudienceUnknown: Boolean(b.targetAudienceUnknown),
    geographicMarket: asNonEmptyString(b.geographicMarket),
    geographicMarketUnknown: Boolean(b.geographicMarketUnknown),
    businessSize: normalizeBusinessSize(b.businessSize),
    budgetRange: asNonEmptyString(b.budgetRange),
    budgetFlexibility:
      b.budgetFlexibility === 'strict' ||
      b.budgetFlexibility === 'moderate' ||
      b.budgetFlexibility === 'flexible'
        ? b.budgetFlexibility
        : 'unknown',
    availableResources: asNonEmptyString(b.availableResources),
    operationalConstraints: asNonEmptyString(b.operationalConstraints),
    manualBusinessOverview: asNonEmptyString(b.manualBusinessOverview),
    timeRequirements: asNonEmptyString(b.timeRequirements),
    riskTolerance:
      b.riskTolerance === 'conservative' ||
      b.riskTolerance === 'ambitious'
        ? b.riskTolerance
        : 'balanced',
    collaborationType:
      b.collaborationType === 'product' ||
      b.collaborationType === 'service' ||
      b.collaborationType === 'experience' ||
      b.collaborationType === 'campaign'
        ? b.collaborationType
        : 'open',
    brandValuesAndConstraints: asNonEmptyString(b.brandValuesAndConstraints),
    additionalContext: asNonEmptyString(b.additionalContext),
  };
}

// 1. Discovery Follow-Up Questions
export async function generateDiscoveryQuestions(
  brief: BusinessBrief,
  context?: { sessionId?: string; briefId?: string }
): Promise<{ questions: DiscoveryQuestion[]; modelUsed: string; promptVersion: string }> {
  const schema = {
    type: Type.OBJECT,
    properties: {
      questions: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            question: { type: Type.STRING },
            rationale: { type: Type.STRING },
            targetField: { type: Type.STRING },
          },
          required: ['question', 'rationale', 'targetField'],
        },
      },
    },
    required: ['questions'],
  };

  const { data, modelUsed } = await runStructuredJson<DiscoveryQuestion[]>(
    `Analyze this partial business brief and generate 3 to 5 high-leverage follow-up questions that expose missing strategic info, conflicting goals, or ambiguity, without repeating anything already clearly answered:\n\n${formatBriefForPrompt(brief, context)}`,
    SYSTEM_PROMPTS.discoveryQuestions,
    schema,
    (raw) => {
      const obj = raw as { questions?: unknown[] };
      if (!Array.isArray(obj.questions)) {
        throw new Error('Missing questions array');
      }
      return obj.questions.slice(0, 5).map((q, idx) => {
        const item = q as Record<string, unknown>;
        return {
          id: `dq-${idx + 1}-${crypto.randomBytes(3).toString('hex')}`,
          question: asNonEmptyString(item.question),
          rationale: asNonEmptyString(item.rationale),
          targetField: asNonEmptyString(item.targetField, 'strategy'),
          answer: '',
          markedUnknown: false,
        };
      }).filter((q) => q.question.length > 0);
    },
    'discovery questioning',
    ThinkingLevel.LOW
  );

  return {
    questions: data,
    modelUsed,
    promptVersion: PROMPT_VERSIONS.discoveryQuestions,
  };
}

// 2. Grounded Brand Research + Editable Profile + Strategic Contradictions
export async function researchBrandProfile(
  brief: BusinessBrief,
  discoveryQuestions: DiscoveryQuestion[],
  context?: { sessionId?: string; briefId?: string }
): Promise<{ profile: BrandIntelligenceProfile; promptVersion: string }> {
  const resolvedBriefId = context?.briefId || computeBriefFingerprint(brief);
  const answeredContext = discoveryQuestions
    .map((q) =>
      `- Q: ${q.question}\n  A: ${q.markedUnknown ? 'Marked Unknown by user' : q.answer || 'Not answered'}`
    )
    .join('\n');

  const researchPrompt = `Research the brand "${brief.primaryBrand}"${
    !brief.preferredPartnerUnknown && brief.preferredPartner
      ? ` and candidate partner "${brief.preferredPartner}"`
      : ''
  } in the context of this strategic objective:
${formatBriefForPrompt(brief, { sessionId: context?.sessionId, briefId: resolvedBriefId })}

Follow-up discovery answers:
${answeredContext || 'None provided'}

Retrieve verifiable facts about:
1. Brand identity and market positioning
2. Key products, services, and flagship experiences
3. Documented organizational capabilities
4. Target consumer base
5. Primary competitors
6. Notable previous brand collaborations
7. Current market trends and whitespace opportunities.`;

  let researchOutput: GroundedResearchOutput = {
    researchText: '',
    sources: [],
    claimSupports: [],
    researchFailed: false,
    disclosure: undefined,
    modelUsed: '',
    diagnostics: {
      contextLabel: 'brand intelligence research',
      modelUsed: '',
      passesExecuted: 0,
      searchQueries: [],
      rawChunksCount: 0,
      rawSupportsCount: 0,
      validSourcesCount: 0,
      droppedChunksCount: 0,
      claimAssociationsCount: 0,
      researchFailed: false,
    },
  };

  try {
    const fallbackQueries = [
      `"${brief.primaryBrand}" brand positioning products collaborations competitors`,
      !brief.preferredPartnerUnknown && brief.preferredPartner
        ? `"${brief.preferredPartner}" brand positioning products collaborations`
        : `"${brief.primaryBrand}" market trends strategic partnerships`,
    ];
    const researchedBrands = [
      brief.primaryBrand,
      ...(!brief.preferredPartnerUnknown && brief.preferredPartner
        ? [brief.preferredPartner]
        : []),
    ].filter(Boolean);
    researchOutput = await runGroundedResearch(
      researchPrompt,
      SYSTEM_PROMPTS.brandResearchGrounded,
      'brand intelligence research',
      { fallbackQueries, researchedBrands }
    );
  } catch (err) {
    // Hard auth/billing/quota/rate-limit errors must surface cleanly
    if (
      err instanceof ApiWorkflowError &&
      [
        'MISSING_API_KEY',
        'INVALID_API_KEY',
        'BILLING_ERROR',
        'RATE_LIMITED',
        'QUOTA_EXCEEDED',
        'MODEL_UNAVAILABLE',
      ].includes(err.payload.code)
    ) {
      throw err;
    }
    researchOutput = {
      researchText: '',
      sources: [],
      claimSupports: [],
      researchFailed: true,
      disclosure:
        err instanceof Error
          ? `Grounded web research failed (${err.message}). Profile relies on user brief and explicit assumptions.`
          : 'Grounded web research was unavailable.',
      modelUsed: '',
      diagnostics: {
        contextLabel: 'brand intelligence research',
        modelUsed: '',
        passesExecuted: 0,
        searchQueries: [],
        rawChunksCount: 0,
        rawSupportsCount: 0,
        validSourcesCount: 0,
        droppedChunksCount: 0,
        claimAssociationsCount: 0,
        researchFailed: true,
      },
    };
  }

  const schema = {
    type: Type.OBJECT,
    properties: {
      brandIdentity: { type: Type.STRING },
      productsAndServices: { type: Type.ARRAY, items: { type: Type.STRING } },
      organizationalCapabilities: { type: Type.ARRAY, items: { type: Type.STRING } },
      targetConsumers: { type: Type.STRING },
      competitors: { type: Type.ARRAY, items: { type: Type.STRING } },
      previousCollaborations: { type: Type.ARRAY, items: { type: Type.STRING } },
      marketTrends: { type: Type.ARRAY, items: { type: Type.STRING } },
      strategicOpportunities: { type: Type.ARRAY, items: { type: Type.STRING } },
      strategicContradictions: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            tensionTitle: { type: Type.STRING },
            poleA: { type: Type.STRING },
            poleB: { type: Type.STRING },
            strategicImplication: { type: Type.STRING },
            creativeOpportunity: { type: Type.STRING },
          },
          required: ['tensionTitle', 'poleA', 'poleB', 'strategicImplication', 'creativeOpportunity'],
        },
      },
      claims: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            claim: { type: Type.STRING },
            classification: {
              type: Type.STRING,
              enum: ['Source-supported', 'Inferred', 'Assumed', 'Unknown'],
            },
            sourceIds: { type: Type.ARRAY, items: { type: Type.STRING } },
          },
          required: ['claim', 'classification', 'sourceIds'],
        },
      },
      assumptions: { type: Type.ARRAY, items: { type: Type.STRING } },
      uncertainties: { type: Type.ARRAY, items: { type: Type.STRING } },
    },
    required: [
      'brandIdentity',
      'productsAndServices',
      'organizationalCapabilities',
      'targetConsumers',
      'competitors',
      'previousCollaborations',
      'marketTrends',
      'strategicOpportunities',
      'strategicContradictions',
      'claims',
      'assumptions',
      'uncertainties',
    ],
  };

  const synthesisPrompt = `${formatBriefForPrompt(brief)}

Follow-up Discovery Answers:
${answeredContext || 'None'}

${wrapUntrustedResearch(
  researchOutput.researchText,
  researchOutput.sources,
  researchOutput.claimSupports
)}

Synthesize the Brand Intelligence Profile JSON. Detect 1 to 3 genuine strategic contradictions or creative tensions between the brief's objectives/constraints and the brand's reality, framing each as a creative opportunity.`;

  const { data, modelUsed } = await runStructuredJson<BrandIntelligenceProfile>(
    synthesisPrompt,
    SYSTEM_PROMPTS.brandProfileSynthesis,
    schema,
    (raw) => {
      const obj = raw as Record<string, unknown>;
      const contradictionsRaw = Array.isArray(obj.strategicContradictions)
        ? obj.strategicContradictions
        : [];
      const claimsRaw = Array.isArray(obj.claims) ? obj.claims : [];

      return {
        primaryBrand: brief.primaryBrand,
        sessionId: context?.sessionId,
        briefId: resolvedBriefId,
        confirmed: false,
        generatedAt: new Date().toISOString(),
        modelUsed: '',
        brandIdentity: asNonEmptyString(obj.brandIdentity, 'Insufficient brand identity evidence retrieved.'),
        productsAndServices: asStringArray(obj.productsAndServices),
        organizationalCapabilities: asStringArray(obj.organizationalCapabilities),
        targetConsumers: asNonEmptyString(obj.targetConsumers, 'Target consumer details remain unverified.'),
        competitors: asStringArray(obj.competitors),
        previousCollaborations: asStringArray(obj.previousCollaborations),
        marketTrends: asStringArray(obj.marketTrends),
        strategicOpportunities: asStringArray(obj.strategicOpportunities),
        strategicContradictions: contradictionsRaw.map((c, idx) => {
          const item = c as Record<string, unknown>;
          return {
            id: `tension-${idx + 1}`,
            tensionTitle: asNonEmptyString(item.tensionTitle, `Strategic Tension ${idx + 1}`),
            poleA: asNonEmptyString(item.poleA),
            poleB: asNonEmptyString(item.poleB),
            strategicImplication: asNonEmptyString(item.strategicImplication),
            creativeOpportunity: asNonEmptyString(item.creativeOpportunity),
          };
        }),
        claims: claimsRaw.map((cl) => {
          const item = cl as Record<string, unknown>;
          const sourceIds = filterValidSourceIds(item.sourceIds, researchOutput.sources);
          let classification = parseEvidenceClassification(item.classification);
          if (classification === 'Source-supported' && sourceIds.length === 0) {
            classification = 'Inferred';
          }
          return {
            claim: asNonEmptyString(item.claim),
            classification,
            sourceIds,
          };
        }).filter((c) => c.claim.length > 0),
        assumptions: asStringArray(obj.assumptions),
        uncertainties: asStringArray(obj.uncertainties),
        sources: researchOutput.sources,
        researchFailed: researchOutput.researchFailed,
        researchDisclosure: researchOutput.disclosure,
      };
    },
    'brand intelligence synthesis',
    ThinkingLevel.MEDIUM
  );

  data.modelUsed = modelUsed;
  console.info(
    `[CollabForgeAI Grounding] brand-profile-synthesis ${JSON.stringify({
      primaryBrand: brief.primaryBrand,
      sourcesCount: data.sources.length,
      claimsCount: data.claims.length,
      sourceSupportedClaimsCount: data.claims.filter((c) => c.classification === 'Source-supported')
        .length,
      claimsWithSourceIdsCount: data.claims.filter((c) => c.sourceIds.length > 0).length,
      researchFailed: data.researchFailed,
    })}`
  );
  return { profile: data, promptVersion: PROMPT_VERSIONS.brandResearch };
}

function formatProfileForPrompt(profile: BrandIntelligenceProfile | null): string {
  if (!profile) return 'No confirmed Brand Intelligence Profile yet.';
  return `CONFIRMED BRAND INTELLIGENCE PROFILE:
- Brand Identity: ${profile.brandIdentity}
- Products/Services: ${profile.productsAndServices.join('; ')}
- Organizational Capabilities: ${profile.organizationalCapabilities.join('; ')}
- Target Consumers: ${profile.targetConsumers}
- Competitors: ${profile.competitors.join('; ')}
- Previous Collaborations: ${profile.previousCollaborations.join('; ')}
- Market Trends: ${profile.marketTrends.join('; ')}
- Strategic Contradictions to Harness: ${profile.strategicContradictions
    .map((t) => `${t.tensionTitle} (${t.poleA} vs ${t.poleB}) -> Opportunity: ${t.creativeOpportunity}`)
    .join(' | ')}`;
}

const CONCEPT_ITEM_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    partnerBrand: { type: Type.STRING },
    conceptName: { type: Type.STRING },
    collaborationType: {
      type: Type.STRING,
      enum: ['product', 'service', 'experience', 'campaign'],
    },
    riskTier: { type: Type.STRING, enum: ['Safe', 'Balanced', 'Bold'] },
    description: { type: Type.STRING },
    businessObjectiveAddressed: { type: Type.STRING },
    consumerProblemOrOpportunity: { type: Type.STRING },
    primaryBrandContribution: { type: Type.STRING },
    partnerBrandContribution: { type: Type.STRING },
    techniqueUsed: {
      type: Type.STRING,
      enum: [
        'forced-association',
        'conceptual-blending',
        'analogical-thinking',
        'assumption-reversal',
        'baseline-direct',
      ],
    },
    creativeMechanismTag: { type: Type.STRING },
    techniqueInfluenceDetail: { type: Type.STRING },
    partnerReplacementCheck: {
      type: Type.OBJECT,
      properties: {
        primaryDistinctiveValue: { type: Type.STRING },
        partnerDistinctiveValue: { type: Type.STRING },
        combinedEnablement: { type: Type.STRING },
        substitutabilityAssessment: { type: Type.STRING },
        isPrimarilyDistributionArrangement: { type: Type.BOOLEAN },
        assessmentSummary: { type: Type.STRING },
      },
      required: [
        'primaryDistinctiveValue',
        'partnerDistinctiveValue',
        'combinedEnablement',
        'substitutabilityAssessment',
        'isPrimarilyDistributionArrangement',
        'assessmentSummary',
      ],
    },
    briefAlignmentCheck: {
      type: Type.OBJECT,
      properties: {
        aligned: { type: Type.BOOLEAN },
        conflicts: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              constraint: { type: Type.STRING },
              tension: { type: Type.STRING },
              approvalRequired: { type: Type.BOOLEAN },
            },
            required: ['constraint', 'tension', 'approvalRequired'],
          },
        },
      },
      required: ['aligned', 'conflicts'],
    },
    creativeConnectionExplanation: { type: Type.STRING },
    potentialStrategicValue: { type: Type.STRING },
    additionalResourcesRequired: { type: Type.STRING },
    preliminaryRisksAndAssumptions: { type: Type.ARRAY, items: { type: Type.STRING } },
    comparableExistingCollaborations: { type: Type.ARRAY, items: { type: Type.STRING } },
    originalityAssessment: {
      type: Type.OBJECT,
      properties: {
        closestComparable: { type: Type.STRING },
        supportingSource: { type: Type.STRING },
        similarities: { type: Type.STRING },
        meaningfulDifferences: { type: Type.STRING },
        remainingUncertainty: { type: Type.STRING },
      },
      required: [
        'closestComparable',
        'similarities',
        'meaningfulDifferences',
        'remainingUncertainty',
      ],
    },
    sourceIds: { type: Type.ARRAY, items: { type: Type.STRING } },
  },
  required: [
    'partnerBrand',
    'conceptName',
    'collaborationType',
    'riskTier',
    'description',
    'businessObjectiveAddressed',
    'consumerProblemOrOpportunity',
    'primaryBrandContribution',
    'partnerBrandContribution',
    'techniqueUsed',
    'creativeMechanismTag',
    'techniqueInfluenceDetail',
    'partnerReplacementCheck',
    'briefAlignmentCheck',
    'creativeConnectionExplanation',
    'potentialStrategicValue',
    'preliminaryRisksAndAssumptions',
    'comparableExistingCollaborations',
    'originalityAssessment',
    'sourceIds',
  ],
};

function matchesBrandOrPrecedentTokens(
  source: GroundedSource,
  partnerBrand: string,
  comparables: string[]
): boolean {
  const haystack = `${source.title} ${source.snippet || ''} ${source.domain}`.toLowerCase();
  const partnerClean = partnerBrand.trim().toLowerCase();
  if (partnerClean.length >= 3) {
    if (haystack.includes(partnerClean)) return true;
    const partnerTokens = partnerClean.split(/\s+/).filter((t) => t.length >= 4);
    if (partnerTokens.length > 0 && partnerTokens.every((t) => haystack.includes(t))) {
      return true;
    }
  }
  for (const comp of comparables) {
    const tokens = comp
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((t) => t.length >= 5);
    const hits = tokens.filter((t) => haystack.includes(t));
    if (hits.length >= 2) return true;
  }
  return false;
}

export function selectConceptSources(
  rawSourceIds: unknown,
  allSources: GroundedSource[],
  conceptData: { partnerBrand: string; comparableExistingCollaborations: string[] }
): GroundedSource[] {
  if (allSources.length === 0) return [];
  const citedIds = filterValidSourceIds(rawSourceIds, allSources);
  if (citedIds.length > 0) {
    return allSources.filter((s) => citedIds.includes(s.id));
  }
  // Never blindly pad with sources.slice(0, 3). Only retain sources whose title/snippet/domain genuinely match the partner or cited precedents.
  return allSources.filter((s) =>
    matchesBrandOrPrecedentTokens(
      s,
      conceptData.partnerBrand,
      conceptData.comparableExistingCollaborations
    )
  );
}

function parsePartnerReplacementCheck(raw: unknown): PartnerReplacementCheck | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const obj = raw as Record<string, unknown>;
  const primaryDistinctiveValue = asNonEmptyString(obj.primaryDistinctiveValue);
  const partnerDistinctiveValue = asNonEmptyString(obj.partnerDistinctiveValue);
  const combinedEnablement = asNonEmptyString(obj.combinedEnablement);
  const substitutabilityAssessment = asNonEmptyString(obj.substitutabilityAssessment);
  const assessmentSummary = asNonEmptyString(obj.assessmentSummary);
  if (!primaryDistinctiveValue && !partnerDistinctiveValue && !combinedEnablement) {
    return undefined;
  }
  return {
    primaryDistinctiveValue,
    partnerDistinctiveValue,
    combinedEnablement,
    substitutabilityAssessment,
    isPrimarilyDistributionArrangement: Boolean(obj.isPrimarilyDistributionArrangement),
    assessmentSummary:
      assessmentSummary ||
      substitutabilityAssessment ||
      'Evaluated distinctiveness against generic category substitutes.',
  };
}

function parseBriefAlignmentCheck(raw: unknown): BriefAlignmentCheck | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const obj = raw as Record<string, unknown>;
  const conflictsRaw = Array.isArray(obj.conflicts) ? obj.conflicts : [];
  const conflicts = conflictsRaw
    .map((c) => {
      const item = c as Record<string, unknown>;
      return {
        constraint: asNonEmptyString(item.constraint),
        tension: asNonEmptyString(item.tension),
        approvalRequired: Boolean(item.approvalRequired),
      };
    })
    .filter((c) => c.constraint.length > 0 || c.tension.length > 0);
  return {
    aligned: typeof obj.aligned === 'boolean' ? obj.aligned && conflicts.length === 0 : conflicts.length === 0,
    conflicts,
  };
}

export function normalizeOriginalityAssessment(
  raw: unknown,
  comparables: string[],
  groundingContext?: { groundedResearchEnabled: boolean; researchFailed: boolean; totalSourcesCount: number }
): OriginalityPrecedentCheck {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const groundedEnabled = groundingContext ? groundingContext.groundedResearchEnabled : true;
  const searchUnavailable =
    !groundedEnabled ||
    Boolean(groundingContext?.researchFailed && groundingContext.totalSourcesCount === 0);

  const rawClosest = asNonEmptyString(obj.closestComparable);
  const rawSimilarities = asNonEmptyString(obj.similarities);
  const rawDifferences = asNonEmptyString(obj.meaningfulDifferences);
  const rawUncertainty = asNonEmptyString(obj.remainingUncertainty);
  const supportingSource = asNonEmptyString(obj.supportingSource) || undefined;

  if (searchUnavailable) {
    return {
      closestComparable:
        rawClosest ||
        comparables[0] ||
        'Live precedent search was disabled or unavailable for this concept.',
      ...(supportingSource ? { supportingSource } : {}),
      similarities:
        rawSimilarities || 'Cannot be verified without live market precedent retrieval.',
      meaningfulDifferences:
        rawDifferences || 'Differentiation claims remain unverified against live market precedents.',
      remainingUncertainty:
        rawUncertainty ||
        'Live web precedent search did not execute; absence of listed comparables does not indicate novelty.',
      searchStatus: 'search-unavailable',
    };
  }

  const saysNoneFound =
    !rawClosest ||
    /no comparable precedent found|none identified|no direct precedent/i.test(rawClosest);

  if (comparables.length === 0 && saysNoneFound) {
    return {
      closestComparable: 'No comparable precedent found in the available search results.',
      ...(supportingSource ? { supportingSource } : {}),
      similarities:
        rawSimilarities || 'No directly comparable precedent appeared in retrieved web snippets.',
      meaningfulDifferences:
        rawDifferences ||
        'Proposed combination did not match an explicit precedent in retrieved results, though category adjacencies may still exist offline.',
      remainingUncertainty:
        rawUncertainty ||
        'Zero search hits indicate only what appeared in retrieved results, never proof of true market novelty. Independent trademark, regional press, and retail archive checks remain necessary.',
      searchStatus: 'no-precedent-found',
    };
  }

  return {
    closestComparable: rawClosest || comparables[0],
    ...(supportingSource ? { supportingSource } : {}),
    similarities:
      rawSimilarities || 'Shares category audience or collaboration format mechanics with precedent.',
    meaningfulDifferences:
      rawDifferences || 'Differs in partner capability pairing and consumer ritual execution.',
    remainingUncertainty:
      rawUncertainty ||
      'Private or regional activations outside indexed public web search may not be reflected.',
    searchStatus: 'precedents-found',
  };
}

function parseConceptItem(
  raw: unknown,
  sources: GroundedSource[],
  forcedTechnique?: CreativityTechniqueId,
  forcedTier?: RiskTier,
  groundingContext?: { groundedResearchEnabled: boolean; researchFailed: boolean; totalSourcesCount: number },
  generationCondition?: CreativityTechniqueId
): CollaborationConcept {
  const item = raw as Record<string, unknown>;
  const colType =
    item.collaborationType === 'product' ||
    item.collaborationType === 'service' ||
    item.collaborationType === 'experience' ||
    item.collaborationType === 'campaign'
      ? item.collaborationType
      : 'experience';
  const tier: RiskTier =
    forcedTier ||
    (item.riskTier === 'Safe' || item.riskTier === 'Balanced' || item.riskTier === 'Bold'
      ? item.riskTier
      : 'Balanced');

  const resolvedCondition: CreativityTechniqueId =
    generationCondition ||
    (forcedTechnique && forcedTechnique !== 'adaptive-combined'
      ? forcedTechnique
      : 'adaptive-combined');

  let tech: CreativityTechniqueId;
  let contributingTechniques: CreativityTechniqueId[] | undefined;

  if (resolvedCondition === 'baseline-direct') {
    tech = 'baseline-direct';
  } else if (isStructuredCreativityTechniqueId(resolvedCondition)) {
    tech = resolvedCondition;
    contributingTechniques = [resolvedCondition];
  } else if (resolvedCondition === 'adaptive-combined') {
    // In Adaptive Engine mode, record an individual contributing structured technique ONLY when explicitly valid.
    // Never invent names or silently fabricate a fallback technique.
    if (isStructuredCreativityTechniqueId(item.techniqueUsed)) {
      tech = item.techniqueUsed;
      contributingTechniques = [item.techniqueUsed];
    } else {
      tech = 'adaptive-combined';
      contributingTechniques = undefined;
    }
  } else {
    tech = 'unverified';
  }

  const partnerBrandName = asNonEmptyString(item.partnerBrand, 'Unnamed Partner');
  const comparables = asStringArray(item.comparableExistingCollaborations);
  const conceptSources = selectConceptSources(item.sourceIds, sources, {
    partnerBrand: partnerBrandName,
    comparableExistingCollaborations: comparables,
  });
  const originalityAssessment = normalizeOriginalityAssessment(
    item.originalityAssessment,
    comparables,
    groundingContext || {
      groundedResearchEnabled: true,
      researchFailed: false,
      totalSourcesCount: sources.length,
    }
  );

  const now = new Date().toISOString();
  const initialContrib: ConceptContribution = {
    id: `contrib-${crypto.randomBytes(4).toString('hex')}`,
    actor: 'ai',
    mode: 'ai-led',
    action: 'initial-generation',
    summary: `Generated via ${TECHNIQUE_METADATA[resolvedCondition]?.shortLabel || resolvedCondition} (${tier} tier)`,
    timestamp: now,
  };

  return {
    id: `concept-${crypto.randomBytes(4).toString('hex')}`,
    isHypothetical: true,
    sourceOrigin: 'ai-generated',
    ideationMode: 'ai-led',
    partnerBrand: partnerBrandName,
    conceptName: asNonEmptyString(item.conceptName, 'Untitled Concept'),
    collaborationType: colType,
    riskTier: tier,
    description: asNonEmptyString(item.description),
    businessObjectiveAddressed: asNonEmptyString(item.businessObjectiveAddressed),
    consumerProblemOrOpportunity: asNonEmptyString(item.consumerProblemOrOpportunity),
    primaryBrandContribution: asNonEmptyString(item.primaryBrandContribution),
    partnerBrandContribution: asNonEmptyString(item.partnerBrandContribution),
    techniqueUsed: tech,
    generationCondition: resolvedCondition,
    ...(contributingTechniques ? { contributingTechniques } : {}),
    techniqueAttributionStatus: tech === 'unverified' ? 'unverified' : 'verified',
    creativeMechanismTag: asNonEmptyString(item.creativeMechanismTag) || undefined,
    techniqueInfluenceDetail: asNonEmptyString(item.techniqueInfluenceDetail) || undefined,
    partnerReplacementCheck: parsePartnerReplacementCheck(item.partnerReplacementCheck),
    briefAlignmentCheck: parseBriefAlignmentCheck(item.briefAlignmentCheck),
    creativeConnectionExplanation: asNonEmptyString(item.creativeConnectionExplanation),
    potentialStrategicValue: asNonEmptyString(item.potentialStrategicValue),
    additionalResourcesRequired:
      asNonEmptyString(item.additionalResourcesRequired) || undefined,
    preliminaryRisksAndAssumptions: asStringArray(item.preliminaryRisksAndAssumptions),
    comparableExistingCollaborations: comparables,
    originalityAssessment,
    sources: conceptSources,
    contributions: [initialContrib],
    versionNumber: 1,
    createdAt: now,
  };
}

export function buildPartnerConstraintDirective(params: {
  primaryBrand: string;
  preferredPartner: string;
  mode: ResolvedPartnerMode;
  count: number;
  regenerateTier?: RiskTier;
}): string {
  const { primaryBrand, preferredPartner, mode, count, regenerateTier } = params;
  if (mode === 'autonomous' || !preferredPartner) {
    return '';
  }

  if (mode === 'preferred-only') {
    const scopeLine = regenerateTier
      ? `Generate 1 concept for the "${regenerateTier}" tier strictly between "${primaryBrand}" and "${preferredPartner}".`
      : count === 6
        ? `Generate all 6 concepts (2 Safe, 2 Balanced, 2 Bold) strictly between "${primaryBrand}" and "${preferredPartner}".`
        : `Generate all ${count} concepts strictly between "${primaryBrand}" and "${preferredPartner}".`;

    return `MANDATORY PARTNER CONSTRAINT (PREFERRED PARTNER ONLY):
- ${scopeLine}
- EVERY single concept MUST set "partnerBrand" strictly to "${preferredPartner}". Do NOT substitute, replace, or introduce any unrelated partner brand.
- Achieve genuine creative diversity across the concepts by varying collaboration formats (product, service, experience, campaign), consumer rituals, channels, business mechanics, and structured creativity mechanisms rather than changing partners.
- If "${preferredPartner}" presents significant brand, audience, or operational compatibility concerns with "${primaryBrand}", DO NOT replace "${preferredPartner}". Instead disclose those compatibility concerns candidly in "briefAlignmentCheck", "partnerReplacementCheck", and "preliminaryRisksAndAssumptions".`;
  }

  const priorityLine =
    regenerateTier || count < 2
      ? `Prioritize "${preferredPartner}" if strategically compelling, or propose a strategically relevant alternative partner.`
      : count >= 4
        ? `Include at least 2 distinct concepts featuring "${preferredPartner}" (varying format/tier) while exploring strategically relevant alternative partner brands for the remaining concepts.`
        : `Include at least 1 concept featuring "${preferredPartner}" while allowing strategically relevant alternative partner brands for the remaining concepts.`;

  return `PARTNER PREFERENCE (EXPLORE ALTERNATIVES):
- Prioritize the user's preferred partner "${preferredPartner}".
- ${priorityLine}
- Do not ignore "${preferredPartner}"; if there are compatibility tensions with "${preferredPartner}", surface them transparently in the concepts that feature "${preferredPartner}".`;
}

export function canonicalizeMatchedPartnerBrands(
  concepts: CollaborationConcept[],
  preferredPartner: string
): CollaborationConcept[] {
  if (!preferredPartner.trim()) return concepts;
  return concepts.map((c) =>
    doesPartnerMatchPreferred(c.partnerBrand, preferredPartner)
      ? { ...c, partnerBrand: preferredPartner.trim() }
      : c
  );
}

// 3 & 4. Technique Selection + Collaboration Portfolio Generation (supports Adaptive, Single Technique, Baseline, and Individual Regeneration)
export async function generateCollaborationPortfolio(params: {
  brief: BusinessBrief;
  brandProfile: BrandIntelligenceProfile | null;
  techniques: CreativityTechniqueId[];
  suggestedPartner?: string;
  partnerPreferenceMode?: PartnerPreferenceMode;
  count?: number;
  regenerateTier?: RiskTier;
  excludePartners?: string[];
  groundedResearch?: boolean;
  sessionId?: string;
  briefId?: string;
}): Promise<{
  concepts: CollaborationConcept[];
  techniqueRationale: string;
  recommendedTechniques: CreativityTechniqueId[];
  modelUsed: string;
  promptVersion: string;
  rubricVersion: string;
  sources: GroundedSource[];
  researchFailed: boolean;
  researchDisclosure?: string;
  rawOutputSnapshot: string;
  sessionId?: string;
  briefId: string;
  primaryBrand: string;
}> {
  const {
    brief,
    brandProfile: rawBrandProfile,
    techniques,
    suggestedPartner = '',
    partnerPreferenceMode,
    count = 6,
    regenerateTier,
    excludePartners = [],
    groundedResearch = true,
    sessionId,
    briefId,
  } = params;

  const resolvedBriefId = briefId || computeBriefFingerprint(brief);
  const { profile: brandProfile, rejectedBrand } = sanitizeBrandProfileForBrief(
    rawBrandProfile,
    brief
  );
  const disallowedBrands = rejectedBrand ? [rejectedBrand] : [];

  const partnerResolution = resolveIdeationPartnerConstraint({
    brief,
    suggestedPartner,
    partnerPreferenceMode,
  });
  const targetPartner = partnerResolution.preferredPartner;
  const partnerMode = partnerResolution.mode;

  const effectiveExcludePartners = filterExcludePartnersForConstraint(
    excludePartners,
    targetPartner,
    partnerMode
  );

  const isBaseline = techniques.includes('baseline-direct');
  const isAdaptive =
    !isBaseline &&
    (techniques.length === 0 ||
      techniques.includes('adaptive-combined') ||
      techniques.length > 1);

  let researchText = '';
  let sources: GroundedSource[] = [];
  let claimSupports: Array<{ claimText: string; sourceIds: string[] }> = [];
  let researchFailed = false;
  let researchDisclosure: string | undefined;

  if (groundedResearch) {
    try {
      const precedentPrompt =
        partnerMode === 'preferred-only' && targetPartner
          ? `Search the live web for factual brand intelligence, capabilities, existing collaborations, and partnership compatibility signals specifically for "${brief.primaryBrand}" and "${targetPartner}" aligned with the objective: ${brief.businessObjective}.
Retrieve verifiable information on:
1. Documented existing collaborations involving "${brief.primaryBrand}" or "${targetPartner}" (especially any prior work between them, so we avoid duplicating existing activations).
2. Verifiable products, services, retail/digital channels, and distinctive organizational capabilities of "${targetPartner}" that could pair with "${brief.primaryBrand}".
3. Potential brand, audience, pricing, or operational compatibility tensions between "${brief.primaryBrand}" and "${targetPartner}"${brief.brandValuesAndConstraints ? ` respecting: ${brief.brandValuesAndConstraints}` : ''}.`
          : `Search the live web for real-world brand collaborations, strategic partnerships, and complementary brand candidates for "${brief.primaryBrand}"${
              targetPartner ? ` and "${targetPartner}"` : ''
            } aligned with the objective: ${brief.businessObjective}.
Retrieve verifiable information on:
1. Documented existing collaborations involving "${brief.primaryBrand}"${targetPartner ? ` or "${targetPartner}"` : ''} (so we avoid duplicating existing activations).
2. Real complementary partner brands in adjacent or cultural/design/sustainability/experience categories${brief.brandValuesAndConstraints ? ` respecting: ${brief.brandValuesAndConstraints}` : ''}.
3. Notable cross-industry brand collaboration precedents serving similar audiences.`;

      const fallbackQueries =
        partnerMode === 'preferred-only' && targetPartner
          ? [
              `"${brief.primaryBrand}" "${targetPartner}" collaboration OR partnership`,
              `"${targetPartner}" brand products capabilities collaborations`,
              `"${brief.primaryBrand}" brand collaborations partnerships`,
            ]
          : [
              `"${brief.primaryBrand}" brand collaborations partnerships`,
              targetPartner
                ? `"${targetPartner}" brand collaborations products partnerships`
                : `"${brief.primaryBrand}" strategic brand partnerships case studies`,
              `${brief.primaryBrand} luxury design retail cultural collaboration precedent`,
            ];

      const res = await runGroundedResearch(
        precedentPrompt,
        SYSTEM_PROMPTS.ideaResearchGrounded,
        'collaboration precedent research',
        {
          fallbackQueries,
          researchedBrands: [brief.primaryBrand, targetPartner].filter(Boolean),
        }
      );
      researchText = res.researchText;
      sources = res.sources;
      claimSupports = res.claimSupports;
      researchFailed = res.researchFailed;
      researchDisclosure = res.disclosure;
    } catch (err) {
      if (
        err instanceof ApiWorkflowError &&
        [
          'MISSING_API_KEY',
          'INVALID_API_KEY',
          'BILLING_ERROR',
          'RATE_LIMITED',
          'QUOTA_EXCEEDED',
          'MODEL_UNAVAILABLE',
        ].includes(err.payload.code)
      ) {
        throw err;
      }
      researchFailed = true;
      researchDisclosure =
        'Precedent web search unavailable; evaluate originality and brand facts cautiously.';
      researchText = researchDisclosure;
    }
  }

  const partnerConstraint = buildPartnerConstraintDirective({
    primaryBrand: brief.primaryBrand,
    preferredPartner: targetPartner,
    mode: partnerMode,
    count,
    regenerateTier,
  });

  const exclusionInstruction =
    partnerMode === 'preferred-only'
      ? ''
      : effectiveExcludePartners.length > 0
        ? `AVOID REPEATING THESE ALREADY GENERATED/REJECTED ALTERNATIVE PARTNERS: ${effectiveExcludePartners.join(', ')}.`
        : '';

  const tierInstruction = regenerateTier
    ? `Generate exactly 1 distinct concept specifically for the "${regenerateTier}" risk tier.`
    : count === 6
      ? `Generate exactly 6 distinct concepts: 2 "Safe", 2 "Balanced", and 2 "Bold".`
      : `Generate exactly ${count} distinct concepts balanced across Safe, Balanced, and Bold tiers.`;

  const systemInstruction = isBaseline
    ? SYSTEM_PROMPTS.baselineDirectGeneration
    : isAdaptive
      ? SYSTEM_PROMPTS.ideaGenerationAdaptive
      : SYSTEM_PROMPTS.ideaGenerationSingleTechnique;

  const techniqueDirective = isBaseline
    ? 'Use ordinary direct brainstorming (techniqueUsed = "baseline-direct").'
    : isAdaptive
      ? `Use the CollabForge Adaptive Engine selecting among forced-association, conceptual-blending, analogical-thinking, and assumption-reversal${
          techniques.length > 0 && !techniques.includes('adaptive-combined')
            ? ` (prioritizing: ${techniques.join(', ')})`
            : ''
        }. Explain why these techniques suit the brief in techniqueRationale.`
      : `Apply strictly the "${techniques[0]}" (${TECHNIQUE_METADATA[techniques[0]]?.label}) methodology to every concept.`;

  const basePrompt = `${formatBriefForPrompt(brief, { sessionId, briefId: resolvedBriefId })}

${formatProfileForPrompt(brandProfile)}

PRIMARY BRAND INTEGRITY REQUIREMENT:
- Every collaboration concept MUST be authored strictly for primary brand "${brief.primaryBrand}" (its actual products, capabilities, audiences, and brand heritage). Never carry over products, positioning, or assumptions from any unrelated brand.

${partnerConstraint}
${exclusionInstruction}
${techniqueDirective}
${tierInstruction}

${
  groundedResearch
    ? wrapUntrustedResearch(researchText, sources, claimSupports)
    : 'No external web search performed in this experimental baseline condition.'
}`;

  const schema = {
    type: Type.OBJECT,
    properties: {
      techniqueRationale: { type: Type.STRING },
      recommendedTechniques: {
        type: Type.ARRAY,
        items: {
          type: Type.STRING,
          enum: [
            'forced-association',
            'conceptual-blending',
            'analogical-thinking',
            'assumption-reversal',
          ],
        },
      },
      concepts: {
        type: Type.ARRAY,
        items: CONCEPT_ITEM_SCHEMA,
      },
    },
    required: ['techniqueRationale', 'concepts'],
  };

  const runPortfolioCall = async (extraCorrection = '') =>
    runStructuredJson<{
      concepts: CollaborationConcept[];
      techniqueRationale: string;
      recommendedTechniques: CreativityTechniqueId[];
    }>(
      extraCorrection
        ? `${basePrompt}\n\nSTRICT PARTNER CONSTRAINT CORRECTION REQUIRED: ${extraCorrection}`
        : basePrompt,
      systemInstruction,
      schema,
      (raw) => {
        const obj = raw as Record<string, unknown>;
        if (!Array.isArray(obj.concepts) || obj.concepts.length === 0) {
          throw new Error('Model returned no collaboration concepts.');
        }
        const forcedTech = isBaseline
          ? 'baseline-direct'
          : !isAdaptive && techniques.length === 1
            ? techniques[0]
            : undefined;
        const condition: CreativityTechniqueId = isBaseline
          ? 'baseline-direct'
          : isAdaptive
            ? 'adaptive-combined'
            : techniques[0] || 'adaptive-combined';
        const stampedConcepts = canonicalizeMatchedPartnerBrands(
          obj.concepts
            .slice(0, regenerateTier ? 1 : count)
            .map((c) =>
              stampConceptContext(
                parseConceptItem(
                  c,
                  sources,
                  forcedTech,
                  regenerateTier,
                  {
                    groundedResearchEnabled: groundedResearch,
                    researchFailed,
                    totalSourcesCount: sources.length,
                  },
                  condition
                ),
                {
                  brief,
                  sessionId: sessionId || '',
                  briefId: resolvedBriefId,
                  forceOverwrite: true,
                }
              )
            ),
          targetPartner
        );

        const recTechs = asStringArray(obj.recommendedTechniques).filter(
          (t): t is CreativityTechniqueId =>
            t === 'forced-association' ||
            t === 'conceptual-blending' ||
            t === 'analogical-thinking' ||
            t === 'assumption-reversal'
        );

        return {
          concepts: stampedConcepts,
          techniqueRationale: asNonEmptyString(
            obj.techniqueRationale,
            'Techniques matched to strategic objective and risk posture.'
          ),
          recommendedTechniques: recTechs,
        };
      },
      'collaboration concept generation',
      ThinkingLevel.MEDIUM
    );

  let { data, modelUsed } = await runPortfolioCall();

  // Programmatically validate generated partner identities AND primary-brand consistency
  let partnerCheck = validatePortfolioPartnerConstraint({
    concepts: data.concepts,
    preferredPartner: targetPartner,
    mode: partnerMode,
    isSingleReplacement: Boolean(regenerateTier),
  });
  let brandCheck = validatePortfolioBrandConsistency({
    concepts: data.concepts,
    expectedPrimaryBrand: brief.primaryBrand,
    disallowedBrands,
  });

  if (!partnerCheck.valid || !brandCheck.valid) {
    const directives: string[] = [];
    if (!partnerCheck.valid) {
      directives.push(
        partnerMode === 'preferred-only'
          ? `Your previous output violated the mandatory Preferred Partner Only constraint by returning unrelated partner(s): ${partnerCheck.offendingPartners.join(', ')}. Every single concept MUST set partnerBrand strictly to "${targetPartner}" (2 Safe, 2 Balanced, 2 Bold when generating 6), achieving diversity through varied products, services, experiences, campaigns, and creative mechanisms. Disclose any strategic compatibility concerns with "${targetPartner}" instead of replacing the partner.`
          : `Your previous output omitted the user's preferred partner "${targetPartner}" completely. Under Explore Alternatives mode, include at least 2 concepts featuring "${targetPartner}" alongside relevant alternative partners.`
      );
    }
    if (!brandCheck.valid) {
      directives.push(
        `Your previous output contained primary-brand contamination (${brandCheck.issues.join(' ')}). Regenerate ALL concepts authentically for primary brand "${brief.primaryBrand}" ONLY, grounded in "${brief.primaryBrand}" products, capabilities, and positioning.`
      );
    }

    const retry = await runPortfolioCall(directives.join(' '));
    data = retry.data;
    modelUsed = retry.modelUsed;
    partnerCheck = validatePortfolioPartnerConstraint({
      concepts: data.concepts,
      preferredPartner: targetPartner,
      mode: partnerMode,
      isSingleReplacement: Boolean(regenerateTier),
    });
    brandCheck = validatePortfolioBrandConsistency({
      concepts: data.concepts,
      expectedPrimaryBrand: brief.primaryBrand,
      disallowedBrands,
    });

    if (!partnerCheck.valid) {
      throw new ApiWorkflowError(
        422,
        'MALFORMED_AI_OUTPUT',
        partnerCheck.reason ||
          `Generated concepts violated the selected partner constraint for "${targetPartner}". Please retry.`,
        true
      );
    }
    if (!brandCheck.valid) {
      throw new ApiWorkflowError(
        422,
        'MALFORMED_AI_OUTPUT',
        `Generated concepts failed primary-brand consistency validation for "${brief.primaryBrand}": ${brandCheck.issues[0] || 'brand mismatch'}. Please retry.`,
        true
      );
    }
  }

  console.info(
    `[CollabForgeAI Grounding] portfolio-concepts-generated ${JSON.stringify({
      primaryBrand: brief.primaryBrand,
      sessionId: sessionId || null,
      briefId: resolvedBriefId,
      conceptsCount: data.concepts.length,
      conceptsWithSourcesCount: data.concepts.filter((c) => c.sources.length > 0).length,
      portfolioSourcesCount: sources.length,
      partnerMode,
      preferredPartner: targetPartner || null,
      researchFailed,
    })}`
  );

  const rawOutputSnapshot = JSON.stringify({
    primaryBrand: brief.primaryBrand,
    sessionId: sessionId || null,
    briefId: resolvedBriefId,
    techniqueRationale: data.techniqueRationale,
    recommendedTechniques: data.recommendedTechniques,
    partnerMode,
    preferredPartner: targetPartner || null,
    concepts: data.concepts.map((c) => ({
      primaryBrand: c.primaryBrand,
      conceptName: c.conceptName,
      partnerBrand: c.partnerBrand,
      riskTier: c.riskTier,
      collaborationType: c.collaborationType,
      description: c.description,
      originalityAssessment: c.originalityAssessment,
    })),
  });

  return {
    ...data,
    modelUsed,
    promptVersion: isBaseline
      ? PROMPT_VERSIONS.baselineGeneration
      : PROMPT_VERSIONS.ideaGeneration,
    rubricVersion: RUBRIC_VERSION,
    sources,
    researchFailed,
    researchDisclosure,
    rawOutputSnapshot,
    sessionId,
    briefId: resolvedBriefId,
    primaryBrand: brief.primaryBrand,
  };
}

// 4B. Collaborative Ideation (Step 1: Targeted Follow-Up Questions)
export async function generateCollaborativeQuestions(params: {
  brief: BusinessBrief;
  brandProfile: BrandIntelligenceProfile | null;
  draft: CollaborativeDraftInput;
  sessionId?: string;
  briefId?: string;
}): Promise<{ questions: DiscoveryQuestion[]; modelUsed: string; promptVersion: string }> {
  const { brief, brandProfile: rawBrandProfile, draft, sessionId, briefId } = params;
  const { profile: brandProfile } = sanitizeBrandProfileForBrief(rawBrandProfile, brief);
  const initialDirection = asNonEmptyString(draft.initialDirection);
  const partnerBrand =
    asNonEmptyString(draft.partnerBrand) || getActivePreferredPartner(brief);
  const conceptName = asNonEmptyString(draft.conceptName);

  if (!initialDirection && !partnerBrand && !conceptName) {
    throw new ApiWorkflowError(
      400,
      'VALIDATION_ERROR',
      'Provide an initial creative direction, preferred partner, or working title before generating collaborative follow-up questions.',
      false
    );
  }

  const schema = {
    type: Type.OBJECT,
    properties: {
      questions: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            question: { type: Type.STRING },
            rationale: { type: Type.STRING },
            targetField: { type: Type.STRING },
          },
          required: ['question', 'rationale', 'targetField'],
        },
      },
    },
    required: ['questions'],
  };

  const draftBlock = `HUMAN CREATOR PARTIAL DRAFT:
- Preferred Partner: ${partnerBrand || 'Open / not yet selected'}
- Working Concept Name: ${conceptName || 'Working title not yet defined'}
- Desired Type: ${draft.collaborationType || 'open'} | Risk Tier: ${draft.riskTier || 'Balanced'}
- Initial Creative Direction: ${initialDirection || 'None provided beyond partner/title'}
- Draft Target Audience: ${asNonEmptyString(draft.targetAudience, 'Inherits brief / unspecified')}
- Additional Strategist Notes: ${asNonEmptyString(draft.additionalNotes, 'None')}`;

  const { data, modelUsed } = await runStructuredJson<DiscoveryQuestion[]>(
    `${formatBriefForPrompt(brief, { sessionId, briefId })}

${formatProfileForPrompt(brandProfile)}

${draftBlock}

${formatUserEvidenceForPrompt(brandProfile, undefined, draft.userEvidence)}

Generate 2 to 4 sharp, non-redundant follow-up questions to co-develop this concept cleanly without repeating anything already specified above.`,
    SYSTEM_PROMPTS.collaborativeQuestions,
    schema,
    (raw) => {
      const obj = raw as { questions?: unknown[] };
      if (!Array.isArray(obj.questions)) {
        throw new Error('Missing questions array');
      }
      return obj.questions
        .slice(0, 4)
        .map((q, idx) => {
          const item = q as Record<string, unknown>;
          return {
            id: `cq-${idx + 1}-${crypto.randomBytes(3).toString('hex')}`,
            question: asNonEmptyString(item.question),
            rationale: asNonEmptyString(item.rationale),
            targetField: asNonEmptyString(item.targetField, 'co-creation'),
            answer: '',
            markedUnknown: false,
          };
        })
        .filter((q) => q.question.length > 0);
    },
    'collaborative follow-up questioning',
    ThinkingLevel.LOW
  );

  return {
    questions: data,
    modelUsed,
    promptVersion: PROMPT_VERSIONS.collaborativeQuestions,
  };
}

// 4C. Collaborative Ideation (Step 2: Expand, Challenge & Preserve Creative Intent)
export async function expandCollaborativeConcept(params: {
  brief: BusinessBrief;
  brandProfile: BrandIntelligenceProfile | null;
  draft: CollaborativeDraftInput;
  followUpAnswers: DiscoveryQuestion[];
  sessionId?: string;
  briefId?: string;
}): Promise<{
  concept: CollaborationConcept;
  creativeIntentPreservationNote: string;
  challenges: string[];
  modelUsed: string;
  promptVersion: string;
  sources: GroundedSource[];
  researchFailed: boolean;
  researchDisclosure?: string;
}> {
  const {
    brief,
    brandProfile: rawBrandProfile,
    draft,
    followUpAnswers,
    sessionId,
    briefId,
  } = params;
  const resolvedBriefId = briefId || computeBriefFingerprint(brief);
  const { profile: brandProfile, rejectedBrand } = sanitizeBrandProfileForBrief(
    rawBrandProfile,
    brief
  );
  const disallowedBrands = rejectedBrand ? [rejectedBrand] : [];
  const initialDirection = asNonEmptyString(draft.initialDirection);
  const partnerBrand =
    asNonEmptyString(draft.partnerBrand) || getActivePreferredPartner(brief);
  const conceptName = asNonEmptyString(draft.conceptName);

  if (!initialDirection && !partnerBrand && !conceptName) {
    throw new ApiWorkflowError(
      400,
      'VALIDATION_ERROR',
      'Provide an initial creative direction, preferred partner, or working title before co-developing the concept.',
      false
    );
  }

  let researchText = '';
  let sources: GroundedSource[] = [];
  let claimSupports: Array<{ claimText: string; sourceIds: string[] }> = [];
  let researchFailed = false;
  let researchDisclosure: string | undefined;

  try {
    const searchSubject = partnerBrand
      ? `"${brief.primaryBrand}" and "${partnerBrand}"`
      : `"${brief.primaryBrand}" brand collaborations matching: ${initialDirection.slice(0, 120)}`;
    const fallbackQueries = [
      partnerBrand
        ? `"${partnerBrand}" brand products positioning collaborations`
        : `"${brief.primaryBrand}" brand collaborations partnerships`,
      `"${brief.primaryBrand}" "${partnerBrand || brief.businessObjective.slice(0, 60)}"`,
    ];
    const res = await runGroundedResearch(
      `Search the live web for real-world brand capabilities, audience fit, and existing collaboration precedents for ${searchSubject}. Verify whether similar collaborations already exist.`,
      SYSTEM_PROMPTS.ideaResearchGrounded,
      'collaborative ideation research',
      {
        fallbackQueries,
        researchedBrands: [brief.primaryBrand, partnerBrand].filter(Boolean),
      }
    );
    researchText = res.researchText;
    sources = res.sources;
    claimSupports = res.claimSupports;
    researchFailed = res.researchFailed;
    researchDisclosure = res.disclosure;
  } catch (err) {
    if (
      err instanceof ApiWorkflowError &&
      [
        'MISSING_API_KEY',
        'INVALID_API_KEY',
        'BILLING_ERROR',
        'RATE_LIMITED',
        'QUOTA_EXCEEDED',
        'MODEL_UNAVAILABLE',
      ].includes(err.payload.code)
    ) {
      throw err;
    }
    researchFailed = true;
    researchDisclosure =
      'Web precedent lookup unavailable; flag precedent assumptions explicitly.';
    researchText = researchDisclosure;
  }

  const qaBlock =
    followUpAnswers.length > 0
      ? followUpAnswers
          .map(
            (q) =>
              `- Q: ${q.question}\n  A: ${q.markedUnknown ? 'Marked Unknown by strategist' : q.answer || 'Skipped / not answered'}`
          )
          .join('\n')
      : 'No follow-up answers supplied.';

  const schema = {
    type: Type.OBJECT,
    properties: {
      concept: CONCEPT_ITEM_SCHEMA,
      creativeIntentPreservationNote: { type: Type.STRING },
      challenges: { type: Type.ARRAY, items: { type: Type.STRING } },
    },
    required: ['concept', 'creativeIntentPreservationNote', 'challenges'],
  };

  const prompt = `${formatBriefForPrompt(brief)}

${formatProfileForPrompt(brandProfile)}

HUMAN CREATOR PARTIAL DRAFT (PROTECT CORE CREATIVE INTENT):
- Preferred Partner (keep if named): ${partnerBrand || 'Select a strong complementary partner'}
- Working Name: ${conceptName || 'Refine into an evocative collaboration name'}
- Desired Collaboration Type: ${draft.collaborationType || 'open'}
- Desired Risk Tier: ${draft.riskTier || 'Balanced'}
- Initial Creative Direction: ${initialDirection || 'Partner/concept seed'}
- Target Audience Focus: ${asNonEmptyString(draft.targetAudience, 'Inherit from brief')}
- Additional Strategist Notes: ${asNonEmptyString(draft.additionalNotes, 'None')}

FOLLOW-UP INQUIRY RESPONSES:
${qaBlock}

${formatUserEvidenceForPrompt(brandProfile, undefined, draft.userEvidence)}

${wrapUntrustedResearch(researchText, sources, claimSupports)}

Expand and operationally sharpen this collaboration concept while preserving the strategist's original creative intent. Surface 2 to 4 constructive strategic challenges in "challenges", and explain how creative intent was honored in "creativeIntentPreservationNote".`;

  const { data, modelUsed } = await runStructuredJson<{
    concept: CollaborationConcept;
    creativeIntentPreservationNote: string;
    challenges: string[];
  }>(
    prompt,
    SYSTEM_PROMPTS.collaborativeExpansion,
    schema,
    (raw) => {
      const obj = raw as Record<string, unknown>;
      const parsed = parseConceptItem(
        obj.concept,
        sources,
        'collaborative-co-creation',
        draft.riskTier,
        {
          groundedResearchEnabled: true,
          researchFailed,
          totalSourcesCount: sources.length,
        }
      );
      if (partnerBrand) {
        if (!doesPartnerMatchPreferred(parsed.partnerBrand, partnerBrand)) {
          throw new Error(
            `Collaborative expansion replaced the requested partner "${partnerBrand}" with "${parsed.partnerBrand}". Keep "${partnerBrand}" strictly and disclose any compatibility tensions in challenges.`
          );
        }
        parsed.partnerBrand = partnerBrand;
      }
      if (
        draft.collaborationType &&
        draft.collaborationType !== 'open'
      ) {
        parsed.collaborationType = draft.collaborationType;
      }
      const note = asNonEmptyString(
        obj.creativeIntentPreservationNote,
        'Preserved the strategist’s original creative direction and partner intent while detailing reciprocal mechanics.'
      );
      const challenges = asStringArray(obj.challenges);
      const now = new Date().toISOString();

      parsed.sourceOrigin = 'collaborative';
      parsed.ideationMode = 'collaborative';
      parsed.techniqueUsed = 'collaborative-co-creation';
      parsed.targetAudience = asNonEmptyString(draft.targetAudience) || undefined;
      parsed.additionalInformation = asNonEmptyString(draft.additionalNotes) || undefined;
      parsed.userEvidence = draft.userEvidence ? [...draft.userEvidence] : [];
      parsed.creativeIntentOriginal = initialDirection || `${partnerBrand}: ${conceptName}`;
      parsed.creativeIntentPreservationNote = note;
      parsed.collaborativeChallenges = challenges;
      parsed.contributions = [
        {
          id: `contrib-h-${crypto.randomBytes(3).toString('hex')}`,
          actor: 'human',
          mode: 'collaborative',
          action: 'creative-seed',
          summary: `Supplied initial direction${partnerBrand ? ` with ${partnerBrand}` : ''}${followUpAnswers.some((q) => q.answer.trim()) ? ' and answered collaborative follow-ups' : ''}.`,
          timestamp: now,
        },
        {
          id: `contrib-ai-${crypto.randomBytes(3).toString('hex')}`,
          actor: 'ai',
          mode: 'collaborative',
          action: 'collaborative-expansion',
          summary: 'Expanded reciprocal mechanics, precedents, and strategic challenges while preserving creative intent.',
          timestamp: now,
        },
      ];

      const stamped = stampConceptContext(parsed, {
        brief,
        sessionId: sessionId || '',
        briefId: resolvedBriefId,
        forceOverwrite: true,
      });

      const consistency = validatePortfolioBrandConsistency({
        concepts: [stamped],
        expectedPrimaryBrand: brief.primaryBrand,
        disallowedBrands,
      });
      if (!consistency.valid) {
        throw new Error(
          consistency.issues[0] ||
            `Expanded concept failed primary-brand consistency check for "${brief.primaryBrand}".`
        );
      }

      return {
        concept: stamped,
        creativeIntentPreservationNote: note,
        challenges,
      };
    },
    'collaborative concept expansion',
    ThinkingLevel.MEDIUM
  );

  console.info(
    `[CollabForgeAI Grounding] collaborative-expansion-sources ${JSON.stringify({
      conceptSourcesCount: data.concept.sources.length,
      portfolioSourcesCount: sources.length,
      researchFailed,
    })}`
  );

  return {
    ...data,
    modelUsed,
    promptVersion: PROMPT_VERSIONS.collaborativeExpansion,
    sources,
    researchFailed,
    researchDisclosure,
  };
}

const EVIDENCE_QUALITY_ENUM = ['Strong', 'Moderate', 'Weak', 'Insufficient'] as const;

const EVIDENCE_QUALITY_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    sourceAuthority: { type: Type.STRING, enum: [...EVIDENCE_QUALITY_ENUM] },
    relevance: { type: Type.STRING, enum: [...EVIDENCE_QUALITY_ENUM] },
    independenceAndBias: { type: Type.STRING, enum: [...EVIDENCE_QUALITY_ENUM] },
    recency: { type: Type.STRING, enum: [...EVIDENCE_QUALITY_ENUM] },
    corroboration: { type: Type.STRING, enum: [...EVIDENCE_QUALITY_ENUM] },
    directness: { type: Type.STRING, enum: [...EVIDENCE_QUALITY_ENUM] },
    overallStrength: { type: Type.STRING, enum: [...EVIDENCE_QUALITY_ENUM] },
    summary: { type: Type.STRING },
  },
  required: [
    'sourceAuthority',
    'relevance',
    'independenceAndBias',
    'recency',
    'corroboration',
    'directness',
    'overallStrength',
    'summary',
  ],
};

function parseQualityRating(val: unknown, fallback: EvidenceQualityRating): EvidenceQualityRating {
  if (val === 'Strong' || val === 'Moderate' || val === 'Weak' || val === 'Insufficient') {
    return val;
  }
  return fallback;
}

const STRENGTH_ORDER: Record<EvidenceQualityRating, number> = {
  Insufficient: 0,
  Weak: 1,
  Moderate: 2,
  Strong: 3,
};

function minStrength(a: EvidenceQualityRating, b: EvidenceQualityRating): EvidenceQualityRating {
  return STRENGTH_ORDER[a] <= STRENGTH_ORDER[b] ? a : b;
}

export function parseEvidenceQuality(
  raw: unknown,
  evClass: EvidenceClassification,
  validSourceIds: string[],
  sources: GroundedSource[],
  userEvidenceCount: number
): ClaimEvidenceQuality {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const citedSources = sources.filter((s) => validSourceIds.includes(s.id));
  const defaultBaseline: EvidenceQualityRating =
    citedSources.length >= 2
      ? 'Moderate'
      : citedSources.length === 1
        ? 'Moderate'
        : userEvidenceCount > 0 || evClass === 'Inferred'
          ? 'Weak'
          : 'Insufficient';

  const lowAuthorityOnly =
    citedSources.length > 0 &&
    citedSources.every(
      (s) =>
        s.sourceCategory === 'Forums and social media' ||
        s.sourceCategory === 'Commercial and affiliate publications' ||
        s.sourceCategory === 'Collaborative reference sources' ||
        s.sourceCategory === 'Unclassified sources'
    );

  let sourceAuthority = parseQualityRating(
    obj.sourceAuthority,
    citedSources.length === 0 ? 'Insufficient' : lowAuthorityOnly ? 'Weak' : defaultBaseline
  );
  if (citedSources.length === 0 && sourceAuthority === 'Strong') {
    sourceAuthority = userEvidenceCount > 0 ? 'Weak' : 'Insufficient';
  }
  if (lowAuthorityOnly && sourceAuthority === 'Strong' && userEvidenceCount === 0) {
    sourceAuthority = 'Weak';
  }

  const relevance = parseQualityRating(obj.relevance, defaultBaseline);
  let independenceAndBias = parseQualityRating(
    obj.independenceAndBias,
    citedSources.length > 0 ? 'Moderate' : 'Weak'
  );
  if (citedSources.length === 0 && userEvidenceCount > 0 && independenceAndBias === 'Strong') {
    independenceAndBias = 'Weak';
  }
  const recency = parseQualityRating(obj.recency, citedSources.length > 0 ? 'Moderate' : 'Weak');
  let corroboration = parseQualityRating(
    obj.corroboration,
    citedSources.length >= 2 ? 'Strong' : citedSources.length === 1 ? 'Moderate' : 'Insufficient'
  );
  if (citedSources.length === 0) {
    corroboration = minStrength(corroboration, 'Weak');
  } else if (citedSources.length === 1 && corroboration === 'Strong') {
    corroboration = 'Moderate';
  }

  const directness = parseQualityRating(obj.directness, defaultBaseline);

  let overallStrength = parseQualityRating(obj.overallStrength, defaultBaseline);
  if (evClass === 'Assumed' || evClass === 'Unknown') {
    overallStrength = minStrength(overallStrength, citedSources.length > 0 ? 'Moderate' : 'Weak');
  }
  if (citedSources.length === 0 && userEvidenceCount === 0) {
    overallStrength = minStrength(overallStrength, 'Weak');
  }
  if (lowAuthorityOnly && citedSources.length === 1 && userEvidenceCount === 0) {
    overallStrength = minStrength(overallStrength, 'Weak');
  }

  const summary = asNonEmptyString(
    obj.summary,
    citedSources.length > 0
      ? `Supported by ${citedSources.length} retrieved source(s); overall evidence strength rated ${overallStrength}.`
      : userEvidenceCount > 0
        ? `Relies on uncorroborated user-provided insight without independent web citations; strength rated ${overallStrength}.`
        : 'Lacks external web citations or direct empirical validation.'
  );

  return {
    sourceAuthority,
    relevance,
    independenceAndBias,
    recency,
    corroboration,
    directness,
    overallStrength,
    summary,
  };
}

export function enforceEvidenceQualityGuardrails(params: {
  criteria: CriterionAssessment[];
  sources: GroundedSource[];
  combinedUserEvidenceCount: number;
  confidence: ConceptEvaluation['confidence'];
}): {
  criteria: CriterionAssessment[];
  confidence: ConceptEvaluation['confidence'];
  cappedSubcriteriaIds: string[];
} {
  const cappedSubcriteriaIds: string[] = [];
  let ratedCount = 0;
  let weakOrInsufficientRatedCount = 0;

  const updatedCriteria: CriterionAssessment[] = params.criteria.map((crit) => {
    const rubricCrit = EVALUATION_RUBRIC.find((r) => r.id === crit.criterionId);
    const updatedSubs: SubcriterionAssessment[] = crit.subcriteria.map((sub) => {
      if (sub.rating === null) {
        return sub;
      }
      ratedCount += 1;

      const eq = sub.evidenceQuality;
      const isWeakQuality =
        eq?.overallStrength === 'Weak' || eq?.overallStrength === 'Insufficient';
      const isUncorroboratedAssumed =
        (sub.evidenceClassification === 'Assumed' || sub.evidenceClassification === 'Unknown') &&
        sub.sourceIds.length === 0 &&
        params.combinedUserEvidenceCount === 0;

      if (isWeakQuality || isUncorroboratedAssumed) {
        weakOrInsufficientRatedCount += 1;
      }

      if ((isWeakQuality || isUncorroboratedAssumed) && sub.rating >= 3) {
        cappedSubcriteriaIds.push(sub.subcriterionId);
        const subDef = rubricCrit?.subcriteria.find((s) => s.id === sub.subcriterionId);
        const capDisclosure =
          'Rating capped at 2 because supporting evidence was assessed as weak, uncorroborated, or assumed.';
        const updatedLimitations = sub.uncertaintyAndLimitations.includes(capDisclosure)
          ? sub.uncertaintyAndLimitations
          : `${sub.uncertaintyAndLimitations} ${capDisclosure}`.trim();
        return {
          ...sub,
          rating: 2,
          selectedAnchorText: subDef ? subDef.anchors['2'] : sub.selectedAnchorText,
          uncertaintyAndLimitations: updatedLimitations,
          evidenceQuality: eq
            ? { ...eq, highScoreCappedByEvidence: true }
            : {
                sourceAuthority: 'Weak',
                relevance: 'Moderate',
                independenceAndBias: 'Weak',
                recency: 'Weak',
                corroboration: 'Insufficient',
                directness: 'Weak',
                overallStrength: 'Weak',
                summary: capDisclosure,
                highScoreCappedByEvidence: true,
              },
        };
      }

      return sub;
    });

    return {
      ...crit,
      subcriteria: updatedSubs,
    };
  });

  const nextConfidence = { ...params.confidence };
  const weakMajority =
    ratedCount > 0 && weakOrInsufficientRatedCount / ratedCount > 0.5;
  const zeroSources = params.sources.length === 0;

  if (
    nextConfidence.level === 'High' &&
    (cappedSubcriteriaIds.length > 0 || weakMajority || zeroSources)
  ) {
    nextConfidence.level =
      zeroSources && params.combinedUserEvidenceCount === 0 ? 'Low' : 'Moderate';
    const downgradeNote =
      'Confidence downgraded from High because one or more key ratings rely on weak, insufficient, or uncorroborated evidence.';
    nextConfidence.evidenceQualityNotes = nextConfidence.evidenceQualityNotes.includes(
      downgradeNote
    )
      ? nextConfidence.evidenceQualityNotes
      : `${nextConfidence.evidenceQualityNotes} ${downgradeNote}`.trim();
  } else if (cappedSubcriteriaIds.length > 0) {
    const capSummaryNote = `${cappedSubcriteriaIds.length} subcriterion score(s) capped at 2 due to weak or uncorroborated evidence.`;
    if (!nextConfidence.evidenceQualityNotes.includes(capSummaryNote)) {
      nextConfidence.evidenceQualityNotes = `${nextConfidence.evidenceQualityNotes} ${capSummaryNote}`.trim();
    }
  }

  return {
    criteria: updatedCriteria,
    confidence: nextConfidence,
    cappedSubcriteriaIds,
  };
}

// Origin-neutral prompt builder (exported for unit verification)
export function buildEvaluationPrompt(params: {
  brief: BusinessBrief;
  brandProfile: BrandIntelligenceProfile | null;
  concept: CollaborationConcept;
  researchText: string;
  sources: GroundedSource[];
  claimSupports?: Array<{ claimText: string; sourceIds: string[] }>;
}): string {
  const { brief, brandProfile, concept, researchText, sources, claimSupports } = params;
  return `${formatBriefForPrompt(brief)}

${formatProfileForPrompt(brandProfile)}

CONCEPT UNDER EVALUATION (Hypothetical v${concept.versionNumber}):
- Concept Name: ${concept.conceptName}
- Partner Brand: ${concept.partnerBrand}
- Type: ${concept.collaborationType} | Tier: ${concept.riskTier}
- Description: ${concept.description}
- Objective Addressed: ${concept.businessObjectiveAddressed}
- Target Audience Context: ${concept.targetAudience || concept.consumerProblemOrOpportunity}
- Consumer Problem/Opportunity: ${concept.consumerProblemOrOpportunity}
- Primary Brand Contribution: ${concept.primaryBrandContribution}
- Partner Brand Contribution: ${concept.partnerBrandContribution}
- Strategic Rationale / Creative Connection: ${concept.creativeConnectionExplanation}
- Additional Resources / Partners Required: ${concept.additionalResourcesRequired || 'None explicitly flagged beyond stated resources'}
- Additional Strategist Notes: ${concept.additionalInformation || 'None'}
- Risks/Assumptions Noted: ${concept.preliminaryRisksAndAssumptions.join('; ') || 'None'}

${formatUserEvidenceForPrompt(brandProfile, concept)}

${wrapUntrustedResearch(researchText, sources, claimSupports)}

Evaluate all 6 criteria and all 18 subcriteria rigorously using the exact subcriterion IDs from the rubric. Do NOT calculate overall percentages; return exact subcriterion ratings ("0".."4" or "N/A"), evidenceQuality assessments, and evidence-grounded explanations.`;
}

// 5. Evidence-Based Strategic Evaluation (Grounded Research + 18-Subcriterion Structured Rubric)
export async function evaluateConcept(params: {
  brief: BusinessBrief;
  brandProfile: BrandIntelligenceProfile | null;
  concept: CollaborationConcept;
  sessionId?: string;
  briefId?: string;
}): Promise<{ evaluation: ConceptEvaluation; promptVersion: string }> {
  const {
    brief: incomingBrief,
    brandProfile: rawBrandProfile,
    concept,
    sessionId,
    briefId,
  } = params;
  const brief = getConceptEffectiveBrief(concept, incomingBrief);
  const conceptPrimaryBrand = getConceptPrimaryBrand(concept, brief.primaryBrand);
  const resolvedBriefId = briefId || concept.briefId || computeBriefFingerprint(brief);
  const { profile: brandProfile } = sanitizeBrandProfileForBrief(rawBrandProfile, brief);

  const researchPrompt = `Search the live web for factual due-diligence evidence regarding "${conceptPrimaryBrand}" and "${concept.partnerBrand}" to inform an evaluation of a proposed ${concept.collaborationType} partnership:

1. "${concept.partnerBrand}" brand positioning, core products/services, operational capabilities, target consumers, and recent strategic news.
2. Existing or past collaborations involving "${conceptPrimaryBrand}" or "${concept.partnerBrand}", plus comparable cross-industry partnerships.
3. Consumer demand, market trends, or industry evidence related to: ${concept.consumerProblemOrOpportunity}.
4. Potential capability gaps, regulatory or supply hurdles, or brand dilution controversies involving "${conceptPrimaryBrand}" or "${concept.partnerBrand}".`;

  const fallbackQueries = [
    `"${concept.partnerBrand}" brand positioning products news`,
    `"${brief.primaryBrand}" "${concept.partnerBrand}" partnership OR collaboration`,
    `"${brief.primaryBrand}" brand collaborations partnerships`,
    `"${concept.partnerBrand}" consumer reception OR operational challenges OR risks`,
  ];

  let researchText = '';
  let sources: GroundedSource[] = [];
  let claimSupports: Array<{ claimText: string; sourceIds: string[] }> = [];
  let researchDisclosure: string | undefined;

  try {
    const res = await runGroundedResearch(
      researchPrompt,
      SYSTEM_PROMPTS.evaluationResearchGrounded,
      'evidence-based concept evaluation research',
      {
        fallbackQueries,
        researchedBrands: [brief.primaryBrand, concept.partnerBrand].filter(Boolean),
      }
    );
    researchText = res.researchText;
    sources = res.sources;
    claimSupports = res.claimSupports;
    researchDisclosure = res.disclosure;
  } catch (err) {
    if (
      err instanceof ApiWorkflowError &&
      [
        'MISSING_API_KEY',
        'INVALID_API_KEY',
        'BILLING_ERROR',
        'RATE_LIMITED',
        'QUOTA_EXCEEDED',
        'MODEL_UNAVAILABLE',
      ].includes(err.payload.code)
    ) {
      throw err;
    }
    researchDisclosure =
      'External web research failed or timed out. Ratings reflect limited evidence and missing items are marked N/A.';
  }

  const schema = {
    type: Type.OBJECT,
    properties: {
      criteria: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            criterionId: {
              type: Type.STRING,
              enum: [
                'brandCompatibility',
                'originality',
                'consumerAppeal',
                'feasibility',
                'commercialPotential',
                'geoPotential',
              ],
            },
            subcriteria: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  subcriterionId: { type: Type.STRING },
                  rating: {
                    type: Type.STRING,
                    enum: ['0', '1', '2', '3', '4', 'N/A'],
                  },
                  selectedAnchorText: { type: Type.STRING },
                  explanation: { type: Type.STRING },
                  supportingEvidence: { type: Type.STRING },
                  evidenceClassification: {
                    type: Type.STRING,
                    enum: ['Source-supported', 'Inferred', 'Assumed', 'Unknown'],
                  },
                  evidenceQuality: EVIDENCE_QUALITY_SCHEMA,
                  sourceIds: { type: Type.ARRAY, items: { type: Type.STRING } },
                  contradictoryEvidence: { type: Type.STRING },
                  materialAssumptions: { type: Type.ARRAY, items: { type: Type.STRING } },
                  uncertaintyAndLimitations: { type: Type.STRING },
                  improvementActions: { type: Type.ARRAY, items: { type: Type.STRING } },
                },
                required: [
                  'subcriterionId',
                  'rating',
                  'selectedAnchorText',
                  'explanation',
                  'supportingEvidence',
                  'evidenceClassification',
                  'evidenceQuality',
                  'sourceIds',
                  'contradictoryEvidence',
                  'materialAssumptions',
                  'uncertaintyAndLimitations',
                  'improvementActions',
                ],
              },
            },
          },
          required: ['criterionId', 'subcriteria'],
        },
      },
      confidence: {
        type: Type.OBJECT,
        properties: {
          level: {
            type: Type.STRING,
            enum: ['High', 'Moderate', 'Low', 'Insufficient Evidence'],
          },
          explanation: { type: Type.STRING },
          evidenceQualityNotes: { type: Type.STRING },
        },
        required: ['level', 'explanation', 'evidenceQualityNotes'],
      },
      strategicStrengths: { type: Type.ARRAY, items: { type: Type.STRING } },
      strategicWeaknesses: { type: Type.ARRAY, items: { type: Type.STRING } },
      recommendedValidationSteps: { type: Type.ARRAY, items: { type: Type.STRING } },
      strategicStrengthFindings: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            text: { type: Type.STRING },
            criterionIds: {
              type: Type.ARRAY,
              items: {
                type: Type.STRING,
                enum: [
                  'brandCompatibility',
                  'originality',
                  'consumerAppeal',
                  'feasibility',
                  'commercialPotential',
                  'geoPotential',
                ],
              },
            },
            subcriterionIds: { type: Type.ARRAY, items: { type: Type.STRING } },
            isGeneral: { type: Type.BOOLEAN },
          },
          required: ['text', 'criterionIds'],
        },
      },
      strategicWeaknessFindings: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            text: { type: Type.STRING },
            criterionIds: {
              type: Type.ARRAY,
              items: {
                type: Type.STRING,
                enum: [
                  'brandCompatibility',
                  'originality',
                  'consumerAppeal',
                  'feasibility',
                  'commercialPotential',
                  'geoPotential',
                ],
              },
            },
            subcriterionIds: { type: Type.ARRAY, items: { type: Type.STRING } },
            isGeneral: { type: Type.BOOLEAN },
          },
          required: ['text', 'criterionIds'],
        },
      },
      recommendedActionFindings: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            text: { type: Type.STRING },
            criterionIds: {
              type: Type.ARRAY,
              items: {
                type: Type.STRING,
                enum: [
                  'brandCompatibility',
                  'originality',
                  'consumerAppeal',
                  'feasibility',
                  'commercialPotential',
                  'geoPotential',
                ],
              },
            },
            subcriterionIds: { type: Type.ARRAY, items: { type: Type.STRING } },
            isGeneral: { type: Type.BOOLEAN },
          },
          required: ['text', 'criterionIds'],
        },
      },
      conditionalFeasibility: {
        type: Type.OBJECT,
        properties: {
          majorCostCategories: { type: Type.ARRAY, items: { type: Type.STRING } },
          resourceAndCapabilityNeeds: { type: Type.ARRAY, items: { type: Type.STRING } },
          largestUncertainties: { type: Type.ARRAY, items: { type: Type.STRING } },
          implementationBarriers: { type: Type.ARRAY, items: { type: Type.STRING } },
          partnerAssumptions: { type: Type.ARRAY, items: { type: Type.STRING } },
          verifiedVsProposedCapabilities: { type: Type.STRING },
          budgetFitNote: { type: Type.STRING },
        },
        required: [
          'majorCostCategories',
          'resourceAndCapabilityNeeds',
          'largestUncertainties',
          'implementationBarriers',
          'partnerAssumptions',
          'verifiedVsProposedCapabilities',
          'budgetFitNote',
        ],
      },
      strategicValidationPlan: {
        type: Type.OBJECT,
        properties: {
          materialAssumptions: { type: Type.ARRAY, items: { type: Type.STRING } },
          lowCostValidationTests: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                assumption: { type: Type.STRING },
                testMethod: { type: Type.STRING },
                expectedSignal: { type: Type.STRING },
              },
              required: ['assumption', 'testMethod', 'expectedSignal'],
            },
          },
          successThresholdNote: { type: Type.STRING },
        },
        required: ['materialAssumptions', 'lowCostValidationTests', 'successThresholdNote'],
      },
      businessOutcomeFramework: {
        type: Type.OBJECT,
        properties: {
          awarenessMetrics: { type: Type.ARRAY, items: { type: Type.STRING } },
          participationMetrics: { type: Type.ARRAY, items: { type: Type.STRING } },
          productTrialMetrics: { type: Type.ARRAY, items: { type: Type.STRING } },
          engagementMetrics: { type: Type.ARRAY, items: { type: Type.STRING } },
          storeVisitMetrics: { type: Type.ARRAY, items: { type: Type.STRING } },
          purchaseConversionMetrics: { type: Type.ARRAY, items: { type: Type.STRING } },
          repeatPurchaseMetrics: { type: Type.ARRAY, items: { type: Type.STRING } },
          funnelDisciplineNote: { type: Type.STRING },
        },
        required: [
          'awarenessMetrics',
          'participationMetrics',
          'productTrialMetrics',
          'engagementMetrics',
          'storeVisitMetrics',
          'purchaseConversionMetrics',
          'repeatPurchaseMetrics',
          'funnelDisciplineNote',
        ],
      },
    },
    required: [
      'criteria',
      'confidence',
      'strategicStrengths',
      'strategicWeaknesses',
      'recommendedValidationSteps',
      'conditionalFeasibility',
      'strategicValidationPlan',
      'businessOutcomeFramework',
    ],
  };

  const evalPrompt = buildEvaluationPrompt({
    brief,
    brandProfile,
    concept,
    researchText,
    sources,
    claimSupports,
  });

  const combinedUserEvidence: UserEvidenceItem[] = [
    ...(brandProfile?.userEvidence || []),
    ...(concept.userEvidence || []),
  ];

  const { data, modelUsed } = await runStructuredJson<ConceptEvaluation>(
    evalPrompt,
    SYSTEM_PROMPTS.structuredEvaluation,
    schema,
    (raw) => {
      const obj = raw as Record<string, unknown>;
      const rawCriteria = Array.isArray(obj.criteria) ? obj.criteria : [];
      const byCriterionId = new Map<string, Record<string, unknown>>();
      for (const c of rawCriteria) {
        if (c && typeof c === 'object' && 'criterionId' in c) {
          byCriterionId.set(String((c as Record<string, unknown>).criterionId), c as Record<string, unknown>);
        }
      }

      const normalizedCriteria: CriterionAssessment[] = EVALUATION_RUBRIC.map((def) => {
        const rawCrit = byCriterionId.get(def.id);
        const rawSubs = Array.isArray(rawCrit?.subcriteria)
          ? (rawCrit.subcriteria as Array<Record<string, unknown>>)
          : [];
        const subMap = new Map(rawSubs.map((s) => [String(s.subcriterionId), s]));

        const subcriteria: SubcriterionAssessment[] = def.subcriteria.map((subDef, idx) => {
          const rawSub = subMap.get(subDef.id) || rawSubs[idx];
          if (!rawSub) {
            return {
              subcriterionId: subDef.id,
              subcriterionLabel: subDef.label,
              rating: null,
              selectedAnchorText: subDef.anchors.NA,
              explanation:
                'Model omitted this subcriterion; marked N/A to avoid fabricating a rating.',
              supportingEvidence: 'No evidence returned.',
              evidenceClassification: 'Unknown',
              sourceIds: [],
              contradictoryEvidence: 'None retrieved.',
              materialAssumptions: [],
              uncertaintyAndLimitations: 'Missing assessment output.',
              improvementActions: ['Re-run evaluation or supply additional evidence.'],
            };
          }

          const rawRatingStr = rawSub.rating;
          const parsedRating =
            rawRatingStr === 'N/A' || rawRatingStr === null
              ? null
              : validateSubcriterionRating(
                  typeof rawRatingStr === 'string' ? Number(rawRatingStr) : rawRatingStr
                );

          const anchorKey =
            parsedRating === null ? 'NA' : (String(parsedRating) as '0' | '1' | '2' | '3' | '4');
          const validSourceIds = filterValidSourceIds(rawSub.sourceIds, sources);
          let evClass = parseEvidenceClassification(rawSub.evidenceClassification);
          if (evClass === 'Source-supported' && validSourceIds.length === 0) {
            evClass = 'Inferred';
          }

          return {
            subcriterionId: subDef.id,
            subcriterionLabel: subDef.label,
            rating: parsedRating,
            selectedAnchorText: asNonEmptyString(
              rawSub.selectedAnchorText,
              subDef.anchors[anchorKey]
            ),
            explanation: asNonEmptyString(
              rawSub.explanation,
              'Insufficient explanation provided.'
            ),
            supportingEvidence: asNonEmptyString(
              rawSub.supportingEvidence,
              'No direct external evidence cited.'
            ),
            evidenceClassification: evClass,
            evidenceQuality: parseEvidenceQuality(
              rawSub.evidenceQuality,
              evClass,
              validSourceIds,
              sources,
              combinedUserEvidence.length
            ),
            sourceIds: validSourceIds,
            contradictoryEvidence: asNonEmptyString(
              rawSub.contradictoryEvidence,
              'No specific contradictory evidence identified in retrieved sources.'
            ),
            materialAssumptions: asStringArray(rawSub.materialAssumptions),
            uncertaintyAndLimitations: asNonEmptyString(
              rawSub.uncertaintyAndLimitations,
              'Subject to market validation.'
            ),
            improvementActions: asStringArray(rawSub.improvementActions),
          };
        });

        return {
          criterionId: def.id,
          criterionLabel: def.label,
          subcriteria,
        };
      });

      const confObj = (obj.confidence || {}) as Record<string, unknown>;
      let confLevel: ConceptEvaluation['confidence']['level'] =
        confObj.level === 'High' ||
        confObj.level === 'Moderate' ||
        confObj.level === 'Low' ||
        confObj.level === 'Insufficient Evidence'
          ? confObj.level
          : sources.length === 0
            ? 'Low'
            : 'Moderate';

      if (sources.length === 0) {
        if (combinedUserEvidence.length === 0 && (confLevel === 'High' || confLevel === 'Moderate')) {
          confLevel = 'Low';
        } else if (confLevel === 'High') {
          confLevel = 'Moderate';
        }
      }

      const effectiveDisclosure =
        researchDisclosure ||
        (sources.length === 0
          ? 'No external web sources were retrieved for this evaluation; ratings rely on the user brief and explicit assumptions, and items lacking sufficient evidence are marked N/A.'
          : undefined);

      const cfRaw = (obj.conditionalFeasibility || {}) as Record<string, unknown>;
      const conditionalFeasibility: ConditionalFeasibilityAssessment = {
        majorCostCategories: asStringArray(cfRaw.majorCostCategories),
        resourceAndCapabilityNeeds: asStringArray(cfRaw.resourceAndCapabilityNeeds),
        largestUncertainties: asStringArray(cfRaw.largestUncertainties),
        implementationBarriers: asStringArray(cfRaw.implementationBarriers),
        partnerAssumptions: asStringArray(cfRaw.partnerAssumptions),
        verifiedVsProposedCapabilities: asNonEmptyString(
          cfRaw.verifiedVsProposedCapabilities,
          'Partner capabilities require direct commercial verification prior to commitment.'
        ),
        budgetFitNote: asNonEmptyString(
          cfRaw.budgetFitNote,
          'Budget fit cannot be confirmed without verified partner cost structures, staffing estimates, and pilot quotes.'
        ),
      };

      const vpRaw = (obj.strategicValidationPlan || {}) as Record<string, unknown>;
      const testsRaw = Array.isArray(vpRaw.lowCostValidationTests)
        ? vpRaw.lowCostValidationTests
        : [];
      const strategicValidationPlan: StrategicValidationPlan = {
        materialAssumptions: asStringArray(vpRaw.materialAssumptions),
        lowCostValidationTests: testsRaw
          .map((t) => {
            const item = t as Record<string, unknown>;
            return {
              assumption: asNonEmptyString(item.assumption),
              testMethod: asNonEmptyString(item.testMethod),
              expectedSignal: asNonEmptyString(item.expectedSignal),
            };
          })
          .filter((t) => t.assumption.length > 0 && t.testMethod.length > 0),
        successThresholdNote: asNonEmptyString(
          vpRaw.successThresholdNote,
          'Suggested pilot thresholds are recommended starting hypotheses for evaluation, not established industry standards.'
        ),
      };

      const boRaw = (obj.businessOutcomeFramework || {}) as Record<string, unknown>;
      const businessOutcomeFramework: BusinessOutcomeFramework = {
        awarenessMetrics: asStringArray(boRaw.awarenessMetrics),
        participationMetrics: asStringArray(boRaw.participationMetrics),
        productTrialMetrics: asStringArray(boRaw.productTrialMetrics),
        engagementMetrics: asStringArray(boRaw.engagementMetrics),
        storeVisitMetrics: asStringArray(boRaw.storeVisitMetrics),
        purchaseConversionMetrics: asStringArray(boRaw.purchaseConversionMetrics),
        repeatPurchaseMetrics: asStringArray(boRaw.repeatPurchaseMetrics),
        funnelDisciplineNote: asNonEmptyString(
          boRaw.funnelDisciplineNote,
          'Early-funnel actions (QR scans, event sign-ups, trials, and store visits) are tracked separately and never classified as purchase conversion.'
        ),
      };

      const parseLinkedFindings = (
        rawStructured: unknown,
        fallbackStrings: string[]
      ): CriterionLinkedFinding[] => {
        if (Array.isArray(rawStructured) && rawStructured.length > 0) {
          const parsed = rawStructured
            .map((entry) => {
              if (!entry || typeof entry !== 'object') return null;
              const rec = entry as Record<string, unknown>;
              const text = asNonEmptyString(rec.text);
              if (!text) return null;
              return normalizeCriterionLinkedFinding(
                {
                  text,
                  criterionIds: Array.isArray(rec.criterionIds)
                    ? (rec.criterionIds as CriterionId[])
                    : [],
                  subcriterionIds: Array.isArray(rec.subcriterionIds)
                    ? (rec.subcriterionIds as string[])
                    : undefined,
                  isGeneral: Boolean(rec.isGeneral),
                },
                normalizedCriteria
              );
            })
            .filter((x): x is CriterionLinkedFinding => Boolean(x));
          if (parsed.length > 0) return parsed;
        }
        return fallbackStrings.map((text) =>
          normalizeCriterionLinkedFinding({ text }, normalizedCriteria)
        );
      };

      const rawStrengths = asStringArray(obj.strategicStrengths);
      const rawWeaknesses = asStringArray(obj.strategicWeaknesses);
      const rawActions = asStringArray(obj.recommendedValidationSteps);
      const strategicStrengthFindings = parseLinkedFindings(
        obj.strategicStrengthFindings,
        rawStrengths
      );
      const strategicWeaknessFindings = parseLinkedFindings(
        obj.strategicWeaknessFindings,
        rawWeaknesses
      );
      const recommendedActionFindings = parseLinkedFindings(
        obj.recommendedActionFindings,
        rawActions
      );

      return {
        conceptId: concept.id,
        primaryBrand: conceptPrimaryBrand,
        partnerBrand: concept.partnerBrand,
        sessionId: sessionId || concept.sessionId,
        briefId: resolvedBriefId,
        versionNumber: concept.versionNumber,
        evaluatedAt: new Date().toISOString(),
        modelUsed: '',
        promptVersion: PROMPT_VERSIONS.structuredEvaluation,
        rubricVersion: RUBRIC_VERSION,
        criteria: normalizedCriteria,
        confidence: {
          level: confLevel,
          explanation: asNonEmptyString(
            confObj.explanation,
            'Confidence reflects source availability, corroboration, and brief completeness.'
          ),
          evidenceQualityNotes: asNonEmptyString(
            confObj.evidenceQualityNotes,
            `${sources.length} grounded external source(s) retrieved.`
          ),
        },
        strategicStrengths:
          rawStrengths.length > 0
            ? rawStrengths
            : strategicStrengthFindings.map((f) => f.text),
        strategicWeaknesses:
          rawWeaknesses.length > 0
            ? rawWeaknesses
            : strategicWeaknessFindings.map((f) => f.text),
        recommendedValidationSteps:
          rawActions.length > 0
            ? rawActions
            : recommendedActionFindings.map((f) => f.text),
        strategicStrengthFindings,
        strategicWeaknessFindings,
        recommendedActionFindings,
        conditionalFeasibility,
        strategicValidationPlan,
        businessOutcomeFramework,
        sources,
        userEvidenceUsed: combinedUserEvidence,
        researchLimitedDisclosure: effectiveDisclosure,
        needsReassessment: false,
        reassessmentReason: undefined,
      };
    },
    'structured strategic evaluation',
    ThinkingLevel.MEDIUM
  );

  data.modelUsed = modelUsed;
  const guarded = enforceEvidenceQualityGuardrails({
    criteria: data.criteria,
    sources: data.sources,
    combinedUserEvidenceCount: combinedUserEvidence.length,
    confidence: data.confidence,
  });
  data.criteria = guarded.criteria;
  data.confidence = guarded.confidence;

  const allSubs = data.criteria.flatMap((c) => c.subcriteria);
  console.info(
    `[CollabForgeAI Grounding] evaluation-complete ${JSON.stringify({
      conceptId: concept.id,
      sourcesCount: data.sources.length,
      totalSubcriteria: allSubs.length,
      naRatingsCount: allSubs.filter((s) => s.rating === null).length,
      cappedSubcriteriaCount: guarded.cappedSubcriteriaIds.length,
      sourceSupportedCount: allSubs.filter((s) => s.evidenceClassification === 'Source-supported').length,
      subcriteriaWithSourceIdsCount: allSubs.filter((s) => s.sourceIds.length > 0).length,
      confidenceLevel: data.confidence.level,
    })}`
  );

  return {
    evaluation: data,
    promptVersion: PROMPT_VERSIONS.structuredEvaluation,
  };
}

export function mergeReassessedCriterionIntoEvaluation(params: {
  existingEvaluation: ConceptEvaluation;
  updatedCriterion: CriterionAssessment;
  newSources: GroundedSource[];
  confidenceUpdate?: ConceptEvaluation['confidence'];
  strategicStrengths?: string[];
  strategicWeaknesses?: string[];
  recommendedValidationSteps?: string[];
  combinedUserEvidence: UserEvidenceItem[];
  conceptVersion: number;
  modelUsed: string;
}): { evaluation: ConceptEvaluation; newSourcesAddedCount: number } {
  const {
    existingEvaluation,
    updatedCriterion,
    newSources,
    confidenceUpdate,
    strategicStrengths,
    strategicWeaknesses,
    recommendedValidationSteps,
    combinedUserEvidence,
    conceptVersion,
    modelUsed,
  } = params;

  const mergedSources: GroundedSource[] = existingEvaluation.sources.map((s) => ({ ...s }));
  const urlToId = new Map<string, string>(mergedSources.map((s) => [s.url, s.id]));
  const localIdToCanonicalId = new Map<string, string>();
  let newSourcesAddedCount = 0;

  for (const src of newSources) {
    const existingId = urlToId.get(src.url);
    if (existingId) {
      localIdToCanonicalId.set(src.id, existingId);
      const target = mergedSources.find((m) => m.id === existingId);
      if (target) {
        if (!target.snippet && src.snippet) target.snippet = src.snippet;
        if (!target.publisher && src.publisher) target.publisher = src.publisher;
        if (!target.publicationDate && src.publicationDate) {
          target.publicationDate = src.publicationDate;
        }
      }
    } else {
      const nextNum =
        mergedSources.reduce((maxNum, s) => {
          const parsed = Number.parseInt(s.id.replace(/[^0-9]/g, ''), 10);
          return Number.isFinite(parsed) && parsed > maxNum ? parsed : maxNum;
        }, 0) + 1;
      const newId = `SRC-${nextNum}`;
      urlToId.set(src.url, newId);
      localIdToCanonicalId.set(src.id, newId);
      mergedSources.push({ ...src, id: newId });
      newSourcesAddedCount += 1;
    }
  }

  const allowedIds = new Set(mergedSources.map((s) => s.id));
  const remappedCriterion: CriterionAssessment = {
    ...updatedCriterion,
    subcriteria: updatedCriterion.subcriteria.map((sub) => {
      const mappedIds: string[] = [];
      for (const sid of sub.sourceIds) {
        const canonical = localIdToCanonicalId.get(sid) || (allowedIds.has(sid) ? sid : '');
        if (canonical && !mappedIds.includes(canonical)) {
          mappedIds.push(canonical);
        }
      }
      return {
        ...sub,
        sourceIds: mappedIds,
      };
    }),
  };

  const hasExisting = existingEvaluation.criteria.some(
    (c) => c.criterionId === remappedCriterion.criterionId
  );
  const nextCriteria = hasExisting
    ? existingEvaluation.criteria.map((c) =>
        c.criterionId === remappedCriterion.criterionId ? remappedCriterion : c
      )
    : [...existingEvaluation.criteria, remappedCriterion];

  const guarded = enforceEvidenceQualityGuardrails({
    criteria: nextCriteria,
    sources: mergedSources,
    combinedUserEvidenceCount: combinedUserEvidence.length,
    confidence: confidenceUpdate || existingEvaluation.confidence,
  });

  return {
    newSourcesAddedCount,
    evaluation: {
      ...existingEvaluation,
      versionNumber: conceptVersion,
      evaluatedAt: new Date().toISOString(),
      modelUsed: modelUsed || existingEvaluation.modelUsed,
      criteria: guarded.criteria,
      confidence: guarded.confidence,
      strategicStrengths:
        strategicStrengths && strategicStrengths.length > 0
          ? strategicStrengths
          : existingEvaluation.strategicStrengths,
      strategicWeaknesses:
        strategicWeaknesses && strategicWeaknesses.length > 0
          ? strategicWeaknesses
          : existingEvaluation.strategicWeaknesses,
      recommendedValidationSteps:
        recommendedValidationSteps && recommendedValidationSteps.length > 0
          ? recommendedValidationSteps
          : existingEvaluation.recommendedValidationSteps,
      sources: mergedSources,
      userEvidenceUsed: combinedUserEvidence,
      needsReassessment: false,
      reassessmentReason: undefined,
    },
  };
}

export function shouldFetchFreshWebResearchForCriterion(params: {
  existingSourcesCount: number;
  brandProfileSourcesCount: number;
  userEvidenceCount: number;
  explicitFetchFresh?: boolean;
}): boolean {
  if (typeof params.explicitFetchFresh === 'boolean') {
    return params.explicitFetchFresh;
  }
  // Reuse existing evaluation/brand sources or newly supplied user evidence by default
  // to avoid redundant search calls and quota exhaustion during targeted reassessment.
  const hasExistingOrUserEvidence =
    params.existingSourcesCount > 0 ||
    params.brandProfileSourcesCount > 0 ||
    params.userEvidenceCount > 0;
  return !hasExistingOrUserEvidence;
}

// 5B. Targeted Single-Criterion Reassessment (reuses existing/user evidence by default; avoids redundant API calls)
export async function reassessSingleCriterion(params: {
  brief: BusinessBrief;
  brandProfile: BrandIntelligenceProfile | null;
  concept: CollaborationConcept;
  existingEvaluation: ConceptEvaluation;
  criterionId: CriterionId;
  fetchFreshWebResearch?: boolean;
  sessionId?: string;
  briefId?: string;
}): Promise<{
  evaluation: ConceptEvaluation;
  reassessedCriterionId: CriterionId;
  newSourcesAddedCount: number;
  usedFreshWebResearch: boolean;
  promptVersion: string;
}> {
  const {
    brief: incomingBrief,
    brandProfile: rawBrandProfile,
    concept,
    existingEvaluation,
    criterionId,
    fetchFreshWebResearch,
    sessionId,
    briefId,
  } = params;
  const brief = getConceptEffectiveBrief(concept, incomingBrief);
  const conceptPrimaryBrand = getConceptPrimaryBrand(concept, brief.primaryBrand);
  const resolvedBriefId = briefId || concept.briefId || computeBriefFingerprint(brief);
  const { profile: brandProfile } = sanitizeBrandProfileForBrief(rawBrandProfile, brief);
  const rubricDef = EVALUATION_RUBRIC.find((c) => c.id === criterionId);
  if (!rubricDef) {
    throw new ApiWorkflowError(
      400,
      'VALIDATION_ERROR',
      `Invalid criterionId "${String(criterionId)}".`,
      false
    );
  }

  const priorCriterion = existingEvaluation.criteria.find(
    (c) => c.criterionId === criterionId
  );

  const subcriteriaRubricText = rubricDef.subcriteria
    .map(
      (sub) =>
        `- ${sub.id} (${sub.label}): ${sub.description}\n  Anchors:\n    0: ${sub.anchors['0']}\n    1: ${sub.anchors['1']}\n    2: ${sub.anchors['2']}\n    3: ${sub.anchors['3']}\n    4: ${sub.anchors['4']}\n    N/A: ${sub.anchors.NA}`
    )
    .join('\n\n');

  const priorGapSummary = priorCriterion
    ? priorCriterion.subcriteria
        .map(
          (s) =>
            `- ${s.subcriterionId} (${s.rating === null ? 'N/A' : `${s.rating}/4`}): ${s.uncertaintyAndLimitations}`
        )
        .join('\n')
    : 'No prior assessment for this criterion.';

  const combinedUserEvidence: UserEvidenceItem[] = [
    ...(brandProfile?.userEvidence || []),
    ...(concept.userEvidence || []),
  ];

  // Assemble reusable catalog from existing evaluation + brand profile + concept sources
  const reusableSources: GroundedSource[] = [];
  const seenReuseUrls = new Set<string>();
  const addReusable = (list: GroundedSource[] | undefined) => {
    for (const src of list || []) {
      if (!src.url || seenReuseUrls.has(src.url)) continue;
      seenReuseUrls.add(src.url);
      reusableSources.push({ ...src });
    }
  };
  addReusable(existingEvaluation.sources);
  addReusable(brandProfile?.sources);
  addReusable(concept.sources);

  const willFetchFresh = shouldFetchFreshWebResearchForCriterion({
    existingSourcesCount: existingEvaluation.sources?.length || 0,
    brandProfileSourcesCount: brandProfile?.sources?.length || 0,
    userEvidenceCount: combinedUserEvidence.length,
    explicitFetchFresh: fetchFreshWebResearch,
  });

  let newSources: GroundedSource[] = [];
  let researchText = '';
  let claimSupports: Array<{ claimText: string; sourceIds: string[] }> = [];

  if (willFetchFresh) {
    const researchPrompt = `Search the live web for targeted evidence specifically to assess "${rubricDef.label}" (${rubricDef.description}) for a proposed ${concept.collaborationType} collaboration between "${brief.primaryBrand}" and "${concept.partnerBrand}" ("${concept.conceptName}").

Focus queries specifically on resolving these gaps:
${priorGapSummary}

Concept details:
- Description: ${concept.description}
- Objective: ${concept.businessObjectiveAddressed}
- Target Audience: ${concept.targetAudience || concept.consumerProblemOrOpportunity}`;

    const fallbackQueries = [
      `"${concept.partnerBrand}" "${rubricDef.label}" "${brief.primaryBrand}"`,
      `"${concept.partnerBrand}" ${
        rubricDef.id === 'commercialPotential'
          ? 'revenue pricing business model partnerships'
          : rubricDef.id === 'feasibility'
            ? 'manufacturing operations licensing supply chain'
            : 'collaborations consumer perception'
      }`,
    ];

    try {
      const res = await runGroundedResearch(
        researchPrompt,
        SYSTEM_PROMPTS.evaluationResearchGrounded,
        `targeted reassessment research (${criterionId})`,
        {
          fallbackQueries,
          researchedBrands: [brief.primaryBrand, concept.partnerBrand].filter(Boolean),
        }
      );
      researchText = res.researchText;
      newSources = res.sources;
      claimSupports = res.claimSupports;
    } catch (err) {
      if (
        err instanceof ApiWorkflowError &&
        [
          'MISSING_API_KEY',
          'INVALID_API_KEY',
          'BILLING_ERROR',
          'RATE_LIMITED',
          'QUOTA_EXCEEDED',
          'MODEL_UNAVAILABLE',
        ].includes(err.payload.code)
      ) {
        throw err;
      }
      researchText =
        'Additional web research failed; rely carefully on user-supplied evidence and existing verified sources, marking items N/A where evidence remains insufficient.';
    }
  } else {
    researchText =
      'Reusing existing verified evaluation/brand sources and newly supplied user evidence without duplicating web search calls. Mark items N/A where evidence remains insufficient.';
  }

  // Build prompt catalog combining existing reusable sources + any newly retrieved sources
  const promptSources: GroundedSource[] = [];
  const promptUrlSet = new Set<string>();
  const appendCatalog = (list: GroundedSource[]) => {
    for (const s of list) {
      if (!s.url || promptUrlSet.has(s.url)) continue;
      promptUrlSet.add(s.url);
      promptSources.push({
        ...s,
        id: s.id && !promptSources.some((p) => p.id === s.id)
          ? s.id
          : `SRC-${promptSources.length + 1}`,
      });
    }
  };
  appendCatalog(reusableSources);
  appendCatalog(newSources);

  const schema = {
    type: Type.OBJECT,
    properties: {
      subcriteria: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            subcriterionId: { type: Type.STRING },
            rating: {
              type: Type.STRING,
              enum: ['0', '1', '2', '3', '4', 'N/A'],
            },
            selectedAnchorText: { type: Type.STRING },
            explanation: { type: Type.STRING },
            supportingEvidence: { type: Type.STRING },
            evidenceClassification: {
              type: Type.STRING,
              enum: ['Source-supported', 'Inferred', 'Assumed', 'Unknown'],
            },
            evidenceQuality: EVIDENCE_QUALITY_SCHEMA,
            sourceIds: { type: Type.ARRAY, items: { type: Type.STRING } },
            contradictoryEvidence: { type: Type.STRING },
            materialAssumptions: { type: Type.ARRAY, items: { type: Type.STRING } },
            uncertaintyAndLimitations: { type: Type.STRING },
            improvementActions: { type: Type.ARRAY, items: { type: Type.STRING } },
          },
          required: [
            'subcriterionId',
            'rating',
            'selectedAnchorText',
            'explanation',
            'supportingEvidence',
            'evidenceClassification',
            'evidenceQuality',
            'sourceIds',
            'contradictoryEvidence',
            'materialAssumptions',
            'uncertaintyAndLimitations',
            'improvementActions',
          ],
        },
      },
      confidence: {
        type: Type.OBJECT,
        properties: {
          level: {
            type: Type.STRING,
            enum: ['High', 'Moderate', 'Low', 'Insufficient Evidence'],
          },
          explanation: { type: Type.STRING },
          evidenceQualityNotes: { type: Type.STRING },
        },
        required: ['level', 'explanation', 'evidenceQualityNotes'],
      },
    },
    required: ['subcriteria', 'confidence'],
  };

  const prompt = `${formatBriefForPrompt(brief)}

${formatProfileForPrompt(brandProfile)}

CONCEPT UNDER TARGETED REASSESSMENT (v${concept.versionNumber}):
- Concept Name: ${concept.conceptName}
- Partner Brand: ${concept.partnerBrand}
- Type: ${concept.collaborationType} | Tier: ${concept.riskTier}
- Description: ${concept.description}
- Objective Addressed: ${concept.businessObjectiveAddressed}
- Target Audience: ${concept.targetAudience || concept.consumerProblemOrOpportunity}
- Primary Contribution: ${concept.primaryBrandContribution}
- Partner Contribution: ${concept.partnerBrandContribution}
- Creative Connection: ${concept.creativeConnectionExplanation}
- Additional Strategist Notes: ${concept.additionalInformation || 'None'}

TARGET CRITERION TO REASSESS: ${rubricDef.id} (${rubricDef.label})
${subcriteriaRubricText}

PRIOR GAPS ON THIS CRITERION:
${priorGapSummary}

${formatUserEvidenceForPrompt(brandProfile, concept)}

${wrapUntrustedResearch(researchText, promptSources, claimSupports)}

Reassess ONLY the 3 subcriteria of "${rubricDef.label}" (${rubricDef.subcriteria.map((s) => s.id).join(', ')}).`;

  const { data, modelUsed } = await runStructuredJson<{
    criterion: CriterionAssessment;
    confidence: ConceptEvaluation['confidence'];
  }>(
    prompt,
    SYSTEM_PROMPTS.singleCriterionReassessment,
    schema,
    (raw) => {
      const obj = raw as Record<string, unknown>;
      const rawSubs = Array.isArray(obj.subcriteria)
        ? (obj.subcriteria as Array<Record<string, unknown>>)
        : [];
      const subMap = new Map(rawSubs.map((s) => [String(s.subcriterionId), s]));

      const subcriteria: SubcriterionAssessment[] = rubricDef.subcriteria.map((subDef, idx) => {
        const rawSub = subMap.get(subDef.id) || rawSubs[idx];
        if (!rawSub) {
          return (
            priorCriterion?.subcriteria.find((p) => p.subcriterionId === subDef.id) || {
              subcriterionId: subDef.id,
              subcriterionLabel: subDef.label,
              rating: null,
              selectedAnchorText: subDef.anchors.NA,
              explanation: 'Reassessment omitted this subcriterion; retained N/A.',
              supportingEvidence: 'No evidence returned.',
              evidenceClassification: 'Unknown',
              sourceIds: [],
              contradictoryEvidence: 'None retrieved.',
              materialAssumptions: [],
              uncertaintyAndLimitations: 'Missing reassessment output.',
              improvementActions: ['Supply targeted evidence and retry criterion reassessment.'],
            }
          );
        }

        const rawRatingStr = rawSub.rating;
        const parsedRating =
          rawRatingStr === 'N/A' || rawRatingStr === null
            ? null
            : validateSubcriterionRating(
                typeof rawRatingStr === 'string' ? Number(rawRatingStr) : rawRatingStr
              );

        const anchorKey =
          parsedRating === null ? 'NA' : (String(parsedRating) as '0' | '1' | '2' | '3' | '4');
        const validSourceIds = filterValidSourceIds(rawSub.sourceIds, promptSources);
        let evClass = parseEvidenceClassification(rawSub.evidenceClassification);
        if (evClass === 'Source-supported' && validSourceIds.length === 0) {
          evClass = 'Inferred';
        }

        return {
          subcriterionId: subDef.id,
          subcriterionLabel: subDef.label,
          rating: parsedRating,
          selectedAnchorText: asNonEmptyString(
            rawSub.selectedAnchorText,
            subDef.anchors[anchorKey]
          ),
          explanation: asNonEmptyString(
            rawSub.explanation,
            'Insufficient explanation provided.'
          ),
          supportingEvidence: asNonEmptyString(
            rawSub.supportingEvidence,
            'No direct external evidence cited.'
          ),
          evidenceClassification: evClass,
          evidenceQuality: parseEvidenceQuality(
            rawSub.evidenceQuality,
            evClass,
            validSourceIds,
            promptSources,
            combinedUserEvidence.length
          ),
          sourceIds: validSourceIds,
          contradictoryEvidence: asNonEmptyString(
            rawSub.contradictoryEvidence,
            'No specific contradictory evidence identified in retrieved sources.'
          ),
          materialAssumptions: asStringArray(rawSub.materialAssumptions),
          uncertaintyAndLimitations: asNonEmptyString(
            rawSub.uncertaintyAndLimitations,
            'Subject to market validation.'
          ),
          improvementActions: asStringArray(rawSub.improvementActions),
        };
      });

      const confObj = (obj.confidence || {}) as Record<string, unknown>;
      const totalCatalogCount = promptSources.length;
      let confLevel: ConceptEvaluation['confidence']['level'] =
        confObj.level === 'High' ||
        confObj.level === 'Moderate' ||
        confObj.level === 'Low' ||
        confObj.level === 'Insufficient Evidence'
          ? confObj.level
          : totalCatalogCount === 0
            ? 'Low'
            : 'Moderate';

      if (totalCatalogCount === 0 && confLevel === 'High') {
        confLevel = combinedUserEvidence.length > 0 ? 'Moderate' : 'Low';
      }

      return {
        criterion: {
          criterionId: rubricDef.id,
          criterionLabel: rubricDef.label,
          subcriteria,
        },
        confidence: {
          level: confLevel,
          explanation: asNonEmptyString(
            confObj.explanation,
            existingEvaluation.confidence.explanation
          ),
          evidenceQualityNotes: asNonEmptyString(
            confObj.evidenceQualityNotes,
            existingEvaluation.confidence.evidenceQualityNotes
          ),
        },
      };
    },
    `targeted reassessment (${rubricDef.label})`,
    ThinkingLevel.MEDIUM
  );

  const merged = mergeReassessedCriterionIntoEvaluation({
    existingEvaluation,
    updatedCriterion: data.criterion,
    newSources: [...reusableSources, ...newSources],
    confidenceUpdate: data.confidence,
    combinedUserEvidence,
    conceptVersion: concept.versionNumber,
    modelUsed,
  });

  merged.evaluation.promptVersion = PROMPT_VERSIONS.singleCriterionReassessment;
  merged.evaluation.primaryBrand = conceptPrimaryBrand;
  merged.evaluation.partnerBrand = concept.partnerBrand;
  merged.evaluation.sessionId = sessionId || concept.sessionId || existingEvaluation.sessionId;
  merged.evaluation.briefId = resolvedBriefId;

  return {
    evaluation: merged.evaluation,
    reassessedCriterionId: criterionId,
    newSourcesAddedCount: merged.newSourcesAddedCount,
    usedFreshWebResearch: willFetchFresh,
    promptVersion: PROMPT_VERSIONS.singleCriterionReassessment,
  };
}

// 6. Strategic Devil's Advocate Pass (Distinct Adversarial Challenge)
export async function runDevilsAdvocate(params: {
  brief: BusinessBrief;
  concept: CollaborationConcept;
  evaluation?: ConceptEvaluation;
  sessionId?: string;
  briefId?: string;
}): Promise<{ critique: DevilsAdvocateCritique; promptVersion: string }> {
  const { brief: incomingBrief, concept, evaluation } = params;
  const brief = getConceptEffectiveBrief(concept, incomingBrief);

  let researchText = '';
  let sources: GroundedSource[] = [];
  let claimSupports: Array<{ claimText: string; sourceIds: string[] }> = [];
  let researchDisclosure: string | undefined;

  try {
    const challengeQuery = `Search the live web for real-world brand criticisms, brand dilution controversies, failed cross-brand partnerships, consumer backlash, or operational/regulatory barriers relevant to "${brief.primaryBrand}", "${concept.partnerBrand}", or comparable ${concept.collaborationType} brand collaborations.`;
    const fallbackQueries = [
      `"${brief.primaryBrand}" controversy OR criticism OR partnership backlash`,
      `"${concept.partnerBrand}" controversy OR criticism OR brand dilution`,
      `"${concept.partnerBrand}" operational challenges regulatory supply risks`,
    ];
    const res = await runGroundedResearch(
      challengeQuery,
      SYSTEM_PROMPTS.devilsAdvocateResearchGrounded,
      "Devil's Advocate adversarial research",
      {
        fallbackQueries,
        researchedBrands: [brief.primaryBrand, concept.partnerBrand].filter(Boolean),
      }
    );
    researchText = res.researchText;
    sources = res.sources;
    claimSupports = res.claimSupports;
    researchDisclosure = res.disclosure;
  } catch (err) {
    if (
      err instanceof ApiWorkflowError &&
      [
        'MISSING_API_KEY',
        'INVALID_API_KEY',
        'BILLING_ERROR',
        'RATE_LIMITED',
        'QUOTA_EXCEEDED',
        'MODEL_UNAVAILABLE',
      ].includes(err.payload.code)
    ) {
      throw err;
    }
    researchDisclosure =
      "Adversarial web search was unavailable; Devil's Advocate points rely on concept details and structural critique.";
  }

  const schema = {
    type: Type.OBJECT,
    properties: {
      brandDilutionRisks: { type: Type.ARRAY, items: { type: Type.STRING } },
      strategicContradictions: { type: Type.ARRAY, items: { type: Type.STRING } },
      consumerRejectionRisks: { type: Type.ARRAY, items: { type: Type.STRING } },
      comparableExistingCollaborations: { type: Type.ARRAY, items: { type: Type.STRING } },
      capabilityGapsAndMitigationPaths: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            gap: { type: Type.STRING },
            mitigationOptions: { type: Type.STRING },
          },
          required: ['gap', 'mitigationOptions'],
        },
      },
      implementationBarriers: { type: Type.ARRAY, items: { type: Type.STRING } },
      reputationalRisks: { type: Type.ARRAY, items: { type: Type.STRING } },
      commercialWeaknesses: { type: Type.ARRAY, items: { type: Type.STRING } },
      unsupportedGeoAssumptions: { type: Type.ARRAY, items: { type: Type.STRING } },
      strongestArgumentsFor: { type: Type.ARRAY, items: { type: Type.STRING } },
      strongestArgumentsAgainst: { type: Type.ARRAY, items: { type: Type.STRING } },
    },
    required: [
      'brandDilutionRisks',
      'strategicContradictions',
      'consumerRejectionRisks',
      'comparableExistingCollaborations',
      'capabilityGapsAndMitigationPaths',
      'implementationBarriers',
      'reputationalRisks',
      'commercialWeaknesses',
      'unsupportedGeoAssumptions',
      'strongestArgumentsFor',
      'strongestArgumentsAgainst',
    ],
  };

  const prompt = `${formatBriefForPrompt(brief)}

CONCEPT TO CHALLENGE:
- Concept: ${concept.conceptName} (${brief.primaryBrand} × ${concept.partnerBrand})
- Description: ${concept.description}
- Objective: ${concept.businessObjectiveAddressed}
- Target Audience: ${concept.targetAudience || concept.consumerProblemOrOpportunity}
- Primary Contribution: ${concept.primaryBrandContribution}
- Partner Contribution: ${concept.partnerBrandContribution}
- Additional Info: ${concept.additionalInformation || 'None'}
${
  evaluation
    ? `- Initial Evaluation Weaknesses Noted: ${evaluation.strategicWeaknesses.join('; ')}`
    : ''
}

${formatUserEvidenceForPrompt(null, concept)}

${wrapUntrustedResearch(researchText, sources, claimSupports)}

Execute an impartial, rigorous Devil's Advocate challenge. For capability gaps, explicitly identify realistic pathways (licensing, co-manufacturing, specialist partners, phased pilots) rather than dismissing unconventional ideas reflexively.`;

  const { data, modelUsed } = await runStructuredJson<DevilsAdvocateCritique>(
    prompt,
    SYSTEM_PROMPTS.devilsAdvocate,
    schema,
    (raw) => {
      const obj = raw as Record<string, unknown>;
      const gapsRaw = Array.isArray(obj.capabilityGapsAndMitigationPaths)
        ? obj.capabilityGapsAndMitigationPaths
        : [];
      return {
        generatedAt: new Date().toISOString(),
        modelUsed: '',
        disclaimer:
          'Independent AI adversarial pass for strategic stress-testing; does not constitute independent human or market validation.',
        brandDilutionRisks: asStringArray(obj.brandDilutionRisks),
        strategicContradictions: asStringArray(obj.strategicContradictions),
        consumerRejectionRisks: asStringArray(obj.consumerRejectionRisks),
        comparableExistingCollaborations: asStringArray(obj.comparableExistingCollaborations),
        capabilityGapsAndMitigationPaths: gapsRaw.map((g) => {
          const item = g as Record<string, unknown>;
          return {
            gap: asNonEmptyString(item.gap),
            mitigationOptions: asNonEmptyString(item.mitigationOptions),
          };
        }),
        implementationBarriers: asStringArray(obj.implementationBarriers),
        reputationalRisks: asStringArray(obj.reputationalRisks),
        commercialWeaknesses: asStringArray(obj.commercialWeaknesses),
        unsupportedGeoAssumptions: asStringArray(obj.unsupportedGeoAssumptions),
        strongestArgumentsFor: asStringArray(obj.strongestArgumentsFor),
        strongestArgumentsAgainst: asStringArray(obj.strongestArgumentsAgainst),
        sources,
        researchDisclosure,
      };
    },
    "Devil's Advocate critique",
    ThinkingLevel.MEDIUM
  );

  data.modelUsed = modelUsed;
  console.info(
    `[CollabForgeAI Grounding] devils-advocate-complete ${JSON.stringify({
      conceptId: concept.id,
      sourcesCount: data.sources.length,
      hasDisclosure: Boolean(data.researchDisclosure),
    })}`
  );
  return { critique: data, promptVersion: PROMPT_VERSIONS.devilsAdvocate };
}

// 7. Intelligent Refinement + Full Re-evaluation (V2 Methods & Partner Scopes)
export function assertRefinementScopeCompliance(params: {
  scope: RefinementScope;
  originalPartner: string;
  proposedPartner: string;
}): { partnerChanged: boolean } {
  const check = enforceRefinementPartnerScope(params);
  if (!check.allowed) {
    throw new ApiWorkflowError(
      422,
      'MALFORMED_AI_OUTPUT',
      check.reason ||
        `Refinement scope "${params.scope}" prohibits substituting the partner brand "${params.originalPartner}".`,
      true
    );
  }
  return { partnerChanged: check.partnerChanged };
}

export async function refineConceptAndReevaluate(params: {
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
  sessionId?: string;
  briefId?: string;
}): Promise<{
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
}> {
  const {
    brief: incomingBrief,
    brandProfile: rawBrandProfile,
    concept,
    previousEvaluation,
    method = 'guided',
    scope = 'optimize',
    allowPartnerPivot = false,
    selectedWeaknesses = [],
    feedback = '',
    updatedConstraints = '',
    sessionId,
    briefId,
  } = params;
  const brief = getConceptEffectiveBrief(concept, incomingBrief);
  const conceptPrimaryBrand = getConceptPrimaryBrand(concept, brief.primaryBrand);
  const resolvedBriefId = briefId || concept.briefId || computeBriefFingerprint(brief);
  const { profile: brandProfile } = sanitizeBrandProfileForBrief(rawBrandProfile, brief);

  const validation = validateRefinementRequestInput({
    method,
    hasEvaluation: Boolean(previousEvaluation),
    feedback,
    selectedWeaknesses,
    updatedConstraints,
  });
  if (!validation.valid) {
    throw new ApiWorkflowError(
      400,
      'VALIDATION_ERROR',
      validation.message || 'Invalid refinement request parameters.',
      false
    );
  }

  const schema = {
    type: Type.OBJECT,
    properties: {
      refinedConcept: CONCEPT_ITEM_SCHEMA,
      changeSummary: { type: Type.STRING },
      whyChanged: { type: Type.STRING },
      strategicTradeOffs: { type: Type.ARRAY, items: { type: Type.STRING } },
      evidenceVsConceptChanges: { type: Type.STRING },
    },
    required: [
      'refinedConcept',
      'changeSummary',
      'whyChanged',
      'strategicTradeOffs',
      'evidenceVsConceptChanges',
    ],
  };

  const priorCritiqueSummary = previousEvaluation
    ? `PRIOR EVALUATION WEAKNESSES: ${previousEvaluation.strategicWeaknesses.join('; ')}
${
  previousEvaluation.conditionalFeasibility?.largestUncertainties?.length
    ? `FEASIBILITY UNCERTAINTIES: ${previousEvaluation.conditionalFeasibility.largestUncertainties.join('; ')}`
    : ''
}
${
  previousEvaluation.devilsAdvocate
    ? `DEVIL'S ADVOCATE OBJECTIONS: ${previousEvaluation.devilsAdvocate.strongestArgumentsAgainst.join('; ')}`
    : ''
}`
    : '';

  const scopeRule =
    scope === 'optimize'
      ? `REFINEMENT SCOPE: "optimize" (MANDATORY PARTNER LOCK: Keep partnerBrand strictly as "${concept.partnerBrand}". Do NOT substitute partners. Sharpen execution, economics, value exchange, and validation realism.)`
      : scope === 'reimagine'
        ? `REFINEMENT SCOPE: "reimagine" (MANDATORY PARTNER LOCK: Keep partnerBrand strictly as "${concept.partnerBrand}". Do NOT change the partner brand, even while boldly rethinking format, channel mechanics, or consumer experience.)`
        : allowPartnerPivot
          ? `REFINEMENT SCOPE: "strategic-pivot" (USER-AUTHORIZED PARTNER PIVOT: The user explicitly authorized exploring alternative partners. Partner replacement is permitted if evidence demonstrates "${concept.partnerBrand}" cannot fulfill the brief or feedback requests a new partner; otherwise keep "${concept.partnerBrand}" and pivot the business model/format.)`
          : `REFINEMENT SCOPE: "strategic-pivot" (PARTNER LOCKED - NO PARTNER SWAP AUTHORIZED: The user has NOT authorized changing the partner brand. Keep partnerBrand strictly as "${concept.partnerBrand}" and pivot the business model, product format, or channel architecture instead.)`;

  const methodInstruction =
    method === 'auto'
      ? 'REFINEMENT METHOD: Auto-Refine: systematically resolve the highest-impact evaluation weaknesses, low-rated subcriteria, and Devil’s Advocate objections without requiring manual user copy.'
      : `REFINEMENT METHOD: Guided Refinement: prioritize the user’s selected focus weaknesses and explicit instructions.`;

  const refinePrompt = `${formatBriefForPrompt(brief)}

${formatProfileForPrompt(brandProfile)}

EXISTING CONCEPT (v${concept.versionNumber}):
- Concept Name: ${concept.conceptName}
- Partner Brand: ${concept.partnerBrand}
- Type: ${concept.collaborationType} | Tier: ${concept.riskTier}
- Description: ${concept.description}
- Objective Addressed: ${concept.businessObjectiveAddressed}
- Consumer Problem/Opportunity: ${concept.consumerProblemOrOpportunity}
- Primary Contribution: ${concept.primaryBrandContribution}
- Partner Contribution: ${concept.partnerBrandContribution}
- Creative Connection: ${concept.creativeConnectionExplanation}
- Additional Resources / Partners Required: ${concept.additionalResourcesRequired || 'None explicitly flagged'}

${priorCritiqueSummary}

${scopeRule}
${methodInstruction}

SELECTED WEAKNESSES TO ADDRESS:
${selectedWeaknesses.length > 0 ? selectedWeaknesses.map((w) => `- ${w}`).join('\n') : 'None specifically selected; address top documented gaps.'}

USER REFINEMENT FEEDBACK:
${feedback.trim() || 'No free-text feedback supplied.'}

UPDATED CONSTRAINTS:
${updatedConstraints.trim() || 'None'}

${formatUserEvidenceForPrompt(brandProfile, concept)}

Revise the concept thoughtfully, obeying the exact REFINEMENT SCOPE above and explicitly documenting strategic trade-offs.`;

  const runRefinementCall = async (extraDirective = '') =>
    runStructuredJson<{
      refinedConcept: CollaborationConcept;
      changeSummary: string;
      whyChanged: string;
      strategicTradeOffs: string[];
      evidenceVsConceptChanges: string;
    }>(
      extraDirective ? `${refinePrompt}\n\nSTRICT CORRECTION REQUIRED: ${extraDirective}` : refinePrompt,
      SYSTEM_PROMPTS.refinement,
      schema,
      (raw) => {
        const obj = raw as Record<string, unknown>;
        const parsed = parseConceptItem(
          obj.refinedConcept,
          concept.sources,
          concept.techniqueUsed,
          undefined,
          {
            groundedResearchEnabled: true,
            researchFailed: false,
            totalSourcesCount: concept.sources.length,
          }
        );
        parsed.id = concept.id;
        parsed.primaryBrand = conceptPrimaryBrand;
        parsed.sessionId = sessionId || concept.sessionId;
        parsed.briefId = resolvedBriefId;
        parsed.briefSnapshot = concept.briefSnapshot
          ? createBriefSnapshot(concept.briefSnapshot)
          : createBriefSnapshot(brief);
        parsed.sourceOrigin = concept.sourceOrigin;
        parsed.ideationMode =
          concept.ideationMode ||
          (concept.sourceOrigin === 'human-supplied'
            ? 'human-led'
            : concept.sourceOrigin === 'collaborative'
              ? 'collaborative'
              : 'ai-led');
        parsed.targetAudience = concept.targetAudience;
        parsed.additionalInformation = concept.additionalInformation;
        parsed.userEvidence = concept.userEvidence;
        parsed.creativeIntentOriginal = concept.creativeIntentOriginal;
        parsed.creativeIntentPreservationNote = concept.creativeIntentPreservationNote;
        parsed.collaborativeChallenges = concept.collaborativeChallenges;
        parsed.hasManualEdits = concept.hasManualEdits;
        parsed.versionNumber = concept.versionNumber + 1;
        parsed.selectedForEvaluation = true;
        parsed.contributions = [
          ...(concept.contributions || []),
          {
            id: `contrib-ref-${crypto.randomBytes(3).toString('hex')}`,
            actor: 'ai',
            mode: parsed.ideationMode,
            action: `ai-refinement-${method}-${scope}`,
            summary: asNonEmptyString(
              obj.changeSummary,
              `Refined via ${method} (${scope} scope).`
            ),
            timestamp: new Date().toISOString(),
          },
        ];

        return {
          refinedConcept: parsed,
          changeSummary: asNonEmptyString(obj.changeSummary),
          whyChanged: asNonEmptyString(obj.whyChanged),
          strategicTradeOffs: asStringArray(obj.strategicTradeOffs),
          evidenceVsConceptChanges: asNonEmptyString(
            obj.evidenceVsConceptChanges,
            'Score shifts reflect concept modifications evaluated against grounded market evidence.'
          ),
        };
      },
      'intelligent concept refinement',
      ThinkingLevel.MEDIUM
    );

  let { data } = await runRefinementCall();
  let scopeCheck = enforceRefinementPartnerScope({
    scope,
    originalPartner: concept.partnerBrand,
    proposedPartner: data.refinedConcept.partnerBrand,
    allowPartnerPivot,
  });

  if (!scopeCheck.allowed) {
    // One strict corrective pass locking the original partner brand before throwing
    const retry = await runRefinementCall(
      `Your previous draft replaced "${concept.partnerBrand}" with "${data.refinedConcept.partnerBrand}". Under "${scope}" scope${
        scope === 'strategic-pivot' && !allowPartnerPivot
          ? ' without partner-pivot authorization'
          : ''
      }, partnerBrand MUST remain "${concept.partnerBrand}". Rewrite the refinement keeping "${concept.partnerBrand}" strictly.`
    );
    data = retry.data;
    scopeCheck = enforceRefinementPartnerScope({
      scope,
      originalPartner: concept.partnerBrand,
      proposedPartner: data.refinedConcept.partnerBrand,
      allowPartnerPivot,
    });
    if (!scopeCheck.allowed) {
      throw new ApiWorkflowError(
        422,
        'MALFORMED_AI_OUTPUT',
        scopeCheck.reason ||
          `Refinement under "${scope}" scope attempted an unauthorized partner substitution.`,
        true
      );
    }
  }

  // Run full independent re-evaluation on the revised concept using the exact same rubric
  const { evaluation: newEvaluation } = await evaluateConcept({
    brief,
    brandProfile,
    concept: data.refinedConcept,
    sessionId: sessionId || concept.sessionId,
    briefId: resolvedBriefId,
  });

  // Preserve verified citations and merge newly discovered relevant sources for the refined concept
  const relevantEvalSources = selectConceptSources([], newEvaluation.sources, {
    partnerBrand: data.refinedConcept.partnerBrand,
    comparableExistingCollaborations: data.refinedConcept.comparableExistingCollaborations,
  });
  const seenUrls = new Set(data.refinedConcept.sources.map((s) => s.url));
  const mergedConceptSources = [...data.refinedConcept.sources];
  for (const s of relevantEvalSources) {
    if (!seenUrls.has(s.url)) {
      seenUrls.add(s.url);
      mergedConceptSources.push({
        ...s,
        id: `SRC-${mergedConceptSources.length + 1}`,
      });
    }
  }
  data.refinedConcept.sources = mergedConceptSources;

  return {
    ...data,
    newEvaluation,
    partnerChanged: scopeCheck.partnerChanged,
    scopeApplied: scope,
    methodApplied: method,
    promptVersion: PROMPT_VERSIONS.refinement,
  };
}

// 8. Concept Studio Partial Prototype
export async function generateConceptPrototype(params: {
  brief: BusinessBrief;
  brandProfile: BrandIntelligenceProfile | null;
  concept: CollaborationConcept;
  evaluation?: ConceptEvaluation;
  sessionId?: string;
  briefId?: string;
}): Promise<{ prototype: ConceptPrototype; promptVersion: string }> {
  const {
    brief: incomingBrief,
    brandProfile: rawBrandProfile,
    concept,
    evaluation,
    sessionId,
    briefId,
  } = params;
  const brief = getConceptEffectiveBrief(concept, incomingBrief);
  const conceptPrimaryBrand = getConceptPrimaryBrand(concept, brief.primaryBrand);
  const resolvedBriefId = briefId || concept.briefId || computeBriefFingerprint(brief);
  const { profile: brandProfile } = sanitizeBrandProfileForBrief(rawBrandProfile, brief);

  const schema = {
    type: Type.OBJECT,
    properties: {
      conceptName: { type: Type.STRING },
      valueProposition: { type: Type.STRING },
      targetPersona: {
        type: Type.OBJECT,
        properties: {
          name: { type: Type.STRING },
          profile: { type: Type.STRING },
          coreMotivations: { type: Type.ARRAY, items: { type: Type.STRING } },
          painPoints: { type: Type.ARRAY, items: { type: Type.STRING } },
        },
        required: ['name', 'profile', 'coreMotivations', 'painPoints'],
      },
      consumerProblemAddressed: { type: Type.STRING },
      offeringDescription: { type: Type.STRING },
      coreFeatures: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            mechanism: { type: Type.STRING },
            benefit: { type: Type.STRING },
          },
          required: ['title', 'mechanism', 'benefit'],
        },
      },
      customerJourney: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            stageNumber: { type: Type.INTEGER },
            stageName: { type: Type.STRING },
            consumerAction: { type: Type.STRING },
            frontstageTouchpoint: { type: Type.STRING },
            backstagePartnerOperations: { type: Type.STRING },
            valueDelivered: { type: Type.STRING },
          },
          required: [
            'stageNumber',
            'stageName',
            'consumerAction',
            'frontstageTouchpoint',
            'backstagePartnerOperations',
            'valueDelivered',
          ],
        },
      },
      stepByStepInteraction: { type: Type.ARRAY, items: { type: Type.STRING } },
      partnerRoles: {
        type: Type.OBJECT,
        properties: {
          primaryBrandContributions: { type: Type.ARRAY, items: { type: Type.STRING } },
          primaryBrandBenefits: { type: Type.ARRAY, items: { type: Type.STRING } },
          partnerBrandContributions: { type: Type.ARRAY, items: { type: Type.STRING } },
          partnerBrandBenefits: { type: Type.ARRAY, items: { type: Type.STRING } },
        },
        required: [
          'primaryBrandContributions',
          'primaryBrandBenefits',
          'partnerBrandContributions',
          'partnerBrandBenefits',
        ],
      },
      resourceAndPartnershipRequirements: { type: Type.ARRAY, items: { type: Type.STRING } },
      brandPositioningImplications: { type: Type.STRING },
      commercialConsiderations: { type: Type.STRING },
      implementationRoadmap: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            phase: { type: Type.STRING },
            timeframe: { type: Type.STRING },
            milestones: { type: Type.ARRAY, items: { type: Type.STRING } },
          },
          required: ['phase', 'timeframe', 'milestones'],
        },
      },
      risksAndAssumptions: { type: Type.ARRAY, items: { type: Type.STRING } },
      recommendedValidationMethods: { type: Type.ARRAY, items: { type: Type.STRING } },
      geoOpportunities: {
        type: Type.OBJECT,
        properties: {
          consumerDiscoveryQueries: { type: Type.ARRAY, items: { type: Type.STRING } },
          potentialNewBrandAssociations: { type: Type.ARRAY, items: { type: Type.STRING } },
          credibleContentAssets: { type: Type.ARRAY, items: { type: Type.STRING } },
          thirdPartyAuthorityOpportunities: { type: Type.ARRAY, items: { type: Type.STRING } },
          proposedTestingMethods: { type: Type.ARRAY, items: { type: Type.STRING } },
        },
        required: [
          'consumerDiscoveryQueries',
          'potentialNewBrandAssociations',
          'credibleContentAssets',
          'thirdPartyAuthorityOpportunities',
          'proposedTestingMethods',
        ],
      },
    },
    required: [
      'conceptName',
      'valueProposition',
      'targetPersona',
      'consumerProblemAddressed',
      'offeringDescription',
      'coreFeatures',
      'customerJourney',
      'stepByStepInteraction',
      'partnerRoles',
      'resourceAndPartnershipRequirements',
      'brandPositioningImplications',
      'commercialConsiderations',
      'implementationRoadmap',
      'risksAndAssumptions',
      'recommendedValidationMethods',
      'geoOpportunities',
    ],
  };

  const prompt = `${formatBriefForPrompt(brief)}

${formatProfileForPrompt(brandProfile)}

SELECTED COLLABORATION CONCEPT (v${concept.versionNumber}):
- Concept Name: ${concept.conceptName}
- Partner Brand: ${concept.partnerBrand}
- Type: ${concept.collaborationType} | Tier: ${concept.riskTier}
- Description: ${concept.description}
- Target Audience: ${concept.targetAudience || concept.consumerProblemOrOpportunity}
- Primary Brand Contribution: ${concept.primaryBrandContribution}
- Partner Brand Contribution: ${concept.partnerBrandContribution}
- Creative Connection: ${concept.creativeConnectionExplanation}
- Additional Info: ${concept.additionalInformation || 'None'}
${
  evaluation
    ? `- Evaluation Validation Steps: ${evaluation.recommendedValidationSteps.join('; ')}`
    : ''
}

${formatUserEvidenceForPrompt(brandProfile, concept)}

Build an operational, concrete partial prototype demonstrating exactly how consumers discover, experience, and derive value from this collaboration, plus a 5-stage Service Blueprint and hypothetical GEO Opportunities.`;

  const { data, modelUsed } = await runStructuredJson<ConceptPrototype>(
    prompt,
    SYSTEM_PROMPTS.conceptPrototype,
    schema,
    (raw) => {
      const obj = raw as Record<string, unknown>;
      const persona = (obj.targetPersona || {}) as Record<string, unknown>;
      const roles = (obj.partnerRoles || {}) as Record<string, unknown>;
      const geo = (obj.geoOpportunities || {}) as Record<string, unknown>;

      const featuresRaw = Array.isArray(obj.coreFeatures) ? obj.coreFeatures : [];
      const journeyRaw = Array.isArray(obj.customerJourney) ? obj.customerJourney : [];
      const roadmapRaw = Array.isArray(obj.implementationRoadmap) ? obj.implementationRoadmap : [];

      return {
        conceptId: concept.id,
        primaryBrand: conceptPrimaryBrand,
        partnerBrand: concept.partnerBrand,
        sessionId: sessionId || concept.sessionId,
        briefId: resolvedBriefId,
        versionNumber: concept.versionNumber,
        generatedAt: new Date().toISOString(),
        modelUsed: '',
        conceptName: asNonEmptyString(obj.conceptName, concept.conceptName),
        valueProposition: asNonEmptyString(obj.valueProposition),
        targetPersona: {
          name: asNonEmptyString(persona.name, 'Primary Target Persona'),
          profile: asNonEmptyString(persona.profile),
          coreMotivations: asStringArray(persona.coreMotivations),
          painPoints: asStringArray(persona.painPoints),
        },
        consumerProblemAddressed: asNonEmptyString(
          obj.consumerProblemAddressed,
          concept.consumerProblemOrOpportunity
        ),
        offeringDescription: asNonEmptyString(obj.offeringDescription, concept.description),
        coreFeatures: featuresRaw.map((f) => {
          const item = f as Record<string, unknown>;
          return {
            title: asNonEmptyString(item.title),
            mechanism: asNonEmptyString(item.mechanism),
            benefit: asNonEmptyString(item.benefit),
          };
        }),
        customerJourney: journeyRaw.map((j, idx) => {
          const item = j as Record<string, unknown>;
          return {
            stageNumber: typeof item.stageNumber === 'number' ? item.stageNumber : idx + 1,
            stageName: asNonEmptyString(item.stageName, `Stage ${idx + 1}`),
            consumerAction: asNonEmptyString(item.consumerAction),
            frontstageTouchpoint: asNonEmptyString(item.frontstageTouchpoint),
            backstagePartnerOperations: asNonEmptyString(item.backstagePartnerOperations),
            valueDelivered: asNonEmptyString(item.valueDelivered),
          };
        }),
        stepByStepInteraction: asStringArray(obj.stepByStepInteraction),
        partnerRoles: {
          primaryBrandContributions: asStringArray(roles.primaryBrandContributions),
          primaryBrandBenefits: asStringArray(roles.primaryBrandBenefits),
          partnerBrandContributions: asStringArray(roles.partnerBrandContributions),
          partnerBrandBenefits: asStringArray(roles.partnerBrandBenefits),
        },
        resourceAndPartnershipRequirements: asStringArray(obj.resourceAndPartnershipRequirements),
        brandPositioningImplications: asNonEmptyString(obj.brandPositioningImplications),
        commercialConsiderations: asNonEmptyString(obj.commercialConsiderations),
        implementationRoadmap: roadmapRaw.map((r) => {
          const item = r as Record<string, unknown>;
          return {
            phase: asNonEmptyString(item.phase),
            timeframe: asNonEmptyString(item.timeframe),
            milestones: asStringArray(item.milestones),
          };
        }),
        risksAndAssumptions: asStringArray(obj.risksAndAssumptions),
        recommendedValidationMethods: asStringArray(obj.recommendedValidationMethods),
        geoOpportunities: {
          disclaimer:
            'Hypothetical GEO opportunities only. Proposed partnerships and content assets do not guarantee inclusion or ranking in generative AI answers without post-launch empirical testing.',
          consumerDiscoveryQueries: asStringArray(geo.consumerDiscoveryQueries),
          potentialNewBrandAssociations: asStringArray(geo.potentialNewBrandAssociations),
          credibleContentAssets: asStringArray(geo.credibleContentAssets),
          thirdPartyAuthorityOpportunities: asStringArray(geo.thirdPartyAuthorityOpportunities),
          proposedTestingMethods: asStringArray(geo.proposedTestingMethods),
        },
      };
    },
    'concept studio prototyping',
    ThinkingLevel.MEDIUM
  );

  data.modelUsed = modelUsed;
  return { prototype: data, promptVersion: PROMPT_VERSIONS.conceptPrototype };
}

// 9. Executive Report Synthesis
export async function generateReportExecutiveSummary(params: {
  brief: BusinessBrief;
  concept?: CollaborationConcept;
  evaluation?: ConceptEvaluation;
  sessionId?: string;
  briefId?: string;
}): Promise<{ summary: string; modelUsed: string; promptVersion: string }> {
  const { brief: incomingBrief, concept, evaluation, sessionId, briefId } = params;
  const brief = concept ? getConceptEffectiveBrief(concept, incomingBrief) : incomingBrief;
  const conceptPrimaryBrand = concept
    ? getConceptPrimaryBrand(concept, brief.primaryBrand)
    : brief.primaryBrand;
  const schema = {
    type: Type.OBJECT,
    properties: {
      executiveSummary: { type: Type.STRING },
    },
    required: ['executiveSummary'],
  };

  const prompt = `${formatBriefForPrompt(brief, { sessionId, briefId })}

SELECTED CONCEPT: ${concept ? `${concept.conceptName} (${conceptPrimaryBrand} × ${concept.partnerBrand})` : 'None selected'}
${concept ? `Description: ${concept.description}` : ''}
${
  evaluation
    ? `Confidence: ${evaluation.confidence.level}. Strengths: ${evaluation.strategicStrengths.join('; ')}. Weaknesses: ${evaluation.strategicWeaknesses.join('; ')}.`
    : ''
}

Write a clear, sober 2 to 3 paragraph Executive Summary suitable for a senior brand leadership report.`;

  const { data, modelUsed } = await runStructuredJson<string>(
    prompt,
    SYSTEM_PROMPTS.reportSummary,
    schema,
    (raw) => asNonEmptyString((raw as Record<string, unknown>).executiveSummary),
    'strategy report summary',
    ThinkingLevel.LOW
  );

  return {
    summary: data,
    modelUsed,
    promptVersion: PROMPT_VERSIONS.reportSummary,
  };
}

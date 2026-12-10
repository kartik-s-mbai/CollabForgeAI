import crypto from 'node:crypto';
import { ThinkingLevel, Type } from '@google/genai';
import { EVALUATION_RUBRIC, RUBRIC_VERSION, TECHNIQUE_METADATA } from '../src/core/rubric.ts';
import { validateSubcriterionRating } from '../src/core/scoring.ts';
import type {
  BrandIntelligenceProfile,
  BusinessBrief,
  CollaborationConcept,
  CollaborationType,
  ConceptContribution,
  ConceptEvaluation,
  ConceptPrototype,
  CreativityTechniqueId,
  CriterionAssessment,
  CriterionId,
  DevilsAdvocateCritique,
  DiscoveryQuestion,
  EvidenceClassification,
  GroundedSource,
  RiskTier,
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
        item.url ? ` — URL: ${item.url}` : ''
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

function formatBriefForPrompt(brief: BusinessBrief): string {
  return `BUSINESS BRIEF:
- Primary Brand: ${brief.primaryBrand}
- Preferred Partner: ${brief.preferredPartnerUnknown ? 'Unknown / Open to discovery' : brief.preferredPartner || 'None specified'}
- Business Objective: ${brief.businessObjective}
- Target Audience: ${brief.targetAudienceUnknown ? 'Unknown / Needs research' : brief.targetAudience || 'Not specified'}
- Geographic Market: ${brief.geographicMarketUnknown ? 'Unknown / Global or open' : brief.geographicMarket || 'Not specified'}
- Budget Range: ${brief.budgetRange || 'Unknown'} (Flexibility: ${brief.budgetFlexibility})
- Risk Tolerance: ${brief.riskTolerance}
- Desired Collaboration Type: ${brief.collaborationType}
- Brand Values & Non-Negotiable Constraints: ${brief.brandValuesAndConstraints || 'None specified'}
- Additional Context: ${brief.additionalContext || 'None'}`;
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
    businessObjective,
    targetAudience: asNonEmptyString(b.targetAudience),
    targetAudienceUnknown: Boolean(b.targetAudienceUnknown),
    geographicMarket: asNonEmptyString(b.geographicMarket),
    geographicMarketUnknown: Boolean(b.geographicMarketUnknown),
    budgetRange: asNonEmptyString(b.budgetRange),
    budgetFlexibility:
      b.budgetFlexibility === 'strict' ||
      b.budgetFlexibility === 'moderate' ||
      b.budgetFlexibility === 'flexible'
        ? b.budgetFlexibility
        : 'unknown',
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
  brief: BusinessBrief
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
    `Analyze this partial business brief and generate 3-5 high-leverage follow-up questions that expose missing strategic info, conflicting goals, or ambiguity—without repeating anything already clearly answered:\n\n${formatBriefForPrompt(brief)}`,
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
  discoveryQuestions: DiscoveryQuestion[]
): Promise<{ profile: BrandIntelligenceProfile; promptVersion: string }> {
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
${formatBriefForPrompt(brief)}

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
    researchOutput = await runGroundedResearch(
      researchPrompt,
      SYSTEM_PROMPTS.brandResearchGrounded,
      'brand intelligence research',
      { fallbackQueries }
    );
  } catch (err) {
    // Hard auth/quota errors must surface cleanly; allow explicit research-degraded disclosure only if not a key/quota error
    if (
      err instanceof ApiWorkflowError &&
      ['MISSING_API_KEY', 'INVALID_API_KEY', 'QUOTA_EXCEEDED', 'MODEL_UNAVAILABLE'].includes(
        err.payload.code
      )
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

Synthesize the Brand Intelligence Profile JSON. Detect 1–3 genuine strategic contradictions or creative tensions between the brief's objectives/constraints and the brand's reality, framing each as a creative opportunity.`;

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
    creativeConnectionExplanation: { type: Type.STRING },
    potentialStrategicValue: { type: Type.STRING },
    preliminaryRisksAndAssumptions: { type: Type.ARRAY, items: { type: Type.STRING } },
    comparableExistingCollaborations: { type: Type.ARRAY, items: { type: Type.STRING } },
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
    'creativeConnectionExplanation',
    'potentialStrategicValue',
    'preliminaryRisksAndAssumptions',
    'comparableExistingCollaborations',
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

function parseConceptItem(
  raw: unknown,
  sources: GroundedSource[],
  forcedTechnique?: CreativityTechniqueId,
  forcedTier?: RiskTier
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

  const tech: CreativityTechniqueId =
    forcedTechnique && forcedTechnique !== 'adaptive-combined'
      ? forcedTechnique
      : item.techniqueUsed === 'forced-association' ||
          item.techniqueUsed === 'conceptual-blending' ||
          item.techniqueUsed === 'analogical-thinking' ||
          item.techniqueUsed === 'assumption-reversal' ||
          item.techniqueUsed === 'baseline-direct'
        ? item.techniqueUsed
        : 'conceptual-blending';

  const partnerBrandName = asNonEmptyString(item.partnerBrand, 'Unnamed Partner');
  const comparables = asStringArray(item.comparableExistingCollaborations);
  const conceptSources = selectConceptSources(item.sourceIds, sources, {
    partnerBrand: partnerBrandName,
    comparableExistingCollaborations: comparables,
  });

  const now = new Date().toISOString();
  const initialContrib: ConceptContribution = {
    id: `contrib-${crypto.randomBytes(4).toString('hex')}`,
    actor: 'ai',
    mode: 'ai-led',
    action: 'initial-generation',
    summary: `Generated via ${TECHNIQUE_METADATA[tech]?.shortLabel || tech} (${tier} tier)`,
    timestamp: now,
  };

  return {
    id: `concept-${crypto.randomBytes(4).toString('hex')}`,
    isHypothetical: true,
    sourceOrigin: 'ai-generated',
    ideationMode: 'ai-led',
    partnerBrand: asNonEmptyString(item.partnerBrand, 'Unnamed Partner'),
    conceptName: asNonEmptyString(item.conceptName, 'Untitled Concept'),
    collaborationType: colType,
    riskTier: tier,
    description: asNonEmptyString(item.description),
    businessObjectiveAddressed: asNonEmptyString(item.businessObjectiveAddressed),
    consumerProblemOrOpportunity: asNonEmptyString(item.consumerProblemOrOpportunity),
    primaryBrandContribution: asNonEmptyString(item.primaryBrandContribution),
    partnerBrandContribution: asNonEmptyString(item.partnerBrandContribution),
    techniqueUsed: tech,
    creativeConnectionExplanation: asNonEmptyString(item.creativeConnectionExplanation),
    potentialStrategicValue: asNonEmptyString(item.potentialStrategicValue),
    preliminaryRisksAndAssumptions: asStringArray(item.preliminaryRisksAndAssumptions),
    comparableExistingCollaborations: asStringArray(item.comparableExistingCollaborations),
    sources: conceptSources,
    contributions: [initialContrib],
    versionNumber: 1,
    createdAt: now,
  };
}

// 3 & 4. Technique Selection + Collaboration Portfolio Generation (supports Adaptive, Single Technique, Baseline, and Individual Regeneration)
export async function generateCollaborationPortfolio(params: {
  brief: BusinessBrief;
  brandProfile: BrandIntelligenceProfile | null;
  techniques: CreativityTechniqueId[];
  suggestedPartner?: string;
  count?: number;
  regenerateTier?: RiskTier;
  excludePartners?: string[];
  groundedResearch?: boolean;
}): Promise<{
  concepts: CollaborationConcept[];
  techniqueRationale: string;
  recommendedTechniques: CreativityTechniqueId[];
  modelUsed: string;
  promptVersion: string;
  sources: GroundedSource[];
  researchFailed: boolean;
  researchDisclosure?: string;
}> {
  const {
    brief,
    brandProfile,
    techniques,
    suggestedPartner = '',
    count = 6,
    regenerateTier,
    excludePartners = [],
    groundedResearch = true,
  } = params;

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
      const targetPartner =
        suggestedPartner.trim() ||
        (!brief.preferredPartnerUnknown && brief.preferredPartner ? brief.preferredPartner.trim() : '');
      const precedentPrompt = `Search the live web for real-world brand collaborations, strategic partnerships, and complementary brand candidates for "${brief.primaryBrand}"${
        targetPartner ? ` and "${targetPartner}"` : ''
      } aligned with the objective: ${brief.businessObjective}.
Retrieve verifiable information on:
1. Documented existing collaborations involving "${brief.primaryBrand}"${targetPartner ? ` or "${targetPartner}"` : ''} (so we avoid duplicating existing activations).
2. Real complementary partner brands in adjacent or cultural/design/sustainability/experience categories${brief.brandValuesAndConstraints ? ` respecting: ${brief.brandValuesAndConstraints}` : ''}.
3. Notable cross-industry brand collaboration precedents serving similar audiences.`;

      const fallbackQueries = [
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
        { fallbackQueries }
      );
      researchText = res.researchText;
      sources = res.sources;
      claimSupports = res.claimSupports;
      researchFailed = res.researchFailed;
      researchDisclosure = res.disclosure;
    } catch (err) {
      if (
        err instanceof ApiWorkflowError &&
        ['MISSING_API_KEY', 'INVALID_API_KEY', 'QUOTA_EXCEEDED', 'MODEL_UNAVAILABLE'].includes(
          err.payload.code
        )
      ) {
        throw err;
      }
      researchFailed = true;
      researchDisclosure =
        'Precedent web search unavailable; evaluate originality and brand facts cautiously.';
      researchText = researchDisclosure;
    }
  }

  const partnerConstraint = suggestedPartner.trim()
    ? `USER SUGGESTED PARTNER FOCUS: Incorporate or prioritize "${suggestedPartner.trim()}" where strategically strong.`
    : !brief.preferredPartnerUnknown && brief.preferredPartner
      ? `BRIEF PREFERRED PARTNER: Consider "${brief.preferredPartner}" as at least one partner option alongside broader discovery.`
      : '';

  const exclusionInstruction =
    excludePartners.length > 0
      ? `AVOID REPEATING THESE ALREADY GENERATED/REJECTED PARTNERS: ${excludePartners.join(', ')}.`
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

  const prompt = `${formatBriefForPrompt(brief)}

${formatProfileForPrompt(brandProfile)}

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

  const { data, modelUsed } = await runStructuredJson<{
    concepts: CollaborationConcept[];
    techniqueRationale: string;
    recommendedTechniques: CreativityTechniqueId[];
  }>(
    prompt,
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
      const concepts = obj.concepts
        .slice(0, regenerateTier ? 1 : count)
        .map((c) => parseConceptItem(c, sources, forcedTech, regenerateTier));

      const recTechs = asStringArray(obj.recommendedTechniques).filter(
        (t): t is CreativityTechniqueId =>
          t === 'forced-association' ||
          t === 'conceptual-blending' ||
          t === 'analogical-thinking' ||
          t === 'assumption-reversal'
      );

      return {
        concepts,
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

  console.info(
    `[CollabForgeAI Grounding] portfolio-concepts-generated ${JSON.stringify({
      conceptsCount: data.concepts.length,
      conceptsWithSourcesCount: data.concepts.filter((c) => c.sources.length > 0).length,
      portfolioSourcesCount: sources.length,
      researchFailed,
    })}`
  );

  return {
    ...data,
    modelUsed,
    promptVersion: isBaseline
      ? PROMPT_VERSIONS.baselineGeneration
      : PROMPT_VERSIONS.ideaGeneration,
    sources,
    researchFailed,
    researchDisclosure,
  };
}

// 4B. Collaborative Ideation — Step 1: Targeted Follow-Up Questions
export async function generateCollaborativeQuestions(params: {
  brief: BusinessBrief;
  brandProfile: BrandIntelligenceProfile | null;
  draft: CollaborativeDraftInput;
}): Promise<{ questions: DiscoveryQuestion[]; modelUsed: string; promptVersion: string }> {
  const { brief, brandProfile, draft } = params;
  const initialDirection = asNonEmptyString(draft.initialDirection);
  const partnerBrand = asNonEmptyString(draft.partnerBrand);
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
    `${formatBriefForPrompt(brief)}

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

// 4C. Collaborative Ideation — Step 2: Expand, Challenge & Preserve Creative Intent
export async function expandCollaborativeConcept(params: {
  brief: BusinessBrief;
  brandProfile: BrandIntelligenceProfile | null;
  draft: CollaborativeDraftInput;
  followUpAnswers: DiscoveryQuestion[];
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
  const { brief, brandProfile, draft, followUpAnswers } = params;
  const initialDirection = asNonEmptyString(draft.initialDirection);
  const partnerBrand = asNonEmptyString(draft.partnerBrand);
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
      { fallbackQueries }
    );
    researchText = res.researchText;
    sources = res.sources;
    claimSupports = res.claimSupports;
    researchFailed = res.researchFailed;
    researchDisclosure = res.disclosure;
  } catch (err) {
    if (
      err instanceof ApiWorkflowError &&
      ['MISSING_API_KEY', 'INVALID_API_KEY', 'QUOTA_EXCEEDED', 'MODEL_UNAVAILABLE'].includes(
        err.payload.code
      )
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

Expand and operationally sharpen this collaboration concept while preserving the strategist's original creative intent. Surface 2–4 constructive strategic challenges in "challenges", and explain how creative intent was honored in "creativeIntentPreservationNote".`;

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
        draft.riskTier
      );
      if (partnerBrand) {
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
      parsed.creativeIntentOriginal = initialDirection || `${partnerBrand} — ${conceptName}`;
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

      return {
        concept: parsed,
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
- Additional Strategist Notes: ${concept.additionalInformation || 'None'}
- Risks/Assumptions Noted: ${concept.preliminaryRisksAndAssumptions.join('; ') || 'None'}

${formatUserEvidenceForPrompt(brandProfile, concept)}

${wrapUntrustedResearch(researchText, sources, claimSupports)}

Evaluate all 6 criteria and all 18 subcriteria rigorously using the exact subcriterion IDs from the rubric. Do NOT calculate overall percentages—return exact subcriterion ratings ("0".."4" or "N/A") and evidence-grounded explanations.`;
}

// 5. Evidence-Based Strategic Evaluation (Grounded Research + 18-Subcriterion Structured Rubric)
export async function evaluateConcept(params: {
  brief: BusinessBrief;
  brandProfile: BrandIntelligenceProfile | null;
  concept: CollaborationConcept;
}): Promise<{ evaluation: ConceptEvaluation; promptVersion: string }> {
  const { brief, brandProfile, concept } = params;

  const researchPrompt = `Search the live web for factual due-diligence evidence regarding "${brief.primaryBrand}" and "${concept.partnerBrand}" to inform an evaluation of a proposed ${concept.collaborationType} partnership:

1. "${concept.partnerBrand}" brand positioning, core products/services, operational capabilities, target consumers, and recent strategic news.
2. Existing or past collaborations involving "${brief.primaryBrand}" or "${concept.partnerBrand}", plus comparable cross-industry partnerships.
3. Consumer demand, market trends, or industry evidence related to: ${concept.consumerProblemOrOpportunity}.
4. Potential capability gaps, regulatory or supply hurdles, or brand dilution controversies involving "${brief.primaryBrand}" or "${concept.partnerBrand}".`;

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
      { fallbackQueries }
    );
    researchText = res.researchText;
    sources = res.sources;
    claimSupports = res.claimSupports;
    researchDisclosure = res.disclosure;
  } catch (err) {
    if (
      err instanceof ApiWorkflowError &&
      ['MISSING_API_KEY', 'INVALID_API_KEY', 'QUOTA_EXCEEDED', 'MODEL_UNAVAILABLE'].includes(
        err.payload.code
      )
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
    },
    required: [
      'criteria',
      'confidence',
      'strategicStrengths',
      'strategicWeaknesses',
      'recommendedValidationSteps',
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

      return {
        conceptId: concept.id,
        versionNumber: concept.versionNumber,
        evaluatedAt: new Date().toISOString(),
        modelUsed: '',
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
        strategicStrengths: asStringArray(obj.strategicStrengths),
        strategicWeaknesses: asStringArray(obj.strategicWeaknesses),
        recommendedValidationSteps: asStringArray(obj.recommendedValidationSteps),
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
  const allSubs = data.criteria.flatMap((c) => c.subcriteria);
  console.info(
    `[CollabForgeAI Grounding] evaluation-complete ${JSON.stringify({
      conceptId: concept.id,
      sourcesCount: data.sources.length,
      totalSubcriteria: allSubs.length,
      naRatingsCount: allSubs.filter((s) => s.rating === null).length,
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

  return {
    newSourcesAddedCount,
    evaluation: {
      ...existingEvaluation,
      versionNumber: conceptVersion,
      evaluatedAt: new Date().toISOString(),
      modelUsed: modelUsed || existingEvaluation.modelUsed,
      criteria: nextCriteria,
      confidence: confidenceUpdate || existingEvaluation.confidence,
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

// 5B. Targeted Single-Criterion Reassessment (avoids re-running all 18 subcriteria)
export async function reassessSingleCriterion(params: {
  brief: BusinessBrief;
  brandProfile: BrandIntelligenceProfile | null;
  concept: CollaborationConcept;
  existingEvaluation: ConceptEvaluation;
  criterionId: CriterionId;
}): Promise<{
  evaluation: ConceptEvaluation;
  reassessedCriterionId: CriterionId;
  newSourcesAddedCount: number;
  promptVersion: string;
}> {
  const { brief, brandProfile, concept, existingEvaluation, criterionId } = params;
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

  const researchPrompt = `Search the live web for targeted evidence specifically to assess "${rubricDef.label}" (${rubricDef.description}) for a proposed ${concept.collaborationType} collaboration between "${brief.primaryBrand}" and "${concept.partnerBrand}" ("${concept.conceptName}").

Focus queries specifically on resolving these gaps:
${priorGapSummary}

Concept details:
- Description: ${concept.description}
- Objective: ${concept.businessObjectiveAddressed}
- Target Audience: ${concept.targetAudience || concept.consumerProblemOrOpportunity}`;

  const fallbackQueries = [
    `"${concept.partnerBrand}" "${rubricDef.label}" "${brief.primaryBrand}"`,
    `"${concept.partnerBrand}" ${rubricDef.id === 'commercialPotential' ? 'revenue pricing business model partnerships' : rubricDef.id === 'feasibility' ? 'manufacturing operations licensing supply chain' : 'collaborations consumer perception'}`,
  ];

  let newSources: GroundedSource[] = [];
  let researchText = '';
  let claimSupports: Array<{ claimText: string; sourceIds: string[] }> = [];

  try {
    const res = await runGroundedResearch(
      researchPrompt,
      SYSTEM_PROMPTS.evaluationResearchGrounded,
      `targeted reassessment research (${criterionId})`,
      { fallbackQueries }
    );
    researchText = res.researchText;
    newSources = res.sources;
    claimSupports = res.claimSupports;
  } catch (err) {
    if (
      err instanceof ApiWorkflowError &&
      ['MISSING_API_KEY', 'INVALID_API_KEY', 'QUOTA_EXCEEDED', 'MODEL_UNAVAILABLE'].includes(
        err.payload.code
      )
    ) {
      throw err;
    }
    researchText =
      'Additional web research failed; rely carefully on user-supplied evidence and existing verified sources, marking items N/A where evidence remains insufficient.';
  }

  // Present both existing catalog sources (prefixed nicely if distinct) and freshly retrieved sources:
  // Map newly retrieved sources locally with IDs SRC-1..N; merge step remaps onto canonical evaluation sources.
  const combinedUserEvidence: UserEvidenceItem[] = [
    ...(brandProfile?.userEvidence || []),
    ...(concept.userEvidence || []),
  ];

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
      strategicStrengths: { type: Type.ARRAY, items: { type: Type.STRING } },
      strategicWeaknesses: { type: Type.ARRAY, items: { type: Type.STRING } },
      recommendedValidationSteps: { type: Type.ARRAY, items: { type: Type.STRING } },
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

TARGET CRITERION TO REASSESS: ${rubricDef.id} — ${rubricDef.label}
${subcriteriaRubricText}

PRIOR GAPS ON THIS CRITERION:
${priorGapSummary}

${formatUserEvidenceForPrompt(brandProfile, concept)}

${wrapUntrustedResearch(researchText, newSources, claimSupports)}

Reassess ONLY the 3 subcriteria of "${rubricDef.label}" (${rubricDef.subcriteria.map((s) => s.id).join(', ')}).`;

  const { data, modelUsed } = await runStructuredJson<{
    criterion: CriterionAssessment;
    confidence: ConceptEvaluation['confidence'];
    strategicStrengths: string[];
    strategicWeaknesses: string[];
    recommendedValidationSteps: string[];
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
        const validSourceIds = filterValidSourceIds(rawSub.sourceIds, newSources);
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
      const totalCatalogCount = existingEvaluation.sources.length + newSources.length;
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
        strategicStrengths: asStringArray(obj.strategicStrengths),
        strategicWeaknesses: asStringArray(obj.strategicWeaknesses),
        recommendedValidationSteps: asStringArray(obj.recommendedValidationSteps),
      };
    },
    `targeted reassessment (${rubricDef.label})`,
    ThinkingLevel.MEDIUM
  );

  const merged = mergeReassessedCriterionIntoEvaluation({
    existingEvaluation,
    updatedCriterion: data.criterion,
    newSources,
    confidenceUpdate: data.confidence,
    strategicStrengths: data.strategicStrengths,
    strategicWeaknesses: data.strategicWeaknesses,
    recommendedValidationSteps: data.recommendedValidationSteps,
    combinedUserEvidence,
    conceptVersion: concept.versionNumber,
    modelUsed,
  });

  return {
    evaluation: merged.evaluation,
    reassessedCriterionId: criterionId,
    newSourcesAddedCount: merged.newSourcesAddedCount,
    promptVersion: PROMPT_VERSIONS.singleCriterionReassessment,
  };
}

// 6. Strategic Devil's Advocate Pass (Distinct Adversarial Challenge)
export async function runDevilsAdvocate(params: {
  brief: BusinessBrief;
  concept: CollaborationConcept;
  evaluation?: ConceptEvaluation;
}): Promise<{ critique: DevilsAdvocateCritique; promptVersion: string }> {
  const { brief, concept, evaluation } = params;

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
      { fallbackQueries }
    );
    researchText = res.researchText;
    sources = res.sources;
    claimSupports = res.claimSupports;
    researchDisclosure = res.disclosure;
  } catch (err) {
    if (
      err instanceof ApiWorkflowError &&
      ['MISSING_API_KEY', 'INVALID_API_KEY', 'QUOTA_EXCEEDED', 'MODEL_UNAVAILABLE'].includes(
        err.payload.code
      )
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

// 7. Intelligent Refinement + Full Re-evaluation
export async function refineConceptAndReevaluate(params: {
  brief: BusinessBrief;
  brandProfile: BrandIntelligenceProfile | null;
  concept: CollaborationConcept;
  previousEvaluation?: ConceptEvaluation;
  feedback: string;
  updatedConstraints?: string;
}): Promise<{
  refinedConcept: CollaborationConcept;
  changeSummary: string;
  whyChanged: string;
  strategicTradeOffs: string[];
  evidenceVsConceptChanges: string;
  newEvaluation: ConceptEvaluation;
  promptVersion: string;
}> {
  const {
    brief,
    brandProfile,
    concept,
    previousEvaluation,
    feedback,
    updatedConstraints = '',
  } = params;

  if (!feedback.trim() && !updatedConstraints.trim()) {
    throw new ApiWorkflowError(
      400,
      'VALIDATION_ERROR',
      'Provide refinement feedback or updated constraints before running refinement.',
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
  previousEvaluation.devilsAdvocate
    ? `DEVIL'S ADVOCATE OBJECTIONS: ${previousEvaluation.devilsAdvocate.strongestArgumentsAgainst.join('; ')}`
    : ''
}`
    : '';

  const refinePrompt = `${formatBriefForPrompt(brief)}

${formatProfileForPrompt(brandProfile)}

EXISTING CONCEPT (v${concept.versionNumber}):
- Concept Name: ${concept.conceptName}
- Partner Brand: ${concept.partnerBrand}
- Type: ${concept.collaborationType} | Tier: ${concept.riskTier}
- Description: ${concept.description}
- Primary Contribution: ${concept.primaryBrandContribution}
- Partner Contribution: ${concept.partnerBrandContribution}
- Creative Connection: ${concept.creativeConnectionExplanation}

${priorCritiqueSummary}

USER REFINEMENT FEEDBACK:
${feedback || 'No free-text feedback supplied.'}

UPDATED CONSTRAINTS:
${updatedConstraints || 'None'}

${formatUserEvidenceForPrompt(brandProfile, concept)}

Revise the concept thoughtfully, preserving its core creative proposition wherever possible while addressing the user's feedback and identified strategic gaps. Explicitly document strategic trade-offs.`;

  const { data } = await runStructuredJson<{
    refinedConcept: CollaborationConcept;
    changeSummary: string;
    whyChanged: string;
    strategicTradeOffs: string[];
    evidenceVsConceptChanges: string;
  }>(
    refinePrompt,
    SYSTEM_PROMPTS.refinement,
    schema,
    (raw) => {
      const obj = raw as Record<string, unknown>;
      const parsed = parseConceptItem(
        obj.refinedConcept,
        concept.sources,
        concept.techniqueUsed
      );
      parsed.id = concept.id;
      parsed.sourceOrigin = concept.sourceOrigin;
      parsed.ideationMode = concept.ideationMode || (concept.sourceOrigin === 'human-supplied' ? 'human-led' : concept.sourceOrigin === 'collaborative' ? 'collaborative' : 'ai-led');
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
          action: 'ai-refinement',
          summary: asNonEmptyString(obj.changeSummary, 'Refined concept based on strategist feedback.'),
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

  // Run full independent re-evaluation on the revised concept using the exact same rubric
  const { evaluation: newEvaluation } = await evaluateConcept({
    brief,
    brandProfile,
    concept: data.refinedConcept,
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
    promptVersion: PROMPT_VERSIONS.refinement,
  };
}

// 8. Concept Studio Partial Prototype
export async function generateConceptPrototype(params: {
  brief: BusinessBrief;
  brandProfile: BrandIntelligenceProfile | null;
  concept: CollaborationConcept;
  evaluation?: ConceptEvaluation;
}): Promise<{ prototype: ConceptPrototype; promptVersion: string }> {
  const { brief, brandProfile, concept, evaluation } = params;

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
}): Promise<{ summary: string; modelUsed: string; promptVersion: string }> {
  const { brief, concept, evaluation } = params;
  const schema = {
    type: Type.OBJECT,
    properties: {
      executiveSummary: { type: Type.STRING },
    },
    required: ['executiveSummary'],
  };

  const prompt = `${formatBriefForPrompt(brief)}

SELECTED CONCEPT: ${concept ? `${concept.conceptName} (${brief.primaryBrand} × ${concept.partnerBrand})` : 'None selected'}
${concept ? `Description: ${concept.description}` : ''}
${
  evaluation
    ? `Confidence: ${evaluation.confidence.level}. Strengths: ${evaluation.strategicStrengths.join('; ')}. Weaknesses: ${evaluation.strategicWeaknesses.join('; ')}.`
    : ''
}

Write a clear, sober 2–3 paragraph Executive Summary suitable for a senior brand leadership report.`;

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

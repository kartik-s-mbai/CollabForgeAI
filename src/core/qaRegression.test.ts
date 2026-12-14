import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDevilsAdvocateFindings,
  buildEvaluationOverviewFindings,
  formatCriterionAssociationLabel,
  inferCriterionIdsForFindingText,
} from './presentation.ts';
import {
  getConceptMethodologyAttribution,
  normalizeCreativityTechniqueId,
  DEFAULT_CRITERION_WEIGHTS,
} from './rubric.ts';
import { summarizeDiscoveryQuestionStatus } from './discoveryStatus.ts';
import {
  appendEvaluationHistory,
  compareEvaluationHistoryEntries,
  createEvaluationHistoryEntry,
} from './evaluationHistory.ts';
import { buildConsecutiveReportSections } from './reportSections.ts';
import { createSavedDemoSession } from './demoSession.ts';
import { parseInlineMarkdown, stripInlineMarkdown } from '../components/SafeInlineMarkdown.tsx';
import {
  classifyGeminiError,
  extractGroundingFromResponse,
  isRetryableUpstreamError,
} from '../../server/geminiClient.ts';
import {
  mergeReassessedCriterionIntoEvaluation,
  shouldFetchFreshWebResearchForCriterion,
} from '../../server/workflows.ts';
import type {
  CollaborationConcept,
  ConceptEvaluation,
  DevilsAdvocateCritique,
} from './types.ts';

test('QA-1: Strategic criterion labels accurately map consumer demand and hardware certification findings without defaulting to Brand Compatibility', () => {
  const demo = createSavedDemoSession();
  const featured = demo.concepts[0];
  const evaluation = demo.evaluations[featured.id];
  const overview = buildEvaluationOverviewFindings(evaluation);

  const certificationRisk = overview.risks.find((f) =>
    /certification|freight/i.test(f.summary)
  );
  assert.ok(certificationRisk, 'Expected hardware certification risk finding');
  assert.equal(certificationRisk.categoryLabel, 'Feasibility');

  const commercialRisk = overview.risks.find((f) =>
    /commercial viability|bom/i.test(f.summary)
  );
  assert.ok(commercialRisk, 'Expected commercial viability risk finding');
  assert.equal(commercialRisk.categoryLabel, 'Commercial Potential');

  const demandRisk = overview.risks.find((f) =>
    /consumer demand|pricing elasticity/i.test(f.summary)
  );
  assert.ok(demandRisk, 'Expected consumer demand risk finding');
  assert.equal(demandRisk.categoryLabel, 'Consumer Appeal · Commercial Potential');

  assert.deepEqual(
    inferCriterionIdsForFindingText(
      'Strong consumer demand and high target audience appeal among commuters.'
    ).criterionIds,
    ['consumerAppeal']
  );
  assert.deepEqual(
    inferCriterionIdsForFindingText(
      'Hardware certification and battery shipping compliance create implementation barriers.'
    ).criterionIds,
    ['feasibility']
  );
  assert.deepEqual(
    inferCriterionIdsForFindingText('Requires executive committee sign-off next quarter.').criterionIds,
    []
  );
  assert.equal(formatCriterionAssociationLabel([]), 'General Strategic Finding');

  const mockCritique: DevilsAdvocateCritique = {
    generatedAt: '2026-12-01T10:00:00.000Z',
    modelUsed: 'test-model',
    disclaimer: 'Test',
    brandDilutionRisks: ['Brand prestige dilution risk.'],
    strategicContradictions: ['Quiet apothecary vs. electronics retail hype.'],
    consumerRejectionRisks: ['Consumers reject bundled pricing.'],
    comparableExistingCollaborations: [],
    capabilityGapsAndMitigationPaths: [
      {
        gap: 'No internal acoustic firmware team',
        mitigationOptions: 'Use existing partner SKU without firmware changes.',
      },
    ],
    implementationBarriers: ['Hardware certification delays.'],
    reputationalRisks: [],
    commercialWeaknesses: ['Margin compression between electronics and skincare.'],
    unsupportedGeoAssumptions: ['Unproven AI answer engine citation volume.'],
    strongestArgumentsFor: ['Strong design affinity.'],
    strongestArgumentsAgainst: ['Unverified unit economics.'],
    sources: [],
  };
  const daFindings = buildDevilsAdvocateFindings(mockCritique);
  assert.equal(
    daFindings.some((f) => f.categoryLabel === 'Brand Compatibility · Brand Dilution'),
    true
  );
  assert.equal(
    daFindings.some((f) => f.categoryLabel === 'Consumer Appeal · Consumer Rejection'),
    true
  );
  assert.equal(
    daFindings.some((f) => f.categoryLabel === 'Feasibility · Implementation Barrier'),
    true
  );
  assert.equal(
    daFindings.some((f) => f.categoryLabel === 'Feasibility · Capability Gap'),
    true
  );
  assert.equal(
    daFindings.some((f) => f.categoryLabel === 'Commercial Potential · Commercial Risk'),
    true
  );
  assert.equal(
    daFindings.some((f) => f.categoryLabel === 'GEO Potential · GEO Assumption Risk'),
    true
  );
  assert.equal(
    daFindings.some((f) => f.categoryLabel === 'General Strategic Finding · Strategic Contradiction'),
    true
  );
});

test('QA-3: SafeInlineMarkdown renders bold/italic/code safely and extractGroundingFromResponse never duplicates shared multi-source synthesis', () => {
  const tokens = parseInlineMarkdown('Use **bold**, *italic*, and `code` safely <script>alert(1)</script>');
  assert.equal(tokens.some((t) => t.type === 'bold' && t.value === 'bold'), true);
  assert.equal(tokens.some((t) => t.type === 'italic' && t.value === 'italic'), true);
  assert.equal(tokens.some((t) => t.type === 'code' && t.value === 'code'), true);
  assert.equal(stripInlineMarkdown('**Aesop** *partnership* `v2`'), 'Aesop partnership v2');

  const extracted = extractGroundingFromResponse(
    {
      text: 'Combined synthesis',
      candidates: [
        {
          groundingMetadata: {
            groundingChunks: [
              {
                web: {
                  uri: 'https://www.reuters.com/business/a',
                  title: 'Reuters A',
                  domain: 'reuters.com',
                },
              },
              {
                web: {
                  uri: 'https://www.bloomberg.com/news/b',
                  title: 'Bloomberg B',
                  domain: 'bloomberg.com',
                },
              },
            ],
            groundingSupports: [
              {
                segment: {
                  text: 'Shared AI synthesis sentence spanning both sources.',
                },
                groundingChunkIndices: [0, 1],
              },
            ],
          },
        },
      ],
    },
    ['Aesop']
  );

  assert.equal(extracted.sources.length, 2);
  assert.equal(extracted.sources[0].snippet, undefined);
  assert.equal(extracted.sources[1].snippet, undefined);
});

test('QA-4: Creativity technique attribution rejects AI-invented names and strictly separates methodology from creative mechanism', () => {
  assert.equal(normalizeCreativityTechniqueId('forced-association'), 'forced-association');
  assert.equal(normalizeCreativityTechniqueId('Synergistic Quantum Ideation'), 'unverified');
  assert.equal(normalizeCreativityTechniqueId(''), 'unverified');

  const demoConcept = createSavedDemoSession().concepts[0];
  const attr = getConceptMethodologyAttribution(demoConcept);
  assert.equal(attr.methodologyLabel, 'CollabForge Adaptive Engine');
  assert.deepEqual(attr.contributingLabels, ['Capability-Based Conceptual Blending']);
  assert.equal(attr.creativeMechanism, 'Multi-Sensory Chassis Adaptation');
  assert.notEqual(attr.methodologyLabel, attr.creativeMechanism);
  assert.equal(attr.isUnverified, false);

  const singleTechAttr = getConceptMethodologyAttribution({
    ...demoConcept,
    generationCondition: 'conceptual-blending',
  });
  assert.equal(singleTechAttr.methodologyLabel, 'Capability-Based Conceptual Blending');
  assert.equal(singleTechAttr.methodologyShortLabel, 'Conceptual Blending');
  assert.equal(singleTechAttr.creativeMechanism, 'Multi-Sensory Chassis Adaptation');

  const fabricatedConcept: CollaborationConcept = {
    ...demoConcept,
    techniqueUsed: 'Made Up AI Framework' as CollaborationConcept['techniqueUsed'],
    contributingTechniques: [],
    generationCondition: undefined,
    creativeMechanismTag: 'Cross-Category Packaging',
  };
  const fabricatedAttr = getConceptMethodologyAttribution(fabricatedConcept);
  assert.equal(fabricatedAttr.methodologyId, 'unverified');
  assert.equal(fabricatedAttr.isUnverified, true);
  assert.equal(fabricatedAttr.creativeMechanism, 'Cross-Category Packaging');
});

test('QA-5: Evaluation history preserves prior records and labels unchanged-concept reassessment honestly', () => {
  const demo = createSavedDemoSession();
  const featured = demo.concepts[0];
  const baseEval = demo.evaluations[featured.id];

  const entry1 = createEvaluationHistoryEntry({
    conceptId: featured.id,
    evaluation: baseEval,
    weights: DEFAULT_CRITERION_WEIGHTS,
    changeContext: 'initial',
  });

  const repeatedEval: ConceptEvaluation = {
    ...baseEval,
    evaluatedAt: '2026-12-02T12:00:00.000Z',
  };

  const history = appendEvaluationHistory({
    existingHistory: [entry1],
    previousEvaluation: baseEval,
    newEvaluation: repeatedEval,
    weights: DEFAULT_CRITERION_WEIGHTS,
    changeContext: 'repeated-unchanged-concept',
  });

  assert.equal(history.length, 2);
  const diff = compareEvaluationHistoryEntries(history[0], history[1]);
  assert.equal(diff.changeContextLabel, 'Repeated Assessment (Unchanged Concept)');
  assert.match(diff.interpretationNote, /rather than strategic improvement/i);
});

test('QA-7: Discovery question status separates Answered from Marked Unknown accurately', () => {
  const bothUnknown = summarizeDiscoveryQuestionStatus([
    {
      id: 'q1',
      question: 'Q1?',
      rationale: 'R1',
      targetField: 'budgetRange',
      answer: '',
      markedUnknown: true,
    },
    {
      id: 'q2',
      question: 'Q2?',
      rationale: 'R2',
      targetField: 'timeRequirements',
      answer: 'ignored when marked unknown',
      markedUnknown: true,
    },
  ]);
  assert.equal(bothUnknown.answeredCount, 0);
  assert.equal(bothUnknown.unknownCount, 2);
  assert.equal(bothUnknown.unansweredCount, 0);
  assert.equal(bothUnknown.summaryLabel, '0 of 2 answered · 2 marked Unknown');

  const mixed = summarizeDiscoveryQuestionStatus([
    {
      id: 'q1',
      question: 'Q1?',
      rationale: 'R1',
      targetField: 'budgetRange',
      answer: 'Up to $500k',
      markedUnknown: false,
    },
    {
      id: 'q2',
      question: 'Q2?',
      rationale: 'R2',
      targetField: 'timeRequirements',
      answer: '',
      markedUnknown: true,
    },
  ]);
  assert.equal(mixed.answeredCount, 1);
  assert.equal(mixed.unknownCount, 1);
  assert.equal(mixed.summaryLabel, '1 of 2 answered · 1 marked Unknown');
});

test('QA-8: Report section numbering is strictly consecutive (01..N) with zero skipped numbers and Demo Session has 6 concepts (2 Safe, 2 Balanced, 2 Bold)', () => {
  const withoutCritiqueOrVersions = buildConsecutiveReportSections({
    hasBrandProfile: true,
    hasEvaluation: true,
    hasCritique: false,
    hasMultipleVersions: false,
    hasPrototype: true,
  });
  assert.deepEqual(
    withoutCritiqueOrVersions.sections.map((s) => s.numberLabel),
    ['01', '02', '03', '04', '05', '06']
  );

  const minimal = buildConsecutiveReportSections({
    hasBrandProfile: false,
    hasEvaluation: false,
    hasCritique: false,
    hasMultipleVersions: false,
    hasPrototype: false,
  });
  assert.deepEqual(
    minimal.sections.map((s) => s.numberLabel),
    ['01', '02', '03']
  );

  const demo = createSavedDemoSession();
  assert.equal(demo.concepts.length, 6);
  assert.equal(demo.concepts.filter((c) => c.riskTier === 'Safe').length, 2);
  assert.equal(demo.concepts.filter((c) => c.riskTier === 'Balanced').length, 2);
  assert.equal(demo.concepts.filter((c) => c.riskTier === 'Bold').length, 2);
  assert.equal(demo.isDemoSession, true);
  assert.equal(demo.brandProfile?.sources.length, 0);
  assert.equal(demo.evaluations[demo.concepts[0].id]?.sources.length, 0);
  assert.equal((demo.versionHistory[demo.concepts[0].id] || []).length, 2);
  assert.equal((demo.evaluationHistory?.[demo.concepts[0].id] || []).length, 2);
  assert.equal(demo.experimentRuns.length, 0);
});

test('QA-9: API quota vs rate-limit classification and targeted reassessment evidence reuse preserve unaffected criteria', () => {
  const quotaErr = classifyGeminiError(
    new Error('429 RESOURCE_EXHAUSTED: Quota exceeded for quota metric generate_content_free_tier_requests'),
    'targeted criterion reassessment'
  );
  assert.equal(quotaErr.payload.code, 'QUOTA_EXCEEDED');
  assert.equal(quotaErr.payload.retryable, false);
  assert.equal(isRetryableUpstreamError(quotaErr).retryable, false);

  const rateLimitErr = classifyGeminiError(
    new Error('429 Too Many Requests: rate limit per minute reached. Please retry in 12s.'),
    'targeted criterion reassessment'
  );
  assert.equal(rateLimitErr.payload.code, 'RATE_LIMITED');
  assert.equal(rateLimitErr.payload.retryable, true);
  assert.equal(rateLimitErr.payload.retryAfterSec, 12);
  assert.equal(isRetryableUpstreamError(rateLimitErr).retryable, true);

  const billingErr = classifyGeminiError(
    new Error('403 PERMISSION_DENIED: Billing account is disabled for this project'),
    'targeted criterion reassessment'
  );
  assert.equal(billingErr.payload.code, 'BILLING_ERROR');
  assert.equal(billingErr.payload.retryable, false);

  // Reuses existing user/evaluation evidence by default (no fresh web call needed)
  assert.equal(
    shouldFetchFreshWebResearchForCriterion({
      existingSourcesCount: 2,
      brandProfileSourcesCount: 1,
      userEvidenceCount: 1,
    }),
    false
  );
  // Runs fresh search when zero existing/user evidence exists
  assert.equal(
    shouldFetchFreshWebResearchForCriterion({
      existingSourcesCount: 0,
      brandProfileSourcesCount: 0,
      userEvidenceCount: 0,
    }),
    true
  );
  // Honors explicit user opt-in for fresh web search
  assert.equal(
    shouldFetchFreshWebResearchForCriterion({
      existingSourcesCount: 3,
      brandProfileSourcesCount: 2,
      userEvidenceCount: 1,
      explicitFetchFresh: true,
    }),
    true
  );

  // Merging a reassessed Commercial Potential criterion leaves all 5 other criteria untouched
  const demo = createSavedDemoSession();
  const featured = demo.concepts[0];
  const existingEval = demo.evaluations[featured.id];
  const updatedCommercial = {
    ...existingEval.criteria.find((c) => c.criterionId === 'commercialPotential')!,
    subcriteria: existingEval.criteria
      .find((c) => c.criterionId === 'commercialPotential')!
      .subcriteria.map((s) =>
        s.subcriterionId === 'commercialViability' ? { ...s, rating: 3 as const } : s
      ),
  };
  const merged = mergeReassessedCriterionIntoEvaluation({
    existingEvaluation: existingEval,
    updatedCriterion: updatedCommercial,
    newSources: [],
    combinedUserEvidence: featured.userEvidence || [],
    conceptVersion: featured.versionNumber,
    modelUsed: 'gemini-2.5-pro',
  });
  assert.equal(merged.evaluation.criteria.length, 6);
  for (const crit of existingEval.criteria) {
    if (crit.criterionId !== 'commercialPotential') {
      assert.deepEqual(
        merged.evaluation.criteria.find((c) => c.criterionId === crit.criterionId),
        crit
      );
    }
  }
  const mergedCommercial = merged.evaluation.criteria.find(
    (c) => c.criterionId === 'commercialPotential'
  )!;
  assert.equal(
    mergedCommercial.subcriteria.find((s) => s.subcriterionId === 'commercialViability')
      ?.rating !== null,
    true
  );
});

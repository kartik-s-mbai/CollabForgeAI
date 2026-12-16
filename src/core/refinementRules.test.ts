import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzePortfolioDiversity,
  checkEvaluationComparability,
  createBranchedConceptFromPivot,
  enforceRefinementPartnerScope,
  validateRefinementRequestInput,
} from './refinementRules.ts';
import { DEFAULT_CRITERION_WEIGHTS, EVALUATION_RUBRIC } from './rubric.ts';
import { calculateEvaluationScores } from './scoring.ts';
import { createSavedDemoSession } from './demoSession.ts';
import {
  buildHumanRatingsBundle,
  exportExperimentsToCsv,
  mergeImportedHumanRatings,
  migrateSessionState,
  SESSION_SCHEMA_VERSION,
} from '../utils/storage.ts';
import { SAMPLE_BUSINESS_BRIEF } from './sampleBrief.ts';
import type {
  CollaborationConcept,
  ConceptEvaluation,
  ExperimentRun,
  SubcriterionRating,
} from './types.ts';

function makeConcept(
  overrides: Partial<CollaborationConcept> = {}
): CollaborationConcept {
  return {
    id: 'c-v2-1',
    isHypothetical: true,
    sourceOrigin: 'ai-generated',
    ideationMode: 'ai-led',
    partnerBrand: 'Leica',
    conceptName: 'Sensory Field Atelier',
    collaborationType: 'experience',
    riskTier: 'Balanced',
    description: 'Guided architectural acoustic and botanical field walks.',
    businessObjectiveAddressed: 'Urban flagship footfall',
    consumerProblemOrOpportunity: 'Digital fatigue',
    primaryBrandContribution: 'Botanical formulation & retail sanctuaries',
    partnerBrandContribution: 'Optical storytelling & camera loaners',
    techniqueUsed: 'conceptual-blending',
    creativeMechanismTag: 'Tactile Sensory Loaner',
    creativeConnectionExplanation: 'Craftsmanship and sensory observation.',
    potentialStrategicValue: 'Cross-audience trial.',
    preliminaryRisksAndAssumptions: ['Store capacity constraints'],
    comparableExistingCollaborations: [],
    sources: [],
    versionNumber: 1,
    createdAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

function makeEvaluation(
  nullSubcriterionIds: string[] = [],
  baseRating: 0 | 1 | 2 | 3 | 4 = 3
): ConceptEvaluation {
  const nullSet = new Set(nullSubcriterionIds);
  return {
    conceptId: 'c-v2-1',
    versionNumber: 1,
    evaluatedAt: '2026-01-01T00:00:00.000Z',
    modelUsed: 'gemini-3-flash-preview',
    rubricVersion: 'v1.0.0',
    criteria: EVALUATION_RUBRIC.map((crit) => ({
      criterionId: crit.id,
      criterionLabel: crit.label,
      subcriteria: crit.subcriteria.map((sub) => ({
        subcriterionId: sub.id,
        subcriterionLabel: sub.label,
        rating: (nullSet.has(sub.id) ? null : baseRating) as SubcriterionRating,
        selectedAnchorText: 'Anchor',
        explanation: 'Explanation',
        supportingEvidence: 'Support',
        evidenceClassification: 'Inferred',
        sourceIds: [],
        contradictoryEvidence: 'None',
        materialAssumptions: [],
        uncertaintyAndLimitations: 'Limit',
        improvementActions: [],
      })),
    })),
    confidence: {
      level: 'Moderate',
      explanation: 'Test confidence',
      evidenceQualityNotes: 'Test notes',
    },
    strategicStrengths: ['Strength 1'],
    strategicWeaknesses: ['Weakness 1'],
    recommendedValidationSteps: ['Test 1'],
    sources: [],
  };
}

test('validateRefinementRequestInput guards Auto-Refine evaluation requirement and Guided blank input', () => {
  const autoMissingEval = validateRefinementRequestInput({
    method: 'auto',
    hasEvaluation: false,
  });
  assert.equal(autoMissingEval.valid, false);
  assert.ok(autoMissingEval.message?.includes('Auto-Refine requires'));

  const autoReady = validateRefinementRequestInput({
    method: 'auto',
    hasEvaluation: true,
  });
  assert.equal(autoReady.valid, true);

  const guidedBlank = validateRefinementRequestInput({
    method: 'guided',
    hasEvaluation: true,
    feedback: '   \n\t ',
    selectedWeaknesses: [],
    updatedConstraints: ' ',
  });
  assert.equal(guidedBlank.valid, false);

  const guidedWithSelection = validateRefinementRequestInput({
    method: 'guided',
    hasEvaluation: true,
    feedback: '',
    selectedWeaknesses: ['High retail CAPEX'],
  });
  assert.equal(guidedWithSelection.valid, true);
});

test('enforceRefinementPartnerScope locks partner for optimize/reimagine and allows pivot changes', () => {
  const sameNormalized = enforceRefinementPartnerScope({
    scope: 'optimize',
    originalPartner: 'Leica AG',
    proposedPartner: 'Leica',
  });
  assert.equal(sameNormalized.allowed, true);
  assert.equal(sameNormalized.partnerChanged, false);

  const illegalChangeOptimize = enforceRefinementPartnerScope({
    scope: 'optimize',
    originalPartner: 'Leica',
    proposedPartner: 'Sonos',
  });
  assert.equal(illegalChangeOptimize.allowed, false);
  assert.equal(illegalChangeOptimize.partnerChanged, true);

  const illegalChangeReimagine = enforceRefinementPartnerScope({
    scope: 'reimagine',
    originalPartner: 'Leica',
    proposedPartner: 'Rimowa',
  });
  assert.equal(illegalChangeReimagine.allowed, false);

  const legalPivot = enforceRefinementPartnerScope({
    scope: 'strategic-pivot',
    originalPartner: 'Leica',
    proposedPartner: 'Sonos',
  });
  assert.equal(legalPivot.allowed, true);
  assert.equal(legalPivot.partnerChanged, true);
});

test('createBranchedConceptFromPivot preserves original link and resets versionNumber to 1', () => {
  const original = makeConcept({ id: 'orig-1', versionNumber: 3, rejected: true });
  const pivoted = makeConcept({ partnerBrand: 'Sonos', conceptName: 'Sonic Refill Room' });
  const branched = createBranchedConceptFromPivot({
    originalConcept: original,
    pivotedConcept: pivoted,
  });

  assert.notEqual(branched.id, original.id);
  assert.equal(branched.versionNumber, 1);
  assert.equal(branched.branchedFromConceptId, 'orig-1');
  assert.equal(branched.branchedFromVersion, 3);
  assert.equal(branched.rejected, false);
  assert.equal(branched.contributions?.[0].action, 'strategic-pivot-branch');
});

test('checkEvaluationComparability computes complete delta and suppresses delta when N/A coverage shifts', () => {
  const evalBeforeComplete = makeEvaluation([], 2);
  const evalAfterComplete = makeEvaluation([], 3);
  const completeComp = checkEvaluationComparability(
    evalBeforeComplete,
    evalAfterComplete,
    DEFAULT_CRITERION_WEIGHTS
  );
  assert.equal(completeComp.comparable, true);
  assert.equal(completeComp.comparisonMode, 'complete-vs-complete');
  assert.ok(completeComp.netDelta && completeComp.netDelta > 0);

  const evalPartialOne = makeEvaluation(['commercialViability'], 2);
  const evalPartialTwo = makeEvaluation(['commercialViability'], 3);
  const matchedProvisional = checkEvaluationComparability(
    evalPartialOne,
    evalPartialTwo,
    DEFAULT_CRITERION_WEIGHTS
  );
  assert.equal(matchedProvisional.comparable, true);
  assert.equal(matchedProvisional.comparisonMode, 'matched-provisional');

  // Coverage shifts (17/18 vs 18/18) -> non-comparable, netDelta === null
  const shiftedCoverage = checkEvaluationComparability(
    evalPartialOne,
    evalAfterComplete,
    DEFAULT_CRITERION_WEIGHTS
  );
  assert.equal(shiftedCoverage.comparable, false);
  assert.equal(shiftedCoverage.comparisonMode, 'non-comparable');
  assert.equal(shiftedCoverage.netDelta, null);
});

test('analyzePortfolioDiversity flags duplicate partners and homogeneous format/mechanisms', () => {
  const homogeneous = [
    makeConcept({ id: '1', partnerBrand: 'Leica', collaborationType: 'product', creativeMechanismTag: 'Capsule Drop' }),
    makeConcept({ id: '2', partnerBrand: 'Leica AG', collaborationType: 'product', creativeMechanismTag: 'Capsule Drop' }),
    makeConcept({ id: '3', partnerBrand: 'Sonos', collaborationType: 'product', creativeMechanismTag: 'Limited Bundle' }),
    makeConcept({ id: '4', partnerBrand: 'Muji', collaborationType: 'product', creativeMechanismTag: 'Capsule Drop' }),
  ];

  const summary = analyzePortfolioDiversity(homogeneous);
  assert.equal(summary.activeCount, 4);
  assert.equal(summary.uniquePartnersCount, 3);
  assert.deepEqual(summary.duplicatePartners, ['Leica']);
  assert.ok(summary.formatConcentrationWarning);
  assert.ok(summary.mechanismOverlapWarning);
});

test('migrateSessionState upgrades legacy sessions with V2 defaults', () => {
  const migrated = migrateSessionState({
    schemaVersion: '1.0.0',
    brief: {
      ...SAMPLE_BUSINESS_BRIEF,
      timeRequirements: undefined,
    },
    experimentRuns: [
      {
        id: 'old-run',
        createdAt: '2026-01-01T00:00:00.000Z',
        technique: 'adaptive-combined',
        modelIdentifier: 'gemini-2.5-flash',
        promptVersion: 'v1',
        groundedResearchEnabled: true,
        ideaCountRequested: 3,
        briefSnapshot: SAMPLE_BUSINESS_BRIEF,
        concepts: [],
        humanEvaluations: {},
        notes: '',
        usabilityFeedback: '',
        proposedImprovements: '',
        prototypeVersion: 'CollabForgeAI-V1.0',
      },
    ],
  });

  assert.equal(migrated.schemaVersion, SESSION_SCHEMA_VERSION);
  assert.equal(typeof migrated.brief.timeRequirements, 'string');
  assert.equal(migrated.experimentRuns[0].status, 'success');
  assert.equal(migrated.experimentRuns[0].experimentScope, 'full-platform');
});

test('buildHumanRatingsBundle, mergeImportedHumanRatings, and exportExperimentsToCsv round-trip academic ratings cleanly', () => {
  const concept = makeConcept();
  const baseRun: ExperimentRun = {
    id: 'run-merge-1',
    createdAt: '2026-01-01T00:00:00.000Z',
    status: 'success',
    durationMs: 4200,
    experimentScope: 'prompt-only-pilot',
    ideationMode: 'ai-led',
    technique: 'adaptive-combined',
    modelIdentifier: 'gemini-3-flash-preview',
    promptVersion: 'ideation-v2.0.0',
    groundedResearchEnabled: true,
    ideaCountRequested: 1,
    briefSnapshot: SAMPLE_BUSINESS_BRIEF,
    concepts: [concept],
    humanEvaluations: {
      [concept.id]: [
        {
          id: 'he-rater-1',
          evaluatorAlias: 'Rater-A',
          evaluatedAt: '2026-01-01T01:00:00.000Z',
          blindToTechnique: true,
          techniqueRevealedAtEvaluation: false,
          criterionRatings: {
            brandCompatibility: null,
            originality: null,
            consumerAppeal: null,
            feasibility: null,
            commercialPotential: null,
            geoPotential: null,
          },
          academicRatings: {
            originality: 4,
            practicality: 3,
            integrativeDepth: 4,
            briefRelevance: 3,
          },
          writtenFeedback: 'Strong synergy.',
          outcomeAssessment: 'successful',
        },
      ],
    },
    notes: '',
    usabilityFeedback: '',
    proposedImprovements: '',
    prototypeVersion: 'CollabForgeAI-V2.0',
  };

  const incomingBundle = buildHumanRatingsBundle({
    ...baseRun,
    humanEvaluations: {
      [concept.id]: [
        baseRun.humanEvaluations[concept.id][0], // duplicate ID should be skipped
        {
          id: 'he-rater-2',
          evaluatorAlias: 'Rater-B',
          evaluatedAt: '2026-01-01T02:00:00.000Z',
          blindToTechnique: true,
          techniqueRevealedAtEvaluation: false,
          criterionRatings: {
            brandCompatibility: null,
            originality: null,
            consumerAppeal: null,
            feasibility: null,
            commercialPotential: null,
            geoPotential: null,
          },
          academicRatings: {
            originality: 2,
            practicality: 3,
            integrativeDepth: 2,
            briefRelevance: 3,
          },
          writtenFeedback: 'Good brief fit.',
          outcomeAssessment: 'mixed',
        },
      ],
    },
  });

  const { updatedRun, importedCount } = mergeImportedHumanRatings(
    baseRun,
    JSON.stringify(incomingBundle)
  );
  assert.equal(importedCount, 1);
  assert.equal(updatedRun.humanEvaluations[concept.id].length, 2);

  // Reject mismatched runId
  assert.throws(() =>
    mergeImportedHumanRatings(
      baseRun,
      JSON.stringify({ ...incomingBundle, runId: 'wrong-run-id' })
    )
  );

  const csv = exportExperimentsToCsv([updatedRun]);
  const [header, row] = csv.split('\n');
  assert.ok(header.includes('run_status'));
  assert.ok(header.includes('duration_ms'));
  assert.ok(header.includes('experiment_scope'));
  assert.ok(header.includes('human_originality_avg'));
  assert.ok(row.includes('prompt-only-pilot'));
  assert.ok(row.includes('3.00')); // avg originality of 4 and 2
});

test('createSavedDemoSession builds a complete offline demo with explicit non-live provenance', () => {
  const demo = createSavedDemoSession();
  assert.equal(demo.isDemoSession, true);
  assert.ok(demo.demoLabel?.includes('Saved Classroom Demonstration'));
  assert.ok(demo.reportSummary?.includes('SAVED DEMONSTRATION SUMMARY'));
  assert.ok(demo.concepts.length >= 3);
  assert.ok(demo.concepts.some((c) => c.riskTier === 'Safe'));
  assert.ok(demo.concepts.some((c) => c.riskTier === 'Balanced'));
  assert.ok(demo.concepts.some((c) => c.riskTier === 'Bold'));
  assert.ok(demo.concepts.every((c) => Boolean(c.originalityAssessment)));
  assert.ok(demo.activeConceptId);
  const featuredEval = demo.evaluations[demo.activeConceptId];
  assert.ok(featuredEval);
  const computed = calculateEvaluationScores(featuredEval.criteria, DEFAULT_CRITERION_WEIGHTS);
  assert.ok(computed.provisionalWeightedIndex !== null);
  assert.ok(demo.reportSummary?.includes(`${computed.provisionalWeightedIndex.toFixed(1)} / 100`));
  const allSubs = featuredEval.criteria.flatMap((c) => c.subcriteria);
  for (const sub of allSubs) {
    if (
      sub.evidenceQuality?.overallStrength === 'Weak' ||
      sub.evidenceQuality?.overallStrength === 'Insufficient'
    ) {
      assert.ok(
        sub.rating === null || sub.rating <= 2,
        `Weak/Insufficient subcriterion ${sub.subcriterionId} must not exceed 2`
      );
    }
  }
  assert.ok(
    allSubs.some((sub) => sub.evidenceQuality?.highScoreCappedByEvidence === true),
    'Demo evaluation should illustrate at least one evidence-quality high-score cap'
  );
  assert.ok(featuredEval.conditionalFeasibility);
  assert.ok(featuredEval.strategicValidationPlan);
  assert.ok(featuredEval.businessOutcomeFramework);
  assert.ok(demo.prototypes[demo.activeConceptId]);
});

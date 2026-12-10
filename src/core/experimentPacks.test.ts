import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildStandardizedBriefArtifact,
  computeDescriptiveStats,
  createAnonymizedRatingPack,
  detectExperimentComparisonMismatches,
  groupRepeatedExperimentRuns,
  mergeAnonymizedRatings,
  parseStandardizedBriefJson,
  validateCompletedRatingsJson,
  validateOrganizerMappingJson,
  validateRatingPackJson,
} from './experimentPacks.ts';
import { estimateWorkflowApiCalls } from './apiUsage.ts';
import { createEmptyBrief, SAMPLE_BUSINESS_BRIEF } from './sampleBrief.ts';
import type {
  CollaborationConcept,
  CompletedAnonymizedRatingsExport,
  ExperimentRun,
} from './types.ts';

function makeMockConcept(id: string, partnerBrand: string, origin: CollaborationConcept['sourceOrigin']): CollaborationConcept {
  return {
    id,
    isHypothetical: true,
    sourceOrigin: origin,
    ideationMode: origin === 'ai-generated' ? 'ai-led' : 'human-led',
    partnerBrand,
    conceptName: `${partnerBrand} Sensory Alliance`,
    collaborationType: 'experience',
    riskTier: 'Balanced',
    description: 'Hypothetical sensory retail concept.',
    businessObjectiveAddressed: SAMPLE_BUSINESS_BRIEF.businessObjective,
    consumerProblemOrOpportunity: 'Quiet travel fatigue.',
    primaryBrandContribution: 'Botanical formulations and retail architecture.',
    partnerBrandContribution: 'Acoustic cabin hospitality and curated distribution.',
    techniqueUsed: origin === 'ai-generated' ? 'forced-association' : 'human-supplied',
    creativeMechanismTag: 'Hidden Mechanism Tag',
    techniqueInfluenceDetail: 'Internal methodology note that must not leak.',
    creativeConnectionExplanation: 'Shared restraint.',
    potentialStrategicValue: 'Trial among design-conscious travelers.',
    preliminaryRisksAndAssumptions: ['Airport retail unit economics unverified.'],
    comparableExistingCollaborations: [],
    sources: [],
    versionNumber: 1,
    createdAt: '2026-12-09T00:00:00.000Z',
  };
}

function makeMockRun(overrides: Partial<ExperimentRun> = {}): ExperimentRun {
  return {
    id: overrides.id || 'RUN-1',
    createdAt: '2026-12-09T00:00:00.000Z',
    status: 'success',
    experimentScope: 'full-platform',
    ideationMode: 'ai-led',
    technique: 'forced-association',
    modelIdentifier: 'gemini-3-flash-preview',
    promptVersion: 'ideation-v2.0.0',
    rubricVersion: 'v1.0.0',
    groundedResearchEnabled: true,
    ideaCountRequested: 2,
    briefId: 'aesop-brief',
    briefVersion: 'v1.0',
    briefSnapshot: { ...SAMPLE_BUSINESS_BRIEF },
    concepts: [makeMockConcept('C-1', 'Muji', 'ai-generated')],
    humanEvaluations: {},
    notes: '',
    usabilityFeedback: '',
    proposedImprovements: '',
    prototypeVersion: '2.1.0',
    ...overrides,
  };
}

test('createAnonymizedRatingPack strips generation conditions, AI scores, and provenance tags', () => {
  const runA = makeMockRun({
    id: 'RUN-A',
    technique: 'forced-association',
    concepts: [makeMockConcept('C-1', 'Muji', 'ai-generated')],
  });
  const runB = makeMockRun({
    id: 'RUN-B',
    ideationMode: 'human-led',
    technique: 'human-supplied',
    concepts: [makeMockConcept('C-2', 'Kinfolk', 'human-supplied')],
  });

  const { pack, mapping } = createAnonymizedRatingPack({
    runs: [runA, runB],
    packTitle: 'Aesop Blind Test',
    shuffleSeed: 'seed-42',
    packId: 'PACK-TEST-1',
  });

  assert.equal(pack.packId, 'PACK-TEST-1');
  assert.equal(pack.concepts.length, 2);
  assert.deepEqual(
    pack.concepts.map((c) => c.anonId),
    ['ANON-1', 'ANON-2']
  );

  const rawPackJson = JSON.stringify(pack);
  assert.equal(rawPackJson.includes('forced-association'), false);
  assert.equal(rawPackJson.includes('human-supplied'), false);
  assert.equal(rawPackJson.includes('Hidden Mechanism Tag'), false);
  assert.equal(rawPackJson.includes('Internal methodology note'), false);
  assert.equal(rawPackJson.includes('ai-generated'), false);
  assert.equal(rawPackJson.includes('RUN-A'), false);

  assert.equal(mapping.packId, 'PACK-TEST-1');
  assert.equal(mapping.records.length, 2);

  assert.equal(validateRatingPackJson(rawPackJson).packId, 'PACK-TEST-1');
  assert.equal(validateOrganizerMappingJson(JSON.stringify(mapping)).records.length, 2);
});

test('mergeAnonymizedRatings validates pack IDs, deduplicates submissions, computes descriptive stats, and handles condition reveal toggle', () => {
  const runA = makeMockRun({
    id: 'RUN-A',
    technique: 'forced-association',
    concepts: [makeMockConcept('C-1', 'Muji', 'ai-generated')],
  });
  const runB = makeMockRun({
    id: 'RUN-B',
    ideationMode: 'human-led',
    technique: 'human-supplied',
    concepts: [makeMockConcept('C-2', 'Kinfolk', 'human-supplied')],
  });

  const { pack, mapping } = createAnonymizedRatingPack({
    runs: [runA, runB],
    shuffleSeed: 'fixed-seed',
    packId: 'PACK-MERGE-1',
  });

  const r1: CompletedAnonymizedRatingsExport = {
    schemaVersion: 'collabforgeai-completed-anonymized-ratings-v1',
    packId: 'PACK-MERGE-1',
    exportedAt: '2026-12-09T01:00:00.000Z',
    evaluatorAlias: 'Reviewer Alpha',
    ratings: [
      {
        submissionId: 'sub-1',
        anonId: 'ANON-1',
        evaluatedAt: '2026-12-09T01:00:00.000Z',
        academicRatings: {
          originality: 4,
          practicality: 3,
          integrativeDepth: 4,
          briefRelevance: 3,
        },
        writtenFeedback: 'Strong concept.',
        outcomeAssessment: 'successful',
      },
      {
        submissionId: 'sub-2',
        anonId: 'ANON-2',
        evaluatedAt: '2026-12-09T01:01:00.000Z',
        academicRatings: {
          originality: 2,
          practicality: 2,
          integrativeDepth: 2,
          briefRelevance: 2,
        },
        writtenFeedback: 'Moderate depth.',
        outcomeAssessment: 'mixed',
      },
    ],
  };

  const r2DuplicateAndNew: CompletedAnonymizedRatingsExport = {
    schemaVersion: 'collabforgeai-completed-anonymized-ratings-v1',
    packId: 'PACK-MERGE-1',
    exportedAt: '2026-12-09T02:00:00.000Z',
    evaluatorAlias: 'Reviewer Beta',
    ratings: [
      // Duplicate submissionId from r1 should be skipped
      r1.ratings[0],
      {
        submissionId: 'sub-3',
        anonId: 'ANON-1',
        evaluatedAt: '2026-12-09T02:00:00.000Z',
        academicRatings: {
          originality: 2,
          practicality: 3,
          integrativeDepth: 2,
          briefRelevance: 3,
        },
        writtenFeedback: 'Consistent utility.',
        outcomeAssessment: 'successful',
      },
    ],
  };

  assert.equal(validateCompletedRatingsJson(JSON.stringify(r1)).evaluatorAlias, 'Reviewer Alpha');

  const unrevealed = mergeAnonymizedRatings({
    pack,
    mapping,
    completedExports: [r1, r2DuplicateAndNew],
    revealConditions: false,
  });
  assert.equal(unrevealed.totalSubmissions, 3);
  assert.equal(unrevealed.duplicatesSkipped, 1);
  assert.equal(unrevealed.perCondition.length, 0);
  assert.equal(unrevealed.perConcept[0].conditionRecord, undefined);
  assert.equal(unrevealed.perConcept[0].n, 2);
  // (3.5 + 2.5) / 2 = 3.0
  assert.equal(unrevealed.perConcept[0].meanOverall, 3);
  assert.ok(unrevealed.perConcept[0].stdDevOverall !== null);

  const revealed = mergeAnonymizedRatings({
    pack,
    mapping,
    completedExports: [r1, r2DuplicateAndNew],
    revealConditions: true,
  });
  assert.equal(revealed.perCondition.length, 2);
  assert.ok(revealed.perConcept[0].conditionRecord !== undefined);
  assert.ok(revealed.conditionDifferenceRange !== null && revealed.conditionDifferenceRange > 0);
});

test('groupRepeatedExperimentRuns and detectExperimentComparisonMismatches handle repeats and mismatches', () => {
  const runs: ExperimentRun[] = [
    makeMockRun({
      id: 'R1',
      repeatGroupId: 'GRP-1',
      repeatIndex: 1,
      repeatTotal: 3,
      modelIdentifier: 'gemini-3-flash-preview',
      briefId: 'brief-a',
      briefVersion: 'v1.0',
    }),
    makeMockRun({
      id: 'R2',
      repeatGroupId: 'GRP-1',
      repeatIndex: 2,
      repeatTotal: 3,
      status: 'failed',
      errorMessage: 'QUOTA_EXCEEDED',
      concepts: [],
      modelIdentifier: 'gemini-3-flash-preview',
      briefId: 'brief-a',
      briefVersion: 'v1.0',
    }),
    makeMockRun({
      id: 'R3',
      modelIdentifier: 'gemini-3.1-pro-preview',
      groundedResearchEnabled: false,
      experimentScope: 'prompt-only-pilot',
      briefId: 'brief-b',
      briefVersion: 'v2.0',
    }),
  ];

  const groups = groupRepeatedExperimentRuns(runs);
  assert.equal(groups.length, 1);
  assert.equal(groups[0].recordedCount, 2);
  assert.equal(groups[0].completedCount, 1);
  assert.equal(groups[0].failedCount, 1);
  assert.equal(groups[0].totalPlanned, 3);

  const mismatches = detectExperimentComparisonMismatches(runs);
  assert.equal(mismatches.length >= 4, true);
});

test('Standardized experimental brief artifact validates JSON round-trip and preserves blank brief baseline', () => {
  const artifact = buildStandardizedBriefArtifact({
    briefId: 'study-brief-01',
    version: 'v1.2',
    title: 'Aesop Benchmark Brief',
    notes: 'Used across conditions A and B',
    brief: SAMPLE_BUSINESS_BRIEF,
  });

  const roundTripped = parseStandardizedBriefJson(JSON.stringify(artifact));
  assert.equal(roundTripped.briefId, 'study-brief-01');
  assert.equal(roundTripped.version, 'v1.2');
  assert.equal(roundTripped.brief.primaryBrand, 'Aesop');

  const empty = createEmptyBrief();
  assert.equal(empty.primaryBrand, '');
  assert.throws(() => parseStandardizedBriefJson('{"schemaVersion":"wrong"}'));
});

test('computeDescriptiveStats and estimateWorkflowApiCalls remain strictly deterministic', () => {
  const stats = computeDescriptiveStats([2, 4]);
  assert.equal(stats.n, 2);
  assert.equal(stats.mean, 3);
  assert.equal(stats.range, 2);
  assert.ok(Math.abs((stats.stdDevSample || 0) - Math.SQRT2) < 1e-6);

  const est = estimateWorkflowApiCalls('experiment-run', {
    groundedResearch: true,
    repeatCount: 3,
  });
  assert.equal(est.estimatedCalls, 6);
  assert.ok(est.label.includes('6'));
  assert.ok(est.disclaimer.includes('does not inspect'));
});

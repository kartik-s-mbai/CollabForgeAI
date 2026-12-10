import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateCriterionScore,
  calculateEvaluationScores,
  computeRefinementDelta,
  normalizeWeights,
  roundDisplayScore,
  validateSubcriterionRating,
} from './scoring.ts';
import { DEFAULT_CRITERION_WEIGHTS, EVALUATION_RUBRIC } from './rubric.ts';
import type { CriterionAssessment, SubcriterionRating } from './types.ts';

function buildAssessments(
  ratingsByCriterion: Record<string, [SubcriterionRating, SubcriterionRating, SubcriterionRating]>
): CriterionAssessment[] {
  return EVALUATION_RUBRIC.map((def) => {
    const ratings = ratingsByCriterion[def.id] ?? [null, null, null];
    return {
      criterionId: def.id,
      criterionLabel: def.label,
      subcriteria: def.subcriteria.map((sub, idx) => ({
        subcriterionId: sub.id,
        subcriterionLabel: sub.label,
        rating: ratings[idx],
        selectedAnchorText: 'Anchor',
        explanation: 'Criterion-specific explanation',
        supportingEvidence: 'Evidence',
        evidenceClassification: 'Source-supported',
        sourceIds: [],
        contradictoryEvidence: 'None identified',
        materialAssumptions: [],
        uncertaintyAndLimitations: 'Limited data',
        improvementActions: [],
      })),
    };
  });
}

test('validateSubcriterionRating accepts integers 0-4 and null, rejects out-of-range or non-integers', () => {
  assert.equal(validateSubcriterionRating(0), 0);
  assert.equal(validateSubcriterionRating(4), 4);
  assert.equal(validateSubcriterionRating(null), null);
  assert.equal(validateSubcriterionRating('N/A'), null);

  assert.throws(() => validateSubcriterionRating(-1));
  assert.throws(() => validateSubcriterionRating(5));
  assert.throws(() => validateSubcriterionRating(2.5));
  assert.throws(() => validateSubcriterionRating(Number.NaN));
  assert.throws(() => validateSubcriterionRating('strong'));
});

test('calculateCriterionScore computes exact Sum / 12 * 100 when all 3 subcriteria are rated', () => {
  const full = calculateCriterionScore([4, 3, 2]);
  assert.equal(full.status, 'complete');
  assert.equal(full.ratedCount, 3);
  assert.equal(full.completeScore, 75);

  const perfect = calculateCriterionScore([4, 4, 4]);
  assert.equal(perfect.completeScore, 100);

  const zero = calculateCriterionScore([0, 0, 0]);
  assert.equal(zero.completeScore, 0);
});

test('missing evidence (null / N/A) is NEVER treated as zero and marks criterion provisional or insufficient', () => {
  const partial = calculateCriterionScore([4, 4, null]);
  assert.equal(partial.status, 'provisional');
  assert.equal(partial.ratedCount, 2);
  assert.equal(partial.completeScore, null);
  // 8 / 8 * 100 = 100 provisional (NOT 8 / 12 * 100 = 66.7!)
  assert.equal(partial.provisionalScore, 100);

  const none = calculateCriterionScore([null, null, null]);
  assert.equal(none.status, 'insufficient');
  assert.equal(none.completeScore, null);
  assert.equal(none.provisionalScore, null);
});

test('normalizeWeights normalizes non-negative weights to 100% and rejects invalid weights', () => {
  const norm = normalizeWeights({
    brandCompatibility: 50,
    originality: 50,
    consumerAppeal: 0,
    feasibility: 0,
    commercialPotential: 0,
    geoPotential: 0,
  });
  assert.equal(norm.brandCompatibility, 50);
  assert.equal(norm.originality, 50);
  assert.equal(norm.feasibility, 0);

  assert.throws(() =>
    normalizeWeights({
      ...DEFAULT_CRITERION_WEIGHTS,
      brandCompatibility: -5,
    })
  );
  assert.throws(() =>
    normalizeWeights({
      brandCompatibility: 0,
      originality: 0,
      consumerAppeal: 0,
      feasibility: 0,
      commercialPotential: 0,
      geoPotential: 0,
    })
  );
});

test('calculateEvaluationScores computes deterministic weighted overall score when complete and preserves ratings across weight edits', () => {
  const assessments = buildAssessments({
    brandCompatibility: [4, 4, 4], // 100
    originality: [3, 3, 3], // 75
    consumerAppeal: [2, 2, 2], // 50
    feasibility: [3, 3, 0], // 50
    commercialPotential: [4, 2, 0], // 50
    geoPotential: [3, 3, 3], // 75
  });

  const defaultSummary = calculateEvaluationScores(
    assessments,
    DEFAULT_CRITERION_WEIGHTS
  );
  assert.equal(defaultSummary.overallStatus, 'complete');
  // 100*0.25 + 75*0.20 + 50*0.20 + 50*0.15 + 50*0.10 + 75*0.10 = 25 + 15 + 10 + 7.5 + 5 + 7.5 = 70
  assert.ok(Math.abs((defaultSummary.overallScore ?? 0) - 70) < 1e-9);
  assert.equal(roundDisplayScore(defaultSummary.overallScore), '70.0');

  // Change weights: underlying criterion completeScores must NOT change
  const customSummary = calculateEvaluationScores(assessments, {
    brandCompatibility: 50,
    originality: 50,
    consumerAppeal: 0,
    feasibility: 0,
    commercialPotential: 0,
    geoPotential: 0,
  });
  assert.equal(customSummary.overallStatus, 'complete');
  assert.ok(Math.abs((customSummary.overallScore ?? 0) - 87.5) < 1e-9);
  assert.equal(
    customSummary.criterionResults[0].completeScore,
    defaultSummary.criterionResults[0].completeScore
  );
});

test('incomplete weighted criteria suppress complete overall score and do not plot missing radar points as zero', () => {
  const assessments = buildAssessments({
    brandCompatibility: [4, 4, 4],
    originality: [3, 3, null], // provisional
    consumerAppeal: [3, 3, 3],
    feasibility: [3, 3, 3],
    commercialPotential: [null, null, null], // insufficient
    geoPotential: [3, 3, 3],
  });

  const summary = calculateEvaluationScores(assessments, DEFAULT_CRITERION_WEIGHTS);
  assert.equal(summary.overallStatus, 'incomplete');
  assert.equal(summary.overallScore, null);
  assert.deepEqual(summary.incompleteWeightedCriteria, [
    'originality',
    'commercialPotential',
  ]);
  assert.equal(summary.completeWeightCoveragePct, 70);

  const commercialRadar = summary.radarData.find(
    (r) => r.criterionId === 'commercialPotential'
  );
  assert.equal(commercialRadar?.score, null);
  assert.equal(commercialRadar?.provisionalScore, null);

  // If incomplete criteria have 0 weight, remaining weighted criteria are complete
  const zeroOutIncomplete = calculateEvaluationScores(assessments, {
    brandCompatibility: 40,
    originality: 0,
    consumerAppeal: 30,
    feasibility: 20,
    commercialPotential: 0,
    geoPotential: 10,
  });
  assert.equal(zeroOutIncomplete.overallStatus, 'complete');
  assert.notEqual(zeroOutIncomplete.overallScore, null);
});

test('computeRefinementDelta tracks negative and positive trade-offs faithfully', () => {
  const before = buildAssessments({
    brandCompatibility: [3, 3, 3], // 75
    originality: [4, 4, 4], // 100
    consumerAppeal: [3, 3, 3], // 75
    feasibility: [1, 1, 1], // 25
    commercialPotential: [2, 2, 2], // 50
    geoPotential: [3, 3, 3], // 75
  });
  const after = buildAssessments({
    brandCompatibility: [3, 3, 3], // 75
    originality: [2, 2, 2], // 50 (-50 trade-off!)
    consumerAppeal: [3, 3, 3], // 75
    feasibility: [3, 3, 3], // 75 (+50!)
    commercialPotential: [3, 3, 3], // 75 (+25)
    geoPotential: [3, 3, 3], // 75
  });

  const delta = computeRefinementDelta(before, after, DEFAULT_CRITERION_WEIGHTS);
  const origDelta = delta.criterionDeltas.find((d) => d.criterionId === 'originality');
  const feasDelta = delta.criterionDeltas.find((d) => d.criterionId === 'feasibility');

  assert.equal(origDelta?.scoreDelta, -50);
  assert.equal(feasDelta?.scoreDelta, 50);
});

test('17/18 rated subcriteria reports 90% fully assessed criterion weight and exact provisional weighted index', () => {
  // 5 complete criteria (25+20+20+15+10 = 90% weight) + 1 partially assessed (commercialPotential = 10% weight, 2/3 rated)
  const assessments = buildAssessments({
    brandCompatibility: [3, 3, 3], // 75
    originality: [3, 3, 2], // 66.6667
    consumerAppeal: [3, 3, 3], // 75
    feasibility: [2, 2, 2], // 50
    commercialPotential: [3, 2, null], // 2/3 rated -> provisional 5/8 * 100 = 62.5
    geoPotential: [3, 3, 3], // 75
  });

  const summary = calculateEvaluationScores(assessments, DEFAULT_CRITERION_WEIGHTS);
  assert.equal(summary.overallStatus, 'incomplete');
  assert.equal(summary.overallScore, null);
  assert.equal(summary.ratedSubcriteriaCount, 17);
  assert.equal(summary.totalSubcriteriaCount, 18);
  assert.equal(summary.completeWeightCoveragePct, 90);
  // Weighted sum: 75*0.25 + 66.6667*0.20 + 75*0.20 + 50*0.15 + 62.5*0.10 + 75*0.10 = 18.75 + 13.3333 + 15 + 7.5 + 6.25 + 7.5 = 68.3333
  assert.ok(summary.provisionalWeightedIndex !== null);
  assert.ok(Math.abs(summary.provisionalWeightedIndex - 68.3333333333) < 1e-6);
});


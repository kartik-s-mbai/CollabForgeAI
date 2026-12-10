import {
  DEFAULT_CRITERION_WEIGHTS,
  EVALUATION_RUBRIC,
  RUBRIC_VERSION,
} from './rubric.ts';
import type {
  CriterionAssessment,
  CriterionId,
  CriterionScoreResult,
  CriterionWeights,
  OverallScoreSummary,
  SubcriterionRating,
} from './types.ts';

export const CRITERION_IDS: CriterionId[] = [
  'brandCompatibility',
  'originality',
  'consumerAppeal',
  'feasibility',
  'commercialPotential',
  'geoPotential',
];

export function validateSubcriterionRating(value: unknown): SubcriterionRating {
  if (value === null || value === 'N/A') {
    return null;
  }
  if (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= 0 &&
    value <= 4
  ) {
    return value as SubcriterionRating;
  }
  throw new Error(
    `Invalid subcriterion rating "${String(value)}". Permitted values are integers 0, 1, 2, 3, 4, or null (N/A).`
  );
}

export function isValidSubcriterionRating(value: unknown): value is SubcriterionRating {
  if (value === null) return true;
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= 0 &&
    value <= 4
  );
}

export function normalizeWeights(
  weights: Partial<CriterionWeights> | CriterionWeights
): CriterionWeights {
  const raw: CriterionWeights = {
    brandCompatibility:
      weights.brandCompatibility ?? DEFAULT_CRITERION_WEIGHTS.brandCompatibility,
    originality: weights.originality ?? DEFAULT_CRITERION_WEIGHTS.originality,
    consumerAppeal:
      weights.consumerAppeal ?? DEFAULT_CRITERION_WEIGHTS.consumerAppeal,
    feasibility: weights.feasibility ?? DEFAULT_CRITERION_WEIGHTS.feasibility,
    commercialPotential:
      weights.commercialPotential ??
      DEFAULT_CRITERION_WEIGHTS.commercialPotential,
    geoPotential: weights.geoPotential ?? DEFAULT_CRITERION_WEIGHTS.geoPotential,
  };

  let sum = 0;
  for (const id of CRITERION_IDS) {
    const val = raw[id];
    if (typeof val !== 'number' || !Number.isFinite(val) || val < 0) {
      throw new Error(
        `Invalid weight for ${id}: ${String(val)}. Weights must be finite non-negative numbers.`
      );
    }
    sum += val;
  }

  if (sum <= 0) {
    throw new Error(
      'Total criterion weights must be greater than zero to normalize.'
    );
  }

  return {
    brandCompatibility: (raw.brandCompatibility / sum) * 100,
    originality: (raw.originality / sum) * 100,
    consumerAppeal: (raw.consumerAppeal / sum) * 100,
    feasibility: (raw.feasibility / sum) * 100,
    commercialPotential: (raw.commercialPotential / sum) * 100,
    geoPotential: (raw.geoPotential / sum) * 100,
  };
}

export function calculateCriterionScore(ratings: SubcriterionRating[]): {
  ratedCount: number;
  status: 'complete' | 'provisional' | 'insufficient';
  completeScore: number | null;
  provisionalScore: number | null;
} {
  if (ratings.length !== 3) {
    throw new Error(
      `Each criterion must have exactly 3 subcriteria; received ${ratings.length}.`
    );
  }

  const validated = ratings.map((r) => validateSubcriterionRating(r));
  const ratedValues = validated.filter((r): r is 0 | 1 | 2 | 3 | 4 => r !== null);
  const ratedCount = ratedValues.length;

  if (ratedCount === 0) {
    return {
      ratedCount: 0,
      status: 'insufficient',
      completeScore: null,
      provisionalScore: null,
    };
  }

  const sum = ratedValues.reduce<number>((acc, val) => acc + val, 0);

  if (ratedCount === 3) {
    const score = (sum / 12) * 100;
    return {
      ratedCount: 3,
      status: 'complete',
      completeScore: score,
      provisionalScore: score,
    };
  }

  // Partially assessed: never convert missing evidence into zero
  const provisionalScore = (sum / (ratedCount * 4)) * 100;
  return {
    ratedCount,
    status: 'provisional',
    completeScore: null,
    provisionalScore,
  };
}

export function calculateEvaluationScores(
  criteriaAssessments: CriterionAssessment[],
  rawWeights: CriterionWeights = DEFAULT_CRITERION_WEIGHTS
): OverallScoreSummary {
  const normalized = normalizeWeights(rawWeights);
  const assessmentMap = new Map<CriterionId, CriterionAssessment>();
  for (const item of criteriaAssessments) {
    assessmentMap.set(item.criterionId, item);
  }

  const criterionResults: CriterionScoreResult[] = [];
  const incompleteWeightedCriteria: CriterionId[] = [];
  let completeWeightCoveragePct = 0;
  let assessedWeightCoveragePct = 0;
  let weightedCompleteSum = 0;
  let weightedProvisionalSum = 0;
  let weightedProvisionalDenom = 0;

  for (const def of EVALUATION_RUBRIC) {
    const assessment = assessmentMap.get(def.id);
    const ratings: SubcriterionRating[] = assessment
      ? assessment.subcriteria.map((s) => validateSubcriterionRating(s.rating))
      : [null, null, null];

    const calc = calculateCriterionScore(ratings);
    const weight = normalized[def.id];

    if (calc.status === 'complete' && calc.completeScore !== null) {
      completeWeightCoveragePct += weight;
      assessedWeightCoveragePct += weight;
      weightedCompleteSum += calc.completeScore * (weight / 100);
      weightedProvisionalSum += calc.completeScore * (weight / 100);
      weightedProvisionalDenom += weight;
    } else if (calc.status === 'provisional' && calc.provisionalScore !== null) {
      assessedWeightCoveragePct += weight;
      weightedProvisionalSum += calc.provisionalScore * (weight / 100);
      weightedProvisionalDenom += weight;
      if (weight > 0) {
        incompleteWeightedCriteria.push(def.id);
      }
    } else if (weight > 0) {
      incompleteWeightedCriteria.push(def.id);
    }

    const weightedContribution =
      calc.completeScore !== null ? calc.completeScore * (weight / 100) : null;

    criterionResults.push({
      criterionId: def.id,
      criterionLabel: def.label,
      defaultWeight: def.defaultWeight,
      normalizedWeight: weight,
      ratedCount: calc.ratedCount,
      totalSubcriteria: 3,
      status: calc.status,
      completeScore: calc.completeScore,
      provisionalScore: calc.provisionalScore,
      weightedContribution,
    });
  }

  const ratedSubcriteriaCount = criterionResults.reduce(
    (sum, cr) => sum + cr.ratedCount,
    0
  );
  const totalSubcriteriaCount = criterionResults.reduce(
    (sum, cr) => sum + cr.totalSubcriteria,
    0
  );

  const isComplete = incompleteWeightedCriteria.length === 0;
  const overallScore = isComplete ? weightedCompleteSum : null;
  const provisionalWeightedIndex =
    weightedProvisionalDenom > 0
      ? (weightedProvisionalSum / weightedProvisionalDenom) * 100
      : null;

  const radarData = criterionResults.map((cr) => ({
    criterionId: cr.criterionId,
    criterionLabel: cr.criterionLabel,
    score: cr.completeScore,
    provisionalScore: cr.provisionalScore,
    status: cr.status,
  }));

  return {
    rubricVersion: RUBRIC_VERSION,
    overallStatus: isComplete ? 'complete' : 'incomplete',
    overallScore,
    provisionalWeightedIndex,
    completeWeightCoveragePct,
    assessedWeightCoveragePct,
    ratedSubcriteriaCount,
    totalSubcriteriaCount,
    incompleteWeightedCriteria,
    criterionResults,
    radarData,
  };
}

export function roundDisplayScore(
  value: number | null | undefined,
  decimals = 1
): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return 'Incomplete';
  }
  const factor = Math.pow(10, decimals);
  return (Math.round(value * factor) / factor).toFixed(decimals);
}

export interface CriterionDelta {
  criterionId: CriterionId;
  criterionLabel: string;
  beforeCompleteScore: number | null;
  afterCompleteScore: number | null;
  beforeProvisionalScore: number | null;
  afterProvisionalScore: number | null;
  scoreDelta: number | null;
  subcriteriaDeltas: Array<{
    subcriterionId: string;
    label: string;
    beforeRating: SubcriterionRating;
    afterRating: SubcriterionRating;
    ratingDelta: number | null;
  }>;
}

export function computeRefinementDelta(
  beforeCriteria: CriterionAssessment[],
  afterCriteria: CriterionAssessment[],
  weights: CriterionWeights = DEFAULT_CRITERION_WEIGHTS
): {
  beforeSummary: OverallScoreSummary;
  afterSummary: OverallScoreSummary;
  overallDelta: number | null;
  criterionDeltas: CriterionDelta[];
} {
  const beforeSummary = calculateEvaluationScores(beforeCriteria, weights);
  const afterSummary = calculateEvaluationScores(afterCriteria, weights);

  const overallDelta =
    beforeSummary.overallScore !== null && afterSummary.overallScore !== null
      ? afterSummary.overallScore - beforeSummary.overallScore
      : null;

  const beforeMap = new Map(beforeCriteria.map((c) => [c.criterionId, c]));
  const afterMap = new Map(afterCriteria.map((c) => [c.criterionId, c]));

  const criterionDeltas: CriterionDelta[] = EVALUATION_RUBRIC.map((def) => {
    const bRes = beforeSummary.criterionResults.find(
      (r) => r.criterionId === def.id
    )!;
    const aRes = afterSummary.criterionResults.find(
      (r) => r.criterionId === def.id
    )!;
    const bCrit = beforeMap.get(def.id);
    const aCrit = afterMap.get(def.id);

    const bVal = bRes.completeScore ?? bRes.provisionalScore;
    const aVal = aRes.completeScore ?? aRes.provisionalScore;
    const scoreDelta =
      bVal !== null && aVal !== null ? aVal - bVal : null;

    const subcriteriaDeltas = def.subcriteria.map((sub, idx) => {
      const bSub = bCrit?.subcriteria[idx];
      const aSub = aCrit?.subcriteria[idx];
      const br = bSub ? validateSubcriterionRating(bSub.rating) : null;
      const ar = aSub ? validateSubcriterionRating(aSub.rating) : null;
      return {
        subcriterionId: sub.id,
        label: sub.label,
        beforeRating: br,
        afterRating: ar,
        ratingDelta: br !== null && ar !== null ? ar - br : null,
      };
    });

    return {
      criterionId: def.id,
      criterionLabel: def.label,
      beforeCompleteScore: bRes.completeScore,
      afterCompleteScore: aRes.completeScore,
      beforeProvisionalScore: bRes.provisionalScore,
      afterProvisionalScore: aRes.provisionalScore,
      scoreDelta,
      subcriteriaDeltas,
    };
  });

  return {
    beforeSummary,
    afterSummary,
    overallDelta,
    criterionDeltas,
  };
}

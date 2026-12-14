import { calculateEvaluationScores } from './scoring.ts';
import type {
  ConceptEvaluation,
  CriterionId,
  CriterionWeights,
  EvaluationChangeContext,
  EvaluationHistoryEntry,
} from './types.ts';

export const EVALUATION_CHANGE_CONTEXT_LABELS: Record<
  EvaluationChangeContext,
  { label: string; shortLabel: string; interpretationNote: string }
> = {
  initial: {
    label: 'Initial Evaluation',
    shortLabel: 'Initial',
    interpretationNote: 'Baseline grounded evaluation for this concept version.',
  },
  'concept-refinement': {
    label: 'Concept Refinement',
    shortLabel: 'Refined Concept',
    interpretationNote:
      'Concept specification changed between assessments; inspect criterion details to separate design changes from evidence updates.',
  },
  'evidence-update': {
    label: 'Evidence Update',
    shortLabel: 'Evidence Updated',
    interpretationNote:
      'Additional user or external evidence was incorporated; score changes reflect new evidence rather than concept redesign.',
  },
  'targeted-criterion-reassessment': {
    label: 'Targeted Criterion Reassessment',
    shortLabel: 'Targeted Criterion',
    interpretationNote:
      'Only the specified criterion was reassessed; all other five criteria were preserved unchanged.',
  },
  'repeated-unchanged-concept': {
    label: 'Repeated Assessment (Unchanged Concept)',
    shortLabel: 'Repeated (Unchanged)',
    interpretationNote:
      'The concept specification did not change between runs; score variation reflects live search or model sampling variance rather than strategic improvement.',
  },
};

export function createEvaluationHistoryEntry(params: {
  conceptId: string;
  evaluation: ConceptEvaluation;
  weights: CriterionWeights;
  changeContext: EvaluationChangeContext;
  changeNote?: string;
  targetedCriterionId?: CriterionId;
}): EvaluationHistoryEntry {
  const {
    conceptId,
    evaluation,
    weights,
    changeContext,
    changeNote,
    targetedCriterionId,
  } = params;
  const recordedAt = evaluation.evaluatedAt || new Date().toISOString();
  const id = `eval-hist-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

  return {
    id,
    conceptId,
    conceptVersion: evaluation.versionNumber,
    recordedAt,
    changeContext,
    changeNote,
    targetedCriterionId,
    modelUsed: evaluation.modelUsed,
    promptVersion: evaluation.promptVersion,
    rubricVersion: evaluation.rubricVersion,
    weightsSnapshot: { ...weights },
    evaluation: JSON.parse(JSON.stringify(evaluation)) as ConceptEvaluation,
  };
}

/**
 * Appends a new evaluation record to the concept's immutable history list.
 * If an earlier currentEvaluation existed before history tracking began, it is archived first
 * so no prior assessment is ever overwritten or lost.
 */
export function appendEvaluationHistory(params: {
  existingHistory: EvaluationHistoryEntry[];
  previousEvaluation?: ConceptEvaluation;
  newEvaluation: ConceptEvaluation;
  weights: CriterionWeights;
  changeContext: EvaluationChangeContext;
  changeNote?: string;
  targetedCriterionId?: CriterionId;
}): EvaluationHistoryEntry[] {
  const {
    existingHistory,
    previousEvaluation,
    newEvaluation,
    weights,
    changeContext,
    changeNote,
    targetedCriterionId,
  } = params;

  const next = [...existingHistory];

  // Seed legacy previous evaluation if history was empty
  if (
    next.length === 0 &&
    previousEvaluation &&
    previousEvaluation.criteria.length > 0 &&
    previousEvaluation.evaluatedAt !== newEvaluation.evaluatedAt
  ) {
    next.push(
      createEvaluationHistoryEntry({
        conceptId: previousEvaluation.conceptId,
        evaluation: previousEvaluation,
        weights,
        changeContext: 'initial',
        changeNote: 'Archived prior evaluation before reassessment.',
      })
    );
  }

  // Avoid duplicate consecutive identical evaluatedAt entries
  const alreadyRecorded = next.some(
    (entry) =>
      entry.recordedAt === newEvaluation.evaluatedAt &&
      entry.changeContext === changeContext &&
      entry.targetedCriterionId === targetedCriterionId
  );

  if (!alreadyRecorded && newEvaluation.criteria.length > 0) {
    next.push(
      createEvaluationHistoryEntry({
        conceptId: newEvaluation.conceptId,
        evaluation: newEvaluation,
        weights,
        changeContext,
        changeNote,
        targetedCriterionId,
      })
    );
  }

  return next;
}

export interface EvaluationHistoryComparison {
  earlier: EvaluationHistoryEntry;
  later: EvaluationHistoryEntry;
  earlierDisplayScore: number | null;
  laterDisplayScore: number | null;
  scoreDelta: number | null;
  earlierStatus: 'complete' | 'incomplete';
  laterStatus: 'complete' | 'incomplete';
  ratedCountDelta: number;
  sourceCountDelta: number;
  criterionDeltas: Array<{
    criterionId: CriterionId;
    criterionLabel: string;
    earlierScore: number | null;
    laterScore: number | null;
    delta: number | null;
    changed: boolean;
  }>;
  changeContextLabel: string;
  interpretationNote: string;
}

export function compareEvaluationHistoryEntries(
  earlier: EvaluationHistoryEntry,
  later: EvaluationHistoryEntry,
  weights?: CriterionWeights
): EvaluationHistoryComparison {
  const earlierSummary = calculateEvaluationScores(
    earlier.evaluation.criteria,
    weights || earlier.weightsSnapshot
  );
  const laterSummary = calculateEvaluationScores(
    later.evaluation.criteria,
    weights || later.weightsSnapshot
  );

  const earlierDisplayScore =
    earlierSummary.overallStatus === 'complete'
      ? earlierSummary.overallScore
      : earlierSummary.provisionalWeightedIndex;
  const laterDisplayScore =
    laterSummary.overallStatus === 'complete'
      ? laterSummary.overallScore
      : laterSummary.provisionalWeightedIndex;

  const scoreDelta =
    earlierDisplayScore !== null && laterDisplayScore !== null
      ? Number((laterDisplayScore - earlierDisplayScore).toFixed(1))
      : null;

  const criterionDeltas = laterSummary.criterionResults.map((laterCrit) => {
    const earlierCrit = earlierSummary.criterionResults.find(
      (c) => c.criterionId === laterCrit.criterionId
    );
    const eScore =
      earlierCrit?.status === 'complete'
        ? earlierCrit.completeScore
        : earlierCrit?.provisionalScore ?? null;
    const lScore =
      laterCrit.status === 'complete'
        ? laterCrit.completeScore
        : laterCrit.provisionalScore;
    const delta =
      eScore !== null && lScore !== null
        ? Number((lScore - eScore).toFixed(1))
        : null;
    return {
      criterionId: laterCrit.criterionId,
      criterionLabel: laterCrit.criterionLabel,
      earlierScore: eScore,
      laterScore: lScore,
      delta,
      changed: delta !== null ? Math.abs(delta) >= 0.05 : eScore !== lScore,
    };
  });

  const contextMeta =
    EVALUATION_CHANGE_CONTEXT_LABELS[later.changeContext] ||
    EVALUATION_CHANGE_CONTEXT_LABELS['repeated-unchanged-concept'];

  return {
    earlier,
    later,
    earlierDisplayScore,
    laterDisplayScore,
    scoreDelta,
    earlierStatus: earlierSummary.overallStatus,
    laterStatus: laterSummary.overallStatus,
    ratedCountDelta:
      laterSummary.ratedSubcriteriaCount - earlierSummary.ratedSubcriteriaCount,
    sourceCountDelta:
      (later.evaluation.sources?.length || 0) -
      (earlier.evaluation.sources?.length || 0),
    criterionDeltas,
    changeContextLabel: contextMeta.label,
    interpretationNote: contextMeta.interpretationNote,
  };
}

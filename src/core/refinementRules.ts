import { calculateEvaluationScores } from './scoring.ts';
import type {
  CollaborationConcept,
  ConceptEvaluation,
  CriterionWeights,
  RefinementMethod,
  RefinementScope,
} from './types.ts';

export interface RefinementValidationResult {
  valid: boolean;
  message?: string;
}

export function validateRefinementRequestInput(params: {
  method: RefinementMethod;
  hasEvaluation: boolean;
  feedback?: string;
  selectedWeaknesses?: string[];
  updatedConstraints?: string;
}): RefinementValidationResult {
  const {
    method,
    hasEvaluation,
    feedback = '',
    selectedWeaknesses = [],
    updatedConstraints = '',
  } = params;

  if (method === 'auto') {
    if (!hasEvaluation) {
      return {
        valid: false,
        message:
          'Auto-Refine requires an existing Strategic Evaluation so the system knows which rubric weaknesses and evidence gaps to address. Run an evaluation first, or switch to Guided Refinement.',
      };
    }
    return { valid: true };
  }

  if (method === 'guided') {
    const hasFeedback = feedback.trim().length > 0;
    const hasSelected = selectedWeaknesses.some((w) => w.trim().length > 0);
    const hasConstraints = updatedConstraints.trim().length > 0;
    if (!hasFeedback && !hasSelected && !hasConstraints) {
      return {
        valid: false,
        message:
          'Enter refinement instructions, select at least one evaluation weakness to address, or update brief constraints before running Guided Refinement.',
      };
    }
    return { valid: true };
  }

  return { valid: true };
}

export function normalizeBrandIdentity(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[.,'"’`()\-_/]/g, ' ')
    .replace(/\b(inc|incorporated|ltd|limited|llc|gmbh|ag|sa|plc|corp|corporation|co)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export interface PartnerScopeEnforcementResult {
  allowed: boolean;
  partnerChanged: boolean;
  reason?: string;
}

export function enforceRefinementPartnerScope(params: {
  scope: RefinementScope;
  originalPartner: string;
  proposedPartner: string;
  allowPartnerPivot?: boolean;
}): PartnerScopeEnforcementResult {
  const { scope, originalPartner, proposedPartner, allowPartnerPivot = true } = params;
  const origNorm = normalizeBrandIdentity(originalPartner);
  const propNorm = normalizeBrandIdentity(proposedPartner);

  if (!propNorm) {
    return {
      allowed: false,
      partnerChanged: origNorm.length > 0,
      reason: 'Refined concept omitted the partner brand.',
    };
  }

  const partnerChanged = origNorm !== propNorm;
  if (!partnerChanged) {
    return { allowed: true, partnerChanged: false };
  }

  if (scope === 'optimize' || scope === 'reimagine') {
    return {
      allowed: false,
      partnerChanged: true,
      reason: `Refinement scope "${scope}" requires preserving both partner brands ("${originalPartner}"), but "${proposedPartner}" was returned.`,
    };
  }

  if (scope === 'strategic-pivot' && !allowPartnerPivot) {
    return {
      allowed: false,
      partnerChanged: true,
      reason: `Strategic Pivot did not receive explicit authorization to replace "${originalPartner}", so "${proposedPartner}" was rejected.`,
    };
  }

  return {
    allowed: true,
    partnerChanged: true,
  };
}

export function createBranchedConceptFromPivot(params: {
  originalConcept: CollaborationConcept;
  pivotedConcept: CollaborationConcept;
  rationaleSummary?: string;
}): CollaborationConcept {
  const { originalConcept, pivotedConcept, rationaleSummary } = params;
  const now = new Date().toISOString();
  const branchId = `branch-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

  return {
    ...pivotedConcept,
    id: branchId,
    isHypothetical: true,
    versionNumber: 1,
    createdAt: now,
    branchedFromConceptId: originalConcept.id,
    branchedFromVersion: originalConcept.versionNumber,
    rejected: false,
    rejectionReason: undefined,
    contributions: [
      {
        id: `contrib-branch-${Date.now().toString(36)}`,
        actor: 'ai',
        mode: pivotedConcept.ideationMode || originalConcept.ideationMode || 'ai-led',
        action: 'strategic-pivot-branch',
        summary:
          rationaleSummary?.trim() ||
          `Branched from "${originalConcept.conceptName}" (v${originalConcept.versionNumber}) via authorized Strategic Pivot.`,
        timestamp: now,
      },
    ],
  };
}

export interface EvaluationComparabilityResult {
  comparable: boolean;
  comparisonMode: 'complete-vs-complete' | 'matched-provisional' | 'non-comparable';
  beforeLabel: string;
  afterLabel: string;
  beforeValue: number | null;
  afterValue: number | null;
  netDelta: number | null;
  note: string;
}

export function checkEvaluationComparability(
  beforeEval: ConceptEvaluation | undefined,
  afterEval: ConceptEvaluation | undefined,
  weights: CriterionWeights
): EvaluationComparabilityResult {
  if (!beforeEval || !afterEval) {
    return {
      comparable: false,
      comparisonMode: 'non-comparable',
      beforeLabel: beforeEval ? 'Assessed' : 'Not evaluated',
      afterLabel: afterEval ? 'Assessed' : 'Not evaluated',
      beforeValue: null,
      afterValue: null,
      netDelta: null,
      note: 'Both versions must have evaluations before comparing overall scores.',
    };
  }

  const beforeSum = calculateEvaluationScores(beforeEval.criteria, weights);
  const afterSum = calculateEvaluationScores(afterEval.criteria, weights);

  if (
    beforeSum.overallStatus === 'complete' &&
    afterSum.overallStatus === 'complete' &&
    beforeSum.overallScore !== null &&
    afterSum.overallScore !== null
  ) {
    return {
      comparable: true,
      comparisonMode: 'complete-vs-complete',
      beforeLabel: `Overall ${beforeSum.overallScore.toFixed(1)}/100 (18/18)`,
      afterLabel: `Overall ${afterSum.overallScore.toFixed(1)}/100 (18/18)`,
      beforeValue: beforeSum.overallScore,
      afterValue: afterSum.overallScore,
      netDelta: afterSum.overallScore - beforeSum.overallScore,
      note: 'Both evaluations are 100% complete across all weighted criteria; net overall score delta is directly comparable.',
    };
  }

  const beforeRatedIds = beforeEval.criteria
    .flatMap((c) => c.subcriteria)
    .filter((s) => s.rating !== null)
    .map((s) => s.subcriterionId)
    .sort();
  const afterRatedIds = afterEval.criteria
    .flatMap((c) => c.subcriteria)
    .filter((s) => s.rating !== null)
    .map((s) => s.subcriterionId)
    .sort();

  const sameCoverage =
    beforeRatedIds.length > 0 &&
    beforeRatedIds.length === afterRatedIds.length &&
    beforeRatedIds.every((id, idx) => id === afterRatedIds[idx]);

  if (
    sameCoverage &&
    beforeSum.provisionalWeightedIndex !== null &&
    afterSum.provisionalWeightedIndex !== null
  ) {
    return {
      comparable: true,
      comparisonMode: 'matched-provisional',
      beforeLabel: `Provisional ${beforeSum.provisionalWeightedIndex.toFixed(1)}/100 (${beforeSum.ratedSubcriteriaCount}/18)`,
      afterLabel: `Provisional ${afterSum.provisionalWeightedIndex.toFixed(1)}/100 (${afterSum.ratedSubcriteriaCount}/18)`,
      beforeValue: beforeSum.provisionalWeightedIndex,
      afterValue: afterSum.provisionalWeightedIndex,
      netDelta: afterSum.provisionalWeightedIndex - beforeSum.provisionalWeightedIndex,
      note: `Both evaluations assessed the exact same ${beforeSum.ratedSubcriteriaCount}/18 subcriteria (provisional index comparison only).`,
    };
  }

  return {
    comparable: false,
    comparisonMode: 'non-comparable',
    beforeLabel:
      beforeSum.overallStatus === 'complete' && beforeSum.overallScore !== null
        ? `${beforeSum.overallScore.toFixed(1)}/100 (${beforeSum.ratedSubcriteriaCount}/18)`
        : beforeSum.provisionalWeightedIndex !== null
          ? `Prov. ${beforeSum.provisionalWeightedIndex.toFixed(1)} (${beforeSum.ratedSubcriteriaCount}/18)`
          : `Incomplete (${beforeSum.ratedSubcriteriaCount}/18)`,
    afterLabel:
      afterSum.overallStatus === 'complete' && afterSum.overallScore !== null
        ? `${afterSum.overallScore.toFixed(1)}/100 (${afterSum.ratedSubcriteriaCount}/18)`
        : afterSum.provisionalWeightedIndex !== null
          ? `Prov. ${afterSum.provisionalWeightedIndex.toFixed(1)} (${afterSum.ratedSubcriteriaCount}/18)`
          : `Incomplete (${afterSum.ratedSubcriteriaCount}/18)`,
    beforeValue:
      beforeSum.overallScore ?? beforeSum.provisionalWeightedIndex,
    afterValue:
      afterSum.overallScore ?? afterSum.provisionalWeightedIndex,
    netDelta: null,
    note: `Coverage changed (${beforeSum.ratedSubcriteriaCount}/18 vs. ${afterSum.ratedSubcriteriaCount}/18 rated subcriteria). Net overall delta is suppressed to avoid misleading comparisons; inspect per-criterion shifts instead.`,
  };
}

export interface PortfolioDiversitySummary {
  activeCount: number;
  uniquePartnersCount: number;
  uniqueFormatsCount: number;
  uniqueMechanismsCount: number;
  duplicatePartners: string[];
  formatConcentrationWarning?: string;
  mechanismOverlapWarning?: string;
}

export function analyzePortfolioDiversity(
  concepts: CollaborationConcept[],
  options?: { lockedPreferredPartner?: string }
): PortfolioDiversitySummary {
  const active = concepts.filter((c) => !c.rejected);
  const partnerCounts = new Map<string, string[]>();
  const formats = new Set<string>();
  const mechanisms = new Set<string>();
  const lockedNorm = options?.lockedPreferredPartner
    ? normalizeBrandIdentity(options.lockedPreferredPartner)
    : '';

  for (const c of active) {
    const key = normalizeBrandIdentity(c.partnerBrand);
    const list = partnerCounts.get(key) || [];
    list.push(c.partnerBrand);
    partnerCounts.set(key, list);
    formats.add(c.collaborationType);
    if (c.creativeMechanismTag?.trim()) {
      mechanisms.add(c.creativeMechanismTag.trim().toLowerCase());
    }
  }

  const duplicatePartners: string[] = [];
  for (const [key, names] of partnerCounts.entries()) {
    if (names.length > 1 && (!lockedNorm || key !== lockedNorm)) {
      duplicatePartners.push(names[0]);
    }
  }

  let formatConcentrationWarning: string | undefined;
  if (active.length >= 4 && formats.size <= 1) {
    formatConcentrationWarning =
      'All active concepts share the same collaboration format. Consider diversifying across product, service, experience, or campaign structures.';
  }

  let mechanismOverlapWarning: string | undefined;
  if (active.length >= 4 && mechanisms.size > 0 && mechanisms.size <= 2) {
    mechanismOverlapWarning =
      'Several portfolio concepts rely on similar creative mechanisms. Consider challenging assumptions to broaden strategic variety.';
  }

  return {
    activeCount: active.length,
    uniquePartnersCount: partnerCounts.size,
    uniqueFormatsCount: formats.size,
    uniqueMechanismsCount: mechanisms.size,
    duplicatePartners,
    formatConcentrationWarning,
    mechanismOverlapWarning,
  };
}

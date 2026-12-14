import { EVALUATION_RUBRIC, getCriterionLabel, getSubcriterionMeta } from './rubric.ts';
import type {
  BrandIntelligenceProfile,
  CollaborationConcept,
  ConceptEvaluation,
  CriterionAssessment,
  CriterionId,
  CriterionLinkedFinding,
  DevilsAdvocateCritique,
  GroundedSource,
  SubcriterionAssessment,
} from './types.ts';

export interface StructuredFinding {
  id: string;
  summary: string;
  categoryLabel?: string;
  criterionIds?: CriterionId[];
  subcriterionIds?: string[];
  severity?: 'info' | 'positive' | 'warning' | 'risk';
  reasoning?: string;
  supportingEvidence?: string;
  contradictoryEvidence?: string;
  assumptions?: string[];
  uncertainties?: string;
  sourceIds?: string[];
  sources?: GroundedSource[];
}

export const GENERAL_STRATEGIC_FINDING_LABEL = 'General Strategic Finding';

const VALID_CRITERION_IDS = new Set<CriterionId>(
  EVALUATION_RUBRIC.map((c) => c.id)
);

/**
 * Strips em/en dashes and compresses whitespace into crisp plain prose.
 */
export function sanitizeConciseProse(text: string): string {
  return text
    .replace(/[\u2014\u2013]/g, ': ')
    .replace(/\s+/g, ' ')
    .trim();
}

const ABBREV_DOT_PATTERN = /\b(vs|e\.g|i\.e|etc|approx|dept|est|fig|no|u\.s|u\.k)\./gi;

function splitSentencesSafe(clean: string): string[] {
  const placeholder = '\u0000';
  const protectedText = clean.replace(ABBREV_DOT_PATTERN, (m) =>
    m.replace(/\./g, placeholder)
  );
  return protectedText
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.replaceAll(placeholder, '.').trim())
    .filter(Boolean);
}

/**
 * Condenses a longer sentence or paragraph into a crisp scannable bullet
 * (targeting ~10 to 20 words where practical) without breaking mid-word.
 */
export function condenseToBullet(text: string, maxWords = 20): string {
  const clean = sanitizeConciseProse(text);
  if (!clean) return '';

  const sentences = splitSentencesSafe(clean);
  const firstSentence = sentences[0] || clean;
  const words = firstSentence.split(/\s+/).filter(Boolean);

  if (words.length <= maxWords) {
    return firstSentence;
  }

  const trimmed = words.slice(0, maxWords).join(' ').replace(/[,:;/-]+$/, '');
  return `${trimmed}...`;
}

/**
 * Extracts 1 to 2 crisp sentences for card/header summaries.
 */
export function condenseToShortSummary(text: string, maxSentences = 2, maxChars = 220): string {
  const clean = sanitizeConciseProse(text);
  if (!clean) return '';

  const sentences = splitSentencesSafe(clean);
  const joined = sentences.slice(0, maxSentences).join(' ');
  if (joined.length <= maxChars) return joined;

  const words = joined.split(/\s+/);
  let out = '';
  for (const w of words) {
    if ((out ? `${out} ${w}` : w).length > maxChars - 3) break;
    out = out ? `${out} ${w}` : w;
  }
  return `${out.replace(/[,:;/-]+$/, '')}...`;
}

/**
 * Derives 3 to 5 concise, individually expandable findings from a BrandIntelligenceProfile
 * without making any additional Gemini API calls.
 */
export function deriveBrandProfileFindings(
  profile: BrandIntelligenceProfile
): StructuredFinding[] {
  const findings: StructuredFinding[] = [];
  const sourceMap = new Map<string, GroundedSource>();
  for (const s of profile.sources || []) {
    sourceMap.set(s.id, s);
  }

  if (profile.brandIdentity) {
    findings.push({
      id: 'brand-identity',
      categoryLabel: 'Positioning',
      summary: condenseToBullet(profile.brandIdentity, 20),
      reasoning: profile.brandIdentity,
      supportingEvidence:
        profile.productsAndServices.length > 0
          ? `Core offerings: ${profile.productsAndServices.join('; ')}.`
          : undefined,
      sources: (profile.sources || []).slice(0, 3),
      assumptions: profile.assumptions.slice(0, 2),
    });
  }

  if (profile.organizationalCapabilities.length > 0) {
    const firstCap = profile.organizationalCapabilities[0];
    const extraCount = profile.organizationalCapabilities.length - 1;
    findings.push({
      id: 'brand-capabilities',
      categoryLabel: 'Capabilities',
      summary: condenseToBullet(
        extraCount > 0
          ? `${firstCap} (+${extraCount} additional organizational capabilities)`
          : firstCap,
        18
      ),
      reasoning: profile.organizationalCapabilities.join(' · '),
      supportingEvidence:
        profile.previousCollaborations.length > 0
          ? `Prior collaborations: ${profile.previousCollaborations.join('; ')}.`
          : undefined,
    });
  }

  if (profile.targetConsumers) {
    findings.push({
      id: 'brand-audience',
      categoryLabel: 'Audience',
      summary: condenseToBullet(profile.targetConsumers, 20),
      reasoning: profile.targetConsumers,
      supportingEvidence:
        profile.competitors.length > 0
          ? `Primary competitive set: ${profile.competitors.join(', ')}.`
          : undefined,
    });
  }

  if (profile.strategicOpportunities.length > 0) {
    findings.push({
      id: 'brand-opportunity',
      categoryLabel: 'Opportunity',
      severity: 'positive',
      summary: condenseToBullet(profile.strategicOpportunities[0], 20),
      reasoning: profile.strategicOpportunities.join(' · '),
      supportingEvidence:
        profile.marketTrends.length > 0
          ? `Market context: ${profile.marketTrends.join('; ')}.`
          : undefined,
    });
  }

  if (profile.strategicContradictions.length > 0) {
    const topTension = profile.strategicContradictions[0];
    findings.push({
      id: 'brand-tension',
      categoryLabel: 'Creative Tension',
      severity: 'warning',
      summary: condenseToBullet(
        `${topTension.tensionTitle}: ${topTension.creativeOpportunity}`,
        20
      ),
      reasoning: `${topTension.poleA} vs. ${topTension.poleB}. ${topTension.strategicImplication}`,
      supportingEvidence: `Creative opportunity: ${topTension.creativeOpportunity}`,
      uncertainties:
        profile.uncertainties.length > 0 ? profile.uncertainties.join(' · ') : undefined,
    });
  }

  if (findings.length > 0 && profile.claims.length > 0) {
    const citedIds = Array.from(
      new Set(profile.claims.flatMap((c) => c.sourceIds || []))
    );
    if (citedIds.length > 0) {
      findings[0].sourceIds = citedIds;
      findings[0].sources = citedIds
        .map((id) => sourceMap.get(id))
        .filter((s): s is GroundedSource => Boolean(s));
    }
  }

  return findings.slice(0, 5);
}

/**
 * Derives up to 3 concise, individually expandable key strategic findings
 * for a collaboration card's default view (Level 2).
 */
export function deriveConceptKeyFindings(
  concept: CollaborationConcept
): StructuredFinding[] {
  const findings: StructuredFinding[] = [];
  const conceptSources = concept.sources || [];

  const valueText =
    concept.potentialStrategicValue ||
    concept.businessObjectiveAddressed ||
    concept.creativeConnectionExplanation;
  if (valueText) {
    findings.push({
      id: `${concept.id}-finding-value`,
      categoryLabel: 'Strategic Value',
      severity: 'positive',
      summary: condenseToBullet(valueText, 18),
      reasoning: concept.creativeConnectionExplanation || valueText,
      supportingEvidence: `Primary brand brings: ${concept.primaryBrandContribution}. Partner brings: ${concept.partnerBrandContribution}.`,
      sources: conceptSources,
    });
  }

  if (concept.partnerReplacementCheck?.assessmentSummary) {
    findings.push({
      id: `${concept.id}-finding-partner`,
      categoryLabel: concept.partnerReplacementCheck.isPrimarilyDistributionArrangement
        ? 'Distribution Check'
        : 'Partner Distinctiveness',
      severity: concept.partnerReplacementCheck.isPrimarilyDistributionArrangement
        ? 'warning'
        : 'info',
      summary: condenseToBullet(concept.partnerReplacementCheck.assessmentSummary, 18),
      reasoning: concept.partnerReplacementCheck.combinedEnablement,
      supportingEvidence: concept.partnerReplacementCheck.substitutabilityAssessment,
      sources: conceptSources,
    });
  } else if (concept.originalityAssessment?.meaningfulDifferences) {
    findings.push({
      id: `${concept.id}-finding-originality`,
      categoryLabel: 'Differentiation',
      severity: 'info',
      summary: condenseToBullet(concept.originalityAssessment.meaningfulDifferences, 18),
      reasoning: concept.originalityAssessment.closestComparable
        ? `Closest comparable: ${concept.originalityAssessment.closestComparable}.`
        : undefined,
      uncertainties: concept.originalityAssessment.remainingUncertainty,
      sources: conceptSources,
    });
  }

  if (
    concept.briefAlignmentCheck &&
    !concept.briefAlignmentCheck.aligned &&
    concept.briefAlignmentCheck.conflicts.length > 0
  ) {
    const firstConflict = concept.briefAlignmentCheck.conflicts[0];
    findings.push({
      id: `${concept.id}-finding-risk`,
      categoryLabel: 'Brief Tension',
      severity: 'risk',
      summary: condenseToBullet(`${firstConflict.constraint}: ${firstConflict.tension}`, 18),
      reasoning: concept.briefAlignmentCheck.conflicts
        .map((c) => `${c.constraint}: ${c.tension}`)
        .join(' · '),
      assumptions: concept.preliminaryRisksAndAssumptions,
    });
  } else if (concept.preliminaryRisksAndAssumptions.length > 0) {
    findings.push({
      id: `${concept.id}-finding-risk`,
      categoryLabel: 'Key Risk',
      severity: 'warning',
      summary: condenseToBullet(concept.preliminaryRisksAndAssumptions[0], 18),
      reasoning: concept.preliminaryRisksAndAssumptions.join(' · '),
      assumptions: concept.preliminaryRisksAndAssumptions,
    });
  }

  return findings.slice(0, 3);
}

/**
 * Formats one or more validated criterion IDs into a clean rubric-derived label,
 * returning "General Strategic Finding" when no criterion can be confidently attributed.
 */
export function formatCriterionAssociationLabel(
  criterionIds: CriterionId[] | undefined,
  isGeneral?: boolean
): string {
  if (isGeneral || !criterionIds || criterionIds.length === 0) {
    return GENERAL_STRATEGIC_FINDING_LABEL;
  }
  const uniqueValid = Array.from(
    new Set(criterionIds.filter((id) => VALID_CRITERION_IDS.has(id)))
  );
  if (uniqueValid.length === 0) {
    return GENERAL_STRATEGIC_FINDING_LABEL;
  }
  return uniqueValid.map((id) => getCriterionLabel(id)).join(' · ');
}

const CRITERION_SIGNAL_PATTERNS: Record<CriterionId, RegExp[]> = {
  brandCompatibility: [
    /\bbrand\s+(fit|alignment|compatibility|identity|heritage|ethos|equity|restraint|positioning|dilution|values)\b/i,
    /\b(zero[- ]logo|aesthetic\s+(alignment|restraint|fit)|positioning\s+alignment|organizational\s+capabilities\s+complement|audience\s+overlap|brand\s+clash)\b/i,
  ],
  originality: [
    /\b(originality|novelty|differentiation|precedent|unconventional|creative\s+(combination|value|leap)|multi[- ]sensory\s+differentiation|distinctive\s+departure|category\s+clich[eé])\b/i,
  ],
  consumerAppeal: [
    /\b(consumer\s+(demand|appeal|need|needs|preference|rejection|adoption|willingness|pain\s+point|value)|customer\s+(value|appeal|demand|willingness)|target\s+(audience|segment|traveler|commuter|shopper)|price[- ]sensitivity\s+interview|market\s+demand|willingness\s+to\s+pay)\b/i,
  ],
  feasibility: [
    /\b(feasibility|hardware|certification|fcc|ce\b|lithium|battery|hazmat|freight|shipping|fulfillment|logistics|supply\s+chain|manufacturing|tooling|pcb|sku|moq|minimum\s+order|operational\s+(friction|barrier|readiness|complexity)|implementation\s+barrier|regulatory|compliance|timeline|6[- ]9\s+month|pilot\s+capital|capex|engineering\s+lead|warranty)\b/i,
  ],
  commercialPotential: [
    /\b(commercial\s+(potential|viability|terms|scale|model)|revenue|monetization|profitability|margin|gross\s+margin|wholesale|bom\s+cost|unit\s+economics|pricing|cannibalization|cost\s+split|mutual\s+strategic\s+benefit|roi\b|payback)\b/i,
  ],
  geoPotential: [
    /\b(\bgeo\b|generative\s+engine|ai\s+answer\s+engine|discovery\s+quer(y|ies)|discoverable\s+information|citation\s+tracking|semantic\s+association|search\s+visibility|editorial\s+index)\b/i,
  ],
};

/**
 * Conservatively resolves which rubric criterion (or criteria) a legacy string-only
 * finding actually belongs to. Never matches arbitrarily by array index and never
 * defaults to Brand Compatibility when uncertain; returns [] ("General Strategic Finding").
 */
export function inferCriterionIdsForFindingText(
  text: string,
  criteria?: CriterionAssessment[]
): { criterionIds: CriterionId[]; subcriterionIds: string[] } {
  const normalized = text.trim();
  if (!normalized) return { criterionIds: [], subcriterionIds: [] };

  const scores = new Map<CriterionId, number>();
  const matchedSubIds: string[] = [];

  for (const def of EVALUATION_RUBRIC) {
    let score = 0;

    // Explicit mention of the criterion's own rubric label
    if (normalized.toLowerCase().includes(def.label.toLowerCase())) {
      score += 4;
    }

    // Domain-specific rubric signal patterns
    for (const pattern of CRITERION_SIGNAL_PATTERNS[def.id]) {
      const matches = normalized.match(new RegExp(pattern.source, 'gi'));
      if (matches && matches.length > 0) {
        score += matches.length * 3;
      }
    }

    // Subcriterion exact label / strong content overlap within this evaluation
    const evalCrit = criteria?.find((c) => c.criterionId === def.id);
    if (evalCrit) {
      const findingTokens = new Set(
        normalized
          .toLowerCase()
          .split(/[^a-z0-9]+/)
          .filter((t) => t.length >= 5)
      );

      for (const sub of evalCrit.subcriteria) {
        if (normalized.toLowerCase().includes(sub.subcriterionLabel.toLowerCase())) {
          score += 4;
          if (!matchedSubIds.includes(sub.subcriterionId)) {
            matchedSubIds.push(sub.subcriterionId);
          }
          continue;
        }
        const subText = `${sub.explanation} ${sub.supportingEvidence} ${sub.contradictoryEvidence}`.toLowerCase();
        let tokenHits = 0;
        for (const tok of findingTokens) {
          if (subText.includes(tok)) tokenHits += 1;
        }
        if (tokenHits >= 4) {
          score += 2;
          if (!matchedSubIds.includes(sub.subcriterionId)) {
            matchedSubIds.push(sub.subcriterionId);
          }
        }
      }
    }

    if (score > 0) {
      scores.set(def.id, score);
    }
  }

  if (scores.size === 0) {
    return { criterionIds: [], subcriterionIds: [] };
  }

  const ranked = Array.from(scores.entries()).sort((a, b) => b[1] - a[1]);
  const topScore = ranked[0][1];

  // Require at least a clear signal (>= 3) so weak accidental word overlap falls back to General Strategic Finding
  if (topScore < 3) {
    return { criterionIds: [], subcriterionIds: [] };
  }

  // Keep primary criterion plus a genuine secondary criterion if it is comparably strong
  const selectedCriteria = ranked
    .filter(([, sc], idx) => idx === 0 || (sc >= 3 && sc >= topScore - 1))
    .slice(0, 2)
    .map(([id]) => id);

  const validSubIds = matchedSubIds.filter((sid) => {
    const meta = getSubcriterionMeta(sid);
    return meta ? selectedCriteria.includes(meta.criterionId) : false;
  });

  return {
    criterionIds: selectedCriteria,
    subcriterionIds: validSubIds,
  };
}

/**
 * Validates and normalizes an explicit CriterionLinkedFinding coming from the server
 * or saved session against EVALUATION_RUBRIC.
 */
export function normalizeCriterionLinkedFinding(
  raw: Partial<CriterionLinkedFinding> & { text: string },
  criteria?: CriterionAssessment[]
): CriterionLinkedFinding {
  const cleanText = raw.text.trim();
  const explicitSubIds = Array.isArray(raw.subcriterionIds)
    ? raw.subcriterionIds.filter((sid) => Boolean(getSubcriterionMeta(sid)))
    : [];

  const derivedCriteriaFromSubs = explicitSubIds
    .map((sid) => getSubcriterionMeta(sid)?.criterionId)
    .filter((id): id is CriterionId => Boolean(id));

  const explicitCriteria = Array.isArray(raw.criterionIds)
    ? raw.criterionIds.filter((id): id is CriterionId => VALID_CRITERION_IDS.has(id))
    : [];

  const mergedCriteria = Array.from(
    new Set([...explicitCriteria, ...derivedCriteriaFromSubs])
  );

  if (raw.isGeneral) {
    return {
      text: cleanText,
      criterionIds: [],
      subcriterionIds: [],
      isGeneral: true,
    };
  }

  if (mergedCriteria.length > 0) {
    return {
      text: cleanText,
      criterionIds: mergedCriteria,
      subcriterionIds: explicitSubIds.length > 0 ? explicitSubIds : undefined,
      isGeneral: false,
    };
  }

  const inferred = inferCriterionIdsForFindingText(cleanText, criteria);
  return {
    text: cleanText,
    criterionIds: inferred.criterionIds,
    subcriterionIds:
      inferred.subcriterionIds.length > 0 ? inferred.subcriterionIds : undefined,
    isGeneral: inferred.criterionIds.length === 0,
  };
}

/**
 * Matches evaluation strengths, weaknesses, and recommended next actions
 * strictly to their genuine originating rubric criterion and subcriteria.
 * Never assigns labels by array index or defaults to Brand Compatibility.
 */
export function buildEvaluationOverviewFindings(
  evaluation: ConceptEvaluation
): {
  strengths: StructuredFinding[];
  risks: StructuredFinding[];
  actions: StructuredFinding[];
} {
  const sourceMap = new Map<string, GroundedSource>();
  for (const s of evaluation.sources || []) {
    sourceMap.set(s.id, s);
  }

  const resolveSources = (ids: string[]) =>
    ids.map((id) => sourceMap.get(id)).filter((s): s is GroundedSource => Boolean(s));

  const findLinkedSubcriteria = (
    linked: CriterionLinkedFinding,
    preference: 'positive' | 'risk' | 'any'
  ): SubcriterionAssessment[] => {
    const out: SubcriterionAssessment[] = [];
    const seen = new Set<string>();

    // 1. Exact subcriterion IDs first
    if (linked.subcriterionIds && linked.subcriterionIds.length > 0) {
      for (const crit of evaluation.criteria) {
        for (const sub of crit.subcriteria) {
          if (linked.subcriterionIds.includes(sub.subcriterionId) && !seen.has(sub.subcriterionId)) {
            seen.add(sub.subcriterionId);
            out.push(sub);
          }
        }
      }
      if (out.length > 0) return out;
    }

    // 2. Otherwise pick the best matching subcriterion WITHIN the attributed criterion(s) ONLY
    for (const cid of linked.criterionIds) {
      const crit = evaluation.criteria.find((c) => c.criterionId === cid);
      if (!crit) continue;
      const sorted = [...crit.subcriteria].sort((a, b) => {
        if (preference === 'positive') {
          return (b.rating ?? -1) - (a.rating ?? -1);
        }
        if (preference === 'risk') {
          return (a.rating ?? -1) - (b.rating ?? -1);
        }
        return 0;
      });
      if (sorted[0] && !seen.has(sorted[0].subcriterionId)) {
        seen.add(sorted[0].subcriterionId);
        out.push(sorted[0]);
      }
    }
    return out;
  };

  const strengthInputs: CriterionLinkedFinding[] =
    evaluation.strategicStrengthFindings && evaluation.strategicStrengthFindings.length > 0
      ? evaluation.strategicStrengthFindings.map((f) =>
          normalizeCriterionLinkedFinding(f, evaluation.criteria)
        )
      : (evaluation.strategicStrengths || []).map((text) =>
          normalizeCriterionLinkedFinding({ text }, evaluation.criteria)
        );

  const weaknessInputs: CriterionLinkedFinding[] =
    evaluation.strategicWeaknessFindings && evaluation.strategicWeaknessFindings.length > 0
      ? evaluation.strategicWeaknessFindings.map((f) =>
          normalizeCriterionLinkedFinding(f, evaluation.criteria)
        )
      : (evaluation.strategicWeaknesses || []).map((text) =>
          normalizeCriterionLinkedFinding({ text }, evaluation.criteria)
        );

  const actionInputs: CriterionLinkedFinding[] =
    evaluation.recommendedActionFindings && evaluation.recommendedActionFindings.length > 0
      ? evaluation.recommendedActionFindings.map((f) =>
          normalizeCriterionLinkedFinding(f, evaluation.criteria)
        )
      : (evaluation.recommendedValidationSteps || []).map((text) =>
          normalizeCriterionLinkedFinding({ text }, evaluation.criteria)
        );

  const strengths: StructuredFinding[] = strengthInputs.slice(0, 3).map((linked, idx) => {
    const subs = findLinkedSubcriteria(linked, 'positive');
    const primarySub = subs[0];
    const sourceIds = Array.from(new Set(subs.flatMap((s) => s.sourceIds || [])));
    const condensed = condenseToBullet(linked.text, 20);
    return {
      id: `eval-strength-${idx}`,
      categoryLabel: formatCriterionAssociationLabel(linked.criterionIds, linked.isGeneral),
      criterionIds: linked.criterionIds,
      subcriterionIds: subs.map((s) => s.subcriterionId),
      severity: 'positive',
      summary: condensed,
      reasoning:
        linked.text !== condensed
          ? linked.text
          : primarySub?.explanation || linked.text,
      supportingEvidence: primarySub?.supportingEvidence,
      contradictoryEvidence: primarySub?.contradictoryEvidence,
      assumptions: primarySub?.materialAssumptions,
      uncertainties: primarySub?.uncertaintyAndLimitations,
      sourceIds,
      sources: resolveSources(sourceIds),
    };
  });

  const risks: StructuredFinding[] = weaknessInputs.slice(0, 3).map((linked, idx) => {
    const subs = findLinkedSubcriteria(linked, 'risk');
    const primarySub = subs[0];
    const sourceIds = Array.from(new Set(subs.flatMap((s) => s.sourceIds || [])));
    const condensed = condenseToBullet(linked.text, 20);
    return {
      id: `eval-risk-${idx}`,
      categoryLabel: formatCriterionAssociationLabel(linked.criterionIds, linked.isGeneral),
      criterionIds: linked.criterionIds,
      subcriterionIds: subs.map((s) => s.subcriterionId),
      severity: 'risk',
      summary: condensed,
      reasoning:
        linked.text !== condensed
          ? linked.text
          : primarySub?.explanation || linked.text,
      supportingEvidence: primarySub?.supportingEvidence,
      contradictoryEvidence: primarySub?.contradictoryEvidence,
      assumptions: primarySub?.materialAssumptions,
      uncertainties: primarySub?.uncertaintyAndLimitations,
      sourceIds,
      sources: resolveSources(sourceIds),
    };
  });

  const validationTests = evaluation.strategicValidationPlan?.lowCostValidationTests || [];
  const actions: StructuredFinding[] = actionInputs.slice(0, 3).map((linked, idx) => {
    const subs = findLinkedSubcriteria(linked, 'risk');
    const sourceIds = Array.from(new Set(subs.flatMap((s) => s.sourceIds || [])));
    const linkedTest = validationTests.find((t) => {
      const actionWords = linked.text
        .toLowerCase()
        .split(/[^a-z0-9]+/)
        .filter((w) => w.length >= 5);
      const testBlob = `${t.assumption} ${t.testMethod}`.toLowerCase();
      return actionWords.filter((w) => testBlob.includes(w)).length >= 2;
    });
    const baseLabel = formatCriterionAssociationLabel(linked.criterionIds, linked.isGeneral);
    return {
      id: `eval-action-${idx}`,
      categoryLabel: baseLabel,
      criterionIds: linked.criterionIds,
      subcriterionIds: subs.map((s) => s.subcriterionId),
      severity: 'info',
      summary: condenseToBullet(linked.text, 20),
      reasoning: linkedTest
        ? `${linked.text} (Tests assumption: ${linkedTest.assumption}. Method: ${linkedTest.testMethod}.)`
        : linked.text,
      supportingEvidence: linkedTest
        ? `Expected signal: ${linkedTest.expectedSignal}`
        : subs[0]?.uncertaintyAndLimitations,
      assumptions: evaluation.strategicValidationPlan?.materialAssumptions.slice(0, 2),
      sourceIds,
      sources: resolveSources(sourceIds),
    };
  });

  return { strengths, risks, actions };
}

/**
 * Converts a Devil's Advocate critique into concise individually expandable findings
 * with explicit originating rubric criterion labels so risk categories never misattribute.
 */
export function buildDevilsAdvocateFindings(
  critique: DevilsAdvocateCritique
): StructuredFinding[] {
  const items: StructuredFinding[] = [];
  const critiqueSources = critique.sources || [];

  const pushGroup = (
    prefix: string,
    criterionId: CriterionId | null,
    subLabel: string,
    severity: StructuredFinding['severity'],
    list: string[]
  ) => {
    const criterionPrefix = criterionId
      ? getCriterionLabel(criterionId)
      : GENERAL_STRATEGIC_FINDING_LABEL;
    list.forEach((entry, i) => {
      items.push({
        id: `da-${prefix}-${i}`,
        categoryLabel: `${criterionPrefix} · ${subLabel}`,
        criterionIds: criterionId ? [criterionId] : [],
        severity,
        summary: condenseToBullet(entry, 20),
        reasoning: entry,
        sources: critiqueSources,
      });
    });
  };

  pushGroup(
    'dilution',
    'brandCompatibility',
    'Brand Dilution',
    'risk',
    critique.brandDilutionRisks || []
  );
  pushGroup(
    'rejection',
    'consumerAppeal',
    'Consumer Rejection',
    'risk',
    critique.consumerRejectionRisks || []
  );
  pushGroup(
    'contradiction',
    null,
    'Strategic Contradiction',
    'warning',
    critique.strategicContradictions || []
  );
  pushGroup(
    'commercial',
    'commercialPotential',
    'Commercial Risk',
    'warning',
    critique.commercialWeaknesses || []
  );
  pushGroup(
    'barrier',
    'feasibility',
    'Implementation Barrier',
    'warning',
    critique.implementationBarriers || []
  );
  pushGroup(
    'reputation',
    'brandCompatibility',
    'Reputational Risk',
    'risk',
    critique.reputationalRisks || []
  );

  (critique.capabilityGapsAndMitigationPaths || []).forEach((g, i) => {
    items.push({
      id: `da-capability-${i}`,
      categoryLabel: `${getCriterionLabel('feasibility')} · Capability Gap`,
      criterionIds: ['feasibility'],
      severity: 'warning',
      summary: condenseToBullet(g.gap, 20),
      reasoning: g.gap,
      supportingEvidence: `Mitigation options: ${g.mitigationOptions}`,
      sources: critiqueSources,
    });
  });

  pushGroup(
    'geo',
    'geoPotential',
    'GEO Assumption Risk',
    'info',
    critique.unsupportedGeoAssumptions || []
  );

  return items;
}

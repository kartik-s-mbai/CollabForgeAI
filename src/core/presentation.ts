import type {
  BrandIntelligenceProfile,
  CollaborationConcept,
  ConceptEvaluation,
  CriterionAssessment,
  DevilsAdvocateCritique,
  GroundedSource,
} from './types.ts';

export interface StructuredFinding {
  id: string;
  summary: string;
  categoryLabel?: string;
  severity?: 'info' | 'positive' | 'warning' | 'risk';
  reasoning?: string;
  supportingEvidence?: string;
  contradictoryEvidence?: string;
  assumptions?: string[];
  uncertainties?: string;
  sourceIds?: string[];
  sources?: GroundedSource[];
}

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

  // Attach claim-backed source links if available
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

  // Finding 1: Core Strategic Value / Why It Works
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

  // Finding 2: Partner Distinctiveness or Precedent Differentiation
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

  // Finding 3: Primary Risk, Brief Conflict, or Key Assumption
  if (concept.briefAlignmentCheck && !concept.briefAlignmentCheck.aligned && concept.briefAlignmentCheck.conflicts.length > 0) {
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
 * Matches evaluation strengths, weaknesses, and recommended next actions
 * to supporting subcriterion context so every bullet expands individually
 * with concrete evidence, sources, contradictions, and assumptions.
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

  const allSubs = evaluation.criteria.flatMap((c: CriterionAssessment) =>
    c.subcriteria.map((sub) => ({ criterionLabel: c.criterionLabel, sub }))
  );

  const topPositiveSubs = [...allSubs]
    .filter((item) => item.sub.rating !== null && item.sub.rating >= 3)
    .sort((a, b) => (b.sub.rating ?? 0) - (a.sub.rating ?? 0));

  const topRiskSubs = [...allSubs]
    .filter((item) => item.sub.rating === null || item.sub.rating <= 2)
    .sort((a, b) => (a.sub.rating ?? -1) - (b.sub.rating ?? -1));

  const resolveSources = (ids: string[]) =>
    ids.map((id) => sourceMap.get(id)).filter((s): s is GroundedSource => Boolean(s));

  const strengths: StructuredFinding[] = evaluation.strategicStrengths
    .slice(0, 3)
    .map((text, idx) => {
      const matched = topPositiveSubs[idx] || allSubs[idx];
      return {
        id: `eval-strength-${idx}`,
        categoryLabel: matched ? matched.criterionLabel : 'Strength',
        severity: 'positive',
        summary: condenseToBullet(text, 20),
        reasoning: text !== condenseToBullet(text, 20) ? text : matched?.sub.explanation,
        supportingEvidence: matched?.sub.supportingEvidence,
        contradictoryEvidence: matched?.sub.contradictoryEvidence,
        assumptions: matched?.sub.materialAssumptions,
        uncertainties: matched?.sub.uncertaintyAndLimitations,
        sourceIds: matched?.sub.sourceIds,
        sources: matched ? resolveSources(matched.sub.sourceIds) : [],
      };
    });

  const risks: StructuredFinding[] = evaluation.strategicWeaknesses
    .slice(0, 3)
    .map((text, idx) => {
      const matched = topRiskSubs[idx] || allSubs[idx];
      return {
        id: `eval-risk-${idx}`,
        categoryLabel: matched ? matched.criterionLabel : 'Risk',
        severity: 'risk',
        summary: condenseToBullet(text, 20),
        reasoning: text !== condenseToBullet(text, 20) ? text : matched?.sub.explanation,
        supportingEvidence: matched?.sub.supportingEvidence,
        contradictoryEvidence: matched?.sub.contradictoryEvidence,
        assumptions: matched?.sub.materialAssumptions,
        uncertainties: matched?.sub.uncertaintyAndLimitations,
        sourceIds: matched?.sub.sourceIds,
        sources: matched ? resolveSources(matched.sub.sourceIds) : [],
      };
    });

  const validationTests = evaluation.strategicValidationPlan?.lowCostValidationTests || [];
  const actions: StructuredFinding[] = evaluation.recommendedValidationSteps
    .slice(0, 3)
    .map((text, idx) => {
      const linkedTest = validationTests[idx];
      return {
        id: `eval-action-${idx}`,
        categoryLabel: linkedTest ? 'Validation Test' : 'Next Action',
        severity: 'info',
        summary: condenseToBullet(text, 20),
        reasoning: linkedTest
          ? `Tests assumption: ${linkedTest.assumption}. Method: ${linkedTest.testMethod}.`
          : text,
        supportingEvidence: linkedTest
          ? `Expected signal: ${linkedTest.expectedSignal}`
          : evaluation.conditionalFeasibility?.budgetFitNote,
        assumptions: evaluation.strategicValidationPlan?.materialAssumptions.slice(0, 2),
      };
    });

  return { strengths, risks, actions };
}

/**
 * Converts a Devil's Advocate critique into concise individually expandable findings
 * grouped for rapid risk triage without hiding critical evidence or citations.
 */
export function buildDevilsAdvocateFindings(
  critique: DevilsAdvocateCritique
): StructuredFinding[] {
  const items: StructuredFinding[] = [];
  const critiqueSources = critique.sources || [];

  const pushGroup = (
    prefix: string,
    label: string,
    severity: StructuredFinding['severity'],
    list: string[]
  ) => {
    list.forEach((entry, i) => {
      items.push({
        id: `da-${prefix}-${i}`,
        categoryLabel: label,
        severity,
        summary: condenseToBullet(entry, 20),
        reasoning: entry,
        sources: critiqueSources,
      });
    });
  };

  pushGroup('dilution', 'Brand Dilution', 'risk', critique.brandDilutionRisks || []);
  pushGroup('rejection', 'Consumer Rejection', 'risk', critique.consumerRejectionRisks || []);
  pushGroup('contradiction', 'Strategic Contradiction', 'warning', critique.strategicContradictions || []);
  pushGroup('commercial', 'Commercial Risk', 'warning', critique.commercialWeaknesses || []);
  pushGroup('barrier', 'Implementation Barrier', 'warning', critique.implementationBarriers || []);
  pushGroup('reputation', 'Reputational Risk', 'risk', critique.reputationalRisks || []);

  (critique.capabilityGapsAndMitigationPaths || []).forEach((g, i) => {
    items.push({
      id: `da-capability-${i}`,
      categoryLabel: 'Capability Gap',
      severity: 'warning',
      summary: condenseToBullet(g.gap, 20),
      reasoning: g.gap,
      supportingEvidence: `Mitigation options: ${g.mitigationOptions}`,
      sources: critiqueSources,
    });
  });

  pushGroup('geo', 'GEO Assumption Risk', 'info', critique.unsupportedGeoAssumptions || []);

  return items;
}

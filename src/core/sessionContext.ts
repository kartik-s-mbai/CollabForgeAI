import {
  getBusinessSizeShortLabel,
  normalizeBusinessSize,
} from './businessProfile.ts';
import {
  doesPartnerMatchPreferred,
  formatPartnerPreferenceSummary,
  getActivePreferredPartner,
  getEffectivePartnerMode,
} from './partnerPreference.ts';
import { normalizeBrandIdentity } from './refinementRules.ts';
import { createEmptyBrief } from './sampleBrief.ts';
import { DEFAULT_CRITERION_WEIGHTS } from './rubric.ts';
import type {
  BrandIntelligenceProfile,
  BusinessBrief,
  CollaborationConcept,
  SavedSessionRecord,
  SessionState,
} from './types.ts';

/**
 * Generates a unique, collision-resistant identifier for an isolated workspace session.
 */
export function createSessionId(): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `sess-${Date.now().toString(36)}-${rand}`;
}

/**
 * Computes a deterministic fingerprint for the material requirements of a BusinessBrief.
 * Any change to primary brand, preferred partner, partner preference mode, business objective,
 * audience, geography, budget, timeline, risk posture, format, or non-negotiable constraints
 * produces a new briefId so earlier concepts can be separated cleanly from newly generated ones.
 */
export function computeBriefFingerprint(brief: BusinessBrief): string {
  const activePartner = getActivePreferredPartner(brief);
  const effectiveMode = getEffectivePartnerMode(brief, undefined, activePartner);
  const canonical = [
    normalizeBrandIdentity(brief.primaryBrand || ''),
    normalizeBrandIdentity(activePartner),
    effectiveMode,
    (brief.businessObjective || '').trim().toLowerCase().replace(/\s+/g, ' '),
    brief.targetAudienceUnknown
      ? '__unknown__'
      : (brief.targetAudience || '').trim().toLowerCase().replace(/\s+/g, ' '),
    brief.geographicMarketUnknown
      ? '__unknown__'
      : (brief.geographicMarket || '').trim().toLowerCase().replace(/\s+/g, ' '),
    normalizeBusinessSize(brief.businessSize),
    (brief.budgetRange || '').trim().toLowerCase().replace(/\s+/g, ' '),
    brief.budgetFlexibility || 'unknown',
    (brief.availableResources || '').trim().toLowerCase().replace(/\s+/g, ' '),
    (brief.operationalConstraints || '').trim().toLowerCase().replace(/\s+/g, ' '),
    (brief.manualBusinessOverview || '').trim().toLowerCase().replace(/\s+/g, ' '),
    (brief.timeRequirements || '').trim().toLowerCase().replace(/\s+/g, ' '),
    brief.riskTolerance || 'balanced',
    brief.collaborationType || 'open',
    (brief.brandValuesAndConstraints || '').trim().toLowerCase().replace(/\s+/g, ' '),
    (brief.additionalContext || '').trim().toLowerCase().replace(/\s+/g, ' '),
  ].join('|');

  // Deterministic 32-bit FNV-1a hash expressed in base36 (fast, zero external deps)
  let hash = 0x811c9dc5;
  for (let i = 0; i < canonical.length; i++) {
    hash ^= canonical.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  const brandSlug = normalizeBrandIdentity(brief.primaryBrand || 'draft')
    .replace(/\s+/g, '-')
    .slice(0, 18) || 'draft';
  return `brief-${brandSlug}-${hash.toString(36)}`;
}

/**
 * Returns an immutable shallow copy of the BusinessBrief suitable for storing on a concept.
 */
export function createBriefSnapshot(brief: BusinessBrief): BusinessBrief {
  return {
    primaryBrand: brief.primaryBrand,
    preferredPartner: brief.preferredPartner,
    preferredPartnerUnknown: brief.preferredPartnerUnknown,
    preferredPartnerMode: brief.preferredPartnerMode || 'preferred-only',
    businessObjective: brief.businessObjective,
    targetAudience: brief.targetAudience,
    targetAudienceUnknown: brief.targetAudienceUnknown,
    geographicMarket: brief.geographicMarket,
    geographicMarketUnknown: brief.geographicMarketUnknown,
    businessSize: normalizeBusinessSize(brief.businessSize),
    budgetRange: brief.budgetRange,
    budgetFlexibility: brief.budgetFlexibility,
    availableResources: brief.availableResources || '',
    operationalConstraints: brief.operationalConstraints || '',
    manualBusinessOverview: brief.manualBusinessOverview || '',
    timeRequirements: brief.timeRequirements || '',
    riskTolerance: brief.riskTolerance,
    collaborationType: brief.collaborationType,
    brandValuesAndConstraints: brief.brandValuesAndConstraints,
    additionalContext: brief.additionalContext,
  };
}

/**
 * Resolves the authoritative primary brand for a specific concept.
 * ALWAYS prefers the concept's own stored primaryBrand / briefSnapshot.primaryBrand
 * so changing the global brief brand NEVER relabels historical concepts.
 */
export function getConceptPrimaryBrand(
  concept: Pick<CollaborationConcept, 'primaryBrand' | 'briefSnapshot'> | null | undefined,
  fallbackPrimaryBrand?: string
): string {
  const stored = concept?.primaryBrand?.trim();
  if (stored) return stored;
  const fromSnapshot = concept?.briefSnapshot?.primaryBrand?.trim();
  if (fromSnapshot) return fromSnapshot;
  return (fallbackPrimaryBrand || '').trim() || 'Focal Brand';
}

/**
 * Resolves the effective BusinessBrief for operations targeting an individual concept
 * (Evaluate, Devil's Advocate, Refine, Prototype, Report).
 * Uses the concept's own briefSnapshot when present, ensuring concept-specific brand context
 * is always preserved even if the user later edited their active brief.
 */
export function getConceptEffectiveBrief(
  concept: Pick<CollaborationConcept, 'primaryBrand' | 'briefSnapshot'> | null | undefined,
  currentBrief: BusinessBrief
): BusinessBrief {
  if (concept?.briefSnapshot && concept.briefSnapshot.primaryBrand?.trim()) {
    return createBriefSnapshot(concept.briefSnapshot);
  }
  const conceptBrand = getConceptPrimaryBrand(concept, currentBrief.primaryBrand);
  return {
    ...createBriefSnapshot(currentBrief),
    primaryBrand: conceptBrand,
  };
}

/**
 * Stamps immutable brand, brief snapshot, and session identity metadata onto a concept
 * without overwriting an already-recorded primaryBrand or briefSnapshot.
 */
export function stampConceptContext(
  concept: CollaborationConcept,
  context: {
    brief: BusinessBrief;
    sessionId: string;
    briefId?: string;
    forceOverwrite?: boolean;
  }
): CollaborationConcept {
  const computedBriefId = context.briefId || computeBriefFingerprint(context.brief);
  const existingBrand = concept.primaryBrand?.trim();
  const primaryBrand =
    context.forceOverwrite || !existingBrand
      ? context.brief.primaryBrand.trim() || existingBrand || ''
      : existingBrand;

  return {
    ...concept,
    primaryBrand: primaryBrand || undefined,
    sessionId:
      context.forceOverwrite || !concept.sessionId
        ? context.sessionId
        : concept.sessionId,
    briefId:
      context.forceOverwrite || !concept.briefId
        ? computedBriefId
        : concept.briefId,
    briefSnapshot:
      context.forceOverwrite || !concept.briefSnapshot
        ? createBriefSnapshot(context.brief)
        : concept.briefSnapshot,
  };
}

/**
 * Returns true when the active session already contains generated or authored strategic artifacts
 * that would become invalid if the primary brand changes.
 */
export function hasSessionStrategicContext(
  session: Pick<
    SessionState,
    | 'brandProfile'
    | 'discoveryQuestions'
    | 'concepts'
    | 'evaluations'
    | 'versionHistory'
    | 'prototypes'
    | 'reportSummary'
  >
): boolean {
  return Boolean(
    session.brandProfile ||
      session.discoveryQuestions.length > 0 ||
      session.concepts.length > 0 ||
      Object.keys(session.evaluations || {}).length > 0 ||
      Object.keys(session.versionHistory || {}).length > 0 ||
      Object.keys(session.prototypes || {}).length > 0 ||
      Boolean(session.reportSummary)
  );
}

/**
 * Determines whether changing the primary brand from `committedPrimaryBrand` to `candidatePrimaryBrand`
 * represents a genuine brand switch requiring session isolation (case- and punctuation-insensitive).
 */
export function isMaterialPrimaryBrandChange(
  committedPrimaryBrand: string,
  candidatePrimaryBrand: string
): boolean {
  const prevNorm = normalizeBrandIdentity(committedPrimaryBrand || '');
  const nextNorm = normalizeBrandIdentity(candidatePrimaryBrand || '');
  if (!prevNorm || !nextNorm) return false;
  return prevNorm !== nextNorm;
}

/**
 * Summarizes material differences between a concept's original brief snapshot and the active brief.
 */
export function summarizeBriefDifferences(
  originalBrief: BusinessBrief | undefined,
  currentBrief: BusinessBrief
): string[] {
  if (!originalBrief) return ['Brief requirements updated'];
  const diffs: string[] = [];

  if (
    normalizeBrandIdentity(originalBrief.primaryBrand) !==
    normalizeBrandIdentity(currentBrief.primaryBrand)
  ) {
    diffs.push(
      `Primary brand: ${originalBrief.primaryBrand || 'Unspecified'} -> ${currentBrief.primaryBrand || 'Unspecified'}`
    );
  }

  const oldPartner = getActivePreferredPartner(originalBrief);
  const newPartner = getActivePreferredPartner(currentBrief);
  if (normalizeBrandIdentity(oldPartner) !== normalizeBrandIdentity(newPartner)) {
    diffs.push(
      `Preferred partner: ${oldPartner || 'Open discovery'} -> ${newPartner || 'Open discovery'}`
    );
  } else if (
    oldPartner &&
    getEffectivePartnerMode(originalBrief) !== getEffectivePartnerMode(currentBrief)
  ) {
    const oldSummary = formatPartnerPreferenceSummary(originalBrief);
    const newSummary = formatPartnerPreferenceSummary(currentBrief);
    diffs.push(`Partner mode: ${oldSummary.shortLabel} -> ${newSummary.shortLabel}`);
  }

  if (
    (originalBrief.businessObjective || '').trim().toLowerCase() !==
    (currentBrief.businessObjective || '').trim().toLowerCase()
  ) {
    diffs.push('Business goal updated');
  }

  const oldAud = originalBrief.targetAudienceUnknown
    ? ''
    : (originalBrief.targetAudience || '').trim().toLowerCase();
  const newAud = currentBrief.targetAudienceUnknown
    ? ''
    : (currentBrief.targetAudience || '').trim().toLowerCase();
  if (oldAud !== newAud) {
    diffs.push('Target audience updated');
  }

  const oldMarket = originalBrief.geographicMarketUnknown
    ? ''
    : (originalBrief.geographicMarket || '').trim().toLowerCase();
  const newMarket = currentBrief.geographicMarketUnknown
    ? ''
    : (currentBrief.geographicMarket || '').trim().toLowerCase();
  if (oldMarket !== newMarket) {
    diffs.push('Target market updated');
  }

  const oldSize = normalizeBusinessSize(originalBrief.businessSize);
  const newSize = normalizeBusinessSize(currentBrief.businessSize);
  if (oldSize !== newSize) {
    diffs.push(
      `Business size: ${getBusinessSizeShortLabel(oldSize) || 'Unspecified'} -> ${getBusinessSizeShortLabel(newSize) || 'Unspecified'}`
    );
  }

  if (
    (originalBrief.budgetRange || '').trim().toLowerCase() !==
      (currentBrief.budgetRange || '').trim().toLowerCase() ||
    originalBrief.budgetFlexibility !== currentBrief.budgetFlexibility
  ) {
    diffs.push('Budget constraints updated');
  }

  if (
    (originalBrief.availableResources || '').trim().toLowerCase() !==
    (currentBrief.availableResources || '').trim().toLowerCase()
  ) {
    diffs.push('Available resources updated');
  }

  if (
    (originalBrief.operationalConstraints || '').trim().toLowerCase() !==
    (currentBrief.operationalConstraints || '').trim().toLowerCase()
  ) {
    diffs.push('Operational constraints updated');
  }

  if (
    (originalBrief.manualBusinessOverview || '').trim().toLowerCase() !==
    (currentBrief.manualBusinessOverview || '').trim().toLowerCase()
  ) {
    diffs.push('Manual business overview updated');
  }

  if (
    (originalBrief.timeRequirements || '').trim().toLowerCase() !==
    (currentBrief.timeRequirements || '').trim().toLowerCase()
  ) {
    diffs.push('Timeline updated');
  }

  if (originalBrief.riskTolerance !== currentBrief.riskTolerance) {
    diffs.push(
      `Risk posture: ${originalBrief.riskTolerance} -> ${currentBrief.riskTolerance}`
    );
  }

  if (originalBrief.collaborationType !== currentBrief.collaborationType) {
    diffs.push(
      `Format scope: ${originalBrief.collaborationType} -> ${currentBrief.collaborationType}`
    );
  }

  if (
    (originalBrief.brandValuesAndConstraints || '').trim().toLowerCase() !==
    (currentBrief.brandValuesAndConstraints || '').trim().toLowerCase()
  ) {
    diffs.push('Brand guardrails updated');
  }

  return diffs.length > 0 ? diffs : ['Brief context updated'];
}

export interface PartitionedConcepts {
  activeBriefId: string;
  activeBriefConcepts: CollaborationConcept[];
  historicalBriefConcepts: CollaborationConcept[];
}

/**
 * Separates concepts belonging to the current active brief from preserved concepts
 * generated under an earlier preferred partner or materially changed brief requirements.
 * Prevents incompatible historical concepts from mixing automatically into the active portfolio.
 */
export function partitionConceptsByActiveBrief(
  concepts: CollaborationConcept[],
  currentBrief: BusinessBrief,
  currentSessionId?: string
): PartitionedConcepts {
  const activeBriefId = computeBriefFingerprint(currentBrief);
  const currentBrandNorm = normalizeBrandIdentity(currentBrief.primaryBrand || '');
  const activePartner = getActivePreferredPartner(currentBrief);
  const effectiveMode = getEffectivePartnerMode(currentBrief, undefined, activePartner);

  const activeBriefConcepts: CollaborationConcept[] = [];
  const historicalBriefConcepts: CollaborationConcept[] = [];

  for (const concept of concepts) {
    // Session mismatch always belongs in historical (never active)
    if (
      currentSessionId &&
      concept.sessionId &&
      concept.sessionId !== currentSessionId
    ) {
      historicalBriefConcepts.push(concept);
      continue;
    }

    // Primary brand mismatch always belongs in historical (never active)
    const conceptBrandNorm = normalizeBrandIdentity(
      concept.primaryBrand || concept.briefSnapshot?.primaryBrand || ''
    );
    if (currentBrandNorm && conceptBrandNorm && conceptBrandNorm !== currentBrandNorm) {
      historicalBriefConcepts.push(concept);
      continue;
    }

    // Preferred Partner Only mismatch always separates non-matching concepts into historical
    if (
      effectiveMode === 'preferred-only' &&
      activePartner &&
      !doesPartnerMatchPreferred(concept.partnerBrand, activePartner)
    ) {
      historicalBriefConcepts.push(concept);
      continue;
    }

    // Brief fingerprint check: concepts with a recorded briefId must match the active briefId
    if (concept.briefId && concept.briefId !== activeBriefId) {
      historicalBriefConcepts.push(concept);
      continue;
    }

    activeBriefConcepts.push(concept);
  }

  return {
    activeBriefId,
    activeBriefConcepts,
    historicalBriefConcepts,
  };
}

/**
 * Creates a deep-cloned SavedSessionRecord suitable for preserving in session history.
 */
export function createSavedSessionRecord(session: SessionState): SavedSessionRecord {
  const clonedState: SessionState = JSON.parse(JSON.stringify(session));
  const primaryBrand =
    clonedState.brief.primaryBrand.trim() ||
    clonedState.committedPrimaryBrand?.trim() ||
    'Untitled Brand';
  const preferredPartner = getActivePreferredPartner(clonedState.brief);
  const activeConcepts = clonedState.concepts.filter((c) => !c.rejected).length;
  const evalCount = Object.keys(clonedState.evaluations || {}).length;

  return {
    sessionId: clonedState.sessionId || createSessionId(),
    title: preferredPartner ? `${primaryBrand} × ${preferredPartner}` : primaryBrand,
    primaryBrand,
    preferredPartner,
    savedAt: clonedState.lastUpdated || new Date().toISOString(),
    conceptCount: activeConcepts,
    evaluationCount: evalCount,
    isDemoSession: Boolean(clonedState.isDemoSession),
    state: clonedState,
  };
}

/**
 * Upserts a session into saved session history (deduplicated by sessionId, newest first).
 * Never stores empty scratch sessions with no brand and no strategic artifacts.
 */
export function upsertSessionRecord(
  history: SavedSessionRecord[],
  session: SessionState,
  maxEntries = 20
): SavedSessionRecord[] {
  const hasBrand = Boolean(session.brief.primaryBrand.trim());
  const hasContext = hasSessionStrategicContext(session);
  if (!hasBrand && !hasContext) {
    return history;
  }

  const record = createSavedSessionRecord(session);
  const filtered = history.filter((item) => item.sessionId !== record.sessionId);
  return [record, ...filtered].slice(0, maxEntries);
}

/**
 * Initializes a completely clean, isolated SessionState for a newly chosen primary brand.
 * Guarantees zero carryover of prior brand profiles, concepts, evaluations, refinements,
 * prototypes, reports, or cached research.
 */
export function initializeFreshSessionForBrand(params: {
  nextPrimaryBrand: string;
  schemaVersion: string;
  criterionWeights?: SessionState['criterionWeights'];
}): SessionState {
  const trimmedBrand = params.nextPrimaryBrand.trim();
  const freshBrief: BusinessBrief = {
    ...createEmptyBrief(),
    primaryBrand: trimmedBrand,
  };
  const sessionId = createSessionId();
  const briefId = computeBriefFingerprint(freshBrief);

  return {
    schemaVersion: params.schemaVersion,
    sessionId,
    briefId,
    committedPrimaryBrand: trimmedBrand || undefined,
    lastUpdated: new Date().toISOString(),
    activeModule: 'brand-intelligence',
    brief: freshBrief,
    discoveryQuestions: [],
    brandProfile: null,
    selectedTechniques: ['adaptive-combined'],
    techniqueRationale: '',
    suggestedPartner: '',
    concepts: [],
    evaluations: {},
    evaluationHistory: {},
    criterionWeights: params.criterionWeights
      ? { ...params.criterionWeights }
      : { ...DEFAULT_CRITERION_WEIGHTS },
    versionHistory: {},
    activeConceptId: null,
    prototypes: {},
    experimentRuns: [],
    reportSummary: null,
    isDemoSession: false,
  };
}

/**
 * Guards async response commits against stale responses returning after a session or brand switch.
 */
export function isResponseForActiveSession(
  requestSessionId: string | undefined,
  currentSessionId: string
): boolean {
  if (!requestSessionId) return true;
  return requestSessionId === currentSessionId;
}

export interface BrandProfileMatchResult {
  valid: boolean;
  profileBrand?: string;
  reason?: string;
}

/**
 * Validates that a BrandIntelligenceProfile actually belongs to the active brief's primary brand.
 * Prevents stale profiles (e.g. Aesop) from leaking into backend prompts for a new brand (e.g. Porsche).
 */
export function validateBrandProfileMatchesBrief(
  brandProfile: BrandIntelligenceProfile | null | undefined,
  brief: Pick<BusinessBrief, 'primaryBrand'>
): BrandProfileMatchResult {
  if (!brandProfile) {
    return { valid: true };
  }

  const targetBrand = (brief.primaryBrand || '').trim();
  const targetNorm = normalizeBrandIdentity(targetBrand);
  if (!targetNorm) {
    return { valid: true };
  }

  // 1. Explicit stamped primaryBrand check (highest precision)
  if (brandProfile.primaryBrand?.trim()) {
    const profileNorm = normalizeBrandIdentity(brandProfile.primaryBrand);
    if (profileNorm && profileNorm !== targetNorm) {
      return {
        valid: false,
        profileBrand: brandProfile.primaryBrand.trim(),
        reason: `Brand profile belongs to "${brandProfile.primaryBrand.trim()}", which does not match active primary brand "${targetBrand}".`,
      };
    }
    return { valid: true, profileBrand: brandProfile.primaryBrand.trim() };
  }

  // 2. Legacy profile fallback: check whether brandIdentity mentions target brand or clearly belongs elsewhere
  const identityNorm = normalizeBrandIdentity(brandProfile.brandIdentity || '');
  if (identityNorm && !identityNorm.includes(targetNorm)) {
    return {
      valid: false,
      reason: `Supplied brand profile does not reference active primary brand "${targetBrand}" and was excluded to prevent cross-brand contamination.`,
    };
  }

  return { valid: true, profileBrand: targetBrand };
}

export interface ConceptBrandConsistencyResult {
  valid: boolean;
  offendingIndices: number[];
  issues: string[];
}

// Well-known sample/demo brands that frequently contaminate unisolated sessions
const KNOWN_CONTAMINATION_BRAND_HINTS: Array<{ brand: string; terms: RegExp[] }> = [
  {
    brand: 'Aesop',
    terms: [/\baesop\b/i, /\bbotanical skincare\b/i, /\bamber apothecary\b/i],
  },
];

/**
 * Programmatically validates generated concepts for material primary-brand consistency
 * BEFORE accepting them. Detects explicit cross-brand contamination (e.g. Aesop copy
 * appearing inside a Porsche generation) without performing blind text substitution.
 */
export function validatePortfolioBrandConsistency(params: {
  concepts: Array<
    Pick<
      CollaborationConcept,
      | 'primaryBrand'
      | 'partnerBrand'
      | 'conceptName'
      | 'description'
      | 'primaryBrandContribution'
      | 'creativeConnectionExplanation'
      | 'potentialStrategicValue'
    >
  >;
  expectedPrimaryBrand: string;
  disallowedBrands?: string[];
}): ConceptBrandConsistencyResult {
  const expectedBrand = (params.expectedPrimaryBrand || '').trim();
  const expectedNorm = normalizeBrandIdentity(expectedBrand);
  if (!expectedNorm) {
    return { valid: true, offendingIndices: [], issues: [] };
  }

  const offendingIndices: number[] = [];
  const issues: string[] = [];

  const disallowedNormalized = (params.disallowedBrands || [])
    .map((b) => ({ raw: b.trim(), norm: normalizeBrandIdentity(b) }))
    .filter((b) => b.norm.length >= 3 && b.norm !== expectedNorm);

  params.concepts.forEach((concept, idx) => {
    const partnerNorm = normalizeBrandIdentity(concept.partnerBrand || '');

    // Check explicit primaryBrand mismatch
    if (concept.primaryBrand?.trim()) {
      const conceptPrimaryNorm = normalizeBrandIdentity(concept.primaryBrand);
      if (conceptPrimaryNorm && conceptPrimaryNorm !== expectedNorm) {
        offendingIndices.push(idx);
        issues.push(
          `Concept #${idx + 1} ("${concept.conceptName}") targeted primary brand "${concept.primaryBrand}" instead of "${expectedBrand}".`
        );
        return;
      }
    }

    const combinedText = [
      concept.conceptName,
      concept.description,
      concept.primaryBrandContribution,
      concept.creativeConnectionExplanation,
      concept.potentialStrategicValue,
    ]
      .filter(Boolean)
      .join(' ');

    // Check explicit disallowed brands (e.g. from previous session or stale profile)
    for (const disallowed of disallowedNormalized) {
      if (partnerNorm === disallowed.norm) continue;
      const escaped = disallowed.raw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      if (new RegExp(`\\b${escaped}\\b`, 'i').test(combinedText)) {
        offendingIndices.push(idx);
        issues.push(
          `Concept #${idx + 1} ("${concept.conceptName}") contains contaminated references to "${disallowed.raw}" instead of "${expectedBrand}".`
        );
        return;
      }
    }

    // Check known sample-brief contamination when expected brand and partner are unrelated
    for (const hint of KNOWN_CONTAMINATION_BRAND_HINTS) {
      const hintNorm = normalizeBrandIdentity(hint.brand);
      if (expectedNorm === hintNorm || partnerNorm === hintNorm) continue;
      if (hint.terms.some((rx) => rx.test(combinedText))) {
        offendingIndices.push(idx);
        issues.push(
          `Concept #${idx + 1} ("${concept.conceptName}") contains unrelated "${hint.brand}" context while generating for "${expectedBrand}".`
        );
        return;
      }
    }
  });

  return {
    valid: offendingIndices.length === 0,
    offendingIndices,
    issues,
  };
}

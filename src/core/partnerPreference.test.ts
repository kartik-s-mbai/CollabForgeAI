import test from 'node:test';
import assert from 'node:assert/strict';
import {
  doesPartnerMatchPreferred,
  filterExcludePartnersForConstraint,
  formatPartnerPreferenceSummary,
  getActivePreferredPartner,
  getEffectivePartnerMode,
  resolveIdeationPartnerConstraint,
  validatePortfolioPartnerConstraint,
} from './partnerPreference.ts';
import {
  analyzePortfolioDiversity,
  enforceRefinementPartnerScope,
} from './refinementRules.ts';
import {
  buildPartnerConstraintDirective,
  canonicalizeMatchedPartnerBrands,
} from '../../server/workflows.ts';
import {
  createInitialSessionState,
  exportExperimentsToCsv,
  migrateSessionState,
} from '../utils/storage.ts';
import { SAMPLE_BUSINESS_BRIEF } from './sampleBrief.ts';
import type {
  BusinessBrief,
  CollaborationConcept,
  ExperimentRun,
} from './types.ts';

function makeBrief(overrides: Partial<BusinessBrief> = {}): BusinessBrief {
  return {
    ...SAMPLE_BUSINESS_BRIEF,
    primaryBrand: 'Patagonia',
    preferredPartner: '',
    preferredPartnerUnknown: false,
    preferredPartnerMode: 'preferred-only',
    ...overrides,
  };
}

function makeConcept(
  overrides: Partial<CollaborationConcept> = {}
): CollaborationConcept {
  return {
    id: 'c-pp-1',
    isHypothetical: true,
    sourceOrigin: 'ai-generated',
    ideationMode: 'ai-led',
    partnerBrand: 'Bang & Olufsen',
    conceptName: 'Acoustic Trail Sanctuary',
    collaborationType: 'product',
    riskTier: 'Balanced',
    description: 'Repairable weatherproof field speaker with recycled shells.',
    businessObjectiveAddressed: 'Expand durable outdoor lifestyle footprint.',
    consumerProblemOrOpportunity: 'Disposable portable audio gear fails outdoors.',
    primaryBrandContribution: 'Recycled textile engineering and Worn Wear repair hubs.',
    partnerBrandContribution: 'Modular acoustic engineering and replaceable modules.',
    techniqueUsed: 'conceptual-blending',
    creativeMechanismTag: 'Modular Repairable Hardware',
    creativeConnectionExplanation: 'Shared longevity and craftsmanship philosophy.',
    potentialStrategicValue: 'High margin durable hardware with repair credibility.',
    preliminaryRisksAndAssumptions: ['Certification costs for outdoor waterproofing'],
    comparableExistingCollaborations: [],
    sources: [],
    versionNumber: 1,
    createdAt: '2026-02-01T00:00:00.000Z',
    ...overrides,
  };
}

test('primary brand without preferred partner stays in autonomous discovery mode', () => {
  const blankBrief = makeBrief({
    preferredPartner: '',
    preferredPartnerUnknown: false,
  });
  assert.equal(getActivePreferredPartner(blankBrief), '');
  assert.equal(getEffectivePartnerMode(blankBrief), 'autonomous');

  const resolved = resolveIdeationPartnerConstraint({ brief: blankBrief });
  assert.equal(resolved.hasPreferredPartner, false);
  assert.equal(resolved.mode, 'autonomous');
  assert.equal(resolved.preferredPartner, '');

  const unknownBrief = makeBrief({
    preferredPartner: 'Bang & Olufsen',
    preferredPartnerUnknown: true,
  });
  assert.equal(getActivePreferredPartner(unknownBrief), '');
  assert.equal(getEffectivePartnerMode(unknownBrief), 'autonomous');

  const summary = formatPartnerPreferenceSummary(unknownBrief);
  assert.equal(summary.mode, 'autonomous');
  assert.equal(summary.label, 'Open / Autonomous Discovery');
});

test('primary brand with preferred partner defaults strictly to Preferred Partner Only', () => {
  const brief = makeBrief({
    preferredPartner: 'Bang & Olufsen',
    preferredPartnerUnknown: false,
    preferredPartnerMode: undefined,
  });

  assert.equal(getActivePreferredPartner(brief), 'Bang & Olufsen');
  assert.equal(getEffectivePartnerMode(brief), 'preferred-only');

  const resolved = resolveIdeationPartnerConstraint({ brief });
  assert.equal(resolved.hasPreferredPartner, true);
  assert.equal(resolved.preferredPartner, 'Bang & Olufsen');
  assert.equal(resolved.mode, 'preferred-only');

  const summary = formatPartnerPreferenceSummary(brief);
  assert.equal(summary.activePartner, 'Bang & Olufsen');
  assert.equal(summary.shortLabel, 'Preferred Only');
  assert.equal(summary.label, 'Bang & Olufsen (Preferred Partner Only)');
});

test('doesPartnerMatchPreferred normalizes punctuation and casing while rejecting unrelated or multi-brand substitutions', () => {
  assert.equal(
    doesPartnerMatchPreferred('Bang and Olufsen', 'Bang & Olufsen'),
    true
  );
  assert.equal(
    doesPartnerMatchPreferred('BANG & OLUFSEN Audio', 'Bang & Olufsen'),
    true
  );
  assert.equal(
    doesPartnerMatchPreferred('Leica Camera AG', 'Leica Camera'),
    true
  );
  assert.equal(doesPartnerMatchPreferred('Sonos', 'Bang & Olufsen'), false);
  assert.equal(
    doesPartnerMatchPreferred('Bang & Olufsen x Sonos', 'Bang & Olufsen'),
    false
  );
  assert.equal(doesPartnerMatchPreferred('', 'Bang & Olufsen'), false);
});

test('Preferred Partner Only validation accepts 6 matching concepts across Safe/Balanced/Bold and rejects any unrelated partner', () => {
  const validBatch = [
    makeConcept({ id: '1', riskTier: 'Safe', partnerBrand: 'Bang & Olufsen', collaborationType: 'campaign' }),
    makeConcept({ id: '2', riskTier: 'Safe', partnerBrand: 'Bang and Olufsen', collaborationType: 'experience' }),
    makeConcept({ id: '3', riskTier: 'Balanced', partnerBrand: 'Bang & Olufsen', collaborationType: 'product' }),
    makeConcept({ id: '4', riskTier: 'Balanced', partnerBrand: 'Bang & Olufsen', collaborationType: 'service' }),
    makeConcept({ id: '5', riskTier: 'Bold', partnerBrand: 'Bang & Olufsen Audio', collaborationType: 'product' }),
    makeConcept({ id: '6', riskTier: 'Bold', partnerBrand: 'Bang & Olufsen', collaborationType: 'experience' }),
  ];

  const passResult = validatePortfolioPartnerConstraint({
    concepts: validBatch,
    preferredPartner: 'Bang & Olufsen',
    mode: 'preferred-only',
  });
  assert.equal(passResult.valid, true);
  assert.equal(passResult.preferredMatchCount, 6);
  assert.deepEqual(passResult.offendingIndices, []);

  // Canonicalization aligns minor punctuation variations to the user's preferred brand label
  const canonicalized = canonicalizeMatchedPartnerBrands(
    validBatch,
    'Bang & Olufsen'
  );
  assert.equal(
    canonicalized.every((c) => c.partnerBrand === 'Bang & Olufsen'),
    true
  );

  // Violation test: 1 unrelated brand sneaks into a Preferred Partner Only batch
  const violatingBatch = validBatch.map((c, idx) =>
    idx === 4 ? { ...c, partnerBrand: 'Sonos' } : c
  );
  const failResult = validatePortfolioPartnerConstraint({
    concepts: violatingBatch,
    preferredPartner: 'Bang & Olufsen',
    mode: 'preferred-only',
  });
  assert.equal(failResult.valid, false);
  assert.deepEqual(failResult.offendingIndices, [4]);
  assert.deepEqual(failResult.offendingPartners, ['Sonos']);
  assert.match(failResult.reason || '', /Bang & Olufsen/);
  assert.match(failResult.reason || '', /Sonos/);
});

test('Explore Alternatives validation prioritizes preferred partner while allowing relevant alternatives', () => {
  const mixedBatch = [
    makeConcept({ id: '1', riskTier: 'Safe', partnerBrand: 'Bang & Olufsen' }),
    makeConcept({ id: '2', riskTier: 'Safe', partnerBrand: 'Leica' }),
    makeConcept({ id: '3', riskTier: 'Balanced', partnerBrand: 'Bang & Olufsen' }),
    makeConcept({ id: '4', riskTier: 'Balanced', partnerBrand: 'Rimowa' }),
    makeConcept({ id: '5', riskTier: 'Bold', partnerBrand: 'Polestar' }),
    makeConcept({ id: '6', riskTier: 'Bold', partnerBrand: 'Teenage Engineering' }),
  ];

  const passMixed = validatePortfolioPartnerConstraint({
    concepts: mixedBatch,
    preferredPartner: 'Bang & Olufsen',
    mode: 'explore-alternatives',
  });
  assert.equal(passMixed.valid, true);
  assert.equal(passMixed.preferredMatchCount, 2);

  // Completely ignoring the preferred partner in a multi-concept run fails validation
  const ignoringBatch = mixedBatch.map((c) => ({
    ...c,
    partnerBrand: c.partnerBrand === 'Bang & Olufsen' ? 'Sonos' : c.partnerBrand,
  }));
  const failIgnoring = validatePortfolioPartnerConstraint({
    concepts: ignoringBatch,
    preferredPartner: 'Bang & Olufsen',
    mode: 'explore-alternatives',
  });
  assert.equal(failIgnoring.valid, false);
  assert.equal(failIgnoring.preferredMatchCount, 0);
});

test('filterExcludePartnersForConstraint never excludes the active preferred partner', () => {
  const filteredStrict = filterExcludePartnersForConstraint(
    ['Bang & Olufsen', 'Bang and Olufsen', 'Sonos', 'Leica'],
    'Bang & Olufsen',
    'preferred-only'
  );
  assert.deepEqual(filteredStrict, ['Sonos', 'Leica']);

  const filteredExplore = filterExcludePartnersForConstraint(
    ['Bang & Olufsen', 'Leica'],
    'Bang & Olufsen',
    'explore-alternatives'
  );
  assert.deepEqual(filteredExplore, ['Leica']);

  const filteredAuto = filterExcludePartnersForConstraint(
    ['Bang & Olufsen', 'Leica'],
    '',
    'autonomous'
  );
  assert.deepEqual(filteredAuto, ['Bang & Olufsen', 'Leica']);
});

test('buildPartnerConstraintDirective enforces mandatory constraint and candid compatibility disclosure', () => {
  const strictDirective = buildPartnerConstraintDirective({
    primaryBrand: 'Patagonia',
    preferredPartner: 'Bang & Olufsen',
    mode: 'preferred-only',
    count: 6,
  });
  assert.match(strictDirective, /MANDATORY PARTNER CONSTRAINT/);
  assert.match(strictDirective, /Bang & Olufsen/);
  assert.match(strictDirective, /Do NOT substitute, replace/i);
  assert.match(strictDirective, /compatibility/i);

  const exploreDirective = buildPartnerConstraintDirective({
    primaryBrand: 'Patagonia',
    preferredPartner: 'Leica',
    mode: 'explore-alternatives',
    count: 6,
  });
  assert.match(exploreDirective, /EXPLORE ALTERNATIVES/);
  assert.match(exploreDirective, /Leica/);
});

test('analyzePortfolioDiversity does not emit false duplicate partner warnings when Preferred Partner Only is locked', () => {
  const lockedPortfolio = [
    makeConcept({ id: '1', riskTier: 'Safe', partnerBrand: 'Bang & Olufsen', collaborationType: 'campaign', creativeMechanismTag: 'Storytelling Audio Guide' }),
    makeConcept({ id: '2', riskTier: 'Safe', partnerBrand: 'Bang & Olufsen', collaborationType: 'experience', creativeMechanismTag: 'Retail Listening Sanctuary' }),
    makeConcept({ id: '3', riskTier: 'Balanced', partnerBrand: 'Bang & Olufsen', collaborationType: 'product', creativeMechanismTag: 'Modular Repairable Hardware' }),
    makeConcept({ id: '4', riskTier: 'Balanced', partnerBrand: 'Bang & Olufsen', collaborationType: 'service', creativeMechanismTag: 'Refurbished Audio Loaner' }),
    makeConcept({ id: '5', riskTier: 'Bold', partnerBrand: 'Bang & Olufsen', collaborationType: 'product', creativeMechanismTag: 'Solar Acoustic Basecamp' }),
    makeConcept({ id: '6', riskTier: 'Bold', partnerBrand: 'Bang & Olufsen', collaborationType: 'experience', creativeMechanismTag: 'Bio-Acoustic Field Lab' }),
  ];

  const lockedSummary = analyzePortfolioDiversity(lockedPortfolio, {
    lockedPreferredPartner: 'Bang & Olufsen',
  });
  assert.deepEqual(lockedSummary.duplicatePartners, []);

  const unlockedSummary = analyzePortfolioDiversity(lockedPortfolio);
  assert.equal(unlockedSummary.duplicatePartners.includes('Bang & Olufsen'), true);
});

test('saved session migration preserves preferred partner, defaults mode, syncs suggestedPartner, and exports to CSV', () => {
  const initial = createInitialSessionState();
  const legacySaved = {
    ...initial,
    suggestedPartner: '',
    brief: {
      ...initial.brief,
      primaryBrand: 'Patagonia',
      preferredPartner: 'Leica',
      preferredPartnerUnknown: false,
      preferredPartnerMode: undefined,
    },
  };

  const migrated = migrateSessionState(legacySaved);
  assert.equal(migrated.brief.preferredPartner, 'Leica');
  assert.equal(migrated.brief.preferredPartnerMode, 'preferred-only');
  assert.equal(migrated.suggestedPartner, 'Leica');

  // Explore Alternatives is preserved across save/load migration
  const exploreSaved = {
    ...migrated,
    brief: {
      ...migrated.brief,
      preferredPartnerMode: 'explore-alternatives' as const,
    },
  };
  const migratedExplore = migrateSessionState(exploreSaved);
  assert.equal(
    migratedExplore.brief.preferredPartnerMode,
    'explore-alternatives'
  );

  const run: ExperimentRun = {
    id: 'exp-pp-1',
    createdAt: '2026-02-01T00:00:00.000Z',
    status: 'success',
    durationMs: 1200,
    ideationMode: 'ai-led',
    technique: 'conceptual-blending',
    modelIdentifier: 'gemini-2.5-pro',
    promptVersion: '2.1.0',
    rubricVersion: '1.0.0',
    prototypeVersion: 'v2.1.0',
    groundedResearchEnabled: true,
    ideaCountRequested: 6,
    briefSnapshot: migratedExplore.brief,
    concepts: [makeConcept({ partnerBrand: 'Leica' })],
    aiEvaluations: {},
    humanEvaluations: {},
    notes: '',
    usabilityFeedback: '',
    proposedImprovements: '',
  };

  const csv = exportExperimentsToCsv([run]);
  assert.match(csv, /preferred_partner,partner_preference_mode/);
  assert.match(csv, /Leica,explore-alternatives/);
});

test('refinement scope locks partner for Optimize, Reimagine, and unauthorized Strategic Pivot; allows swap only with explicit authorization', () => {
  // Optimize rejects partner change
  assert.equal(
    enforceRefinementPartnerScope({
      scope: 'optimize',
      originalPartner: 'Bang & Olufsen',
      proposedPartner: 'Sonos',
    }).allowed,
    false
  );

  // Reimagine rejects partner change
  assert.equal(
    enforceRefinementPartnerScope({
      scope: 'reimagine',
      originalPartner: 'Bang & Olufsen',
      proposedPartner: 'Sonos',
    }).allowed,
    false
  );

  // Strategic Pivot WITHOUT explicit authorization rejects partner change
  const unauthorizedPivot = enforceRefinementPartnerScope({
    scope: 'strategic-pivot',
    originalPartner: 'Bang & Olufsen',
    proposedPartner: 'Sonos',
    allowPartnerPivot: false,
  });
  assert.equal(unauthorizedPivot.allowed, false);
  assert.equal(unauthorizedPivot.partnerChanged, true);
  assert.match(unauthorizedPivot.reason || '', /explicit authorization/i);

  // Strategic Pivot WITHOUT authorization still permits model/format redesign retaining same partner
  const samePartnerPivot = enforceRefinementPartnerScope({
    scope: 'strategic-pivot',
    originalPartner: 'Bang & Olufsen',
    proposedPartner: 'Bang & Olufsen',
    allowPartnerPivot: false,
  });
  assert.equal(samePartnerPivot.allowed, true);
  assert.equal(samePartnerPivot.partnerChanged, false);

  // Strategic Pivot WITH explicit authorization allows partner exploration
  const authorizedPivot = enforceRefinementPartnerScope({
    scope: 'strategic-pivot',
    originalPartner: 'Bang & Olufsen',
    proposedPartner: 'Sonos',
    allowPartnerPivot: true,
  });
  assert.equal(authorizedPivot.allowed, true);
  assert.equal(authorizedPivot.partnerChanged, true);
});

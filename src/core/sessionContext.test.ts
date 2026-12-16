import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  computeBriefFingerprint,
  createBriefSnapshot,
  getConceptEffectiveBrief,
  getConceptPrimaryBrand,
  hasSessionStrategicContext,
  initializeFreshSessionForBrand,
  isMaterialPrimaryBrandChange,
  isResponseForActiveSession,
  partitionConceptsByActiveBrief,
  stampConceptContext,
  summarizeBriefDifferences,
  upsertSessionRecord,
  validateBrandProfileMatchesBrief,
  validatePortfolioBrandConsistency,
} from './sessionContext.ts';
import { createEmptyBrief } from './sampleBrief.ts';
import { migrateSessionState } from '../utils/storage.ts';
import type {
  BrandIntelligenceProfile,
  BusinessBrief,
  CollaborationConcept,
  SessionState,
} from './types.ts';

function makeBrief(overrides: Partial<BusinessBrief> = {}): BusinessBrief {
  return {
    ...createEmptyBrief(),
    primaryBrand: 'Aesop',
    businessObjective: 'Expand into hospitality touchpoints',
    ...overrides,
  };
}

function makeConcept(overrides: Partial<CollaborationConcept> = {}): CollaborationConcept {
  return {
    id: 'concept-1',
    isHypothetical: true,
    conceptName: 'Botanical Acoustic Sanctuary',
    partnerBrand: 'Bang & Olufsen',
    collaborationType: 'experience',
    riskTier: 'Balanced',
    description: 'Aesop botanical fragrance diffusers integrated into acoustic listening lounges.',
    businessObjectiveAddressed: 'Expand into hospitality touchpoints',
    consumerProblemOrOpportunity: 'Sensory calm in urban retail',
    primaryBrandContribution: 'Aesop botanical formulations and architectural retail ethos',
    partnerBrandContribution: 'Bang & Olufsen bespoke sound engineering',
    creativeConnectionExplanation: 'Unites olfactory and acoustic restraint',
    potentialStrategicValue: 'Elevates flagship dwell time',
    preliminaryRisksAndAssumptions: ['Hardware maintenance SLA'],
    comparableExistingCollaborations: [],
    techniqueUsed: 'forced-association',
    sourceOrigin: 'ai-generated',
    sources: [],
    versionNumber: 1,
    createdAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('sessionContext: primary brand change detection & session isolation', () => {
  it('detects material primary brand changes while ignoring case/whitespace noise', () => {
    assert.equal(isMaterialPrimaryBrandChange('Aesop', 'Porsche'), true);
    assert.equal(isMaterialPrimaryBrandChange('Porsche', 'LEGO'), true);
    assert.equal(isMaterialPrimaryBrandChange('Aesop', '  aesop  '), false);
    assert.equal(isMaterialPrimaryBrandChange('Aesop', 'Aēsop'), false);
    assert.equal(isMaterialPrimaryBrandChange('', 'Porsche'), false);
  });

  it('initializes a completely clean isolated session for a new brand with zero carryover', () => {
    const fresh = initializeFreshSessionForBrand({
      nextPrimaryBrand: 'Porsche',
      schemaVersion: '2.1.0',
    });

    assert.equal(fresh.brief.primaryBrand, 'Porsche');
    assert.equal(fresh.committedPrimaryBrand, 'Porsche');
    assert.ok(fresh.sessionId.startsWith('sess-'));
    assert.ok(fresh.briefId.startsWith('brief-porsche-'));
    assert.equal(fresh.brandProfile, null);
    assert.equal(fresh.concepts.length, 0);
    assert.equal(fresh.discoveryQuestions.length, 0);
    assert.deepEqual(fresh.evaluations, {});
    assert.deepEqual(fresh.versionHistory, {});
    assert.deepEqual(fresh.prototypes, {});
    assert.equal(fresh.reportSummary, null);
    assert.equal(fresh.activeConceptId, null);
    assert.equal(hasSessionStrategicContext(fresh), false);
  });

  it('preserves sessions in history as isolated deep clones and ignores blank scratch sessions', () => {
    const blank = initializeFreshSessionForBrand({
      nextPrimaryBrand: '',
      schemaVersion: '2.1.0',
    });
    assert.equal(upsertSessionRecord([], blank).length, 0);

    const aesopSession: SessionState = {
      ...initializeFreshSessionForBrand({
        nextPrimaryBrand: 'Aesop',
        schemaVersion: '2.1.0',
      }),
      brief: makeBrief({ primaryBrand: 'Aesop', preferredPartner: 'Bang & Olufsen' }),
      concepts: [makeConcept({ primaryBrand: 'Aesop' })],
    };

    const history = upsertSessionRecord([], aesopSession);
    assert.equal(history.length, 1);
    assert.equal(history[0].primaryBrand, 'Aesop');
    assert.equal(history[0].preferredPartner, 'Bang & Olufsen');
    assert.equal(history[0].title, 'Aesop × Bang & Olufsen');
    assert.equal(history[0].conceptCount, 1);

    // Mutating original object must not mutate archived history copy
    aesopSession.brief.primaryBrand = 'Porsche';
    aesopSession.concepts.push(makeConcept({ id: 'concept-mutated' }));
    assert.equal(history[0].state.brief.primaryBrand, 'Aesop');
    assert.equal(history[0].state.concepts.length, 1);
  });

  it('rejects delayed async responses when sessionId no longer matches active session', () => {
    assert.equal(isResponseForActiveSession('sess-lego-1', 'sess-aesop-1'), false);
    assert.equal(isResponseForActiveSession('sess-aesop-1', 'sess-aesop-1'), true);
  });
});

describe('sessionContext: concept-specific brand preservation & brief partitioning', () => {
  it('never relabels an Aesop concept when the global brief changes to Porsche', () => {
    const aesopBrief = makeBrief({ primaryBrand: 'Aesop' });
    const stamped = stampConceptContext(makeConcept(), {
      brief: aesopBrief,
      sessionId: 'sess-aesop',
    });
    const porscheBrief = makeBrief({
      primaryBrand: 'Porsche',
      businessObjective: 'Launch motorsport lifestyle accessories',
    });

    assert.equal(getConceptPrimaryBrand(stamped, porscheBrief.primaryBrand), 'Aesop');
    const effective = getConceptEffectiveBrief(stamped, porscheBrief);
    assert.equal(effective.primaryBrand, 'Aesop');
    assert.equal(effective.businessObjective, 'Expand into hospitality touchpoints');
  });

  it('separates earlier preferred partner concepts from active brief concepts cleanly', () => {
    const boBrief = makeBrief({
      primaryBrand: 'Porsche',
      preferredPartner: 'Bang & Olufsen',
      preferredPartnerMode: 'preferred-only',
      businessObjective: 'Create acoustic cockpit lifestyle products',
    });
    const boConcept = stampConceptContext(
      makeConcept({
        id: 'porsche-bo-1',
        partnerBrand: 'Bang & Olufsen',
        conceptName: '911 Acoustic Atelier',
      }),
      { brief: boBrief, sessionId: 'sess-porsche' }
    );

    const leicaBrief = makeBrief({
      primaryBrand: 'Porsche',
      preferredPartner: 'Leica',
      preferredPartnerMode: 'preferred-only',
      businessObjective: 'Create acoustic cockpit lifestyle products',
    });
    const leicaConcept = stampConceptContext(
      makeConcept({
        id: 'porsche-leica-1',
        partnerBrand: 'Leica',
        conceptName: 'Carrera Rangefinder Edition',
      }),
      { brief: leicaBrief, sessionId: 'sess-porsche' }
    );

    assert.notEqual(
      computeBriefFingerprint(boBrief),
      computeBriefFingerprint(leicaBrief)
    );

    const partitioned = partitionConceptsByActiveBrief(
      [boConcept, leicaConcept],
      leicaBrief,
      'sess-porsche'
    );
    assert.deepEqual(
      partitioned.activeBriefConcepts.map((c) => c.id),
      ['porsche-leica-1']
    );
    assert.deepEqual(
      partitioned.historicalBriefConcepts.map((c) => c.id),
      ['porsche-bo-1']
    );

    const diffs = summarizeBriefDifferences(boConcept.briefSnapshot, leicaBrief);
    assert.ok(diffs.some((d) => d.includes('Bang & Olufsen') && d.includes('Leica')));
  });
});

describe('sessionContext: backend profile & portfolio brand consistency validation', () => {
  it('rejects stale Aesop brandProfile when active brief targets Porsche', () => {
    const stampedAesopProfile: BrandIntelligenceProfile = {
      primaryBrand: 'Aesop',
      confirmed: true,
      brandIdentity: 'Aesop is an Australian botanical skincare house.',
      productsAndServices: ['Botanical skincare'],
      organizationalCapabilities: ['Botanical R&D'],
      targetConsumers: 'Design-conscious consumers',
      competitors: ['Le Labo'],
      previousCollaborations: [],
      marketTrends: ['Refillable apothecary'],
      strategicOpportunities: ['Sensory retail'],
      strategicContradictions: [],
      claims: [],
      assumptions: [],
      uncertainties: [],
      sources: [],
      generatedAt: '2026-01-01T00:00:00.000Z',
      modelUsed: 'gemini-3-flash-preview',
    };
    const porscheBrief = makeBrief({ primaryBrand: 'Porsche' });

    const stampedCheck = validateBrandProfileMatchesBrief(stampedAesopProfile, porscheBrief);
    assert.equal(stampedCheck.valid, false);
    assert.equal(stampedCheck.profileBrand, 'Aesop');

    // Legacy profile without explicit primaryBrand should also be rejected
    const legacyAesopProfile: BrandIntelligenceProfile = {
      ...stampedAesopProfile,
      primaryBrand: undefined,
    };
    const legacyCheck = validateBrandProfileMatchesBrief(legacyAesopProfile, porscheBrief);
    assert.equal(legacyCheck.valid, false);

    // Matching Porsche profile passes
    const porscheProfile: BrandIntelligenceProfile = {
      ...stampedAesopProfile,
      primaryBrand: 'Porsche',
      brandIdentity: 'Porsche is a German precision sports car manufacturer.',
    };
    assert.equal(validateBrandProfileMatchesBrief(porscheProfile, porscheBrief).valid, true);
  });

  it('flags Aesop contamination inside a Porsche portfolio without blind text replacement', () => {
    const contaminatedConcept = makeConcept({
      conceptName: 'Porsche × Leica Botanical Skincare Kit',
      partnerBrand: 'Leica',
      description: 'Combines Aesop amber apothecary serums with Leica rangefinder straps.',
      primaryBrandContribution: 'Aesop botanical skincare heritage',
    });

    const validation = validatePortfolioBrandConsistency({
      concepts: [contaminatedConcept],
      expectedPrimaryBrand: 'Porsche',
      disallowedBrands: ['Aesop'],
    });
    assert.equal(validation.valid, false);
    assert.deepEqual(validation.offendingIndices, [0]);
    assert.ok(validation.issues[0].includes('Aesop'));
    // Original object remains untouched (no silent string substitution)
    assert.ok(contaminatedConcept.description.includes('Aesop'));

    const cleanPorscheConcept = makeConcept({
      primaryBrand: 'Porsche',
      partnerBrand: 'Leica',
      conceptName: 'Porsche × Leica Weissach Field Camera',
      description: 'Precision machined magnesium body inspired by 911 GT3 telemetry.',
      primaryBrandContribution: 'Porsche Weissach industrial design and motorsport heritage',
      creativeConnectionExplanation: 'Shared German mechanical engineering precision',
      potentialStrategicValue: 'Deepens collector affinity across driving and photography',
    });

    const cleanResult = validatePortfolioBrandConsistency({
      concepts: [cleanPorscheConcept],
      expectedPrimaryBrand: 'Porsche',
      disallowedBrands: ['Aesop'],
    });
    assert.equal(cleanResult.valid, true);
  });
});

describe('storage migration: legacy session backfill', () => {
  it('backfills sessionId, briefId, committedPrimaryBrand, and concept context on legacy sessions', () => {
    const legacyRaw: Partial<SessionState> = {
      schemaVersion: '2.0.0',
      lastUpdated: '2026-01-01T00:00:00.000Z',
      activeModule: 'collaboration-engine',
      brief: createBriefSnapshot(makeBrief({ primaryBrand: 'Aesop' })),
      concepts: [makeConcept()],
      brandProfile: {
        confirmed: true,
        brandIdentity: 'Aesop botanical skincare brand.',
        productsAndServices: [],
        organizationalCapabilities: [],
        targetConsumers: 'Designers',
        competitors: [],
        previousCollaborations: [],
        marketTrends: [],
        strategicOpportunities: [],
        strategicContradictions: [],
        claims: [],
        assumptions: [],
        uncertainties: [],
        sources: [],
        generatedAt: '2026-01-01T00:00:00.000Z',
        modelUsed: 'gemini-3-flash-preview',
      },
    };

    const migrated = migrateSessionState(legacyRaw);
    assert.ok(migrated.sessionId.startsWith('sess-'));
    assert.ok(migrated.briefId.startsWith('brief-aesop-'));
    assert.equal(migrated.committedPrimaryBrand, 'Aesop');
    assert.equal(migrated.brandProfile?.primaryBrand, 'Aesop');
    assert.equal(migrated.concepts[0].primaryBrand, 'Aesop');
    assert.equal(migrated.concepts[0].sessionId, migrated.sessionId);
    assert.equal(migrated.concepts[0].briefId, migrated.briefId);
    assert.equal(migrated.concepts[0].briefSnapshot?.primaryBrand, 'Aesop');
  });
});

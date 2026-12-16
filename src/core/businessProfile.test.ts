import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyEvidenceProvenanceTier,
  formatBusinessResourceTags,
  getBusinessSizeLabel,
  getBusinessSizeShortLabel,
  hasOptionalResourceInputs,
  normalizeBusinessSize,
} from './businessProfile.ts';
import { EVALUATION_RUBRIC } from './rubric.ts';
import { createEmptyBrief } from './sampleBrief.ts';
import {
  computeBriefFingerprint,
  createBriefSnapshot,
  summarizeBriefDifferences,
} from './sessionContext.ts';
import { migrateSessionState } from '../utils/storage.ts';
import {
  formatBriefForPrompt,
  validateBriefInput,
} from '../../server/workflows.ts';
import { SYSTEM_PROMPTS } from '../../server/prompts.ts';
import type { BusinessBrief } from './types.ts';

describe('SME & Resource-Aware Business Profile Helpers', () => {
  it('normalizes valid and invalid business size values cleanly', () => {
    assert.equal(normalizeBusinessSize('solo-micro'), 'solo-micro');
    assert.equal(normalizeBusinessSize('small'), 'small');
    assert.equal(normalizeBusinessSize('medium'), 'medium');
    assert.equal(normalizeBusinessSize('large-enterprise'), 'large-enterprise');
    assert.equal(normalizeBusinessSize('unknown-tier'), '');
    assert.equal(normalizeBusinessSize(undefined), '');
    assert.equal(getBusinessSizeShortLabel('small'), 'Small Business');
    assert.match(getBusinessSizeLabel('solo-micro'), /1 to 9/);
    assert.equal(getBusinessSizeLabel(''), '');
  });

  it('Scenario 1 (SME-to-SME): preserves optional size, budget, resources, constraints, and manual business overview across validation, prompts, snapshots, and migration', () => {
    const smeBrief: BusinessBrief = {
      ...createEmptyBrief(),
      primaryBrand: 'Koto Roasters',
      preferredPartner: 'Hearthstone Ceramics',
      preferredPartnerMode: 'preferred-only',
      businessObjective: 'Launch a tactile local retail pairing to grow neighborhood repeat visits',
      businessSize: 'small',
      budgetRange: '$12,000 local pilot',
      budgetFlexibility: 'strict',
      availableResources: '4-person roastery team, 1 neighborhood cafe, 3,500 email subscribers',
      operationalConstraints: 'Max 400 bags per month, regional Pacific Northwest fulfillment only',
      manualBusinessOverview:
        'Independent Japanese-inspired coffee roaster in Portland with limited national press coverage and loyal weekend foot traffic.',
    };

    assert.equal(hasOptionalResourceInputs(smeBrief), true);
    assert.deepEqual(formatBusinessResourceTags(smeBrief), [
      'Small Business',
      'resources noted',
      'constraints noted',
      'manual brief context',
    ]);

    const validated = validateBriefInput(smeBrief);
    assert.equal(validated.businessSize, 'small');
    assert.equal(validated.availableResources, smeBrief.availableResources);
    assert.equal(validated.operationalConstraints, smeBrief.operationalConstraints);
    assert.equal(validated.manualBusinessOverview, smeBrief.manualBusinessOverview);

    const promptText = formatBriefForPrompt(validated);
    assert.match(promptText, /Business Size: Small Business \(10 to 49 people\)/);
    assert.match(promptText, /Estimated Collaboration Budget: \$12,000 local pilot/);
    assert.match(promptText, /Available Resources & Capabilities: 4-person roastery team/);
    assert.match(promptText, /Operational Constraints: Max 400 bags per month/);
    assert.match(promptText, /<user_provided_business_context>/);
    assert.match(promptText, /User-Provided Business Information, strictly distinct from verified external web sources/);

    const snap = createBriefSnapshot(validated);
    assert.equal(snap.businessSize, 'small');
    assert.equal(snap.operationalConstraints, smeBrief.operationalConstraints);
    assert.equal(snap.manualBusinessOverview, smeBrief.manualBusinessOverview);

    const migrated = migrateSessionState({ brief: validated });
    assert.equal(migrated.brief.businessSize, 'small');
    assert.equal(migrated.brief.availableResources, smeBrief.availableResources);
    assert.equal(migrated.brief.operationalConstraints, smeBrief.operationalConstraints);
    assert.equal(migrated.brief.manualBusinessOverview, smeBrief.manualBusinessOverview);
  });

  it('Scenario 2 (SME-to-Large-Brand): prompts explicitly allow SMEs to collaborate with large brands and require Bold ideas to identify additional resources needed', () => {
    const smeToLargeBrief: BusinessBrief = {
      ...createEmptyBrief(),
      primaryBrand: 'Koto Roasters',
      preferredPartner: 'Patagonia',
      preferredPartnerMode: 'explore-alternatives',
      businessObjective: 'Co-create refillable trail coffee ritual kits for outdoor travelers',
      businessSize: 'solo-micro',
      budgetRange: '$8,000 seed pilot',
      budgetFlexibility: 'strict',
      availableResources: 'Founder-roaster, direct specialty sourcing, 2 local farmers market booths',
      operationalConstraints: 'No national wholesale logistics; relies on partner distribution for scale',
    };

    const fp1 = computeBriefFingerprint(smeToLargeBrief);
    const fp2 = computeBriefFingerprint({
      ...smeToLargeBrief,
      operationalConstraints: 'Expanded regional co-packer available',
    });
    assert.notEqual(fp1, fp2);

    const diffs = summarizeBriefDifferences(smeToLargeBrief, {
      ...smeToLargeBrief,
      businessSize: 'small',
      operationalConstraints: 'Expanded regional co-packer available',
    });
    assert.ok(diffs.some((d) => d.includes('Business size')));
    assert.ok(diffs.some((d) => d.includes('Operational constraints updated')));

    // Verify prompt instructions do NOT restrict SMEs to SMEs and flag Bold additional resources
    assert.match(
      SYSTEM_PROMPTS.ideaGenerationAdaptive,
      /DO NOT restrict SMEs.*collaborating only with other SMEs/i
    );
    assert.match(
      SYSTEM_PROMPTS.ideaGenerationAdaptive,
      /additionalResourcesRequired/
    );
    assert.match(
      SYSTEM_PROMPTS.structuredEvaluation,
      /SME-to-large-brand/i
    );
  });

  it('Scenario 3 (Large-Brand without optional inputs): omitting all optional SME/resource fields works cleanly with zero clutter or errors', () => {
    const enterpriseBrief: BusinessBrief = {
      ...createEmptyBrief(),
      primaryBrand: 'Porsche',
      preferredPartner: 'Rimowa',
      preferredPartnerMode: 'preferred-only',
      businessObjective: 'Launch an iconic grand touring luggage capsule for electric flagship owners',
      budgetRange: '',
      budgetFlexibility: 'unknown',
    };

    assert.equal(hasOptionalResourceInputs(enterpriseBrief), false);
    assert.deepEqual(formatBusinessResourceTags(enterpriseBrief), []);

    const validated = validateBriefInput(enterpriseBrief);
    assert.equal(validated.businessSize, '');
    assert.equal(validated.availableResources, '');
    assert.equal(validated.operationalConstraints, '');
    assert.equal(validated.manualBusinessOverview, '');

    const promptText = formatBriefForPrompt(validated);
    assert.doesNotMatch(promptText, /Business Size:/);
    assert.doesNotMatch(promptText, /Available Resources & Capabilities:/);
    assert.doesNotMatch(promptText, /Operational Constraints:/);
    assert.doesNotMatch(promptText, /<user_provided_business_context>/);

    // Legacy saved session without the new optional fields migrates cleanly
    const legacyMigrated = migrateSessionState({
      brief: {
        primaryBrand: 'Porsche',
        preferredPartner: 'Rimowa',
        preferredPartnerUnknown: false,
        businessObjective: 'Grand touring capsule',
        targetAudience: 'EV owners',
        targetAudienceUnknown: false,
        geographicMarket: 'Global',
        geographicMarketUnknown: false,
        budgetRange: '',
        budgetFlexibility: 'unknown',
        riskTolerance: 'balanced',
        collaborationType: 'product',
        brandValuesAndConstraints: '',
        additionalContext: '',
      },
    });
    assert.equal(legacyMigrated.brief.businessSize, '');
    assert.equal(legacyMigrated.brief.availableResources, '');
    assert.equal(legacyMigrated.brief.operationalConstraints, '');
    assert.equal(legacyMigrated.brief.manualBusinessOverview, '');
  });

  it('distinguishes 3 evidence provenance tiers and enforces non-penalization of limited online visibility and hypothetical-only GEO in rubric & prompts', () => {
    assert.equal(
      classifyEvidenceProvenanceTier({
        classification: 'Source-supported',
        webSourceCount: 2,
        hasUserProvidedContext: true,
      }).id,
      'verified-external'
    );
    assert.equal(
      classifyEvidenceProvenanceTier({
        classification: 'Inferred',
        webSourceCount: 0,
        hasUserProvidedContext: true,
      }).id,
      'user-provided'
    );
    assert.equal(
      classifyEvidenceProvenanceTier({
        classification: 'Assumed',
        webSourceCount: 0,
        hasUserProvidedContext: false,
      }).id,
      'ai-assumption'
    );

    const brandCompat = EVALUATION_RUBRIC.find((c) => c.id === 'brandCompatibility');
    assert.ok(brandCompat);
    assert.match(brandCompat.description, /never penalized as negative compatibility/i);
    assert.match(
      brandCompat.subcriteria[0].anchors.NA,
      /limited online visibility must be marked N\/A rather than scored negatively/i
    );

    const geo = EVALUATION_RUBRIC.find((c) => c.id === 'geoPotential');
    assert.ok(geo);
    assert.match(geo.description, /does not promise or guarantee improved search or AI visibility/i);

    assert.match(
      SYSTEM_PROMPTS.structuredEvaluation,
      /limited web footprint MUST NOT automatically reduce Brand Compatibility/i
    );
    assert.match(
      SYSTEM_PROMPTS.structuredEvaluation,
      /without promising or claiming guaranteed improvements in search or AI visibility/i
    );
  });
});

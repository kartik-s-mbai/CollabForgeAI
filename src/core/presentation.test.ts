import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildDevilsAdvocateFindings,
  buildEvaluationOverviewFindings,
  condenseToBullet,
  condenseToShortSummary,
  deriveBrandProfileFindings,
  deriveConceptKeyFindings,
  sanitizeConciseProse,
} from './presentation.ts';
import { createSavedDemoSession } from './demoSession.ts';

const DEMO_SESSION = createSavedDemoSession();

test('sanitizeConciseProse strips em/en dashes and normalizes whitespace', () => {
  const raw = 'Strong fit \u2014 verified across   markets \u2013 with low capex.';
  const cleaned = sanitizeConciseProse(raw);
  assert.equal(cleaned.includes('\u2014'), false);
  assert.equal(cleaned.includes('\u2013'), false);
  assert.equal(cleaned, 'Strong fit : verified across markets : with low capex.');
});

test('condenseToBullet caps long prose to concise bullet length without em dashes or premature abbreviation splits', () => {
  const longText =
    'This strategic collaboration leverages Aesop botanical formulation craftsmanship alongside Bang & Olufsen acoustic engineering to create a multisensory flagship installation across major commuter hubs globally while balancing strict brand restraint.';
  const bullet = condenseToBullet(longText, 16);
  const words = bullet.replace(/\.\.\.$/, '').split(/\s+/).filter(Boolean);
  assert.ok(words.length <= 16, `Expected <= 16 words, got ${words.length}`);
  assert.equal(bullet.includes('\u2014'), false);

  const abbrev = 'Run 15-person traveler interviews comparing standalone vs. co-branded travel kits.';
  assert.equal(condenseToBullet(abbrev, 20), abbrev);
});

test('condenseToShortSummary extracts at most 2 crisp sentences within character limit', () => {
  const paragraph =
    'First clear sentence explains the partnership concept. Second sentence clarifies the core customer mechanism. Third sentence adds extra commentary that should be omitted.';
  const summary = condenseToShortSummary(paragraph, 2, 220);
  assert.equal(
    summary,
    'First clear sentence explains the partnership concept. Second sentence clarifies the core customer mechanism.'
  );
});

test('deriveBrandProfileFindings returns 3 to 5 individually expandable findings from demo brand profile', () => {
  assert.ok(DEMO_SESSION.brandProfile);
  const findings = deriveBrandProfileFindings(DEMO_SESSION.brandProfile);
  assert.ok(findings.length >= 3 && findings.length <= 5);
  assert.ok(findings.every((f) => f.id && f.summary.length > 0));
});

test('deriveConceptKeyFindings returns up to 3 structured findings for each demo concept', () => {
  assert.ok(DEMO_SESSION.concepts.length > 0);
  for (const concept of DEMO_SESSION.concepts) {
    const findings = deriveConceptKeyFindings(concept);
    assert.ok(findings.length >= 1 && findings.length <= 3);
    assert.ok(findings.every((f) => f.summary.length > 0 && !f.summary.includes('\u2014')));
  }
});

test('buildEvaluationOverviewFindings and buildDevilsAdvocateFindings map evaluation and critique cleanly', () => {
  const evalEntries = Object.values(DEMO_SESSION.evaluations);
  const evaluation =
    evalEntries.find((e) => Boolean(e.devilsAdvocate)) || evalEntries[0];
  assert.ok(evaluation);

  const overview = buildEvaluationOverviewFindings(evaluation);
  assert.ok(overview.strengths.length > 0 && overview.strengths.length <= 3);
  assert.ok(overview.risks.length > 0 && overview.risks.length <= 3);
  assert.ok(overview.actions.length > 0 && overview.actions.length <= 3);

  const critique = evaluation.devilsAdvocate || {
    generatedAt: new Date().toISOString(),
    modelUsed: 'test-model',
    disclaimer: 'Hypothetical critique.',
    brandDilutionRisks: ['Over-exposure across non-flagship commuter channels could soften brand restraint.'],
    strategicContradictions: [],
    consumerRejectionRisks: ['Commuters may skip slower sensory touchpoints during rush hour.'],
    comparableExistingCollaborations: [],
    capabilityGapsAndMitigationPaths: [
      {
        gap: 'Hardware maintenance across transit stations.',
        mitigationOptions: 'License modular maintenance SLA with existing partner technicians.',
      },
    ],
    implementationBarriers: [],
    reputationalRisks: [],
    commercialWeaknesses: ['Unit economics depend on repeat refill conversion.'],
    unsupportedGeoAssumptions: ['No verified AI answer-engine query volume exists pre-launch.'],
    strongestArgumentsFor: ['Distinctive craft alignment'],
    strongestArgumentsAgainst: ['Operational complexity in transit hubs'],
    sources: [],
  };

  const daFindings = buildDevilsAdvocateFindings(critique);
  assert.ok(daFindings.length > 0);
  assert.ok(
    daFindings.some(
      (f) =>
        f.categoryLabel === 'Feasibility · Capability Gap' &&
        Boolean(f.supportingEvidence)
    )
  );
});

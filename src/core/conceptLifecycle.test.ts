import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyManualConceptEdit,
  countContributionsByActor,
  inferConceptIdeationMode,
  normalizeConceptProvenance,
} from './conceptLifecycle.ts';
import { exportExperimentsToCsv } from '../utils/storage.ts';
import { SAMPLE_BUSINESS_BRIEF } from './sampleBrief.ts';
import type {
  CollaborationConcept,
  ConceptEvaluation,
  ExperimentRun,
} from './types.ts';

function makeSampleConcept(
  overrides: Partial<CollaborationConcept> = {}
): CollaborationConcept {
  return {
    id: 'c-test-1',
    isHypothetical: true,
    sourceOrigin: 'ai-generated',
    ideationMode: 'ai-led',
    partnerBrand: 'Leica',
    conceptName: 'Sensory Field Atelier',
    collaborationType: 'experience',
    riskTier: 'Balanced',
    description: 'Guided architectural acoustic walks.',
    businessObjectiveAddressed: 'Urban flagship footfall',
    consumerProblemOrOpportunity: 'Digital fatigue',
    primaryBrandContribution: 'Aromatic formulation & retail sanctuaries',
    partnerBrandContribution: 'Optical storytelling & camera loaners',
    techniqueUsed: 'conceptual-blending',
    creativeConnectionExplanation: 'Craftsmanship and sensory observation.',
    potentialStrategicValue: 'Cross-audience trial.',
    preliminaryRisksAndAssumptions: ['Store capacity constraints'],
    comparableExistingCollaborations: [],
    sources: [],
    versionNumber: 1,
    createdAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

test('applyManualConceptEdit preserves previous version and flags existing evaluation for reassessment', () => {
  const base = makeSampleConcept({
    id: 'c-human-1',
    sourceOrigin: 'human-supplied',
    ideationMode: 'human-led',
    techniqueUsed: 'human-supplied',
  });
  const priorEval: ConceptEvaluation = {
    conceptId: base.id,
    versionNumber: 1,
    evaluatedAt: '2026-01-02T00:00:00.000Z',
    modelUsed: 'gemini-4-hydrogen',
    rubricVersion: 'v1.0.0',
    criteria: [],
    confidence: {
      level: 'Moderate',
      explanation: 'Partial sources',
      evidenceQualityNotes: '2 sources',
    },
    strategicStrengths: ['Strong affinity'],
    strategicWeaknesses: ['Limited scale'],
    recommendedValidationSteps: ['Pilot test'],
    sources: [],
    needsReassessment: false,
  };

  const result = applyManualConceptEdit({
    concept: base,
    updates: {
      description: 'Updated guided acoustic and darkroom craft residency.',
      riskTier: 'Bold',
    },
    existingHistory: [],
    existingEvaluation: priorEval,
    editSummary: 'Added darkroom workshop component',
  });

  assert.equal(result.updatedConcept.versionNumber, 2);
  assert.equal(result.updatedConcept.hasManualEdits, true);
  assert.equal(result.updatedConcept.riskTier, 'Bold');
  assert.equal(result.nextHistory.length, 2);
  assert.equal(result.nextHistory[0].versionNumber, 1);
  assert.equal(
    result.nextHistory[0].concept.description,
    'Guided architectural acoustic walks.'
  );
  assert.equal(result.nextHistory[1].versionNumber, 2);
  assert.equal(result.nextHistory[1].actor, 'human');
  assert.equal(result.nextHistory[1].editType, 'human-edit');

  const counts = countContributionsByActor(result.updatedConcept);
  assert.equal(counts.human, 2);
  assert.equal(counts.ai, 0);

  assert.ok(result.nextEvaluation);
  assert.equal(result.nextEvaluation.needsReassessment, true);
  assert.ok(
    result.nextEvaluation.reassessmentReason?.includes('manually edited')
  );
});

test('inferConceptIdeationMode and normalizeConceptProvenance handle human, collaborative, and AI concepts', () => {
  const human = normalizeConceptProvenance(
    makeSampleConcept({
      sourceOrigin: 'human-supplied',
      ideationMode: undefined,
      techniqueUsed: 'human-supplied',
    })
  );
  const collab = normalizeConceptProvenance(
    makeSampleConcept({
      sourceOrigin: 'collaborative',
      ideationMode: undefined,
      techniqueUsed: 'collaborative-co-creation',
    })
  );
  const ai = normalizeConceptProvenance(makeSampleConcept());

  assert.equal(inferConceptIdeationMode(human), 'human-led');
  assert.equal(inferConceptIdeationMode(collab), 'collaborative');
  assert.equal(inferConceptIdeationMode(ai), 'ai-led');
  assert.equal(human.contributions?.[0].actor, 'human');
  assert.equal(ai.contributions?.[0].actor, 'ai');
});

test('exportExperimentsToCsv includes ideation_mode, source_origin, and human/ai contribution columns', () => {
  const humanConcept = normalizeConceptProvenance(
    makeSampleConcept({
      id: 'h-1',
      sourceOrigin: 'human-supplied',
      ideationMode: 'human-led',
      techniqueUsed: 'human-supplied',
      contributions: [
        {
          id: 'c1',
          actor: 'human',
          mode: 'human-led',
          action: 'human-authored',
          summary: 'Initial draft',
          timestamp: '2026-01-01T00:00:00.000Z',
        },
        {
          id: 'c2',
          actor: 'human',
          mode: 'human-led',
          action: 'manual-edit',
          summary: 'Refined pricing',
          timestamp: '2026-01-01T01:00:00.000Z',
        },
      ],
    })
  );

  const run: ExperimentRun = {
    id: 'run-1',
    createdAt: '2026-01-01T00:00:00.000Z',
    ideationMode: 'human-led',
    technique: 'human-supplied',
    modelIdentifier: 'human-strategist',
    promptVersion: 'human-authored',
    groundedResearchEnabled: false,
    ideaCountRequested: 1,
    briefSnapshot: SAMPLE_BUSINESS_BRIEF,
    concepts: [humanConcept],
    humanEvaluations: {},
    notes: '',
    usabilityFeedback: '',
    proposedImprovements: '',
    prototypeVersion: 'CollabForgeAI-V1.1',
  };

  const csv = exportExperimentsToCsv([run]);
  const [header, row] = csv.split('\n');
  assert.ok(header.includes('ideation_mode'));
  assert.ok(header.includes('source_origin'));
  assert.ok(header.includes('human_contributions'));
  assert.ok(header.includes('ai_contributions'));
  assert.ok(row.includes('human-led'));
  assert.ok(row.includes('human-supplied'));
  assert.ok(row.includes(',2,0,'));
});

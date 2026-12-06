import { DEFAULT_CRITERION_WEIGHTS } from '../core/rubric';
import { createEmptyBrief } from '../core/sampleBrief';
import {
  countContributionsByActor,
  inferConceptIdeationMode,
  normalizeConceptProvenance,
} from '../core/conceptLifecycle';
import { calculateEvaluationScores } from '../core/scoring';
import type { ExperimentRun, SessionState } from '../core/types';

export const SESSION_STORAGE_KEY = 'collabforge_ai_session_v1';
export const SESSION_SCHEMA_VERSION = '1.0.0';

export function createInitialSessionState(): SessionState {
  return {
    schemaVersion: SESSION_SCHEMA_VERSION,
    lastUpdated: new Date().toISOString(),
    activeModule: 'brand-intelligence',
    brief: createEmptyBrief(),
    discoveryQuestions: [],
    brandProfile: null,
    selectedTechniques: ['adaptive-combined'],
    techniqueRationale: '',
    suggestedPartner: '',
    concepts: [],
    evaluations: {},
    criterionWeights: { ...DEFAULT_CRITERION_WEIGHTS },
    versionHistory: {},
    activeConceptId: null,
    prototypes: {},
    experimentRuns: [],
    reportSummary: null,
  };
}

export function loadSessionFromStorage(): SessionState | null {
  try {
    const raw = window.localStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SessionState>;
    if (!parsed || typeof parsed !== 'object' || !parsed.brief) {
      return null;
    }
    const base = createInitialSessionState();
    return {
      ...base,
      ...parsed,
      brief: { ...base.brief, ...parsed.brief },
      concepts: Array.isArray(parsed.concepts)
        ? parsed.concepts.map((c) => normalizeConceptProvenance(c))
        : [],
      criterionWeights: {
        ...DEFAULT_CRITERION_WEIGHTS,
        ...(parsed.criterionWeights || {}),
      },
    };
  } catch {
    return null;
  }
}

export function saveSessionToStorage(session: SessionState): void {
  try {
    const toSave: SessionState = {
      ...session,
      lastUpdated: new Date().toISOString(),
    };
    window.localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(toSave));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function clearSessionStorage(): void {
  try {
    window.localStorage.removeItem(SESSION_STORAGE_KEY);
  } catch {
    // Ignore
  }
}

export function validateImportedSession(rawText: string): SessionState {
  const parsed = JSON.parse(rawText) as Partial<SessionState>;
  if (
    !parsed ||
    typeof parsed !== 'object' ||
    !parsed.brief ||
    typeof parsed.brief.primaryBrand !== 'string'
  ) {
    throw new Error('Selected file is not a valid CollabForgeAI session JSON export.');
  }
  const base = createInitialSessionState();
  return {
    ...base,
    ...parsed,
    brief: { ...base.brief, ...parsed.brief },
    concepts: Array.isArray(parsed.concepts)
      ? parsed.concepts.map((c) => normalizeConceptProvenance(c))
      : [],
    criterionWeights: {
      ...DEFAULT_CRITERION_WEIGHTS,
      ...(parsed.criterionWeights || {}),
    },
    lastUpdated: new Date().toISOString(),
  };
}

export function downloadTextFile(
  filename: string,
  content: string,
  mimeType: string
): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function escapeCsv(val: string | number | boolean | null | undefined): string {
  const str = val === null || val === undefined ? '' : String(val);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportExperimentsToCsv(runs: ExperimentRun[]): string {
  const headers = [
    'run_id',
    'timestamp',
    'ideation_mode',
    'technique',
    'model_identifier',
    'prompt_version',
    'prototype_version',
    'grounded_research',
    'primary_brand',
    'concept_id',
    'source_origin',
    'human_contributions',
    'ai_contributions',
    'partner_brand',
    'concept_name',
    'risk_tier',
    'collaboration_type',
    'ai_overall_score',
    'ai_confidence',
    'human_evaluations_count',
    'human_avg_rating_0_to_4',
    'human_outcomes',
    'run_notes',
    'usability_feedback',
    'proposed_improvements',
  ];

  const rows: string[] = [headers.join(',')];

  for (const run of runs) {
    for (const concept of run.concepts) {
      const mode = run.ideationMode || inferConceptIdeationMode(concept);
      const contribCounts = countContributionsByActor(concept);
      const aiEval = run.aiEvaluations?.[concept.id];
      const scoreSummary = aiEval
        ? calculateEvaluationScores(aiEval.criteria)
        : null;
      const humanList = run.humanEvaluations[concept.id] || [];
      const humanAvgs = humanList
        .map((he) => {
          const vals = Object.values(he.criterionRatings).filter(
            (v): v is 0 | 1 | 2 | 3 | 4 => v !== null
          );
          return vals.length > 0
            ? vals.reduce<number>((a, b) => a + b, 0) / vals.length
            : null;
        })
        .filter((v): v is number => v !== null);
      const humanAvgStr =
        humanAvgs.length > 0
          ? (humanAvgs.reduce((a, b) => a + b, 0) / humanAvgs.length).toFixed(2)
          : '';
      const outcomes = humanList.map((h) => h.outcomeAssessment).join('; ');

      rows.push(
        [
          run.id,
          run.createdAt,
          mode,
          run.technique,
          run.modelIdentifier,
          run.promptVersion,
          run.prototypeVersion,
          run.groundedResearchEnabled,
          run.briefSnapshot.primaryBrand,
          concept.id,
          concept.sourceOrigin,
          contribCounts.human,
          contribCounts.ai,
          concept.partnerBrand,
          concept.conceptName,
          concept.riskTier,
          concept.collaborationType,
          scoreSummary?.overallScore !== null && scoreSummary?.overallScore !== undefined
            ? scoreSummary.overallScore.toFixed(1)
            : 'Incomplete',
          aiEval?.confidence.level || 'Not evaluated',
          humanList.length,
          humanAvgStr,
          outcomes,
          run.notes,
          run.usabilityFeedback,
          run.proposedImprovements,
        ]
          .map(escapeCsv)
          .join(',')
      );
    }
  }

  return rows.join('\n');
}

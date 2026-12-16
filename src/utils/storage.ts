import {
  DEFAULT_CRITERION_WEIGHTS,
  normalizeCreativityTechniqueId,
  RUBRIC_VERSION,
} from '../core/rubric';
import { createEmptyBrief } from '../core/sampleBrief';
import {
  countContributionsByActor,
  inferConceptIdeationMode,
  normalizeConceptProvenance,
} from '../core/conceptLifecycle';
import {
  parseStandardizedBriefJson,
  STANDARDIZED_BRIEFS_STORAGE_KEY,
} from '../core/experimentPacks';
import {
  computeBriefFingerprint,
  createBriefSnapshot,
  createSessionId,
  stampConceptContext,
  upsertSessionRecord,
} from '../core/sessionContext';
import { calculateEvaluationScores } from '../core/scoring';
import { normalizeLegacySourceCategory } from '../core/sources';
import type {
  CollaborationConcept,
  ConceptEvaluation,
  ExperimentRun,
  GroundedSource,
  HumanBlindEvaluation,
  SavedSessionRecord,
  SessionState,
  StandardizedExperimentalBrief,
} from '../core/types';

export const SESSION_STORAGE_KEY = 'collabforge_ai_session_v1';
export const SESSION_HISTORY_STORAGE_KEY = 'collabforge_ai_session_history_v1';
export const SESSION_SCHEMA_VERSION = '2.1.0';

function normalizeStoredSources(sources?: GroundedSource[]): GroundedSource[] {
  if (!Array.isArray(sources)) return [];
  return sources.map((src) => ({
    ...src,
    sourceCategory: normalizeLegacySourceCategory(src.sourceCategory),
  }));
}

function normalizeStoredConcept(concept: CollaborationConcept): CollaborationConcept {
  const normalized = normalizeConceptProvenance(concept);
  const rawTech = normalized.techniqueUsed;
  const validTech = normalizeCreativityTechniqueId(rawTech);
  return {
    ...normalized,
    techniqueUsed: validTech,
    techniqueAttributionStatus:
      normalized.techniqueAttributionStatus ||
      (validTech === 'unverified' ? 'unverified' : 'verified'),
    sources: normalizeStoredSources(normalized.sources),
  };
}

function normalizeStoredEvaluation(evalItem: ConceptEvaluation): ConceptEvaluation {
  return {
    ...evalItem,
    sources: normalizeStoredSources(evalItem.sources),
    devilsAdvocate: evalItem.devilsAdvocate
      ? {
          ...evalItem.devilsAdvocate,
          sources: normalizeStoredSources(evalItem.devilsAdvocate.sources),
        }
      : undefined,
  };
}

export function createInitialSessionState(): SessionState {
  const brief = createEmptyBrief();
  return {
    schemaVersion: SESSION_SCHEMA_VERSION,
    sessionId: createSessionId(),
    briefId: computeBriefFingerprint(brief),
    committedPrimaryBrand: undefined,
    lastUpdated: new Date().toISOString(),
    activeModule: 'brand-intelligence',
    brief,
    discoveryQuestions: [],
    brandProfile: null,
    selectedTechniques: ['adaptive-combined'],
    techniqueRationale: '',
    suggestedPartner: '',
    concepts: [],
    evaluations: {},
    evaluationHistory: {},
    criterionWeights: { ...DEFAULT_CRITERION_WEIGHTS },
    versionHistory: {},
    activeConceptId: null,
    prototypes: {},
    experimentRuns: [],
    reportSummary: null,
    isDemoSession: false,
  };
}

export function migrateSessionState(parsed: Partial<SessionState>): SessionState {
  const base = createInitialSessionState();
  const migratedRuns: ExperimentRun[] = Array.isArray(parsed.experimentRuns)
    ? parsed.experimentRuns.map((r) => ({
        ...r,
        status: r.status || 'success',
        experimentScope: r.experimentScope || 'full-platform',
        rubricVersion: r.rubricVersion || RUBRIC_VERSION,
        briefId: r.briefId || 'custom-brief',
        briefVersion: r.briefVersion || 'v0',
        briefSnapshot: { ...base.brief, ...(r.briefSnapshot || {}) },
        concepts: Array.isArray(r.concepts)
          ? r.concepts.map((c) => normalizeStoredConcept(c))
          : [],
        humanEvaluations: r.humanEvaluations || {},
      }))
    : [];

  const normalizedEvaluations: Record<string, ConceptEvaluation> = {};
  if (parsed.evaluations && typeof parsed.evaluations === 'object') {
    for (const [k, v] of Object.entries(parsed.evaluations)) {
      if (v && typeof v === 'object') {
        normalizedEvaluations[k] = normalizeStoredEvaluation(v);
      }
    }
  }

  const normalizedEvalHistory: NonNullable<SessionState['evaluationHistory']> = {};
  if (parsed.evaluationHistory && typeof parsed.evaluationHistory === 'object') {
    for (const [k, entries] of Object.entries(parsed.evaluationHistory)) {
      if (Array.isArray(entries)) {
        normalizedEvalHistory[k] = entries.map((entry) => ({
          ...entry,
          evaluation: normalizeStoredEvaluation(entry.evaluation),
        }));
      }
    }
  }

  const migratedBrief = {
    ...base.brief,
    ...(parsed.brief || {}),
    preferredPartnerMode:
      parsed.brief?.preferredPartnerMode === 'explore-alternatives'
        ? ('explore-alternatives' as const)
        : ('preferred-only' as const),
    businessSize:
      parsed.brief?.businessSize === 'solo-micro' ||
      parsed.brief?.businessSize === 'small' ||
      parsed.brief?.businessSize === 'medium' ||
      parsed.brief?.businessSize === 'large-enterprise'
        ? parsed.brief.businessSize
        : ('' as const),
    availableResources: parsed.brief?.availableResources ?? '',
    operationalConstraints: parsed.brief?.operationalConstraints ?? '',
    manualBusinessOverview: parsed.brief?.manualBusinessOverview ?? '',
    timeRequirements: parsed.brief?.timeRequirements ?? '',
  };

  const activeBriefPartner =
    !migratedBrief.preferredPartnerUnknown && migratedBrief.preferredPartner.trim()
      ? migratedBrief.preferredPartner.trim()
      : '';
  const migratedSuggestedPartner =
    typeof parsed.suggestedPartner === 'string' && parsed.suggestedPartner.trim().length > 0
      ? parsed.suggestedPartner.trim()
      : activeBriefPartner;

  const migratedSessionId =
    typeof parsed.sessionId === 'string' && parsed.sessionId.trim().length > 0
      ? parsed.sessionId.trim()
      : base.sessionId;
  const migratedBriefId = computeBriefFingerprint(migratedBrief);
  const migratedCommittedBrand =
    typeof parsed.committedPrimaryBrand === 'string' &&
    parsed.committedPrimaryBrand.trim().length > 0
      ? parsed.committedPrimaryBrand.trim()
      : migratedBrief.primaryBrand.trim() || undefined;

  const migratedConcepts = Array.isArray(parsed.concepts)
    ? parsed.concepts.map((c) =>
        stampConceptContext(normalizeStoredConcept(c), {
          brief: c.briefSnapshot || createBriefSnapshot(migratedBrief),
          sessionId: migratedSessionId,
          briefId: c.briefId || migratedBriefId,
        })
      )
    : [];

  return {
    ...base,
    ...parsed,
    schemaVersion: SESSION_SCHEMA_VERSION,
    sessionId: migratedSessionId,
    briefId: migratedBriefId,
    committedPrimaryBrand: migratedCommittedBrand,
    brief: migratedBrief,
    suggestedPartner: migratedSuggestedPartner,
    brandProfile: parsed.brandProfile
      ? {
          ...parsed.brandProfile,
          primaryBrand:
            parsed.brandProfile.primaryBrand ||
            migratedCommittedBrand ||
            migratedBrief.primaryBrand.trim() ||
            undefined,
          sessionId: parsed.brandProfile.sessionId || migratedSessionId,
          briefId: parsed.brandProfile.briefId || migratedBriefId,
          sources: normalizeStoredSources(parsed.brandProfile.sources),
        }
      : null,
    concepts: migratedConcepts,
    evaluations: normalizedEvaluations,
    evaluationHistory: normalizedEvalHistory,
    criterionWeights: {
      ...DEFAULT_CRITERION_WEIGHTS,
      ...(parsed.criterionWeights || {}),
    },
    experimentRuns: migratedRuns,
    isDemoSession: Boolean(parsed.isDemoSession),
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
    return migrateSessionState(parsed);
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

export function loadSessionHistory(): SavedSessionRecord[] {
  try {
    const raw = window.localStorage.getItem(SESSION_HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const valid: SavedSessionRecord[] = [];
    for (const item of parsed) {
      if (item && typeof item === 'object' && item.state && item.state.brief) {
        const migrated = migrateSessionState(item.state);
        valid.push({
          ...item,
          sessionId: migrated.sessionId,
          state: migrated,
        });
      }
    }
    return valid;
  } catch {
    return [];
  }
}

export function saveSessionHistory(records: SavedSessionRecord[]): void {
  try {
    window.localStorage.setItem(
      SESSION_HISTORY_STORAGE_KEY,
      JSON.stringify(records)
    );
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function persistSessionInHistory(
  existing: SavedSessionRecord[],
  session: SessionState
): SavedSessionRecord[] {
  const next = upsertSessionRecord(existing, session);
  saveSessionHistory(next);
  return next;
}

export function clearSessionHistory(): void {
  try {
    window.localStorage.removeItem(SESSION_HISTORY_STORAGE_KEY);
  } catch {
    // Ignore
  }
}

export function loadStandardizedBriefs(): StandardizedExperimentalBrief[] {
  try {
    const raw = window.localStorage.getItem(STANDARDIZED_BRIEFS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const valid: StandardizedExperimentalBrief[] = [];
    for (const item of parsed) {
      try {
        valid.push(parseStandardizedBriefJson(JSON.stringify(item)));
      } catch {
        // Ignore invalid entries
      }
    }
    return valid;
  } catch {
    return [];
  }
}

export function saveStandardizedBriefs(
  briefs: StandardizedExperimentalBrief[]
): void {
  try {
    window.localStorage.setItem(
      STANDARDIZED_BRIEFS_STORAGE_KEY,
      JSON.stringify(briefs)
    );
  } catch {
    // Ignore storage quota errors gracefully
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
  return {
    ...migrateSessionState(parsed),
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

function avgNumeric(nums: Array<number | null | undefined>): string {
  const valid = nums.filter((n): n is number => typeof n === 'number' && Number.isFinite(n));
  if (valid.length === 0) return '';
  return (valid.reduce((a, b) => a + b, 0) / valid.length).toFixed(2);
}

export function exportExperimentsToCsv(runs: ExperimentRun[]): string {
  const headers = [
    'run_id',
    'timestamp',
    'run_status',
    'duration_ms',
    'experiment_scope',
    'error_message',
    'ideation_mode',
    'technique',
    'model_identifier',
    'prompt_version',
    'rubric_version',
    'prototype_version',
    'brief_id',
    'brief_version',
    'repeat_group_id',
    'repeat_index',
    'repeat_total',
    'grounded_research',
    'primary_brand',
    'preferred_partner',
    'partner_preference_mode',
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
    'human_originality_avg',
    'human_practicality_avg',
    'human_integrative_depth_avg',
    'human_brief_relevance_avg',
    'human_outcomes',
    'run_notes',
    'usability_feedback',
    'proposed_improvements',
  ];

  const rows: string[] = [headers.join(',')];

  for (const run of runs) {
    const runStatus = run.status || 'success';
    const runScope = run.experimentScope || 'full-platform';
    const rubricVer = run.rubricVersion || 'v1.0.0';
    const briefId = run.briefId || '';
    const briefVer = run.briefVersion || '';

    if (run.concepts.length === 0) {
      rows.push(
        [
          run.id,
          run.createdAt,
          runStatus,
          run.durationMs ?? '',
          runScope,
          run.errorMessage || '',
          run.ideationMode || 'ai-led',
          run.technique,
          run.modelIdentifier,
          run.promptVersion,
          rubricVer,
          run.prototypeVersion,
          briefId,
          briefVer,
          run.repeatGroupId || '',
          run.repeatIndex ?? '',
          run.repeatTotal ?? '',
          run.groundedResearchEnabled,
          run.briefSnapshot.primaryBrand,
          run.briefSnapshot.preferredPartnerUnknown
            ? ''
            : run.briefSnapshot.preferredPartner || '',
          !run.briefSnapshot.preferredPartnerUnknown &&
          run.briefSnapshot.preferredPartner?.trim()
            ? run.briefSnapshot.preferredPartnerMode || 'preferred-only'
            : 'autonomous',
          '',
          '',
          '',
          '',
          '',
          '',
          '',
          '',
          '',
          '',
          0,
          '',
          '',
          '',
          '',
          '',
          '',
          run.notes,
          run.usabilityFeedback,
          run.proposedImprovements,
        ]
          .map(escapeCsv)
          .join(',')
      );
      continue;
    }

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
          const academicVals = he.academicRatings
            ? Object.values(he.academicRatings).filter(
                (v): v is 0 | 1 | 2 | 3 | 4 => v !== null
              )
            : [];
          const vals =
            academicVals.length > 0
              ? academicVals
              : Object.values(he.criterionRatings).filter(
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
      const origAvg = avgNumeric(humanList.map((h) => h.academicRatings?.originality));
      const pracAvg = avgNumeric(humanList.map((h) => h.academicRatings?.practicality));
      const depthAvg = avgNumeric(humanList.map((h) => h.academicRatings?.integrativeDepth));
      const relAvg = avgNumeric(humanList.map((h) => h.academicRatings?.briefRelevance));
      const outcomes = humanList.map((h) => h.outcomeAssessment).join('; ');

      rows.push(
        [
          run.id,
          run.createdAt,
          runStatus,
          run.durationMs ?? '',
          runScope,
          run.errorMessage || '',
          mode,
          run.technique,
          run.modelIdentifier,
          run.promptVersion,
          rubricVer,
          run.prototypeVersion,
          briefId,
          briefVer,
          run.repeatGroupId || '',
          run.repeatIndex ?? '',
          run.repeatTotal ?? '',
          run.groundedResearchEnabled,
          run.briefSnapshot.primaryBrand,
          run.briefSnapshot.preferredPartnerUnknown
            ? ''
            : run.briefSnapshot.preferredPartner || '',
          !run.briefSnapshot.preferredPartnerUnknown &&
          run.briefSnapshot.preferredPartner?.trim()
            ? run.briefSnapshot.preferredPartnerMode || 'preferred-only'
            : 'autonomous',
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
          origAvg,
          pracAvg,
          depthAvg,
          relAvg,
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

export interface HumanRatingsExportBundle {
  format: 'collabforgeai-human-ratings-v2';
  exportedAt: string;
  runId: string;
  technique: string;
  modelIdentifier: string;
  humanEvaluations: Record<string, HumanBlindEvaluation[]>;
}

export function buildHumanRatingsBundle(run: ExperimentRun): HumanRatingsExportBundle {
  return {
    format: 'collabforgeai-human-ratings-v2',
    exportedAt: new Date().toISOString(),
    runId: run.id,
    technique: run.technique,
    modelIdentifier: run.modelIdentifier,
    humanEvaluations: run.humanEvaluations || {},
  };
}

export function mergeImportedHumanRatings(
  run: ExperimentRun,
  rawJsonText: string
): { updatedRun: ExperimentRun; importedCount: number } {
  const parsed = JSON.parse(rawJsonText) as Partial<HumanRatingsExportBundle>;
  if (
    !parsed ||
    typeof parsed !== 'object' ||
    !parsed.humanEvaluations ||
    typeof parsed.humanEvaluations !== 'object'
  ) {
    throw new Error('Selected file is not a valid CollabForgeAI Human Ratings export JSON.');
  }
  if (parsed.runId && parsed.runId !== run.id) {
    throw new Error(
      `Ratings file belongs to run "${parsed.runId}", which does not match selected run "${run.id}".`
    );
  }

  const nextMap: Record<string, HumanBlindEvaluation[]> = { ...run.humanEvaluations };
  let importedCount = 0;
  for (const [conceptId, incomingList] of Object.entries(parsed.humanEvaluations)) {
    if (!Array.isArray(incomingList)) continue;
    const existing = nextMap[conceptId] || [];
    const seenIds = new Set(existing.map((e) => e.id));
    const additions = incomingList.filter((e) => e && typeof e.id === 'string' && !seenIds.has(e.id));
    if (additions.length > 0) {
      nextMap[conceptId] = [...existing, ...additions];
      importedCount += additions.length;
    }
  }

  return {
    updatedRun: {
      ...run,
      humanEvaluations: nextMap,
    },
    importedCount,
  };
}

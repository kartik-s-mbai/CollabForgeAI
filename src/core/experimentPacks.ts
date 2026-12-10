import { inferConceptIdeationMode } from './conceptLifecycle.ts';
import { HUMAN_ACADEMIC_EVALUATION_RUBRIC, TECHNIQUE_METADATA } from './rubric.ts';
import { calculateEvaluationScores } from './scoring.ts';
import type {
  AcademicHumanCriterionId,
  AnonymizedConceptItem,
  AnonymizedRatingPack,
  BusinessBrief,
  CollaborationConcept,
  CompletedAnonymizedRatingsExport,
  ConceptDispersionStats,
  ConditionDispersionStats,
  ExperimentRun,
  MergedRatingPackAnalysis,
  OrganizerConceptConditionRecord,
  OrganizerConditionMapping,
  StandardizedExperimentalBrief,
} from './types.ts';

export const STANDARDIZED_BRIEFS_STORAGE_KEY =
  'collabforgeai_standardized_briefs_v1';

export const DISPERSION_DISCIPLINE_NOTE =
  'Descriptive dispersion metrics only (mean, min-max range, and sample SD for n >= 2). Not formal inter-rater reliability such as Cohen/Fleiss kappa or ICC.';

export const BLIND_INFERENCE_CAVEAT =
  'Blind pack caveat: concealing metadata tags does not guarantee reviewers cannot infer ideation method from concept prose, partner specificity, or stylistic patterns.';

export function buildStandardizedBriefArtifact(params: {
  briefId: string;
  version: string;
  title: string;
  notes?: string;
  brief: BusinessBrief;
}): StandardizedExperimentalBrief {
  const cleanId = params.briefId.trim() || `brief-${Date.now()}`;
  const cleanVersion = params.version.trim() || 'v1.0';
  const cleanTitle =
    params.title.trim() || `${params.brief.primaryBrand || 'Untitled'} Experimental Brief`;

  return {
    schemaVersion: 'collabforgeai-standardized-brief-v1',
    briefId: cleanId,
    version: cleanVersion,
    title: cleanTitle,
    notes: params.notes?.trim() || undefined,
    updatedAt: new Date().toISOString(),
    brief: { ...params.brief },
  };
}

export function parseStandardizedBriefJson(
  rawText: string
): StandardizedExperimentalBrief {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error('Standardized brief file is not valid JSON.');
  }
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Standardized brief JSON must be an object.');
  }
  const obj = parsed as Record<string, unknown>;
  if (
    obj.schemaVersion !== 'collabforgeai-standardized-brief-v1' ||
    typeof obj.briefId !== 'string' ||
    !obj.briefId.trim() ||
    typeof obj.version !== 'string' ||
    !obj.version.trim() ||
    typeof obj.title !== 'string' ||
    !obj.title.trim() ||
    !obj.brief ||
    typeof obj.brief !== 'object'
  ) {
    throw new Error(
      'Invalid standardized brief schema. Expected collabforgeai-standardized-brief-v1 with briefId, version, title, and brief fields.'
    );
  }
  const briefObj = obj.brief as BusinessBrief;
  if (
    typeof briefObj.primaryBrand !== 'string' ||
    typeof briefObj.businessObjective !== 'string'
  ) {
    throw new Error('Standardized brief payload is missing primaryBrand or businessObjective.');
  }
  return {
    schemaVersion: 'collabforgeai-standardized-brief-v1',
    briefId: obj.briefId.trim(),
    version: obj.version.trim(),
    title: obj.title.trim(),
    notes: typeof obj.notes === 'string' && obj.notes.trim() ? obj.notes.trim() : undefined,
    updatedAt:
      typeof obj.updatedAt === 'string' && obj.updatedAt
        ? obj.updatedAt
        : new Date().toISOString(),
    brief: { ...briefObj },
  };
}

export function computeDescriptiveStats(values: number[]): {
  n: number;
  mean: number | null;
  min: number | null;
  max: number | null;
  range: number | null;
  stdDevSample: number | null;
} {
  const n = values.length;
  if (n === 0) {
    return { n: 0, mean: null, min: null, max: null, range: null, stdDevSample: null };
  }
  const sum = values.reduce((a, b) => a + b, 0);
  const mean = sum / n;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min;
  if (n < 2) {
    return { n, mean, min, max, range, stdDevSample: null };
  }
  const variance =
    values.reduce((acc, v) => acc + Math.pow(v - mean, 2), 0) / (n - 1);
  return {
    n,
    mean,
    min,
    max,
    range,
    stdDevSample: Math.sqrt(variance),
  };
}

export function detectExperimentComparisonMismatches(
  runs: ExperimentRun[]
): string[] {
  const activeRuns = runs.filter((r) => r.status !== 'failed');
  if (activeRuns.length < 2) return [];

  const warnings: string[] = [];
  const models = new Set(activeRuns.map((r) => r.modelIdentifier).filter(Boolean));
  const prompts = new Set(activeRuns.map((r) => r.promptVersion).filter(Boolean));
  const rubrics = new Set(
    activeRuns.map((r) => r.rubricVersion || 'v1.0.0').filter(Boolean)
  );
  const groundings = new Set(
    activeRuns.map((r) => (r.groundedResearchEnabled ? 'on' : 'off'))
  );
  const scopes = new Set(
    activeRuns.map((r) => r.experimentScope || 'full-platform')
  );
  const counts = new Set(activeRuns.map((r) => String(r.ideaCountRequested)));
  const briefs = new Set(
    activeRuns.map(
      (r) =>
        `${r.briefId || 'custom-brief'}:${r.briefVersion || 'unversioned'}:${r.briefSnapshot.primaryBrand}`
    )
  );

  if (briefs.size > 1) {
    warnings.push(
      `Brief mismatch detected across runs (${briefs.size} distinct brief versions/brands).`
    );
  }
  if (models.size > 1) {
    warnings.push(
      `Model mismatch across runs: ${Array.from(models).join(', ')}.`
    );
  }
  if (prompts.size > 1) {
    warnings.push(
      `Prompt version mismatch across runs: ${Array.from(prompts).join(', ')}.`
    );
  }
  if (rubrics.size > 1) {
    warnings.push(
      `Rubric version mismatch across runs: ${Array.from(rubrics).join(', ')}.`
    );
  }
  if (groundings.size > 1) {
    warnings.push(
      'Mixed Google Search grounding settings (both Grounding On and Off runs included).'
    );
  }
  if (scopes.size > 1) {
    warnings.push(
      'Mixed experiment scopes (Full Platform vs. Prompt-Only Pilot runs combined).'
    );
  }
  if (counts.size > 1) {
    warnings.push(
      `Idea count per run differs (${Array.from(counts).join(' vs. ')} concepts).`
    );
  }

  return warnings;
}

export interface RepeatGroupSummary {
  repeatGroupId: string;
  technique: ExperimentRun['technique'];
  modelIdentifier: string;
  promptVersion: string;
  briefId: string;
  briefVersion: string;
  totalPlanned: number;
  recordedCount: number;
  completedCount: number;
  failedCount: number;
  totalConcepts: number;
  aiScoreMean: number | null;
  aiScoreRange: string | null;
  aiScoreStdDev: number | null;
  humanScoreMean: number | null;
  humanScoreRange: string | null;
  humanScoreStdDev: number | null;
  runs: ExperimentRun[];
}

export function groupRepeatedExperimentRuns(
  runs: ExperimentRun[]
): RepeatGroupSummary[] {
  const byGroup = new Map<string, ExperimentRun[]>();
  for (const run of runs) {
    if (!run.repeatGroupId) continue;
    const list = byGroup.get(run.repeatGroupId) || [];
    list.push(run);
    byGroup.set(run.repeatGroupId, list);
  }

  const summaries: RepeatGroupSummary[] = [];
  for (const [repeatGroupId, groupRuns] of byGroup.entries()) {
    const sorted = [...groupRuns].sort(
      (a, b) => (a.repeatIndex || 0) - (b.repeatIndex || 0)
    );
    const first = sorted[0];
    const completed = sorted.filter((r) => r.status !== 'failed');
    const failed = sorted.filter((r) => r.status === 'failed');

    const aiRunAverages: number[] = [];
    const humanConceptMeans: number[] = [];

    for (const run of completed) {
      const runAiScores: number[] = [];
      for (const c of run.concepts) {
        const aiEval = run.aiEvaluations?.[c.id];
        if (aiEval) {
          const calc = calculateEvaluationScores(aiEval.criteria);
          const s = calc.overallScore ?? calc.provisionalWeightedIndex;
          if (s !== null) runAiScores.push(s);
        }
        const hList = run.humanEvaluations[c.id] || [];
        for (const he of hList) {
          const vals = he.academicRatings
            ? Object.values(he.academicRatings).filter(
                (v): v is 0 | 1 | 2 | 3 | 4 => v !== null
              )
            : [];
          if (vals.length > 0) {
            humanConceptMeans.push(vals.reduce<number>((x, y) => x + y, 0) / vals.length);
          }
        }
      }
      if (runAiScores.length > 0) {
        aiRunAverages.push(
          runAiScores.reduce((x, y) => x + y, 0) / runAiScores.length
        );
      }
    }

    const aiStats = computeDescriptiveStats(aiRunAverages);
    const humanStats = computeDescriptiveStats(humanConceptMeans);

    summaries.push({
      repeatGroupId,
      technique: first.technique,
      modelIdentifier: first.modelIdentifier,
      promptVersion: first.promptVersion,
      briefId: first.briefId || 'custom-brief',
      briefVersion: first.briefVersion || 'v0',
      totalPlanned: first.repeatTotal || sorted.length,
      recordedCount: sorted.length,
      completedCount: completed.length,
      failedCount: failed.length,
      totalConcepts: completed.reduce((acc, r) => acc + r.concepts.length, 0),
      aiScoreMean: aiStats.mean,
      aiScoreRange:
        aiStats.min !== null && aiStats.max !== null
          ? `${aiStats.min.toFixed(1)} to ${aiStats.max.toFixed(1)}`
          : null,
      aiScoreStdDev: aiStats.stdDevSample,
      humanScoreMean: humanStats.mean,
      humanScoreRange:
        humanStats.min !== null && humanStats.max !== null
          ? `${humanStats.min.toFixed(2)} to ${humanStats.max.toFixed(2)}`
          : null,
      humanScoreStdDev: humanStats.stdDevSample,
      runs: sorted,
    });
  }

  return summaries;
}

function seededShuffle<T>(items: T[], seed?: string): T[] {
  const copy = [...items];
  if (!seed) {
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }
  let state = 0;
  for (let i = 0; i < seed.length; i++) {
    state = (state * 31 + seed.charCodeAt(i)) >>> 0;
  }
  const nextRand = () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 0x100000000;
  };
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(nextRand() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function stripConceptForBlindPack(
  c: CollaborationConcept,
  anonId: string
): AnonymizedConceptItem {
  return {
    anonId,
    conceptName: c.conceptName,
    partnerBrand: c.partnerBrand,
    collaborationType: c.collaborationType,
    description: c.description,
    businessObjectiveAddressed: c.businessObjectiveAddressed,
    consumerProblemOrOpportunity: c.consumerProblemOrOpportunity,
    primaryBrandContribution: c.primaryBrandContribution,
    partnerBrandContribution: c.partnerBrandContribution,
    ...(c.targetAudience ? { targetAudience: c.targetAudience } : {}),
    potentialStrategicValue: c.potentialStrategicValue,
    preliminaryRisksAndAssumptions: [...c.preliminaryRisksAndAssumptions],
  };
}

export function createAnonymizedRatingPack(params: {
  runs: ExperimentRun[];
  packTitle?: string;
  evaluatorInstructions?: string;
  shuffleSeed?: string;
  packId?: string;
}): {
  pack: AnonymizedRatingPack;
  mapping: OrganizerConditionMapping;
} {
  const validEntries: Array<{
    run: ExperimentRun;
    concept: CollaborationConcept;
  }> = [];

  for (const run of params.runs) {
    if (run.status === 'failed') continue;
    for (const concept of run.concepts) {
      validEntries.push({ run, concept });
    }
  }

  if (validEntries.length === 0) {
    throw new Error(
      'Select at least one completed run containing concepts before exporting an Anonymized Rating Pack.'
    );
  }

  const shuffled = seededShuffle(validEntries, params.shuffleSeed);
  const packId =
    params.packId?.trim() ||
    `pack-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const now = new Date().toISOString();
  const leadRun = validEntries[0].run;

  const anonymizedConcepts: AnonymizedConceptItem[] = [];
  const mappingRecords: OrganizerConceptConditionRecord[] = [];

  shuffled.forEach(({ run, concept }, index) => {
    const anonId = `ANON-${index + 1}`;
    anonymizedConcepts.push(stripConceptForBlindPack(concept, anonId));
    mappingRecords.push({
      anonId,
      runId: run.id,
      originalConceptId: concept.id,
      ideationMode: run.ideationMode || inferConceptIdeationMode(concept),
      technique: run.technique,
      sourceOrigin: concept.sourceOrigin,
      modelIdentifier: run.modelIdentifier,
      promptVersion: run.promptVersion,
      rubricVersion: run.rubricVersion,
      groundedResearchEnabled: run.groundedResearchEnabled,
      experimentScope: run.experimentScope || 'full-platform',
      ...(run.repeatGroupId ? { repeatGroupId: run.repeatGroupId } : {}),
      ...(run.briefId ? { briefId: run.briefId } : {}),
      ...(run.briefVersion ? { briefVersion: run.briefVersion } : {}),
    });
  });

  const pack: AnonymizedRatingPack = {
    schemaVersion: 'collabforgeai-anonymized-rating-pack-v1',
    packId,
    createdAt: now,
    packTitle:
      params.packTitle?.trim() ||
      `${leadRun.briefSnapshot.primaryBrand || 'Brand'} Blind Comparison Pack (${anonymizedConcepts.length} concepts)`,
    evaluatorInstructions:
      params.evaluatorInstructions?.trim() ||
      'Score each anonymized concept strictly against the Business Brief on the 4-criterion academic rubric (0-4 or N/A). Do not attempt to guess which ideation method generated each concept.',
    briefId: leadRun.briefId,
    briefVersion: leadRun.briefVersion,
    briefSnapshot: { ...leadRun.briefSnapshot },
    academicRubricVersion: 'academic-4c-v1',
    concepts: anonymizedConcepts,
  };

  const mapping: OrganizerConditionMapping = {
    schemaVersion: 'collabforgeai-organizer-mapping-v1',
    packId,
    createdAt: now,
    records: mappingRecords,
  };

  return { pack, mapping };
}

export function validateRatingPackJson(rawText: string): AnonymizedRatingPack {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error('Anonymized Rating Pack file is not valid JSON.');
  }
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Anonymized Rating Pack JSON must be an object.');
  }
  const obj = parsed as Record<string, unknown>;
  if (
    obj.schemaVersion !== 'collabforgeai-anonymized-rating-pack-v1' ||
    typeof obj.packId !== 'string' ||
    !obj.packId.trim() ||
    !Array.isArray(obj.concepts) ||
    obj.concepts.length === 0 ||
    !obj.briefSnapshot ||
    typeof obj.briefSnapshot !== 'object'
  ) {
    throw new Error(
      'Invalid Rating Pack schema. Expected collabforgeai-anonymized-rating-pack-v1 with packId, briefSnapshot, and concepts.'
    );
  }
  return obj as unknown as AnonymizedRatingPack;
}

export function validateOrganizerMappingJson(
  rawText: string
): OrganizerConditionMapping {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error('Organizer Mapping file is not valid JSON.');
  }
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Organizer Mapping JSON must be an object.');
  }
  const obj = parsed as Record<string, unknown>;
  if (
    obj.schemaVersion !== 'collabforgeai-organizer-mapping-v1' ||
    typeof obj.packId !== 'string' ||
    !Array.isArray(obj.records)
  ) {
    throw new Error(
      'Invalid Organizer Mapping schema. Expected collabforgeai-organizer-mapping-v1 with packId and records.'
    );
  }
  return obj as unknown as OrganizerConditionMapping;
}

export function validateCompletedRatingsJson(
  rawText: string
): CompletedAnonymizedRatingsExport {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error('Completed Ratings file is not valid JSON.');
  }
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Completed Ratings JSON must be an object.');
  }
  const obj = parsed as Record<string, unknown>;
  if (
    obj.schemaVersion !== 'collabforgeai-completed-anonymized-ratings-v1' ||
    typeof obj.packId !== 'string' ||
    !obj.packId.trim() ||
    typeof obj.evaluatorAlias !== 'string' ||
    !Array.isArray(obj.ratings)
  ) {
    throw new Error(
      'Invalid Completed Ratings schema. Expected collabforgeai-completed-anonymized-ratings-v1 with packId, evaluatorAlias, and ratings.'
    );
  }
  return obj as unknown as CompletedAnonymizedRatingsExport;
}

export function mergeAnonymizedRatings(params: {
  pack: AnonymizedRatingPack;
  mapping?: OrganizerConditionMapping | null;
  completedExports: CompletedAnonymizedRatingsExport[];
  revealConditions?: boolean;
}): MergedRatingPackAnalysis {
  const { pack, mapping, completedExports, revealConditions = false } = params;

  if (mapping && mapping.packId !== pack.packId) {
    throw new Error(
      `Organizer mapping packId (${mapping.packId}) does not match Rating Pack (${pack.packId}).`
    );
  }

  const validAnonIds = new Set(pack.concepts.map((c) => c.anonId));
  const mappingByAnon = new Map<string, OrganizerConceptConditionRecord>();
  if (mapping && revealConditions) {
    for (const rec of mapping.records) {
      mappingByAnon.set(rec.anonId, rec);
    }
  }

  const seenSubmissionKeys = new Set<string>();
  const uniqueEvaluators = new Set<string>();
  let duplicatesSkipped = 0;
  let totalSubmissions = 0;

  const ratingsByAnon = new Map<
    string,
    Array<{ evaluatorAlias: string; entry: CompletedAnonymizedRatingsExport['ratings'][number] }>
  >();

  for (const exp of completedExports) {
    if (exp.packId !== pack.packId) {
      throw new Error(
        `Completed ratings file from "${exp.evaluatorAlias}" belongs to pack "${exp.packId}", expected "${pack.packId}".`
      );
    }
    const cleanAlias = exp.evaluatorAlias.trim() || 'Reviewer';
    for (const entry of exp.ratings) {
      if (!validAnonIds.has(entry.anonId)) {
        throw new Error(
          `Rating from "${cleanAlias}" references unknown concept ID "${entry.anonId}".`
        );
      }
      const dedupKey = entry.submissionId
        ? `id::${entry.submissionId}`
        : `alias::${cleanAlias.toLowerCase()}::${entry.anonId}`;
      if (seenSubmissionKeys.has(dedupKey)) {
        duplicatesSkipped += 1;
        continue;
      }
      seenSubmissionKeys.add(dedupKey);
      uniqueEvaluators.add(cleanAlias);
      totalSubmissions += 1;
      const list = ratingsByAnon.get(entry.anonId) || [];
      list.push({ evaluatorAlias: cleanAlias, entry });
      ratingsByAnon.set(entry.anonId, list);
    }
  }

  const perConcept: ConceptDispersionStats[] = pack.concepts.map((concept) => {
    const entries = ratingsByAnon.get(concept.anonId) || [];
    const entryMeans: number[] = [];
    const byCrit: Record<AcademicHumanCriterionId, number[]> = {
      originality: [],
      practicality: [],
      integrativeDepth: [],
      briefRelevance: [],
    };

    for (const { entry } of entries) {
      const vals: number[] = [];
      for (const crit of HUMAN_ACADEMIC_EVALUATION_RUBRIC) {
        const v = entry.academicRatings[crit.id];
        if (v !== null && v !== undefined) {
          byCrit[crit.id].push(v);
          vals.push(v);
        }
      }
      if (vals.length > 0) {
        entryMeans.push(vals.reduce((a, b) => a + b, 0) / vals.length);
      }
    }

    const overallStats = computeDescriptiveStats(entryMeans);
    const criterionMeans: Record<AcademicHumanCriterionId, number | null> = {
      originality: computeDescriptiveStats(byCrit.originality).mean,
      practicality: computeDescriptiveStats(byCrit.practicality).mean,
      integrativeDepth: computeDescriptiveStats(byCrit.integrativeDepth).mean,
      briefRelevance: computeDescriptiveStats(byCrit.briefRelevance).mean,
    };

    return {
      anonId: concept.anonId,
      conceptName: concept.conceptName,
      partnerBrand: concept.partnerBrand,
      n: overallStats.n,
      meanOverall: overallStats.mean,
      minOverall: overallStats.min,
      maxOverall: overallStats.max,
      rangeOverall: overallStats.range,
      stdDevOverall: overallStats.stdDevSample,
      criterionMeans,
      conditionRecord: mappingByAnon.get(concept.anonId),
    };
  });

  const perCondition: ConditionDispersionStats[] = [];
  let conditionDifferenceRange: number | null = null;

  if (mapping && revealConditions) {
    const condMap = new Map<
      string,
      {
        record: OrganizerConceptConditionRecord;
        conceptIds: Set<string>;
        ratingMeans: number[];
      }
    >();

    for (const conceptStat of perConcept) {
      const rec = mappingByAnon.get(conceptStat.anonId);
      if (!rec) continue;
      const condKey = `${rec.ideationMode}::${rec.technique}`;
      const bucket = condMap.get(condKey) || {
        record: rec,
        conceptIds: new Set<string>(),
        ratingMeans: [],
      };
      bucket.conceptIds.add(conceptStat.anonId);

      const rawEntries = ratingsByAnon.get(conceptStat.anonId) || [];
      for (const { entry } of rawEntries) {
        const vals = Object.values(entry.academicRatings).filter(
          (v): v is 0 | 1 | 2 | 3 | 4 => v !== null && v !== undefined
        );
        if (vals.length > 0) {
          bucket.ratingMeans.push(vals.reduce<number>((a, b) => a + b, 0) / vals.length);
        }
      }
      condMap.set(condKey, bucket);
    }

    for (const [conditionKey, bucket] of condMap.entries()) {
      const stats = computeDescriptiveStats(bucket.ratingMeans);
      const techLabel =
        TECHNIQUE_METADATA[bucket.record.technique]?.shortLabel ||
        bucket.record.technique;
      perCondition.push({
        conditionKey,
        conditionLabel: `${bucket.record.ideationMode} / ${techLabel}`,
        ideationMode: bucket.record.ideationMode,
        technique: bucket.record.technique,
        conceptCount: bucket.conceptIds.size,
        ratingCount: stats.n,
        meanOverall: stats.mean,
        minOverall: stats.min,
        maxOverall: stats.max,
        rangeOverall: stats.range,
        stdDevOverall: stats.stdDevSample,
      });
    }

    const condMeans = perCondition
      .map((c) => c.meanOverall)
      .filter((v): v is number => v !== null);
    if (condMeans.length >= 2) {
      conditionDifferenceRange = Math.max(...condMeans) - Math.min(...condMeans);
    }
  }

  return {
    packId: pack.packId,
    packTitle: pack.packTitle,
    totalSubmissions,
    uniqueEvaluators: Array.from(uniqueEvaluators),
    duplicatesSkipped,
    perConcept,
    perCondition,
    conditionDifferenceRange,
    dispersionNote: DISPERSION_DISCIPLINE_NOTE,
    inferenceCaveat: BLIND_INFERENCE_CAVEAT,
  };
}

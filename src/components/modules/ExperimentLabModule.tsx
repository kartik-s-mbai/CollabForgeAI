import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Clock,
  Download,
  Eye,
  EyeOff,
  FileJson,
  FlaskConical,
  Play,
  Plus,
  Sparkles,
  Upload,
} from 'lucide-react';
import { estimateWorkflowApiCalls } from '../../core/apiUsage';
import {
  countContributionsByActor,
  inferConceptIdeationMode,
  normalizeConceptProvenance,
} from '../../core/conceptLifecycle';
import {
  detectExperimentComparisonMismatches,
  DISPERSION_DISCIPLINE_NOTE,
  groupRepeatedExperimentRuns,
} from '../../core/experimentPacks';
import {
  getActivePreferredPartner,
  getEffectivePartnerMode,
} from '../../core/partnerPreference';
import {
  HUMAN_ACADEMIC_EVALUATION_RUBRIC,
  IDEATION_MODE_METADATA,
  RUBRIC_VERSION,
  TECHNIQUE_METADATA,
} from '../../core/rubric';
import { calculateEvaluationScores, roundDisplayScore } from '../../core/scoring';
import type {
  AcademicHumanCriterionId,
  BrandIntelligenceProfile,
  BusinessBrief,
  CollaborationConcept,
  ConceptEvaluation,
  CreativityTechniqueId,
  ExperimentRun,
  ExperimentScope,
  HumanAcademicRatings,
  HumanBlindEvaluation,
  IdeationMode,
  SessionState,
  StandardizedExperimentalBrief,
  SubcriterionRating,
} from '../../core/types';
import { PROTOTYPE_EXPERIMENT_TAG } from '../../core/version';
import {
  apiEvaluateConcept,
  apiGenerateCollaborations,
  ApiClientError,
} from '../../services/apiClient';
import {
  buildHumanRatingsBundle,
  downloadTextFile,
  exportExperimentsToCsv,
  mergeImportedHumanRatings,
} from '../../utils/storage';
import { AiLoadingPanel, ApiEstimateNotice, ErrorBanner } from '../ErrorBanner';
import {
  AutoGrowTextarea,
  BriefContextStrip,
  ContextualHint,
  WorkflowFooterNav,
  WorkflowStageHeader,
} from '../WorkflowChrome';
import { ExperimentBlindPacksPanel } from './ExperimentBlindPacksPanel';
import { StandardizedBriefManager } from './StandardizedBriefManager';

interface ExperimentLabModuleProps {
  brief: BusinessBrief;
  brandProfile: BrandIntelligenceProfile | null;
  experimentRuns: ExperimentRun[];
  workspaceConcepts?: CollaborationConcept[];
  workspaceEvaluations?: Record<string, ConceptEvaluation>;
  activeStandardizedBrief?: SessionState['activeStandardizedBrief'];
  onApplyStandardizedBrief?: (stdBrief: StandardizedExperimentalBrief) => void;
  onClearStandardizedBrief?: () => void;
  onAddExperimentRun: (run: ExperimentRun) => void;
  onUpdateExperimentRun: (run: ExperimentRun) => void;
  onReplaceExperimentRuns: (runs: ExperimentRun[]) => void;
  onGoToIdeation?: () => void;
  onGoToReport?: () => void;
  onLoadDemoSession?: () => void;
}

const EXPERIMENT_CONDITIONS: CreativityTechniqueId[] = [
  'baseline-direct',
  'forced-association',
  'conceptual-blending',
  'analogical-thinking',
  'assumption-reversal',
  'adaptive-combined',
  'collaborative-co-creation',
  'human-supplied',
];

const IDEATION_MODES: IdeationMode[] = ['ai-led', 'human-led', 'collaborative'];

const DEFAULT_ACADEMIC_RATINGS: HumanAcademicRatings = {
  originality: 2,
  practicality: 2,
  integrativeDepth: 2,
  briefRelevance: 2,
};

function extractBlindScore0to4(he: HumanBlindEvaluation): number | null {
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
  if (vals.length === 0) return null;
  return vals.reduce<number>((a, b) => a + b, 0) / vals.length;
}

export function ExperimentLabModule({
  brief,
  brandProfile,
  experimentRuns,
  workspaceConcepts = [],
  workspaceEvaluations = {},
  activeStandardizedBrief,
  onApplyStandardizedBrief,
  onClearStandardizedBrief,
  onAddExperimentRun,
  onUpdateExperimentRun,
  onReplaceExperimentRuns,
  onGoToIdeation,
  onGoToReport,
  onLoadDemoSession,
}: ExperimentLabModuleProps) {
  const [labTab, setLabTab] = useState<'runner' | 'comparisons' | 'runs' | 'packs'>('runner');
  const [runnerTab, setRunnerTab] = useState<'ai-condition' | 'workspace-benchmark'>(
    'ai-condition'
  );
  const [selectedTechnique, setSelectedTechnique] =
    useState<CreativityTechniqueId>('baseline-direct');
  const [experimentScope, setExperimentScope] =
    useState<ExperimentScope>('full-platform');
  const [comparableConditionNotes, setComparableConditionNotes] = useState('');
  const [groundedResearchEnabled, setGroundedResearchEnabled] = useState(true);
  const [ideaCount, setIdeaCount] = useState<3 | 6>(3);
  const [repeatCount, setRepeatCount] = useState<1 | 3 | 5>(1);
  const [confirmRepeatOpen, setConfirmRepeatOpen] = useState(false);
  const [repeatProgress, setRepeatProgress] = useState<{
    current: number;
    total: number;
  } | null>(null);
  const [prototypeVersionTag, setPrototypeVersionTag] = useState(
    PROTOTYPE_EXPERIMENT_TAG
  );
  const [loadingMode, setLoadingMode] = useState<'run' | string | null>(null);
  const [error, setError] = useState<ApiClientError | Error | string | null>(null);
  const [importFeedback, setImportFeedback] = useState<string | null>(null);

  const importInputRef = useRef<HTMLInputElement | null>(null);
  const [importTargetRunId, setImportTargetRunId] = useState<string | null>(null);

  // Workspace concept selection for controlled Human-Led / Collaborative / AI-Led runs
  const [selectedWorkspaceIds, setSelectedWorkspaceIds] = useState<string[]>([]);
  const [benchmarkModeFilter, setBenchmarkModeFilter] = useState<IdeationMode>('human-led');

  // Blind human evaluation controls (4 distinct Academic Comparative Criteria)
  const [blindReviewMode, setBlindReviewMode] = useState(true);
  const [activeEvalTarget, setActiveEvalTarget] = useState<{
    runId: string;
    conceptId: string;
  } | null>(null);
  const [evaluatorAlias, setEvaluatorAlias] = useState('Researcher-1');
  const [academicRatings, setAcademicRatings] = useState<HumanAcademicRatings>({
    ...DEFAULT_ACADEMIC_RATINGS,
  });
  const [academicJustifications, setAcademicJustifications] = useState<
    Partial<Record<AcademicHumanCriterionId, string>>
  >({});
  const [humanFeedback, setHumanFeedback] = useState('');
  const [humanOutcome, setHumanOutcome] =
    useState<HumanBlindEvaluation['outcomeAssessment']>('mixed');

  const activeWorkspaceConcepts = useMemo(
    () => workspaceConcepts.filter((c) => !c.rejected),
    [workspaceConcepts]
  );

  const matchingWorkspaceConcepts = useMemo(
    () =>
      activeWorkspaceConcepts.filter(
        (c) => inferConceptIdeationMode(c) === benchmarkModeFilter
      ),
    [activeWorkspaceConcepts, benchmarkModeFilter]
  );

  const executeExperimentSequence = async (totalRuns: number) => {
    setError(null);
    setConfirmRepeatOpen(false);
    setLoadingMode('run');
    const repeatGroupId =
      totalRuns > 1
        ? `rep-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
        : undefined;
    let successCount = 0;
    let lastError: Error | string | null = null;

    try {
      for (let i = 1; i <= totalRuns; i++) {
        setRepeatProgress(totalRuns > 1 ? { current: i, total: totalRuns } : null);
        const startedAt = Date.now();
        try {
          const activePartner = getActivePreferredPartner(brief);
          const effectivePartnerMode = getEffectivePartnerMode(
            brief,
            undefined,
            activePartner
          );
          const res = await apiGenerateCollaborations({
            brief,
            brandProfile,
            techniques: [selectedTechnique],
            suggestedPartner: activePartner || undefined,
            partnerPreferenceMode:
              effectivePartnerMode === 'autonomous'
                ? undefined
                : effectivePartnerMode,
            count: ideaCount,
            groundedResearch: groundedResearchEnabled,
            dedupKey: `experiment-${selectedTechnique}-${repeatGroupId || Date.now()}-${i}`,
          });

          const newRun: ExperimentRun = {
            id: `exp-${Date.now()}-${i}`,
            createdAt: new Date().toISOString(),
            status: 'success',
            durationMs: Date.now() - startedAt,
            experimentScope,
            comparableConditionNotes: comparableConditionNotes.trim() || undefined,
            ideationMode: 'ai-led',
            technique: selectedTechnique,
            modelIdentifier: res.modelUsed,
            promptVersion: res.promptVersion,
            rubricVersion: RUBRIC_VERSION,
            briefId: activeStandardizedBrief?.briefId,
            briefVersion: activeStandardizedBrief?.version,
            repeatGroupId,
            repeatIndex: totalRuns > 1 ? i : undefined,
            repeatTotal: totalRuns > 1 ? totalRuns : undefined,
            rawOutputSnapshot: JSON.stringify(res.concepts, null, 2),
            groundedResearchEnabled,
            ideaCountRequested: ideaCount,
            briefSnapshot: { ...brief },
            concepts: res.concepts.map(normalizeConceptProvenance),
            aiEvaluations: {},
            humanEvaluations: {},
            notes: '',
            usabilityFeedback: '',
            proposedImprovements: '',
            prototypeVersion: prototypeVersionTag,
          };

          onAddExperimentRun(newRun);
          successCount += 1;
        } catch (err) {
          const errMsg = err instanceof Error ? err.message : String(err);
          lastError = err instanceof Error ? err : String(err);
          const failedRun: ExperimentRun = {
            id: `exp-${Date.now()}-${i}`,
            createdAt: new Date().toISOString(),
            status: 'failed',
            errorMessage: errMsg,
            durationMs: Date.now() - startedAt,
            experimentScope,
            comparableConditionNotes: comparableConditionNotes.trim() || undefined,
            ideationMode: 'ai-led',
            technique: selectedTechnique,
            modelIdentifier: 'failed-before-completion',
            promptVersion: 'N/A',
            rubricVersion: RUBRIC_VERSION,
            briefId: activeStandardizedBrief?.briefId,
            briefVersion: activeStandardizedBrief?.version,
            repeatGroupId,
            repeatIndex: totalRuns > 1 ? i : undefined,
            repeatTotal: totalRuns > 1 ? totalRuns : undefined,
            groundedResearchEnabled,
            ideaCountRequested: ideaCount,
            briefSnapshot: { ...brief },
            concepts: [],
            aiEvaluations: {},
            humanEvaluations: {},
            notes: '',
            usabilityFeedback: '',
            proposedImprovements: '',
            prototypeVersion: prototypeVersionTag,
          };
          onAddExperimentRun(failedRun);
        }
      }

      if (lastError) {
        setError(lastError);
      }
      if (successCount > 0) {
        setLabTab('runs');
      }
    } finally {
      setRepeatProgress(null);
      setLoadingMode(null);
    }
  };

  const handleRunExperiment = async () => {
    setError(null);
    if (!brief.primaryBrand.trim() || !brief.businessObjective.trim()) {
      setError(
        'Complete Primary Brand and Business Objective in Discover (or load the Sample Brief) before running a controlled experiment.'
      );
      return;
    }

    if (
      selectedTechnique === 'human-supplied' ||
      selectedTechnique === 'collaborative-co-creation'
    ) {
      setRunnerTab('workspace-benchmark');
      setBenchmarkModeFilter(
        selectedTechnique === 'human-supplied' ? 'human-led' : 'collaborative'
      );
      return;
    }

    if (repeatCount > 1) {
      setConfirmRepeatOpen(true);
      return;
    }

    await executeExperimentSequence(1);
  };

  const handleRecordWorkspaceRun = () => {
    setError(null);
    const chosen = matchingWorkspaceConcepts.filter((c) =>
      selectedWorkspaceIds.includes(c.id)
    );
    if (chosen.length === 0) {
      setError(
        `Select at least one ${IDEATION_MODE_METADATA[benchmarkModeFilter].shortLabel} concept from your workspace portfolio (or create one in Ideate first).`
      );
      return;
    }

    const carriedEvals: Record<string, ConceptEvaluation> = {};
    for (const c of chosen) {
      if (workspaceEvaluations[c.id]) {
        carriedEvals[c.id] = workspaceEvaluations[c.id];
      }
    }

    const technique: CreativityTechniqueId =
      benchmarkModeFilter === 'human-led'
        ? 'human-supplied'
        : benchmarkModeFilter === 'collaborative'
          ? 'collaborative-co-creation'
          : chosen[0]?.techniqueUsed || 'adaptive-combined';

    const firstEvalModel = Object.values(carriedEvals)[0]?.modelUsed;

    const newRun: ExperimentRun = {
      id: `exp-${Date.now()}`,
      createdAt: new Date().toISOString(),
      status: 'success',
      experimentScope,
      comparableConditionNotes: comparableConditionNotes.trim() || undefined,
      ideationMode: benchmarkModeFilter,
      technique,
      modelIdentifier:
        benchmarkModeFilter === 'human-led'
          ? 'human-strategist'
          : firstEvalModel || 'workspace-collaborative',
      promptVersion:
        benchmarkModeFilter === 'human-led' ? 'human-authored' : 'collab-v2.0',
      rubricVersion: RUBRIC_VERSION,
      briefId: activeStandardizedBrief?.briefId,
      briefVersion: activeStandardizedBrief?.version,
      groundedResearchEnabled: chosen.some((c) => c.sources.length > 0),
      ideaCountRequested: chosen.length,
      briefSnapshot: { ...brief },
      concepts: chosen.map(normalizeConceptProvenance),
      aiEvaluations: carriedEvals,
      humanEvaluations: {},
      notes: '',
      usabilityFeedback: '',
      proposedImprovements: '',
      prototypeVersion: prototypeVersionTag,
    };

    onAddExperimentRun(newRun);
    setSelectedWorkspaceIds([]);
    setLabTab('runs');
  };

  const handleRunAiEvalForExperiment = async (
    run: ExperimentRun,
    concept: CollaborationConcept
  ) => {
    setError(null);
    setLoadingMode(concept.id);
    try {
      const res = await apiEvaluateConcept({
        brief: run.briefSnapshot,
        brandProfile,
        concept,
      });
      onUpdateExperimentRun({
        ...run,
        aiEvaluations: {
          ...(run.aiEvaluations || {}),
          [concept.id]: res.evaluation,
        },
      });
    } catch (err) {
      setError(err instanceof Error ? err : String(err));
    } finally {
      setLoadingMode(null);
    }
  };

  const handleSubmitHumanEval = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeEvalTarget) return;
    const run = experimentRuns.find((r) => r.id === activeEvalTarget.runId);
    if (!run) return;

    const cleanedJustifications: Partial<Record<AcademicHumanCriterionId, string>> = {};
    for (const item of HUMAN_ACADEMIC_EVALUATION_RUBRIC) {
      const text = academicJustifications[item.id]?.trim();
      if (text) cleanedJustifications[item.id] = text;
    }

    const entry: HumanBlindEvaluation = {
      id: `he-${Date.now()}`,
      evaluatorAlias: evaluatorAlias.trim() || 'Evaluator',
      evaluatedAt: new Date().toISOString(),
      blindToTechnique: blindReviewMode,
      techniqueRevealedAtEvaluation: !blindReviewMode,
      criterionRatings: {
        brandCompatibility: null,
        originality: null,
        consumerAppeal: null,
        feasibility: null,
        commercialPotential: null,
        geoPotential: null,
      },
      academicRatings: { ...academicRatings },
      academicJustifications:
        Object.keys(cleanedJustifications).length > 0
          ? cleanedJustifications
          : undefined,
      writtenFeedback: humanFeedback.trim(),
      outcomeAssessment: humanOutcome,
    };

    const existing = run.humanEvaluations[activeEvalTarget.conceptId] || [];
    onUpdateExperimentRun({
      ...run,
      humanEvaluations: {
        ...run.humanEvaluations,
        [activeEvalTarget.conceptId]: [...existing, entry],
      },
    });

    setHumanFeedback('');
    setAcademicJustifications({});
    setAcademicRatings({ ...DEFAULT_ACADEMIC_RATINGS });
    setActiveEvalTarget(null);
  };

  const handleTriggerImportRatings = (runId: string) => {
    setError(null);
    setImportFeedback(null);
    setImportTargetRunId(runId);
    importInputRef.current?.click();
  };

  const handleImportRatingsFile = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !importTargetRunId) return;
    const targetRun = experimentRuns.find((r) => r.id === importTargetRunId);
    if (!targetRun) return;

    try {
      const rawText = await file.text();
      const { updatedRun, importedCount } = mergeImportedHumanRatings(
        targetRun,
        rawText
      );
      onReplaceExperimentRuns(
        experimentRuns.map((r) => (r.id === updatedRun.id ? updatedRun : r))
      );
      setImportFeedback(
        importedCount > 0
          ? `Merged ${importedCount} new blind human rating(s) into run ${targetRun.id}.`
          : 'No new blind ratings found in file (duplicate IDs were skipped cleanly).'
      );
    } catch (err) {
      setError(err instanceof Error ? err : String(err));
    } finally {
      setImportTargetRunId(null);
    }
  };

  const ideationModeComparison = useMemo(() => {
    return IDEATION_MODES.map((mode) => {
      const matchingConcepts: Array<{
        run: ExperimentRun;
        concept: CollaborationConcept;
      }> = [];
      const matchingRunIds = new Set<string>();

      for (const run of experimentRuns) {
        if (run.status === 'failed') continue;
        for (const c of run.concepts) {
          const conceptMode = run.ideationMode || inferConceptIdeationMode(c);
          if (conceptMode === mode) {
            matchingConcepts.push({ run, concept: c });
            matchingRunIds.add(run.id);
          }
        }
      }

      const humanScores: number[] = [];
      const aiScores: number[] = [];
      let totalHumanContribs = 0;
      let totalAiContribs = 0;

      for (const { run, concept } of matchingConcepts) {
        const contribs = countContributionsByActor(concept);
        totalHumanContribs += contribs.human;
        totalAiContribs += contribs.ai;

        const heList = run.humanEvaluations[concept.id] || [];
        for (const he of heList) {
          const avg = extractBlindScore0to4(he);
          if (avg !== null) humanScores.push(avg);
        }

        const aiEval = run.aiEvaluations?.[concept.id];
        if (aiEval) {
          const sum = calculateEvaluationScores(aiEval.criteria);
          if (sum.overallScore !== null) aiScores.push(sum.overallScore);
        }
      }

      return {
        mode,
        label: IDEATION_MODE_METADATA[mode].label,
        runsCount: matchingRunIds.size,
        conceptsCount: matchingConcepts.length,
        humanEvalCount: humanScores.length,
        avgHuman0to4:
          humanScores.length > 0
            ? (humanScores.reduce((a, b) => a + b, 0) / humanScores.length).toFixed(2)
            : '-',
        avgAiScore:
          aiScores.length > 0
            ? (aiScores.reduce((a, b) => a + b, 0) / aiScores.length).toFixed(1)
            : '-',
        totalHumanContribs,
        totalAiContribs,
      };
    });
  }, [experimentRuns]);

  const techniqueComparison = useMemo(() => {
    return EXPERIMENT_CONDITIONS.map((tech) => {
      const matchingRuns = experimentRuns.filter((r) => r.technique === tech);
      const failedCount = matchingRuns.filter((r) => r.status === 'failed').length;
      const totalConcepts = matchingRuns.reduce(
        (acc, r) => acc + r.concepts.length,
        0
      );
      const durations = matchingRuns
        .map((r) => r.durationMs)
        .filter((d): d is number => typeof d === 'number');
      const humanScores: number[] = [];
      const aiScores: number[] = [];

      for (const run of matchingRuns) {
        for (const c of run.concepts) {
          const heList = run.humanEvaluations[c.id] || [];
          for (const he of heList) {
            const avg = extractBlindScore0to4(he);
            if (avg !== null) humanScores.push(avg);
          }
          const aiEval = run.aiEvaluations?.[c.id];
          if (aiEval) {
            const sum = calculateEvaluationScores(aiEval.criteria);
            if (sum.overallScore !== null) aiScores.push(sum.overallScore);
          }
        }
      }

      return {
        technique: tech,
        label: TECHNIQUE_METADATA[tech].label,
        runsCount: matchingRuns.length,
        failedCount,
        conceptsCount: totalConcepts,
        humanEvalCount: humanScores.length,
        avgDurationSec:
          durations.length > 0
            ? `${(durations.reduce((a, b) => a + b, 0) / durations.length / 1000).toFixed(1)}s`
            : '-',
        avgHuman0to4:
          humanScores.length > 0
            ? (humanScores.reduce((a, b) => a + b, 0) / humanScores.length).toFixed(2)
            : '-',
        avgAiScore:
          aiScores.length > 0
            ? (aiScores.reduce((a, b) => a + b, 0) / aiScores.length).toFixed(1)
            : '-',
      };
    });
  }, [experimentRuns]);

  const comparisonMismatches = useMemo(
    () => detectExperimentComparisonMismatches(experimentRuns),
    [experimentRuns]
  );

  const repeatGroupSummaries = useMemo(
    () => groupRepeatedExperimentRuns(experimentRuns),
    [experimentRuns]
  );

  const repeatCallEstimate = useMemo(
    () =>
      estimateWorkflowApiCalls('experiment-run', {
        groundedResearch: groundedResearchEnabled,
        repeatCount,
      }),
    [groundedResearchEnabled, repeatCount]
  );

  return (
    <div className="space-y-5">
      <input
        ref={importInputRef}
        type="file"
        accept="application/json,.json"
        onChange={handleImportRatingsFile}
        className="hidden"
        aria-label="Import human ratings JSON"
      />

      <WorkflowStageHeader
        stageLabel="Research Resource · Human-AI Workbench"
        title="Experiment Lab"
        description="Compare AI-Led, Human-Led, and Collaborative ideation under matched briefs with repeated runs, blind rating packs, and dispersion statistics."
        nextActionHint="Run a condition or import a standardized brief, then conduct blind scoring or export anonymized rating packs."
        rightControls={
          <>
            <button
              type="button"
              onClick={() => setBlindReviewMode((v) => !v)}
              className={`inline-flex items-center gap-2 border px-3.5 py-2 text-xs text-left transition-colors sm:whitespace-nowrap ${
                blindReviewMode
                  ? 'border-[var(--cf-gold)] bg-[var(--cf-gold)]/15 text-[var(--cf-gold-soft-text)] font-medium'
                  : 'border-[var(--cf-border)] bg-[var(--cf-surface)] text-[var(--cf-text-secondary)]'
              }`}
            >
              {blindReviewMode ? (
                <EyeOff className="h-3.5 w-3.5 shrink-0 text-[var(--cf-gold-text)]" />
              ) : (
                <Eye className="h-3.5 w-3.5 shrink-0 text-[var(--cf-text-muted)]" />
              )}
              {blindReviewMode
                ? 'Blind Mode: Concealing Origins & AI Scores'
                : 'Blind Mode: Off'}
            </button>

            <button
              type="button"
              disabled={experimentRuns.length === 0}
              onClick={() =>
                downloadTextFile(
                  `collabforgeai-experiments-${Date.now()}.csv`,
                  exportExperimentsToCsv(experimentRuns),
                  'text/csv;charset=utf-8'
                )
              }
              className="inline-flex items-center gap-1.5 border border-[var(--cf-border)] bg-[var(--cf-surface)] px-3.5 py-2 text-xs text-[var(--cf-text)] hover:border-[var(--cf-gold)] disabled:opacity-40 whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5 text-[var(--cf-gold-text)]" />
              Export CSV
            </button>

            <button
              type="button"
              disabled={experimentRuns.length === 0}
              onClick={() =>
                downloadTextFile(
                  `collabforgeai-experiments-${Date.now()}.json`,
                  JSON.stringify(experimentRuns, null, 2),
                  'application/json;charset=utf-8'
                )
              }
              className="inline-flex items-center gap-1.5 border border-[var(--cf-border)] bg-[var(--cf-surface)] px-3.5 py-2 text-xs text-[var(--cf-text)] hover:border-[var(--cf-gold)] disabled:opacity-40 whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5 text-[var(--cf-gold-text)]" />
              Export JSON
            </button>
          </>
        }
      />

      <BriefContextStrip brief={brief} onEditBrief={onGoToIdeation} />

      {error && (
        <ErrorBanner
          error={error}
          onRetry={
            labTab === 'runner' && runnerTab === 'ai-condition'
              ? handleRunExperiment
              : undefined
          }
          onLoadDemoSession={onLoadDemoSession}
          onDismiss={() => setError(null)}
        />
      )}

      {importFeedback && (
        <div
          role="status"
          className="border border-[var(--cf-ok-border)] bg-[var(--cf-ok-bg)] px-4 py-2.5 text-xs text-[var(--cf-ok-text)] flex items-center justify-between gap-3"
        >
          <span>{importFeedback}</span>
          <button
            type="button"
            onClick={() => setImportFeedback(null)}
            className="underline underline-offset-2 text-[11px]"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Primary Progressive Lab Tabs */}
      <div
        role="tablist"
        aria-label="Experiment Lab views"
        className="flex flex-wrap gap-1 border-b border-[var(--cf-border)]"
      >
        {[
          { id: 'runner' as const, label: '1. Run / Log Experiment' },
          { id: 'comparisons' as const, label: '2. Mode & Technique Comparisons' },
          {
            id: 'runs' as const,
            label: `3. Recorded Runs & Blind Review (${experimentRuns.length})`,
          },
          { id: 'packs' as const, label: '4. Blind Rating Packs' },
        ].map((tab) => {
          const active = labTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setLabTab(tab.id)}
              className={`px-4 py-2.5 text-xs transition-colors border-b-2 whitespace-nowrap ${
                active
                  ? 'border-[var(--cf-gold)] bg-[var(--cf-surface)] text-[var(--cf-text)] font-medium'
                  : 'border-transparent text-[var(--cf-text-muted)] hover:text-[var(--cf-text)]'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Tab 1: Controlled Experiment Runner */}
      {labTab === 'runner' && (
        <div className="space-y-4">
          <StandardizedBriefManager
            currentBrief={brief}
            activeStandardizedBrief={activeStandardizedBrief}
            onApplyStandardizedBrief={onApplyStandardizedBrief}
            onClearStandardizedBrief={onClearStandardizedBrief}
          />
          <section className="border border-[var(--cf-border)] bg-[var(--cf-surface)] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--cf-border)] pb-4">
            <div>
              <h2 className="font-serif text-2xl font-medium text-[var(--cf-text)]">
                Record or Run Controlled Experiment Condition
              </h2>
              <p className="text-xs text-[var(--cf-text-secondary)]">
                Execute an isolated AI condition (logged with timing and failure telemetry) or snapshot Human-Led / Collaborative concepts from your workspace portfolio.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1 bg-[var(--cf-surface-subtle)] p-1 border border-[var(--cf-border)]">
              <button
                type="button"
                onClick={() => setRunnerTab('ai-condition')}
                className={`px-3 py-1.5 text-xs transition-colors whitespace-nowrap ${
                  runnerTab === 'ai-condition'
                    ? 'bg-[var(--cf-gold)] text-[var(--cf-gold-on-bg)] font-semibold'
                    : 'text-[var(--cf-text-secondary)] hover:text-[var(--cf-text)]'
                }`}
              >
                Generate AI Condition
              </button>
              <button
                type="button"
                onClick={() => setRunnerTab('workspace-benchmark')}
                className={`px-3 py-1.5 text-xs transition-colors whitespace-nowrap ${
                  runnerTab === 'workspace-benchmark'
                    ? 'bg-[var(--cf-gold)] text-[var(--cf-gold-on-bg)] font-semibold'
                    : 'text-[var(--cf-text-secondary)] hover:text-[var(--cf-text)]'
                }`}
              >
                Log Workspace Run ({activeWorkspaceConcepts.length})
              </button>
            </div>
          </div>

          {/* Shared Experiment Scope & Comparable Condition Tagging */}
          <div className="grid gap-4 md:grid-cols-2 border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] p-4">
            <div className="space-y-1.5">
              <label
                htmlFor="exp-scope"
                className="flex items-center gap-1.5 text-xs font-medium text-[var(--cf-gold-soft-text)]"
              >
                Experiment Scope Tag
                <ContextualHint
                  label="What does Experiment Scope distinguish?"
                  detail="Separates Full Platform Runs (with Discover brand intelligence, web grounding, and full workflow context) from isolated Prompt-Only Pilot runs so comparative analyses do not conflate scopes."
                />
              </label>
              <select
                id="exp-scope"
                value={experimentScope}
                onChange={(e) => setExperimentScope(e.target.value as ExperimentScope)}
                className="w-full border border-[var(--cf-border)] bg-[var(--cf-surface)] px-3 py-2 text-xs text-[var(--cf-text)]"
              >
                <option value="full-platform">
                  Full Platform Run (Brief + Brand Profile + Grounding)
                </option>
                <option value="prompt-only-pilot">
                  Prompt-Only Pilot (Isolated Condition Check)
                </option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="exp-comp-notes"
                className="block text-xs font-medium text-[var(--cf-gold-soft-text)]"
              >
                Comparable Condition Notes (Optional)
              </label>
              <input
                id="exp-comp-notes"
                type="text"
                value={comparableConditionNotes}
                onChange={(e) => setComparableConditionNotes(e.target.value)}
                placeholder="e.g., Matched Patagonia brief, Cohort B blind review..."
                className="w-full border border-[var(--cf-border)] bg-[var(--cf-surface)] px-3 py-2 text-xs text-[var(--cf-text)] placeholder:text-[var(--cf-text-muted)]"
              />
            </div>
          </div>

          {runnerTab === 'ai-condition' ? (
            <>
              <div className="grid gap-4 md:grid-cols-5">
                <div className="md:col-span-2 space-y-1.5">
                  <label
                    htmlFor="exp-condition"
                    className="block text-xs font-medium text-[var(--cf-gold-soft-text)]"
                  >
                    Experimental Condition
                  </label>
                  <select
                    id="exp-condition"
                    value={selectedTechnique}
                    onChange={(e) =>
                      setSelectedTechnique(e.target.value as CreativityTechniqueId)
                    }
                    className="w-full border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] px-3.5 py-2.5 text-sm text-[var(--cf-text)]"
                  >
                    {EXPERIMENT_CONDITIONS.filter(
                      (c) =>
                        c !== 'human-supplied' && c !== 'collaborative-co-creation'
                    ).map((c) => (
                      <option key={c} value={c}>
                        {TECHNIQUE_METADATA[c].label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="exp-count"
                    className="block text-xs font-medium text-[var(--cf-gold-soft-text)]"
                  >
                    Idea Count
                  </label>
                  <select
                    id="exp-count"
                    value={ideaCount}
                    onChange={(e) => setIdeaCount(Number(e.target.value) as 3 | 6)}
                    className="w-full border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] px-3.5 py-2.5 text-sm text-[var(--cf-text)]"
                  >
                    <option value={3}>3 Concepts (1 / 1 / 1)</option>
                    <option value={6}>6 Concepts (2 / 2 / 2)</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="exp-repeat"
                    className="block text-xs font-medium text-[var(--cf-gold-soft-text)]"
                  >
                    Repeat Runs
                  </label>
                  <select
                    id="exp-repeat"
                    value={repeatCount}
                    onChange={(e) => {
                      setRepeatCount(Number(e.target.value) as 1 | 3 | 5);
                      setConfirmRepeatOpen(false);
                    }}
                    className="w-full border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] px-3.5 py-2.5 text-sm text-[var(--cf-text)]"
                  >
                    <option value={1}>Repeat x1 (Single Run)</option>
                    <option value={3}>Repeat x3 (Sequential)</option>
                    <option value={5}>Repeat x5 (Sequential)</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="exp-proto-ver"
                    className="block text-xs font-medium text-[var(--cf-gold-soft-text)]"
                  >
                    Prototype Version Tag
                  </label>
                  <input
                    id="exp-proto-ver"
                    type="text"
                    value={prototypeVersionTag}
                    onChange={(e) => setPrototypeVersionTag(e.target.value)}
                    className="w-full border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] px-3.5 py-2.5 text-sm text-[var(--cf-text)]"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
                <div className="space-y-1.5">
                  <label className="inline-flex items-center gap-2 text-xs text-[var(--cf-text-secondary)] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={groundedResearchEnabled}
                      onChange={(e) => setGroundedResearchEnabled(e.target.checked)}
                      className="accent-[var(--cf-gold)]"
                    />
                    Enable Google Search Grounding (uncheck to compare ungrounded baseline vs grounded)
                  </label>
                  <ApiEstimateNotice
                    action="experiment-run"
                    groundedResearch={groundedResearchEnabled}
                    repeatCount={repeatCount}
                    compact
                  />
                </div>

                <button
                  type="button"
                  onClick={handleRunExperiment}
                  disabled={loadingMode !== null}
                  data-testid="execute-experiment-button"
                  className="inline-flex items-center gap-2 bg-[var(--cf-gold)] px-5 py-2.5 text-xs font-semibold uppercase tracking-wider text-[var(--cf-gold-on-bg)] hover:bg-[var(--cf-gold-hover)] disabled:opacity-50 whitespace-nowrap"
                >
                  <Play className="h-3.5 w-3.5" />
                  {repeatCount > 1
                    ? `Execute Repeat x${repeatCount} Sequence`
                    : 'Execute Experiment Run'}
                </button>
              </div>

              {confirmRepeatOpen && repeatCount > 1 && (
                <div
                  data-testid="repeat-confirm-banner"
                  className="border border-[var(--cf-gold)] bg-[var(--cf-warn-bg)] p-4 flex flex-wrap items-center justify-between gap-4 text-xs"
                >
                  <div className="space-y-1 text-[var(--cf-warn-text)] max-w-2xl">
                    <div className="font-semibold flex items-center gap-1.5 text-[var(--cf-gold-text)]">
                      <AlertTriangle className="h-4 w-4" />
                      Confirm Sequential Multi-Run Execution (Repeat x{repeatCount})
                    </div>
                    <p>
                      This will run {repeatCount} sequential requests (1 at a time) for{' '}
                      <strong>{TECHNIQUE_METADATA[selectedTechnique].label}</strong> (
                      {repeatCallEstimate.label}: {repeatCallEstimate.breakdown}). Every
                      completed or failed run is persisted immediately so partial batches
                      are preserved.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmRepeatOpen(false)}
                      className="border border-[var(--cf-border)] bg-[var(--cf-surface)] px-3.5 py-2 text-xs text-[var(--cf-text-muted)]"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => void executeExperimentSequence(repeatCount)}
                      className="bg-[var(--cf-gold)] px-4 py-2 text-xs font-semibold text-[var(--cf-gold-on-bg)] hover:bg-[var(--cf-gold-hover)]"
                    >
                      Confirm &amp; Run Repeat x{repeatCount}
                    </button>
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  {IDEATION_MODES.map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => {
                        setBenchmarkModeFilter(m);
                        setSelectedWorkspaceIds([]);
                      }}
                      className={`border px-3 py-1.5 text-xs transition-colors ${
                        benchmarkModeFilter === m
                          ? 'border-[var(--cf-gold)] bg-[var(--cf-gold)]/15 text-[var(--cf-text)] font-medium'
                          : 'border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] text-[var(--cf-text-muted)]'
                      }`}
                    >
                      {IDEATION_MODE_METADATA[m].label} (
                      {
                        activeWorkspaceConcepts.filter(
                          (c) => inferConceptIdeationMode(c) === m
                        ).length
                      }
                      )
                    </button>
                  ))}
                </div>
                <span className="font-mono text-xs text-[var(--cf-text-muted)]">
                  Prototype: {prototypeVersionTag}
                </span>
              </div>

              {matchingWorkspaceConcepts.length === 0 ? (
                <div className="border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] p-5 text-xs text-[var(--cf-text-muted)]">
                  No active {IDEATION_MODE_METADATA[benchmarkModeFilter].shortLabel}{' '}
                  concepts in your workspace portfolio yet. Author or co-create
                  concepts in Ideate to log them for blind benchmarking here.
                </div>
              ) : (
                <div className="grid gap-3 md:grid-cols-2">
                  {matchingWorkspaceConcepts.map((c) => {
                    const checked = selectedWorkspaceIds.includes(c.id);
                    const contribs = countContributionsByActor(c);
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() =>
                          setSelectedWorkspaceIds((prev) =>
                            checked
                              ? prev.filter((id) => id !== c.id)
                              : [...prev, c.id]
                          )
                        }
                        className={`border p-4 text-left transition-colors space-y-1.5 ${
                          checked
                            ? 'border-[var(--cf-gold)] bg-[var(--cf-gold)]/10'
                            : 'border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] hover:border-[var(--cf-gold)]/60'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-medium text-[var(--cf-text)]">
                            {c.conceptName} ({c.partnerBrand})
                          </span>
                          <span className="inline-flex items-center gap-1 text-[var(--cf-gold-text)] font-mono">
                            {checked && <Check className="h-3.5 w-3.5" />}
                            H:{contribs.human} / AI:{contribs.ai}
                          </span>
                        </div>
                        <p className="text-xs text-[var(--cf-text-secondary)] line-clamp-2">
                          {c.description}
                        </p>
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleRecordWorkspaceRun}
                  disabled={matchingWorkspaceConcepts.length === 0}
                  className="inline-flex items-center gap-2 bg-[var(--cf-gold)] px-5 py-2.5 text-xs font-semibold uppercase tracking-wider text-[var(--cf-gold-on-bg)] disabled:opacity-40"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Log Selected {IDEATION_MODE_METADATA[benchmarkModeFilter].shortLabel} Run
                </button>
              </div>
            </div>
          )}

          {loadingMode === 'run' && (
            <AiLoadingPanel
              title={
                repeatProgress
                  ? `Running Repeat ${repeatProgress.current} of ${repeatProgress.total}: ${TECHNIQUE_METADATA[selectedTechnique].label}`
                  : `Running Experiment Condition: ${TECHNIQUE_METADATA[selectedTechnique].label}`
              }
              stageDescription="Executing sequentially and persisting each run with exact prompt version, rubric version, brief version, model identifier, elapsed timing, and raw output snapshot."
            />
          )}
        </section>
        </div>
      )}

      {/* Tab 2: Comparative Summary Tables (strictly live session data) */}
      {labTab === 'comparisons' && (
        <div className="space-y-6">
          {comparisonMismatches.length > 0 && (
            <div
              data-testid="comparison-mismatch-warnings"
              className="border border-[var(--cf-warn-border)] bg-[var(--cf-warn-bg)] p-4 space-y-2 text-xs text-[var(--cf-warn-text)]"
            >
              <div className="font-semibold flex items-center gap-1.5 text-[var(--cf-gold-text)]">
                <AlertTriangle className="h-4 w-4" />
                Comparison Condition Mismatch Warnings ({comparisonMismatches.length})
              </div>
              <ul className="space-y-1">
                {comparisonMismatches.map((w, idx) => (
                  <li key={idx}>· {w}</li>
                ))}
              </ul>
            </div>
          )}

          <section className="border border-[var(--cf-border)] bg-[var(--cf-surface)] p-6 space-y-4 overflow-x-auto">
            <div className="space-y-1">
              <h2 className="font-serif text-2xl font-medium text-[var(--cf-text)]">
                Ideation Mode Comparison (Human-Led vs. Collaborative vs. AI-Led)
              </h2>
              <p className="text-xs text-[var(--cf-text-secondary)]">
                Compares successful runs by ideation origin and tracks cumulative human vs. AI contributions alongside blind 4-criterion academic averages (Originality, Practicality, Integrative Depth, Relevance to Brief).
              </p>
            </div>

            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-[var(--cf-border)] text-[var(--cf-text-muted)]">
                  <th className="py-2.5 pr-4">Ideation Mode</th>
                  <th className="py-2.5 px-3 text-right">Runs</th>
                  <th className="py-2.5 px-3 text-right">Ideas</th>
                  <th className="py-2.5 px-3 text-right">Human Edits/Seeds</th>
                  <th className="py-2.5 px-3 text-right">AI Steps</th>
                  <th className="py-2.5 px-3 text-right">Blind Ratings</th>
                  <th className="py-2.5 px-3 text-right">Avg Academic (0 to 4)</th>
                  <th className="py-2.5 pl-3 text-right">Avg AI Score (0 to 100)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--cf-border)]">
                {ideationModeComparison.map((row) => (
                  <tr key={row.mode}>
                    <td className="py-2.5 pr-4 font-medium text-[var(--cf-text)]">
                      {blindReviewMode && row.runsCount > 0
                        ? `${row.label} (Concealed on cards)`
                        : row.label}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[var(--cf-text-muted)]">
                      {row.runsCount}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[var(--cf-text-muted)]">
                      {row.conceptsCount}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[var(--cf-gold-soft-text)]">
                      {row.totalHumanContribs}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[var(--cf-text-muted)]">
                      {row.totalAiContribs}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[var(--cf-gold-soft-text)]">
                      {row.humanEvalCount}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[var(--cf-gold-text)]">
                      {row.avgHuman0to4}
                    </td>
                    <td className="py-2.5 pl-3 text-right font-mono tabular-nums text-[var(--cf-text-secondary)]">
                      {blindReviewMode ? 'Hidden in Blind Mode' : row.avgAiScore}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          <section className="border border-[var(--cf-border)] bg-[var(--cf-surface)] p-6 space-y-4 overflow-x-auto">
            <div className="space-y-1">
              <h2 className="font-serif text-2xl font-medium text-[var(--cf-text)]">
                Condition & Telemetry Comparison (Recorded Runs Only)
              </h2>
              <p className="text-xs text-[var(--cf-text-secondary)]">
                Aggregates live experiment runs, failed-run counts, mean execution duration, and blind human academic ratings (kept separate from the 6 AI rubric criteria).
              </p>
            </div>

            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-[var(--cf-border)] text-[var(--cf-text-muted)]">
                  <th className="py-2.5 pr-4">Condition</th>
                  <th className="py-2.5 px-3 text-right">Runs (Failed)</th>
                  <th className="py-2.5 px-3 text-right">Avg Time</th>
                  <th className="py-2.5 px-3 text-right">Ideas</th>
                  <th className="py-2.5 px-3 text-right">Blind Ratings</th>
                  <th className="py-2.5 px-3 text-right">Avg Academic (0 to 4)</th>
                  <th className="py-2.5 pl-3 text-right">Avg AI Score (0 to 100)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--cf-border)]">
                {techniqueComparison.map((row) => (
                  <tr key={row.technique}>
                    <td className="py-2.5 pr-4 font-medium text-[var(--cf-text)]">
                      {blindReviewMode && row.runsCount > 0
                        ? `${row.label} (Concealed on cards)`
                        : row.label}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[var(--cf-text-muted)]">
                      {row.runsCount}
                      {row.failedCount > 0 ? ` (${row.failedCount} failed)` : ''}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[var(--cf-text-muted)]">
                      {row.avgDurationSec}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[var(--cf-text-muted)]">
                      {row.conceptsCount}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[var(--cf-gold-soft-text)]">
                      {row.humanEvalCount}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[var(--cf-gold-text)]">
                      {row.avgHuman0to4}
                    </td>
                    <td className="py-2.5 pl-3 text-right font-mono tabular-nums text-[var(--cf-text-secondary)]">
                      {blindReviewMode ? 'Hidden in Blind Mode' : row.avgAiScore}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          {repeatGroupSummaries.length > 0 && (
            <section className="border border-[var(--cf-border)] bg-[var(--cf-surface)] p-6 space-y-4 overflow-x-auto">
              <div className="space-y-1">
                <h2 className="font-serif text-2xl font-medium text-[var(--cf-text)]">
                  Repeated-Run Groups Dispersion ({repeatGroupSummaries.length})
                </h2>
                <p className="text-xs text-[var(--cf-text-secondary)]">
                  {DISPERSION_DISCIPLINE_NOTE}
                </p>
              </div>

              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-[var(--cf-border)] text-[var(--cf-text-muted)]">
                    <th className="py-2.5 pr-4">Repeat Group &amp; Condition</th>
                    <th className="py-2.5 px-3">Brief</th>
                    <th className="py-2.5 px-3 text-right">Completed / Failed</th>
                    <th className="py-2.5 px-3 text-right">Ideas</th>
                    <th className="py-2.5 px-3 text-right">Blind Mean (Range / SD)</th>
                    <th className="py-2.5 pl-3 text-right">AI Mean (Range / SD)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--cf-border)]">
                  {repeatGroupSummaries.map((grp) => (
                    <tr key={grp.repeatGroupId}>
                      <td className="py-2.5 pr-4">
                        <div className="font-medium text-[var(--cf-text)]">
                          {blindReviewMode
                            ? `Repeat Group ${grp.repeatGroupId}`
                            : `${TECHNIQUE_METADATA[grp.technique]?.label || grp.technique} (${grp.repeatGroupId})`}
                        </div>
                        <div className="font-mono text-[11px] text-[var(--cf-text-muted)]">
                          {blindReviewMode ? 'Model hidden in Blind Mode' : grp.modelIdentifier}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 font-mono text-[11px] text-[var(--cf-text-muted)]">
                        {grp.briefId} @ {grp.briefVersion}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[var(--cf-text)]">
                        {grp.completedCount}/{grp.totalPlanned}
                        {grp.failedCount > 0 ? ` (${grp.failedCount} failed)` : ''}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[var(--cf-text-muted)]">
                        {grp.totalConcepts}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[var(--cf-gold-text)]">
                        {grp.humanScoreMean !== null
                          ? `${grp.humanScoreMean.toFixed(2)} (${grp.humanScoreRange}${grp.humanScoreStdDev !== null ? `, SD ${grp.humanScoreStdDev.toFixed(2)}` : ''})`
                          : '-'}
                      </td>
                      <td className="py-2.5 pl-3 text-right font-mono tabular-nums text-[var(--cf-text-secondary)]">
                        {blindReviewMode
                          ? 'Hidden'
                          : grp.aiScoreMean !== null
                            ? `${grp.aiScoreMean.toFixed(1)} (${grp.aiScoreRange}${grp.aiScoreStdDev !== null ? `, SD ${grp.aiScoreStdDev.toFixed(1)}` : ''})`
                            : '-'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}
        </div>
      )}

      {/* Tab 3: Recorded Runs & Blind Human Evaluation */}
      {labTab === 'runs' && (
        experimentRuns.length === 0 ? (
          <div className="border border-[var(--cf-border)] bg-[var(--cf-surface)] p-10 text-center space-y-4">
            <FlaskConical className="h-6 w-6 text-[var(--cf-gold-text)] mx-auto" />
            <h3 className="font-serif text-xl text-[var(--cf-text)]">
              No Experimental Runs Recorded Yet
            </h3>
            <p className="text-xs text-[var(--cf-text-secondary)] max-w-md mx-auto">
              Execute a Baseline Direct Prompt run, a structured technique run, or log your Human-Led / Collaborative workspace concepts to collect blind academic evaluations and export/merge ratings JSON.
            </p>
            <button
              type="button"
              onClick={() => setLabTab('runner')}
              className="inline-flex items-center gap-2 bg-[var(--cf-gold)] px-4 py-2 text-xs font-semibold uppercase tracking-wider text-[var(--cf-gold-on-bg)]"
            >
              Go to Experiment Runner
            </button>
          </div>
        ) : (
          <div className="space-y-6">
            {experimentRuns.map((run, runIndex) => {
              const runMode =
                run.ideationMode ||
                (run.concepts[0]
                  ? inferConceptIdeationMode(run.concepts[0])
                  : 'ai-led');
              const isFailed = run.status === 'failed';
              return (
                <article
                  key={run.id}
                  className="border border-[var(--cf-border)] bg-[var(--cf-surface)] p-6 space-y-5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--cf-border)] pb-4 text-xs">
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-serif text-xl text-[var(--cf-text)]">
                          Run #{experimentRuns.length - runIndex} ·{' '}
                          {blindReviewMode
                            ? 'Origin & Condition Concealed (Blind Review Active)'
                            : `${IDEATION_MODE_METADATA[runMode].shortLabel} · ${TECHNIQUE_METADATA[run.technique]?.label || run.technique}`}
                        </h3>
                        <span
                          className={`border px-2 py-0.5 text-[10px] uppercase tracking-wider font-semibold ${
                            isFailed
                              ? 'border-[var(--cf-danger-border)] bg-[var(--cf-danger-bg)] text-[var(--cf-danger-text)]'
                              : 'border-[var(--cf-ok-border)] bg-[var(--cf-ok-bg)] text-[var(--cf-ok-text)]'
                          }`}
                        >
                          {isFailed ? 'Failed' : 'Success'}
                        </span>
                        <span className="border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] px-2 py-0.5 text-[10px] text-[var(--cf-text-secondary)]">
                          {run.experimentScope === 'prompt-only-pilot'
                            ? 'Prompt-Only Pilot'
                            : 'Full Platform'}
                        </span>
                        {run.repeatIndex && run.repeatTotal && (
                          <span className="border border-[var(--cf-gold)]/50 bg-[var(--cf-gold)]/10 px-2 py-0.5 font-mono text-[10px] text-[var(--cf-gold-text)]">
                            Repeat {run.repeatIndex}/{run.repeatTotal}
                          </span>
                        )}
                        {run.briefId && (
                          <span className="border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] px-2 py-0.5 font-mono text-[10px] text-[var(--cf-text-muted)]">
                            Brief: {run.briefId}@{run.briefVersion || 'v1'}
                          </span>
                        )}
                      </div>
                      <div className="text-[var(--cf-text-muted)] flex flex-wrap items-center gap-2 font-mono text-[11px]">
                        <span>{new Date(run.createdAt).toLocaleString()}</span>
                        {typeof run.durationMs === 'number' && (
                          <>
                            <span>·</span>
                            <span className="inline-flex items-center gap-1">
                              <Clock className="h-3 w-3" />
                              {(run.durationMs / 1000).toFixed(1)}s
                            </span>
                          </>
                        )}
                        {!blindReviewMode && (
                          <>
                            <span>·</span>
                            <span>Model: {run.modelIdentifier}</span>
                            <span>·</span>
                            <span>Prompt: {run.promptVersion}</span>
                          </>
                        )}
                        <span>·</span>
                        <span>
                          Search Grounding: {run.groundedResearchEnabled ? 'On' : 'Off'}
                        </span>
                      </div>
                      {run.comparableConditionNotes && (
                        <p className="text-[11px] text-[var(--cf-text-secondary)]">
                          Condition note: {run.comparableConditionNotes}
                        </p>
                      )}
                    </div>

                    {!isFailed && (
                      <div className="flex flex-wrap items-center gap-2">
                        {run.rawOutputSnapshot && (
                          <button
                            type="button"
                            onClick={() =>
                              downloadTextFile(
                                `collabforgeai-raw-output-${run.id}.json`,
                                run.rawOutputSnapshot || '[]',
                                'application/json;charset=utf-8'
                              )
                            }
                            className="inline-flex items-center gap-1.5 border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] px-3 py-1.5 text-[11px] text-[var(--cf-text)] hover:border-[var(--cf-gold)] whitespace-nowrap"
                          >
                            <FileJson className="h-3 w-3 text-[var(--cf-gold-text)]" />
                            Raw Output
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            downloadTextFile(
                              `collabforgeai-human-ratings-${run.id}.json`,
                              JSON.stringify(buildHumanRatingsBundle(run), null, 2),
                              'application/json;charset=utf-8'
                            )
                          }
                          className="inline-flex items-center gap-1.5 border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] px-3 py-1.5 text-[11px] text-[var(--cf-text)] hover:border-[var(--cf-gold)] whitespace-nowrap"
                        >
                          <Download className="h-3 w-3 text-[var(--cf-gold-text)]" />
                          Export Ratings JSON
                        </button>
                        <button
                          type="button"
                          onClick={() => handleTriggerImportRatings(run.id)}
                          className="inline-flex items-center gap-1.5 border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] px-3 py-1.5 text-[11px] text-[var(--cf-text)] hover:border-[var(--cf-gold)] whitespace-nowrap"
                        >
                          <Upload className="h-3 w-3 text-[var(--cf-gold-text)]" />
                          Import & Merge Ratings JSON
                        </button>
                      </div>
                    )}
                  </div>

                  {isFailed && (
                    <div className="border border-[var(--cf-danger-border)] bg-[var(--cf-danger-bg)] p-4 text-xs text-[var(--cf-danger-text)] space-y-1">
                      <div className="font-semibold">Recorded Failure Telemetry</div>
                      <p>{run.errorMessage || 'API execution failed before producing concepts.'}</p>
                    </div>
                  )}

                  {/* Concepts in this run */}
                  {run.concepts.length > 0 && (
                    <div className="grid gap-4 md:grid-cols-3">
                      {run.concepts.map((concept) => {
                        const humanList = run.humanEvaluations[concept.id] || [];
                        const aiEval = run.aiEvaluations?.[concept.id];
                        const aiScore = aiEval
                          ? calculateEvaluationScores(aiEval.criteria)
                          : null;
                        const canRevealAi = !blindReviewMode || humanList.length > 0;
                        const isEvaluatingThis =
                          activeEvalTarget?.runId === run.id &&
                          activeEvalTarget?.conceptId === concept.id;
                        const contribs = countContributionsByActor(concept);
                        const cMode = inferConceptIdeationMode(concept);
                        const blindAvgs = humanList
                          .map(extractBlindScore0to4)
                          .filter((v): v is number => v !== null);
                        const meanBlind =
                          blindAvgs.length > 0
                            ? (
                                blindAvgs.reduce((a, b) => a + b, 0) /
                                blindAvgs.length
                              ).toFixed(2)
                            : null;

                        return (
                          <div
                            key={concept.id}
                            className="border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] p-4 flex flex-col justify-between space-y-4"
                          >
                            <div className="space-y-2">
                              <div className="text-[11px] text-[var(--cf-gold-text)] font-medium">
                                {concept.partnerBrand} · {concept.collaborationType}
                                {canRevealAi &&
                                  ` · ${concept.riskTier} · ${IDEATION_MODE_METADATA[cMode].shortLabel}`}
                              </div>
                              <h4 className="font-serif text-lg font-medium text-[var(--cf-text)]">
                                {concept.conceptName}
                              </h4>
                              <p className="text-xs leading-relaxed text-[var(--cf-text-secondary)]">
                                {concept.description}
                              </p>
                              {canRevealAi && (
                                <p className="font-mono text-[11px] text-[var(--cf-gold-soft-text)]">
                                  Contributions: Human {contribs.human} / AI {contribs.ai}
                                </p>
                              )}
                            </div>

                            <div className="space-y-2 pt-3 border-t border-[var(--cf-border)] text-xs">
                              <div className="flex items-center justify-between text-[var(--cf-text-secondary)]">
                                <span>Blind Ratings ({humanList.length}):</span>
                                <span className="font-mono text-[var(--cf-gold-soft-text)]">
                                  {meanBlind !== null ? `${meanBlind} / 4` : 'Pending'}
                                </span>
                              </div>

                              {canRevealAi && aiScore ? (
                                <div className="flex items-center justify-between text-[var(--cf-text-secondary)]">
                                  <span>AI Rubric Score:</span>
                                  <span className="font-mono text-[var(--cf-gold-text)]">
                                    {aiScore.overallStatus === 'complete'
                                      ? `${roundDisplayScore(aiScore.overallScore)}/100`
                                      : 'Incomplete'}
                                  </span>
                                </div>
                              ) : (
                                <div className="text-[11px] text-[var(--cf-text-muted)]">
                                  {blindReviewMode && humanList.length === 0
                                    ? 'Submit a blind academic rating before revealing origin & AI scores.'
                                    : 'AI rubric score not yet computed.'}
                                </div>
                              )}

                              <div className="flex flex-wrap gap-2 pt-1">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setActiveEvalTarget(
                                      isEvaluatingThis
                                        ? null
                                        : { runId: run.id, conceptId: concept.id }
                                    )
                                  }
                                  className="flex-1 bg-[var(--cf-gold)] px-3 py-1.5 text-[11px] font-semibold text-[var(--cf-gold-on-bg)] hover:bg-[var(--cf-gold-hover)]"
                                >
                                  {isEvaluatingThis ? 'Close Rating' : 'Rate Concept (Blind)'}
                                </button>
                                <button
                                  type="button"
                                  disabled={loadingMode !== null}
                                  onClick={() =>
                                    handleRunAiEvalForExperiment(run, concept)
                                  }
                                  className="border border-[var(--cf-border)] bg-[var(--cf-surface)] px-2.5 py-1.5 text-[11px] text-[var(--cf-text)] hover:border-[var(--cf-gold)]"
                                >
                                  {loadingMode === concept.id ? (
                                    'Scoring...'
                                  ) : (
                                    <>
                                      <Sparkles className="inline h-3 w-3 mr-1 text-[var(--cf-gold-text)]" />
                                      AI Score
                                    </>
                                  )}
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Active Blind 4-Criterion Academic Evaluation Drawer */}
                  {activeEvalTarget?.runId === run.id && (
                    <form
                      onSubmit={handleSubmitHumanEval}
                      className="border border-[var(--cf-gold)]/70 bg-[var(--cf-surface-subtle)] p-5 space-y-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--cf-border)] pb-3">
                        <div>
                          <h4 className="font-serif text-xl text-[var(--cf-text)]">
                            Blind Academic Comparative Evaluation (4 Criteria · 0 to 4 or N/A)
                          </h4>
                          <p className="text-xs text-[var(--cf-text-secondary)]">
                            Assesses Originality, Practicality, Integrative Depth, and Relevance to Business Brief, kept distinct from the 6-criterion strategic rubric.
                          </p>
                        </div>
                        <input
                          type="text"
                          value={evaluatorAlias}
                          onChange={(e) => setEvaluatorAlias(e.target.value)}
                          placeholder="Evaluator Alias (e.g., Rater-B)"
                          aria-label="Evaluator alias"
                          className="border border-[var(--cf-border)] bg-[var(--cf-surface)] px-3 py-1.5 text-xs text-[var(--cf-text)]"
                        />
                      </div>

                      <div className="grid gap-4 md:grid-cols-2 text-xs">
                        {HUMAN_ACADEMIC_EVALUATION_RUBRIC.map((crit) => {
                          const currentVal = academicRatings[crit.id];
                          const anchorKey =
                            currentVal === null
                              ? 'NA'
                              : (String(currentVal) as '0' | '1' | '2' | '3' | '4');
                          return (
                            <div
                              key={crit.id}
                              className="border border-[var(--cf-border)] bg-[var(--cf-surface)] p-4 space-y-2"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div>
                                  <label
                                    htmlFor={`he-acad-${crit.id}`}
                                    className="block font-semibold text-[var(--cf-text)]"
                                  >
                                    {crit.label}
                                  </label>
                                  <p className="text-[11px] text-[var(--cf-text-muted)]">
                                    {crit.description}
                                  </p>
                                </div>
                                <select
                                  id={`he-acad-${crit.id}`}
                                  value={currentVal === null ? 'NA' : String(currentVal)}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    setAcademicRatings((prev) => ({
                                      ...prev,
                                      [crit.id]:
                                        val === 'NA'
                                          ? null
                                          : (Number(val) as SubcriterionRating),
                                    }));
                                  }}
                                  className="border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] px-2.5 py-1.5 text-xs text-[var(--cf-text)] shrink-0"
                                >
                                  <option value="0">0: Fails</option>
                                  <option value="1">1: Weak</option>
                                  <option value="2">2: Moderate</option>
                                  <option value="3">3: Strong</option>
                                  <option value="4">4: Exemplary</option>
                                  <option value="NA">N/A</option>
                                </select>
                              </div>

                              <p className="text-[11px] text-[var(--cf-gold-soft-text)] bg-[var(--cf-surface-subtle)] px-2.5 py-1.5 border border-[var(--cf-border)]">
                                Anchor ({anchorKey}): {crit.anchors[anchorKey]}
                              </p>

                              <input
                                type="text"
                                value={academicJustifications[crit.id] || ''}
                                onChange={(e) =>
                                  setAcademicJustifications((prev) => ({
                                    ...prev,
                                    [crit.id]: e.target.value,
                                  }))
                                }
                                placeholder={`Brief justification for ${crit.label} score...`}
                                aria-label={`${crit.label} justification`}
                                className="w-full border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] px-2.5 py-1.5 text-xs text-[var(--cf-text)] placeholder:text-[var(--cf-text-muted)]"
                              />
                            </div>
                          );
                        })}
                      </div>

                      <div className="grid gap-4 md:grid-cols-3 text-xs">
                        <div className="md:col-span-2 space-y-1">
                          <label
                            htmlFor="he-feedback"
                            className="block text-[var(--cf-gold-soft-text)] font-medium"
                          >
                            Overall Qualitative Critique & Failure Modes
                          </label>
                          <AutoGrowTextarea
                            id="he-feedback"
                            minRows={1}
                            value={humanFeedback}
                            onChange={(e) => setHumanFeedback(e.target.value)}
                            placeholder="Record overall strengths, partner substitutability concerns, or execution weaknesses..."
                            className="w-full border border-[var(--cf-border)] bg-[var(--cf-surface)] p-2.5 text-xs text-[var(--cf-text)]"
                          />
                        </div>
                        <div className="space-y-1">
                          <label
                            htmlFor="he-outcome"
                            className="block text-[var(--cf-gold-soft-text)] font-medium"
                          >
                            Output Classification
                          </label>
                          <select
                            id="he-outcome"
                            value={humanOutcome}
                            onChange={(e) =>
                              setHumanOutcome(
                                e.target.value as HumanBlindEvaluation['outcomeAssessment']
                              )
                            }
                            className="w-full border border-[var(--cf-border)] bg-[var(--cf-surface)] px-2.5 py-2 text-xs text-[var(--cf-text)]"
                          >
                            <option value="successful">Successful Output</option>
                            <option value="mixed">Mixed / Needs Refinement</option>
                            <option value="unsuccessful">Unsuccessful Output</option>
                          </select>
                        </div>
                      </div>

                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setActiveEvalTarget(null)}
                          className="border border-[var(--cf-border)] px-3 py-1.5 text-xs text-[var(--cf-text-secondary)]"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          className="bg-[var(--cf-gold)] px-4 py-1.5 text-xs font-semibold text-[var(--cf-gold-on-bg)] hover:bg-[var(--cf-gold-hover)]"
                        >
                          Save Blind Academic Rating
                        </button>
                      </div>
                    </form>
                  )}

                  {/* Run Notes, Usability Feedback & Proposed Improvements */}
                  <div className="grid gap-4 md:grid-cols-3 border-t border-[var(--cf-border)] pt-4 text-xs">
                    <div className="space-y-1">
                      <label className="block text-[var(--cf-text-muted)]">Experiment Notes</label>
                      <input
                        type="text"
                        value={run.notes}
                        onChange={(e) =>
                          onUpdateExperimentRun({ ...run, notes: e.target.value })
                        }
                        placeholder="Observations on output quality..."
                        className="w-full border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] px-3 py-1.5 text-xs text-[var(--cf-text)]"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="block text-[var(--cf-text-muted)]">
                        Usability Feedback
                      </label>
                      <input
                        type="text"
                        value={run.usabilityFeedback}
                        onChange={(e) =>
                          onUpdateExperimentRun({
                            ...run,
                            usabilityFeedback: e.target.value,
                          })
                        }
                        placeholder="Interface or workflow friction..."
                        className="w-full border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] px-3 py-1.5 text-xs text-[var(--cf-text)]"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="block text-[var(--cf-text-muted)]">
                        Proposed Improvements
                      </label>
                      <input
                        type="text"
                        value={run.proposedImprovements}
                        onChange={(e) =>
                          onUpdateExperimentRun({
                            ...run,
                            proposedImprovements: e.target.value,
                          })
                        }
                        placeholder="Prompt or scoring refinement ideas..."
                        className="w-full border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] px-3 py-1.5 text-xs text-[var(--cf-text)]"
                      />
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )
      )}

      {/* Tab 4: Cross-Browser Anonymized Rating Packs */}
      {labTab === 'packs' && (
        <ExperimentBlindPacksPanel experimentRuns={experimentRuns} />
      )}

      <WorkflowFooterNav
        backLabel="Back to Ideate"
        onBack={onGoToIdeation}
        secondaryAction={
          onGoToReport ? { label: 'View Strategy Report', onClick: onGoToReport } : undefined
        }
      />
    </div>
  );
}

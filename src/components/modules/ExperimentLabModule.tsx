import React, { useMemo, useState } from 'react';
import {
  Check,
  Download,
  Eye,
  EyeOff,
  FlaskConical,
  Play,
  Plus,
  Sparkles,
} from 'lucide-react';
import {
  countContributionsByActor,
  inferConceptIdeationMode,
  normalizeConceptProvenance,
} from '../../core/conceptLifecycle';
import {
  EVALUATION_RUBRIC,
  IDEATION_MODE_METADATA,
  TECHNIQUE_METADATA,
} from '../../core/rubric';
import { calculateEvaluationScores, roundDisplayScore } from '../../core/scoring';
import type {
  BrandIntelligenceProfile,
  BusinessBrief,
  CollaborationConcept,
  ConceptEvaluation,
  CreativityTechniqueId,
  CriterionId,
  ExperimentRun,
  HumanBlindEvaluation,
  IdeationMode,
  SubcriterionRating,
} from '../../core/types';
import {
  apiEvaluateConcept,
  apiGenerateCollaborations,
  ApiClientError,
} from '../../services/apiClient';
import { downloadTextFile, exportExperimentsToCsv } from '../../utils/storage';
import { AiLoadingPanel, ErrorBanner } from '../ErrorBanner';
import {
  AutoGrowTextarea,
  BriefContextStrip,
  WorkflowFooterNav,
  WorkflowStageHeader,
} from '../WorkflowChrome';

interface ExperimentLabModuleProps {
  brief: BusinessBrief;
  brandProfile: BrandIntelligenceProfile | null;
  experimentRuns: ExperimentRun[];
  workspaceConcepts?: CollaborationConcept[];
  workspaceEvaluations?: Record<string, ConceptEvaluation>;
  onAddExperimentRun: (run: ExperimentRun) => void;
  onUpdateExperimentRun: (run: ExperimentRun) => void;
  onGoToIdeation?: () => void;
  onGoToReport?: () => void;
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

export function ExperimentLabModule({
  brief,
  brandProfile,
  experimentRuns,
  workspaceConcepts = [],
  workspaceEvaluations = {},
  onAddExperimentRun,
  onUpdateExperimentRun,
  onGoToIdeation,
  onGoToReport,
}: ExperimentLabModuleProps) {
  const [labTab, setLabTab] = useState<'runner' | 'comparisons' | 'runs'>('runner');
  const [runnerTab, setRunnerTab] = useState<'ai-condition' | 'workspace-benchmark'>(
    'ai-condition'
  );
  const [selectedTechnique, setSelectedTechnique] =
    useState<CreativityTechniqueId>('baseline-direct');
  const [groundedResearchEnabled, setGroundedResearchEnabled] = useState(true);
  const [ideaCount, setIdeaCount] = useState<3 | 6>(3);
  const [prototypeVersionTag, setPrototypeVersionTag] = useState('CollabForgeAI-V1.1');
  const [loadingMode, setLoadingMode] = useState<'run' | string | null>(null);
  const [error, setError] = useState<ApiClientError | Error | string | null>(null);

  // Workspace concept selection for controlled Human-Led / Collaborative / AI-Led runs
  const [selectedWorkspaceIds, setSelectedWorkspaceIds] = useState<string[]>([]);
  const [benchmarkModeFilter, setBenchmarkModeFilter] = useState<IdeationMode>('human-led');

  // Blind human evaluation controls
  const [blindReviewMode, setBlindReviewMode] = useState(true);
  const [activeEvalTarget, setActiveEvalTarget] = useState<{
    runId: string;
    conceptId: string;
  } | null>(null);
  const [evaluatorAlias, setEvaluatorAlias] = useState('Researcher-1');
  const [humanRatings, setHumanRatings] = useState<
    Record<CriterionId, SubcriterionRating>
  >({
    brandCompatibility: 2,
    originality: 2,
    consumerAppeal: 2,
    feasibility: 2,
    commercialPotential: 2,
    geoPotential: 2,
  });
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

    setLoadingMode('run');
    try {
      const res = await apiGenerateCollaborations({
        brief,
        brandProfile,
        techniques: [selectedTechnique],
        count: ideaCount,
        groundedResearch: groundedResearchEnabled,
        dedupKey: `experiment-${selectedTechnique}`,
      });

      const newRun: ExperimentRun = {
        id: `exp-${Date.now()}`,
        createdAt: new Date().toISOString(),
        ideationMode: 'ai-led',
        technique: selectedTechnique,
        modelIdentifier: res.modelUsed,
        promptVersion: res.promptVersion,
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
      setLabTab('runs');
    } catch (err) {
      setError(err instanceof Error ? err : String(err));
    } finally {
      setLoadingMode(null);
    }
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

    const newRun: ExperimentRun = {
      id: `exp-${Date.now()}`,
      createdAt: new Date().toISOString(),
      ideationMode: benchmarkModeFilter,
      technique,
      modelIdentifier:
        benchmarkModeFilter === 'human-led'
          ? 'human-strategist'
          : 'gemini-4-hydrogen',
      promptVersion:
        benchmarkModeFilter === 'human-led' ? 'human-authored' : 'collab-v1',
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

    const entry: HumanBlindEvaluation = {
      id: `he-${Date.now()}`,
      evaluatorAlias: evaluatorAlias.trim() || 'Evaluator',
      evaluatedAt: new Date().toISOString(),
      blindToTechnique: blindReviewMode,
      techniqueRevealedAtEvaluation: !blindReviewMode,
      criterionRatings: { ...humanRatings },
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
    setActiveEvalTarget(null);
  };

  const ideationModeComparison = useMemo(() => {
    return IDEATION_MODES.map((mode) => {
      const matchingConcepts: Array<{
        run: ExperimentRun;
        concept: CollaborationConcept;
      }> = [];
      const matchingRunIds = new Set<string>();

      for (const run of experimentRuns) {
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
          const vals = Object.values(he.criterionRatings).filter(
            (v): v is 0 | 1 | 2 | 3 | 4 => v !== null
          );
          if (vals.length > 0) {
            humanScores.push(vals.reduce<number>((a, b) => a + b, 0) / vals.length);
          }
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
            : '—',
        avgAiScore:
          aiScores.length > 0
            ? (aiScores.reduce((a, b) => a + b, 0) / aiScores.length).toFixed(1)
            : '—',
        totalHumanContribs,
        totalAiContribs,
      };
    });
  }, [experimentRuns]);

  const techniqueComparison = useMemo(() => {
    return EXPERIMENT_CONDITIONS.map((tech) => {
      const matchingRuns = experimentRuns.filter((r) => r.technique === tech);
      const totalConcepts = matchingRuns.reduce(
        (acc, r) => acc + r.concepts.length,
        0
      );
      const humanScores: number[] = [];
      const aiScores: number[] = [];

      for (const run of matchingRuns) {
        for (const c of run.concepts) {
          const heList = run.humanEvaluations[c.id] || [];
          for (const he of heList) {
            const vals = Object.values(he.criterionRatings).filter(
              (v): v is 0 | 1 | 2 | 3 | 4 => v !== null
            );
            if (vals.length > 0) {
              humanScores.push(vals.reduce<number>((a, b) => a + b, 0) / vals.length);
            }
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
        conceptsCount: totalConcepts,
        humanEvalCount: humanScores.length,
        avgHuman0to4:
          humanScores.length > 0
            ? (humanScores.reduce((a, b) => a + b, 0) / humanScores.length).toFixed(2)
            : '—',
        avgAiScore:
          aiScores.length > 0
            ? (aiScores.reduce((a, b) => a + b, 0) / aiScores.length).toFixed(1)
            : '—',
      };
    });
  }, [experimentRuns]);

  return (
    <div className="space-y-5">
      <WorkflowStageHeader
        stageLabel="Research Resource · Human–AI Workbench"
        title="Experiment Lab"
        description="Compare AI-Led, Human-Led, and Collaborative ideation alongside structured creativity techniques under matched brief conditions. Supports blind human rating before revealing origin or AI scores."
        nextActionHint="Execute a controlled condition or log workspace concepts, then collect blind ratings and compare modes."
        rightControls={
          <>
            <button
              type="button"
              onClick={() => setBlindReviewMode((v) => !v)}
              className={`inline-flex items-center gap-2 border px-3.5 py-2 text-xs transition-colors whitespace-nowrap ${
                blindReviewMode
                  ? 'border-[#C6A66B] bg-[#C6A66B]/15 text-[#E4D4B5]'
                  : 'border-[#2C2A27] bg-[#1B1B1B] text-[#A09D96]'
              }`}
            >
              {blindReviewMode ? (
                <EyeOff className="h-3.5 w-3.5 text-[#C6A66B]" />
              ) : (
                <Eye className="h-3.5 w-3.5 text-[#A09D96]" />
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
              className="inline-flex items-center gap-1.5 border border-[#2C2A27] bg-[#1B1B1B] px-3.5 py-2 text-xs text-[#F3F0E9] hover:border-[#C6A66B] disabled:opacity-40 whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5 text-[#C6A66B]" />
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
              className="inline-flex items-center gap-1.5 border border-[#2C2A27] bg-[#1B1B1B] px-3.5 py-2 text-xs text-[#F3F0E9] hover:border-[#C6A66B] disabled:opacity-40 whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5 text-[#C6A66B]" />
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
          onDismiss={() => setError(null)}
        />
      )}

      {/* Primary Progressive Lab Tabs */}
      <div
        role="tablist"
        aria-label="Experiment Lab views"
        className="flex flex-wrap gap-1 border-b border-[#2C2A27]"
      >
        {[
          { id: 'runner' as const, label: '1. Run / Log Experiment' },
          { id: 'comparisons' as const, label: '2. Mode & Technique Comparisons' },
          {
            id: 'runs' as const,
            label: `3. Recorded Runs & Blind Review (${experimentRuns.length})`,
          },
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
                  ? 'border-[#C6A66B] bg-[#1B1B1B] text-[#F3F0E9] font-medium'
                  : 'border-transparent text-[#A09D96] hover:text-[#F3F0E9]'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Tab 1: Controlled Experiment Runner */}
      {labTab === 'runner' && (
        <section className="border border-[#2C2A27] bg-[#1B1B1B] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#2C2A27] pb-4">
            <div>
              <h2 className="font-serif text-2xl font-medium text-[#F3F0E9]">
                Record or Run Controlled Experiment Condition
              </h2>
              <p className="text-xs text-[#A09D96]">
                Generate an isolated AI methodology run or log existing Human-Led / Collaborative concepts from your workspace portfolio.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1 bg-[#101010] p-1 border border-[#2C2A27]">
              <button
                type="button"
                onClick={() => setRunnerTab('ai-condition')}
                className={`px-3 py-1.5 text-xs transition-colors whitespace-nowrap ${
                  runnerTab === 'ai-condition'
                    ? 'bg-[#C6A66B] text-[#101010] font-semibold'
                    : 'text-[#A09D96] hover:text-[#F3F0E9]'
                }`}
              >
                Generate AI Condition
              </button>
              <button
                type="button"
                onClick={() => setRunnerTab('workspace-benchmark')}
                className={`px-3 py-1.5 text-xs transition-colors whitespace-nowrap ${
                  runnerTab === 'workspace-benchmark'
                    ? 'bg-[#C6A66B] text-[#101010] font-semibold'
                    : 'text-[#A09D96] hover:text-[#F3F0E9]'
                }`}
              >
                Log Workspace Run ({activeWorkspaceConcepts.length})
              </button>
            </div>
          </div>

          {runnerTab === 'ai-condition' ? (
            <>
              <div className="grid gap-4 md:grid-cols-4">
                <div className="md:col-span-2 space-y-1.5">
                  <label htmlFor="exp-condition" className="block text-xs text-[#E4D4B5]">
                    Experimental Condition
                  </label>
                  <select
                    id="exp-condition"
                    value={selectedTechnique}
                    onChange={(e) =>
                      setSelectedTechnique(e.target.value as CreativityTechniqueId)
                    }
                    className="w-full border border-[#2C2A27] bg-[#101010] px-3.5 py-2.5 text-sm text-[#F3F0E9]"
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
                  <label htmlFor="exp-count" className="block text-xs text-[#E4D4B5]">
                    Idea Count
                  </label>
                  <select
                    id="exp-count"
                    value={ideaCount}
                    onChange={(e) => setIdeaCount(Number(e.target.value) as 3 | 6)}
                    className="w-full border border-[#2C2A27] bg-[#101010] px-3.5 py-2.5 text-sm text-[#F3F0E9]"
                  >
                    <option value={3}>3 Concepts (1 / 1 / 1)</option>
                    <option value={6}>6 Concepts (2 / 2 / 2)</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="exp-proto-ver" className="block text-xs text-[#E4D4B5]">
                    Prototype Version Tag
                  </label>
                  <input
                    id="exp-proto-ver"
                    type="text"
                    value={prototypeVersionTag}
                    onChange={(e) => setPrototypeVersionTag(e.target.value)}
                    className="w-full border border-[#2C2A27] bg-[#101010] px-3.5 py-2.5 text-sm text-[#F3F0E9]"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
                <label className="inline-flex items-center gap-2 text-xs text-[#A09D96] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={groundedResearchEnabled}
                    onChange={(e) => setGroundedResearchEnabled(e.target.checked)}
                    className="accent-[#C6A66B]"
                  />
                  Enable Google Search Grounding (uncheck to compare ungrounded baseline vs grounded)
                </label>

                <button
                  type="button"
                  onClick={handleRunExperiment}
                  disabled={loadingMode !== null}
                  className="inline-flex items-center gap-2 bg-[#C6A66B] px-5 py-2.5 text-xs font-semibold uppercase tracking-wider text-[#101010] hover:bg-[#E4D4B5] disabled:opacity-50 whitespace-nowrap"
                >
                  <Play className="h-3.5 w-3.5" />
                  Execute Experiment Run
                </button>
              </div>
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
                          ? 'border-[#C6A66B] bg-[#C6A66B]/15 text-[#F3F0E9] font-medium'
                          : 'border-[#2C2A27] bg-[#101010] text-[#A09D96]'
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
                <span className="font-mono text-xs text-[#A09D96]">
                  Prototype: {prototypeVersionTag}
                </span>
              </div>

              {matchingWorkspaceConcepts.length === 0 ? (
                <div className="border border-[#2C2A27] bg-[#101010] p-5 text-xs text-[#A09D96]">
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
                            ? 'border-[#C6A66B] bg-[#C6A66B]/10'
                            : 'border-[#2C2A27] bg-[#101010] hover:border-[#8A6D3B]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-medium text-[#F3F0E9]">
                            {c.conceptName} ({c.partnerBrand})
                          </span>
                          <span className="inline-flex items-center gap-1 text-[#C6A66B] font-mono">
                            {checked && <Check className="h-3.5 w-3.5" />}
                            H:{contribs.human} / AI:{contribs.ai}
                          </span>
                        </div>
                        <p className="text-xs text-[#A09D96] line-clamp-2">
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
                  className="inline-flex items-center gap-2 bg-[#C6A66B] px-5 py-2.5 text-xs font-semibold uppercase tracking-wider text-[#101010] disabled:opacity-40"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Log Selected {IDEATION_MODE_METADATA[benchmarkModeFilter].shortLabel} Run
                </button>
              </div>
            </div>
          )}

          {loadingMode === 'run' && (
            <AiLoadingPanel
              title={`Running Experiment Condition: ${TECHNIQUE_METADATA[selectedTechnique].label}`}
              stageDescription="Capturing exact prompt version, model identifier, research access setting, and generated concept artifacts."
            />
          )}
        </section>
      )}

      {/* Tab 2: Comparative Summary Tables (strictly live session data) */}
      {labTab === 'comparisons' && (
        <div className="space-y-6">
          <section className="border border-[#2C2A27] bg-[#1B1B1B] p-6 space-y-4 overflow-x-auto">
            <div className="space-y-1">
              <h2 className="font-serif text-2xl font-medium text-[#F3F0E9]">
                Ideation Mode Comparison (Human-Led vs. Collaborative vs. AI-Led)
              </h2>
              <p className="text-xs text-[#A09D96]">
                Compares recorded runs by ideation origin and tracks cumulative human vs. AI contributions strictly from session history.
              </p>
            </div>

            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-[#2C2A27] text-[#A09D96]">
                  <th className="py-2.5 pr-4">Ideation Mode</th>
                  <th className="py-2.5 px-3 text-right">Runs</th>
                  <th className="py-2.5 px-3 text-right">Ideas</th>
                  <th className="py-2.5 px-3 text-right">Human Edits/Seeds</th>
                  <th className="py-2.5 px-3 text-right">AI Steps</th>
                  <th className="py-2.5 px-3 text-right">Human Ratings</th>
                  <th className="py-2.5 px-3 text-right">Avg Human (0–4)</th>
                  <th className="py-2.5 pl-3 text-right">Avg AI Score (0–100)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#2C2A27]">
                {ideationModeComparison.map((row) => (
                  <tr key={row.mode}>
                    <td className="py-2.5 pr-4 font-medium text-[#F3F0E9]">
                      {blindReviewMode && row.runsCount > 0
                        ? `${row.label} (Concealed on cards)`
                        : row.label}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#A09D96]">
                      {row.runsCount}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#A09D96]">
                      {row.conceptsCount}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#E4D4B5]">
                      {row.totalHumanContribs}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#A09D96]">
                      {row.totalAiContribs}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#E4D4B5]">
                      {row.humanEvalCount}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#C6A66B]">
                      {row.avgHuman0to4}
                    </td>
                    <td className="py-2.5 pl-3 text-right font-mono tabular-nums text-[#E4D4B5]">
                      {blindReviewMode ? 'Hidden in Blind Mode' : row.avgAiScore}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          <section className="border border-[#2C2A27] bg-[#1B1B1B] p-6 space-y-4 overflow-x-auto">
            <div className="space-y-1">
              <h2 className="font-serif text-2xl font-medium text-[#F3F0E9]">
                Technique & Origin Comparison Summary (Recorded Runs Only)
              </h2>
              <p className="text-xs text-[#A09D96]">
                Metrics aggregate strictly from live experiment runs and human/AI ratings in this session. Zero pre-populated benchmarks.
              </p>
            </div>

            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-[#2C2A27] text-[#A09D96]">
                  <th className="py-2.5 pr-4">Condition</th>
                  <th className="py-2.5 px-3 text-right">Runs</th>
                  <th className="py-2.5 px-3 text-right">Ideas</th>
                  <th className="py-2.5 px-3 text-right">Human Ratings</th>
                  <th className="py-2.5 px-3 text-right">Avg Human (0–4)</th>
                  <th className="py-2.5 pl-3 text-right">Avg AI Score (0–100)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#2C2A27]">
                {techniqueComparison.map((row) => (
                  <tr key={row.technique}>
                    <td className="py-2.5 pr-4 font-medium text-[#F3F0E9]">
                      {blindReviewMode && row.runsCount > 0
                        ? `${row.label} (Concealed on cards)`
                        : row.label}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#A09D96]">
                      {row.runsCount}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#A09D96]">
                      {row.conceptsCount}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#E4D4B5]">
                      {row.humanEvalCount}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#C6A66B]">
                      {row.avgHuman0to4}
                    </td>
                    <td className="py-2.5 pl-3 text-right font-mono tabular-nums text-[#E4D4B5]">
                      {blindReviewMode ? 'Hidden in Blind Mode' : row.avgAiScore}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </div>
      )}

      {/* Tab 3: Recorded Runs & Blind Human Evaluation */}
      {labTab === 'runs' && (
        experimentRuns.length === 0 ? (
          <div className="border border-[#2C2A27] bg-[#1B1B1B] p-10 text-center space-y-4">
            <FlaskConical className="h-6 w-6 text-[#C6A66B] mx-auto" />
            <h3 className="font-serif text-xl text-[#F3F0E9]">
              No Experimental Runs Recorded Yet
            </h3>
            <p className="text-xs text-[#A09D96] max-w-md mx-auto">
              Execute a Baseline Direct Prompt run, a structured technique run, or log your Human-Led / Collaborative workspace concepts to collect blind human evaluations and export comparative data.
            </p>
            <button
              type="button"
              onClick={() => setLabTab('runner')}
              className="inline-flex items-center gap-2 bg-[#C6A66B] px-4 py-2 text-xs font-semibold uppercase tracking-wider text-[#101010]"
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
              return (
                <article
                  key={run.id}
                  className="border border-[#2C2A27] bg-[#1B1B1B] p-6 space-y-5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#2C2A27] pb-4 text-xs">
                    <div className="space-y-1">
                      <div className="font-serif text-xl text-[#F3F0E9]">
                        Run #{experimentRuns.length - runIndex} ·{' '}
                        {blindReviewMode
                          ? 'Origin & Condition Concealed (Blind Review Active)'
                          : `${IDEATION_MODE_METADATA[runMode].shortLabel} · ${TECHNIQUE_METADATA[run.technique]?.label || run.technique}`}
                      </div>
                      <div className="text-[#A09D96] flex flex-wrap gap-2 font-mono text-[11px]">
                        <span>{new Date(run.createdAt).toLocaleString()}</span>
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
                    </div>
                  </div>

                  {/* Concepts in this run */}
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

                      return (
                        <div
                          key={concept.id}
                          className="border border-[#2C2A27] bg-[#101010] p-4 flex flex-col justify-between space-y-4"
                        >
                          <div className="space-y-2">
                            <div className="text-[11px] text-[#C6A66B]">
                              {concept.partnerBrand} · {concept.collaborationType}
                              {canRevealAi &&
                                ` · ${concept.riskTier} · ${IDEATION_MODE_METADATA[cMode].shortLabel}`}
                            </div>
                            <h4 className="font-serif text-lg font-medium text-[#F3F0E9]">
                              {concept.conceptName}
                            </h4>
                            <p className="text-xs leading-relaxed text-[#A09D96]">
                              {concept.description}
                            </p>
                            {canRevealAi && (
                              <p className="font-mono text-[11px] text-[#E4D4B5]">
                                Contributions — Human: {contribs.human} / AI: {contribs.ai}
                              </p>
                            )}
                          </div>

                          <div className="space-y-2 pt-3 border-t border-[#2C2A27] text-xs">
                            <div className="flex items-center justify-between text-[#A09D96]">
                              <span>Human Evaluations:</span>
                              <span className="font-mono text-[#E4D4B5]">
                                {humanList.length}
                              </span>
                            </div>

                            {canRevealAi && aiScore ? (
                              <div className="flex items-center justify-between text-[#A09D96]">
                                <span>AI Rubric Score:</span>
                                <span className="font-mono text-[#C6A66B]">
                                  {aiScore.overallStatus === 'complete'
                                    ? `${roundDisplayScore(aiScore.overallScore)}/100`
                                    : 'Incomplete'}
                                </span>
                              </div>
                            ) : (
                              <div className="text-[11px] text-[#A09D96]">
                                {blindReviewMode && humanList.length === 0
                                  ? 'Submit a blind human rating before revealing origin & AI scores.'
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
                                className="flex-1 bg-[#C6A66B] px-3 py-1.5 text-[11px] font-semibold text-[#101010]"
                              >
                                {isEvaluatingThis ? 'Close Rating' : 'Rate Concept (Human)'}
                              </button>
                              <button
                                type="button"
                                disabled={loadingMode !== null}
                                onClick={() =>
                                  handleRunAiEvalForExperiment(run, concept)
                                }
                                className="border border-[#2C2A27] px-2.5 py-1.5 text-[11px] text-[#E4D4B5] hover:border-[#C6A66B]"
                              >
                                {loadingMode === concept.id ? (
                                  'Scoring...'
                                ) : (
                                  <>
                                    <Sparkles className="inline h-3 w-3 mr-1 text-[#C6A66B]" />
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

                  {/* Active Blind Human Rating Drawer */}
                  {activeEvalTarget?.runId === run.id && (
                    <form
                      onSubmit={handleSubmitHumanEval}
                      className="border border-[#C6A66B]/60 bg-[#101010] p-5 space-y-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#2C2A27] pb-3">
                        <div>
                          <h4 className="font-serif text-xl text-[#F3F0E9]">
                            Independent Human Criterion Rating (0–4 or N/A)
                          </h4>
                          <p className="text-xs text-[#A09D96]">
                            Rate before inspecting origin or AI scores to preserve unbiased comparison.
                          </p>
                        </div>
                        <input
                          type="text"
                          value={evaluatorAlias}
                          onChange={(e) => setEvaluatorAlias(e.target.value)}
                          placeholder="Evaluator ID"
                          aria-label="Evaluator alias"
                          className="border border-[#2C2A27] bg-[#1B1B1B] px-3 py-1.5 text-xs text-[#F3F0E9]"
                        />
                      </div>

                      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 text-xs">
                        {EVALUATION_RUBRIC.map((crit) => (
                          <div key={crit.id} className="space-y-1">
                            <label
                              htmlFor={`he-${crit.id}`}
                              className="block text-[#E4D4B5]"
                            >
                              {crit.label}
                            </label>
                            <select
                              id={`he-${crit.id}`}
                              value={
                                humanRatings[crit.id] === null
                                  ? 'NA'
                                  : String(humanRatings[crit.id])
                              }
                              onChange={(e) => {
                                const val = e.target.value;
                                setHumanRatings((prev) => ({
                                  ...prev,
                                  [crit.id]:
                                    val === 'NA'
                                      ? null
                                      : (Number(val) as SubcriterionRating),
                                }));
                              }}
                              className="w-full border border-[#2C2A27] bg-[#1B1B1B] px-2.5 py-1.5 text-xs text-[#F3F0E9]"
                            >
                              <option value="0">0 — Incompatible</option>
                              <option value="1">1 — Weak</option>
                              <option value="2">2 — Moderate</option>
                              <option value="3">3 — Strong</option>
                              <option value="4">4 — Exceptional</option>
                              <option value="NA">N/A — Insufficient Evidence</option>
                            </select>
                          </div>
                        ))}
                      </div>

                      <div className="grid gap-4 md:grid-cols-3 text-xs">
                        <div className="md:col-span-2 space-y-1">
                          <label htmlFor="he-feedback" className="block text-[#E4D4B5]">
                            Qualitative Critique & Justification
                          </label>
                          <AutoGrowTextarea
                            id="he-feedback"
                            minRows={1}
                            value={humanFeedback}
                            onChange={(e) => setHumanFeedback(e.target.value)}
                            placeholder="Record strengths, novelty assessment, or failure modes..."
                            className="w-full border border-[#2C2A27] bg-[#1B1B1B] p-2.5 text-xs text-[#F3F0E9]"
                          />
                        </div>
                        <div className="space-y-1">
                          <label htmlFor="he-outcome" className="block text-[#E4D4B5]">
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
                            className="w-full border border-[#2C2A27] bg-[#1B1B1B] px-2.5 py-2 text-xs text-[#F3F0E9]"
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
                          className="border border-[#2C2A27] px-3 py-1.5 text-xs text-[#A09D96]"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          className="bg-[#C6A66B] px-4 py-1.5 text-xs font-semibold text-[#101010]"
                        >
                          Save Human Evaluation
                        </button>
                      </div>
                    </form>
                  )}

                  {/* Run Notes, Usability Feedback & Proposed Improvements */}
                  <div className="grid gap-4 md:grid-cols-3 border-t border-[#2C2A27] pt-4 text-xs">
                    <div className="space-y-1">
                      <label className="block text-[#A09D96]">Experiment Notes</label>
                      <input
                        type="text"
                        value={run.notes}
                        onChange={(e) =>
                          onUpdateExperimentRun({ ...run, notes: e.target.value })
                        }
                        placeholder="Observations on output quality..."
                        className="w-full border border-[#2C2A27] bg-[#101010] px-3 py-1.5 text-xs text-[#F3F0E9]"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="block text-[#A09D96]">Usability Feedback</label>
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
                        className="w-full border border-[#2C2A27] bg-[#101010] px-3 py-1.5 text-xs text-[#F3F0E9]"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="block text-[#A09D96]">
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
                        className="w-full border border-[#2C2A27] bg-[#101010] px-3 py-1.5 text-xs text-[#F3F0E9]"
                      />
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )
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

import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  GitBranch,
  HelpCircle,
  Layers,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import {
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
} from 'recharts';
import {
  countContributionsByActor,
  inferConceptIdeationMode,
} from '../../core/conceptLifecycle';
import {
  DEFAULT_CRITERION_WEIGHTS,
  EVALUATION_RUBRIC,
  IDEATION_MODE_METADATA,
  RATING_LABELS,
} from '../../core/rubric';
import {
  calculateEvaluationScores,
  CRITERION_IDS,
  roundDisplayScore,
} from '../../core/scoring';
import type {
  BrandIntelligenceProfile,
  BusinessBrief,
  CollaborationConcept,
  ConceptEvaluation,
  CriterionId,
  CriterionWeights,
  DevilsAdvocateCritique,
  SubcriterionAssessment,
  UserEvidenceItem,
} from '../../core/types';
import {
  apiDevilsAdvocate,
  apiEvaluateConcept,
  apiReassessCriterion,
  ApiClientError,
} from '../../services/apiClient';
import { useTheme } from '../../contexts/ThemeContext';
import { AiLoadingPanel, ApiEstimateNotice, ErrorBanner } from '../ErrorBanner';
import { InlineSourceLinks, SourceCardList } from '../SourcePresentation';
import { UserEvidenceManager } from '../UserEvidenceManager';
import {
  AutoGrowTextarea,
  BriefContextStrip,
  ContextualHint,
  ExpandablePanel,
  WorkflowFooterNav,
  WorkflowStageHeader,
} from '../WorkflowChrome';

interface StrategicEvaluationModuleProps {
  brief: BusinessBrief;
  brandProfile: BrandIntelligenceProfile | null;
  concepts: CollaborationConcept[];
  activeConceptId: string | null;
  evaluations: Record<string, ConceptEvaluation>;
  weights: CriterionWeights;
  onSelectActiveConcept: (id: string) => void;
  onSaveEvaluation: (conceptId: string, evaluation: ConceptEvaluation) => void;
  onSaveDevilsAdvocate: (conceptId: string, critique: DevilsAdvocateCritique) => void;
  onUpdateConceptUserEvidence: (conceptId: string, items: UserEvidenceItem[]) => void;
  onUpdateWeights: (weights: CriterionWeights) => void;
  onGoToRefinement: () => void;
  onGoToStudio: () => void;
  onGoToIdeation: () => void;
  onLoadDemoSession?: () => void;
}

type EvaluationTab = 'rubric' | 'advocate' | 'weights-sources' | 'compare';

const SHORT_RADAR_LABELS: Record<CriterionId, string> = {
  brandCompatibility: 'Brand Fit',
  originality: 'Originality',
  consumerAppeal: 'Consumer Appeal',
  feasibility: 'Feasibility',
  commercialPotential: 'Commercial',
  geoPotential: 'GEO Potential',
};

interface RadarPointDatum {
  criterionId: CriterionId;
  shortLabel: string;
  fullLabel: string;
  plotScore: number | null;
  status: 'complete' | 'provisional' | 'insufficient';
  ratedCount: number;
  weightPct: number;
}

function RadarCustomTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: Array<{ payload: RadarPointDatum }>;
}) {
  if (!active || !payload || payload.length === 0) return null;
  const item = payload[0]?.payload;
  if (!item) return null;

  const statusText =
    item.status === 'complete'
      ? `Fully Assessed (${item.ratedCount}/3)`
      : item.status === 'provisional'
        ? `Provisional (${item.ratedCount}/3 rated)`
        : `Insufficient Evidence (0/3 rated)`;

  const scoreText =
    item.plotScore === null
      ? 'N/A (omitted)'
      : item.status === 'provisional'
        ? `~${item.plotScore.toFixed(1)} / 100 (provisional)`
        : `${item.plotScore.toFixed(1)} / 100`;

  return (
    <div className="border border-[var(--cf-gold)] bg-[var(--cf-surface)] px-3.5 py-2.5 text-xs shadow-xl space-y-1 max-w-[240px]">
      <div className="font-serif text-sm font-medium text-[var(--cf-text)]">
        {item.fullLabel}
      </div>
      <div className="font-mono tabular-nums text-[var(--cf-gold-text)]">{scoreText}</div>
      <div className="text-[11px] text-[var(--cf-gold-soft-text)]">{statusText}</div>
      <div className="text-[11px] text-[var(--cf-text-muted)]">
        Active Weight: {item.weightPct.toFixed(1)}%
      </div>
    </div>
  );
}

export function StrategicEvaluationModule({
  brief,
  brandProfile,
  concepts,
  activeConceptId,
  evaluations,
  weights,
  onSelectActiveConcept,
  onSaveEvaluation,
  onSaveDevilsAdvocate,
  onUpdateConceptUserEvidence,
  onUpdateWeights,
  onGoToRefinement,
  onGoToStudio,
  onGoToIdeation,
  onLoadDemoSession,
}: StrategicEvaluationModuleProps) {
  const { isDark } = useTheme();
  const [loadingMode, setLoadingMode] = useState<'evaluate' | 'advocate' | null>(null);
  const [reassessingCriterionId, setReassessingCriterionId] = useState<CriterionId | null>(
    null
  );
  const [error, setError] = useState<ApiClientError | Error | string | null>(null);
  const [activeTab, setActiveTab] = useState<EvaluationTab>('rubric');

  const [expandedCriteria, setExpandedCriteria] = useState<Record<string, boolean>>({});
  const [expandedSubDetails, setExpandedSubDetails] = useState<Record<string, boolean>>({});
  const [showConfidenceDetail, setShowConfidenceDetail] = useState(false);
  const [expandedTakeaways, setExpandedTakeaways] = useState<{
    strengths: boolean;
    weaknesses: boolean;
    actions: boolean;
  }>({ strengths: false, weaknesses: false, actions: false });
  const [expandAllAdvocate, setExpandAllAdvocate] = useState(false);

  // Per-criterion inline evidence drafts inside "What's needed to complete this assessment?"
  const [criterionEvidenceDrafts, setCriterionEvidenceDrafts] = useState<
    Record<
      string,
      {
        title: string;
        summary: string;
        url: string;
        insightType: UserEvidenceItem['insightType'];
      }
    >
  >({});

  const activeConcepts = concepts.filter((c) => !c.rejected);
  const selectedConcept =
    activeConcepts.find((c) => c.id === activeConceptId) || activeConcepts[0] || null;
  const currentEval = selectedConcept ? evaluations[selectedConcept.id] : undefined;

  const scoreSummary = useMemo(() => {
    if (!currentEval) return null;
    try {
      return calculateEvaluationScores(currentEval.criteria, weights);
    } catch {
      return null;
    }
  }, [currentEval, weights]);

  const evaluatedComparisons = useMemo(() => {
    return activeConcepts
      .filter((c) => Boolean(evaluations[c.id]) && evaluations[c.id].criteria.length > 0)
      .map((c) => ({
        concept: c,
        evaluation: evaluations[c.id],
        summary: calculateEvaluationScores(evaluations[c.id].criteria, weights),
      }));
  }, [activeConcepts, evaluations, weights]);

  const missingByCriterion = useMemo(() => {
    if (!currentEval || !scoreSummary) return [];
    return EVALUATION_RUBRIC.map((def) => {
      const criterion = currentEval.criteria.find((c) => c.criterionId === def.id);
      const calc = scoreSummary.criterionResults.find((r) => r.criterionId === def.id);
      const missingSubcriteria: SubcriterionAssessment[] = criterion
        ? criterion.subcriteria.filter((s) => s.rating === null)
        : [];
      return {
        criterionId: def.id,
        criterionLabel: def.label,
        normalizedWeight: calc?.normalizedWeight || 0,
        status: calc?.status || 'insufficient',
        ratedCount: calc?.ratedCount ?? 0,
        missingSubcriteria,
      };
    }).filter((entry) => entry.missingSubcriteria.length > 0);
  }, [currentEval, scoreSummary]);

  const radarChartData: RadarPointDatum[] = useMemo(() => {
    if (!scoreSummary) return [];
    return scoreSummary.criterionResults.map((cr) => ({
      criterionId: cr.criterionId,
      shortLabel: SHORT_RADAR_LABELS[cr.criterionId],
      fullLabel: cr.criterionLabel,
      plotScore:
        cr.status === 'complete' && cr.completeScore !== null
          ? Number(cr.completeScore.toFixed(1))
          : cr.status === 'provisional' && cr.provisionalScore !== null
            ? Number(cr.provisionalScore.toFixed(1))
            : null,
      status: cr.status,
      ratedCount: cr.ratedCount,
      weightPct: cr.normalizedWeight,
    }));
  }, [scoreSummary]);

  const handleRunEvaluation = async () => {
    if (!selectedConcept) return;
    setError(null);
    setLoadingMode('evaluate');
    try {
      const res = await apiEvaluateConcept({
        brief,
        brandProfile,
        concept: selectedConcept,
      });
      const existingAdv =
        currentEval?.versionNumber === selectedConcept.versionNumber
          ? currentEval.devilsAdvocate
          : undefined;
      onSaveEvaluation(selectedConcept.id, {
        ...res.evaluation,
        devilsAdvocate: existingAdv,
      });
      setActiveTab('rubric');
    } catch (err) {
      setError(err instanceof Error ? err : String(err));
    } finally {
      setLoadingMode(null);
    }
  };

  const handleRunDevilsAdvocate = async () => {
    if (!selectedConcept) return;
    setError(null);
    setLoadingMode('advocate');
    try {
      const res = await apiDevilsAdvocate({
        brief,
        concept: selectedConcept,
        evaluation: currentEval,
      });
      onSaveDevilsAdvocate(selectedConcept.id, res.critique);
      setActiveTab('advocate');
    } catch (err) {
      setError(err instanceof Error ? err : String(err));
    } finally {
      setLoadingMode(null);
    }
  };

  const handleReassessCriterion = async (
    criterionId: CriterionId,
    optionalEvidenceItem?: UserEvidenceItem
  ) => {
    if (!selectedConcept || !currentEval) return;
    setError(null);
    setReassessingCriterionId(criterionId);
    try {
      const nextUserEvidence = optionalEvidenceItem
        ? [...(selectedConcept.userEvidence || []), optionalEvidenceItem]
        : selectedConcept.userEvidence || [];

      if (optionalEvidenceItem) {
        onUpdateConceptUserEvidence(selectedConcept.id, nextUserEvidence);
      }

      const conceptPayload: CollaborationConcept = {
        ...selectedConcept,
        userEvidence: nextUserEvidence,
      };

      const res = await apiReassessCriterion({
        brief,
        brandProfile,
        concept: conceptPayload,
        existingEvaluation: currentEval,
        criterionId,
      });

      onSaveEvaluation(selectedConcept.id, {
        ...res.evaluation,
        devilsAdvocate: currentEval.devilsAdvocate,
      });

      setExpandedCriteria((prev) => ({ ...prev, [criterionId]: true }));
      if (optionalEvidenceItem) {
        setCriterionEvidenceDrafts((prev) => {
          const next = { ...prev };
          delete next[criterionId];
          return next;
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err : String(err));
    } finally {
      setReassessingCriterionId(null);
    }
  };

  const handleSupplyEvidenceAndReassess = async (criterionId: CriterionId) => {
    const draft = criterionEvidenceDrafts[criterionId];
    if (!draft || (!draft.title.trim() && !draft.summary.trim() && !draft.url.trim())) {
      await handleReassessCriterion(criterionId);
      return;
    }

    const newItem: UserEvidenceItem = {
      id: `ue-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      title: draft.title.trim() || `Evidence for ${SHORT_RADAR_LABELS[criterionId]}`,
      summary:
        draft.summary.trim() ||
        draft.title.trim() ||
        'Strategist-supplied source reference.',
      url: draft.url.trim() || undefined,
      insightType: draft.insightType || 'user-research',
      addedAt: new Date().toISOString(),
    };

    await handleReassessCriterion(criterionId, newItem);
  };

  const handleWeightChange = (id: CriterionId, rawValue: number) => {
    const safeVal = Number.isFinite(rawValue) ? Math.max(0, Math.min(100, rawValue)) : 0;
    const next = { ...weights, [id]: safeVal };
    const total = CRITERION_IDS.reduce((acc, k) => acc + next[k], 0);
    if (total <= 0) return;
    onUpdateWeights(next);
  };

  const toggleCriterion = (id: string) => {
    setExpandedCriteria((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const toggleSubDetail = (subId: string) => {
    setExpandedSubDetails((prev) => ({ ...prev, [subId]: !prev[subId] }));
  };

  if (activeConcepts.length === 0) {
    return (
      <div className="space-y-8">
        <WorkflowStageHeader
          stageLabel="Stage 03 · Evaluate"
          title="Strategic Assessment Dashboard"
          description="Apply anchor-calibrated 18-subcriterion scoring, deterministic weighted aggregation, and adversarial Devil’s Advocate critique."
        />
        <div className="border border-[var(--cf-border)] bg-[var(--cf-surface)] p-12 text-center space-y-4">
          <h2 className="font-serif text-2xl font-medium text-[var(--cf-text)]">
            No Concepts Ready for Evaluation
          </h2>
          <p className="mx-auto max-w-lg text-sm text-[var(--cf-text-muted)]">
            Generate a collaboration portfolio or author a Human-Led concept in
            Ideate first, then evaluate it immediately here.
          </p>
          <button
            type="button"
            onClick={onGoToIdeation}
            className="inline-flex items-center gap-2 bg-[var(--cf-gold)] px-5 py-2.5 text-xs font-semibold uppercase tracking-wider text-[var(--cf-gold-on-bg)] hover:bg-[var(--cf-gold-hover)]"
          >
            Go to Ideate
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    );
  }

  const hasCriterionRatings = Boolean(currentEval && currentEval.criteria.length > 0);
  const isAssessmentComplete =
    hasCriterionRatings && scoreSummary?.overallStatus === 'complete';
  const ratedCount = scoreSummary?.ratedSubcriteriaCount ?? 0;
  const totalCount = scoreSummary?.totalSubcriteriaCount ?? 18;
  const missingCount = Math.max(0, totalCount - ratedCount);

  const radarColors = isDark
    ? {
        grid: '#2C2A27',
        axisLabel: '#E4D4B5',
        provisionalText: '#C6A66B',
        muted: '#A09D96',
        stroke: '#C6A66B',
        fill: '#C6A66B',
        dotCenter: '#101010',
        provDotStroke: '#E4D4B5',
      }
    : {
        grid: '#DCD8D0',
        axisLabel: '#242424',
        provisionalText: '#7A5F30',
        muted: '#66635E',
        stroke: '#8A6D3B',
        fill: '#C6A66B',
        dotCenter: '#FFFFFF',
        provDotStroke: '#7A5F30',
      };

  const nextActionHint = !hasCriterionRatings
    ? `Run Grounded Evaluation on "${selectedConcept?.conceptName}" to audit all 18 rubric subcriteria.`
    : currentEval?.needsReassessment
      ? 'Concept or user evidence changed after scoring. Re-run evaluation or reassess the affected criterion.'
      : !isAssessmentComplete
        ? `Assessment is provisional (${ratedCount}/${totalCount} subcriteria). Supply missing evidence below or review available dimensions.`
        : !currentEval?.devilsAdvocate
          ? 'Inspect criterion scores below, run Devil’s Advocate critique, or proceed to Refine / Prototype.'
          : 'Evaluation and adversarial audit complete. Continue to Refine or Prototype in Concept Studio.';

  const allCriteriaExpanded = EVALUATION_RUBRIC.every((c) => expandedCriteria[c.id]);
  const allSubcriteriaIds =
    currentEval?.criteria.flatMap((c) =>
      c.subcriteria.map((s) => `${c.criterionId}:${s.subcriterionId}`)
    ) || [];
  const allSubDetailsExpanded =
    allSubcriteriaIds.length > 0 &&
    allSubcriteriaIds.every((key) => expandedSubDetails[key]);

  return (
    <div className="space-y-5">
      <WorkflowStageHeader
        stageLabel="Stage 03 · Evaluate"
        title="Strategic Assessment Dashboard"
        description="Every subcriterion is rated 0 to 4 or N/A against explicit scoring anchors. Scores are computed deterministically, and missing evidence is never converted to zero."
        nextActionHint={nextActionHint}
        rightControls={
          <>
            <select
              aria-label="Select concept to evaluate"
              value={selectedConcept?.id || ''}
              onChange={(e) => onSelectActiveConcept(e.target.value)}
              className="border border-[var(--cf-border)] bg-[var(--cf-surface)] px-3.5 py-2.5 text-xs text-[var(--cf-text)] max-w-sm focus:border-[var(--cf-gold)] focus:outline-none"
            >
              {activeConcepts.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.conceptName} ({c.partnerBrand}) · v{c.versionNumber}
                </option>
              ))}
            </select>

            {currentEval && (
              <>
                <button
                  type="button"
                  onClick={handleRunEvaluation}
                  disabled={loadingMode !== null || reassessingCriterionId !== null || !selectedConcept}
                  className="inline-flex items-center gap-2 bg-[var(--cf-gold)] px-5 py-2.5 text-xs font-semibold uppercase tracking-wider text-[var(--cf-gold-on-bg)] hover:bg-[var(--cf-gold-hover)] disabled:opacity-50 whitespace-nowrap"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  {hasCriterionRatings ? 'Re-Run Full Evaluation' : 'Run Evaluation'}
                </button>

                <button
                  type="button"
                  onClick={handleRunDevilsAdvocate}
                  disabled={loadingMode !== null || reassessingCriterionId !== null || !selectedConcept}
                  className="inline-flex items-center gap-2 border border-[var(--cf-danger-border)] bg-[var(--cf-danger-bg)] px-4 py-2.5 text-xs font-medium text-[var(--cf-danger-text)] hover:bg-[var(--cf-danger-hover)] disabled:opacity-50 whitespace-nowrap"
                >
                  <ShieldAlert className="h-3.5 w-3.5" />
                  {currentEval?.devilsAdvocate
                    ? 'Refresh Devil’s Advocate'
                    : 'Run Devil’s Advocate'}
                </button>
              </>
            )}
          </>
        }
      />

      <BriefContextStrip brief={brief} onEditBrief={onGoToIdeation} />

      {error && (
        <ErrorBanner
          error={error}
          onRetry={
            loadingMode === 'advocate' ? handleRunDevilsAdvocate : handleRunEvaluation
          }
          onLoadDemoSession={onLoadDemoSession}
          onDismiss={() => setError(null)}
        />
      )}

      {loadingMode === 'evaluate' && (
        <AiLoadingPanel
          title="Conducting Grounded Evidence-Based Evaluation"
          stageDescription={`Researching "${selectedConcept?.partnerBrand}" capabilities, precedent collaborations, and consumer demand before applying all 18 rubric anchors.`}
          substeps={[
            'Searching for supporting AND contradictory web evidence',
            'Rating 18 subcriteria (0 to 4 or N/A) with explicit anchors',
            'Classifying evidence provenance and surfacing assumptions',
            'Computing deterministic weighted criterion scores',
          ]}
        />
      )}

      {loadingMode === 'advocate' && (
        <AiLoadingPanel
          title="Running Strategic Devil’s Advocate Pass"
          stageDescription="Actively probing brand dilution, capability gaps, consumer backlash triggers, and unsupported GEO assumptions."
          substeps={[
            'Investigating reputational and dilution exposure',
            'Identifying licensing, outsourcing, and pilot mitigations',
            'Formulating strongest case FOR and AGAINST proceeding',
          ]}
        />
      )}

      {/* User-Provided Concept Evidence */}
      {selectedConcept && loadingMode !== 'evaluate' && (
        <ExpandablePanel
          title="Concept-Specific User Research, URLs & Strategic Insights"
          subtitle="Optional strategist-supplied evidence factored into evaluation and kept distinct from Google Search sources."
          rightSummary={
            <span className="font-mono text-[11px] text-[var(--cf-gold-soft-text)]">
              {(selectedConcept.userEvidence || []).length} item
              {(selectedConcept.userEvidence || []).length === 1 ? '' : 's'}
            </span>
          }
        >
          <UserEvidenceManager
            items={selectedConcept.userEvidence || []}
            onChange={(items) =>
              onUpdateConceptUserEvidence(selectedConcept.id, items)
            }
            compact
            heading="Attach Evidence for Independent Audit"
            subheading="Editing user evidence after scoring triggers a reassessment reminder; you can then reassess only the affected criterion."
          />
        </ExpandablePanel>
      )}

      {/* Pre-Evaluation Empty State */}
      {!currentEval && loadingMode !== 'evaluate' && selectedConcept && (
        <div className="border border-[var(--cf-border)] bg-[var(--cf-surface)] p-10 text-center space-y-4">
          <div className="text-xs text-[var(--cf-gold-text)]">
            {brief.primaryBrand || 'Focal Brand'} × {selectedConcept.partnerBrand} ·{' '}
            {selectedConcept.riskTier} Tier ·{' '}
            {IDEATION_MODE_METADATA[inferConceptIdeationMode(selectedConcept)].shortLabel}
          </div>
          <h2 className="font-serif text-2xl font-medium text-[var(--cf-text)]">
            {selectedConcept.conceptName}
          </h2>
          <p className="mx-auto max-w-xl text-sm text-[var(--cf-text-muted)]">
            {selectedConcept.description}
          </p>
          <div className="flex flex-wrap justify-center gap-3 pt-1">
            <button
              type="button"
              onClick={handleRunEvaluation}
              className="inline-flex items-center gap-2 bg-[var(--cf-gold)] px-6 py-3 text-xs font-semibold uppercase tracking-wider text-[var(--cf-gold-on-bg)] hover:bg-[var(--cf-gold-hover)]"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Run Grounded 18-Subcriterion Evaluation
            </button>
            <button
              type="button"
              onClick={handleRunDevilsAdvocate}
              className="inline-flex items-center gap-2 border border-[var(--cf-danger-border)] bg-[var(--cf-danger-bg)] px-5 py-3 text-xs font-medium text-[var(--cf-danger-text)] hover:bg-[var(--cf-danger-hover)]"
            >
              <ShieldAlert className="h-3.5 w-3.5" />
              Run Devil’s Advocate Pass
            </button>
          </div>
          <div className="flex flex-wrap justify-center gap-4 pt-1">
            <ApiEstimateNotice action="evaluate-concept" compact />
            <ApiEstimateNotice action="devils-advocate" compact />
          </div>
        </div>
      )}

      {/* EVALUATION OVERVIEW + PROGRESSIVE SECTIONS */}
      {currentEval && scoreSummary && selectedConcept && (
        <>
          {currentEval.needsReassessment && (
            <div className="border border-[var(--cf-gold)] bg-[var(--cf-warn-bg)] px-5 py-4 flex flex-wrap items-center justify-between gap-4 text-xs">
              <div className="space-y-1 text-[var(--cf-warn-text)] max-w-2xl">
                <div className="font-medium flex items-center gap-1.5 text-[var(--cf-gold-text)]">
                  <AlertTriangle className="h-4 w-4" />
                  Reassessment Recommended (Scores Reflect Prior State v
                  {currentEval.versionNumber})
                </div>
                <p className="text-[var(--cf-text-muted)]">
                  {currentEval.reassessmentReason ||
                    'This concept or its user-provided evidence was manually modified after this evaluation was completed.'}
                </p>
              </div>
              <button
                type="button"
                onClick={handleRunEvaluation}
                disabled={loadingMode !== null || reassessingCriterionId !== null}
                className="inline-flex items-center gap-2 bg-[var(--cf-gold)] px-4 py-2 font-semibold text-[var(--cf-gold-on-bg)] hover:bg-[var(--cf-gold-hover)] whitespace-nowrap"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Re-Run Full Evaluation
              </button>
            </div>
          )}

          {currentEval.researchLimitedDisclosure && (
            <div className="border border-[var(--cf-warn-border)] bg-[var(--cf-warn-bg)] px-5 py-3 text-xs text-[var(--cf-warn-text)]">
              {currentEval.researchLimitedDisclosure}
            </div>
          )}

          {/* 1. REDESIGNED EXECUTIVE EVALUATION OVERVIEW */}
          <section
            aria-label="Evaluation Overview"
            className="grid gap-5 lg:grid-cols-12 items-stretch"
          >
            {/* Left: Provisional / Overall Index + Transparent Metrics */}
            <div className="lg:col-span-5 border border-[var(--cf-border)] bg-[var(--cf-surface)] p-5 flex flex-col justify-between space-y-4">
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--cf-text-muted)] border-b border-[var(--cf-border)] pb-3">
                  <div>
                    {brief.primaryBrand || 'Focal Brand'} × {selectedConcept.partnerBrand}{' '}
                    · v{selectedConcept.versionNumber}
                  </div>
                  <div className="inline-flex items-center gap-1.5 font-mono text-[11px] text-[var(--cf-gold-soft-text)]">
                    <span>
                      {IDEATION_MODE_METADATA[inferConceptIdeationMode(selectedConcept)].shortLabel}{' '}
                      · H:{countContributionsByActor(selectedConcept).human} / AI:
                      {countContributionsByActor(selectedConcept).ai}
                    </span>
                    <ContextualHint
                      label="Human vs AI contribution split"
                      detail="H counts direct human-authored concepts, briefs, evidence, or manual edits; AI counts AI-generated proposals, expansions, or refinements on this concept."
                    />
                  </div>
                </div>

                {!hasCriterionRatings ? (
                  <div className="space-y-3">
                    <span className="inline-flex items-center gap-1.5 border border-[var(--cf-warn-border)] bg-[var(--cf-warn-bg)] px-2.5 py-1 text-[11px] uppercase tracking-wider text-[var(--cf-warn-text)]">
                      Provisional: Rubric Evaluation Pending
                    </span>
                    <div className="font-serif text-3xl font-medium text-[var(--cf-text)]">
                      Adversarial Audit Only
                    </div>
                    <p className="text-xs text-[var(--cf-text-muted)] leading-relaxed">
                      Devil’s Advocate risks are ready below. Run the grounded
                      18-subcriterion rubric evaluation to produce calibrated ratings.
                    </p>
                    <button
                      type="button"
                      onClick={handleRunEvaluation}
                      className="inline-flex items-center gap-2 bg-[var(--cf-gold)] px-4 py-2 text-xs font-semibold text-[var(--cf-gold-on-bg)] hover:bg-[var(--cf-gold-hover)]"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      Run 18-Subcriterion Evaluation
                    </button>
                  </div>
                ) : isAssessmentComplete ? (
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 border border-[var(--cf-gold)] bg-[var(--cf-gold)]/10 px-2.5 py-0.5 text-[11px] uppercase tracking-wider text-[var(--cf-gold-text)]">
                        <CheckCircle2 className="h-3 w-3" />
                        Complete Assessment
                      </span>
                      <ContextualHint
                        label="Overall score formula"
                        detail="Deterministic weighted average of all 6 complete criterion scores (each 0 to 100) using your active weights."
                      />
                    </div>
                    <div className="font-serif text-5xl font-medium tabular-nums text-[var(--cf-text)] pt-1">
                      {roundDisplayScore(scoreSummary.overallScore)}
                      <span className="text-xl text-[var(--cf-text-muted)] ml-1.5">/ 100</span>
                    </div>
                    <p className="text-xs text-[var(--cf-text-muted)]">
                      Overall Score · {ratedCount}/{totalCount} subcriteria · 100% of
                      criterion weight fully assessed.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span
                        data-testid="provisional-status-badge"
                        className="inline-flex items-center gap-1.5 border border-[var(--cf-warn-border)] bg-[var(--cf-warn-bg)] px-2.5 py-0.5 text-[11px] uppercase tracking-wider text-[var(--cf-warn-text)]"
                      >
                        <AlertTriangle className="h-3 w-3 text-[var(--cf-gold-text)]" />
                        Provisional: Incomplete Assessment
                      </span>
                      <ContextualHint
                        label="Provisional index transparency"
                        detail="When any subcriterion lacks verifiable evidence, it is scored N/A rather than zero. The provisional weighted index averages assessed criteria only and is NOT a final overall score."
                      />
                    </div>
                    <div className="pt-1">
                      <div className="text-[11px] uppercase tracking-wider text-[var(--cf-gold-text)]">
                        Provisional Weighted Index
                      </div>
                      <div className="font-serif text-5xl font-medium tabular-nums text-[var(--cf-gold-soft-text)]">
                        {scoreSummary.provisionalWeightedIndex !== null
                          ? roundDisplayScore(scoreSummary.provisionalWeightedIndex)
                          : 'N/A'}
                        {scoreSummary.provisionalWeightedIndex !== null && (
                          <span className="text-xl text-[var(--cf-text-muted)] ml-1.5">/ 100</span>
                        )}
                      </div>
                    </div>
                    <p className="text-xs text-[var(--cf-text-muted)] leading-relaxed">
                      Partial index subject to {missingCount} unrated subcriteri
                      {missingCount === 1 ? 'on' : 'a'}. Missing evidence is marked N/A
                      and never converted to zero.
                    </p>
                  </div>
                )}

                {/* Differentiated Transparency Metrics Strip */}
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] p-3">
                  <div>
                    <div className="text-[10px] uppercase tracking-wider text-[var(--cf-text-muted)]">
                      Subcriteria Assessed
                    </div>
                    <div className="font-mono text-sm tabular-nums text-[var(--cf-text)] mt-0.5">
                      {ratedCount}/{totalCount}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] uppercase tracking-wider text-[var(--cf-text-muted)]">
                      Fully Assessed Weight
                    </div>
                    <div className="font-mono text-sm tabular-nums text-[var(--cf-text)] mt-0.5">
                      {scoreSummary.completeWeightCoveragePct.toFixed(0)}%
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] uppercase tracking-wider text-[var(--cf-text-muted)]">
                      {isAssessmentComplete ? 'Overall Score' : 'Provisional Index'}
                    </div>
                    <div className="font-mono text-sm tabular-nums text-[var(--cf-gold-text)] mt-0.5">
                      {isAssessmentComplete
                        ? `${roundDisplayScore(scoreSummary.overallScore)}/100`
                        : scoreSummary.provisionalWeightedIndex !== null
                          ? `${roundDisplayScore(scoreSummary.provisionalWeightedIndex)}/100`
                          : 'N/A'}
                    </div>
                  </div>
                  <div>
                    <div className="flex items-center gap-1 text-[10px] uppercase tracking-wider text-[var(--cf-text-muted)]">
                      <span>Evidence Confidence</span>
                      <ContextualHint
                        label="Evidence confidence meaning"
                        detail="Reflects how strongly ratings are backed by verifiable sources vs. inferred or assumed hypotheses."
                      />
                    </div>
                    <div className="text-xs font-medium text-[var(--cf-gold-soft-text)] mt-1">
                      {currentEval.confidence.level}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] uppercase tracking-wider text-[var(--cf-text-muted)]">
                      Web Sources
                    </div>
                    <div className="font-mono text-sm tabular-nums text-[var(--cf-text)] mt-0.5">
                      {currentEval.sources.length}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] uppercase tracking-wider text-[var(--cf-text-muted)]">
                      User Evidence
                    </div>
                    <div className="font-mono text-sm tabular-nums text-[var(--cf-text)] mt-0.5">
                      {(selectedConcept.userEvidence || []).length}
                    </div>
                  </div>
                </div>

                {/* Collapsible Evidence Confidence Details */}
                <div className="border-t border-[var(--cf-border)] pt-3 space-y-2">
                  <button
                    type="button"
                    aria-expanded={showConfidenceDetail}
                    onClick={() => setShowConfidenceDetail((v) => !v)}
                    className="w-full flex items-center justify-between text-xs text-[var(--cf-gold-soft-text)] hover:text-[var(--cf-gold-text)]"
                  >
                    <span>Evidence Confidence Basis ({currentEval.confidence.level})</span>
                    {showConfidenceDetail ? (
                      <ChevronUp className="h-3.5 w-3.5 text-[var(--cf-text-muted)]" />
                    ) : (
                      <ChevronDown className="h-3.5 w-3.5 text-[var(--cf-text-muted)]" />
                    )}
                  </button>
                  {showConfidenceDetail && (
                    <div className="text-xs text-[var(--cf-text-muted)] leading-relaxed space-y-1 bg-[var(--cf-surface-subtle)] border border-[var(--cf-border)] p-3">
                      <p className="text-[var(--cf-text-secondary)]">{currentEval.confidence.explanation}</p>
                      {currentEval.confidence.evidenceQualityNotes && (
                        <p>{currentEval.confidence.evidenceQualityNotes}</p>
                      )}
                    </div>
                  )}
                </div>
              </div>

              <div className="border-t border-[var(--cf-border)] pt-4 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={onGoToRefinement}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] px-3 py-2 text-xs text-[var(--cf-gold-soft-text)] hover:border-[var(--cf-gold)] whitespace-nowrap"
                >
                  <GitBranch className="h-3.5 w-3.5 text-[var(--cf-gold-text)]" />
                  Refine Concept
                </button>
                <button
                  type="button"
                  onClick={onGoToStudio}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 bg-[var(--cf-gold)] px-3 py-2 text-xs font-semibold text-[var(--cf-gold-on-bg)] hover:bg-[var(--cf-gold-hover)] whitespace-nowrap"
                >
                  <Layers className="h-3.5 w-3.5" />
                  Prototype in Studio
                </button>
              </div>
            </div>

            {/* Right: Refined Radar Chart + Accessible Criterion Table */}
            <div className="lg:col-span-7 border border-[var(--cf-border)] bg-[var(--cf-surface)] p-5 flex flex-col justify-between space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h2 className="font-serif text-xl font-medium text-[var(--cf-text)]">
                    Six-Dimensional Criterion Profile
                  </h2>
                  <p className="text-xs text-[var(--cf-text-muted)]">
                    Complete (3/3) vs. Provisional (1 to 2/3) dimensions plotted 0 to 100; N/A
                    dimensions omitted.
                  </p>
                </div>
                <div className="flex items-center gap-1.5 text-[11px] font-mono text-[var(--cf-text-muted)]">
                  <span>(Sum ÷ 12) × 100</span>
                  <ContextualHint
                    label="GEO Potential definition"
                    detail="GEO Potential evaluates how discoverable the partnership could be in AI answer engines (e.g., discovery queries & citable documentation). It is a secondary hypothesis, not measured traffic."
                  />
                </div>
              </div>

              <div className="grid gap-4 md:grid-cols-12 items-center">
                <div className="md:col-span-7 space-y-2">
                  <div
                    className="h-[290px] w-full [&_.recharts-surface]:overflow-visible"
                    data-testid="evaluation-radar-chart"
                  >
                    <ResponsiveContainer width="100%" height="100%">
                      <RadarChart
                        cx="50%"
                        cy="50%"
                        outerRadius="54%"
                        margin={{ top: 20, right: 60, bottom: 20, left: 60 }}
                        data={radarChartData}
                      >
                        <PolarGrid stroke={radarColors.grid} />
                        <PolarAngleAxis
                          dataKey="shortLabel"
                          tick={(props) => {
                            const { x, y, payload, textAnchor } = props;
                            const datum = radarChartData.find(
                              (d) => d.shortLabel === payload?.value
                            );
                            const statusSuffix =
                              datum?.status === 'provisional'
                                ? 'Prov.'
                                : datum?.status === 'insufficient'
                                  ? 'N/A'
                                  : null;
                            return (
                              <g transform={`translate(${x},${y})`}>
                                <text
                                  textAnchor={textAnchor}
                                  fill={radarColors.axisLabel}
                                  fontSize={10.5}
                                  fontWeight={500}
                                  dy={statusSuffix ? -2 : 4}
                                >
                                  {payload?.value}
                                </text>
                                {statusSuffix && (
                                  <text
                                    textAnchor={textAnchor}
                                    fill={
                                      datum?.status === 'provisional'
                                        ? radarColors.provisionalText
                                        : radarColors.muted
                                    }
                                    fontSize={9}
                                    dy={10}
                                  >
                                    ({statusSuffix})
                                  </text>
                                )}
                              </g>
                            );
                          }}
                        />
                        <PolarRadiusAxis
                          angle={60}
                          domain={[0, 100]}
                          tick={{ fill: radarColors.muted, fontSize: 9.5 }}
                        />
                        <Radar
                          name={selectedConcept.conceptName}
                          dataKey="plotScore"
                          stroke={radarColors.stroke}
                          fill={radarColors.fill}
                          fillOpacity={isDark ? 0.24 : 0.28}
                          connectNulls={false}
                          dot={(dotProps) => {
                            const { cx, cy, payload, index } = dotProps;
                            if (
                              cx === undefined ||
                              cy === undefined ||
                              payload?.plotScore === null ||
                              payload?.plotScore === undefined
                            ) {
                              return <g key={`empty-${index}`} />;
                            }
                            if (payload.status === 'provisional') {
                              return (
                                <circle
                                  key={`prov-${index}`}
                                  cx={cx}
                                  cy={cy}
                                  r={5}
                                  fill={radarColors.dotCenter}
                                  stroke={radarColors.provDotStroke}
                                  strokeWidth={2.5}
                                />
                              );
                            }
                            return (
                              <circle
                                key={`comp-${index}`}
                                cx={cx}
                                cy={cy}
                                r={4.5}
                                fill={radarColors.stroke}
                                stroke={radarColors.dotCenter}
                                strokeWidth={1.5}
                              />
                            );
                          }}
                        />
                        <Tooltip content={<RadarCustomTooltip />} />
                      </RadarChart>
                    </ResponsiveContainer>
                  </div>

                  {/* Explicit Radar Legend */}
                  <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-[11px] text-[var(--cf-text-muted)]">
                    <span className="inline-flex items-center gap-1.5">
                      <span
                        className="h-2.5 w-2.5 rounded-full inline-block"
                        style={{ backgroundColor: radarColors.stroke }}
                      />
                      Complete (3/3)
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span
                        className="h-2.5 w-2.5 rounded-full border-2 inline-block"
                        style={{
                          borderColor: radarColors.provDotStroke,
                          backgroundColor: radarColors.dotCenter,
                        }}
                      />
                      Provisional (1 to 2/3)
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="font-mono text-[var(--cf-text-muted)]">×</span>
                      N/A Omitted (0/3)
                    </span>
                  </div>
                </div>

                {/* Accessible Numeric Criterion Table */}
                <div className="md:col-span-5 border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)]">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-[var(--cf-border)] text-[10px] uppercase tracking-wider text-[var(--cf-text-muted)]">
                        <th className="py-2 px-3 font-medium">Criterion</th>
                        <th className="py-2 px-2 font-medium text-right">Wt</th>
                        <th className="py-2 px-3 font-medium text-right">Score</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--cf-border)]">
                      {scoreSummary.criterionResults.map((cr) => (
                        <tr
                          key={cr.criterionId}
                          onClick={() => {
                            setActiveTab('rubric');
                            setExpandedCriteria((prev) => ({
                              ...prev,
                              [cr.criterionId]: true,
                            }));
                          }}
                          className="hover:bg-[var(--cf-surface-hover)] cursor-pointer transition-colors"
                        >
                          <td className="py-2 px-3">
                            <div className="text-[var(--cf-text)] leading-tight">
                              {SHORT_RADAR_LABELS[cr.criterionId]}
                            </div>
                            <div className="text-[10px] text-[var(--cf-text-muted)]">
                              {cr.ratedCount}/3 ·{' '}
                              {cr.status === 'complete'
                                ? 'Complete'
                                : cr.status === 'provisional'
                                  ? 'Provisional'
                                  : 'N/A'}
                            </div>
                          </td>
                          <td className="py-2 px-2 text-right font-mono tabular-nums text-[11px] text-[var(--cf-text-muted)]">
                            {cr.normalizedWeight.toFixed(0)}%
                          </td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums">
                            {cr.status === 'complete' ? (
                              <span className="text-[var(--cf-gold-text)] font-medium">
                                {roundDisplayScore(cr.completeScore)}
                              </span>
                            ) : cr.status === 'provisional' ? (
                              <span className="text-[var(--cf-gold-soft-text)]">
                                ~{roundDisplayScore(cr.provisionalScore)}
                              </span>
                            ) : (
                              <span className="text-[var(--cf-text-muted)]">N/A</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </section>

          {/* Summary-First 3-Column Takeaways (Max 3 points upfront + Expand toggle) */}
          {hasCriterionRatings && (
            <div className="grid gap-5 md:grid-cols-3 border border-[var(--cf-border)] bg-[var(--cf-surface)] p-5">
              {[
                {
                  key: 'strengths' as const,
                  title: 'Key Strategic Strengths',
                  titleColor: 'text-[var(--cf-gold-text)]',
                  textColor: 'text-[var(--cf-text)]',
                  items: currentEval.strategicStrengths,
                },
                {
                  key: 'weaknesses' as const,
                  title: 'Major Risks & Weaknesses',
                  titleColor: 'text-[var(--cf-danger-text)]',
                  textColor: 'text-[var(--cf-text-muted)]',
                  items: currentEval.strategicWeaknesses,
                },
                {
                  key: 'actions' as const,
                  title: 'Recommended Next Actions',
                  titleColor: 'text-[var(--cf-gold-text)]',
                  textColor: 'text-[var(--cf-text-secondary)]',
                  items: currentEval.recommendedValidationSteps,
                },
              ].map((col) => {
                const isOpen = expandedTakeaways[col.key];
                const visible = isOpen ? col.items : col.items.slice(0, 3);
                const hiddenCount = Math.max(0, col.items.length - 3);
                return (
                  <div key={col.key} className="space-y-2">
                    <h3 className={`text-xs uppercase tracking-wider ${col.titleColor}`}>
                      {col.title}
                    </h3>
                    {col.items.length === 0 ? (
                      <p className="text-xs text-[var(--cf-text-muted)]">None noted.</p>
                    ) : (
                      <>
                        <ul className={`space-y-1.5 text-xs leading-relaxed ${col.textColor}`}>
                          {visible.map((item, i) => (
                            <li key={i}>· {item}</li>
                          ))}
                        </ul>
                        {hiddenCount > 0 && (
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedTakeaways((prev) => ({
                                ...prev,
                                [col.key]: !prev[col.key],
                              }))
                            }
                            className="text-[11px] text-[var(--cf-gold-text)] hover:underline underline-offset-4"
                          >
                            {isOpen
                              ? 'Show fewer'
                              : `Show ${hiddenCount} more`}
                          </button>
                        )}
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* V2 Structured Section 1: Conditional Feasibility & Commercial Realism */}
          {currentEval.conditionalFeasibility && (
            <ExpandablePanel
              title="Conditional Feasibility & Commercial Realism"
              subtitle="Separates verified partner capabilities from proposed partnership assumptions, budget fit, and operational uncertainties."
              defaultOpen
              rightSummary={
                <span className="font-mono text-[11px] text-[var(--cf-gold-text)]">
                  {currentEval.conditionalFeasibility.majorCostCategories.length} cost drivers
                </span>
              }
            >
              <div className="space-y-4 text-xs" data-testid="conditional-feasibility-panel">
                <div className="grid gap-3 md:grid-cols-2">
                  <div className="border border-[var(--cf-warn-border)] bg-[var(--cf-warn-bg)] p-3.5 space-y-1">
                    <div className="text-[11px] font-medium uppercase tracking-wider text-[var(--cf-gold-text)]">
                      Budget & Timeline Fit Note
                    </div>
                    <p className="text-[var(--cf-warn-text)] leading-relaxed">
                      {currentEval.conditionalFeasibility.budgetFitNote}
                    </p>
                  </div>
                  <div className="border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] p-3.5 space-y-1">
                    <div className="text-[11px] font-medium uppercase tracking-wider text-[var(--cf-gold-text)]">
                      Verified vs. Proposed Capabilities
                    </div>
                    <p className="text-[var(--cf-text-secondary)] leading-relaxed">
                      {currentEval.conditionalFeasibility.verifiedVsProposedCapabilities}
                    </p>
                  </div>
                </div>

                <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
                  {[
                    {
                      label: 'Major Cost Categories',
                      items: currentEval.conditionalFeasibility.majorCostCategories,
                    },
                    {
                      label: 'Resource & Capability Needs',
                      items: currentEval.conditionalFeasibility.resourceAndCapabilityNeeds,
                    },
                    {
                      label: 'Largest Commercial Uncertainties',
                      items: currentEval.conditionalFeasibility.largestUncertainties,
                    },
                    {
                      label: 'Implementation Barriers',
                      items: currentEval.conditionalFeasibility.implementationBarriers,
                    },
                    {
                      label: 'Partner Execution Assumptions',
                      items: currentEval.conditionalFeasibility.partnerAssumptions,
                    },
                  ].map((blk) => (
                    <div
                      key={blk.label}
                      className="border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] p-3.5 space-y-1.5"
                    >
                      <div className="font-medium text-[var(--cf-text)]">{blk.label}</div>
                      {blk.items.length === 0 ? (
                        <p className="text-[var(--cf-text-muted)]">None noted.</p>
                      ) : (
                        <ul className="space-y-1 text-[var(--cf-text-muted)] leading-relaxed">
                          {blk.items.map((item, idx) => (
                            <li key={idx}>· {item}</li>
                          ))}
                        </ul>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </ExpandablePanel>
          )}

          {/* V2 Structured Section 2: Strategic Validation Plan */}
          {currentEval.strategicValidationPlan && (
            <ExpandablePanel
              title="Strategic Validation Plan & Assumption Tests"
              subtitle="Material assumptions paired with concrete low-cost validation tests and non-standard score calibration context."
              defaultOpen
              rightSummary={
                <span className="font-mono text-[11px] text-[var(--cf-gold-text)]">
                  {currentEval.strategicValidationPlan.lowCostValidationTests.length} tests
                </span>
              }
            >
              <div className="space-y-4 text-xs" data-testid="strategic-validation-panel">
                <div className="border border-[var(--cf-gold)]/60 bg-[var(--cf-surface-subtle)] p-3.5 space-y-1">
                  <div className="text-[11px] font-medium uppercase tracking-wider text-[var(--cf-gold-text)]">
                    Calibration & Success Threshold Context
                  </div>
                  <p className="text-[var(--cf-text-secondary)] leading-relaxed">
                    {currentEval.strategicValidationPlan.successThresholdNote}
                  </p>
                </div>

                {currentEval.strategicValidationPlan.materialAssumptions.length > 0 && (
                  <div className="border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] p-3.5 space-y-1.5">
                    <div className="font-medium text-[var(--cf-text)]">
                      Material Strategic Assumptions Requiring Proof
                    </div>
                    <ul className="grid gap-1.5 md:grid-cols-2 text-[var(--cf-text-muted)]">
                      {currentEval.strategicValidationPlan.materialAssumptions.map((a, i) => (
                        <li key={i}>· {a}</li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
                  {currentEval.strategicValidationPlan.lowCostValidationTests.map((t, idx) => (
                    <div
                      key={idx}
                      className="border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] p-3.5 space-y-2"
                    >
                      <div>
                        <div className="text-[10px] uppercase tracking-wider text-[var(--cf-gold-text)]">
                          Assumption Tested
                        </div>
                        <div className="font-medium text-[var(--cf-text)] mt-0.5">
                          {t.assumption}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] uppercase tracking-wider text-[var(--cf-text-muted)]">
                          Low-Cost Test Method
                        </div>
                        <div className="text-[var(--cf-text-secondary)] mt-0.5 leading-relaxed">
                          {t.testMethod}
                        </div>
                      </div>
                      <div className="border-t border-[var(--cf-border)] pt-1.5">
                        <div className="text-[10px] uppercase tracking-wider text-[var(--cf-gold-text)]">
                          Expected Go / No-Go Signal
                        </div>
                        <div className="text-[var(--cf-text-muted)] mt-0.5 leading-relaxed">
                          {t.expectedSignal}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </ExpandablePanel>
          )}

          {/* V2 Structured Section 3: 7-Stage Business Outcome Funnel Matrix */}
          {currentEval.businessOutcomeFramework && (
            <ExpandablePanel
              title="Business Outcome Funnel Matrix (7 Stages)"
              subtitle="Separates awareness, participation, product trial, engagement, store visits, purchase conversion, and repeat purchase indicators."
              defaultOpen
              rightSummary={
                <span className="font-mono text-[11px] text-[var(--cf-gold-text)]">
                  7 funnel stages
                </span>
              }
            >
              <div className="space-y-4 text-xs" data-testid="business-outcome-funnel">
                <div className="border border-[var(--cf-warn-border)] bg-[var(--cf-warn-bg)] p-3.5 text-[var(--cf-warn-text)] leading-relaxed">
                  <strong className="font-medium">Funnel Discipline: </strong>
                  {currentEval.businessOutcomeFramework.funnelDisciplineNote}
                </div>

                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  {[
                    {
                      stage: '01 · Awareness',
                      items: currentEval.businessOutcomeFramework.awarenessMetrics,
                    },
                    {
                      stage: '02 · Participation',
                      items: currentEval.businessOutcomeFramework.participationMetrics,
                    },
                    {
                      stage: '03 · Product Trial',
                      items: currentEval.businessOutcomeFramework.productTrialMetrics,
                    },
                    {
                      stage: '04 · Engagement',
                      items: currentEval.businessOutcomeFramework.engagementMetrics,
                    },
                    {
                      stage: '05 · Store Visits',
                      items: currentEval.businessOutcomeFramework.storeVisitMetrics,
                    },
                    {
                      stage: '06 · Purchase Conversion',
                      items: currentEval.businessOutcomeFramework.purchaseConversionMetrics,
                    },
                    {
                      stage: '07 · Repeat Purchases',
                      items: currentEval.businessOutcomeFramework.repeatPurchaseMetrics,
                    },
                  ].map((stageBlock) => (
                    <div
                      key={stageBlock.stage}
                      className="border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] p-3.5 space-y-1.5"
                    >
                      <div className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--cf-gold-text)]">
                        {stageBlock.stage}
                      </div>
                      {stageBlock.items.length === 0 ? (
                        <p className="text-[var(--cf-text-muted)]">Not defined.</p>
                      ) : (
                        <ul className="space-y-1 text-[var(--cf-text-secondary)] leading-relaxed">
                          {stageBlock.items.map((metric, idx) => (
                            <li key={idx}>· {metric}</li>
                          ))}
                        </ul>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </ExpandablePanel>
          )}

          {/* 3. ASSESSMENT COMPLETION PANEL ("What's needed to complete this assessment?") */}
          {hasCriterionRatings &&
            !isAssessmentComplete &&
            missingByCriterion.length > 0 && (
              <section
                aria-label="What's needed to complete this assessment?"
                data-testid="assessment-completion-panel"
                className="border border-[var(--cf-gold)] bg-[var(--cf-warn-bg)] p-5 sm:p-6 space-y-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--cf-border)] pb-3.5">
                  <div className="space-y-1">
                    <div className="inline-flex items-center gap-1.5 text-xs uppercase tracking-wider text-[var(--cf-gold-text)]">
                      <HelpCircle className="h-3.5 w-3.5" />
                      Assessment Gap Resolution · {missingCount} Missing Subcriteri
                      {missingCount === 1 ? 'on' : 'a'}
                    </div>
                    <h2 className="font-serif text-2xl font-medium text-[var(--cf-text)]">
                      What&apos;s needed to complete this assessment?
                    </h2>
                    <p className="text-xs text-[var(--cf-text-muted)] max-w-2xl">
                      Supply concrete commercial assumptions, partner data, or links
                      below, then reassess only the affected criterion without re-running
                      completed criteria.
                    </p>
                  </div>
                </div>

                <div className="space-y-4">
                  {missingByCriterion.map((entry) => {
                    const draft = criterionEvidenceDrafts[entry.criterionId] || {
                      title: '',
                      summary: '',
                      url: '',
                      insightType: 'user-research' as const,
                    };
                    const isReassessingThis =
                      reassessingCriterionId === entry.criterionId;

                    return (
                      <div
                        key={entry.criterionId}
                        className="border border-[var(--cf-border)] bg-[var(--cf-surface)] p-4 sm:p-5 space-y-4"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--cf-border)] pb-2.5">
                          <div>
                            <div className="text-xs font-medium text-[var(--cf-gold-text)]">
                              {entry.criterionLabel} · Weight{' '}
                              {entry.normalizedWeight.toFixed(1)}% ({entry.ratedCount}/3
                              rated)
                            </div>
                          </div>
                          <button
                            type="button"
                            disabled={
                              loadingMode !== null || reassessingCriterionId !== null
                            }
                            onClick={() => handleReassessCriterion(entry.criterionId)}
                            className="inline-flex items-center gap-1.5 border border-[var(--cf-gold)] bg-[var(--cf-surface-subtle)] px-3 py-1.5 text-[11px] font-medium text-[var(--cf-gold-soft-text)] hover:border-[var(--cf-gold)] disabled:opacity-50"
                          >
                            <RefreshCw
                              className={`h-3 w-3 text-[var(--cf-gold-text)] ${
                                isReassessingThis ? 'animate-spin' : ''
                              }`}
                            />
                            {isReassessingThis
                              ? 'Reassessing Criterion...'
                              : `Reassess ${SHORT_RADAR_LABELS[entry.criterionId]} Only`}
                          </button>
                        </div>

                        <div className="space-y-3">
                          {entry.missingSubcriteria.map((sub) => (
                            <div
                              key={sub.subcriterionId}
                              className="border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] p-3.5 space-y-2 text-xs"
                            >
                              <div className="font-medium text-[var(--cf-text)]">
                                Missing: {sub.subcriterionLabel}
                              </div>
                              <div className="grid gap-3 md:grid-cols-3 leading-relaxed">
                                <div>
                                  <div className="text-[11px] text-[var(--cf-gold-text)] font-medium mb-0.5">
                                    Why Evidence Is Unavailable
                                  </div>
                                  <p className="text-[var(--cf-text-muted)]">
                                    {sub.uncertaintyAndLimitations || sub.explanation}
                                  </p>
                                </div>
                                <div>
                                  <div className="text-[11px] text-[var(--cf-gold-soft-text)] font-medium mb-0.5">
                                    Information Required
                                  </div>
                                  {sub.materialAssumptions.length > 0 ? (
                                    <ul className="space-y-0.5 text-[var(--cf-text-muted)]">
                                      {sub.materialAssumptions.map((m: string, idx: number) => (
                                        <li key={idx}>· {m}</li>
                                      ))}
                                    </ul>
                                  ) : (
                                    <p className="text-[var(--cf-text-muted)]">
                                      Verifiable unit economics, channel margin split, or
                                      pilot cost parameters for responsible scoring.
                                    </p>
                                  )}
                                </div>
                                <div>
                                  <div className="text-[11px] text-[var(--cf-gold-text)] font-medium mb-0.5">
                                    Suggested Validation Methods
                                  </div>
                                  {sub.improvementActions.length > 0 ? (
                                    <ul className="space-y-0.5 text-[var(--cf-text-muted)]">
                                      {sub.improvementActions.map((a: string, idx: number) => (
                                        <li key={idx}>· {a}</li>
                                      ))}
                                    </ul>
                                  ) : (
                                    <p className="text-[var(--cf-text-muted)]">
                                      Supply internal commercial assumptions or attach a
                                      reference benchmark.
                                    </p>
                                  )}
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>

                        {/* Inline Supply Evidence & Targeted Criterion Reassessment */}
                        <div className="border-t border-[var(--cf-border)] pt-3 space-y-2.5">
                          <div className="text-[11px] uppercase tracking-wider text-[var(--cf-gold-text)]">
                            Supply Evidence to Complete {entry.criterionLabel}
                          </div>
                          <div className="grid gap-2.5 sm:grid-cols-3 text-xs">
                            <input
                              type="text"
                              aria-label={`Evidence title for ${entry.criterionLabel}`}
                              value={draft.title}
                              onChange={(e) =>
                                setCriterionEvidenceDrafts((prev) => ({
                                  ...prev,
                                  [entry.criterionId]: {
                                    ...draft,
                                    title: e.target.value,
                                  },
                                }))
                              }
                              placeholder="Short label (e.g., Target Pilot Economics)"
                              className="border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] px-3 py-1.5 text-[var(--cf-text)] focus:border-[var(--cf-gold)] focus:outline-none"
                            />
                            <input
                              type="url"
                              aria-label={`Reference URL for ${entry.criterionLabel}`}
                              value={draft.url}
                              onChange={(e) =>
                                setCriterionEvidenceDrafts((prev) => ({
                                  ...prev,
                                  [entry.criterionId]: {
                                    ...draft,
                                    url: e.target.value,
                                  },
                                }))
                              }
                              placeholder="Optional reference URL (https://...)"
                              className="border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] px-3 py-1.5 text-[var(--cf-text)] focus:border-[var(--cf-gold)] focus:outline-none"
                            />
                            <select
                              aria-label={`Evidence type for ${entry.criterionLabel}`}
                              value={draft.insightType}
                              onChange={(e) =>
                                setCriterionEvidenceDrafts((prev) => ({
                                  ...prev,
                                  [entry.criterionId]: {
                                    ...draft,
                                    insightType: e.target
                                      .value as UserEvidenceItem['insightType'],
                                  },
                                }))
                              }
                              className="border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] px-3 py-1.5 text-[var(--cf-text)]"
                            >
                              <option value="user-research">User / Consumer Research</option>
                              <option value="user-source">External Source Link</option>
                              <option value="strategic-insight">Strategic Hypothesis</option>
                            </select>
                          </div>
                          <AutoGrowTextarea
                            minRows={1}
                            aria-label={`Evidence detail for ${entry.criterionLabel}`}
                            value={draft.summary}
                            onChange={(e) =>
                              setCriterionEvidenceDrafts((prev) => ({
                                ...prev,
                                [entry.criterionId]: {
                                  ...draft,
                                  summary: e.target.value,
                                },
                              }))
                            }
                            placeholder="Provide target gross margin, pilot capex, licensing terms, or commercial validation data..."
                            className="w-full border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] px-3 py-2 text-xs text-[var(--cf-text)] focus:border-[var(--cf-gold)] focus:outline-none"
                          />
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <ApiEstimateNotice action="reassess-criterion" compact />
                            <button
                              type="button"
                              disabled={
                                loadingMode !== null || reassessingCriterionId !== null
                              }
                              onClick={() =>
                                handleSupplyEvidenceAndReassess(entry.criterionId)
                              }
                              className="inline-flex items-center gap-1.5 bg-[var(--cf-gold)] px-4 py-2 text-xs font-semibold text-[var(--cf-gold-on-bg)] hover:bg-[var(--cf-gold-hover)] disabled:opacity-50"
                            >
                              <Plus className="h-3.5 w-3.5" />
                              {isReassessingThis
                                ? `Reassessing ${SHORT_RADAR_LABELS[entry.criterionId]}...`
                                : `Save Evidence & Reassess ${SHORT_RADAR_LABELS[entry.criterionId]}`}
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

          {/* Progressive Disclosure Tabs */}
          <div
            role="tablist"
            aria-label="Evaluation detail views"
            className="flex flex-wrap border-b border-[var(--cf-border)]"
          >
            {[
              {
                id: 'rubric' as EvaluationTab,
                label: `18-Subcriterion Audit (${ratedCount}/${totalCount})`,
              },
              {
                id: 'advocate' as EvaluationTab,
                label: currentEval.devilsAdvocate
                  ? 'Devil’s Advocate Critique (Ready)'
                  : 'Devil’s Advocate Critique',
              },
              {
                id: 'weights-sources' as EvaluationTab,
                label: `Weights & Sources (${currentEval.sources.length})`,
              },
              ...(evaluatedComparisons.length >= 2
                ? [
                    {
                      id: 'compare' as EvaluationTab,
                      label: `Compare Concepts (${evaluatedComparisons.length})`,
                    },
                  ]
                : []),
            ].map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveTab(tab.id)}
                  className={`px-4 py-3 text-xs font-medium border-b-2 transition-colors whitespace-nowrap ${
                    active
                      ? 'border-[var(--cf-gold)] text-[var(--cf-text)]'
                      : 'border-transparent text-[var(--cf-text-muted)] hover:text-[var(--cf-text)]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* TAB 1: Summary-First Criterion Accordions + Subcriterion Evidence */}
          {activeTab === 'rubric' && (
            <div className="space-y-4">
              {!hasCriterionRatings ? (
                <div className="border border-[var(--cf-border)] bg-[var(--cf-surface)] p-8 text-center space-y-3">
                  <p className="text-sm text-[var(--cf-text-muted)]">
                    Run the grounded evaluation to unlock anchor-calibrated ratings
                    and calculations across all 18 subcriteria.
                  </p>
                  <button
                    type="button"
                    onClick={handleRunEvaluation}
                    className="bg-[var(--cf-gold)] px-5 py-2.5 text-xs font-semibold uppercase tracking-wider text-[var(--cf-gold-on-bg)] hover:bg-[var(--cf-gold-hover)]"
                  >
                    Run 18-Subcriterion Evaluation
                  </button>
                </div>
              ) : (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <p className="text-xs text-[var(--cf-text-muted)]">
                      Summary-first audit: concise subcriterion reasoning shows first;
                      expand anchors, evidence excerpts, and assumptions when needed.
                    </p>
                    <div className="flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          const targetOpen = !allCriteriaExpanded;
                          const next: Record<string, boolean> = {};
                          EVALUATION_RUBRIC.forEach((c) => {
                            next[c.id] = targetOpen;
                          });
                          setExpandedCriteria(next);
                        }}
                        className="text-xs text-[var(--cf-gold-text)] hover:underline whitespace-nowrap"
                      >
                        {allCriteriaExpanded
                          ? 'Collapse All Criteria'
                          : 'Expand All 6 Criteria'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const targetOpen = !allSubDetailsExpanded;
                          const nextCriteria: Record<string, boolean> = {};
                          EVALUATION_RUBRIC.forEach((c) => {
                            nextCriteria[c.id] = targetOpen;
                          });
                          if (targetOpen) {
                            setExpandedCriteria(nextCriteria);
                          }
                          const nextSubs: Record<string, boolean> = {};
                          allSubcriteriaIds.forEach((key) => {
                            nextSubs[key] = targetOpen;
                          });
                          setExpandedSubDetails(nextSubs);
                        }}
                        className="text-xs text-[var(--cf-gold-soft-text)] hover:underline whitespace-nowrap"
                      >
                        {allSubDetailsExpanded
                          ? 'Collapse All Subcriterion Details'
                          : 'Expand All Details'}
                      </button>
                    </div>
                  </div>

                  {EVALUATION_RUBRIC.map((rubricDef) => {
                    const criterionData = currentEval.criteria.find(
                      (c) => c.criterionId === rubricDef.id
                    );
                    const calcResult = scoreSummary.criterionResults.find(
                      (r) => r.criterionId === rubricDef.id
                    );
                    const isExpanded = Boolean(expandedCriteria[rubricDef.id]);
                    const isReassessingThis =
                      reassessingCriterionId === rubricDef.id;
                    const rawSum = criterionData
                      ? criterionData.subcriteria.reduce(
                          (acc, s) => acc + (s.rating ?? 0),
                          0
                        )
                      : 0;

                    return (
                      <div
                        key={rubricDef.id}
                        className="border border-[var(--cf-border)] bg-[var(--cf-surface)]"
                      >
                        <button
                          type="button"
                          aria-expanded={isExpanded}
                          onClick={() => toggleCriterion(rubricDef.id)}
                          className="w-full px-6 py-4 flex flex-wrap items-center justify-between gap-4 text-left hover:bg-[var(--cf-surface-hover)] transition-colors"
                        >
                          <div className="space-y-0.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-serif text-xl font-medium text-[var(--cf-text)]">
                                {rubricDef.label}
                              </span>
                              <span className="text-xs text-[var(--cf-text-muted)]">
                                · Weight {calcResult?.normalizedWeight.toFixed(1)}%
                              </span>
                              <span className="text-xs text-[var(--cf-text-muted)]">
                                · {calcResult?.ratedCount}/3 Rated
                              </span>
                            </div>
                            <p className="text-xs text-[var(--cf-text-muted)]">
                              {rubricDef.description}
                            </p>
                          </div>

                          <div className="flex items-center gap-4 shrink-0">
                            <div className="text-right">
                              {calcResult?.status === 'complete' ? (
                                <span className="font-mono text-lg tabular-nums text-[var(--cf-gold-text)]">
                                  {roundDisplayScore(calcResult.completeScore)} / 100
                                </span>
                              ) : calcResult?.status === 'provisional' ? (
                                <span className="font-mono text-sm tabular-nums text-[var(--cf-gold-soft-text)]">
                                  Provisional {roundDisplayScore(calcResult.provisionalScore)}
                                </span>
                              ) : (
                                <span className="text-xs text-[var(--cf-text-muted)]">
                                  Insufficient Evidence
                                </span>
                              )}
                            </div>
                            {isExpanded ? (
                              <ChevronUp className="h-4 w-4 text-[var(--cf-text-muted)]" />
                            ) : (
                              <ChevronDown className="h-4 w-4 text-[var(--cf-text-muted)]" />
                            )}
                          </div>
                        </button>

                        {isExpanded && criterionData && (
                          <div className="border-t border-[var(--cf-border)]">
                            <div className="bg-[var(--cf-surface-elevated)] px-6 py-2.5 border-b border-[var(--cf-border)] flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-[var(--cf-text-muted)]">
                              <span>
                                Formula: ({criterionData.subcriteria
                                  .map((s) => (s.rating === null ? 'N/A' : s.rating))
                                  .join(' + ')}
                                ) = {rawSum} / 12
                              </span>
                              <div className="flex flex-wrap items-center gap-3">
                                <span className="text-[var(--cf-gold-soft-text)]">
                                  {calcResult?.status === 'complete'
                                    ? `(${rawSum} ÷ 12) × 100 = ${roundDisplayScore(calcResult.completeScore)}`
                                    : calcResult?.status === 'provisional'
                                      ? `Partial (${calcResult.ratedCount}/3 rated) = ~${roundDisplayScore(calcResult.provisionalScore)}`
                                      : 'Withheld due to insufficient verifiable evidence'}
                                </span>
                                <button
                                  type="button"
                                  disabled={
                                    loadingMode !== null || reassessingCriterionId !== null
                                  }
                                  onClick={() => handleReassessCriterion(rubricDef.id)}
                                  className="inline-flex items-center gap-1 font-sans text-[11px] text-[var(--cf-gold-text)] hover:underline disabled:opacity-50"
                                >
                                  <RefreshCw
                                    className={`h-3 w-3 ${
                                      isReassessingThis ? 'animate-spin' : ''
                                    }`}
                                  />
                                  {isReassessingThis
                                    ? 'Reassessing...'
                                    : 'Reassess Criterion Only'}
                                </button>
                              </div>
                            </div>

                            {/* Link Concept Originality & Precedent Check directly to the Originality Criterion */}
                            {rubricDef.id === 'originality' &&
                              selectedConcept.originalityAssessment && (
                                <div
                                  data-testid="linked-originality-precedent-check"
                                  className="px-5 sm:px-6 py-3.5 bg-[var(--cf-surface-subtle)] border-b border-[var(--cf-border)] text-xs space-y-1.5"
                                >
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <span className="font-semibold text-[var(--cf-gold-text)] uppercase tracking-wider text-[11px]">
                                      Linked Originality &amp; Precedent Check (Informs Differentiation)
                                    </span>
                                    <span className="font-mono text-[10px] border border-[var(--cf-border)] bg-[var(--cf-surface)] px-2 py-0.5 text-[var(--cf-text-secondary)]">
                                      {selectedConcept.originalityAssessment.searchStatus ===
                                      'precedents-found'
                                        ? 'Precedent Identified'
                                        : selectedConcept.originalityAssessment.searchStatus ===
                                            'no-precedent-found'
                                          ? 'No Comparable Precedent Found'
                                          : 'Search Unavailable'}
                                    </span>
                                  </div>
                                  {selectedConcept.originalityAssessment.searchStatus ===
                                  'no-precedent-found' ? (
                                    <p className="text-[var(--cf-text)]">
                                      No comparable precedent found in the available search
                                      results. Absence of retrieved precedent does not prove
                                      global novelty and should be verified independently.
                                    </p>
                                  ) : selectedConcept.originalityAssessment.searchStatus ===
                                    'search-unavailable' ? (
                                    <p className="text-[var(--cf-warn-text)]">
                                      Precedent search was unavailable or returned no
                                      verifiable results. Originality cannot be confirmed from
                                      web precedent checks alone.
                                    </p>
                                  ) : (
                                    <div className="grid gap-2 md:grid-cols-3 text-[11px]">
                                      <div>
                                        <span className="font-medium text-[var(--cf-text)]">
                                          Closest Comparable:{' '}
                                        </span>
                                        <span className="text-[var(--cf-text-secondary)]">
                                          {selectedConcept.originalityAssessment.closestComparable}
                                        </span>
                                      </div>
                                      <div>
                                        <span className="font-medium text-[var(--cf-text)]">
                                          Meaningful Differences:{' '}
                                        </span>
                                        <span className="text-[var(--cf-text-secondary)]">
                                          {selectedConcept.originalityAssessment.meaningfulDifferences}
                                        </span>
                                      </div>
                                      <div>
                                        <span className="font-medium text-[var(--cf-text)]">
                                          Remaining Uncertainty:{' '}
                                        </span>
                                        <span className="text-[var(--cf-text-muted)]">
                                          {selectedConcept.originalityAssessment.remainingUncertainty}
                                        </span>
                                      </div>
                                    </div>
                                  )}
                                </div>
                              )}

                            <div className="divide-y divide-[var(--cf-border)]">
                              {criterionData.subcriteria.map((sub) => {
                                const detailKey = `${criterionData.criterionId}:${sub.subcriterionId}`;
                                const isDetailOpen = Boolean(
                                  expandedSubDetails[detailKey]
                                );

                                return (
                                  <div
                                    key={sub.subcriterionId}
                                    className="p-5 sm:p-6 space-y-3"
                                  >
                                    <div className="flex flex-wrap items-start justify-between gap-4">
                                      <div className="space-y-1 max-w-2xl">
                                        <div className="text-xs text-[var(--cf-gold-text)]">
                                          {sub.evidenceClassification}
                                          {sub.sourceIds.length > 0 &&
                                            ` · ${sub.sourceIds.join(', ')}`}
                                        </div>
                                        <h4 className="text-base font-medium text-[var(--cf-text)]">
                                          {sub.subcriterionLabel}
                                        </h4>
                                      </div>

                                      <div className="text-right shrink-0">
                                        <div className="font-mono text-base sm:text-lg tabular-nums text-[var(--cf-gold-soft-text)]">
                                          {sub.rating === null
                                            ? 'N/A'
                                            : `${sub.rating} / 4 · ${RATING_LABELS[sub.rating]}`}
                                        </div>
                                      </div>
                                    </div>

                                    {/* Concise Summary-First Reasoning */}
                                    <p className="text-xs sm:text-sm leading-relaxed text-[var(--cf-text)]">
                                      {sub.explanation}
                                    </p>

                                    <InlineSourceLinks
                                      sourceIds={sub.sourceIds}
                                      sources={currentEval.sources}
                                    />

                                    <div>
                                      <button
                                        type="button"
                                        aria-expanded={isDetailOpen}
                                        onClick={() => toggleSubDetail(detailKey)}
                                        className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[var(--cf-gold-text)] hover:text-[var(--cf-gold-soft-text)]"
                                      >
                                        {isDetailOpen
                                          ? 'Hide anchor, full evidence & assumptions'
                                          : 'Inspect anchor, supporting/contradictory evidence & assumptions'}
                                        {isDetailOpen ? (
                                          <ChevronUp className="h-3.5 w-3.5" />
                                        ) : (
                                          <ChevronDown className="h-3.5 w-3.5" />
                                        )}
                                      </button>
                                    </div>

                                    {isDetailOpen && (
                                      <div className="border-t border-[var(--cf-border)] pt-3 space-y-3">
                                        <div className="text-xs text-[var(--cf-text-muted)] bg-[var(--cf-surface-subtle)] border border-[var(--cf-border)] p-3">
                                          <span className="text-[var(--cf-gold-soft-text)] font-medium">
                                            Selected Anchor:{' '}
                                          </span>
                                          {sub.selectedAnchorText}
                                        </div>

                                        {sub.evidenceQuality && (
                                          <div
                                            data-testid={`evidence-quality-${sub.subcriterionId}`}
                                            className="border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] p-3.5 space-y-2.5 text-xs"
                                          >
                                            <div className="flex flex-wrap items-center justify-between gap-2">
                                              <span className="font-medium text-[var(--cf-gold-text)]">
                                                Evidence Quality Assessment (6 Factors)
                                              </span>
                                              <div className="flex flex-wrap items-center gap-2">
                                                <span className="border border-[var(--cf-border)] bg-[var(--cf-surface)] px-2 py-0.5 font-mono text-[10px] text-[var(--cf-text)]">
                                                  Strength: {sub.evidenceQuality.overallStrength}
                                                </span>
                                                {sub.evidenceQuality.highScoreCappedByEvidence && (
                                                  <span className="border border-[var(--cf-warn-border)] bg-[var(--cf-warn-bg)] px-2 py-0.5 font-mono text-[10px] text-[var(--cf-warn-text)]">
                                                    High Score Capped by Evidence Quality
                                                  </span>
                                                )}
                                              </div>
                                            </div>
                                            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 text-[11px]">
                                              <div>
                                                <span className="font-medium text-[var(--cf-text)]">
                                                  Authority:{' '}
                                                </span>
                                                <span className="text-[var(--cf-text-muted)]">
                                                  {sub.evidenceQuality.sourceAuthority}
                                                </span>
                                              </div>
                                              <div>
                                                <span className="font-medium text-[var(--cf-text)]">
                                                  Relevance:{' '}
                                                </span>
                                                <span className="text-[var(--cf-text-muted)]">
                                                  {sub.evidenceQuality.relevance}
                                                </span>
                                              </div>
                                              <div>
                                                <span className="font-medium text-[var(--cf-text)]">
                                                  Independence &amp; Bias:{' '}
                                                </span>
                                                <span className="text-[var(--cf-text-muted)]">
                                                  {sub.evidenceQuality.independenceAndBias}
                                                </span>
                                              </div>
                                              <div>
                                                <span className="font-medium text-[var(--cf-text)]">
                                                  Recency:{' '}
                                                </span>
                                                <span className="text-[var(--cf-text-muted)]">
                                                  {sub.evidenceQuality.recency}
                                                </span>
                                              </div>
                                              <div>
                                                <span className="font-medium text-[var(--cf-text)]">
                                                  Corroboration:{' '}
                                                </span>
                                                <span className="text-[var(--cf-text-muted)]">
                                                  {sub.evidenceQuality.corroboration}
                                                </span>
                                              </div>
                                              <div>
                                                <span className="font-medium text-[var(--cf-text)]">
                                                  Directness:{' '}
                                                </span>
                                                <span className="text-[var(--cf-text-muted)]">
                                                  {sub.evidenceQuality.directness}
                                                </span>
                                              </div>
                                            </div>
                                            {sub.evidenceQuality.summary && (
                                              <p className="text-[11px] text-[var(--cf-text-secondary)] border-t border-[var(--cf-border)] pt-2">
                                                {sub.evidenceQuality.summary}
                                              </p>
                                            )}
                                          </div>
                                        )}

                                        <div className="grid gap-4 md:grid-cols-2 text-xs leading-relaxed">
                                          <div className="space-y-1">
                                            <div className="text-[var(--cf-gold-text)] font-medium">
                                              Supporting Evidence
                                            </div>
                                            <p className="text-[var(--cf-text-muted)]">
                                              {sub.supportingEvidence}
                                            </p>
                                          </div>
                                          <div className="space-y-1">
                                            <div className="text-[var(--cf-gold-soft-text)] font-medium">
                                              Contradictory Evidence
                                            </div>
                                            <p className="text-[var(--cf-text-muted)]">
                                              {sub.contradictoryEvidence}
                                            </p>
                                          </div>
                                          <div className="space-y-1">
                                            <div className="text-[var(--cf-gold-soft-text)] font-medium">
                                              Uncertainty & Limitations
                                            </div>
                                            <p className="text-[var(--cf-text-muted)]">
                                              {sub.uncertaintyAndLimitations}
                                            </p>
                                          </div>
                                          <div className="space-y-1">
                                            <div className="text-[var(--cf-gold-soft-text)] font-medium">
                                              Material Assumptions
                                            </div>
                                            <p className="text-[var(--cf-text-muted)]">
                                              {sub.materialAssumptions.join(' · ') ||
                                                'None noted'}
                                            </p>
                                          </div>
                                        </div>

                                        {sub.improvementActions.length > 0 && (
                                          <div className="text-xs border-t border-[var(--cf-border)] pt-2">
                                            <span className="text-[var(--cf-gold-text)] font-medium">
                                              Actions to Improve Score / Confidence:{' '}
                                            </span>
                                            <span className="text-[var(--cf-text-muted)]">
                                              {sub.improvementActions.join(' · ')}
                                            </span>
                                          </div>
                                        )}
                                      </div>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </>
              )}
            </div>
          )}

          {/* TAB 2: Strategic Devil's Advocate Panel */}
          {activeTab === 'advocate' && (
            <section className="border border-[var(--cf-danger-border)] bg-[var(--cf-surface)] p-6 sm:p-8 space-y-6">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--cf-border)] pb-4">
                <div className="space-y-1">
                  <span className="text-xs uppercase tracking-[0.18em] text-[var(--cf-danger-text)]">
                    Separate Adversarial Challenge Pass
                  </span>
                  <h2 className="font-serif text-3xl font-medium text-[var(--cf-text)]">
                    Strategic Devil’s Advocate Critique
                  </h2>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {currentEval.devilsAdvocate && (
                    <button
                      type="button"
                      onClick={() => setExpandAllAdvocate((v) => !v)}
                      className="border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] px-3 py-2 text-xs text-[var(--cf-gold-soft-text)] hover:border-[var(--cf-gold)]"
                    >
                      {expandAllAdvocate ? 'Collapse Long Lists' : 'Expand All Risks'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleRunDevilsAdvocate}
                    disabled={loadingMode !== null}
                    className="border border-[var(--cf-danger-border)] bg-[var(--cf-danger-bg)] px-4 py-2 text-xs font-medium text-[var(--cf-danger-text)] hover:bg-[var(--cf-danger-hover)]"
                  >
                    {currentEval.devilsAdvocate
                      ? 'Re-Run Adversarial Critique'
                      : 'Run Devil’s Advocate Pass'}
                  </button>
                </div>
              </div>

              {!currentEval.devilsAdvocate ? (
                <p className="text-sm text-[var(--cf-text-muted)]">
                  Run a distinct adversarial pass to actively challenge brand
                  dilution, capability gaps (with licensing/outsourcing pathways),
                  commercial weaknesses, and unsupported GEO claims.
                </p>
              ) : (
                <div className="space-y-6">
                  <p className="text-xs text-[var(--cf-gold-soft-text)] border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] px-4 py-2.5">
                    {currentEval.devilsAdvocate.disclaimer}
                  </p>

                  <div className="grid gap-6 md:grid-cols-2">
                    <div className="border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] p-5 space-y-2">
                      <h3 className="text-xs uppercase tracking-wider text-[var(--cf-gold-text)]">
                        Strongest Arguments FOR Proceeding
                      </h3>
                      <ul className="space-y-1.5 text-xs leading-relaxed text-[var(--cf-text)]">
                        {(expandAllAdvocate
                          ? currentEval.devilsAdvocate.strongestArgumentsFor
                          : currentEval.devilsAdvocate.strongestArgumentsFor.slice(0, 3)
                        ).map((arg, i) => (
                          <li key={i}>· {arg}</li>
                        ))}
                      </ul>
                    </div>

                    <div className="border border-[var(--cf-danger-border)] bg-[var(--cf-danger-bg)] p-5 space-y-2">
                      <h3 className="text-xs uppercase tracking-wider text-[var(--cf-danger-text)]">
                        Strongest Arguments AGAINST Proceeding
                      </h3>
                      <ul className="space-y-1.5 text-xs leading-relaxed text-[var(--cf-text)]">
                        {(expandAllAdvocate
                          ? currentEval.devilsAdvocate.strongestArgumentsAgainst
                          : currentEval.devilsAdvocate.strongestArgumentsAgainst.slice(
                              0,
                              3
                            )
                        ).map((arg, i) => (
                          <li key={i}>· {arg}</li>
                        ))}
                      </ul>
                    </div>
                  </div>

                  <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3 text-xs">
                    {[
                      {
                        title: 'Brand Dilution Risks',
                        items: currentEval.devilsAdvocate.brandDilutionRisks,
                      },
                      {
                        title: 'Consumer Rejection Risks',
                        items: currentEval.devilsAdvocate.consumerRejectionRisks,
                      },
                      {
                        title: 'Strategic Contradictions',
                        items: currentEval.devilsAdvocate.strategicContradictions,
                      },
                      {
                        title: 'Implementation & Reputational Barriers',
                        items: [
                          ...currentEval.devilsAdvocate.implementationBarriers,
                          ...currentEval.devilsAdvocate.reputationalRisks,
                        ],
                      },
                      {
                        title: 'Commercial Weaknesses',
                        items: currentEval.devilsAdvocate.commercialWeaknesses,
                      },
                      {
                        title: 'Unsupported GEO Assumptions',
                        items: currentEval.devilsAdvocate.unsupportedGeoAssumptions,
                      },
                    ].map((block) => (
                      <ExpandablePanel
                        key={block.title}
                        title={block.title}
                        open={expandAllAdvocate ? true : undefined}
                        rightSummary={
                          <span className="font-mono text-[11px] text-[var(--cf-text-muted)]">
                            {block.items.length}
                          </span>
                        }
                      >
                        <ul className="space-y-1.5 text-xs text-[var(--cf-text-muted)] leading-relaxed">
                          {block.items.length === 0 ? (
                            <li>None noted.</li>
                          ) : (
                            block.items.map((item, idx) => <li key={idx}>· {item}</li>)
                          )}
                        </ul>
                      </ExpandablePanel>
                    ))}
                  </div>

                  {currentEval.devilsAdvocate.capabilityGapsAndMitigationPaths
                    .length > 0 && (
                    <div className="border-t border-[var(--cf-border)] pt-5 space-y-3">
                      <h3 className="text-xs uppercase tracking-wider text-[var(--cf-gold-text)]">
                        Capability Gaps & Realistic Mitigation Pathways
                      </h3>
                      <div className="grid gap-3 md:grid-cols-2">
                        {currentEval.devilsAdvocate.capabilityGapsAndMitigationPaths.map(
                          (g, i) => (
                            <div
                              key={i}
                              className="border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] p-4 text-xs space-y-1"
                            >
                              <div className="font-medium text-[var(--cf-text)]">
                                Gap: {g.gap}
                              </div>
                              <div className="text-[var(--cf-text-muted)]">
                                Mitigation: {g.mitigationOptions}
                              </div>
                            </div>
                          )
                        )}
                      </div>
                    </div>
                  )}

                  {currentEval.devilsAdvocate.researchDisclosure && (
                    <div className="border border-[var(--cf-warn-border)] bg-[var(--cf-warn-bg)] px-4 py-2.5 text-xs text-[var(--cf-warn-text)]">
                      {currentEval.devilsAdvocate.researchDisclosure}
                    </div>
                  )}

                  <div className="border-t border-[var(--cf-border)] pt-5 space-y-2.5">
                    <h3 className="text-xs uppercase tracking-wider text-[var(--cf-gold-text)]">
                      Adversarial Web Grounding Sources (
                      {currentEval.devilsAdvocate.sources.length})
                    </h3>
                    {currentEval.devilsAdvocate.sources.length === 0 ? (
                      <p className="text-xs text-[var(--cf-text-muted)]">
                        No external web URLs retrieved for this adversarial challenge pass.
                      </p>
                    ) : (
                      <SourceCardList
                        sources={currentEval.devilsAdvocate.sources}
                        compact
                      />
                    )}
                  </div>
                </div>
              )}
            </section>
          )}

          {/* TAB 3: Weights & Grounding Sources */}
          {activeTab === 'weights-sources' && (
            <div className="grid gap-6 lg:grid-cols-12">
              <div className="lg:col-span-5 border border-[var(--cf-border)] bg-[var(--cf-surface)] p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="font-serif text-xl font-medium text-[var(--cf-text)]">
                      Configurable Criterion Weights
                    </h2>
                    <p className="text-[11px] text-[var(--cf-text-muted)]">
                      Normalized to 100%. Underlying ratings remain untouched.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onUpdateWeights({ ...DEFAULT_CRITERION_WEIGHTS })}
                    title="Reset to default weights"
                    className="inline-flex items-center gap-1 border border-[var(--cf-border)] px-2.5 py-1 text-[11px] text-[var(--cf-text-muted)] hover:text-[var(--cf-text)]"
                  >
                    <RotateCcw className="h-3 w-3" />
                    Default
                  </button>
                </div>

                <div className="space-y-3">
                  {scoreSummary.criterionResults.map((cr) => (
                    <div key={cr.criterionId} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <label
                          htmlFor={`weight-${cr.criterionId}`}
                          className="text-[var(--cf-text)]"
                        >
                          {cr.criterionLabel}
                        </label>
                        <span className="font-mono tabular-nums text-[var(--cf-gold-text)]">
                          {cr.normalizedWeight.toFixed(1)}%
                        </span>
                      </div>
                      <input
                        id={`weight-${cr.criterionId}`}
                        type="range"
                        min={0}
                        max={60}
                        step={5}
                        value={weights[cr.criterionId]}
                        onChange={(e) =>
                          handleWeightChange(cr.criterionId, Number(e.target.value))
                        }
                        className="w-full accent-[var(--cf-gold)]"
                      />
                    </div>
                  ))}
                </div>
              </div>

              <div className="lg:col-span-7 border border-[var(--cf-border)] bg-[var(--cf-surface)] p-6 space-y-4">
                <div className="space-y-1">
                  <h3 className="text-xs uppercase tracking-wider text-[var(--cf-gold-text)]">
                    Independently Researched Grounding Sources (Google Search:{' '}
                    {currentEval.sources.length})
                  </h3>
                  <p className="text-[11px] text-[var(--cf-text-muted)]">
                    Verified sources extracted cleanly from search grounding, kept
                    distinct from user-supplied notes.
                  </p>
                </div>
                {currentEval.sources.length === 0 ? (
                  <p className="text-xs text-[var(--cf-text-muted)]">
                    No external web URLs retrieved for this evaluation run.
                  </p>
                ) : (
                  <SourceCardList sources={currentEval.sources} />
                )}
              </div>
            </div>
          )}

          {/* TAB 4: Side-by-Side Comparison Matrix */}
          {activeTab === 'compare' && evaluatedComparisons.length >= 2 && (
            <section className="border border-[var(--cf-border)] bg-[var(--cf-surface)] p-6 space-y-4 overflow-x-auto">
              <div className="space-y-1">
                <h2 className="font-serif text-2xl font-medium text-[var(--cf-text)]">
                  Side-by-Side Collaboration Comparison
                </h2>
                <p className="text-xs text-[var(--cf-text-muted)]">
                  Scores reflect active criterion weights. Incomplete assessments display
                  their provisional index separately and are never ranked definitively.
                </p>
              </div>
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-[var(--cf-border)] text-[var(--cf-text-muted)]">
                    <th className="py-2.5 pr-4 font-medium">Concept</th>
                    {EVALUATION_RUBRIC.map((r) => (
                      <th key={r.id} className="py-2.5 px-3 font-medium text-right">
                        {SHORT_RADAR_LABELS[r.id]}
                      </th>
                    ))}
                    <th className="py-2.5 px-3 font-medium text-right">
                      Overall / Prov.
                    </th>
                    <th className="py-2.5 pl-3 font-medium text-right">
                      Confidence
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--cf-border)]">
                  {evaluatedComparisons.map(({ concept, evaluation, summary }) => (
                    <tr
                      key={concept.id}
                      className={`hover:bg-[var(--cf-surface-hover)] cursor-pointer ${
                        concept.id === selectedConcept.id ? 'bg-[var(--cf-surface-hover)]' : ''
                      }`}
                      onClick={() => onSelectActiveConcept(concept.id)}
                    >
                      <td className="py-3 pr-4">
                        <div className="font-medium text-[var(--cf-text)]">
                          {concept.conceptName}
                        </div>
                        <div className="text-[var(--cf-text-muted)]">
                          {concept.partnerBrand} · {summary.ratedSubcriteriaCount}/18
                          assessed
                          {evaluation.needsReassessment && ' · Reassessment Needed'}
                        </div>
                      </td>
                      {summary.criterionResults.map((cr) => (
                        <td
                          key={cr.criterionId}
                          className="py-3 px-3 text-right font-mono tabular-nums text-[var(--cf-gold-soft-text)]"
                        >
                          {cr.status === 'complete'
                            ? roundDisplayScore(cr.completeScore)
                            : cr.status === 'provisional'
                              ? `~${roundDisplayScore(cr.provisionalScore)}`
                              : 'N/A'}
                        </td>
                      ))}
                      <td className="py-3 px-3 text-right font-mono tabular-nums font-medium text-[var(--cf-gold-text)]">
                        {summary.overallStatus === 'complete'
                          ? roundDisplayScore(summary.overallScore)
                          : summary.provisionalWeightedIndex !== null
                            ? `Prov. ${roundDisplayScore(summary.provisionalWeightedIndex)}`
                            : 'Incomplete'}
                      </td>
                      <td className="py-3 pl-3 text-right text-[var(--cf-text-muted)]">
                        {evaluation.confidence.level}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}
        </>
      )}

      <WorkflowFooterNav
        backLabel="Back to Ideate"
        onBack={onGoToIdeation}
        secondaryAction={{
          label: 'Skip to Prototype',
          onClick: onGoToStudio,
        }}
        continueLabel="Continue to Refine"
        onContinue={onGoToRefinement}
        helperText="Optional: skip straight to Concept Studio to build a Service Blueprint & GEO plan."
      />
    </div>
  );
}

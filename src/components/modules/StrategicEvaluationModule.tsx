import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  GitBranch,
  Layers,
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
  UserEvidenceItem,
} from '../../core/types';
import {
  apiDevilsAdvocate,
  apiEvaluateConcept,
  ApiClientError,
} from '../../services/apiClient';
import { AiLoadingPanel, ErrorBanner } from '../ErrorBanner';
import { UserEvidenceManager } from '../UserEvidenceManager';
import {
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
}

type EvaluationTab = 'rubric' | 'advocate' | 'weights-sources' | 'compare';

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
}: StrategicEvaluationModuleProps) {
  const [loadingMode, setLoadingMode] = useState<'evaluate' | 'advocate' | null>(null);
  const [error, setError] = useState<ApiClientError | Error | string | null>(null);
  const [activeTab, setActiveTab] = useState<EvaluationTab>('rubric');
  const [expandedCriteria, setExpandedCriteria] = useState<Record<string, boolean>>({
    brandCompatibility: true,
  });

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

  const ratedSubcriteriaCount = useMemo(() => {
    if (!currentEval) return 0;
    return currentEval.criteria.reduce(
      (sum, c) => sum + c.subcriteria.filter((s) => s.rating !== null).length,
      0
    );
  }, [currentEval]);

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

  if (activeConcepts.length === 0) {
    return (
      <div className="space-y-8">
        <WorkflowStageHeader
          stageLabel="Stage 03 · Evaluate"
          title="Strategic Assessment Dashboard"
          description="Apply anchor-calibrated 18-subcriterion scoring, deterministic weighted aggregation, and adversarial Devil’s Advocate critique."
        />
        <div className="border border-[#2C2A27] bg-[#1B1B1B] p-12 text-center space-y-4">
          <h2 className="font-serif text-2xl font-medium text-[#F3F0E9]">
            No Concepts Ready for Evaluation
          </h2>
          <p className="mx-auto max-w-lg text-sm text-[#A09D96]">
            Generate a collaboration portfolio or author a Human-Led concept in
            Ideate first—then evaluate it immediately here.
          </p>
          <button
            type="button"
            onClick={onGoToIdeation}
            className="inline-flex items-center gap-2 bg-[#C6A66B] px-5 py-2.5 text-xs font-semibold uppercase tracking-wider text-[#101010]"
          >
            Go to Ideate
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    );
  }

  const nextActionHint = !currentEval || currentEval.criteria.length === 0
    ? `Run Grounded Evaluation on "${selectedConcept?.conceptName}" to audit all 18 rubric subcriteria.`
    : currentEval.needsReassessment
      ? 'Concept or user evidence changed after scoring—re-run evaluation to reflect the latest specification.'
      : !currentEval.devilsAdvocate
        ? 'Inspect criterion scores below, run Devil’s Advocate critique, or proceed to Refine / Prototype.'
        : 'Evaluation and adversarial audit complete—continue to Refine to strengthen weak criteria or Prototype in Concept Studio.';

  const hasCriterionRatings = Boolean(currentEval && currentEval.criteria.length > 0);

  return (
    <div className="space-y-5">
      <WorkflowStageHeader
        stageLabel="Stage 03 · Evaluate"
        title="Strategic Assessment Dashboard"
        description="Every subcriterion is rated 0–4 or N/A against explicit scoring anchors. Numerical scores are calculated deterministically in code, and missing evidence is never treated as zero."
        nextActionHint={nextActionHint}
        rightControls={
          <>
            <select
              aria-label="Select concept to evaluate"
              value={selectedConcept?.id || ''}
              onChange={(e) => onSelectActiveConcept(e.target.value)}
              className="border border-[#2C2A27] bg-[#1B1B1B] px-3.5 py-2.5 text-xs text-[#F3F0E9] max-w-sm focus:border-[#C6A66B] focus:outline-none"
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
                  disabled={loadingMode !== null || !selectedConcept}
                  className="inline-flex items-center gap-2 bg-[#C6A66B] px-5 py-2.5 text-xs font-semibold uppercase tracking-wider text-[#101010] hover:bg-[#E4D4B5] disabled:opacity-50 whitespace-nowrap"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  {hasCriterionRatings ? 'Re-Run Evaluation' : 'Run Evaluation'}
                </button>

                <button
                  type="button"
                  onClick={handleRunDevilsAdvocate}
                  disabled={loadingMode !== null || !selectedConcept}
                  className="inline-flex items-center gap-2 border border-[#8B3A3A] bg-[#1F1515] px-4 py-2.5 text-xs font-medium text-[#E07A7A] hover:bg-[#2A1B1B] disabled:opacity-50 whitespace-nowrap"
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
          onDismiss={() => setError(null)}
        />
      )}

      {loadingMode === 'evaluate' && (
        <AiLoadingPanel
          title="Conducting Grounded Evidence-Based Evaluation"
          stageDescription={`Researching "${selectedConcept?.partnerBrand}" capabilities, precedent collaborations, and consumer demand before applying all 18 rubric anchors.`}
          substeps={[
            'Searching for supporting AND contradictory web evidence',
            'Rating 18 subcriteria (0–4 or N/A) with explicit anchors',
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

      {/* User-Provided Concept Evidence (Collapsible to reduce scroll clutter) */}
      {selectedConcept && loadingMode !== 'evaluate' && (
        <ExpandablePanel
          title="Concept-Specific User Research, URLs & Strategic Insights"
          subtitle="Optional strategist-supplied evidence factored into evaluation and kept distinct from Google Search sources."
          rightSummary={
            <span className="font-mono text-[11px] text-[#E4D4B5]">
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
            subheading="Editing user evidence after scoring automatically triggers a reassessment reminder."
          />
        </ExpandablePanel>
      )}

      {/* Pre-Evaluation Empty State */}
      {!currentEval && loadingMode !== 'evaluate' && selectedConcept && (
        <div className="border border-[#2C2A27] bg-[#1B1B1B] p-10 text-center space-y-4">
          <div className="text-xs text-[#C6A66B]">
            {brief.primaryBrand || 'Focal Brand'} × {selectedConcept.partnerBrand} ·{' '}
            {selectedConcept.riskTier} Tier ·{' '}
            {IDEATION_MODE_METADATA[inferConceptIdeationMode(selectedConcept)].shortLabel}
          </div>
          <h2 className="font-serif text-2xl font-medium text-[#F3F0E9]">
            {selectedConcept.conceptName}
          </h2>
          <p className="mx-auto max-w-xl text-sm text-[#A09D96]">
            {selectedConcept.description}
          </p>
          <div className="flex flex-wrap justify-center gap-3 pt-1">
            <button
              type="button"
              onClick={handleRunEvaluation}
              className="inline-flex items-center gap-2 bg-[#C6A66B] px-6 py-3 text-xs font-semibold uppercase tracking-wider text-[#101010]"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Run Grounded 18-Subcriterion Evaluation
            </button>
            <button
              type="button"
              onClick={handleRunDevilsAdvocate}
              className="inline-flex items-center gap-2 border border-[#8B3A3A] bg-[#1F1515] px-5 py-3 text-xs font-medium text-[#E07A7A] hover:bg-[#2A1B1B]"
            >
              <ShieldAlert className="h-3.5 w-3.5" />
              Run Devil’s Advocate Pass
            </button>
          </div>
        </div>
      )}

      {/* Evaluation Overview + Progressive Tabs */}
      {currentEval && scoreSummary && selectedConcept && (
        <>
          {currentEval.needsReassessment && (
            <div className="border border-[#C6A66B] bg-[#1D1912] px-5 py-4 flex flex-wrap items-center justify-between gap-4 text-xs">
              <div className="space-y-1 text-[#E4D4B5] max-w-2xl">
                <div className="font-medium flex items-center gap-1.5 text-[#C6A66B]">
                  <AlertTriangle className="h-4 w-4" />
                  Reassessment Required (Scores Reflect Prior Specification v
                  {currentEval.versionNumber})
                </div>
                <p className="text-[#A09D96]">
                  {currentEval.reassessmentReason ||
                    'This concept or its user-provided evidence was manually modified after this evaluation was completed.'}
                </p>
              </div>
              <button
                type="button"
                onClick={handleRunEvaluation}
                disabled={loadingMode !== null}
                className="inline-flex items-center gap-2 bg-[#C6A66B] px-4 py-2 font-semibold text-[#101010] hover:bg-[#E4D4B5] whitespace-nowrap"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Re-Run Evaluation on v{selectedConcept.versionNumber}
              </button>
            </div>
          )}

          {currentEval.researchLimitedDisclosure && (
            <div className="border border-[#8A6D3B] bg-[#1D1912] px-5 py-3 text-xs text-[#E4D4B5]">
              {currentEval.researchLimitedDisclosure}
            </div>
          )}

          {/* FOCUSED EVALUATION OVERVIEW */}
          <section
            aria-label="Evaluation Overview"
            className="grid gap-5 lg:grid-cols-12 items-stretch"
          >
            {/* Left: Overall Score, Confidence, Evidence Coverage, Recommended Actions */}
            <div className="lg:col-span-5 border border-[#2C2A27] bg-[#1B1B1B] p-5 flex flex-col justify-between space-y-4">
              <div className="space-y-4">
                <div className="text-xs text-[#A09D96] border-b border-[#2C2A27] pb-3 space-y-1">
                  <div>
                    {brief.primaryBrand || 'Focal Brand'} × {selectedConcept.partnerBrand}{' '}
                    · v{selectedConcept.versionNumber} · Rubric {scoreSummary.rubricVersion}
                  </div>
                  <div className="font-mono text-[11px] text-[#E4D4B5]">
                    {IDEATION_MODE_METADATA[inferConceptIdeationMode(selectedConcept)].shortLabel}{' '}
                    · H:{countContributionsByActor(selectedConcept).human} / AI:
                    {countContributionsByActor(selectedConcept).ai}
                  </div>
                </div>

                {!hasCriterionRatings ? (
                  <div className="space-y-3">
                    <div className="text-xs uppercase tracking-wider text-[#E4D4B5]">
                      Adversarial Critique Only · Formal Rubric Pending
                    </div>
                    <div className="font-serif text-3xl font-medium text-[#F3F0E9]">
                      Incomplete
                    </div>
                    <p className="text-xs text-[#A09D96] leading-relaxed">
                      Devil’s Advocate risks are available in the tab below. Run
                      the 18-subcriterion grounded evaluation to generate rubric
                      ratings and deterministic scores.
                    </p>
                    <button
                      type="button"
                      onClick={handleRunEvaluation}
                      className="inline-flex items-center gap-2 bg-[#C6A66B] px-4 py-2 text-xs font-semibold text-[#101010]"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      Run 18-Subcriterion Evaluation
                    </button>
                  </div>
                ) : scoreSummary.overallStatus === 'complete' ? (
                  <div>
                    <div className="flex items-center gap-1.5 text-xs uppercase tracking-wider text-[#C6A66B]">
                      <span>Weighted Composite Score</span>
                      <ContextualHint
                        label="Composite score calculation"
                        detail="Computed deterministically as the weighted average of all 6 criterion scores (each 0–100) using your active criterion weights."
                      />
                    </div>
                    <div className="font-serif text-5xl font-medium tabular-nums text-[#F3F0E9] mt-1">
                      {roundDisplayScore(scoreSummary.overallScore)}
                      <span className="text-xl text-[#A09D96] ml-1">/ 100</span>
                    </div>
                    <p className="text-xs text-[#A09D96] mt-1">
                      100% weighted criteria coverage · Deterministic math
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <div className="flex items-center gap-1.5 text-xs uppercase tracking-wider text-[#E4D4B5]">
                      <span>Incomplete Assessment</span>
                      <ContextualHint
                        label="Why this assessment is incomplete"
                        detail="When any subcriterion lacks verifiable evidence, it is marked N/A rather than zero. Weighted totals are withheld as Incomplete whenever criteria remain unassessed."
                      />
                    </div>
                    <div className="font-serif text-3xl font-medium text-[#F3F0E9]">
                      Incomplete
                    </div>
                    <p className="text-xs text-[#A09D96] leading-relaxed">
                      Complete weighted coverage:{' '}
                      <span className="font-mono tabular-nums text-[#E4D4B5]">
                        {scoreSummary.completeWeightCoveragePct.toFixed(0)}%
                      </span>
                      . Missing evidence is marked N/A and never converted to zero.
                    </p>
                    {scoreSummary.provisionalWeightedIndex !== null && (
                      <p className="text-xs text-[#E4D4B5] font-mono tabular-nums">
                        Provisional index ({scoreSummary.assessedWeightCoveragePct.toFixed(0)}% assessed):{' '}
                        {roundDisplayScore(scoreSummary.provisionalWeightedIndex)} / 100
                      </p>
                    )}
                  </div>
                )}

                {/* Confidence & Evidence Coverage Metrics */}
                <div className="border-t border-[#2C2A27] pt-4 space-y-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[#A09D96]">Evidence Confidence</span>
                    <span className="font-medium text-[#C6A66B]">
                      {currentEval.confidence.level}
                    </span>
                  </div>
                  <p className="text-xs leading-relaxed text-[#A09D96]">
                    {currentEval.confidence.explanation}
                  </p>
                  <div className="grid grid-cols-3 gap-2 border border-[#2C2A27] bg-[#101010] p-2.5 text-center">
                    <div>
                      <div className="font-mono text-sm tabular-nums text-[#F3F0E9]">
                        {ratedSubcriteriaCount}/18
                      </div>
                      <div className="text-[10px] text-[#A09D96]">Subcriteria</div>
                    </div>
                    <div>
                      <div className="font-mono text-sm tabular-nums text-[#F3F0E9]">
                        {currentEval.sources.length}
                      </div>
                      <div className="text-[10px] text-[#A09D96]">Web Sources</div>
                    </div>
                    <div>
                      <div className="font-mono text-sm tabular-nums text-[#F3F0E9]">
                        {(selectedConcept.userEvidence || []).length}
                      </div>
                      <div className="text-[10px] text-[#A09D96]">User Evidence</div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="border-t border-[#2C2A27] pt-4 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={onGoToRefinement}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 border border-[#2C2A27] bg-[#101010] px-3 py-2 text-xs text-[#E4D4B5] hover:border-[#C6A66B] whitespace-nowrap"
                >
                  <GitBranch className="h-3.5 w-3.5 text-[#C6A66B]" />
                  Refine Concept
                </button>
                <button
                  type="button"
                  onClick={onGoToStudio}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 bg-[#C6A66B] px-3 py-2 text-xs font-semibold text-[#101010] hover:bg-[#E4D4B5] whitespace-nowrap"
                >
                  <Layers className="h-3.5 w-3.5" />
                  Prototype in Studio
                </button>
              </div>
            </div>

            {/* Right: Six-Dimensional Profile Radar + At-a-Glance Criterion Strip */}
            <div className="lg:col-span-7 border border-[#2C2A27] bg-[#1B1B1B] p-5 flex flex-col justify-between space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h2 className="font-serif text-xl font-medium text-[#F3F0E9]">
                    Six-Dimensional Criterion Profile
                  </h2>
                  <p className="text-xs text-[#A09D96]">
                    Assessed criteria plotted 0–100. Unassessed axes remain omitted.
                  </p>
                </div>
                <span className="text-[11px] font-mono text-[#A09D96]">
                  (Sum ÷ 12) × 100
                </span>
              </div>

              <div className="grid gap-4 md:grid-cols-12 items-center">
                <div className="md:col-span-7 h-[250px] w-full" data-testid="evaluation-radar-chart">
                  <ResponsiveContainer width="100%" height="100%">
                    <RadarChart
                      cx="50%"
                      cy="50%"
                      outerRadius="70%"
                      data={scoreSummary.radarData.map((d) => ({
                        label: d.criterionLabel.replace(' Potential', '').replace('Brand ', ''),
                        score:
                          d.status === 'complete'
                            ? Number(d.score?.toFixed(1))
                            : d.status === 'provisional'
                              ? Number(d.provisionalScore?.toFixed(1))
                              : null,
                      }))}
                    >
                      <PolarGrid stroke="#2C2A27" />
                      <PolarAngleAxis
                        dataKey="label"
                        tick={{ fill: '#A09D96', fontSize: 11 }}
                      />
                      <PolarRadiusAxis
                        angle={30}
                        domain={[0, 100]}
                        tick={{ fill: '#A09D96', fontSize: 10 }}
                      />
                      <Radar
                        name={selectedConcept.conceptName}
                        dataKey="score"
                        stroke="#C6A66B"
                        fill="#C6A66B"
                        fillOpacity={0.28}
                        connectNulls={false}
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#101010',
                          borderColor: '#C6A66B',
                          color: '#F3F0E9',
                          fontSize: '12px',
                        }}
                      />
                    </RadarChart>
                  </ResponsiveContainer>
                </div>

                {/* Compact Criterion Snapshot List */}
                <div className="md:col-span-5 divide-y divide-[#2C2A27] border border-[#2C2A27] bg-[#101010]">
                  {scoreSummary.criterionResults.map((cr) => (
                    <button
                      key={cr.criterionId}
                      type="button"
                      onClick={() => {
                        setActiveTab('rubric');
                        setExpandedCriteria((prev) => ({
                          ...prev,
                          [cr.criterionId]: true,
                        }));
                      }}
                      className="w-full px-3 py-2 flex items-center justify-between gap-2 text-left text-xs hover:bg-[#1B1B1B] transition-colors"
                    >
                      <span className="text-[#F3F0E9] truncate">
                        {cr.criterionLabel}
                      </span>
                      <span className="font-mono tabular-nums shrink-0 text-[#C6A66B]">
                        {cr.status === 'complete'
                          ? roundDisplayScore(cr.completeScore)
                          : cr.status === 'provisional'
                            ? `~${roundDisplayScore(cr.provisionalScore)}`
                            : 'N/A'}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </section>

          {/* Key Strengths, Major Risks & Recommended Next Validation Actions */}
          {hasCriterionRatings && (
            <div className="grid gap-5 md:grid-cols-3 border border-[#2C2A27] bg-[#1B1B1B] p-5">
              <div className="space-y-2">
                <h3 className="text-xs uppercase tracking-wider text-[#C6A66B]">
                  Key Strengths
                </h3>
                <ul className="space-y-1.5 text-xs leading-relaxed text-[#F3F0E9]">
                  {currentEval.strategicStrengths.map((s, i) => (
                    <li key={i}>· {s}</li>
                  ))}
                </ul>
              </div>
              <div className="space-y-2">
                <h3 className="text-xs uppercase tracking-wider text-[#E07A7A]">
                  Major Risks & Weaknesses
                </h3>
                <ul className="space-y-1.5 text-xs leading-relaxed text-[#A09D96]">
                  {currentEval.strategicWeaknesses.map((w, i) => (
                    <li key={i}>· {w}</li>
                  ))}
                </ul>
              </div>
              <div className="space-y-2">
                <h3 className="text-xs uppercase tracking-wider text-[#C6A66B]">
                  Recommended Next Actions
                </h3>
                <ul className="space-y-1.5 text-xs leading-relaxed text-[#E4D4B5]">
                  {currentEval.recommendedValidationSteps.map((v, i) => (
                    <li key={i}>· {v}</li>
                  ))}
                </ul>
              </div>
            </div>
          )}

          {/* Progressive Disclosure Tabs for Detailed Inspection */}
          <div
            role="tablist"
            aria-label="Evaluation detail views"
            className="flex flex-wrap border-b border-[#2C2A27]"
          >
            {[
              {
                id: 'rubric' as EvaluationTab,
                label: `18-Subcriterion Audit (${ratedSubcriteriaCount}/18)`,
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
                      ? 'border-[#C6A66B] text-[#F3F0E9]'
                      : 'border-transparent text-[#A09D96] hover:text-[#F3F0E9]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* TAB 1: Expandable 6 Criterion Accordions + All 18 Subcriteria */}
          {activeTab === 'rubric' && (
            <div className="space-y-4">
              {!hasCriterionRatings ? (
                <div className="border border-[#2C2A27] bg-[#1B1B1B] p-8 text-center space-y-3">
                  <p className="text-sm text-[#A09D96]">
                    Run the grounded evaluation to unlock anchor-calibrated ratings
                    and calculations across all 18 subcriteria.
                  </p>
                  <button
                    type="button"
                    onClick={handleRunEvaluation}
                    className="bg-[#C6A66B] px-5 py-2.5 text-xs font-semibold uppercase tracking-wider text-[#101010]"
                  >
                    Run 18-Subcriterion Evaluation
                  </button>
                </div>
              ) : (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <p className="text-xs text-[#A09D96]">
                      Expand any criterion to inspect subcriterion ratings, exact
                      scoring anchors, evidence citations, assumptions, and
                      improvement actions.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        const anyClosed = EVALUATION_RUBRIC.some(
                          (c) => !expandedCriteria[c.id]
                        );
                        const next: Record<string, boolean> = {};
                        EVALUATION_RUBRIC.forEach((c) => {
                          next[c.id] = anyClosed;
                        });
                        setExpandedCriteria(next);
                      }}
                      className="text-xs text-[#C6A66B] hover:underline whitespace-nowrap"
                    >
                      {EVALUATION_RUBRIC.every((c) => expandedCriteria[c.id])
                        ? 'Collapse All Criteria'
                        : 'Expand All 6 Criteria'}
                    </button>
                  </div>

                  {EVALUATION_RUBRIC.map((rubricDef) => {
                    const criterionData = currentEval.criteria.find(
                      (c) => c.criterionId === rubricDef.id
                    );
                    const calcResult = scoreSummary.criterionResults.find(
                      (r) => r.criterionId === rubricDef.id
                    );
                    const isExpanded = Boolean(expandedCriteria[rubricDef.id]);
                    const rawSum = criterionData
                      ? criterionData.subcriteria.reduce(
                          (acc, s) => acc + (s.rating ?? 0),
                          0
                        )
                      : 0;

                    return (
                      <div
                        key={rubricDef.id}
                        className="border border-[#2C2A27] bg-[#1B1B1B]"
                      >
                        <button
                          type="button"
                          aria-expanded={isExpanded}
                          onClick={() => toggleCriterion(rubricDef.id)}
                          className="w-full px-6 py-4 flex flex-wrap items-center justify-between gap-4 text-left hover:bg-[#232220]/60 transition-colors"
                        >
                          <div className="space-y-0.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-serif text-xl font-medium text-[#F3F0E9]">
                                {rubricDef.label}
                              </span>
                              <span className="text-xs text-[#A09D96]">
                                · Weight {calcResult?.normalizedWeight.toFixed(1)}%
                              </span>
                              <span className="text-xs text-[#A09D96]">
                                · {calcResult?.ratedCount}/3 Subcriteria Rated
                              </span>
                            </div>
                            <p className="text-xs text-[#A09D96]">
                              {rubricDef.description}
                            </p>
                          </div>

                          <div className="flex items-center gap-4 shrink-0">
                            <div className="text-right">
                              {calcResult?.status === 'complete' ? (
                                <span className="font-mono text-lg tabular-nums text-[#C6A66B]">
                                  {roundDisplayScore(calcResult.completeScore)} / 100
                                </span>
                              ) : calcResult?.status === 'provisional' ? (
                                <span className="font-mono text-sm tabular-nums text-[#E4D4B5]">
                                  Provisional {roundDisplayScore(calcResult.provisionalScore)}
                                </span>
                              ) : (
                                <span className="text-xs text-[#A09D96]">
                                  Insufficient Evidence
                                </span>
                              )}
                            </div>
                            {isExpanded ? (
                              <ChevronUp className="h-4 w-4 text-[#A09D96]" />
                            ) : (
                              <ChevronDown className="h-4 w-4 text-[#A09D96]" />
                            )}
                          </div>
                        </button>

                        {isExpanded && criterionData && (
                          <div className="border-t border-[#2C2A27]">
                            {/* Deterministic Calculation Breakdown Strip */}
                            <div className="bg-[#141414] px-6 py-2.5 border-b border-[#2C2A27] flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-[#A09D96]">
                              <span>
                                Calculation: ({criterionData.subcriteria
                                  .map((s) => (s.rating === null ? 'N/A' : s.rating))
                                  .join(' + ')}
                                ) = {rawSum} / 12 max
                              </span>
                              <span className="text-[#E4D4B5]">
                                {calcResult?.status === 'complete'
                                  ? `(${rawSum} ÷ 12) × 100 = ${roundDisplayScore(calcResult.completeScore)}`
                                  : calcResult?.status === 'provisional'
                                    ? `Partial average across ${calcResult.ratedCount}/3 rated = ~${roundDisplayScore(calcResult.provisionalScore)}`
                                    : 'Withheld due to insufficient verifiable evidence'}
                              </span>
                            </div>

                            <div className="divide-y divide-[#2C2A27]">
                              {criterionData.subcriteria.map((sub) => (
                                <div key={sub.subcriterionId} className="p-6 space-y-4">
                                  <div className="flex flex-wrap items-start justify-between gap-4">
                                    <div className="space-y-1 max-w-2xl">
                                      <div className="text-xs text-[#C6A66B]">
                                        {sub.evidenceClassification}
                                        {sub.sourceIds.length > 0 &&
                                          ` · Sources: ${sub.sourceIds.join(', ')}`}
                                      </div>
                                      <h4 className="text-base font-medium text-[#F3F0E9]">
                                        {sub.subcriterionLabel}
                                      </h4>
                                    </div>

                                    <div className="text-right shrink-0">
                                      <div className="font-mono text-lg tabular-nums text-[#E4D4B5]">
                                        {sub.rating === null
                                          ? 'N/A'
                                          : `${sub.rating} / 4 · ${RATING_LABELS[sub.rating]}`}
                                      </div>
                                    </div>
                                  </div>

                                  <div className="text-xs text-[#A09D96] bg-[#101010] border border-[#2C2A27] p-3">
                                    <span className="text-[#E4D4B5] font-medium">
                                      Selected Anchor:{' '}
                                    </span>
                                    {sub.selectedAnchorText}
                                  </div>

                                  <div className="grid gap-4 md:grid-cols-2 text-xs leading-relaxed">
                                    <div className="space-y-1">
                                      <div className="text-[#C6A66B] font-medium">
                                        Criterion-Specific Reasoning
                                      </div>
                                      <p className="text-[#F3F0E9]">{sub.explanation}</p>
                                    </div>
                                    <div className="space-y-1.5">
                                      <div className="text-[#C6A66B] font-medium">
                                        Supporting Evidence
                                      </div>
                                      <p className="text-[#A09D96]">
                                        {sub.supportingEvidence}
                                      </p>
                                      {sub.sourceIds.length > 0 && (
                                        <div className="flex flex-wrap gap-x-3 gap-y-1 pt-1">
                                          {sub.sourceIds.map((sid) => {
                                            const src = currentEval.sources.find(
                                              (s) => s.id === sid
                                            );
                                            if (!src) return null;
                                            return (
                                              <a
                                                key={sid}
                                                href={src.url}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                title={src.snippet || src.title}
                                                className="inline-flex items-center gap-1 text-[11px] text-[#E4D4B5] hover:text-[#C6A66B] underline underline-offset-2"
                                              >
                                                <span className="font-mono text-[#C6A66B]">
                                                  [{src.id}]
                                                </span>
                                                <span>{src.domain}</span>
                                                <ExternalLink className="h-2.5 w-2.5" />
                                              </a>
                                            );
                                          })}
                                        </div>
                                      )}
                                    </div>
                                    <div className="space-y-1">
                                      <div className="text-[#E4D4B5] font-medium">
                                        Contradictory Evidence
                                      </div>
                                      <p className="text-[#A09D96]">
                                        {sub.contradictoryEvidence}
                                      </p>
                                    </div>
                                    <div className="space-y-1">
                                      <div className="text-[#E4D4B5] font-medium">
                                        Uncertainty & Limitations
                                      </div>
                                      <p className="text-[#A09D96]">
                                        {sub.uncertaintyAndLimitations}
                                      </p>
                                    </div>
                                  </div>

                                  {(sub.materialAssumptions.length > 0 ||
                                    sub.improvementActions.length > 0) && (
                                    <div className="grid gap-4 md:grid-cols-2 text-xs pt-2 border-t border-[#2C2A27]/60">
                                      <div>
                                        <span className="text-[#E4D4B5] font-medium">
                                          Material Assumptions:{' '}
                                        </span>
                                        <span className="text-[#A09D96]">
                                          {sub.materialAssumptions.join(' · ') || 'None noted'}
                                        </span>
                                      </div>
                                      <div>
                                        <span className="text-[#C6A66B] font-medium">
                                          Actions to Improve Score/Confidence:{' '}
                                        </span>
                                        <span className="text-[#A09D96]">
                                          {sub.improvementActions.join(' · ') || 'None noted'}
                                        </span>
                                      </div>
                                    </div>
                                  )}
                                </div>
                              ))}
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
            <section className="border border-[#8B3A3A]/70 bg-[#1B1B1B] p-6 sm:p-8 space-y-6">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#2C2A27] pb-4">
                <div className="space-y-1">
                  <span className="text-xs uppercase tracking-[0.18em] text-[#E07A7A]">
                    Separate Adversarial Challenge Pass
                  </span>
                  <h2 className="font-serif text-3xl font-medium text-[#F3F0E9]">
                    Strategic Devil’s Advocate Critique
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={handleRunDevilsAdvocate}
                  disabled={loadingMode !== null}
                  className="border border-[#8B3A3A] bg-[#1F1515] px-4 py-2 text-xs font-medium text-[#E07A7A] hover:bg-[#2A1B1B]"
                >
                  {currentEval.devilsAdvocate
                    ? 'Re-Run Adversarial Critique'
                    : 'Run Devil’s Advocate Pass'}
                </button>
              </div>

              {!currentEval.devilsAdvocate ? (
                <p className="text-sm text-[#A09D96]">
                  Run a distinct adversarial pass to actively challenge brand
                  dilution, capability gaps (with licensing/outsourcing pathways),
                  commercial weaknesses, and unsupported GEO claims.
                </p>
              ) : (
                <div className="space-y-6">
                  <p className="text-xs text-[#E4D4B5] border border-[#2C2A27] bg-[#101010] px-4 py-2.5">
                    {currentEval.devilsAdvocate.disclaimer}
                  </p>

                  <div className="grid gap-6 md:grid-cols-2">
                    <div className="border border-[#2C2A27] bg-[#101010] p-5 space-y-2">
                      <h3 className="text-xs uppercase tracking-wider text-[#C6A66B]">
                        Strongest Arguments FOR Proceeding
                      </h3>
                      <ul className="space-y-1.5 text-xs leading-relaxed text-[#F3F0E9]">
                        {currentEval.devilsAdvocate.strongestArgumentsFor.map(
                          (arg, i) => (
                            <li key={i}>· {arg}</li>
                          )
                        )}
                      </ul>
                    </div>

                    <div className="border border-[#8B3A3A]/60 bg-[#1A1313] p-5 space-y-2">
                      <h3 className="text-xs uppercase tracking-wider text-[#E07A7A]">
                        Strongest Arguments AGAINST Proceeding
                      </h3>
                      <ul className="space-y-1.5 text-xs leading-relaxed text-[#F3F0E9]">
                        {currentEval.devilsAdvocate.strongestArgumentsAgainst.map(
                          (arg, i) => (
                            <li key={i}>· {arg}</li>
                          )
                        )}
                      </ul>
                    </div>
                  </div>

                  <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3 text-xs">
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
                      <div
                        key={block.title}
                        className="border border-[#2C2A27] bg-[#101010] p-4 space-y-2"
                      >
                        <h4 className="font-medium text-[#E4D4B5]">
                          {block.title}
                        </h4>
                        <ul className="space-y-1.5 text-[#A09D96] leading-relaxed">
                          {block.items.map((item, idx) => (
                            <li key={idx}>· {item}</li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>

                  {currentEval.devilsAdvocate.capabilityGapsAndMitigationPaths
                    .length > 0 && (
                    <div className="border-t border-[#2C2A27] pt-5 space-y-3">
                      <h3 className="text-xs uppercase tracking-wider text-[#C6A66B]">
                        Capability Gaps & Realistic Mitigation Pathways (Licensing
                        / Outsourcing / Pilots)
                      </h3>
                      <div className="grid gap-3 md:grid-cols-2">
                        {currentEval.devilsAdvocate.capabilityGapsAndMitigationPaths.map(
                          (g, i) => (
                            <div
                              key={i}
                              className="border border-[#2C2A27] bg-[#101010] p-4 text-xs space-y-1"
                            >
                              <div className="font-medium text-[#F3F0E9]">
                                Gap: {g.gap}
                              </div>
                              <div className="text-[#A09D96]">
                                Mitigation: {g.mitigationOptions}
                              </div>
                            </div>
                          )
                        )}
                      </div>
                    </div>
                  )}
                  {currentEval.devilsAdvocate.researchDisclosure && (
                    <div className="border border-[#8A6D3B] bg-[#1D1912] px-4 py-2.5 text-xs text-[#E4D4B5]">
                      {currentEval.devilsAdvocate.researchDisclosure}
                    </div>
                  )}

                  <div className="border-t border-[#2C2A27] pt-5 space-y-2.5">
                    <h3 className="text-xs uppercase tracking-wider text-[#C6A66B]">
                      Adversarial Web Grounding Sources (
                      {currentEval.devilsAdvocate.sources.length})
                    </h3>
                    {currentEval.devilsAdvocate.sources.length === 0 ? (
                      <p className="text-xs text-[#A09D96]">
                        No external web URLs retrieved for this adversarial challenge pass.
                      </p>
                    ) : (
                      <div className="grid gap-2 sm:grid-cols-2">
                        {currentEval.devilsAdvocate.sources.map((src) => (
                          <a
                            key={src.id}
                            href={src.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            title={src.snippet || src.title}
                            className="flex items-center justify-between gap-2 border border-[#2C2A27] bg-[#101010] px-3 py-2 text-xs hover:border-[#C6A66B]"
                          >
                            <span className="truncate">
                              <span className="font-mono text-[#C6A66B] mr-1.5">
                                [{src.id}]
                              </span>
                              <span className="text-[#F3F0E9]">{src.title}</span>
                              <span className="text-[#A09D96] ml-1.5">
                                ({src.domain})
                              </span>
                            </span>
                            <ExternalLink className="h-3.5 w-3.5 shrink-0 text-[#A09D96]" />
                          </a>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </section>
          )}

          {/* TAB 3: Weights & Grounding Sources */}
          {activeTab === 'weights-sources' && (
            <div className="grid gap-6 lg:grid-cols-12">
              <div className="lg:col-span-5 border border-[#2C2A27] bg-[#1B1B1B] p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="font-serif text-xl font-medium text-[#F3F0E9]">
                      Configurable Criterion Weights
                    </h2>
                    <p className="text-[11px] text-[#A09D96]">
                      Normalized to 100%. Underlying ratings remain untouched.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onUpdateWeights({ ...DEFAULT_CRITERION_WEIGHTS })}
                    title="Reset to default weights"
                    className="inline-flex items-center gap-1 border border-[#2C2A27] px-2.5 py-1 text-[11px] text-[#A09D96] hover:text-[#F3F0E9]"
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
                          className="text-[#F3F0E9]"
                        >
                          {cr.criterionLabel}
                        </label>
                        <span className="font-mono tabular-nums text-[#C6A66B]">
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
                        className="w-full accent-[#C6A66B]"
                      />
                    </div>
                  ))}
                </div>
              </div>

              <div className="lg:col-span-7 border border-[#2C2A27] bg-[#1B1B1B] p-6 space-y-4">
                <div className="space-y-1">
                  <h3 className="text-xs uppercase tracking-wider text-[#C6A66B]">
                    Independently Researched Grounding Sources — Google Search (
                    {currentEval.sources.length})
                  </h3>
                  <p className="text-[11px] text-[#A09D96]">
                    Retrieved independently during AI evaluation and kept distinct from
                    user-supplied research & URLs.
                  </p>
                </div>
                {currentEval.sources.length === 0 ? (
                  <p className="text-xs text-[#A09D96]">
                    No external web URLs retrieved for this evaluation run.
                  </p>
                ) : (
                  <div className="grid gap-2 sm:grid-cols-2">
                    {currentEval.sources.map((src) => (
                      <a
                        key={src.id}
                        href={src.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center justify-between gap-2 border border-[#2C2A27] bg-[#101010] px-3 py-2 text-xs hover:border-[#C6A66B]"
                      >
                        <span className="truncate">
                          <span className="font-mono text-[#C6A66B] mr-2">
                            [{src.id}]
                          </span>
                          <span className="text-[#F3F0E9]">{src.title}</span>
                          <span className="text-[#A09D96] ml-1.5">
                            ({src.domain})
                          </span>
                        </span>
                        <ExternalLink className="h-3.5 w-3.5 shrink-0 text-[#A09D96]" />
                      </a>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 4: Side-by-Side Comparison Matrix */}
          {activeTab === 'compare' && evaluatedComparisons.length >= 2 && (
            <section className="border border-[#2C2A27] bg-[#1B1B1B] p-6 space-y-4 overflow-x-auto">
              <div className="space-y-1">
                <h2 className="font-serif text-2xl font-medium text-[#F3F0E9]">
                  Side-by-Side Collaboration Comparison
                </h2>
                <p className="text-xs text-[#A09D96]">
                  Scores reflect your active criterion weights. Incomplete
                  assessments are never ranked definitively. Click any row to
                  inspect that concept.
                </p>
              </div>
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-[#2C2A27] text-[#A09D96]">
                    <th className="py-2.5 pr-4 font-medium">Concept</th>
                    {EVALUATION_RUBRIC.map((r) => (
                      <th key={r.id} className="py-2.5 px-3 font-medium text-right">
                        {r.label}
                      </th>
                    ))}
                    <th className="py-2.5 px-3 font-medium text-right">
                      Overall
                    </th>
                    <th className="py-2.5 pl-3 font-medium text-right">
                      Confidence
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#2C2A27]">
                  {evaluatedComparisons.map(({ concept, evaluation, summary }) => (
                    <tr
                      key={concept.id}
                      className={`hover:bg-[#232220]/50 cursor-pointer ${
                        concept.id === selectedConcept.id ? 'bg-[#232220]/40' : ''
                      }`}
                      onClick={() => onSelectActiveConcept(concept.id)}
                    >
                      <td className="py-3 pr-4">
                        <div className="font-medium text-[#F3F0E9]">
                          {concept.conceptName}
                        </div>
                        <div className="text-[#A09D96]">
                          {concept.partnerBrand} · {concept.riskTier} ·{' '}
                          {IDEATION_MODE_METADATA[inferConceptIdeationMode(concept)].shortLabel}
                          {evaluation.needsReassessment && ' · Reassessment Needed'}
                        </div>
                      </td>
                      {summary.criterionResults.map((cr) => (
                        <td
                          key={cr.criterionId}
                          className="py-3 px-3 text-right font-mono tabular-nums text-[#E4D4B5]"
                        >
                          {cr.status === 'complete'
                            ? roundDisplayScore(cr.completeScore)
                            : cr.status === 'provisional'
                              ? `~${roundDisplayScore(cr.provisionalScore)}`
                              : 'N/A'}
                        </td>
                      ))}
                      <td className="py-3 px-3 text-right font-mono tabular-nums font-medium text-[#C6A66B]">
                        {summary.overallStatus === 'complete'
                          ? roundDisplayScore(summary.overallScore)
                          : 'Incomplete'}
                      </td>
                      <td className="py-3 pl-3 text-right text-[#A09D96]">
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

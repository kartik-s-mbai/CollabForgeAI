import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Check,
  Edit3,
  GitBranch,
  History,
  Layers,
  Lock,
  Sparkles,
  Unlock,
  X,
} from 'lucide-react';
import {
  countContributionsByActor,
  inferConceptIdeationMode,
} from '../../core/conceptLifecycle';
import { getActivePreferredPartner } from '../../core/partnerPreference';
import {
  checkEvaluationComparability,
  validateRefinementRequestInput,
} from '../../core/refinementRules';
import { IDEATION_MODE_METADATA } from '../../core/rubric';
import { computeRefinementDelta, roundDisplayScore } from '../../core/scoring';
import type {
  BrandIntelligenceProfile,
  BusinessBrief,
  CollaborationConcept,
  CollaborationType,
  ConceptEvaluation,
  ConceptVersion,
  CriterionWeights,
  RefinementMethod,
  RefinementScope,
  RiskTier,
} from '../../core/types';
import {
  condenseToBullet,
  condenseToShortSummary,
} from '../../core/presentation';
import {
  getConceptEffectiveBrief,
  getConceptPrimaryBrand,
} from '../../core/sessionContext';
import {
  apiRefineConcept,
  ApiClientError,
  isSessionAbortError,
} from '../../services/apiClient';
import { AiLoadingPanel, ApiEstimateNotice, ErrorBanner } from '../ErrorBanner';
import { ExpandableFindingList } from '../ExpandableFinding';
import { BrandLogoPair } from '../PartnerBrandLogo';
import {
  AutoGrowTextarea,
  BriefContextStrip,
  ContextualHint,
  ExpandablePanel,
  WorkflowFooterNav,
  WorkflowStageHeader,
} from '../WorkflowChrome';

interface IntelligentRefinementModuleProps {
  sessionId: string;
  briefId: string;
  brief: BusinessBrief;
  brandProfile: BrandIntelligenceProfile | null;
  concepts: CollaborationConcept[];
  activeConceptId: string | null;
  evaluations: Record<string, ConceptEvaluation>;
  weights: CriterionWeights;
  versionHistory: Record<string, ConceptVersion[]>;
  onSelectActiveConcept: (id: string) => void;
  onApplyRefinement: (params: {
    conceptId: string;
    refinedConcept: CollaborationConcept;
    newEvaluation: ConceptEvaluation;
    feedbackApplied: string;
    changeSummary: string;
    whyChanged: string;
    strategicTradeOffs: string[];
    evidenceVsConceptChanges: string;
    actor?: 'human' | 'ai';
    editType?: ConceptVersion['editType'];
    refinementMethod?: RefinementMethod;
    refinementScope?: RefinementScope;
  }) => void;
  onBranchPivotConcept: (params: {
    originalConceptId: string;
    pivotedConcept: CollaborationConcept;
    newEvaluation: ConceptEvaluation;
    feedbackApplied: string;
    changeSummary: string;
    whyChanged: string;
    strategicTradeOffs: string[];
    evidenceVsConceptChanges: string;
  }) => void;
  onManualEditConcept: (
    conceptId: string,
    updates: Partial<CollaborationConcept>,
    editSummary?: string
  ) => void;
  onGoToEvaluation: () => void;
  onGoToStudio: () => void;
  onGoToIdeation: () => void;
  onLoadDemoSession?: () => void;
}

const SCOPE_OPTIONS: Array<{
  id: RefinementScope;
  label: string;
  lockLabel: string;
  description: string;
}> = [
  {
    id: 'optimize',
    label: 'Optimize',
    lockLabel: 'Partners locked',
    description:
      'Default: strengthen feasibility, commercial realism, evidence clarity, or GEO documentation while keeping both partners and core thesis intact.',
  },
  {
    id: 'reimagine',
    label: 'Reimagine',
    lockLabel: 'Partners locked',
    description:
      'Redesign format, touchpoints, or value exchange to unlock stronger appeal while still preserving the exact same two brand partners.',
  },
  {
    id: 'strategic-pivot',
    label: 'Strategic Pivot',
    lockLabel: 'Authorization required',
    description:
      'Redesign commercial model or explore alternative partners only after explicit authorization below. Any partner pivot saves as a linked branch concept.',
  },
];

export function IntelligentRefinementModule({
  sessionId,
  briefId,
  brief,
  brandProfile,
  concepts,
  activeConceptId,
  evaluations,
  weights,
  versionHistory,
  onSelectActiveConcept,
  onApplyRefinement,
  onBranchPivotConcept,
  onManualEditConcept,
  onGoToEvaluation,
  onGoToStudio,
  onGoToIdeation,
  onLoadDemoSession,
}: IntelligentRefinementModuleProps) {
  const sessionIdRef = useRef(sessionId);
  const [refineMethod, setRefineMethod] = useState<RefinementMethod>('guided');
  const [refineScope, setRefineScope] = useState<RefinementScope>('optimize');
  const [allowPartnerPivot, setAllowPartnerPivot] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [updatedConstraints, setUpdatedConstraints] = useState('');
  const [selectedWeaknesses, setSelectedWeaknesses] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<ApiClientError | Error | string | null>(null);
  const [inspectVersionNum, setInspectVersionNum] = useState<number | null>(null);
  const [expandAllDelta, setExpandAllDelta] = useState(false);

  const [stagedAiRevision, setStagedAiRevision] = useState<{
    conceptId: string;
    refinedConcept: CollaborationConcept;
    newEvaluation: ConceptEvaluation;
    feedbackApplied: string;
    changeSummary: string;
    whyChanged: string;
    strategicTradeOffs: string[];
    evidenceVsConceptChanges: string;
    partnerChanged: boolean;
    scopeApplied: RefinementScope;
    methodApplied: RefinementMethod;
  } | null>(null);

  const activeConcepts = concepts.filter((c) => !c.rejected);
  const selectedConcept =
    activeConcepts.find((c) => c.id === activeConceptId) || activeConcepts[0] || null;
  const currentEval = selectedConcept ? evaluations[selectedConcept.id] : undefined;
  const conceptPrimaryBrand = getConceptPrimaryBrand(
    selectedConcept,
    brief.primaryBrand
  );
  const conceptBrief = useMemo(
    () =>
      selectedConcept
        ? getConceptEffectiveBrief(selectedConcept, brief)
        : brief,
    [selectedConcept, brief]
  );
  const briefPreferredPartner = getActivePreferredPartner(conceptBrief);

  useEffect(() => {
    sessionIdRef.current = sessionId;
    setLoading(false);
    setError(null);
    setStagedAiRevision(null);
    setManualDraft(null);
    setInspectVersionNum(null);
    setSelectedWeaknesses([]);
    setFeedback('');
    setUpdatedConstraints('');
    setAllowPartnerPivot(false);
  }, [sessionId]);

  useEffect(() => {
    setAllowPartnerPivot(false);
  }, [selectedConcept?.id, refineScope]);

  const [manualDraft, setManualDraft] = useState<{
    conceptId: string;
    conceptName: string;
    partnerBrand: string;
    collaborationType: Exclude<CollaborationType, 'open'>;
    riskTier: RiskTier;
    description: string;
    businessObjectiveAddressed: string;
    targetAudience: string;
    primaryBrandContribution: string;
    partnerBrandContribution: string;
    creativeConnectionExplanation: string;
    risksText: string;
    additionalInformation: string;
    editSummary: string;
  } | null>(null);

  const openManualTab = () => {
    setRefineMethod('manual');
    setError(null);
    if (selectedConcept) {
      setManualDraft({
        conceptId: selectedConcept.id,
        conceptName: selectedConcept.conceptName,
        partnerBrand: selectedConcept.partnerBrand,
        collaborationType: selectedConcept.collaborationType,
        riskTier: selectedConcept.riskTier,
        description: selectedConcept.description,
        businessObjectiveAddressed: selectedConcept.businessObjectiveAddressed,
        targetAudience: selectedConcept.targetAudience || '',
        primaryBrandContribution: selectedConcept.primaryBrandContribution,
        partnerBrandContribution: selectedConcept.partnerBrandContribution,
        creativeConnectionExplanation:
          selectedConcept.creativeConnectionExplanation,
        risksText: selectedConcept.preliminaryRisksAndAssumptions.join('\n'),
        additionalInformation: selectedConcept.additionalInformation || '',
        editSummary: '',
      });
    }
  };

  const activeManualDraft =
    selectedConcept && manualDraft?.conceptId === selectedConcept.id
      ? manualDraft
      : selectedConcept
        ? {
            conceptId: selectedConcept.id,
            conceptName: selectedConcept.conceptName,
            partnerBrand: selectedConcept.partnerBrand,
            collaborationType: selectedConcept.collaborationType,
            riskTier: selectedConcept.riskTier,
            description: selectedConcept.description,
            businessObjectiveAddressed:
              selectedConcept.businessObjectiveAddressed,
            targetAudience: selectedConcept.targetAudience || '',
            primaryBrandContribution: selectedConcept.primaryBrandContribution,
            partnerBrandContribution: selectedConcept.partnerBrandContribution,
            creativeConnectionExplanation:
              selectedConcept.creativeConnectionExplanation,
            risksText:
              selectedConcept.preliminaryRisksAndAssumptions.join('\n'),
            additionalInformation: selectedConcept.additionalInformation || '',
            editSummary: '',
          }
        : null;

  const autoTargetSummary = useMemo(() => {
    if (!currentEval) return [];
    const targets: string[] = [...currentEval.strategicWeaknesses.slice(0, 3)];
    const missingSubs = currentEval.criteria
      .flatMap((c) => c.subcriteria)
      .filter((s) => s.rating === null || s.rating <= 1)
      .slice(0, 3)
      .map(
        (s) =>
          `${s.subcriterionLabel} (${s.rating === null ? 'N/A' : `${s.rating}/4`})`
      );
    if (missingSubs.length > 0) {
      targets.push(`Address low/unrated subcriteria: ${missingSubs.join(', ')}`);
    }
    if (currentEval.devilsAdvocate?.commercialWeaknesses[0]) {
      targets.push(
        `Adversarial risk: ${currentEval.devilsAdvocate.commercialWeaknesses[0]}`
      );
    }
    return targets;
  }, [currentEval]);

  const guidedChips = useMemo(() => {
    const chips: Array<{ label: string; value: string; category: string }> = [];
    if (currentEval) {
      currentEval.strategicWeaknesses.slice(0, 3).forEach((w) => {
        chips.push({
          label: w.length > 82 ? `${w.slice(0, 82)}...` : w,
          value: `Address weakness: ${w}`,
          category: 'Weakness',
        });
      });
      currentEval.criteria
        .flatMap((c) => c.subcriteria)
        .filter((s) => s.rating === null)
        .slice(0, 2)
        .forEach((s) => {
          chips.push({
            label: `Resolve N/A: ${s.subcriterionLabel}`,
            value: `Clarify operational evidence for ${s.subcriterionLabel}`,
            category: 'Evidence Gap',
          });
        });
      currentEval.devilsAdvocate?.brandDilutionRisks.slice(0, 1).forEach((r) => {
        chips.push({
          label: r.length > 82 ? `${r.slice(0, 82)}...` : r,
          value: `Mitigate Devil's Advocate risk: ${r}`,
          category: 'Adversarial Risk',
        });
      });
    }
    return chips;
  }, [currentEval]);

  const requestValidation = useMemo(
    () =>
      validateRefinementRequestInput({
        method: refineMethod,
        hasEvaluation: Boolean(currentEval && currentEval.criteria.length > 0),
        feedback,
        selectedWeaknesses,
        updatedConstraints,
      }),
    [refineMethod, currentEval, feedback, selectedWeaknesses, updatedConstraints]
  );

  const versions: ConceptVersion[] = useMemo(() => {
    if (!selectedConcept) return [];
    const existing = versionHistory[selectedConcept.id];
    if (existing && existing.length > 0) return existing;
    return [
      {
        versionNumber: selectedConcept.versionNumber,
        timestamp: selectedConcept.createdAt,
        actor:
          selectedConcept.sourceOrigin === 'human-supplied' ? 'human' : 'ai',
        editType: 'initial',
        concept: selectedConcept,
        evaluation: currentEval,
      },
    ];
  }, [selectedConcept, versionHistory, currentEval]);

  const latestVersion = versions[versions.length - 1];
  const previousVersion =
    versions.length >= 2 ? versions[versions.length - 2] : undefined;

  const deltaComparison = useMemo(() => {
    if (!previousVersion?.evaluation || !latestVersion?.evaluation) return null;
    return computeRefinementDelta(
      previousVersion.evaluation.criteria,
      latestVersion.evaluation.criteria,
      weights
    );
  }, [previousVersion, latestVersion, weights]);

  const savedComparability = useMemo(() => {
    if (!previousVersion?.evaluation || !latestVersion?.evaluation) return null;
    return checkEvaluationComparability(
      previousVersion.evaluation,
      latestVersion.evaluation,
      weights
    );
  }, [previousVersion, latestVersion, weights]);

  const stagedDeltaComparison = useMemo(() => {
    if (!stagedAiRevision || !currentEval) return null;
    return computeRefinementDelta(
      currentEval.criteria,
      stagedAiRevision.newEvaluation.criteria,
      weights
    );
  }, [stagedAiRevision, currentEval, weights]);

  const stagedComparability = useMemo(() => {
    if (!stagedAiRevision) return null;
    return checkEvaluationComparability(
      currentEval,
      stagedAiRevision.newEvaluation,
      weights
    );
  }, [stagedAiRevision, currentEval, weights]);

  const toggleWeaknessChip = (value: string) => {
    setSelectedWeaknesses((prev) =>
      prev.includes(value) ? prev.filter((item) => item !== value) : [...prev, value]
    );
  };

  const handleRunRefinement = async () => {
    if (!selectedConcept) return;
    if (!requestValidation.valid) return;
    const requestSessionId = sessionId;
    const targetConceptId = selectedConcept.id;
    const targetBriefId = selectedConcept.briefId || briefId;
    setError(null);
    setLoading(true);
    try {
      const effectiveFeedback =
        refineMethod === 'auto'
          ? feedback.trim() ||
            `Auto-Refine (${refineScope}): address top evaluation weaknesses, close evidence gaps, and sharpen commercial feasibility.`
          : feedback.trim();

      const res = await apiRefineConcept({
        brief: conceptBrief,
        brandProfile,
        concept: selectedConcept,
        previousEvaluation: currentEval,
        method: refineMethod,
        scope: refineScope,
        allowPartnerPivot:
          refineScope === 'strategic-pivot' && allowPartnerPivot,
        selectedWeaknesses:
          refineMethod === 'auto' ? autoTargetSummary : selectedWeaknesses,
        feedback: effectiveFeedback,
        updatedConstraints,
        sessionId: requestSessionId,
        briefId: targetBriefId,
      });

      if (sessionIdRef.current !== requestSessionId) return;

      setStagedAiRevision({
        conceptId: targetConceptId,
        refinedConcept: res.refinedConcept,
        newEvaluation: res.newEvaluation,
        feedbackApplied:
          effectiveFeedback ||
          selectedWeaknesses.join(' · ') ||
          updatedConstraints.trim() ||
          `${refineMethod} (${refineScope})`,
        changeSummary: res.changeSummary,
        whyChanged: res.whyChanged,
        strategicTradeOffs: res.strategicTradeOffs,
        evidenceVsConceptChanges: res.evidenceVsConceptChanges,
        partnerChanged: Boolean(res.partnerChanged),
        scopeApplied: res.scopeApplied || refineScope,
        methodApplied: res.methodApplied || refineMethod,
      });
    } catch (err) {
      if (sessionIdRef.current !== requestSessionId || isSessionAbortError(err)) {
        return;
      }
      setError(err instanceof Error ? err : String(err));
    } finally {
      if (sessionIdRef.current === requestSessionId) {
        setLoading(false);
      }
    }
  };

  const handleAcceptStagedRevision = () => {
    if (!stagedAiRevision || !selectedConcept) return;

    if (
      stagedAiRevision.scopeApplied === 'strategic-pivot' &&
      stagedAiRevision.partnerChanged
    ) {
      onBranchPivotConcept({
        originalConceptId: selectedConcept.id,
        pivotedConcept: stagedAiRevision.refinedConcept,
        newEvaluation: stagedAiRevision.newEvaluation,
        feedbackApplied: stagedAiRevision.feedbackApplied,
        changeSummary: stagedAiRevision.changeSummary,
        whyChanged: stagedAiRevision.whyChanged,
        strategicTradeOffs: stagedAiRevision.strategicTradeOffs,
        evidenceVsConceptChanges: stagedAiRevision.evidenceVsConceptChanges,
      });
      setInspectVersionNum(1);
    } else {
      onApplyRefinement({
        conceptId: stagedAiRevision.conceptId,
        refinedConcept: stagedAiRevision.refinedConcept,
        newEvaluation: stagedAiRevision.newEvaluation,
        feedbackApplied: stagedAiRevision.feedbackApplied,
        changeSummary: stagedAiRevision.changeSummary,
        whyChanged: stagedAiRevision.whyChanged,
        strategicTradeOffs: stagedAiRevision.strategicTradeOffs,
        evidenceVsConceptChanges: stagedAiRevision.evidenceVsConceptChanges,
        actor: 'ai',
        editType: 'ai-refinement',
        refinementMethod: stagedAiRevision.methodApplied,
        refinementScope: stagedAiRevision.scopeApplied,
      });
      setInspectVersionNum(stagedAiRevision.refinedConcept.versionNumber);
    }

    setStagedAiRevision(null);
    setFeedback('');
    setUpdatedConstraints('');
    setSelectedWeaknesses([]);
  };

  const handleRejectStagedRevision = () => {
    setStagedAiRevision(null);
  };

  const handleSaveDirectManualRevision = () => {
    if (!selectedConcept || !activeManualDraft) return;
    if (
      !activeManualDraft.conceptName.trim() ||
      !activeManualDraft.partnerBrand.trim() ||
      !activeManualDraft.description.trim()
    ) {
      setError('Concept name, partner brand, and description are required.');
      return;
    }

    onManualEditConcept(
      selectedConcept.id,
      {
        conceptName: activeManualDraft.conceptName.trim(),
        partnerBrand: activeManualDraft.partnerBrand.trim(),
        collaborationType: activeManualDraft.collaborationType,
        riskTier: activeManualDraft.riskTier,
        description: activeManualDraft.description.trim(),
        businessObjectiveAddressed:
          activeManualDraft.businessObjectiveAddressed.trim(),
        targetAudience: activeManualDraft.targetAudience.trim() || undefined,
        primaryBrandContribution:
          activeManualDraft.primaryBrandContribution.trim(),
        partnerBrandContribution:
          activeManualDraft.partnerBrandContribution.trim(),
        creativeConnectionExplanation:
          activeManualDraft.creativeConnectionExplanation.trim(),
        preliminaryRisksAndAssumptions: activeManualDraft.risksText
          .split('\n')
          .map((l) => l.trim())
          .filter(Boolean),
        additionalInformation:
          activeManualDraft.additionalInformation.trim() || undefined,
      },
      activeManualDraft.editSummary.trim() || undefined
    );

    setManualDraft(null);
    setInspectVersionNum(selectedConcept.versionNumber + 1);
    setError(null);
  };

  if (activeConcepts.length === 0) {
    return (
      <div className="space-y-8">
        <WorkflowStageHeader
          stageLabel="Stage 04 · Refine"
          title="Intelligent Refinement & Trade-Off Ledger"
          description="Iterate concepts via Auto-Refine, Guided Refinement, or Direct Manual Revision while preserving version history and partner scope."
        />
        <div className="border border-[var(--cf-border)] bg-[var(--cf-surface)] p-12 text-center space-y-4">
          <h2 className="font-serif text-2xl font-medium text-[var(--cf-text)]">
            No Concept Selected for Refinement
          </h2>
          <p className="mx-auto max-w-lg text-sm text-[var(--cf-text-muted)]">
            Generate or author a collaboration concept first to iterate and track
            versioned score trade-offs.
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

  const inspectedVersion =
    versions.find((v) => v.versionNumber === inspectVersionNum) || latestVersion;

  return (
    <div className="space-y-5">
      <WorkflowStageHeader
        stageLabel="Stage 04 · Refine"
        title="Intelligent Refinement & Trade-Off Ledger"
        description="Use Auto-Refine, Guided Refinement, or Manual Revision with explicit Optimize, Reimagine, or Strategic Pivot scope. Prior snapshots remain preserved."
        nextActionHint="Choose a refinement method and scope below, stage changes for Before-and-After audit, or continue to Prototype."
        rightControls={
          <>
            <select
              aria-label="Select concept to refine"
              value={selectedConcept?.id || ''}
              onChange={(e) => {
                onSelectActiveConcept(e.target.value);
                setInspectVersionNum(null);
                setStagedAiRevision(null);
                setManualDraft(null);
                setSelectedWeaknesses([]);
              }}
              className="border border-[var(--cf-border)] bg-[var(--cf-surface)] px-3.5 py-2.5 text-xs text-[var(--cf-text)] max-w-[280px] focus:border-[var(--cf-gold)] focus:outline-none"
            >
              {activeConcepts.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.conceptName} ({c.partnerBrand}) · v{c.versionNumber}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={onGoToStudio}
              className="inline-flex items-center gap-2 border border-[var(--cf-gold)] bg-[var(--cf-gold)]/10 px-4 py-2.5 text-xs font-medium text-[var(--cf-gold-text)] hover:bg-[var(--cf-gold)]/20 whitespace-nowrap"
            >
              <Layers className="h-3.5 w-3.5" />
              Open in Concept Studio
            </button>
          </>
        }
      />

      <BriefContextStrip brief={brief} onEditBrief={onGoToIdeation} />

      {currentEval?.needsReassessment && (
        <div className="border border-[var(--cf-gold)] bg-[var(--cf-warn-bg)] px-5 py-4 flex flex-wrap items-center justify-between gap-4 text-xs">
          <div className="space-y-1">
            <div className="font-medium text-[var(--cf-gold-text)] flex items-center gap-1.5">
              <AlertTriangle className="h-4 w-4" />
              Existing Evaluation Requires Reassessment
            </div>
            <p className="text-[var(--cf-text-muted)]">
              {currentEval.reassessmentReason ||
                'Manual edits have been made since the last formal rubric audit.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onGoToEvaluation}
            className="inline-flex items-center gap-1.5 bg-[var(--cf-gold)] px-4 py-2 font-semibold text-[var(--cf-gold-on-bg)] hover:bg-[var(--cf-gold-hover)] whitespace-nowrap"
          >
            <BarChart3 className="h-3.5 w-3.5" />
            Re-Run Evaluation
          </button>
        </div>
      )}

      {error && (
        <ErrorBanner
          error={error}
          onRetry={refineMethod !== 'manual' ? handleRunRefinement : undefined}
          onLoadDemoSession={onLoadDemoSession}
          onDismiss={() => setError(null)}
        />
      )}

      {loading && (
        <AiLoadingPanel
          title="Preparing Proposed AI Revision & Grounded Re-Score"
          stageDescription={`Applying ${refineMethod === 'auto' ? 'Auto-Refine' : 'Guided Refinement'} (${refineScope}) while tracking trade-offs and re-scoring under identical rubric anchors.`}
          substeps={[
            'Enforcing partner brand scope rules',
            'Documenting what changed, why, and resulting trade-offs',
            'Re-scoring proposed revision under identical 18-subcriterion anchors',
          ]}
        />
      )}

      {/* Refinement Input Workspace */}
      {selectedConcept && !loading && (
        <section className="border border-[var(--cf-border)] bg-[var(--cf-surface)] p-5 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--cf-border)] pb-3.5">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-3">
                <BrandLogoPair
                  primaryBrand={conceptPrimaryBrand}
                  partnerBrand={selectedConcept.partnerBrand}
                  sources={selectedConcept.sources}
                  size="sm"
                />
                <span className="text-xs text-[var(--cf-text-muted)]">
                  v{selectedConcept.versionNumber} ·{' '}
                  {IDEATION_MODE_METADATA[inferConceptIdeationMode(selectedConcept)].shortLabel}{' '}
                  · H:{countContributionsByActor(selectedConcept).human} / AI:
                  {countContributionsByActor(selectedConcept).ai}
                </span>
                {selectedConcept.branchedFromConceptId && (
                  <span className="border border-[var(--cf-gold)]/50 bg-[var(--cf-gold)]/10 px-2 py-0.5 text-[10px] font-medium text-[var(--cf-gold-text)]">
                    Linked Pivot Branch
                  </span>
                )}
              </div>
              <h2 className="font-serif text-2xl font-medium text-[var(--cf-text)]">
                {selectedConcept.conceptName}
              </h2>
            </div>

            {/* 3 Refinement Methods */}
            <div
              role="tablist"
              aria-label="Refinement method"
              className="flex flex-wrap items-center gap-1 bg-[var(--cf-surface-subtle)] p-1 border border-[var(--cf-border)]"
            >
              {(
                [
                  { id: 'auto', label: 'Auto-Refine', icon: Sparkles },
                  { id: 'guided', label: 'Guided Refinement', icon: GitBranch },
                  { id: 'manual', label: 'Manual Revision', icon: Edit3 },
                ] as const
              ).map((tab) => {
                const Icon = tab.icon;
                const active = refineMethod === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => {
                      if (tab.id === 'manual') {
                        openManualTab();
                      } else {
                        setRefineMethod(tab.id);
                        setError(null);
                      }
                    }}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-[var(--cf-gold)] text-[var(--cf-gold-on-bg)] font-semibold'
                        : 'text-[var(--cf-text-muted)] hover:text-[var(--cf-text)]'
                    }`}
                  >
                    <Icon className="h-3 w-3" />
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>

          {refineMethod !== 'manual' ? (
            <div className="space-y-5">
              {/* 3 Scope Options */}
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-xs font-medium text-[var(--cf-text)]">
                  <span>Refinement Scope</span>
                  <ContextualHint
                    label="Partner preservation rules"
                    detail="Optimize and Reimagine strictly lock both original partner brands. Strategic Pivot permits swapping the partner brand, requiring your approval and branching into a linked concept."
                  />
                </div>
                <div className="grid gap-3 md:grid-cols-3">
                  {SCOPE_OPTIONS.map((opt) => {
                    const active = refineScope === opt.id;
                    const locksPartner = opt.id !== 'strategic-pivot';
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setRefineScope(opt.id)}
                        className={`border p-3.5 text-left transition-colors space-y-1.5 ${
                          active
                            ? 'border-[var(--cf-gold)] bg-[var(--cf-gold)]/10'
                            : 'border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] hover:border-[var(--cf-gold)]/60'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-[var(--cf-text)]">
                            {opt.label}
                          </span>
                          <span className="inline-flex items-center gap-1 text-[10px] font-mono text-[var(--cf-gold-text)]">
                            {locksPartner ? (
                              <Lock className="h-3 w-3" />
                            ) : (
                              <Unlock className="h-3 w-3" />
                            )}
                            {opt.lockLabel}
                          </span>
                        </div>
                        <p className="text-[11px] leading-relaxed text-[var(--cf-text-muted)]">
                          {opt.description}
                        </p>
                      </button>
                    );
                  })}
                </div>

                {refineScope === 'strategic-pivot' && selectedConcept && (
                  <div
                    data-testid="strategic-pivot-auth-panel"
                    className="border border-[var(--cf-warn-border)] bg-[var(--cf-warn-bg)] p-3.5 space-y-2 text-xs"
                  >
                    <label
                      htmlFor="allow-partner-pivot-checkbox"
                      className="flex items-start gap-2.5 cursor-pointer text-[var(--cf-text)] font-medium"
                    >
                      <input
                        id="allow-partner-pivot-checkbox"
                        type="checkbox"
                        checked={allowPartnerPivot}
                        onChange={(e) => setAllowPartnerPivot(e.target.checked)}
                        className="mt-0.5 accent-[var(--cf-gold)]"
                      />
                      <span>
                        Authorize exploring alternative partner brands for this Strategic Pivot
                      </span>
                    </label>
                    <p className="text-[11px] leading-relaxed text-[var(--cf-text-secondary)] pl-6">
                      {allowPartnerPivot
                        ? `Alternative partners authorized. If AI proposes a new partner, your final approval is still required and the result saves as a linked branch without overwriting ${selectedConcept.partnerBrand}.`
                        : `Partner remains locked to ${selectedConcept.partnerBrand}. Without explicit authorization above, Strategic Pivot will redesign the commercial model and format while retaining ${selectedConcept.partnerBrand}.`}
                      {briefPreferredPartner
                        ? ` Brief preferred partner: ${briefPreferredPartner}.`
                        : ''}
                    </p>
                  </div>
                )}
              </div>

              {/* Method-specific body */}
              {refineMethod === 'auto' ? (
                <div className="space-y-4">
                  {!currentEval || currentEval.criteria.length === 0 ? (
                    <div
                      data-testid="auto-refine-guidance"
                      className="border border-[var(--cf-warn-border)] bg-[var(--cf-warn-bg)] p-4 flex flex-wrap items-center justify-between gap-3 text-xs"
                    >
                      <p className="text-[var(--cf-warn-text)] max-w-2xl">
                        {requestValidation.message}
                      </p>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={onGoToEvaluation}
                          className="bg-[var(--cf-gold)] px-3.5 py-2 font-semibold text-[var(--cf-gold-on-bg)] hover:bg-[var(--cf-gold-hover)]"
                        >
                          Run Evaluation First
                        </button>
                        <button
                          type="button"
                          onClick={() => setRefineMethod('guided')}
                          className="border border-[var(--cf-border)] bg-[var(--cf-surface)] px-3.5 py-2 text-[var(--cf-text)]"
                        >
                          Switch to Guided
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] p-4 space-y-2.5 text-xs">
                      <div className="font-medium text-[var(--cf-gold-text)]">
                        Auto-Refine Targets (Derived from Strategic Evaluation &amp; Devil&apos;s Advocate)
                      </div>
                      <ul className="space-y-1 text-[var(--cf-text-secondary)]">
                        {autoTargetSummary.length > 0 ? (
                          autoTargetSummary.map((t, i) => <li key={i}>· {t}</li>)
                        ) : (
                          <li>
                            · Strengthen overall execution realism, commercial clarity, and verifiable GEO documentation.
                          </li>
                        )}
                      </ul>
                    </div>
                  )}

                  <div className="space-y-1.5">
                    <label
                      htmlFor="refine-constraints"
                      className="block text-xs font-medium text-[var(--cf-text)]"
                    >
                      Optional Additional Guardrails for Auto-Refine
                    </label>
                    <AutoGrowTextarea
                      id="refine-constraints"
                      minRows={1}
                      value={updatedConstraints}
                      onChange={(e) => setUpdatedConstraints(e.target.value)}
                      placeholder="e.g., Keep capital outlay under $350k and focus on a 90-day pilot."
                      className="w-full border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] p-3 text-sm text-[var(--cf-text)] focus:border-[var(--cf-gold)] focus:outline-none"
                    />
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  {guidedChips.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="text-xs text-[var(--cf-text-muted)]">
                        Target evaluation weaknesses, N/A gaps, or adversarial risks (click to toggle):
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {guidedChips.map((chip, i) => {
                          const isSelected = selectedWeaknesses.includes(chip.value);
                          return (
                            <button
                              key={i}
                              type="button"
                              aria-pressed={isSelected}
                              onClick={() => toggleWeaknessChip(chip.value)}
                              className={`border px-3 py-1.5 text-left text-xs transition-colors ${
                                isSelected
                                  ? 'border-[var(--cf-gold)] bg-[var(--cf-gold)]/15 text-[var(--cf-text)] font-medium'
                                  : 'border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] text-[var(--cf-text-secondary)] hover:border-[var(--cf-gold)]'
                              }`}
                            >
                              {isSelected ? '✓ ' : '+ '}
                              <span className="font-mono text-[10px] text-[var(--cf-gold-text)] mr-1">
                                [{chip.category}]
                              </span>
                              {chip.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <div className="grid gap-4 md:grid-cols-2">
                    <div className="space-y-1.5">
                      <label
                        htmlFor="refine-feedback"
                        className="block text-xs font-medium text-[var(--cf-text)]"
                      >
                        Refinement Direction
                      </label>
                      <AutoGrowTextarea
                        id="refine-feedback"
                        minRows={2}
                        value={feedback}
                        onChange={(e) => setFeedback(e.target.value)}
                        placeholder="e.g., Reduce fixed hardware capex by licensing an existing chassis, strengthen verifiable GEO documentation..."
                        className="w-full border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] p-3 text-sm text-[var(--cf-text)] focus:border-[var(--cf-gold)] focus:outline-none"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label
                        htmlFor="refine-constraints"
                        className="block text-xs font-medium text-[var(--cf-text)]"
                      >
                        Updated Guardrails (Optional)
                      </label>
                      <AutoGrowTextarea
                        id="refine-constraints"
                        minRows={2}
                        value={updatedConstraints}
                        onChange={(e) => setUpdatedConstraints(e.target.value)}
                        placeholder="e.g., Launch as a 90-day pilot under $350k in Tokyo and London flagships first."
                        className="w-full border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] p-3 text-sm text-[var(--cf-text)] focus:border-[var(--cf-gold)] focus:outline-none"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Neutral inline validation guidance when input missing (never red error banner) */}
              {!requestValidation.valid && requestValidation.message && (
                <div
                  data-testid="refinement-validation-guidance"
                  className="border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] px-4 py-2.5 text-xs text-[var(--cf-text-muted)]"
                >
                  {requestValidation.message}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3">
                <ApiEstimateNotice action="refine-concept" compact />
                <button
                  type="button"
                  disabled={!requestValidation.valid || loading}
                  onClick={handleRunRefinement}
                  data-testid="propose-refinement-button"
                  className="inline-flex items-center gap-2 bg-[var(--cf-gold)] px-6 py-2.5 text-xs font-semibold uppercase tracking-wider text-[var(--cf-gold-on-bg)] hover:bg-[var(--cf-gold-hover)] disabled:opacity-45 disabled:cursor-not-allowed"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  {refineMethod === 'auto'
                    ? `Run Auto-Refine (${refineScope === 'strategic-pivot' ? 'Pivot' : refineScope})`
                    : `Propose Guided Revision (v${selectedConcept.versionNumber + 1})`}
                </button>
              </div>

              {/* Staged Side-by-Side Before-and-After Comparison */}
              {stagedAiRevision &&
                stagedAiRevision.conceptId === selectedConcept.id && (
                  <div className="border border-[var(--cf-gold)] bg-[var(--cf-surface-subtle)] p-6 space-y-5">
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--cf-border)] pb-3">
                      <div>
                        <span className="text-xs uppercase tracking-wider text-[var(--cf-gold-text)]">
                          Staged Proposal · {stagedAiRevision.methodApplied} ({stagedAiRevision.scopeApplied}) · Your v{selectedConcept.versionNumber} remains untouched until approved
                        </span>
                        <h3 className="font-serif text-xl text-[var(--cf-text)] mt-0.5">
                          {stagedAiRevision.refinedConcept.conceptName}
                        </h3>
                      </div>
                      {stagedComparability && (
                        <div className="text-right font-mono text-xs">
                          {stagedComparability.comparable &&
                          stagedComparability.netDelta !== null ? (
                            <span className="text-[var(--cf-gold-text)]">
                              {stagedComparability.beforeLabel} →{' '}
                              {stagedComparability.afterLabel} (
                              {stagedComparability.netDelta > 0 ? '+' : ''}
                              {stagedComparability.netDelta.toFixed(1)})
                            </span>
                          ) : (
                            <span className="text-[var(--cf-warn-text)]">
                              {stagedComparability.afterLabel} (Net delta suppressed)
                            </span>
                          )}
                        </div>
                      )}
                    </div>

                    {stagedAiRevision.partnerChanged && (
                      <div className="border border-[var(--cf-warn-border)] bg-[var(--cf-warn-bg)] px-4 py-3 text-xs text-[var(--cf-warn-text)]">
                        <strong className="font-medium">Partner Swap Proposed:</strong>{' '}
                        {selectedConcept.partnerBrand} →{' '}
                        {stagedAiRevision.refinedConcept.partnerBrand}. Approving this
                        Strategic Pivot creates a new linked branch concept so your
                        original collaboration stays preserved.
                      </div>
                    )}

                    {/* Before vs After Concept Comparison with Partner Logos */}
                    <div className="grid gap-4 md:grid-cols-2 text-xs">
                      <div className="border border-[var(--cf-border)] bg-[var(--cf-surface)] p-4 space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--cf-border)] pb-2">
                          <span className="text-[11px] uppercase tracking-wider text-[var(--cf-text-muted)]">
                            Original · v{selectedConcept.versionNumber}
                          </span>
                          <BrandLogoPair
                            primaryBrand={conceptPrimaryBrand}
                            partnerBrand={selectedConcept.partnerBrand}
                            sources={selectedConcept.sources}
                            size="xs"
                          />
                        </div>
                        <p className="text-[var(--cf-text-muted)] leading-relaxed">
                          {condenseToShortSummary(selectedConcept.description, 2, 240)}
                        </p>
                      </div>
                      <div className="border border-[var(--cf-gold)]/70 bg-[var(--cf-surface)] p-4 space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--cf-border)] pb-2">
                          <span className="text-[11px] uppercase tracking-wider text-[var(--cf-gold-text)]">
                            Proposed · v{stagedAiRevision.refinedConcept.versionNumber}
                          </span>
                          <BrandLogoPair
                            primaryBrand={getConceptPrimaryBrand(
                              stagedAiRevision.refinedConcept,
                              conceptPrimaryBrand
                            )}
                            partnerBrand={stagedAiRevision.refinedConcept.partnerBrand}
                            sources={stagedAiRevision.refinedConcept.sources}
                            size="xs"
                          />
                        </div>
                        <p className="text-[var(--cf-text)] leading-relaxed">
                          {condenseToShortSummary(
                            stagedAiRevision.refinedConcept.description,
                            2,
                            240
                          )}
                        </p>
                      </div>
                    </div>

                    <div className="grid gap-4 md:grid-cols-2 text-xs">
                      <div className="border border-[var(--cf-border)] bg-[var(--cf-surface)] p-4">
                        <ExpandableFindingList
                          title="Change Summary & Expected Benefits"
                          tone="positive"
                          findings={[
                            {
                              id: 'staged-change',
                              categoryLabel: 'Summary of Change',
                              severity: 'positive',
                              summary: condenseToBullet(stagedAiRevision.changeSummary, 20),
                              reasoning: stagedAiRevision.changeSummary,
                            },
                            {
                              id: 'staged-why',
                              categoryLabel: 'Expected Benefit',
                              severity: 'info',
                              summary: condenseToBullet(stagedAiRevision.whyChanged, 20),
                              reasoning: stagedAiRevision.whyChanged,
                              supportingEvidence: stagedAiRevision.evidenceVsConceptChanges || undefined,
                            },
                          ]}
                        />
                      </div>
                      <div className="border border-[var(--cf-border)] bg-[var(--cf-surface)] p-4">
                        <ExpandableFindingList
                          title="New Risks & Strategic Trade-Offs"
                          tone="risk"
                          findings={stagedAiRevision.strategicTradeOffs.map((t, i) => ({
                            id: `staged-tradeoff-${i}`,
                            categoryLabel: 'Trade-Off',
                            severity: 'warning',
                            summary: condenseToBullet(t, 20),
                            reasoning: t,
                          }))}
                          emptyText="No explicit trade-offs noted."
                        />
                      </div>
                    </div>

                    {stagedComparability && (
                      <div className="border border-[var(--cf-border)] bg-[var(--cf-surface)] px-4 py-3 text-xs text-[var(--cf-text-muted)]">
                        <strong className="text-[var(--cf-text)]">Comparability Check: </strong>
                        {stagedComparability.note}
                      </div>
                    )}

                    {stagedDeltaComparison && (
                      <div className="overflow-x-auto border border-[var(--cf-border)] bg-[var(--cf-surface)] p-3">
                        <table className="w-full text-left text-xs border-collapse">
                          <thead>
                            <tr className="border-b border-[var(--cf-border)] text-[var(--cf-text-muted)]">
                              <th className="py-2 pr-3 font-medium">Criterion</th>
                              <th className="py-2 px-3 font-medium text-right">Before</th>
                              <th className="py-2 px-3 font-medium text-right">Proposed</th>
                              <th className="py-2 pl-3 font-medium text-right">Shift</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[var(--cf-border)]">
                            {stagedDeltaComparison.criterionDeltas.map((cd) => {
                              const b = cd.beforeCompleteScore ?? cd.beforeProvisionalScore;
                              const a = cd.afterCompleteScore ?? cd.afterProvisionalScore;
                              return (
                                <tr key={cd.criterionId}>
                                  <td className="py-2 pr-3 text-[var(--cf-text)]">
                                    {cd.criterionLabel}
                                  </td>
                                  <td className="py-2 px-3 text-right font-mono tabular-nums text-[var(--cf-text-muted)]">
                                    {roundDisplayScore(b)}
                                  </td>
                                  <td className="py-2 px-3 text-right font-mono tabular-nums text-[var(--cf-text)]">
                                    {roundDisplayScore(a)}
                                  </td>
                                  <td
                                    className={`py-2 pl-3 text-right font-mono tabular-nums ${
                                      cd.scoreDelta === null
                                        ? 'text-[var(--cf-text-muted)]'
                                        : cd.scoreDelta > 0
                                          ? 'text-[var(--cf-gold-text)]'
                                          : cd.scoreDelta < 0
                                            ? 'text-[var(--cf-danger-text)]'
                                            : 'text-[var(--cf-text-muted)]'
                                    }`}
                                  >
                                    {cd.scoreDelta === null
                                      ? '-'
                                      : `${cd.scoreDelta > 0 ? '+' : ''}${cd.scoreDelta.toFixed(1)}`}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}

                    <div className="flex flex-wrap justify-end gap-3 border-t border-[var(--cf-border)] pt-4">
                      <button
                        type="button"
                        onClick={handleRejectStagedRevision}
                        className="inline-flex items-center gap-1.5 border border-[var(--cf-danger-border)] bg-[var(--cf-danger-bg)] px-4 py-2 text-xs font-medium text-[var(--cf-danger-text)] hover:bg-[var(--cf-danger-hover)]"
                      >
                        <X className="h-3.5 w-3.5" />
                        Reject AI Suggestion (Keep v{selectedConcept.versionNumber})
                      </button>
                      <button
                        type="button"
                        onClick={handleAcceptStagedRevision}
                        className="inline-flex items-center gap-1.5 bg-[var(--cf-gold)] px-5 py-2 text-xs font-semibold text-[var(--cf-gold-on-bg)] hover:bg-[var(--cf-gold-hover)]"
                      >
                        <Check className="h-3.5 w-3.5" />
                        {stagedAiRevision.scopeApplied === 'strategic-pivot' &&
                        stagedAiRevision.partnerChanged
                          ? 'Approve Partner Pivot & Create Linked Branch'
                          : `Accept & Save v${stagedAiRevision.refinedConcept.versionNumber}`}
                      </button>
                    </div>
                  </div>
                )}
            </div>
          ) : (
            activeManualDraft && (
              <div className="space-y-4">
                <p className="text-xs text-[var(--cf-text-muted)]">
                  Directly revise any aspect of this collaboration. Saving preserves
                  v{selectedConcept.versionNumber} in Version History and marks any
                  existing evaluation as requiring reassessment.
                </p>

                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 text-xs">
                  <div className="space-y-1">
                    <label className="text-[var(--cf-text)] font-medium">Concept Name *</label>
                    <input
                      type="text"
                      value={activeManualDraft.conceptName}
                      onChange={(e) =>
                        setManualDraft({
                          ...activeManualDraft,
                          conceptName: e.target.value,
                        })
                      }
                      className="w-full border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] px-3 py-2 text-[var(--cf-text)]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[var(--cf-text)] font-medium">Partner Brand *</label>
                    <input
                      type="text"
                      value={activeManualDraft.partnerBrand}
                      onChange={(e) =>
                        setManualDraft({
                          ...activeManualDraft,
                          partnerBrand: e.target.value,
                        })
                      }
                      className="w-full border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] px-3 py-2 text-[var(--cf-text)]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[var(--cf-text)] font-medium">Collaboration Type</label>
                    <select
                      value={activeManualDraft.collaborationType}
                      onChange={(e) =>
                        setManualDraft({
                          ...activeManualDraft,
                          collaborationType: e.target.value as Exclude<
                            CollaborationType,
                            'open'
                          >,
                        })
                      }
                      className="w-full border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] px-3 py-2 text-[var(--cf-text)]"
                    >
                      <option value="product">Product</option>
                      <option value="service">Service</option>
                      <option value="experience">Experience</option>
                      <option value="campaign">Campaign</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-[var(--cf-text)] font-medium">Risk Tier</label>
                    <select
                      value={activeManualDraft.riskTier}
                      onChange={(e) =>
                        setManualDraft({
                          ...activeManualDraft,
                          riskTier: e.target.value as RiskTier,
                        })
                      }
                      className="w-full border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] px-3 py-2 text-[var(--cf-text)]"
                    >
                      <option value="Safe">Safe</option>
                      <option value="Balanced">Balanced</option>
                      <option value="Bold">Bold</option>
                    </select>
                  </div>
                </div>

                <div className="space-y-1 text-xs">
                  <label className="text-[var(--cf-text)] font-medium">Concept Description *</label>
                  <AutoGrowTextarea
                    minRows={2}
                    value={activeManualDraft.description}
                    onChange={(e) =>
                      setManualDraft({
                        ...activeManualDraft,
                        description: e.target.value,
                      })
                    }
                    className="w-full border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] px-3 py-2 text-[var(--cf-text)]"
                  />
                </div>

                <ExpandablePanel title="Edit Brand Contributions, Rationale, Audience & Risks">
                  <div className="grid gap-4 md:grid-cols-2 text-xs">
                    <div className="space-y-1">
                      <label className="text-[var(--cf-text)]">
                        {conceptPrimaryBrand} Contribution
                      </label>
                      <input
                        type="text"
                        value={activeManualDraft.primaryBrandContribution}
                        onChange={(e) =>
                          setManualDraft({
                            ...activeManualDraft,
                            primaryBrandContribution: e.target.value,
                          })
                        }
                        className="w-full border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] px-3 py-2 text-[var(--cf-text)]"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[var(--cf-text)]">Partner Contribution</label>
                      <input
                        type="text"
                        value={activeManualDraft.partnerBrandContribution}
                        onChange={(e) =>
                          setManualDraft({
                            ...activeManualDraft,
                            partnerBrandContribution: e.target.value,
                          })
                        }
                        className="w-full border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] px-3 py-2 text-[var(--cf-text)]"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[var(--cf-text)]">Business Objectives</label>
                      <AutoGrowTextarea
                        minRows={1}
                        value={activeManualDraft.businessObjectiveAddressed}
                        onChange={(e) =>
                          setManualDraft({
                            ...activeManualDraft,
                            businessObjectiveAddressed: e.target.value,
                          })
                        }
                        className="w-full border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] px-3 py-2 text-[var(--cf-text)]"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[var(--cf-text)]">Target Audience</label>
                      <AutoGrowTextarea
                        minRows={1}
                        value={activeManualDraft.targetAudience}
                        onChange={(e) =>
                          setManualDraft({
                            ...activeManualDraft,
                            targetAudience: e.target.value,
                          })
                        }
                        className="w-full border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] px-3 py-2 text-[var(--cf-text)]"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[var(--cf-text)]">
                        Strategic Rationale &amp; Creative Connection
                      </label>
                      <AutoGrowTextarea
                        minRows={1}
                        value={activeManualDraft.creativeConnectionExplanation}
                        onChange={(e) =>
                          setManualDraft({
                            ...activeManualDraft,
                            creativeConnectionExplanation: e.target.value,
                          })
                        }
                        className="w-full border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] px-3 py-2 text-[var(--cf-text)]"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[var(--cf-text)]">
                        Preliminary Risks &amp; Assumptions (1 per line)
                      </label>
                      <AutoGrowTextarea
                        minRows={1}
                        value={activeManualDraft.risksText}
                        onChange={(e) =>
                          setManualDraft({
                            ...activeManualDraft,
                            risksText: e.target.value,
                          })
                        }
                        className="w-full border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] px-3 py-2 text-[var(--cf-text)]"
                      />
                    </div>
                  </div>
                </ExpandablePanel>

                <div className="space-y-1 text-xs">
                  <label className="text-[var(--cf-gold-text)] font-medium">
                    Revision Note (Saved to Version History)
                  </label>
                  <input
                    type="text"
                    value={activeManualDraft.editSummary}
                    onChange={(e) =>
                      setManualDraft({
                        ...activeManualDraft,
                        editSummary: e.target.value,
                      })
                    }
                    placeholder="e.g., Narrowed rollout to 3 flagship stores and switched to revenue-share licensing"
                    className="w-full border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] px-3 py-2 text-[var(--cf-text)]"
                  />
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={handleSaveDirectManualRevision}
                    className="inline-flex items-center gap-2 bg-[var(--cf-gold)] px-5 py-2.5 text-xs font-semibold uppercase tracking-wider text-[var(--cf-gold-on-bg)] hover:bg-[var(--cf-gold-hover)]"
                  >
                    <Check className="h-3.5 w-3.5" />
                    Save Manual Revision (v{selectedConcept.versionNumber + 1})
                  </button>
                </div>
              </div>
            )
          )}
        </section>
      )}

      {/* Before-and-After Score Comparison */}
      {deltaComparison && previousVersion && latestVersion && (
        <section className="border border-[var(--cf-border)] bg-[var(--cf-surface)] p-6 sm:p-8 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--cf-border)] pb-4">
            <div className="space-y-1">
              <span className="text-xs uppercase tracking-wider text-[var(--cf-gold-text)]">
                Before-and-After Rubric Comparison
              </span>
              <h2 className="font-serif text-2xl font-medium text-[var(--cf-text)]">
                Version {previousVersion.versionNumber} → Version{' '}
                {latestVersion.versionNumber}
              </h2>
            </div>
            {latestVersion.changeSummary && (
              <button
                type="button"
                onClick={() => setExpandAllDelta((v) => !v)}
                className="text-xs text-[var(--cf-gold-text)] hover:underline underline-offset-4 whitespace-nowrap"
              >
                {expandAllDelta ? 'Collapse Rationale & Trade-Offs' : 'Expand Rationale & Trade-Offs'}
              </button>
            )}
          </div>

          {savedComparability && (
            <div className="border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] px-4 py-3 text-xs text-[var(--cf-text-muted)]">
              <strong className="text-[var(--cf-text)]">Comparability Check: </strong>
              {savedComparability.note}
            </div>
          )}

          {latestVersion.changeSummary && (
            <ExpandablePanel
              title="Revision Rationale, Trade-Offs & Evidence Distinction"
              subtitle={latestVersion.changeSummary}
              open={expandAllDelta}
              onOpenChange={setExpandAllDelta}
              rightSummary={
                <span className="font-mono text-[11px] text-[var(--cf-text-muted)]">
                  {(latestVersion.strategicTradeOffs || []).length} trade-offs
                </span>
              }
            >
              <div className="grid gap-4 md:grid-cols-2 text-xs">
                <div className="border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] p-4 space-y-1.5">
                  <div className="text-[var(--cf-gold-text)] font-medium">
                    What Changed &amp; Why
                  </div>
                  <p className="text-[var(--cf-text)] leading-relaxed">
                    {latestVersion.changeSummary}
                  </p>
                  <p className="text-[var(--cf-text-muted)] leading-relaxed">
                    {latestVersion.whyChanged}
                  </p>
                </div>
                <div className="border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] p-4 space-y-1.5">
                  <div className="text-[var(--cf-gold-soft-text)] font-medium">
                    Strategic Trade-Offs &amp; Evidence Distinction
                  </div>
                  <ul className="space-y-1 text-[var(--cf-text-muted)]">
                    {(latestVersion.strategicTradeOffs || []).map((t, i) => (
                      <li key={i}>· {t}</li>
                    ))}
                  </ul>
                  {latestVersion.evidenceVsConceptChanges && (
                    <p className="text-[var(--cf-text-muted)] pt-1 border-t border-[var(--cf-border)]">
                      {latestVersion.evidenceVsConceptChanges}
                    </p>
                  )}
                </div>
              </div>
            </ExpandablePanel>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-[var(--cf-border)] text-[var(--cf-text-muted)]">
                  <th className="py-2.5 pr-4 font-medium">Criterion</th>
                  <th className="py-2.5 px-3 font-medium text-right">
                    v{previousVersion.versionNumber}
                  </th>
                  <th className="py-2.5 px-3 font-medium text-right">
                    v{latestVersion.versionNumber}
                  </th>
                  <th className="py-2.5 pl-3 font-medium text-right">Delta</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--cf-border)]">
                {deltaComparison.criterionDeltas.map((cd) => {
                  const b = cd.beforeCompleteScore ?? cd.beforeProvisionalScore;
                  const a = cd.afterCompleteScore ?? cd.afterProvisionalScore;
                  return (
                    <tr key={cd.criterionId}>
                      <td className="py-3 pr-4 font-medium text-[var(--cf-text)]">
                        {cd.criterionLabel}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-[var(--cf-text-muted)]">
                        {roundDisplayScore(b)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-[var(--cf-text)]">
                        {roundDisplayScore(a)}
                      </td>
                      <td
                        className={`py-3 pl-3 text-right font-mono tabular-nums ${
                          cd.scoreDelta === null
                            ? 'text-[var(--cf-text-muted)]'
                            : cd.scoreDelta > 0
                              ? 'text-[var(--cf-gold-text)]'
                              : cd.scoreDelta < 0
                                ? 'text-[var(--cf-danger-text)]'
                                : 'text-[var(--cf-text-muted)]'
                        }`}
                      >
                        {cd.scoreDelta === null
                          ? '-'
                          : `${cd.scoreDelta > 0 ? '+' : ''}${cd.scoreDelta.toFixed(1)}`}
                      </td>
                    </tr>
                  );
                })}
                <tr className="bg-[var(--cf-surface-subtle)]">
                  <td className="py-3 pr-4 font-semibold text-[var(--cf-text)]">
                    Overall Composite
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-[var(--cf-text-muted)]">
                    {savedComparability?.beforeLabel ||
                      roundDisplayScore(deltaComparison.beforeSummary.overallScore)}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-[var(--cf-gold-text)]">
                    {savedComparability?.afterLabel ||
                      roundDisplayScore(deltaComparison.afterSummary.overallScore)}
                  </td>
                  <td className="py-3 pl-3 text-right font-mono tabular-nums text-[var(--cf-gold-soft-text)]">
                    {savedComparability &&
                    savedComparability.comparable &&
                    savedComparability.netDelta !== null
                      ? `${savedComparability.netDelta > 0 ? '+' : ''}${savedComparability.netDelta.toFixed(1)}`
                      : 'Suppressed (Coverage differs)'}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Version History Timeline */}
      <ExpandablePanel
        title={`Preserved Version History (${versions.length} snapshot${versions.length === 1 ? '' : 's'})`}
        defaultOpen={versions.length > 1}
        rightSummary={
          <span className="inline-flex items-center gap-1.5 text-xs text-[var(--cf-gold-text)]">
            <History className="h-3.5 w-3.5" />
            v{inspectedVersion.versionNumber}
          </span>
        }
      >
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {versions.map((v) => (
              <button
                key={v.versionNumber}
                type="button"
                onClick={() => setInspectVersionNum(v.versionNumber)}
                className={`border px-3.5 py-2 text-xs transition-colors ${
                  inspectedVersion.versionNumber === v.versionNumber
                    ? 'border-[var(--cf-gold)] bg-[var(--cf-gold)]/15 text-[var(--cf-text)]'
                    : 'border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] text-[var(--cf-text-muted)]'
                }`}
              >
                <GitBranch className="inline h-3 w-3 mr-1.5 text-[var(--cf-gold-text)]" />
                v{v.versionNumber} ·{' '}
                {v.actor === 'human'
                  ? 'Human'
                  : v.actor === 'ai'
                    ? 'AI'
                    : v.editType || 'Snapshot'}{' '}
                {v.refinementScope ? `· ${v.refinementScope}` : ''} ·{' '}
                {new Date(v.timestamp).toLocaleTimeString([], {
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </button>
            ))}
          </div>

          {inspectedVersion && (
            <div className="border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--cf-gold-text)]">
                <span>
                  Snapshot v{inspectedVersion.versionNumber} ·{' '}
                  {inspectedVersion.concept.conceptName}
                </span>
                <span className="text-[var(--cf-text-muted)]">
                  {inspectedVersion.editType || 'initial'} ·{' '}
                  {inspectedVersion.concept.riskTier} Tier ·{' '}
                  {inspectedVersion.concept.collaborationType}
                </span>
              </div>
              {inspectedVersion.changeSummary && (
                <p className="text-xs text-[var(--cf-gold-soft-text)]">
                  Revision Note: {inspectedVersion.changeSummary}
                </p>
              )}
              {inspectedVersion.feedbackApplied && (
                <p className="text-xs text-[var(--cf-text-secondary)]">
                  Feedback applied: {inspectedVersion.feedbackApplied}
                </p>
              )}
              <p className="text-sm leading-relaxed text-[var(--cf-text)]">
                {inspectedVersion.concept.description}
              </p>
              <div className="grid gap-3 sm:grid-cols-2 text-xs text-[var(--cf-text-muted)] pt-2 border-t border-[var(--cf-border)]">
                <div>
                  <span className="text-[var(--cf-text)] font-medium">
                    Primary Brand Contribution:{' '}
                  </span>
                  {inspectedVersion.concept.primaryBrandContribution}
                </div>
                <div>
                  <span className="text-[var(--cf-text)] font-medium">
                    Partner Contribution:{' '}
                  </span>
                  {inspectedVersion.concept.partnerBrandContribution}
                </div>
              </div>
            </div>
          )}
        </div>
      </ExpandablePanel>

      <WorkflowFooterNav
        backLabel="Back to Evaluate"
        onBack={onGoToEvaluation}
        continueLabel="Continue to Prototype"
        onContinue={onGoToStudio}
        helperText="Optional stage: skip directly to Concept Studio when you are satisfied with the concept."
      />
    </div>
  );
}

import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Check,
  Edit3,
  GitBranch,
  History,
  Layers,
  Sparkles,
  X,
} from 'lucide-react';
import {
  countContributionsByActor,
  inferConceptIdeationMode,
} from '../../core/conceptLifecycle';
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
  RiskTier,
} from '../../core/types';
import { apiRefineConcept, ApiClientError } from '../../services/apiClient';
import { AiLoadingPanel, ErrorBanner } from '../ErrorBanner';
import {
  AutoGrowTextarea,
  BriefContextStrip,
  ExpandablePanel,
  WorkflowFooterNav,
  WorkflowStageHeader,
} from '../WorkflowChrome';

interface IntelligentRefinementModuleProps {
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
  }) => void;
  onManualEditConcept: (
    conceptId: string,
    updates: Partial<CollaborationConcept>,
    editSummary?: string
  ) => void;
  onGoToEvaluation: () => void;
  onGoToStudio: () => void;
  onGoToIdeation: () => void;
}

export function IntelligentRefinementModule({
  brief,
  brandProfile,
  concepts,
  activeConceptId,
  evaluations,
  weights,
  versionHistory,
  onSelectActiveConcept,
  onApplyRefinement,
  onManualEditConcept,
  onGoToEvaluation,
  onGoToStudio,
  onGoToIdeation,
}: IntelligentRefinementModuleProps) {
  const [refineTab, setRefineTab] = useState<'ai' | 'manual'>('ai');
  const [feedback, setFeedback] = useState('');
  const [updatedConstraints, setUpdatedConstraints] = useState('');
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
  } | null>(null);

  const activeConcepts = concepts.filter((c) => !c.rejected);
  const selectedConcept =
    activeConcepts.find((c) => c.id === activeConceptId) || activeConcepts[0] || null;
  const currentEval = selectedConcept ? evaluations[selectedConcept.id] : undefined;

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
    setRefineTab('manual');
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

  const stagedDeltaComparison = useMemo(() => {
    if (!stagedAiRevision || !currentEval) return null;
    return computeRefinementDelta(
      currentEval.criteria,
      stagedAiRevision.newEvaluation.criteria,
      weights
    );
  }, [stagedAiRevision, currentEval, weights]);

  const handleRunRefinement = async () => {
    if (!selectedConcept) return;
    setError(null);
    if (!feedback.trim() && !updatedConstraints.trim()) {
      setError('Describe what should be refined, or supply updated constraints.');
      return;
    }
    setLoading(true);
    try {
      const res = await apiRefineConcept({
        brief,
        brandProfile,
        concept: selectedConcept,
        previousEvaluation: currentEval,
        feedback,
        updatedConstraints,
      });

      setStagedAiRevision({
        conceptId: selectedConcept.id,
        refinedConcept: res.refinedConcept,
        newEvaluation: res.newEvaluation,
        feedbackApplied: feedback.trim() || updatedConstraints.trim(),
        changeSummary: res.changeSummary,
        whyChanged: res.whyChanged,
        strategicTradeOffs: res.strategicTradeOffs,
        evidenceVsConceptChanges: res.evidenceVsConceptChanges,
      });
    } catch (err) {
      setError(err instanceof Error ? err : String(err));
    } finally {
      setLoading(false);
    }
  };

  const handleAcceptStagedRevision = () => {
    if (!stagedAiRevision) return;
    onApplyRefinement({
      ...stagedAiRevision,
      actor: 'ai',
      editType: 'ai-refinement',
    });
    setInspectVersionNum(stagedAiRevision.refinedConcept.versionNumber);
    setStagedAiRevision(null);
    setFeedback('');
    setUpdatedConstraints('');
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
          description="Iterate concepts via AI-assisted refinement or direct manual revisions while preserving version history."
        />
        <div className="border border-[#2C2A27] bg-[#1B1B1B] p-12 text-center space-y-4">
          <h2 className="font-serif text-2xl font-medium text-[#F3F0E9]">
            No Concept Selected for Refinement
          </h2>
          <p className="mx-auto max-w-lg text-sm text-[#A09D96]">
            Generate or author a collaboration concept first to iterate and track
            versioned score trade-offs.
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

  const inspectedVersion =
    versions.find((v) => v.versionNumber === inspectVersionNum) || latestVersion;

  return (
    <div className="space-y-5">
      <WorkflowStageHeader
        stageLabel="Stage 04 · Refine"
        title="Intelligent Refinement & Trade-Off Ledger"
        description="Strengthen concepts via AI-assisted refinement (reviewed before saving) or direct manual revisions. Prior snapshots remain preserved."
        nextActionHint="Propose an AI revision, apply manual edits, or continue to Prototype in Concept Studio."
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
              }}
              className="border border-[#2C2A27] bg-[#1B1B1B] px-3.5 py-2.5 text-xs text-[#F3F0E9] max-w-[280px]"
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
              className="inline-flex items-center gap-2 border border-[#C6A66B] bg-[#C6A66B]/10 px-4 py-2.5 text-xs font-medium text-[#E4D4B5] hover:bg-[#C6A66B]/20 whitespace-nowrap"
            >
              <Layers className="h-3.5 w-3.5" />
              Open in Concept Studio
            </button>
          </>
        }
      />

      <BriefContextStrip brief={brief} onEditBrief={onGoToIdeation} />

      {currentEval?.needsReassessment && (
        <div className="border border-[#C6A66B] bg-[#1D1912] px-5 py-4 flex flex-wrap items-center justify-between gap-4 text-xs">
          <div className="space-y-1">
            <div className="font-medium text-[#C6A66B] flex items-center gap-1.5">
              <AlertTriangle className="h-4 w-4" />
              Existing Evaluation Requires Reassessment
            </div>
            <p className="text-[#A09D96]">
              {currentEval.reassessmentReason ||
                'Manual edits have been made since the last formal rubric audit.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onGoToEvaluation}
            className="inline-flex items-center gap-1.5 bg-[#C6A66B] px-4 py-2 font-semibold text-[#101010] whitespace-nowrap"
          >
            <BarChart3 className="h-3.5 w-3.5" />
            Re-Run Evaluation
          </button>
        </div>
      )}

      {error && (
        <ErrorBanner
          error={error}
          onRetry={refineTab === 'ai' ? handleRunRefinement : undefined}
          onDismiss={() => setError(null)}
        />
      )}

      {loading && (
        <AiLoadingPanel
          title="Preparing Proposed AI Revision & Grounded Re-Score"
          stageDescription="Revising the concept while preserving its core proposition, documenting strategic trade-offs, and scoring the proposed revision for your review."
          substeps={[
            'Integrating strategist feedback & revised constraints',
            'Documenting what changed, why, and resulting trade-offs',
            'Scoring proposed revision under identical rubric anchors',
          ]}
        />
      )}

      {/* Refinement Input Workspace */}
      {selectedConcept && !loading && (
        <section className="border border-[#2C2A27] bg-[#1B1B1B] p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#2C2A27] pb-3.5">
            <div>
              <span className="text-xs text-[#C6A66B]">
                Current Version v{selectedConcept.versionNumber} ·{' '}
                {selectedConcept.partnerBrand} ·{' '}
                {IDEATION_MODE_METADATA[inferConceptIdeationMode(selectedConcept)].shortLabel}{' '}
                · H:{countContributionsByActor(selectedConcept).human} / AI:
                {countContributionsByActor(selectedConcept).ai}
              </span>
              <h2 className="font-serif text-2xl font-medium text-[#F3F0E9]">
                {selectedConcept.conceptName}
              </h2>
            </div>

            <div className="flex items-center gap-1 bg-[#101010] p-1 border border-[#2C2A27]">
              <button
                type="button"
                onClick={() => setRefineTab('ai')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs transition-colors whitespace-nowrap ${
                  refineTab === 'ai'
                    ? 'bg-[#C6A66B] text-[#101010] font-semibold'
                    : 'text-[#A09D96] hover:text-[#F3F0E9]'
                }`}
              >
                <Sparkles className="h-3 w-3" />
                AI-Assisted Refinement
              </button>
              <button
                type="button"
                onClick={openManualTab}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs transition-colors whitespace-nowrap ${
                  refineTab === 'manual'
                    ? 'bg-[#C6A66B] text-[#101010] font-semibold'
                    : 'text-[#A09D96] hover:text-[#F3F0E9]'
                }`}
              >
                <Edit3 className="h-3 w-3" />
                Direct Manual Revision
              </button>
            </div>
          </div>

          {refineTab === 'ai' ? (
            <div className="space-y-4">
              {currentEval && currentEval.strategicWeaknesses.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-xs text-[#A09D96]">
                    Address identified evaluation weaknesses (click to insert):
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {currentEval.strategicWeaknesses.slice(0, 3).map((w, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() =>
                          setFeedback((prev) =>
                            prev
                              ? `${prev}\nAddress weakness: ${w}`
                              : `Address weakness: ${w}`
                          )
                        }
                        className="border border-[#2C2A27] bg-[#101010] px-3 py-1.5 text-left text-xs text-[#E4D4B5] hover:border-[#C6A66B] transition-colors"
                      >
                        + {w.length > 90 ? `${w.slice(0, 90)}...` : w}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-1.5">
                  <label
                    htmlFor="refine-feedback"
                    className="block text-xs font-medium text-[#E4D4B5]"
                  >
                    Refinement Direction
                  </label>
                  <AutoGrowTextarea
                    id="refine-feedback"
                    minRows={2}
                    value={feedback}
                    onChange={(e) => setFeedback(e.target.value)}
                    placeholder="e.g., Reduce fixed hardware capex by licensing an existing chassis, strengthen verifiable GEO documentation..."
                    className="w-full border border-[#2C2A27] bg-[#101010] p-3 text-sm text-[#F3F0E9] focus:border-[#C6A66B] focus:outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="refine-constraints"
                    className="block text-xs font-medium text-[#E4D4B5]"
                  >
                    Updated Guardrails (Optional)
                  </label>
                  <AutoGrowTextarea
                    id="refine-constraints"
                    minRows={2}
                    value={updatedConstraints}
                    onChange={(e) => setUpdatedConstraints(e.target.value)}
                    placeholder="e.g., Launch as a 90-day pilot under $350k in Tokyo and London flagships first."
                    className="w-full border border-[#2C2A27] bg-[#101010] p-3 text-sm text-[#F3F0E9] focus:border-[#C6A66B] focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleRunRefinement}
                  className="inline-flex items-center gap-2 bg-[#C6A66B] px-6 py-2.5 text-xs font-semibold uppercase tracking-wider text-[#101010] hover:bg-[#E4D4B5]"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  Propose AI Revision (v{selectedConcept.versionNumber + 1})
                </button>
              </div>

              {stagedAiRevision &&
                stagedAiRevision.conceptId === selectedConcept.id && (
                  <div className="border border-[#C6A66B] bg-[#101010] p-6 space-y-5">
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#2C2A27] pb-3">
                      <div>
                        <span className="text-xs uppercase tracking-wider text-[#C6A66B]">
                          Staged AI Proposal · v{stagedAiRevision.refinedConcept.versionNumber}{' '}
                          (Your v{selectedConcept.versionNumber} remains untouched until accepted)
                        </span>
                        <h3 className="font-serif text-xl text-[#F3F0E9]">
                          {stagedAiRevision.refinedConcept.conceptName}
                        </h3>
                      </div>
                      {stagedDeltaComparison && (
                        <span className="font-mono text-xs text-[#E4D4B5]">
                          Proposed Score:{' '}
                          {roundDisplayScore(
                            stagedDeltaComparison.afterSummary.overallScore
                          )}
                          /100 (
                          {stagedDeltaComparison.overallDelta === null
                            ? 'Incomplete'
                            : `${stagedDeltaComparison.overallDelta > 0 ? '+' : ''}${stagedDeltaComparison.overallDelta.toFixed(1)}`}
                          )
                        </span>
                      )}
                    </div>

                    <p className="text-sm text-[#F3F0E9] leading-relaxed">
                      {stagedAiRevision.refinedConcept.description}
                    </p>

                    <div className="grid gap-4 md:grid-cols-2 text-xs">
                      <div className="border border-[#2C2A27] bg-[#1B1B1B] p-4 space-y-1">
                        <div className="text-[#C6A66B] font-medium">
                          Summary of Proposed Changes
                        </div>
                        <p className="text-[#F3F0E9]">
                          {stagedAiRevision.changeSummary}
                        </p>
                        <p className="text-[#A09D96]">
                          {stagedAiRevision.whyChanged}
                        </p>
                      </div>
                      <div className="border border-[#2C2A27] bg-[#1B1B1B] p-4 space-y-1">
                        <div className="text-[#E4D4B5] font-medium">
                          Surfaced Strategic Trade-Offs
                        </div>
                        <ul className="space-y-1 text-[#A09D96]">
                          {stagedAiRevision.strategicTradeOffs.map((t, i) => (
                            <li key={i}>· {t}</li>
                          ))}
                        </ul>
                      </div>
                    </div>

                    <div className="flex flex-wrap justify-end gap-3 border-t border-[#2C2A27] pt-4">
                      <button
                        type="button"
                        onClick={handleRejectStagedRevision}
                        className="inline-flex items-center gap-1.5 border border-[#8B3A3A] bg-[#1F1515] px-4 py-2 text-xs font-medium text-[#E07A7A] hover:bg-[#2A1B1B]"
                      >
                        <X className="h-3.5 w-3.5" />
                        Reject AI Suggestion (Keep v{selectedConcept.versionNumber})
                      </button>
                      <button
                        type="button"
                        onClick={handleAcceptStagedRevision}
                        className="inline-flex items-center gap-1.5 bg-[#C6A66B] px-5 py-2 text-xs font-semibold text-[#101010] hover:bg-[#E4D4B5]"
                      >
                        <Check className="h-3.5 w-3.5" />
                        Accept & Save v{stagedAiRevision.refinedConcept.versionNumber}
                      </button>
                    </div>
                  </div>
                )}
            </div>
          ) : (
            activeManualDraft && (
              <div className="space-y-4">
                <p className="text-xs text-[#A09D96]">
                  Directly revise any aspect of this collaboration. Saving preserves
                  v{selectedConcept.versionNumber} in Version History and marks any
                  existing evaluation as requiring reassessment.
                </p>

                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 text-xs">
                  <div className="space-y-1">
                    <label className="text-[#E4D4B5]">Concept Name *</label>
                    <input
                      type="text"
                      value={activeManualDraft.conceptName}
                      onChange={(e) =>
                        setManualDraft({
                          ...activeManualDraft,
                          conceptName: e.target.value,
                        })
                      }
                      className="w-full border border-[#2C2A27] bg-[#101010] px-3 py-2 text-[#F3F0E9]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[#E4D4B5]">Partner Brand *</label>
                    <input
                      type="text"
                      value={activeManualDraft.partnerBrand}
                      onChange={(e) =>
                        setManualDraft({
                          ...activeManualDraft,
                          partnerBrand: e.target.value,
                        })
                      }
                      className="w-full border border-[#2C2A27] bg-[#101010] px-3 py-2 text-[#F3F0E9]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[#E4D4B5]">Collaboration Type</label>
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
                      className="w-full border border-[#2C2A27] bg-[#101010] px-3 py-2 text-[#F3F0E9]"
                    >
                      <option value="product">Product</option>
                      <option value="service">Service</option>
                      <option value="experience">Experience</option>
                      <option value="campaign">Campaign</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-[#E4D4B5]">Risk Tier</label>
                    <select
                      value={activeManualDraft.riskTier}
                      onChange={(e) =>
                        setManualDraft({
                          ...activeManualDraft,
                          riskTier: e.target.value as RiskTier,
                        })
                      }
                      className="w-full border border-[#2C2A27] bg-[#101010] px-3 py-2 text-[#F3F0E9]"
                    >
                      <option value="Safe">Safe</option>
                      <option value="Balanced">Balanced</option>
                      <option value="Bold">Bold</option>
                    </select>
                  </div>
                </div>

                <div className="space-y-1 text-xs">
                  <label className="text-[#E4D4B5]">Concept Description *</label>
                  <AutoGrowTextarea
                    minRows={1}
                    value={activeManualDraft.description}
                    onChange={(e) =>
                      setManualDraft({
                        ...activeManualDraft,
                        description: e.target.value,
                      })
                    }
                    className="w-full border border-[#2C2A27] bg-[#101010] px-3 py-2 text-[#F3F0E9]"
                  />
                </div>

                <ExpandablePanel title="Edit Brand Contributions, Rationale, Audience & Risks">
                  <div className="grid gap-4 md:grid-cols-2 text-xs">
                    <div className="space-y-1">
                      <label className="text-[#E4D4B5]">
                        {brief.primaryBrand || 'Focal Brand'} Contribution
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
                        className="w-full border border-[#2C2A27] bg-[#101010] px-3 py-2 text-[#F3F0E9]"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[#E4D4B5]">Partner Contribution</label>
                      <input
                        type="text"
                        value={activeManualDraft.partnerBrandContribution}
                        onChange={(e) =>
                          setManualDraft({
                            ...activeManualDraft,
                            partnerBrandContribution: e.target.value,
                          })
                        }
                        className="w-full border border-[#2C2A27] bg-[#101010] px-3 py-2 text-[#F3F0E9]"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[#E4D4B5]">Business Objectives</label>
                      <AutoGrowTextarea
                        minRows={1}
                        value={activeManualDraft.businessObjectiveAddressed}
                        onChange={(e) =>
                          setManualDraft({
                            ...activeManualDraft,
                            businessObjectiveAddressed: e.target.value,
                          })
                        }
                        className="w-full border border-[#2C2A27] bg-[#101010] px-3 py-2 text-[#F3F0E9]"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[#E4D4B5]">Target Audience</label>
                      <AutoGrowTextarea
                        minRows={1}
                        value={activeManualDraft.targetAudience}
                        onChange={(e) =>
                          setManualDraft({
                            ...activeManualDraft,
                            targetAudience: e.target.value,
                          })
                        }
                        className="w-full border border-[#2C2A27] bg-[#101010] px-3 py-2 text-[#F3F0E9]"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[#E4D4B5]">
                        Strategic Rationale & Creative Connection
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
                        className="w-full border border-[#2C2A27] bg-[#101010] px-3 py-2 text-[#F3F0E9]"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[#E4D4B5]">
                        Preliminary Risks & Assumptions (1 per line)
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
                        className="w-full border border-[#2C2A27] bg-[#101010] px-3 py-2 text-[#F3F0E9]"
                      />
                    </div>
                  </div>
                </ExpandablePanel>

                <div className="space-y-1 text-xs">
                  <label className="text-[#C6A66B]">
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
                    className="w-full border border-[#2C2A27] bg-[#101010] px-3 py-2 text-[#F3F0E9]"
                  />
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={handleSaveDirectManualRevision}
                    className="inline-flex items-center gap-2 bg-[#C6A66B] px-5 py-2.5 text-xs font-semibold uppercase tracking-wider text-[#101010] hover:bg-[#E4D4B5]"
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
        <section className="border border-[#2C2A27] bg-[#1B1B1B] p-6 sm:p-8 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#2C2A27] pb-4">
            <div className="space-y-1">
              <span className="text-xs uppercase tracking-wider text-[#C6A66B]">
                Before-and-After Rubric Comparison
              </span>
              <h2 className="font-serif text-2xl font-medium text-[#F3F0E9]">
                Version {previousVersion.versionNumber} → Version{' '}
                {latestVersion.versionNumber}
              </h2>
            </div>
            {latestVersion.changeSummary && (
              <button
                type="button"
                onClick={() => setExpandAllDelta((v) => !v)}
                className="text-xs text-[#C6A66B] hover:underline underline-offset-4 whitespace-nowrap"
              >
                {expandAllDelta ? 'Collapse Rationale & Trade-Offs' : 'Expand Rationale & Trade-Offs'}
              </button>
            )}
          </div>

          {latestVersion.changeSummary && (
            <ExpandablePanel
              title="Revision Rationale, Trade-Offs & Evidence Distinction"
              subtitle={latestVersion.changeSummary}
              open={expandAllDelta}
              onOpenChange={setExpandAllDelta}
              rightSummary={
                <span className="font-mono text-[11px] text-[#A09D96]">
                  {(latestVersion.strategicTradeOffs || []).length} trade-offs
                </span>
              }
            >
              <div className="grid gap-4 md:grid-cols-2 text-xs">
                <div className="border border-[#2C2A27] bg-[#101010] p-4 space-y-1.5">
                  <div className="text-[#C6A66B] font-medium">
                    What Changed & Why
                  </div>
                  <p className="text-[#F3F0E9] leading-relaxed">
                    {latestVersion.changeSummary}
                  </p>
                  <p className="text-[#A09D96] leading-relaxed">
                    {latestVersion.whyChanged}
                  </p>
                </div>
                <div className="border border-[#2C2A27] bg-[#101010] p-4 space-y-1.5">
                  <div className="text-[#E4D4B5] font-medium">
                    Strategic Trade-Offs & Evidence Distinction
                  </div>
                  <ul className="space-y-1 text-[#A09D96]">
                    {(latestVersion.strategicTradeOffs || []).map((t, i) => (
                      <li key={i}>· {t}</li>
                    ))}
                  </ul>
                  {latestVersion.evidenceVsConceptChanges && (
                    <p className="text-[#A09D96] pt-1 border-t border-[#2C2A27]">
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
                <tr className="border-b border-[#2C2A27] text-[#A09D96]">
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
              <tbody className="divide-y divide-[#2C2A27]">
                {deltaComparison.criterionDeltas.map((cd) => {
                  const b = cd.beforeCompleteScore ?? cd.beforeProvisionalScore;
                  const a = cd.afterCompleteScore ?? cd.afterProvisionalScore;
                  return (
                    <tr key={cd.criterionId}>
                      <td className="py-3 pr-4 font-medium text-[#F3F0E9]">
                        {cd.criterionLabel}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-[#A09D96]">
                        {roundDisplayScore(b)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-[#F3F0E9]">
                        {roundDisplayScore(a)}
                      </td>
                      <td
                        className={`py-3 pl-3 text-right font-mono tabular-nums ${
                          cd.scoreDelta === null
                            ? 'text-[#A09D96]'
                            : cd.scoreDelta > 0
                              ? 'text-[#C6A66B]'
                              : cd.scoreDelta < 0
                                ? 'text-[#E07A7A]'
                                : 'text-[#A09D96]'
                        }`}
                      >
                        {cd.scoreDelta === null
                          ? '—'
                          : `${cd.scoreDelta > 0 ? '+' : ''}${cd.scoreDelta.toFixed(1)}`}
                      </td>
                    </tr>
                  );
                })}
                <tr className="bg-[#101010]">
                  <td className="py-3 pr-4 font-semibold text-[#E4D4B5]">
                    Overall Composite
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-[#A09D96]">
                    {roundDisplayScore(deltaComparison.beforeSummary.overallScore)}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-[#C6A66B]">
                    {roundDisplayScore(deltaComparison.afterSummary.overallScore)}
                  </td>
                  <td className="py-3 pl-3 text-right font-mono tabular-nums text-[#E4D4B5]">
                    {deltaComparison.overallDelta === null
                      ? 'Incomplete'
                      : `${deltaComparison.overallDelta > 0 ? '+' : ''}${deltaComparison.overallDelta.toFixed(1)}`}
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
          <span className="inline-flex items-center gap-1.5 text-xs text-[#C6A66B]">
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
                    ? 'border-[#C6A66B] bg-[#C6A66B]/15 text-[#F3F0E9]'
                    : 'border-[#2C2A27] bg-[#101010] text-[#A09D96]'
                }`}
              >
                <GitBranch className="inline h-3 w-3 mr-1.5 text-[#C6A66B]" />
                v{v.versionNumber} ·{' '}
                {v.actor === 'human'
                  ? 'Human'
                  : v.actor === 'ai'
                    ? 'AI'
                    : v.editType || 'Snapshot'}{' '}
                ·{' '}
                {new Date(v.timestamp).toLocaleTimeString([], {
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </button>
            ))}
          </div>

          {inspectedVersion && (
            <div className="border border-[#2C2A27] bg-[#101010] p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#C6A66B]">
                <span>
                  Snapshot v{inspectedVersion.versionNumber} ·{' '}
                  {inspectedVersion.concept.conceptName}
                </span>
                <span className="text-[#A09D96]">
                  {inspectedVersion.editType || 'initial'} ·{' '}
                  {inspectedVersion.concept.riskTier} Tier ·{' '}
                  {inspectedVersion.concept.collaborationType}
                </span>
              </div>
              {inspectedVersion.changeSummary && (
                <p className="text-xs text-[#E4D4B5]">
                  Revision Note: {inspectedVersion.changeSummary}
                </p>
              )}
              {inspectedVersion.feedbackApplied && (
                <p className="text-xs text-[#E4D4B5]">
                  Feedback applied: {inspectedVersion.feedbackApplied}
                </p>
              )}
              <p className="text-sm leading-relaxed text-[#F3F0E9]">
                {inspectedVersion.concept.description}
              </p>
              <div className="grid gap-3 sm:grid-cols-2 text-xs text-[#A09D96] pt-2 border-t border-[#2C2A27]">
                <div>
                  <span className="text-[#E4D4B5] font-medium">
                    Primary Brand Contribution:{' '}
                  </span>
                  {inspectedVersion.concept.primaryBrandContribution}
                </div>
                <div>
                  <span className="text-[#E4D4B5] font-medium">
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

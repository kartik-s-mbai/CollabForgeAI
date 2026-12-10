import { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  Compass,
  Edit3,
  FileText,
  Layers,
  Search,
  Sparkles,
  UserCheck,
  X,
} from 'lucide-react';
import type {
  BrandIntelligenceProfile,
  BusinessBrief,
  CollaborationConcept,
  ConceptEvaluation,
  ConceptPrototype,
} from '../../core/types';
import {
  apiGeneratePrototype,
  ApiClientError,
} from '../../services/apiClient';
import { AiLoadingPanel, ErrorBanner } from '../ErrorBanner';
import {
  AutoGrowTextarea,
  BriefContextStrip,
  ExpandablePanel,
  WorkflowFooterNav,
  WorkflowStageHeader,
} from '../WorkflowChrome';

interface ConceptStudioModuleProps {
  brief: BusinessBrief;
  brandProfile: BrandIntelligenceProfile | null;
  concepts: CollaborationConcept[];
  activeConceptId: string | null;
  evaluations: Record<string, ConceptEvaluation>;
  prototypes: Record<string, ConceptPrototype>;
  onSelectActiveConcept: (id: string) => void;
  onSavePrototype: (conceptId: string, prototype: ConceptPrototype) => void;
  onGoToRefinement?: () => void;
  onGoToReport: () => void;
  onGoToIdeation: () => void;
}

type StudioTab = 'blueprint' | 'partner-roadmap' | 'geo';

function createEmptyManualPrototype(
  brief: BusinessBrief,
  concept: CollaborationConcept
): ConceptPrototype {
  return {
    conceptId: concept.id,
    versionNumber: concept.versionNumber,
    generatedAt: new Date().toISOString(),
    modelUsed: 'human-authored',
    hasManualEdits: true,
    conceptName: concept.conceptName,
    valueProposition: concept.potentialStrategicValue,
    targetPersona: {
      name: 'Core Collaboration Consumer',
      profile:
        concept.targetAudience ||
        brief.targetAudience ||
        'Primary target audience segment',
      coreMotivations: ['Distinctive utility', 'Authentic brand alignment'],
      painPoints: ['Fragmented alternatives'],
    },
    consumerProblemAddressed: concept.consumerProblemOrOpportunity,
    offeringDescription: concept.description,
    coreFeatures: [
      {
        title: 'Core Collaboration Feature',
        mechanism: concept.primaryBrandContribution,
        benefit: concept.partnerBrandContribution,
      },
    ],
    customerJourney: [
      {
        stageNumber: 1,
        stageName: 'Discovery',
        consumerAction: 'Encounters joint launch narrative',
        frontstageTouchpoint: 'Flagship retail & digital landing experience',
        backstagePartnerOperations: 'Synchronized launch assets & press briefing',
        valueDelivered: 'Immediate awareness of dual-brand proposition',
      },
      {
        stageNumber: 2,
        stageName: 'Evaluation',
        consumerAction: 'Inspects specifications and origin provenance',
        frontstageTouchpoint: 'Interactive product specification sheet',
        backstagePartnerOperations: 'Technical documentation QA across both teams',
        valueDelivered: 'Credible verification of quality & fit',
      },
      {
        stageNumber: 3,
        stageName: 'Acquisition / Participation',
        consumerAction: 'Purchases or reserves participation',
        frontstageTouchpoint: 'Co-branded checkout or booking portal',
        backstagePartnerOperations: 'Fulfillment allocation & inventory sync',
        valueDelivered: 'Seamless onboarding to collaboration offering',
      },
      {
        stageNumber: 4,
        stageName: 'Core Experience',
        consumerAction: 'Uses combined product/service experience',
        frontstageTouchpoint: 'Primary physical or service delivery ritual',
        backstagePartnerOperations: 'Joint SLA monitoring & support routing',
        valueDelivered: 'Differentiated utility unattainable separately',
      },
      {
        stageNumber: 5,
        stageName: 'Advocacy & Follow-Through',
        consumerAction: 'Shares experience and explores follow-on offerings',
        frontstageTouchpoint: 'Post-experience documentation & community touchpoint',
        backstagePartnerOperations: 'Retention analytics & post-pilot review',
        valueDelivered: 'Long-term brand affinity across both partner ecosystems',
      },
    ],
    stepByStepInteraction: [
      'Consumer discovers co-branded proposition via curated editorial or retail placement.',
      'Reviews verifiable specifications uniting both partners’ capabilities.',
      'Completes pilot purchase or booking through shared channel.',
    ],
    partnerRoles: {
      primaryBrandContributions: [concept.primaryBrandContribution],
      primaryBrandBenefits: ['Expanded category authority and audience reach'],
      partnerBrandContributions: [concept.partnerBrandContribution],
      partnerBrandBenefits: ['Incremental acquisition and premium brand halo'],
    },
    resourceAndPartnershipRequirements: ['Co-governance SLA', 'Pilot budget sign-off'],
    brandPositioningImplications: concept.creativeConnectionExplanation,
    commercialConsiderations: concept.businessObjectiveAddressed,
    implementationRoadmap: [
      {
        phase: 'Phase 1: Pilot Scoping',
        timeframe: 'Weeks 1–6',
        milestones: ['Finalize joint IP terms', 'Validate supply & compliance'],
      },
    ],
    risksAndAssumptions: concept.preliminaryRisksAndAssumptions,
    recommendedValidationMethods: [
      'Small-batch consumer concierge test',
      'Unit-economics stress test',
    ],
    geoOpportunities: {
      disclaimer:
        'Hypothetical GEO considerations for future testing; not measured AI visibility.',
      consumerDiscoveryQueries: [
        `best ${concept.collaborationType} collaboration between ${brief.primaryBrand || 'focal brand'} and ${concept.partnerBrand}`,
      ],
      potentialNewBrandAssociations: [
        'Cross-industry innovation',
        'Verified craft collaboration',
      ],
      credibleContentAssets: [
        'Technical collaboration whitepaper & methodology specification',
      ],
      thirdPartyAuthorityOpportunities: [
        'Independent category design & consumer press reviews',
      ],
      proposedTestingMethods: ['Post-launch multi-engine citation tracking'],
    },
  };
}

export function ConceptStudioModule({
  brief,
  brandProfile,
  concepts,
  activeConceptId,
  evaluations,
  prototypes,
  onSelectActiveConcept,
  onSavePrototype,
  onGoToRefinement,
  onGoToReport,
  onGoToIdeation,
}: ConceptStudioModuleProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<ApiClientError | Error | string | null>(null);
  const [activeJourneyStage, setActiveJourneyStage] = useState(0);
  const [studioTab, setStudioTab] = useState<StudioTab>('blueprint');
  const [confirmOverwriteRegen, setConfirmOverwriteRegen] = useState(false);
  const [editDraft, setEditDraft] = useState<ConceptPrototype | null>(null);
  const [expandedProtoSections, setExpandedProtoSections] = useState<
    Record<string, boolean>
  >({ features: true });

  const activeConcepts = concepts.filter((c) => !c.rejected);
  const selectedConcept =
    activeConcepts.find((c) => c.id === activeConceptId) || activeConcepts[0] || null;
  const prototype = selectedConcept ? prototypes[selectedConcept.id] : undefined;

  const executeGeneratePrototype = async () => {
    if (!selectedConcept) return;
    setError(null);
    setConfirmOverwriteRegen(false);
    setEditDraft(null);
    setLoading(true);
    try {
      const res = await apiGeneratePrototype({
        brief,
        brandProfile,
        concept: selectedConcept,
        evaluation: evaluations[selectedConcept.id],
      });
      onSavePrototype(selectedConcept.id, res.prototype);
      setActiveJourneyStage(0);
      setStudioTab('blueprint');
    } catch (err) {
      setError(err instanceof Error ? err : String(err));
    } finally {
      setLoading(false);
    }
  };

  const handleRequestRegenerate = () => {
    if (prototype?.hasManualEdits) {
      setConfirmOverwriteRegen(true);
      return;
    }
    void executeGeneratePrototype();
  };

  const handleStartManualPrototype = () => {
    if (!selectedConcept) return;
    const blank = createEmptyManualPrototype(brief, selectedConcept);
    setEditDraft(blank);
  };

  const handleSaveManualEdit = () => {
    if (!selectedConcept || !editDraft) return;
    onSavePrototype(selectedConcept.id, {
      ...editDraft,
      hasManualEdits: true,
      generatedAt: new Date().toISOString(),
    });
    setEditDraft(null);
  };

  if (activeConcepts.length === 0) {
    return (
      <div className="space-y-8">
        <WorkflowStageHeader
          stageLabel="Stage 05 · Prototype"
          title="Concept Studio"
          description="Translate any collaboration concept into an editable operational prototype, Service Blueprint, and hypothetical GEO plan."
        />
        <div className="border border-[#2C2A27] bg-[#1B1B1B] p-12 text-center space-y-4">
          <h2 className="font-serif text-2xl font-medium text-[#F3F0E9]">
            Concept Studio Requires a Collaboration Concept
          </h2>
          <p className="mx-auto max-w-lg text-sm text-[#A09D96]">
            Select, author, or generate a collaboration concept first, then build
            an operational partial prototype and service blueprint here.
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

  const displayedProto =
    editDraft && editDraft.conceptId === selectedConcept?.id ? editDraft : prototype;
  const activeStage =
    displayedProto?.customerJourney[activeJourneyStage] ||
    displayedProto?.customerJourney[0];

  return (
    <div className="space-y-5">
      <WorkflowStageHeader
        stageLabel="Stage 05 · Prototype"
        title="Concept Studio"
        description="Translate any collaboration concept (human-led or AI-generated) into an editable operational partial prototype showing customer interaction stages, partner mechanics, roadmap, and hypothetical GEO opportunities."
        nextActionHint={
          prototype
            ? 'Inspect Service Blueprint, Partner Roles, or GEO Plan below, edit manually, or continue to Report.'
            : 'Build an operational partial prototype with AI or author one manually.'
        }
        rightControls={
          <>
            <select
              aria-label="Select concept for Concept Studio"
              value={selectedConcept?.id || ''}
              onChange={(e) => {
                onSelectActiveConcept(e.target.value);
                setActiveJourneyStage(0);
                setEditDraft(null);
                setConfirmOverwriteRegen(false);
              }}
              className="border border-[#2C2A27] bg-[#1B1B1B] px-3.5 py-2.5 text-xs text-[#F3F0E9] max-w-[260px]"
            >
              {activeConcepts.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.conceptName} ({c.partnerBrand}) · v{c.versionNumber}
                </option>
              ))}
            </select>

            {prototype && !editDraft && (
              <button
                type="button"
                onClick={() => setEditDraft(structuredClone(prototype))}
                className="inline-flex items-center gap-1.5 border border-[#C6A66B] bg-[#1B1B1B] px-4 py-2.5 text-xs text-[#E4D4B5] hover:bg-[#C6A66B]/15 whitespace-nowrap"
              >
                <Edit3 className="h-3.5 w-3.5 text-[#C6A66B]" />
                Edit Prototype
              </button>
            )}

            <button
              type="button"
              onClick={handleRequestRegenerate}
              disabled={loading || !selectedConcept}
              className="inline-flex items-center gap-2 bg-[#C6A66B] px-5 py-2.5 text-xs font-semibold uppercase tracking-wider text-[#101010] hover:bg-[#E4D4B5] disabled:opacity-50 whitespace-nowrap"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {prototype ? 'Regenerate Prototype' : 'Build Partial Prototype'}
            </button>

            {prototype && (
              <button
                type="button"
                onClick={onGoToReport}
                className="inline-flex items-center gap-2 border border-[#2C2A27] bg-[#1B1B1B] px-4 py-2.5 text-xs text-[#E4D4B5] hover:border-[#C6A66B] whitespace-nowrap"
              >
                <FileText className="h-3.5 w-3.5 text-[#C6A66B]" />
                Strategy Report
              </button>
            )}
          </>
        }
      />

      <BriefContextStrip brief={brief} onEditBrief={onGoToIdeation} />

      {confirmOverwriteRegen && (
        <div className="border border-[#8A6D3B] bg-[#1D1912] p-4 flex flex-wrap items-center justify-between gap-4 text-xs">
          <div className="space-y-1 text-[#E4D4B5]">
            <div className="font-medium flex items-center gap-1.5">
              <AlertTriangle className="h-4 w-4 text-[#C6A66B]" />
              Confirm Overwriting Manually Edited Prototype
            </div>
            <p className="text-[#A09D96]">
              You have manually edited this prototype. Regenerating with AI will
              overwrite your custom changes.
            </p>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setConfirmOverwriteRegen(false)}
              className="border border-[#2C2A27] px-3 py-1.5 text-[#A09D96]"
            >
              Keep My Prototype
            </button>
            <button
              type="button"
              onClick={() => void executeGeneratePrototype()}
              className="bg-[#C6A66B] px-4 py-1.5 font-semibold text-[#101010]"
            >
              Confirm Regenerate
            </button>
          </div>
        </div>
      )}

      {error && (
        <ErrorBanner
          error={error}
          onRetry={handleRequestRegenerate}
          onDismiss={() => setError(null)}
        />
      )}

      {loading && (
        <AiLoadingPanel
          title="Architecting Operational Partial Prototype"
          stageDescription={`Designing customer journey stages, frontstage/backstage service blueprint, partner mechanics, and hypothetical GEO plan for "${selectedConcept?.conceptName}".`}
          substeps={[
            'Defining target consumer persona & mechanism-to-benefit features',
            'Mapping 5-stage Service Blueprint & partner operations',
            'Structuring phased validation roadmap & commercial requirements',
            'Identifying hypothetical GEO discovery queries & information assets',
          ]}
        />
      )}

      {!prototype && !editDraft && !loading && selectedConcept && (
        <div className="border border-[#2C2A27] bg-[#1B1B1B] p-10 text-center space-y-4">
          <Layers className="h-7 w-7 text-[#C6A66B] mx-auto" />
          <h2 className="font-serif text-2xl font-medium text-[#F3F0E9]">
            {selectedConcept.conceptName} ({brief.primaryBrand} ×{' '}
            {selectedConcept.partnerBrand})
          </h2>
          <p className="mx-auto max-w-xl text-sm text-[#A09D96]">
            Generate a concrete operational prototype with an interactive
            Customer Journey & Service Blueprint using AI—or author the
            prototype blueprint manually from scratch.
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={handleStartManualPrototype}
              className="inline-flex items-center gap-2 border border-[#C6A66B] bg-[#101010] px-5 py-3 text-xs font-medium text-[#E4D4B5] hover:bg-[#C6A66B]/15"
            >
              <Edit3 className="h-3.5 w-3.5 text-[#C6A66B]" />
              Author Prototype Manually
            </button>
            <button
              type="button"
              onClick={handleRequestRegenerate}
              className="inline-flex items-center gap-2 bg-[#C6A66B] px-6 py-3 text-xs font-semibold uppercase tracking-wider text-[#101010]"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Generate Partial Prototype
            </button>
          </div>
        </div>
      )}

      {/* Editable Prototype Workspace */}
      {editDraft && editDraft.conceptId === selectedConcept?.id && !loading && (
        <section className="border border-[#C6A66B] bg-[#1B1B1B] p-6 sm:p-8 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#2C2A27] pb-4">
            <div>
              <span className="text-xs uppercase tracking-wider text-[#C6A66B]">
                Direct Prototype Authoring & Editing
              </span>
              <h2 className="font-serif text-2xl font-medium text-[#F3F0E9]">
                Edit Partial Prototype & Service Blueprint
              </h2>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setEditDraft(null)}
                className="inline-flex items-center gap-1 border border-[#2C2A27] px-3.5 py-2 text-xs text-[#A09D96]"
              >
                <X className="h-3.5 w-3.5" />
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveManualEdit}
                className="inline-flex items-center gap-1.5 bg-[#C6A66B] px-5 py-2 text-xs font-semibold text-[#101010]"
              >
                <Check className="h-3.5 w-3.5" />
                Save Prototype Changes
              </button>
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2 text-xs">
            <div className="space-y-1.5">
              <label className="text-[#E4D4B5]">Concept Name</label>
              <input
                type="text"
                value={editDraft.conceptName}
                onChange={(e) =>
                  setEditDraft({ ...editDraft, conceptName: e.target.value })
                }
                className="w-full border border-[#2C2A27] bg-[#101010] px-3 py-2 text-[#F3F0E9]"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-[#E4D4B5]">Target Persona Name</label>
              <input
                type="text"
                value={editDraft.targetPersona.name}
                onChange={(e) =>
                  setEditDraft({
                    ...editDraft,
                    targetPersona: {
                      ...editDraft.targetPersona,
                      name: e.target.value,
                    },
                  })
                }
                className="w-full border border-[#2C2A27] bg-[#101010] px-3 py-2 text-[#F3F0E9]"
              />
            </div>
          </div>

          <div className="grid gap-3 md:grid-cols-2 text-xs">
            <div className="space-y-1">
              <label className="text-[#E4D4B5]">Value Proposition</label>
              <AutoGrowTextarea
                minRows={1}
                value={editDraft.valueProposition}
                onChange={(e) =>
                  setEditDraft({ ...editDraft, valueProposition: e.target.value })
                }
                className="w-full border border-[#2C2A27] bg-[#101010] px-3 py-2 text-[#F3F0E9]"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[#E4D4B5]">Target Persona Profile</label>
              <AutoGrowTextarea
                minRows={1}
                value={editDraft.targetPersona.profile}
                onChange={(e) =>
                  setEditDraft({
                    ...editDraft,
                    targetPersona: {
                      ...editDraft.targetPersona,
                      profile: e.target.value,
                    },
                  })
                }
                className="w-full border border-[#2C2A27] bg-[#101010] px-3 py-2 text-[#F3F0E9]"
              />
            </div>
          </div>

          <div className="space-y-1 text-xs">
            <label className="text-[#E4D4B5]">Offering Description</label>
            <AutoGrowTextarea
              minRows={1}
              value={editDraft.offeringDescription}
              onChange={(e) =>
                setEditDraft({
                  ...editDraft,
                  offeringDescription: e.target.value,
                })
              }
              className="w-full border border-[#2C2A27] bg-[#101010] px-3 py-2 text-[#F3F0E9]"
            />
          </div>

          {/* Journey Stages Editor */}
          <div className="space-y-3 border-t border-[#2C2A27] pt-4">
            <h3 className="text-xs uppercase tracking-wider text-[#C6A66B]">
              Service Blueprint Stages (Editable)
            </h3>
            <div className="space-y-3">
              {editDraft.customerJourney.map((stage, idx) => (
                <div
                  key={stage.stageNumber}
                  className="border border-[#2C2A27] bg-[#101010] p-4 grid gap-3 md:grid-cols-5 text-xs"
                >
                  <div className="space-y-1">
                    <label className="text-[#C6A66B]">
                      0{stage.stageNumber}. Stage Name
                    </label>
                    <input
                      type="text"
                      value={stage.stageName}
                      onChange={(e) =>
                        setEditDraft({
                          ...editDraft,
                          customerJourney: editDraft.customerJourney.map((s, i) =>
                            i === idx ? { ...s, stageName: e.target.value } : s
                          ),
                        })
                      }
                      className="w-full border border-[#2C2A27] bg-[#1B1B1B] px-2.5 py-1.5 text-[#F3F0E9]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[#E4D4B5]">Consumer Action</label>
                    <textarea
                      rows={2}
                      value={stage.consumerAction}
                      onChange={(e) =>
                        setEditDraft({
                          ...editDraft,
                          customerJourney: editDraft.customerJourney.map((s, i) =>
                            i === idx
                              ? { ...s, consumerAction: e.target.value }
                              : s
                          ),
                        })
                      }
                      className="w-full border border-[#2C2A27] bg-[#1B1B1B] px-2.5 py-1.5 text-[#F3F0E9]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[#E4D4B5]">Frontstage</label>
                    <textarea
                      rows={2}
                      value={stage.frontstageTouchpoint}
                      onChange={(e) =>
                        setEditDraft({
                          ...editDraft,
                          customerJourney: editDraft.customerJourney.map((s, i) =>
                            i === idx
                              ? { ...s, frontstageTouchpoint: e.target.value }
                              : s
                          ),
                        })
                      }
                      className="w-full border border-[#2C2A27] bg-[#1B1B1B] px-2.5 py-1.5 text-[#F3F0E9]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[#E4D4B5]">Backstage Ops</label>
                    <textarea
                      rows={2}
                      value={stage.backstagePartnerOperations}
                      onChange={(e) =>
                        setEditDraft({
                          ...editDraft,
                          customerJourney: editDraft.customerJourney.map((s, i) =>
                            i === idx
                              ? {
                                  ...s,
                                  backstagePartnerOperations: e.target.value,
                                }
                              : s
                          ),
                        })
                      }
                      className="w-full border border-[#2C2A27] bg-[#1B1B1B] px-2.5 py-1.5 text-[#F3F0E9]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[#E4D4B5]">Value Delivered</label>
                    <textarea
                      rows={2}
                      value={stage.valueDelivered}
                      onChange={(e) =>
                        setEditDraft({
                          ...editDraft,
                          customerJourney: editDraft.customerJourney.map((s, i) =>
                            i === idx
                              ? { ...s, valueDelivered: e.target.value }
                              : s
                          ),
                        })
                      }
                      className="w-full border border-[#2C2A27] bg-[#1B1B1B] px-2.5 py-1.5 text-[#F3F0E9]"
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2 text-xs border-t border-[#2C2A27] pt-4">
            <div className="space-y-1.5">
              <label className="text-[#E4D4B5]">
                Consumer Interaction Steps (1 per line)
              </label>
              <textarea
                rows={4}
                value={editDraft.stepByStepInteraction.join('\n')}
                onChange={(e) =>
                  setEditDraft({
                    ...editDraft,
                    stepByStepInteraction: e.target.value
                      .split('\n')
                      .map((l) => l.trim())
                      .filter(Boolean),
                  })
                }
                className="w-full border border-[#2C2A27] bg-[#101010] px-3 py-2 text-[#F3F0E9]"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-[#E4D4B5]">
                Hypothetical GEO Consumer Discovery Queries (1 per line)
              </label>
              <textarea
                rows={4}
                value={editDraft.geoOpportunities.consumerDiscoveryQueries.join(
                  '\n'
                )}
                onChange={(e) =>
                  setEditDraft({
                    ...editDraft,
                    geoOpportunities: {
                      ...editDraft.geoOpportunities,
                      consumerDiscoveryQueries: e.target.value
                        .split('\n')
                        .map((l) => l.trim())
                        .filter(Boolean),
                    },
                  })
                }
                className="w-full border border-[#2C2A27] bg-[#101010] px-3 py-2 text-[#F3F0E9]"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-[#E4D4B5]">
                Recommended Validation Methods (1 per line)
              </label>
              <textarea
                rows={3}
                value={editDraft.recommendedValidationMethods.join('\n')}
                onChange={(e) =>
                  setEditDraft({
                    ...editDraft,
                    recommendedValidationMethods: e.target.value
                      .split('\n')
                      .map((l) => l.trim())
                      .filter(Boolean),
                  })
                }
                className="w-full border border-[#2C2A27] bg-[#101010] px-3 py-2 text-[#F3F0E9]"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-[#E4D4B5]">
                Risks & Assumptions (1 per line)
              </label>
              <textarea
                rows={3}
                value={editDraft.risksAndAssumptions.join('\n')}
                onChange={(e) =>
                  setEditDraft({
                    ...editDraft,
                    risksAndAssumptions: e.target.value
                      .split('\n')
                      .map((l) => l.trim())
                      .filter(Boolean),
                  })
                }
                className="w-full border border-[#2C2A27] bg-[#101010] px-3 py-2 text-[#F3F0E9]"
              />
            </div>
          </div>

          <div className="flex justify-end gap-3 border-t border-[#2C2A27] pt-4">
            <button
              type="button"
              onClick={() => setEditDraft(null)}
              className="border border-[#2C2A27] px-4 py-2 text-xs text-[#A09D96]"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSaveManualEdit}
              className="bg-[#C6A66B] px-5 py-2 text-xs font-semibold text-[#101010]"
            >
              Save Prototype Changes
            </button>
          </div>
        </section>
      )}

      {prototype && !editDraft && !loading && selectedConcept && (
        <div className="space-y-5">
          {/* Concept Hero & Target Persona */}
          <section className="border border-[#2C2A27] bg-[#1B1B1B] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#A09D96] border-b border-[#2C2A27] pb-3">
              <span>
                Hypothetical Partial Prototype · {brief.primaryBrand} ×{' '}
                {selectedConcept.partnerBrand} · v{prototype.versionNumber}
                {prototype.hasManualEdits && ' · Manually Edited'}
              </span>
              <span>Model: {prototype.modelUsed}</span>
            </div>

            <div className="grid gap-6 lg:grid-cols-12">
              <div className="lg:col-span-7 space-y-3">
                <h2 className="font-serif text-3xl font-medium text-[#F3F0E9]">
                  {prototype.conceptName}
                </h2>
                <p className="text-base text-[#E4D4B5] leading-relaxed">
                  {prototype.valueProposition}
                </p>
                <p className="text-sm text-[#A09D96] leading-relaxed">
                  {prototype.offeringDescription}
                </p>
              </div>

              <div className="lg:col-span-5 border border-[#2C2A27] bg-[#101010] p-5 space-y-3">
                <div className="flex items-center gap-2 text-xs uppercase tracking-wider text-[#C6A66B]">
                  <UserCheck className="h-3.5 w-3.5" />
                  Target Consumer Persona
                </div>
                <div className="font-serif text-xl text-[#F3F0E9]">
                  {prototype.targetPersona.name}
                </div>
                <p className="text-xs text-[#A09D96] leading-relaxed">
                  {prototype.targetPersona.profile}
                </p>
                <div className="pt-2 border-t border-[#2C2A27] space-y-1.5 text-xs">
                  <div>
                    <span className="text-[#E4D4B5] font-medium">
                      Problem Addressed:{' '}
                    </span>
                    <span className="text-[#A09D96]">
                      {prototype.consumerProblemAddressed}
                    </span>
                  </div>
                  <div>
                    <span className="text-[#E4D4B5] font-medium">
                      Motivations:{' '}
                    </span>
                    <span className="text-[#A09D96]">
                      {prototype.targetPersona.coreMotivations.join(' · ')}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* Progressive Disclosure Tabs for Prototype Blueprint */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#2C2A27]">
            <div
              role="tablist"
              aria-label="Prototype views"
              className="flex flex-wrap"
            >
              {[
                { id: 'blueprint' as StudioTab, label: 'Service Blueprint & Features' },
                {
                  id: 'partner-roadmap' as StudioTab,
                  label: 'Partner Roles & Roadmap',
                },
                {
                  id: 'geo' as StudioTab,
                  label: 'Hypothetical GEO Plan',
                },
              ].map((t) => {
                const active = studioTab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setStudioTab(t.id)}
                    className={`px-4 py-3 text-xs font-medium border-b-2 transition-colors whitespace-nowrap ${
                      active
                        ? 'border-[#C6A66B] text-[#F3F0E9]'
                        : 'border-transparent text-[#A09D96] hover:text-[#F3F0E9]'
                    }`}
                  >
                    {t.label}
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={() => {
                const keys = ['steps', 'features', 'partner', 'roadmap', 'geoDetails'];
                const allOpen = keys.every((k) => expandedProtoSections[k]);
                const next: Record<string, boolean> = {};
                keys.forEach((k) => {
                  next[k] = !allOpen;
                });
                setExpandedProtoSections(next);
              }}
              className="text-xs text-[#C6A66B] hover:underline underline-offset-4 px-2 py-2 whitespace-nowrap"
            >
              {['steps', 'features', 'partner', 'roadmap', 'geoDetails'].every(
                (k) => expandedProtoSections[k]
              )
                ? 'Collapse All Blueprint Details'
                : 'Expand All Blueprint Details'}
            </button>
          </div>

          {studioTab === 'blueprint' && (
            <div className="space-y-5">
              <section className="border border-[#2C2A27] bg-[#1B1B1B] p-5 space-y-5">
                <div className="space-y-1 border-b border-[#2C2A27] pb-4">
                  <span className="text-xs uppercase tracking-wider text-[#C6A66B]">
                    Interactive Service Blueprint
                  </span>
                  <h2 className="font-serif text-2xl font-medium text-[#F3F0E9]">
                    Customer Journey & Dual-Partner Operations Flow
                  </h2>
                  <p className="text-xs text-[#A09D96]">
                    Select any stage below to inspect frontstage consumer
                    touchpoints and backstage partner operations.
                  </p>
                </div>

                <div className="grid gap-2 sm:grid-cols-5">
                  {prototype.customerJourney.map((stage, idx) => {
                    const active = idx === activeJourneyStage;
                    return (
                      <button
                        key={stage.stageNumber}
                        type="button"
                        onClick={() => setActiveJourneyStage(idx)}
                        className={`border p-3.5 text-left transition-colors ${
                          active
                            ? 'border-[#C6A66B] bg-[#C6A66B]/15 text-[#F3F0E9]'
                            : 'border-[#2C2A27] bg-[#101010] text-[#A09D96] hover:text-[#F3F0E9]'
                        }`}
                      >
                        <div className="font-mono text-[11px] text-[#C6A66B]">
                          0{stage.stageNumber}.
                        </div>
                        <div className="text-xs font-medium mt-1">
                          {stage.stageName}
                        </div>
                      </button>
                    );
                  })}
                </div>

                {activeStage && (
                  <div className="grid gap-4 md:grid-cols-4 border border-[#2C2A27] bg-[#101010] p-5">
                    <div className="space-y-1.5">
                      <div className="text-[11px] uppercase tracking-wider text-[#C6A66B]">
                        01. Consumer Action
                      </div>
                      <p className="text-xs leading-relaxed text-[#F3F0E9]">
                        {activeStage.consumerAction}
                      </p>
                    </div>
                    <div className="space-y-1.5">
                      <div className="text-[11px] uppercase tracking-wider text-[#E4D4B5]">
                        02. Frontstage Touchpoint
                      </div>
                      <p className="text-xs leading-relaxed text-[#A09D96]">
                        {activeStage.frontstageTouchpoint}
                      </p>
                    </div>
                    <div className="space-y-1.5">
                      <div className="text-[11px] uppercase tracking-wider text-[#E4D4B5]">
                        03. Backstage Partner Ops
                      </div>
                      <p className="text-xs leading-relaxed text-[#A09D96]">
                        {activeStage.backstagePartnerOperations}
                      </p>
                    </div>
                    <div className="space-y-1.5">
                      <div className="text-[11px] uppercase tracking-wider text-[#C6A66B]">
                        04. Value Delivered
                      </div>
                      <p className="text-xs leading-relaxed text-[#F3F0E9]">
                        {activeStage.valueDelivered}
                      </p>
                    </div>
                  </div>
                )}

                <ExpandablePanel
                  title="Step-by-Step Consumer Interaction Mechanics"
                  open={Boolean(expandedProtoSections.steps)}
                  onOpenChange={(next) =>
                    setExpandedProtoSections((prev) => ({ ...prev, steps: next }))
                  }
                  rightSummary={
                    <span className="font-mono text-[11px] text-[#A09D96]">
                      {prototype.stepByStepInteraction.length} steps
                    </span>
                  }
                >
                  <ol className="grid gap-3 md:grid-cols-2 text-xs">
                    {prototype.stepByStepInteraction.map((stepText, idx) => (
                      <li
                        key={idx}
                        className="border border-[#2C2A27] bg-[#101010] p-3.5 flex gap-3"
                      >
                        <span className="font-mono text-[#C6A66B] shrink-0">
                          0{idx + 1}.
                        </span>
                        <span className="text-[#F3F0E9] leading-relaxed">
                          {stepText}
                        </span>
                      </li>
                    ))}
                  </ol>
                </ExpandablePanel>
              </section>

              <ExpandablePanel
                title="Core Concept Features & Functional Architecture"
                open={Boolean(expandedProtoSections.features)}
                onOpenChange={(next) =>
                  setExpandedProtoSections((prev) => ({ ...prev, features: next }))
                }
                rightSummary={
                  <span className="font-mono text-[11px] text-[#A09D96]">
                    {prototype.coreFeatures.length} features
                  </span>
                }
              >
                <div className="grid gap-5 md:grid-cols-3">
                  {prototype.coreFeatures.map((feat, idx) => (
                    <div
                      key={idx}
                      className="border border-[#2C2A27] bg-[#101010] p-5 space-y-3"
                    >
                      <h3 className="font-serif text-xl font-medium text-[#E4D4B5]">
                        {feat.title}
                      </h3>
                      <p className="text-xs text-[#A09D96] leading-relaxed">
                        <span className="text-[#F3F0E9] font-medium">
                          How it works:{' '}
                        </span>
                        {feat.mechanism}
                      </p>
                      <p className="text-xs text-[#C6A66B] leading-relaxed">
                        <span className="font-medium">Outcome: </span>
                        {feat.benefit}
                      </p>
                    </div>
                  ))}
                </div>
              </ExpandablePanel>
            </div>
          )}

          {studioTab === 'partner-roadmap' && (
            <div className="space-y-4">
              <ExpandablePanel
                title="Partner Architecture & Reciprocal Value"
                subtitle={prototype.brandPositioningImplications}
                open={expandedProtoSections.partner ?? true}
                onOpenChange={(next) =>
                  setExpandedProtoSections((prev) => ({ ...prev, partner: next }))
                }
                rightSummary={
                  <span className="font-mono text-[11px] text-[#A09D96]">
                    {brief.primaryBrand || 'Focal'} × {selectedConcept.partnerBrand}
                  </span>
                }
              >
                <div className="space-y-4">
                  <div className="grid gap-4 sm:grid-cols-2 text-xs">
                    <div className="border border-[#2C2A27] bg-[#101010] p-4 space-y-2">
                      <div className="text-[#C6A66B] font-medium">
                        {brief.primaryBrand || 'Focal Brand'} Contributes
                      </div>
                      <ul className="space-y-1 text-[#A09D96]">
                        {prototype.partnerRoles.primaryBrandContributions.map((x, i) => (
                          <li key={i}>· {x}</li>
                        ))}
                      </ul>
                      <div className="text-[#E4D4B5] font-medium pt-2">
                        Receives
                      </div>
                      <ul className="space-y-1 text-[#F3F0E9]">
                        {prototype.partnerRoles.primaryBrandBenefits.map((x, i) => (
                          <li key={i}>· {x}</li>
                        ))}
                      </ul>
                    </div>

                    <div className="border border-[#2C2A27] bg-[#101010] p-4 space-y-2">
                      <div className="text-[#C6A66B] font-medium">
                        {selectedConcept.partnerBrand} Contributes
                      </div>
                      <ul className="space-y-1 text-[#A09D96]">
                        {prototype.partnerRoles.partnerBrandContributions.map((x, i) => (
                          <li key={i}>· {x}</li>
                        ))}
                      </ul>
                      <div className="text-[#E4D4B5] font-medium pt-2">
                        Receives
                      </div>
                      <ul className="space-y-1 text-[#F3F0E9]">
                        {prototype.partnerRoles.partnerBrandBenefits.map((x, i) => (
                          <li key={i}>· {x}</li>
                        ))}
                      </ul>
                    </div>
                  </div>

                  <div className="border-t border-[#2C2A27] pt-3 space-y-2 text-xs">
                    <div>
                      <span className="text-[#E4D4B5] font-medium">
                        Positioning Implications:{' '}
                      </span>
                      <span className="text-[#A09D96]">
                        {prototype.brandPositioningImplications}
                      </span>
                    </div>
                    <div>
                      <span className="text-[#E4D4B5] font-medium">
                        Commercial Considerations:{' '}
                      </span>
                      <span className="text-[#A09D96]">
                        {prototype.commercialConsiderations}
                      </span>
                    </div>
                  </div>
                </div>
              </ExpandablePanel>

              <ExpandablePanel
                title="Implementation Roadmap & Validation"
                open={expandedProtoSections.roadmap ?? true}
                onOpenChange={(next) =>
                  setExpandedProtoSections((prev) => ({ ...prev, roadmap: next }))
                }
                rightSummary={
                  <span className="font-mono text-[11px] text-[#A09D96]">
                    {prototype.implementationRoadmap.length} phases
                  </span>
                }
              >
                <div className="space-y-4">
                  <div className="space-y-3">
                    {prototype.implementationRoadmap.map((phase, i) => (
                      <div
                        key={i}
                        className="border border-[#2C2A27] bg-[#101010] p-4 text-xs space-y-1.5"
                      >
                        <div className="flex items-center justify-between text-[#C6A66B] font-medium">
                          <span>{phase.phase}</span>
                          <span className="font-mono text-[#E4D4B5]">
                            {phase.timeframe}
                          </span>
                        </div>
                        <ul className="space-y-1 text-[#A09D96]">
                          {phase.milestones.map((m, j) => (
                            <li key={j}>· {m}</li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2 pt-2 text-xs">
                    <div>
                      <div className="text-[#E4D4B5] font-medium mb-1">
                        Recommended Validation Methods
                      </div>
                      <ul className="space-y-1 text-[#A09D96]">
                        {prototype.recommendedValidationMethods.map((v, i) => (
                          <li key={i}>· {v}</li>
                        ))}
                      </ul>
                    </div>
                    <div>
                      <div className="text-[#E4D4B5] font-medium mb-1">
                        Key Risks & Assumptions
                      </div>
                      <ul className="space-y-1 text-[#A09D96]">
                        {prototype.risksAndAssumptions.map((r, i) => (
                          <li key={i}>· {r}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </div>
              </ExpandablePanel>
            </div>
          )}

          {studioTab === 'geo' && (
            <section className="border border-[#C6A66B]/60 bg-[#1B1B1B] p-6 sm:p-8 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#2C2A27] pb-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-xs uppercase tracking-[0.18em] text-[#C6A66B]">
                    <Search className="h-3.5 w-3.5" />
                    Generative Engine Optimization (Secondary Consideration)
                  </div>
                  <h2 className="font-serif text-2xl font-medium text-[#F3F0E9]">
                    Hypothetical GEO Discovery & Authority Opportunities
                  </h2>
                </div>
                <span className="text-xs text-[#A09D96]">
                  <Compass className="inline h-3.5 w-3.5 mr-1 text-[#C6A66B]" />
                  Hypothetical · Unmeasured
                </span>
              </div>

              <p className="text-xs text-[#E4D4B5] border border-[#2C2A27] bg-[#101010] px-4 py-2.5">
                {prototype.geoOpportunities.disclaimer}
              </p>

              <ExpandablePanel
                title="Discovery Queries, Authority Assets & Validation Plan"
                open={expandedProtoSections.geoDetails ?? true}
                onOpenChange={(next) =>
                  setExpandedProtoSections((prev) => ({
                    ...prev,
                    geoDetails: next,
                  }))
                }
                rightSummary={
                  <span className="font-mono text-[11px] text-[#A09D96]">
                    {prototype.geoOpportunities.consumerDiscoveryQueries.length} queries
                  </span>
                }
              >
                <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3 text-xs">
                  <div className="border border-[#2C2A27] bg-[#101010] p-4 space-y-2">
                    <h3 className="font-medium text-[#C6A66B]">
                      Plausible Consumer Discovery Queries
                    </h3>
                    <ul className="space-y-1.5 text-[#F3F0E9]">
                      {prototype.geoOpportunities.consumerDiscoveryQueries.map(
                        (q, i) => (
                          <li key={i}>“{q}”</li>
                        )
                      )}
                    </ul>
                  </div>

                  <div className="border border-[#2C2A27] bg-[#101010] p-4 space-y-2">
                    <h3 className="font-medium text-[#C6A66B]">
                      Potential New Brand Associations
                    </h3>
                    <ul className="space-y-1.5 text-[#A09D96]">
                      {prototype.geoOpportunities.potentialNewBrandAssociations.map(
                        (a, i) => (
                          <li key={i}>· {a}</li>
                        )
                      )}
                    </ul>
                  </div>

                  <div className="border border-[#2C2A27] bg-[#101010] p-4 space-y-2">
                    <h3 className="font-medium text-[#C6A66B]">
                      Credible Content & Information Assets
                    </h3>
                    <ul className="space-y-1.5 text-[#A09D96]">
                      {prototype.geoOpportunities.credibleContentAssets.map((c, i) => (
                        <li key={i}>· {c}</li>
                      ))}
                    </ul>
                  </div>

                  <div className="border border-[#2C2A27] bg-[#101010] p-4 space-y-2">
                    <h3 className="font-medium text-[#C6A66B]">
                      Third-Party Authority Opportunities
                    </h3>
                    <ul className="space-y-1.5 text-[#A09D96]">
                      {prototype.geoOpportunities.thirdPartyAuthorityOpportunities.map(
                        (t, i) => (
                          <li key={i}>· {t}</li>
                        )
                      )}
                    </ul>
                  </div>

                  <div className="md:col-span-2 border border-[#2C2A27] bg-[#101010] p-4 space-y-2">
                    <h3 className="font-medium text-[#E4D4B5]">
                      Proposed Future GEO Testing Methods (Post-Launch Empirical Validation)
                    </h3>
                    <ul className="space-y-1.5 text-[#A09D96]">
                      {prototype.geoOpportunities.proposedTestingMethods.map((m, i) => (
                        <li key={i}>· {m}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              </ExpandablePanel>
            </section>
          )}
        </div>
      )}

      <WorkflowFooterNav
        backLabel={onGoToRefinement ? 'Back to Refine' : 'Back to Ideate'}
        onBack={onGoToRefinement || onGoToIdeation}
        continueLabel="Continue to Report"
        onContinue={onGoToReport}
        helperText="All prototypes remain editable and link directly into your final Strategy Report."
      />
    </div>
  );
}

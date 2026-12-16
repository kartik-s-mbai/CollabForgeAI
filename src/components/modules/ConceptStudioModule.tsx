import { useEffect, useMemo, useRef, useState } from 'react';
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
  condenseToBullet,
  condenseToShortSummary,
} from '../../core/presentation';
import {
  getConceptEffectiveBrief,
  getConceptPrimaryBrand,
} from '../../core/sessionContext';
import {
  apiGeneratePrototype,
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

interface ConceptStudioModuleProps {
  sessionId: string;
  briefId: string;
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
  onLoadDemoSession?: () => void;
}

type StudioTab = 'blueprint' | 'partner-roadmap' | 'geo';

function createEmptyManualPrototype(
  brief: BusinessBrief,
  concept: CollaborationConcept,
  sessionId: string,
  briefId: string
): ConceptPrototype {
  const conceptBrand = getConceptPrimaryBrand(concept, brief.primaryBrand);
  return {
    conceptId: concept.id,
    primaryBrand: conceptBrand,
    sessionId,
    briefId: concept.briefId || briefId,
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
        timeframe: 'Weeks 1 to 6',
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
        `best ${concept.collaborationType} collaboration between ${conceptBrand} and ${concept.partnerBrand}`,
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
  sessionId,
  briefId,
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
  onLoadDemoSession,
}: ConceptStudioModuleProps) {
  const sessionIdRef = useRef(sessionId);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<ApiClientError | Error | string | null>(null);
  const [activeJourneyStage, setActiveJourneyStage] = useState(0);
  const [studioTab, setStudioTab] = useState<StudioTab>('blueprint');
  const [confirmOverwriteRegen, setConfirmOverwriteRegen] = useState(false);
  const [editDraft, setEditDraft] = useState<ConceptPrototype | null>(null);
  const [expandedProtoSections, setExpandedProtoSections] = useState<
    Record<string, boolean>
  >({});

  useEffect(() => {
    sessionIdRef.current = sessionId;
    setLoading(false);
    setError(null);
    setConfirmOverwriteRegen(false);
    setEditDraft(null);
    setActiveJourneyStage(0);
  }, [sessionId]);

  const activeConcepts = concepts.filter((c) => !c.rejected);
  const selectedConcept =
    activeConcepts.find((c) => c.id === activeConceptId) || activeConcepts[0] || null;
  const prototype = selectedConcept ? prototypes[selectedConcept.id] : undefined;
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

  const executeGeneratePrototype = async () => {
    if (!selectedConcept) return;
    const requestSessionId = sessionId;
    const targetConceptId = selectedConcept.id;
    const targetBriefId = selectedConcept.briefId || briefId;
    setError(null);
    setConfirmOverwriteRegen(false);
    setEditDraft(null);
    setLoading(true);
    try {
      const res = await apiGeneratePrototype({
        brief: conceptBrief,
        brandProfile,
        concept: selectedConcept,
        evaluation: evaluations[targetConceptId],
        sessionId: requestSessionId,
        briefId: targetBriefId,
      });
      if (sessionIdRef.current !== requestSessionId) return;
      onSavePrototype(targetConceptId, res.prototype);
      setActiveJourneyStage(0);
      setStudioTab('blueprint');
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

  const handleRequestRegenerate = () => {
    if (prototype?.hasManualEdits) {
      setConfirmOverwriteRegen(true);
      return;
    }
    void executeGeneratePrototype();
  };

  const handleStartManualPrototype = () => {
    if (!selectedConcept) return;
    const blank = createEmptyManualPrototype(
      conceptBrief,
      selectedConcept,
      sessionId,
      selectedConcept.briefId || briefId
    );
    setEditDraft(blank);
  };

  const handleSaveManualEdit = () => {
    if (!selectedConcept || !editDraft) return;
    onSavePrototype(selectedConcept.id, {
      ...editDraft,
      primaryBrand: editDraft.primaryBrand || conceptPrimaryBrand,
      sessionId: editDraft.sessionId || sessionId,
      briefId: editDraft.briefId || selectedConcept.briefId || briefId,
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
          description="Translate any collaboration concept into an editable operational prototype, 5-stage Service Blueprint diagram, and hypothetical GEO plan."
        />
        <div className="border border-[var(--cf-border)] bg-[var(--cf-surface)] p-12 text-center space-y-4">
          <h2 className="font-serif text-2xl font-medium text-[var(--cf-text)]">
            Concept Studio Requires a Collaboration Concept
          </h2>
          <p className="mx-auto max-w-lg text-sm text-[var(--cf-text-muted)]">
            Select, author, or generate a collaboration concept first, then build
            an operational partial prototype and service blueprint here.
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
        description="Translate any collaboration concept into an editable operational partial prototype with a 5-stage Service Blueprint flow diagram, partner mechanics, roadmap, and hypothetical GEO plan."
        nextActionHint={
          prototype
            ? 'Inspect the 5-stage Service Blueprint flow, Partner Roles, Risks & Validation, or GEO Plan below, edit manually, or continue to Report.'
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
              className="border border-[var(--cf-border)] bg-[var(--cf-surface)] px-3.5 py-2.5 text-xs text-[var(--cf-text)] max-w-[260px] focus:border-[var(--cf-gold)] focus:outline-none"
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
                className="inline-flex items-center gap-1.5 border border-[var(--cf-gold)] bg-[var(--cf-surface)] px-4 py-2.5 text-xs text-[var(--cf-gold-text)] hover:bg-[var(--cf-gold)]/15 whitespace-nowrap"
              >
                <Edit3 className="h-3.5 w-3.5 text-[var(--cf-gold-text)]" />
                Edit Prototype
              </button>
            )}

            <button
              type="button"
              onClick={handleRequestRegenerate}
              disabled={loading || !selectedConcept}
              className="inline-flex items-center gap-2 bg-[var(--cf-gold)] px-5 py-2.5 text-xs font-semibold uppercase tracking-wider text-[var(--cf-gold-on-bg)] hover:bg-[var(--cf-gold-hover)] disabled:opacity-50 whitespace-nowrap"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {prototype ? 'Regenerate Prototype' : 'Build Partial Prototype'}
            </button>

            {prototype && (
              <button
                type="button"
                onClick={onGoToReport}
                className="inline-flex items-center gap-2 border border-[var(--cf-border)] bg-[var(--cf-surface)] px-4 py-2.5 text-xs text-[var(--cf-text)] hover:border-[var(--cf-gold)] whitespace-nowrap"
              >
                <FileText className="h-3.5 w-3.5 text-[var(--cf-gold-text)]" />
                Strategy Report
              </button>
            )}
          </>
        }
      />

      <BriefContextStrip brief={brief} onEditBrief={onGoToIdeation} />

      {confirmOverwriteRegen && (
        <div className="border border-[var(--cf-warn-border)] bg-[var(--cf-warn-bg)] p-4 flex flex-wrap items-center justify-between gap-4 text-xs">
          <div className="space-y-1 text-[var(--cf-warn-text)]">
            <div className="font-medium flex items-center gap-1.5">
              <AlertTriangle className="h-4 w-4 text-[var(--cf-gold-text)]" />
              Confirm Overwriting Manually Edited Prototype
            </div>
            <p className="text-[var(--cf-text-muted)]">
              You have manually edited this prototype. Regenerating with AI will
              overwrite your custom changes.
            </p>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setConfirmOverwriteRegen(false)}
              className="border border-[var(--cf-border)] bg-[var(--cf-surface)] px-3 py-1.5 text-[var(--cf-text-muted)]"
            >
              Keep My Prototype
            </button>
            <button
              type="button"
              onClick={() => void executeGeneratePrototype()}
              className="bg-[var(--cf-gold)] px-4 py-1.5 font-semibold text-[var(--cf-gold-on-bg)] hover:bg-[var(--cf-gold-hover)]"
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
          onLoadDemoSession={onLoadDemoSession}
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
        <div className="border border-[var(--cf-border)] bg-[var(--cf-surface)] p-10 text-center space-y-4">
          <div className="flex justify-center">
            <BrandLogoPair
              primaryBrand={conceptPrimaryBrand}
              partnerBrand={selectedConcept.partnerBrand}
              sources={selectedConcept.sources}
              size="md"
              showDisclaimerHint
            />
          </div>
          <h2 className="font-serif text-2xl font-medium text-[var(--cf-text)]">
            {selectedConcept.conceptName}
          </h2>
          <p className="mx-auto max-w-xl text-sm text-[var(--cf-text-muted)]">
            Generate an operational partial prototype with a 5-stage Service Blueprint,
            or author one manually from scratch.
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={handleStartManualPrototype}
              className="inline-flex items-center gap-2 border border-[var(--cf-gold)] bg-[var(--cf-surface-subtle)] px-5 py-3 text-xs font-medium text-[var(--cf-gold-text)] hover:bg-[var(--cf-gold)]/15"
            >
              <Edit3 className="h-3.5 w-3.5 text-[var(--cf-gold-text)]" />
              Author Prototype Manually
            </button>
            <button
              type="button"
              onClick={handleRequestRegenerate}
              className="inline-flex items-center gap-2 bg-[var(--cf-gold)] px-6 py-3 text-xs font-semibold uppercase tracking-wider text-[var(--cf-gold-on-bg)] hover:bg-[var(--cf-gold-hover)]"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Generate Partial Prototype
            </button>
          </div>
          <div className="flex justify-center pt-1">
            <ApiEstimateNotice action="generate-prototype" compact />
          </div>
        </div>
      )}

      {/* Editable Prototype Workspace */}
      {editDraft && editDraft.conceptId === selectedConcept?.id && !loading && (
        <section className="border border-[var(--cf-gold)] bg-[var(--cf-surface)] p-6 sm:p-8 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--cf-border)] pb-4">
            <div>
              <span className="text-xs uppercase tracking-wider text-[var(--cf-gold-text)]">
                Direct Prototype Authoring &amp; Editing
              </span>
              <h2 className="font-serif text-2xl font-medium text-[var(--cf-text)]">
                Edit Partial Prototype &amp; Service Blueprint
              </h2>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setEditDraft(null)}
                className="inline-flex items-center gap-1 border border-[var(--cf-border)] px-3.5 py-2 text-xs text-[var(--cf-text-muted)]"
              >
                <X className="h-3.5 w-3.5" />
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveManualEdit}
                className="inline-flex items-center gap-1.5 bg-[var(--cf-gold)] px-5 py-2 text-xs font-semibold text-[var(--cf-gold-on-bg)] hover:bg-[var(--cf-gold-hover)]"
              >
                <Check className="h-3.5 w-3.5" />
                Save Prototype Changes
              </button>
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2 text-xs">
            <div className="space-y-1.5">
              <label className="text-[var(--cf-text)] font-medium">Concept Name</label>
              <input
                type="text"
                value={editDraft.conceptName}
                onChange={(e) =>
                  setEditDraft({ ...editDraft, conceptName: e.target.value })
                }
                className="w-full border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] px-3 py-2 text-[var(--cf-text)]"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-[var(--cf-text)] font-medium">Target Persona Name</label>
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
                className="w-full border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] px-3 py-2 text-[var(--cf-text)]"
              />
            </div>
          </div>

          <div className="grid gap-3 md:grid-cols-2 text-xs">
            <div className="space-y-1">
              <label className="text-[var(--cf-text)] font-medium">Value Proposition</label>
              <AutoGrowTextarea
                minRows={1}
                value={editDraft.valueProposition}
                onChange={(e) =>
                  setEditDraft({ ...editDraft, valueProposition: e.target.value })
                }
                className="w-full border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] px-3 py-2 text-[var(--cf-text)]"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[var(--cf-text)] font-medium">Target Persona Profile</label>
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
                className="w-full border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] px-3 py-2 text-[var(--cf-text)]"
              />
            </div>
          </div>

          <div className="space-y-1 text-xs">
            <label className="text-[var(--cf-text)] font-medium">Offering Description</label>
            <AutoGrowTextarea
              minRows={1}
              value={editDraft.offeringDescription}
              onChange={(e) =>
                setEditDraft({
                  ...editDraft,
                  offeringDescription: e.target.value,
                })
              }
              className="w-full border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] px-3 py-2 text-[var(--cf-text)]"
            />
          </div>

          {/* Journey Stages Editor */}
          <div className="space-y-3 border-t border-[var(--cf-border)] pt-4">
            <h3 className="text-xs uppercase tracking-wider text-[var(--cf-gold-text)]">
              Service Blueprint Stages (Editable)
            </h3>
            <div className="space-y-3">
              {editDraft.customerJourney.map((stage, idx) => (
                <div
                  key={stage.stageNumber}
                  className="border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] p-4 grid gap-3 md:grid-cols-5 text-xs"
                >
                  <div className="space-y-1">
                    <label className="text-[var(--cf-gold-text)] font-medium">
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
                      className="w-full border border-[var(--cf-border)] bg-[var(--cf-surface)] px-2.5 py-1.5 text-[var(--cf-text)]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[var(--cf-text)]">Consumer Action</label>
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
                      className="w-full border border-[var(--cf-border)] bg-[var(--cf-surface)] px-2.5 py-1.5 text-[var(--cf-text)]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[var(--cf-text)]">Frontstage</label>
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
                      className="w-full border border-[var(--cf-border)] bg-[var(--cf-surface)] px-2.5 py-1.5 text-[var(--cf-text)]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[var(--cf-text)]">Backstage Ops</label>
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
                      className="w-full border border-[var(--cf-border)] bg-[var(--cf-surface)] px-2.5 py-1.5 text-[var(--cf-text)]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[var(--cf-text)]">Value Delivered</label>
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
                      className="w-full border border-[var(--cf-border)] bg-[var(--cf-surface)] px-2.5 py-1.5 text-[var(--cf-text)]"
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2 text-xs border-t border-[var(--cf-border)] pt-4">
            <div className="space-y-1.5">
              <label className="text-[var(--cf-text)] font-medium">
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
                className="w-full border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] px-3 py-2 text-[var(--cf-text)]"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-[var(--cf-text)] font-medium">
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
                className="w-full border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] px-3 py-2 text-[var(--cf-text)]"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-[var(--cf-text)] font-medium">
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
                className="w-full border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] px-3 py-2 text-[var(--cf-text)]"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-[var(--cf-text)] font-medium">
                Risks &amp; Assumptions (1 per line)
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
                className="w-full border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] px-3 py-2 text-[var(--cf-text)]"
              />
            </div>
          </div>

          <div className="flex justify-end gap-3 border-t border-[var(--cf-border)] pt-4">
            <button
              type="button"
              onClick={() => setEditDraft(null)}
              className="border border-[var(--cf-border)] px-4 py-2 text-xs text-[var(--cf-text-muted)]"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSaveManualEdit}
              className="bg-[var(--cf-gold)] px-5 py-2 text-xs font-semibold text-[var(--cf-gold-on-bg)] hover:bg-[var(--cf-gold-hover)]"
            >
              Save Prototype Changes
            </button>
          </div>
        </section>
      )}

      {prototype && !editDraft && !loading && selectedConcept && (
        <div className="space-y-5">
          {/* Concept Hero & Target Persona */}
          <section className="border border-[var(--cf-border)] bg-[var(--cf-surface)] p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--cf-border)] pb-3">
              <BrandLogoPair
                primaryBrand={conceptPrimaryBrand}
                partnerBrand={selectedConcept.partnerBrand}
                sources={selectedConcept.sources}
                size="md"
                showDisclaimerHint
              />
              <div className="text-xs text-[var(--cf-text-muted)] font-mono">
                Partial Prototype · v{prototype.versionNumber}
                {prototype.hasManualEdits && ' · Manually Edited'} · {prototype.modelUsed}
              </div>
            </div>

            <div className="grid gap-6 lg:grid-cols-12">
              <div className="lg:col-span-7 space-y-2.5">
                <h2 className="font-serif text-3xl font-medium text-[var(--cf-text)]">
                  {prototype.conceptName}
                </h2>
                <p className="text-base text-[var(--cf-gold-text)] leading-relaxed font-medium">
                  {prototype.valueProposition}
                </p>
                <p className="text-sm text-[var(--cf-text-secondary)] leading-relaxed">
                  {condenseToShortSummary(prototype.offeringDescription, 2, 260)}
                </p>
              </div>

              <div className="lg:col-span-5 border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] p-5 space-y-3">
                <div className="flex items-center gap-2 text-xs uppercase tracking-wider text-[var(--cf-gold-text)]">
                  <UserCheck className="h-3.5 w-3.5" />
                  Target Consumer Persona
                </div>
                <div className="font-serif text-xl text-[var(--cf-text)]">
                  {prototype.targetPersona.name}
                </div>
                <p className="text-xs text-[var(--cf-text-muted)] leading-relaxed">
                  {prototype.targetPersona.profile}
                </p>
                <div className="pt-2 border-t border-[var(--cf-border)] space-y-1.5 text-xs">
                  <div>
                    <span className="text-[var(--cf-text)] font-medium">
                      Problem Addressed:{' '}
                    </span>
                    <span className="text-[var(--cf-text-muted)]">
                      {prototype.consumerProblemAddressed}
                    </span>
                  </div>
                  <div>
                    <span className="text-[var(--cf-text)] font-medium">
                      Motivations:{' '}
                    </span>
                    <span className="text-[var(--cf-text-muted)]">
                      {prototype.targetPersona.coreMotivations.join(' · ')}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* Progressive Disclosure Tabs for Prototype Blueprint */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--cf-border)]">
            <div
              role="tablist"
              aria-label="Prototype views"
              className="flex flex-wrap"
            >
              {[
                { id: 'blueprint' as StudioTab, label: 'Service Blueprint & Features' },
                {
                  id: 'partner-roadmap' as StudioTab,
                  label: 'Partner Roles, Risks & Roadmap',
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
                        ? 'border-[var(--cf-gold)] text-[var(--cf-text)]'
                        : 'border-transparent text-[var(--cf-text-muted)] hover:text-[var(--cf-text)]'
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
              className="text-xs text-[var(--cf-gold-text)] hover:underline underline-offset-4 px-2 py-2 whitespace-nowrap"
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
              {/* Visual 5-Stage Service Blueprint Flow Diagram */}
              <section className="border border-[var(--cf-border)] bg-[var(--cf-surface)] p-5 space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--cf-border)] pb-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 text-xs uppercase tracking-wider text-[var(--cf-gold-text)]">
                      <span>5-Stage Service Blueprint Flow</span>
                      <ContextualHint
                        label="Service Blueprint structure"
                        detail="Visualizes frontstage consumer actions alongside backstage partner operations across all 5 journey stages."
                      />
                    </div>
                    <h2 className="font-serif text-2xl font-medium text-[var(--cf-text)]">
                      Customer Journey &amp; Dual-Partner Operations Flow
                    </h2>
                    <p className="text-xs text-[var(--cf-text-muted)]">
                      Scan all 5 stages end-to-end below, or click any stage node to inspect full frontstage &amp; backstage details.
                    </p>
                  </div>
                </div>

                {/* Horizontal Flow Diagram (5 Columns connected by arrows on lg+) */}
                <div
                  data-testid="service-blueprint-diagram"
                  className="grid gap-3 md:grid-cols-5 items-stretch"
                >
                  {prototype.customerJourney.map((stage, idx) => {
                    const active = idx === activeJourneyStage;
                    return (
                      <div key={stage.stageNumber} className="relative flex flex-col">
                        <button
                          type="button"
                          onClick={() => setActiveJourneyStage(idx)}
                          className={`flex-1 border p-3.5 text-left transition-colors flex flex-col justify-between space-y-3 ${
                            active
                              ? 'border-[var(--cf-gold)] bg-[var(--cf-gold)]/12 text-[var(--cf-text)]'
                              : 'border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] text-[var(--cf-text)] hover:border-[var(--cf-gold)]/60'
                          }`}
                        >
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between text-[11px] font-mono text-[var(--cf-gold-text)]">
                              <span>STAGE 0{stage.stageNumber}</span>
                              {idx < prototype.customerJourney.length - 1 && (
                                <ArrowRight className="hidden md:inline h-3.5 w-3.5 opacity-70" />
                              )}
                            </div>
                            <div className="text-xs font-semibold leading-snug">
                              {stage.stageName}
                            </div>
                          </div>

                          <div className="space-y-2 border-t border-[var(--cf-border)] pt-2 text-[11px]">
                            <div>
                              <span className="block font-mono text-[9.5px] uppercase tracking-wider text-[var(--cf-text-muted)]">
                                Consumer
                              </span>
                              <span className="text-[var(--cf-text-secondary)] line-clamp-2">
                                {stage.consumerAction}
                              </span>
                            </div>
                            <div>
                              <span className="block font-mono text-[9.5px] uppercase tracking-wider text-[var(--cf-gold-text)]">
                                Frontstage
                              </span>
                              <span className="text-[var(--cf-text-muted)] line-clamp-2">
                                {stage.frontstageTouchpoint}
                              </span>
                            </div>
                            <div>
                              <span className="block font-mono text-[9.5px] uppercase tracking-wider text-[var(--cf-text-muted)]">
                                Backstage Ops
                              </span>
                              <span className="text-[var(--cf-text-muted)] line-clamp-2">
                                {stage.backstagePartnerOperations}
                              </span>
                            </div>
                          </div>
                        </button>
                      </div>
                    );
                  })}
                </div>

                {activeStage && (
                  <div className="grid gap-4 md:grid-cols-4 border border-[var(--cf-gold)]/50 bg-[var(--cf-surface-subtle)] p-5">
                    <div className="space-y-1.5">
                      <div className="text-[11px] uppercase tracking-wider text-[var(--cf-gold-text)]">
                        01. Consumer Action ({activeStage.stageName})
                      </div>
                      <p className="text-xs leading-relaxed text-[var(--cf-text)]">
                        {activeStage.consumerAction}
                      </p>
                    </div>
                    <div className="space-y-1.5">
                      <div className="text-[11px] uppercase tracking-wider text-[var(--cf-gold-soft-text)]">
                        02. Frontstage Touchpoint
                      </div>
                      <p className="text-xs leading-relaxed text-[var(--cf-text-secondary)]">
                        {activeStage.frontstageTouchpoint}
                      </p>
                    </div>
                    <div className="space-y-1.5">
                      <div className="text-[11px] uppercase tracking-wider text-[var(--cf-gold-soft-text)]">
                        03. Backstage Partner Ops
                      </div>
                      <p className="text-xs leading-relaxed text-[var(--cf-text-secondary)]">
                        {activeStage.backstagePartnerOperations}
                      </p>
                    </div>
                    <div className="space-y-1.5">
                      <div className="text-[11px] uppercase tracking-wider text-[var(--cf-gold-text)]">
                        04. Value Delivered
                      </div>
                      <p className="text-xs leading-relaxed text-[var(--cf-text)]">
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
                    <span className="font-mono text-[11px] text-[var(--cf-text-muted)]">
                      {prototype.stepByStepInteraction.length} steps
                    </span>
                  }
                >
                  <ol className="grid gap-3 md:grid-cols-2 text-xs">
                    {prototype.stepByStepInteraction.map((stepText, idx) => (
                      <li
                        key={idx}
                        className="border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] p-3.5 flex gap-3"
                      >
                        <span className="font-mono text-[var(--cf-gold-text)] shrink-0">
                          0{idx + 1}.
                        </span>
                        <span className="text-[var(--cf-text)] leading-relaxed">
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
                  <span className="font-mono text-[11px] text-[var(--cf-text-muted)]">
                    {prototype.coreFeatures.length} features
                  </span>
                }
              >
                <div className="grid gap-5 md:grid-cols-3">
                  {prototype.coreFeatures.map((feat, idx) => (
                    <div
                      key={idx}
                      className="border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] p-5 space-y-3"
                    >
                      <h3 className="font-serif text-xl font-medium text-[var(--cf-gold-text)]">
                        {feat.title}
                      </h3>
                      <p className="text-xs text-[var(--cf-text-muted)] leading-relaxed">
                        <span className="text-[var(--cf-text)] font-medium">
                          How it works:{' '}
                        </span>
                        {feat.mechanism}
                      </p>
                      <p className="text-xs text-[var(--cf-gold-text)] leading-relaxed">
                        <span className="font-medium">Outcome: </span>
                        {feat.benefit}
                      </p>
                    </div>
                  ))}
                </div>
              </ExpandablePanel>

              {/* Upfront Summary Cards: Partner Roles, Individually Expandable Risks & Validation */}
              <div className="grid gap-4 md:grid-cols-3 text-xs">
                <div className="border border-[var(--cf-border)] bg-[var(--cf-surface)] p-5">
                  <ExpandableFindingList
                    title="Partner Contributions"
                    findings={[
                      {
                        id: 'proto-primary-role',
                        categoryLabel: conceptPrimaryBrand,
                        severity: 'info',
                        summary: condenseToBullet(
                          prototype.partnerRoles.primaryBrandContributions[0] || '',
                          18
                        ),
                        reasoning: prototype.partnerRoles.primaryBrandContributions.join(' · '),
                        supportingEvidence:
                          prototype.partnerRoles.primaryBrandBenefits.length > 0
                            ? `Receives: ${prototype.partnerRoles.primaryBrandBenefits.join('; ')}`
                            : undefined,
                      },
                      {
                        id: 'proto-partner-role',
                        categoryLabel: selectedConcept.partnerBrand,
                        severity: 'info',
                        summary: condenseToBullet(
                          prototype.partnerRoles.partnerBrandContributions[0] || '',
                          18
                        ),
                        reasoning: prototype.partnerRoles.partnerBrandContributions.join(' · '),
                        supportingEvidence:
                          prototype.partnerRoles.partnerBrandBenefits.length > 0
                            ? `Receives: ${prototype.partnerRoles.partnerBrandBenefits.join('; ')}`
                            : undefined,
                      },
                    ]}
                  />
                </div>
                <div className="border border-[var(--cf-border)] bg-[var(--cf-surface)] p-5">
                  <ExpandableFindingList
                    title="Major Risks & Assumptions"
                    tone="risk"
                    findings={prototype.risksAndAssumptions.slice(0, 3).map((r, i) => ({
                      id: `proto-risk-${i}`,
                      severity: 'warning',
                      summary: condenseToBullet(r, 18),
                      reasoning: r,
                    }))}
                    emptyText="No major risks noted."
                  />
                </div>
                <div className="border border-[var(--cf-border)] bg-[var(--cf-surface)] p-5">
                  <ExpandableFindingList
                    title="Validation Methods"
                    tone="positive"
                    findings={prototype.recommendedValidationMethods
                      .slice(0, 3)
                      .map((m, i) => ({
                        id: `proto-val-${i}`,
                        severity: 'positive',
                        summary: condenseToBullet(m, 18),
                        reasoning: m,
                      }))}
                    emptyText="No validation methods listed."
                  />
                </div>
              </div>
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
                  <span className="font-mono text-[11px] text-[var(--cf-text-muted)]">
                    {conceptPrimaryBrand} × {selectedConcept.partnerBrand}
                  </span>
                }
              >
                <div className="space-y-4">
                  <div className="grid gap-4 sm:grid-cols-2 text-xs">
                    <div className="border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] p-4 space-y-2">
                      <div className="text-[var(--cf-gold-text)] font-medium">
                        {conceptPrimaryBrand} Contributes
                      </div>
                      <ul className="space-y-1 text-[var(--cf-text-muted)]">
                        {prototype.partnerRoles.primaryBrandContributions.map((x, i) => (
                          <li key={i}>· {x}</li>
                        ))}
                      </ul>
                      <div className="text-[var(--cf-text)] font-medium pt-2">
                        Receives
                      </div>
                      <ul className="space-y-1 text-[var(--cf-text-secondary)]">
                        {prototype.partnerRoles.primaryBrandBenefits.map((x, i) => (
                          <li key={i}>· {x}</li>
                        ))}
                      </ul>
                    </div>

                    <div className="border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] p-4 space-y-2">
                      <div className="text-[var(--cf-gold-text)] font-medium">
                        {selectedConcept.partnerBrand} Contributes
                      </div>
                      <ul className="space-y-1 text-[var(--cf-text-muted)]">
                        {prototype.partnerRoles.partnerBrandContributions.map((x, i) => (
                          <li key={i}>· {x}</li>
                        ))}
                      </ul>
                      <div className="text-[var(--cf-text)] font-medium pt-2">
                        Receives
                      </div>
                      <ul className="space-y-1 text-[var(--cf-text-secondary)]">
                        {prototype.partnerRoles.partnerBrandBenefits.map((x, i) => (
                          <li key={i}>· {x}</li>
                        ))}
                      </ul>
                    </div>
                  </div>

                  <div className="border-t border-[var(--cf-border)] pt-3 space-y-2 text-xs">
                    <div>
                      <span className="text-[var(--cf-text)] font-medium">
                        Positioning Implications:{' '}
                      </span>
                      <span className="text-[var(--cf-text-muted)]">
                        {prototype.brandPositioningImplications}
                      </span>
                    </div>
                    <div>
                      <span className="text-[var(--cf-text)] font-medium">
                        Commercial Considerations:{' '}
                      </span>
                      <span className="text-[var(--cf-text-muted)]">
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
                  <span className="font-mono text-[11px] text-[var(--cf-text-muted)]">
                    {prototype.implementationRoadmap.length} phases
                  </span>
                }
              >
                <div className="space-y-4">
                  <div className="space-y-3">
                    {prototype.implementationRoadmap.map((phase, i) => (
                      <div
                        key={i}
                        className="border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] p-4 text-xs space-y-1.5"
                      >
                        <div className="flex items-center justify-between text-[var(--cf-gold-text)] font-medium">
                          <span>{phase.phase}</span>
                          <span className="font-mono text-[var(--cf-text)]">
                            {phase.timeframe}
                          </span>
                        </div>
                        <ul className="space-y-1 text-[var(--cf-text-muted)]">
                          {phase.milestones.map((m, j) => (
                            <li key={j}>· {m}</li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2 pt-2 text-xs">
                    <div>
                      <div className="text-[var(--cf-text)] font-medium mb-1">
                        Recommended Validation Methods
                      </div>
                      <ul className="space-y-1 text-[var(--cf-text-muted)]">
                        {prototype.recommendedValidationMethods.map((v, i) => (
                          <li key={i}>· {v}</li>
                        ))}
                      </ul>
                    </div>
                    <div>
                      <div className="text-[var(--cf-text)] font-medium mb-1">
                        Key Risks &amp; Assumptions
                      </div>
                      <ul className="space-y-1 text-[var(--cf-text-muted)]">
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
            <section className="border border-[var(--cf-gold)]/60 bg-[var(--cf-surface)] p-6 sm:p-8 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--cf-border)] pb-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-xs uppercase tracking-[0.18em] text-[var(--cf-gold-text)]">
                    <Search className="h-3.5 w-3.5" />
                    Generative Engine Optimization (Secondary Consideration)
                    <ContextualHint
                      label="GEO scope disclosure"
                      detail="GEO opportunities are hypothetical hypotheses for post-launch testing, not measured AI visibility or search volume."
                    />
                  </div>
                  <h2 className="font-serif text-2xl font-medium text-[var(--cf-text)]">
                    Hypothetical GEO Discovery &amp; Authority Opportunities
                  </h2>
                </div>
                <span className="text-xs text-[var(--cf-text-muted)]">
                  <Compass className="inline h-3.5 w-3.5 mr-1 text-[var(--cf-gold-text)]" />
                  Hypothetical · Unmeasured
                </span>
              </div>

              <p className="text-xs text-[var(--cf-warn-text)] border border-[var(--cf-warn-border)] bg-[var(--cf-warn-bg)] px-4 py-2.5">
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
                  <span className="font-mono text-[11px] text-[var(--cf-text-muted)]">
                    {prototype.geoOpportunities.consumerDiscoveryQueries.length} queries
                  </span>
                }
              >
                <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3 text-xs">
                  <div className="border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] p-4 space-y-2">
                    <h3 className="font-medium text-[var(--cf-gold-text)]">
                      Plausible Consumer Discovery Queries
                    </h3>
                    <ul className="space-y-1.5 text-[var(--cf-text)]">
                      {prototype.geoOpportunities.consumerDiscoveryQueries.map(
                        (q, i) => (
                          <li key={i}>“{q}”</li>
                        )
                      )}
                    </ul>
                  </div>

                  <div className="border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] p-4 space-y-2">
                    <h3 className="font-medium text-[var(--cf-gold-text)]">
                      Potential New Brand Associations
                    </h3>
                    <ul className="space-y-1.5 text-[var(--cf-text-muted)]">
                      {prototype.geoOpportunities.potentialNewBrandAssociations.map(
                        (a, i) => (
                          <li key={i}>· {a}</li>
                        )
                      )}
                    </ul>
                  </div>

                  <div className="border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] p-4 space-y-2">
                    <h3 className="font-medium text-[var(--cf-gold-text)]">
                      Credible Content &amp; Information Assets
                    </h3>
                    <ul className="space-y-1.5 text-[var(--cf-text-muted)]">
                      {prototype.geoOpportunities.credibleContentAssets.map((c, i) => (
                        <li key={i}>· {c}</li>
                      ))}
                    </ul>
                  </div>

                  <div className="border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] p-4 space-y-2">
                    <h3 className="font-medium text-[var(--cf-gold-text)]">
                      Third-Party Authority Opportunities
                    </h3>
                    <ul className="space-y-1.5 text-[var(--cf-text-muted)]">
                      {prototype.geoOpportunities.thirdPartyAuthorityOpportunities.map(
                        (t, i) => (
                          <li key={i}>· {t}</li>
                        )
                      )}
                    </ul>
                  </div>

                  <div className="md:col-span-2 border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] p-4 space-y-2">
                    <h3 className="font-medium text-[var(--cf-text)]">
                      Proposed Future GEO Testing Methods (Post-Launch Empirical Validation)
                    </h3>
                    <ul className="space-y-1.5 text-[var(--cf-text-muted)]">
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

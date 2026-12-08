import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Check,
  ChevronDown,
  ChevronUp,
  Edit3,
  ExternalLink,
  GitBranch,
  Layers,
  MessageSquarePlus,
  Plus,
  RefreshCw,
  Sparkles,
  ThumbsDown,
  Trash2,
  User,
  Users,
  X,
} from 'lucide-react';
import {
  countContributionsByActor,
  inferConceptIdeationMode,
} from '../../core/conceptLifecycle';
import { IDEATION_MODE_METADATA, TECHNIQUE_METADATA } from '../../core/rubric';
import type {
  BrandIntelligenceProfile,
  BusinessBrief,
  CollaborationConcept,
  CollaborationType,
  ConceptEvaluation,
  CreativityTechniqueId,
  DiscoveryQuestion,
  GroundedSource,
  IdeationMode,
  RiskTier,
  UserEvidenceItem,
} from '../../core/types';
import {
  apiCollaborativeExpand,
  apiCollaborativeQuestions,
  apiGenerateCollaborations,
  ApiClientError,
} from '../../services/apiClient';
import { AiLoadingPanel, ErrorBanner } from '../ErrorBanner';
import { UserEvidenceManager } from '../UserEvidenceManager';
import {
  AutoGrowTextarea,
  BriefContextStrip,
  ContextualHint,
  ExpandablePanel,
  WorkflowFooterNav,
  WorkflowStageHeader,
} from '../WorkflowChrome';

interface CollaborationEngineModuleProps {
  brief: BusinessBrief;
  brandProfile: BrandIntelligenceProfile | null;
  selectedTechniques: CreativityTechniqueId[];
  techniqueRationale: string;
  suggestedPartner: string;
  concepts: CollaborationConcept[];
  evaluations: Record<string, ConceptEvaluation>;
  evaluatedIds: Set<string>;
  onUpdateTechniqueState: (
    techniques: CreativityTechniqueId[],
    rationale: string,
    suggestedPartner: string
  ) => void;
  onUpdateConcepts: (concepts: CollaborationConcept[]) => void;
  onManualEditConcept: (
    conceptId: string,
    updates: Partial<CollaborationConcept>,
    editSummary?: string
  ) => void;
  onDeleteConcept: (conceptId: string) => void;
  onSelectForEvaluation: (conceptId: string) => void;
  onSelectForRefinement: (conceptId: string) => void;
  onSelectForStudio: (conceptId: string) => void;
  onGoToBrandIntelligence: () => void;
  onProceedToEvaluation?: () => void;
}

const SELECTABLE_TECHNIQUES: CreativityTechniqueId[] = [
  'adaptive-combined',
  'forced-association',
  'conceptual-blending',
  'analogical-thinking',
  'assumption-reversal',
];

const MODE_ORDER: IdeationMode[] = ['ai-led', 'human-led', 'collaborative'];

export function CollaborationEngineModule({
  brief,
  brandProfile,
  selectedTechniques,
  techniqueRationale,
  suggestedPartner,
  concepts,
  evaluations,
  evaluatedIds,
  onUpdateTechniqueState,
  onUpdateConcepts,
  onManualEditConcept,
  onDeleteConcept,
  onSelectForEvaluation,
  onSelectForRefinement,
  onSelectForStudio,
  onGoToBrandIntelligence,
  onProceedToEvaluation,
}: CollaborationEngineModuleProps) {
  const [activeMode, setActiveMode] = useState<IdeationMode>('ai-led');
  const [studioOpen, setStudioOpen] = useState<boolean>(true);
  const [loadingMode, setLoadingMode] = useState<
    'portfolio' | 'collab-questions' | 'collab-expand' | string | null
  >(null);
  const [error, setError] = useState<ApiClientError | Error | string | null>(null);
  const [tierFilter, setTierFilter] = useState<'All' | RiskTier | 'Rejected'>('All');
  const [originFilter, setOriginFilter] = useState<'all' | IdeationMode>('all');
  const [portfolioResearchInfo, setPortfolioResearchInfo] = useState<{
    sources: GroundedSource[];
    researchFailed?: boolean;
    disclosure?: string;
  } | null>(null);

  // Confirmation gates (never overwrite manual work without explicit consent)
  const [confirmPortfolioReplace, setConfirmPortfolioReplace] = useState(false);
  const [confirmReplaceId, setConfirmReplaceId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectionReason, setRejectionReason] = useState('');

  // Human-Led Ideation Form State (synced cleanly from Brief unless edited)
  const [humanPartner, setHumanPartner] = useState('');
  const [humanName, setHumanName] = useState('');
  const [humanType, setHumanType] =
    useState<Exclude<CollaborationType, 'open'>>('product');
  const [humanTier, setHumanTier] = useState<RiskTier>('Balanced');
  const [humanDesc, setHumanDesc] = useState('');
  const [humanObjective, setHumanObjective] = useState(
    brief.businessObjective || ''
  );
  const [humanObjectiveTouched, setHumanObjectiveTouched] = useState(false);
  const [humanTargetAudience, setHumanTargetAudience] = useState(
    brief.targetAudienceUnknown ? '' : brief.targetAudience || ''
  );
  const [humanAudienceTouched, setHumanAudienceTouched] = useState(false);
  const [humanConsumerOpp, setHumanConsumerOpp] = useState('');
  const [humanRationale, setHumanRationale] = useState('');
  const [humanStrategicVal, setHumanStrategicVal] = useState('');
  const [humanPrimaryContrib, setHumanPrimaryContrib] = useState('');
  const [humanPartnerContrib, setHumanPartnerContrib] = useState('');
  const [humanRisksText, setHumanRisksText] = useState('');
  const [humanAdditionalInfo, setHumanAdditionalInfo] = useState('');
  const [humanEvidence, setHumanEvidence] = useState<UserEvidenceItem[]>([]);
  const [humanAddedNotice, setHumanAddedNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!humanObjectiveTouched) {
      setHumanObjective(brief.businessObjective || '');
    }
  }, [brief.businessObjective, humanObjectiveTouched]);

  useEffect(() => {
    if (!humanAudienceTouched) {
      setHumanTargetAudience(
        brief.targetAudienceUnknown ? '' : brief.targetAudience || ''
      );
    }
  }, [brief.targetAudience, brief.targetAudienceUnknown, humanAudienceTouched]);

  // Collaborative Ideation State
  const [collabPartner, setCollabPartner] = useState('');
  const [collabName, setCollabName] = useState('');
  const [collabType, setCollabType] =
    useState<Exclude<CollaborationType, 'open'>>('product');
  const [collabTier, setCollabTier] = useState<RiskTier>('Balanced');
  const [collabDirection, setCollabDirection] = useState('');
  const [collabTargetAudience, setCollabTargetAudience] = useState('');
  const [collabAdditionalNotes, setCollabAdditionalNotes] = useState('');
  const [collabEvidence, setCollabEvidence] = useState<UserEvidenceItem[]>([]);
  const [collabQuestions, setCollabQuestions] = useState<DiscoveryQuestion[]>([]);
  const [stagedProposal, setStagedProposal] = useState<{
    concept: CollaborationConcept;
    creativeIntentPreservationNote: string;
    challenges: string[];
    researchDisclosure?: string;
  } | null>(null);

  // Inline Edit Concept State
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<{
    partnerBrand: string;
    conceptName: string;
    collaborationType: Exclude<CollaborationType, 'open'>;
    riskTier: RiskTier;
    description: string;
    businessObjectiveAddressed: string;
    consumerProblemOrOpportunity: string;
    targetAudience: string;
    creativeConnectionExplanation: string;
    potentialStrategicValue: string;
    primaryBrandContribution: string;
    partnerBrandContribution: string;
    risksText: string;
    additionalInformation: string;
    userEvidence: UserEvidenceItem[];
    editSummary: string;
  } | null>(null);

  const handleToggleTechnique = (tech: CreativityTechniqueId) => {
    if (tech === 'adaptive-combined') {
      onUpdateTechniqueState(['adaptive-combined'], techniqueRationale, suggestedPartner);
      return;
    }
    const withoutAdaptive = selectedTechniques.filter((t) => t !== 'adaptive-combined');
    const next = withoutAdaptive.includes(tech)
      ? withoutAdaptive.filter((t) => t !== tech)
      : [...withoutAdaptive, tech];
    onUpdateTechniqueState(
      next.length > 0 ? next : ['adaptive-combined'],
      techniqueRationale,
      suggestedPartner
    );
  };

  const uneditedAiConceptsExist = concepts.some(
    (c) =>
      inferConceptIdeationMode(c) === 'ai-led' &&
      !c.hasManualEdits &&
      !evaluatedIds.has(c.id) &&
      !c.rejected
  );

  const executeGeneratePortfolio = async () => {
    setError(null);
    setConfirmPortfolioReplace(false);
    if (!brief.primaryBrand.trim() || !brief.businessObjective.trim()) {
      setError(
        'Complete your Primary Brand and Business Objective in Discover first (or switch to Human-Led Ideation to author a concept directly).'
      );
      return;
    }
    setLoadingMode('portfolio');
    try {
      const existingPartners = concepts.map((c) => c.partnerBrand);
      const res = await apiGenerateCollaborations({
        brief,
        brandProfile,
        techniques: selectedTechniques,
        suggestedPartner,
        count: 6,
        excludePartners: existingPartners,
        groundedResearch: true,
        dedupKey: 'generate-portfolio',
      });
      // Always preserve human-supplied, collaborative, manually edited, evaluated, and rejected concepts
      const preserved = concepts.filter(
        (c) =>
          c.sourceOrigin === 'human-supplied' ||
          c.sourceOrigin === 'collaborative' ||
          c.hasManualEdits ||
          evaluatedIds.has(c.id) ||
          c.rejected
      );
      onUpdateTechniqueState(
        selectedTechniques,
        res.techniqueRationale,
        suggestedPartner
      );
      setPortfolioResearchInfo({
        sources: res.sources || [],
        researchFailed: res.researchFailed,
        disclosure: res.researchDisclosure,
      });
      onUpdateConcepts([...preserved, ...res.concepts]);
      setStudioOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err : String(err));
    } finally {
      setLoadingMode(null);
    }
  };

  const handleClickGeneratePortfolio = () => {
    if (uneditedAiConceptsExist) {
      setConfirmPortfolioReplace(true);
      return;
    }
    void executeGeneratePortfolio();
  };

  const executeRegenerateSingle = async (target: CollaborationConcept) => {
    setError(null);
    setConfirmReplaceId(null);
    setLoadingMode(target.id);
    try {
      const excludePartners = concepts.map((c) => c.partnerBrand);
      const res = await apiGenerateCollaborations({
        brief,
        brandProfile,
        techniques: selectedTechniques,
        suggestedPartner,
        count: 1,
        regenerateTier: target.riskTier,
        excludePartners,
        groundedResearch: true,
        dedupKey: `regen-${target.id}`,
      });
      const replacement = res.concepts[0];
      if (replacement) {
        onUpdateConcepts(
          concepts.map((c) => (c.id === target.id ? replacement : c))
        );
      }
      if ((res.sources && res.sources.length > 0) || res.researchDisclosure) {
        setPortfolioResearchInfo((prev) => ({
          sources:
            res.sources && res.sources.length > 0
              ? res.sources
              : prev?.sources || [],
          researchFailed: res.researchFailed,
          disclosure: res.researchDisclosure,
        }));
      }
    } catch (err) {
      setError(err instanceof Error ? err : String(err));
    } finally {
      setLoadingMode(null);
    }
  };

  const handleRequestReplace = (target: CollaborationConcept) => {
    if (
      target.hasManualEdits ||
      target.sourceOrigin === 'human-supplied' ||
      target.sourceOrigin === 'collaborative' ||
      evaluatedIds.has(target.id)
    ) {
      setConfirmReplaceId(target.id);
      return;
    }
    void executeRegenerateSingle(target);
  };

  const handleConfirmReject = (conceptId: string) => {
    const reason =
      rejectionReason.trim() || 'Rejected by strategist during portfolio review.';
    onUpdateConcepts(
      concepts.map((c) =>
        c.id === conceptId ? { ...c, rejected: true, rejectionReason: reason } : c
      )
    );
    setRejectingId(null);
    setRejectionReason('');
  };

  const createHumanConcept = (): CollaborationConcept | null => {
    if (!humanPartner.trim() || !humanName.trim() || !humanDesc.trim()) {
      setError(
        'Preferred brand partner, collaboration name, and concept description are required.'
      );
      return null;
    }

    const now = new Date().toISOString();
    const parsedRisks = humanRisksText
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);

    const newConcept: CollaborationConcept = {
      id: `human-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      isHypothetical: true,
      sourceOrigin: 'human-supplied',
      ideationMode: 'human-led',
      partnerBrand: humanPartner.trim(),
      conceptName: humanName.trim(),
      collaborationType: humanType,
      riskTier: humanTier,
      description: humanDesc.trim(),
      businessObjectiveAddressed:
        humanObjective.trim() ||
        brief.businessObjective ||
        'Strategist-defined commercial and brand objective.',
      consumerProblemOrOpportunity:
        humanConsumerOpp.trim() ||
        'Defined by strategist; open for independent evidence audit.',
      targetAudience:
        humanTargetAudience.trim() ||
        (brief.targetAudienceUnknown ? '' : brief.targetAudience) ||
        undefined,
      additionalInformation: humanAdditionalInfo.trim() || undefined,
      primaryBrandContribution:
        humanPrimaryContrib.trim() ||
        `${brief.primaryBrand || 'Focal brand'} brand equity, creative direction, and channels`,
      partnerBrandContribution:
        humanPartnerContrib.trim() ||
        `${humanPartner.trim()} domain capabilities and complementary audience`,
      techniqueUsed: 'human-supplied',
      creativeConnectionExplanation:
        humanRationale.trim() ||
        'Human-authored strategic rationale uniting complementary brand capabilities.',
      potentialStrategicValue:
        humanStrategicVal.trim() ||
        'To be audited rigorously under the 6-criterion evaluation rubric.',
      preliminaryRisksAndAssumptions:
        parsedRisks.length > 0
          ? parsedRisks
          : ['Partner capability and precedent verification pending evaluation.'],
      comparableExistingCollaborations: [],
      sources: [],
      userEvidence: [...humanEvidence],
      creativeIntentOriginal: humanDesc.trim(),
      contributions: [
        {
          id: `contrib-h-${Date.now().toString(36)}`,
          actor: 'human',
          mode: 'human-led',
          action: 'human-authored',
          summary: `Authored directly by strategist (${humanName.trim()}).`,
          timestamp: now,
        },
      ],
      versionNumber: 1,
      createdAt: now,
    };

    return newConcept;
  };

  const resetHumanForm = () => {
    setHumanPartner('');
    setHumanName('');
    setHumanDesc('');
    setHumanConsumerOpp('');
    setHumanRationale('');
    setHumanStrategicVal('');
    setHumanPrimaryContrib('');
    setHumanPartnerContrib('');
    setHumanRisksText('');
    setHumanAdditionalInfo('');
    setHumanEvidence([]);
  };

  const handleSubmitHumanConcept = (goDirectlyToEvaluation: boolean) => {
    setError(null);
    const created = createHumanConcept();
    if (!created) return;

    onUpdateConcepts([created, ...concepts]);
    resetHumanForm();

    if (goDirectlyToEvaluation) {
      onSelectForEvaluation(created.id);
    } else {
      setHumanAddedNotice(
        `Added "${created.conceptName}" to portfolio. Form cleared so you can add another concept.`
      );
      setTimeout(() => setHumanAddedNotice(null), 5000);
    }
  };

  const handleAskCollabQuestions = async () => {
    setError(null);
    if (!collabDirection.trim() && !collabPartner.trim()) {
      setError(
        'Enter an initial creative direction or preferred partner before requesting follow-up questions.'
      );
      return;
    }
    setLoadingMode('collab-questions');
    try {
      const res = await apiCollaborativeQuestions({
        brief,
        brandProfile,
        draft: {
          partnerBrand: collabPartner.trim() || undefined,
          conceptName: collabName.trim() || undefined,
          collaborationType: collabType,
          riskTier: collabTier,
          initialDirection:
            collabDirection.trim() ||
            `Explore a ${collabType} collaboration with ${collabPartner.trim()}`,
          targetAudience: collabTargetAudience.trim() || undefined,
          additionalNotes: collabAdditionalNotes.trim() || undefined,
          userEvidence: collabEvidence,
        },
      });
      setCollabQuestions(res.questions);
    } catch (err) {
      setError(err instanceof Error ? err : String(err));
    } finally {
      setLoadingMode(null);
    }
  };

  const handleExpandCollabConcept = async () => {
    setError(null);
    if (!collabDirection.trim() && !collabPartner.trim()) {
      setError(
        'Provide at least an initial creative direction or preferred partner before expanding with AI.'
      );
      return;
    }
    setLoadingMode('collab-expand');
    try {
      const res = await apiCollaborativeExpand({
        brief,
        brandProfile,
        draft: {
          partnerBrand: collabPartner.trim() || undefined,
          conceptName: collabName.trim() || undefined,
          collaborationType: collabType,
          riskTier: collabTier,
          initialDirection:
            collabDirection.trim() ||
            `Explore a ${collabType} collaboration with ${collabPartner.trim()}`,
          targetAudience: collabTargetAudience.trim() || undefined,
          additionalNotes: collabAdditionalNotes.trim() || undefined,
          userEvidence: collabEvidence,
        },
        followUpAnswers: collabQuestions,
      });
      setStagedProposal({
        concept: res.concept,
        creativeIntentPreservationNote: res.creativeIntentPreservationNote,
        challenges: res.challenges,
        researchDisclosure: res.researchDisclosure,
      });
      if ((res.sources && res.sources.length > 0) || res.researchDisclosure) {
        setPortfolioResearchInfo((prev) => ({
          sources:
            res.sources && res.sources.length > 0
              ? res.sources
              : prev?.sources || [],
          researchFailed: res.researchFailed,
          disclosure: res.researchDisclosure,
        }));
      }
    } catch (err) {
      setError(err instanceof Error ? err : String(err));
    } finally {
      setLoadingMode(null);
    }
  };

  const handleAcceptStagedProposal = (openEditorAfter: boolean) => {
    if (!stagedProposal) return;
    const accepted = stagedProposal.concept;
    onUpdateConcepts([accepted, ...concepts]);
    setStagedProposal(null);
    setCollabQuestions([]);
    setCollabPartner('');
    setCollabName('');
    setCollabDirection('');
    setCollabTargetAudience('');
    setCollabAdditionalNotes('');
    setCollabEvidence([]);
    if (openEditorAfter) {
      openEditorForConcept(accepted);
    } else {
      setStudioOpen(false);
    }
  };

  const handleRejectStagedProposal = () => {
    setStagedProposal(null);
  };

  const openEditorForConcept = (c: CollaborationConcept) => {
    setEditingId(c.id);
    setEditDraft({
      partnerBrand: c.partnerBrand,
      conceptName: c.conceptName,
      collaborationType: c.collaborationType,
      riskTier: c.riskTier,
      description: c.description,
      businessObjectiveAddressed: c.businessObjectiveAddressed,
      consumerProblemOrOpportunity: c.consumerProblemOrOpportunity,
      targetAudience: c.targetAudience || '',
      creativeConnectionExplanation: c.creativeConnectionExplanation,
      potentialStrategicValue: c.potentialStrategicValue,
      primaryBrandContribution: c.primaryBrandContribution,
      partnerBrandContribution: c.partnerBrandContribution,
      risksText: c.preliminaryRisksAndAssumptions.join('\n'),
      additionalInformation: c.additionalInformation || '',
      userEvidence: c.userEvidence || [],
      editSummary: '',
    });
  };

  const handleSaveManualEdit = (conceptId: string) => {
    if (!editDraft) return;
    if (
      !editDraft.partnerBrand.trim() ||
      !editDraft.conceptName.trim() ||
      !editDraft.description.trim()
    ) {
      setError('Partner brand, concept name, and description cannot be empty.');
      return;
    }

    onManualEditConcept(
      conceptId,
      {
        partnerBrand: editDraft.partnerBrand.trim(),
        conceptName: editDraft.conceptName.trim(),
        collaborationType: editDraft.collaborationType,
        riskTier: editDraft.riskTier,
        description: editDraft.description.trim(),
        businessObjectiveAddressed: editDraft.businessObjectiveAddressed.trim(),
        consumerProblemOrOpportunity:
          editDraft.consumerProblemOrOpportunity.trim(),
        targetAudience: editDraft.targetAudience.trim() || undefined,
        creativeConnectionExplanation:
          editDraft.creativeConnectionExplanation.trim(),
        potentialStrategicValue: editDraft.potentialStrategicValue.trim(),
        primaryBrandContribution: editDraft.primaryBrandContribution.trim(),
        partnerBrandContribution: editDraft.partnerBrandContribution.trim(),
        preliminaryRisksAndAssumptions: editDraft.risksText
          .split('\n')
          .map((l) => l.trim())
          .filter(Boolean),
        additionalInformation:
          editDraft.additionalInformation.trim() || undefined,
        userEvidence: editDraft.userEvidence,
      },
      editDraft.editSummary.trim() || undefined
    );

    setEditingId(null);
    setEditDraft(null);
    setError(null);
  };

  const filteredConcepts = concepts.filter((c) => {
    if (tierFilter === 'Rejected') {
      if (!c.rejected) return false;
    } else {
      if (c.rejected) return false;
      if (tierFilter !== 'All' && c.riskTier !== tierFilter) return false;
    }
    if (originFilter !== 'all' && inferConceptIdeationMode(c) !== originFilter) {
      return false;
    }
    return true;
  });

  const activeConceptsCount = concepts.filter((c) => !c.rejected).length;
  const rejectedCount = concepts.filter((c) => c.rejected).length;

  const nextActionHint =
    activeConceptsCount === 0
      ? 'Select AI-Led, Human-Led, or Collaborative mode below to add your first partnership concept.'
      : `${activeConceptsCount} active concept${activeConceptsCount === 1 ? '' : 's'} ready. Click Evaluate & Research on any card or Continue to Evaluate.`;

  return (
    <div className="space-y-5">
      <WorkflowStageHeader
        stageLabel="Stage 02 · Ideate"
        title="Collaboration Portfolio Studio"
        description="Generate an AI portfolio, author a Human-Led concept directly, or co-develop a creative seed with AI inquiry. All concepts enter the same unbiased evaluation framework."
        nextActionHint={nextActionHint}
        rightControls={
          concepts.length > 0 ? (
            <button
              type="button"
              onClick={() => setStudioOpen((v) => !v)}
              aria-expanded={studioOpen}
              className="inline-flex items-center gap-2 border border-[#C6A66B] bg-[#1B1B1B] px-3.5 py-2 text-xs font-medium text-[#E4D4B5] hover:bg-[#C6A66B]/15 transition-colors whitespace-nowrap shrink-0"
            >
              {studioOpen ? (
                <>
                  <ChevronUp className="h-3.5 w-3.5 text-[#C6A66B]" />
                  Hide Studio
                </>
              ) : (
                <>
                  <Plus className="h-3.5 w-3.5 text-[#C6A66B]" />
                  Add or Generate Concepts
                </>
              )}
            </button>
          ) : undefined
        }
      />

      <BriefContextStrip
        brief={brief}
        onEditBrief={onGoToBrandIntelligence}
        extraRight={
          <span className="text-[#A09D96] whitespace-nowrap">
            {brandProfile
              ? brandProfile.confirmed
                ? 'Brand Profile Confirmed'
                : 'Brand Profile Draft'
              : 'No Brand Profile Yet'}
          </span>
        }
      />

      {/* Three Distinct Ideation Mode Cards */}
      <section aria-label="Ideation Modes" className="grid gap-2.5 md:grid-cols-3">
        {MODE_ORDER.map((mode) => {
          const meta = IDEATION_MODE_METADATA[mode];
          const isActive = activeMode === mode && studioOpen;
          const Icon =
            mode === 'ai-led'
              ? Sparkles
              : mode === 'human-led'
                ? User
                : Users;
          return (
            <button
              key={mode}
              type="button"
              onClick={() => {
                setActiveMode(mode);
                setStudioOpen(true);
                setError(null);
              }}
              aria-pressed={isActive}
              className={`border px-4 py-3 text-left transition-colors space-y-1 ${
                isActive
                  ? 'border-[#C6A66B] bg-[#1B1B1B]'
                  : 'border-[#2C2A27] bg-[#141414] hover:border-[#8A6D3B]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 text-xs uppercase tracking-[0.14em] text-[#C6A66B] font-medium">
                  <Icon className="h-3.5 w-3.5" />
                  {meta.label}
                </span>
                {isActive && (
                  <span className="text-[11px] font-mono text-[#E4D4B5]">
                    Active
                  </span>
                )}
              </div>
              <p className="text-xs leading-relaxed text-[#A09D96]">
                {meta.description}
              </p>
            </button>
          );
        })}
      </section>

      {error && (
        <ErrorBanner
          error={error}
          onRetry={
            activeMode === 'ai-led'
              ? handleClickGeneratePortfolio
              : activeMode === 'collaborative'
                ? handleExpandCollabConcept
                : undefined
          }
          onDismiss={() => setError(null)}
        />
      )}

      {/* Creation Studio Panels (Collapsible once concepts exist) */}
      {studioOpen && activeMode === 'ai-led' && (
        <section className="border border-[#2C2A27] bg-[#1B1B1B] p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#2C2A27] pb-4">
            <div>
              <h2 className="font-serif text-2xl font-medium text-[#F3F0E9]">
                AI-Led Automated Discovery & Generation
              </h2>
              <p className="text-xs text-[#A09D96]">
                Synthesizes 2 Safe, 2 Balanced, and 2 Bold concepts using
                structured creativity methodologies and web grounding.
              </p>
            </div>
            <button
              type="button"
              onClick={handleClickGeneratePortfolio}
              disabled={loadingMode !== null}
              className="inline-flex items-center gap-2 bg-[#C6A66B] px-5 py-2.5 text-xs font-semibold uppercase tracking-wider text-[#101010] hover:bg-[#E4D4B5] disabled:opacity-50 transition-colors whitespace-nowrap"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Generate 6 Concepts
            </button>
          </div>

          {confirmPortfolioReplace && (
            <div className="border border-[#8A6D3B] bg-[#1D1912] p-4 flex flex-wrap items-center justify-between gap-4 text-xs">
              <div className="space-y-1 text-[#E4D4B5]">
                <div className="font-medium flex items-center gap-1.5">
                  <AlertTriangle className="h-3.5 w-3.5 text-[#C6A66B]" />
                  Confirm Replacing Unedited AI Concepts
                </div>
                <p className="text-[#A09D96]">
                  Existing Human-Led, Collaborative, manually edited, evaluated,
                  and rejected concepts will be preserved. Unedited, unevaluated
                  AI-led concepts will be replaced by the new batch.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmPortfolioReplace(false)}
                  className="border border-[#2C2A27] px-3 py-1.5 text-[#A09D96] hover:text-[#F3F0E9]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => void executeGeneratePortfolio()}
                  className="bg-[#C6A66B] px-4 py-1.5 font-semibold text-[#101010]"
                >
                  Confirm & Generate 6
                </button>
              </div>
            </div>
          )}

          <div className="grid gap-6 lg:grid-cols-12">
            <div className="lg:col-span-8 space-y-3">
              <div className="flex items-center gap-1.5">
                <span className="text-xs uppercase tracking-wider text-[#C6A66B]">
                  Creativity Methodology Selection
                </span>
                <ContextualHint
                  label="Methodology selection hint"
                  detail="Adaptive Combined automatically blends the most suitable creativity techniques for your brief, or you can lock specific techniques manually."
                />
              </div>
              <div className="flex flex-wrap gap-2">
                {SELECTABLE_TECHNIQUES.map((techId) => {
                  const active = selectedTechniques.includes(techId);
                  const meta = TECHNIQUE_METADATA[techId];
                  return (
                    <button
                      key={techId}
                      type="button"
                      onClick={() => handleToggleTechnique(techId)}
                      className={`border px-3.5 py-2 text-xs transition-colors whitespace-nowrap ${
                        active
                          ? 'border-[#C6A66B] bg-[#C6A66B]/15 text-[#F3F0E9] font-medium'
                          : 'border-[#2C2A27] bg-[#101010] text-[#A09D96] hover:text-[#F3F0E9]'
                      }`}
                    >
                      {meta.label}
                    </button>
                  );
                })}
              </div>
              <p className="text-xs text-[#A09D96]">
                {selectedTechniques
                  .map((id) => TECHNIQUE_METADATA[id]?.description)
                  .join(' ')}
              </p>
            </div>

            <div className="lg:col-span-4 space-y-2">
              <label
                htmlFor="suggested-partner"
                className="block text-xs uppercase tracking-wider text-[#C6A66B]"
              >
                Suggest Specific Partner Brand (Optional)
              </label>
              <input
                id="suggested-partner"
                type="text"
                value={suggestedPartner}
                onChange={(e) =>
                  onUpdateTechniqueState(
                    selectedTechniques,
                    techniqueRationale,
                    e.target.value
                  )
                }
                placeholder="e.g., Bang & Olufsen, Leica, Rimowa"
                className="w-full border border-[#2C2A27] bg-[#101010] px-3.5 py-2 text-sm text-[#F3F0E9] focus:border-[#C6A66B] focus:outline-none"
              />
              <p className="text-[11px] text-[#A09D96]">
                Leave blank for cross-industry autonomous partner discovery.
              </p>
            </div>
          </div>

          {techniqueRationale && (
            <div className="border-t border-[#2C2A27] pt-4 text-xs text-[#E4D4B5]">
              <span className="text-[#C6A66B] font-medium mr-2">
                Selection Rationale:
              </span>
              {techniqueRationale}
            </div>
          )}
        </section>
      )}

      {/* MODE 2: HUMAN-LED IDEATION (Essential fields upfront + progressive optional panel) */}
      {studioOpen && activeMode === 'human-led' && (
        <section className="border border-[#C6A66B]/60 bg-[#1B1B1B] p-5 space-y-4">
          <div className="border-b border-[#2C2A27] pb-3 space-y-0.5">
            <span className="text-[11px] uppercase tracking-wider text-[#C6A66B]">
              Direct Strategist Authorship · Zero AI Generation Required
            </span>
            <h2 className="font-serif text-xl sm:text-2xl font-medium text-[#F3F0E9]">
              Author Human-Led Concept
            </h2>
            <p className="text-xs text-[#A09D96]">
              Enter the core partnership below and proceed directly to grounded evaluation, Devil’s Advocate critique, and prototyping.
            </p>
          </div>

          {humanAddedNotice && (
            <div className="border border-[#C6A66B] bg-[#101010] px-4 py-2.5 text-xs text-[#E4D4B5] flex items-center justify-between gap-2">
              <span>{humanAddedNotice}</span>
              <button
                type="button"
                onClick={() => setHumanAddedNotice(null)}
                className="text-[#A09D96] hover:text-[#F3F0E9]"
              >
                Dismiss
              </button>
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-1">
              <label htmlFor="h-partner" className="block text-xs text-[#E4D4B5]">
                Partner *
              </label>
              <input
                id="h-partner"
                type="text"
                value={humanPartner}
                onChange={(e) => setHumanPartner(e.target.value)}
                placeholder="e.g., Teenage Engineering"
                className="w-full border border-[#2C2A27] bg-[#101010] px-3 py-2 text-sm text-[#F3F0E9] focus:border-[#C6A66B] focus:outline-none"
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="h-name" className="block text-xs text-[#E4D4B5]">
                Title *
              </label>
              <input
                id="h-name"
                type="text"
                value={humanName}
                onChange={(e) => setHumanName(e.target.value)}
                placeholder="e.g., Pocket Botanical Acoustic Ritual"
                className="w-full border border-[#2C2A27] bg-[#101010] px-3 py-2 text-sm text-[#F3F0E9] focus:border-[#C6A66B] focus:outline-none"
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="h-type" className="block text-xs text-[#E4D4B5]">
                Format
              </label>
              <select
                id="h-type"
                value={humanType}
                onChange={(e) =>
                  setHumanType(e.target.value as Exclude<CollaborationType, 'open'>)
                }
                className="w-full border border-[#2C2A27] bg-[#101010] px-3 py-2 text-sm text-[#F3F0E9]"
              >
                <option value="product">Product</option>
                <option value="service">Service</option>
                <option value="experience">Experience</option>
                <option value="campaign">Campaign</option>
              </select>
            </div>
            <div className="space-y-1">
              <label htmlFor="h-tier" className="block text-xs text-[#E4D4B5]">
                Risk Tier
              </label>
              <select
                id="h-tier"
                value={humanTier}
                onChange={(e) => setHumanTier(e.target.value as RiskTier)}
                className="w-full border border-[#2C2A27] bg-[#101010] px-3 py-2 text-sm text-[#F3F0E9]"
              >
                <option value="Safe">Safe</option>
                <option value="Balanced">Balanced</option>
                <option value="Bold">Bold</option>
              </select>
            </div>
          </div>

          <div className="space-y-1">
            <label htmlFor="h-desc" className="block text-xs text-[#E4D4B5]">
              Concept Summary *
            </label>
            <AutoGrowTextarea
              id="h-desc"
              minRows={1}
              value={humanDesc}
              onChange={(e) => setHumanDesc(e.target.value)}
              placeholder="Explain what the partnership offers consumers, how it works operationally, and its core distinction..."
              className="w-full border border-[#2C2A27] bg-[#101010] px-3 py-2 text-sm text-[#F3F0E9] focus:border-[#C6A66B] focus:outline-none"
            />
          </div>

          <ExpandablePanel
            title="Strategic Details, Brand Contributions & User Evidence"
            subtitle="Objectives and audience inherit automatically from your Discover brief unless customized."
            rightSummary={
              <span className="text-[11px] font-mono text-[#A09D96]">
                {humanEvidence.length} evidence item{humanEvidence.length === 1 ? '' : 's'}
              </span>
            }
          >
            <div className="space-y-3.5">
              <div className="grid gap-3 md:grid-cols-2">
                <div className="space-y-1">
                  <label htmlFor="h-obj" className="block text-xs text-[#E4D4B5]">
                    Business Objectives
                  </label>
                  <AutoGrowTextarea
                    id="h-obj"
                    minRows={1}
                    value={humanObjective}
                    onChange={(e) => {
                      setHumanObjectiveTouched(true);
                      setHumanObjective(e.target.value);
                    }}
                    placeholder="Commercial, acquisition, brand repositioning, or retention objectives..."
                    className="w-full border border-[#2C2A27] bg-[#101010] px-3 py-2 text-sm text-[#F3F0E9] focus:border-[#C6A66B] focus:outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="h-audience" className="block text-xs text-[#E4D4B5]">
                    Target Audience
                  </label>
                  <AutoGrowTextarea
                    id="h-audience"
                    minRows={1}
                    value={humanTargetAudience}
                    onChange={(e) => {
                      setHumanAudienceTouched(true);
                      setHumanTargetAudience(e.target.value);
                    }}
                    placeholder="Specific audience segments, behaviors, and price expectations..."
                    className="w-full border border-[#2C2A27] bg-[#101010] px-3 py-2 text-sm text-[#F3F0E9] focus:border-[#C6A66B] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid gap-3 md:grid-cols-2">
                <div className="space-y-1">
                  <label htmlFor="h-rationale" className="block text-xs text-[#E4D4B5]">
                    Strategic Rationale
                  </label>
                  <AutoGrowTextarea
                    id="h-rationale"
                    minRows={1}
                    value={humanRationale}
                    onChange={(e) => setHumanRationale(e.target.value)}
                    placeholder="Why do these two brands belong together right now?"
                    className="w-full border border-[#2C2A27] bg-[#101010] px-3 py-2 text-sm text-[#F3F0E9] focus:border-[#C6A66B] focus:outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="h-consumer" className="block text-xs text-[#E4D4B5]">
                    Consumer Problem / Opportunity
                  </label>
                  <AutoGrowTextarea
                    id="h-consumer"
                    minRows={1}
                    value={humanConsumerOpp}
                    onChange={(e) => setHumanConsumerOpp(e.target.value)}
                    placeholder="Unmet consumer tension addressed or reciprocal partnership upside..."
                    className="w-full border border-[#2C2A27] bg-[#101010] px-3 py-2 text-sm text-[#F3F0E9] focus:border-[#C6A66B] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label htmlFor="h-p1" className="block text-xs text-[#E4D4B5]">
                    {brief.primaryBrand || 'Primary Brand'} Contribution
                  </label>
                  <input
                    id="h-p1"
                    type="text"
                    value={humanPrimaryContrib}
                    onChange={(e) => setHumanPrimaryContrib(e.target.value)}
                    placeholder="Core assets, design language, distribution..."
                    className="w-full border border-[#2C2A27] bg-[#101010] px-3 py-2 text-sm text-[#F3F0E9] focus:border-[#C6A66B] focus:outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="h-p2" className="block text-xs text-[#E4D4B5]">
                    Partner Contribution
                  </label>
                  <input
                    id="h-p2"
                    type="text"
                    value={humanPartnerContrib}
                    onChange={(e) => setHumanPartnerContrib(e.target.value)}
                    placeholder="Hardware, operational capability, audience..."
                    className="w-full border border-[#2C2A27] bg-[#101010] px-3 py-2 text-sm text-[#F3F0E9] focus:border-[#C6A66B] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid gap-3 md:grid-cols-2">
                <div className="space-y-1">
                  <label htmlFor="h-val" className="block text-xs text-[#E4D4B5]">
                    Expected Commercial Value
                  </label>
                  <input
                    id="h-val"
                    type="text"
                    value={humanStrategicVal}
                    onChange={(e) => setHumanStrategicVal(e.target.value)}
                    placeholder="e.g., High-margin limited edition driving urban footfall"
                    className="w-full border border-[#2C2A27] bg-[#101010] px-3 py-2 text-sm text-[#F3F0E9] focus:border-[#C6A66B] focus:outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="h-extra" className="block text-xs text-[#E4D4B5]">
                    Additional Notes
                  </label>
                  <input
                    id="h-extra"
                    type="text"
                    value={humanAdditionalInfo}
                    onChange={(e) => setHumanAdditionalInfo(e.target.value)}
                    placeholder="Channel constraints, pilot timing, internal stakeholders..."
                    className="w-full border border-[#2C2A27] bg-[#101010] px-3 py-2 text-sm text-[#F3F0E9] focus:border-[#C6A66B] focus:outline-none"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label htmlFor="h-risks" className="block text-xs text-[#E4D4B5]">
                  Preliminary Risks & Assumptions (one per line)
                </label>
                <AutoGrowTextarea
                  id="h-risks"
                  minRows={1}
                  value={humanRisksText}
                  onChange={(e) => setHumanRisksText(e.target.value)}
                  placeholder="Margin compression under retail wholesale split"
                  className="w-full border border-[#2C2A27] bg-[#101010] px-3 py-2 text-sm text-[#F3F0E9] focus:border-[#C6A66B] focus:outline-none"
                />
              </div>

              <UserEvidenceManager
                items={humanEvidence}
                onChange={setHumanEvidence}
                compact
                heading="Concept-Specific User Research, Source URLs & Insights"
                subheading="Attach internal data or external links you already have. Kept clearly separated from AI-retrieved Google Search sources."
              />
            </div>
          </ExpandablePanel>

          <div className="flex flex-wrap justify-end gap-3 pt-1">
            <button
              type="button"
              onClick={() => handleSubmitHumanConcept(false)}
              className="inline-flex items-center gap-2 border border-[#C6A66B] bg-[#101010] px-5 py-2.5 text-xs font-medium text-[#E4D4B5] hover:bg-[#C6A66B]/15 whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5 text-[#C6A66B]" />
              Add Concept & Add Another
            </button>
            <button
              type="button"
              onClick={() => handleSubmitHumanConcept(true)}
              className="inline-flex items-center gap-2 bg-[#C6A66B] px-5 py-2.5 text-xs font-semibold uppercase tracking-wider text-[#101010] hover:bg-[#E4D4B5] whitespace-nowrap"
            >
              <BarChart3 className="h-3.5 w-3.5" />
              Add Concept & Go to Evaluation
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </section>
      )}

      {/* MODE 3: COLLABORATIVE IDEATION */}
      {studioOpen && activeMode === 'collaborative' && (
        <section className="border border-[#C6A66B]/60 bg-[#1B1B1B] p-5 space-y-4">
          <div className="border-b border-[#2C2A27] pb-3 space-y-0.5">
            <span className="text-[11px] uppercase tracking-wider text-[#C6A66B]">
              Human Creative Seed + AI Inquiry & Expansion
            </span>
            <h2 className="font-serif text-xl sm:text-2xl font-medium text-[#F3F0E9]">
              Collaborative Concept Co-Creation
            </h2>
            <p className="text-xs text-[#A09D96]">
              Share a partial direction or preferred partner. AI asks targeted
              follow-up questions and expands your seed while preserving your
              original intent—you can accept or reject proposals without losing
              your draft.
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-1">
              <label htmlFor="c-partner" className="block text-xs text-[#E4D4B5]">
                Partner (Optional)
              </label>
              <input
                id="c-partner"
                type="text"
                value={collabPartner}
                onChange={(e) => setCollabPartner(e.target.value)}
                placeholder="e.g., Leica, Muji, or leave blank"
                className="w-full border border-[#2C2A27] bg-[#101010] px-3 py-2 text-sm text-[#F3F0E9]"
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="c-name" className="block text-xs text-[#E4D4B5]">
                Working Title (Optional)
              </label>
              <input
                id="c-name"
                type="text"
                value={collabName}
                onChange={(e) => setCollabName(e.target.value)}
                placeholder="e.g., Sensory Field Atelier"
                className="w-full border border-[#2C2A27] bg-[#101010] px-3 py-2 text-sm text-[#F3F0E9]"
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="c-type" className="block text-xs text-[#E4D4B5]">
                Format
              </label>
              <select
                id="c-type"
                value={collabType}
                onChange={(e) =>
                  setCollabType(e.target.value as Exclude<CollaborationType, 'open'>)
                }
                className="w-full border border-[#2C2A27] bg-[#101010] px-3 py-2 text-sm text-[#F3F0E9]"
              >
                <option value="product">Product</option>
                <option value="service">Service</option>
                <option value="experience">Experience</option>
                <option value="campaign">Campaign</option>
              </select>
            </div>
            <div className="space-y-1">
              <label htmlFor="c-tier" className="block text-xs text-[#E4D4B5]">
                Risk Tier
              </label>
              <select
                id="c-tier"
                value={collabTier}
                onChange={(e) => setCollabTier(e.target.value as RiskTier)}
                className="w-full border border-[#2C2A27] bg-[#101010] px-3 py-2 text-sm text-[#F3F0E9]"
              >
                <option value="Safe">Safe</option>
                <option value="Balanced">Balanced</option>
                <option value="Bold">Bold</option>
              </select>
            </div>
          </div>

          <div className="space-y-1">
            <label htmlFor="c-dir" className="block text-xs text-[#E4D4B5]">
              Initial Concept Spark *
            </label>
            <AutoGrowTextarea
              id="c-dir"
              minRows={1}
              value={collabDirection}
              onChange={(e) => setCollabDirection(e.target.value)}
              placeholder="Describe the core spark, mechanism, consumer ritual, or creative hypothesis you want AI to expand and stress-test..."
              className="w-full border border-[#2C2A27] bg-[#101010] px-3 py-2 text-sm text-[#F3F0E9] focus:border-[#C6A66B] focus:outline-none"
            />
          </div>

          <ExpandablePanel
            title="Optional Audience, Guardrails & Seed Evidence"
            rightSummary={
              <span className="text-[11px] font-mono text-[#A09D96]">
                {collabEvidence.length} evidence item{collabEvidence.length === 1 ? '' : 's'}
              </span>
            }
          >
            <div className="space-y-4">
              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-1.5">
                  <label htmlFor="c-audience" className="block text-xs text-[#E4D4B5]">
                    Target Audience Direction
                  </label>
                  <input
                    id="c-audience"
                    type="text"
                    value={collabTargetAudience}
                    onChange={(e) => setCollabTargetAudience(e.target.value)}
                    placeholder="e.g., Design-conscious urban travelers"
                    className="w-full border border-[#2C2A27] bg-[#101010] px-3 py-2 text-sm text-[#F3F0E9]"
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="c-notes" className="block text-xs text-[#E4D4B5]">
                    Guardrails or Non-Negotiables to Preserve
                  </label>
                  <input
                    id="c-notes"
                    type="text"
                    value={collabAdditionalNotes}
                    onChange={(e) => setCollabAdditionalNotes(e.target.value)}
                    placeholder="e.g., Avoid plastic packaging; keep retail pricing under $180"
                    className="w-full border border-[#2C2A27] bg-[#101010] px-3 py-2 text-sm text-[#F3F0E9]"
                  />
                </div>
              </div>

              <UserEvidenceManager
                items={collabEvidence}
                onChange={setCollabEvidence}
                compact
                heading="Seed Evidence & Strategic Notes (User-Provided)"
                subheading="Any internal insights or URLs you attach here inform collaborative expansion while remaining distinct from Google Search sources."
              />
            </div>
          </ExpandablePanel>

          <div className="flex flex-wrap items-center justify-end gap-3">
            <button
              type="button"
              onClick={handleAskCollabQuestions}
              disabled={loadingMode !== null}
              className="inline-flex items-center gap-2 border border-[#2C2A27] bg-[#101010] px-4 py-2.5 text-xs text-[#E4D4B5] hover:border-[#C6A66B] disabled:opacity-50 whitespace-nowrap"
            >
              <MessageSquarePlus className="h-3.5 w-3.5 text-[#C6A66B]" />
              Ask Strategic Follow-Up Questions
            </button>
            <button
              type="button"
              onClick={handleExpandCollabConcept}
              disabled={loadingMode !== null}
              className="inline-flex items-center gap-2 bg-[#C6A66B] px-5 py-2.5 text-xs font-semibold uppercase tracking-wider text-[#101010] hover:bg-[#E4D4B5] disabled:opacity-50 whitespace-nowrap"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Expand & Challenge with AI
            </button>
          </div>

          {/* Follow-Up Questions Drawer */}
          {collabQuestions.length > 0 && (
            <div className="border-t border-[#2C2A27] pt-5 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-serif text-xl text-[#F3F0E9]">
                  Targeted Strategic Follow-Up Questions ({collabQuestions.length})
                </h3>
                <button
                  type="button"
                  onClick={() => setCollabQuestions([])}
                  className="text-xs text-[#A09D96] hover:text-[#F3F0E9]"
                >
                  Clear Questions
                </button>
              </div>
              <div className="grid gap-4 md:grid-cols-2">
                {collabQuestions.map((q, idx) => (
                  <div
                    key={q.id}
                    className="border border-[#2C2A27] bg-[#101010] p-4 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <span className="text-xs font-medium text-[#F3F0E9]">
                        {idx + 1}. {q.question}
                      </span>
                      <label className="inline-flex items-center gap-1.5 text-[11px] text-[#A09D96] shrink-0 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={q.markedUnknown}
                          onChange={(e) =>
                            setCollabQuestions((prev) =>
                              prev.map((item) =>
                                item.id === q.id
                                  ? {
                                      ...item,
                                      markedUnknown: e.target.checked,
                                      answer: e.target.checked ? '' : item.answer,
                                    }
                                  : item
                              )
                            )
                          }
                          className="accent-[#C6A66B]"
                        />
                        Unknown
                      </label>
                    </div>
                    <p className="text-[11px] text-[#A09D96]">{q.rationale}</p>
                    <input
                      type="text"
                      disabled={q.markedUnknown}
                      value={q.answer}
                      onChange={(e) =>
                        setCollabQuestions((prev) =>
                          prev.map((item) =>
                            item.id === q.id
                              ? { ...item, answer: e.target.value }
                              : item
                          )
                        )
                      }
                      placeholder={
                        q.markedUnknown
                          ? 'Marked unknown'
                          : 'Enter your guidance...'
                      }
                      className="w-full border border-[#2C2A27] bg-[#1B1B1B] px-3 py-1.5 text-xs text-[#F3F0E9] disabled:opacity-50"
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Staged AI Co-Creation Proposal (Accept or Reject without losing draft) */}
          {stagedProposal && (
            <div className="border border-[#C6A66B] bg-[#101010] p-6 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#2C2A27] pb-4">
                <div>
                  <span className="text-xs uppercase tracking-wider text-[#C6A66B]">
                    Staged AI Co-Creation Proposal · Pending Your Approval
                  </span>
                  <h3 className="font-serif text-2xl font-medium text-[#F3F0E9] mt-0.5">
                    {stagedProposal.concept.conceptName} ({brief.primaryBrand || 'Focal Brand'} ×{' '}
                    {stagedProposal.concept.partnerBrand})
                  </h3>
                </div>
                <span className="text-xs font-mono text-[#E4D4B5]">
                  {stagedProposal.concept.riskTier} Tier ·{' '}
                  {stagedProposal.concept.collaborationType}
                </span>
              </div>

              <div className="grid gap-4 md:grid-cols-2 text-xs">
                <div className="border border-[#2C2A27] bg-[#1B1B1B] p-4 space-y-1.5">
                  <div className="text-[#C6A66B] font-medium">
                    How Your Original Creative Intent Was Preserved
                  </div>
                  <p className="text-[#F3F0E9] leading-relaxed">
                    {stagedProposal.creativeIntentPreservationNote}
                  </p>
                  {stagedProposal.concept.creativeIntentOriginal && (
                    <p className="text-[#A09D96] pt-1 border-t border-[#2C2A27]">
                      Your Seed: “{stagedProposal.concept.creativeIntentOriginal}”
                    </p>
                  )}
                </div>
                <div className="border border-[#8B3A3A]/60 bg-[#1A1313] p-4 space-y-1.5">
                  <div className="text-[#E07A7A] font-medium">
                    Strategic Challenges & Blind Spots Raised by AI
                  </div>
                  <ul className="space-y-1 text-[#F3F0E9]">
                    {stagedProposal.challenges.map((ch, i) => (
                      <li key={i}>· {ch}</li>
                    ))}
                  </ul>
                </div>
              </div>

              <p className="text-sm leading-relaxed text-[#F3F0E9]">
                {stagedProposal.concept.description}
              </p>

              <div className="grid gap-4 sm:grid-cols-2 text-xs border-t border-[#2C2A27] pt-4">
                <div>
                  <span className="text-[#C6A66B] font-medium block mb-1">
                    {brief.primaryBrand || 'Focal Brand'} Contribution
                  </span>
                  <p className="text-[#A09D96]">
                    {stagedProposal.concept.primaryBrandContribution}
                  </p>
                </div>
                <div>
                  <span className="text-[#C6A66B] font-medium block mb-1">
                    {stagedProposal.concept.partnerBrand} Contribution
                  </span>
                  <p className="text-[#A09D96]">
                    {stagedProposal.concept.partnerBrandContribution}
                  </p>
                </div>
              </div>

              {stagedProposal.researchDisclosure && (
                <div className="border border-[#8A6D3B] bg-[#1D1912] px-3.5 py-2 text-xs text-[#E4D4B5]">
                  {stagedProposal.researchDisclosure}
                </div>
              )}

              {stagedProposal.concept.sources.length > 0 && (
                <div className="border-t border-[#2C2A27] pt-3 space-y-1.5 text-xs">
                  <span className="text-[#C6A66B] font-medium block">
                    Retrieved Grounding Sources ({stagedProposal.concept.sources.length})
                  </span>
                  <div className="flex flex-wrap gap-3">
                    {stagedProposal.concept.sources.map((src) => (
                      <a
                        key={src.id}
                        href={src.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] text-[#E4D4B5] hover:text-[#C6A66B] underline underline-offset-2"
                      >
                        <span className="font-mono text-[#C6A66B]">[{src.id}]</span>
                        <span>
                          {src.title} ({src.domain})
                        </span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-end gap-3 border-t border-[#2C2A27] pt-4">
                <button
                  type="button"
                  onClick={handleRejectStagedProposal}
                  className="inline-flex items-center gap-1.5 border border-[#8B3A3A] bg-[#1F1515] px-4 py-2 text-xs font-medium text-[#E07A7A] hover:bg-[#2A1B1B]"
                >
                  <X className="h-3.5 w-3.5" />
                  Reject AI Suggestion (Keep My Draft)
                </button>
                <button
                  type="button"
                  onClick={() => handleAcceptStagedProposal(true)}
                  className="inline-flex items-center gap-1.5 border border-[#C6A66B] px-4 py-2 text-xs text-[#E4D4B5] hover:bg-[#C6A66B]/15"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  Accept & Edit Manually
                </button>
                <button
                  type="button"
                  onClick={() => handleAcceptStagedProposal(false)}
                  className="inline-flex items-center gap-1.5 bg-[#C6A66B] px-5 py-2 text-xs font-semibold text-[#101010] hover:bg-[#E4D4B5]"
                >
                  <Check className="h-3.5 w-3.5" />
                  Accept & Add to Portfolio
                </button>
              </div>
            </div>
          )}
        </section>
      )}

      {/* Loading States */}
      {loadingMode === 'portfolio' && (
        <AiLoadingPanel
          title="Forging Calibrated Collaboration Portfolio"
          stageDescription="Researching market precedents via Google Search grounding and synthesizing 2 Safe, 2 Balanced, and 2 Bold hypothetical partnership concepts."
          substeps={[
            'Checking existing market collaborations to prevent duplication',
            'Applying selected structured creativity methodologies',
            'Calibrating concepts to budget, risk tolerance, and non-negotiables',
            'Mapping partner contributions and preliminary risks',
          ]}
        />
      )}
      {loadingMode === 'collab-questions' && (
        <AiLoadingPanel
          title="Formulating Strategic Follow-Up Questions"
          stageDescription="Inspecting your creative seed to surface only high-leverage unknowns around capabilities, channels, or positioning."
        />
      )}
      {loadingMode === 'collab-expand' && (
        <AiLoadingPanel
          title="Expanding & Stress-Testing Your Concept Seed"
          stageDescription="Researching partner capabilities and precedents while preserving your original creative intent."
        />
      )}

      {portfolioResearchInfo?.disclosure && (
        <div className="border border-[#8A6D3B] bg-[#1D1912] px-4 py-2.5 text-xs text-[#E4D4B5]">
          {portfolioResearchInfo.disclosure}
        </div>
      )}

      {portfolioResearchInfo && portfolioResearchInfo.sources.length > 0 && (
        <ExpandablePanel
          title={`Ideation Web Grounding Sources (${portfolioResearchInfo.sources.length})`}
          subtitle="Live Google Search sources consulted during precedent and partner discovery."
        >
          <div className="grid gap-2 sm:grid-cols-2">
            {portfolioResearchInfo.sources.map((src) => (
              <a
                key={src.id}
                href={src.url}
                target="_blank"
                rel="noopener noreferrer"
                title={src.snippet || src.title}
                className="flex items-center justify-between gap-2 border border-[#2C2A27] bg-[#101010] px-3 py-2 text-xs hover:border-[#C6A66B] transition-colors"
              >
                <span className="truncate">
                  <span className="font-mono text-[#C6A66B] mr-1.5">[{src.id}]</span>
                  <span className="text-[#F3F0E9]">{src.title}</span>
                  <span className="text-[#A09D96] ml-1.5">({src.domain})</span>
                </span>
                <ExternalLink className="h-3 w-3 shrink-0 text-[#A09D96]" />
              </a>
            ))}
          </div>
        </ExpandablePanel>
      )}

      {/* Portfolio Header + Filters */}
      {concepts.length > 0 && (
        <div className="space-y-3 pt-2">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#2C2A27] pb-4">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex flex-wrap items-center gap-1 bg-[#1B1B1B] p-1 border border-[#2C2A27]">
                {(['All', 'Safe', 'Balanced', 'Bold', 'Rejected'] as const).map(
                  (tab) => (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => setTierFilter(tab)}
                      className={`px-3 py-1.5 text-xs transition-colors whitespace-nowrap ${
                        tierFilter === tab
                          ? 'bg-[#C6A66B] text-[#101010] font-semibold'
                          : 'text-[#A09D96] hover:text-[#F3F0E9]'
                      }`}
                    >
                      {tab === 'Rejected'
                        ? `Rejected (${rejectedCount})`
                        : tab === 'All'
                          ? `Active (${activeConceptsCount})`
                          : tab}
                    </button>
                  )
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1 bg-[#1B1B1B] p-1 border border-[#2C2A27]">
                {(
                  [
                    { id: 'all', label: 'All Origins' },
                    { id: 'ai-led', label: 'AI-Led' },
                    { id: 'human-led', label: 'Human-Led' },
                    { id: 'collaborative', label: 'Collaborative' },
                  ] as const
                ).map((org) => (
                  <button
                    key={org.id}
                    type="button"
                    onClick={() => setOriginFilter(org.id)}
                    className={`px-2.5 py-1.5 text-xs transition-colors whitespace-nowrap ${
                      originFilter === org.id
                        ? 'border border-[#C6A66B] bg-[#C6A66B]/15 text-[#F3F0E9] font-medium'
                        : 'text-[#A09D96] hover:text-[#F3F0E9]'
                    }`}
                  >
                    {org.label}
                  </button>
                ))}
              </div>
            </div>

            {!studioOpen && (
              <button
                type="button"
                onClick={() => setStudioOpen(true)}
                className="inline-flex items-center gap-1.5 text-xs text-[#C6A66B] hover:underline underline-offset-4 whitespace-nowrap"
              >
                <ChevronDown className="h-3.5 w-3.5" />
                Open Creation Studio
              </button>
            )}
          </div>
        </div>
      )}

      {/* Empty State */}
      {concepts.length === 0 && loadingMode !== 'portfolio' && (
        <div className="border border-[#2C2A27] bg-[#1B1B1B] p-10 text-center space-y-4">
          <h2 className="font-serif text-2xl font-medium text-[#F3F0E9]">
            Portfolio Ready for {brief.primaryBrand || 'Your Brand'}
          </h2>
          <p className="mx-auto max-w-xl text-sm text-[#A09D96]">
            Choose any ideation mode above: generate a 6-concept AI-Led portfolio,
            author your own Human-Led concept for immediate evaluation, or
            co-develop a partial seed in Collaborative mode.
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => {
                setActiveMode('human-led');
                setStudioOpen(true);
              }}
              className="inline-flex items-center gap-2 border border-[#2C2A27] bg-[#101010] px-5 py-2.5 text-xs text-[#E4D4B5] hover:border-[#C6A66B]"
            >
              <User className="h-3.5 w-3.5 text-[#C6A66B]" />
              Author Human-Led Concept
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveMode('collaborative');
                setStudioOpen(true);
              }}
              className="inline-flex items-center gap-2 border border-[#2C2A27] bg-[#101010] px-5 py-2.5 text-xs text-[#E4D4B5] hover:border-[#C6A66B]"
            >
              <Users className="h-3.5 w-3.5 text-[#C6A66B]" />
              Start Collaborative Seed
            </button>
            <button
              type="button"
              onClick={handleClickGeneratePortfolio}
              className="inline-flex items-center gap-2 bg-[#C6A66B] px-5 py-2.5 text-xs font-semibold uppercase tracking-wider text-[#101010]"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Generate AI-Led Portfolio
            </button>
          </div>
        </div>
      )}

      {/* Concept Cards Grid (Progressive Disclosure for Long Details) */}
      <div className="grid gap-5 lg:grid-cols-2">
        {filteredConcepts.map((concept) => {
          const isRegenerating = loadingMode === concept.id;
          const isEvaluated = evaluatedIds.has(concept.id);
          const currentEval = evaluations[concept.id];
          const needsReassessment = Boolean(currentEval?.needsReassessment);
          const mode = inferConceptIdeationMode(concept);
          const contribs = countContributionsByActor(concept);
          const isEditing = editingId === concept.id && editDraft !== null;

          const originLabel =
            mode === 'human-led'
              ? 'Human-Led'
              : mode === 'collaborative'
                ? 'Collaborative'
                : 'AI-Led';

          return (
            <article
              key={concept.id}
              className="border border-[#2C2A27] bg-[#1B1B1B] p-5 flex flex-col justify-between space-y-4"
            >
              {isEditing && editDraft ? (
                /* Inline Manual Edit View */
                <div className="space-y-3.5">
                  <div className="flex items-center justify-between border-b border-[#2C2A27] pb-2.5">
                    <div>
                      <span className="text-[11px] uppercase tracking-wider text-[#C6A66B]">
                        Manual Revision · Preserves v{concept.versionNumber}
                      </span>
                      <h3 className="font-serif text-xl text-[#F3F0E9]">
                        Editing: {concept.conceptName}
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(null);
                        setEditDraft(null);
                      }}
                      className="text-xs text-[#A09D96] hover:text-[#F3F0E9]"
                    >
                      Cancel
                    </button>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2 text-xs">
                    <div className="space-y-1">
                      <label className="text-[#E4D4B5]">Concept Name *</label>
                      <input
                        type="text"
                        value={editDraft.conceptName}
                        onChange={(e) =>
                          setEditDraft({ ...editDraft, conceptName: e.target.value })
                        }
                        className="w-full border border-[#2C2A27] bg-[#101010] px-3 py-1.5 text-[#F3F0E9]"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[#E4D4B5]">Partner Brand *</label>
                      <input
                        type="text"
                        value={editDraft.partnerBrand}
                        onChange={(e) =>
                          setEditDraft({ ...editDraft, partnerBrand: e.target.value })
                        }
                        className="w-full border border-[#2C2A27] bg-[#101010] px-3 py-1.5 text-[#F3F0E9]"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[#E4D4B5]">Collaboration Type</label>
                      <select
                        value={editDraft.collaborationType}
                        onChange={(e) =>
                          setEditDraft({
                            ...editDraft,
                            collaborationType: e.target.value as Exclude<
                              CollaborationType,
                              'open'
                            >,
                          })
                        }
                        className="w-full border border-[#2C2A27] bg-[#101010] px-3 py-1.5 text-[#F3F0E9]"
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
                        value={editDraft.riskTier}
                        onChange={(e) =>
                          setEditDraft({
                            ...editDraft,
                            riskTier: e.target.value as RiskTier,
                          })
                        }
                        className="w-full border border-[#2C2A27] bg-[#101010] px-3 py-1.5 text-[#F3F0E9]"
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
                      value={editDraft.description}
                      onChange={(e) =>
                        setEditDraft({ ...editDraft, description: e.target.value })
                      }
                      className="w-full border border-[#2C2A27] bg-[#101010] px-3 py-1.5 text-[#F3F0E9]"
                    />
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2 text-xs">
                    <div className="space-y-1">
                      <label className="text-[#E4D4B5]">
                        Business Objectives
                      </label>
                      <AutoGrowTextarea
                        minRows={1}
                        value={editDraft.businessObjectiveAddressed}
                        onChange={(e) =>
                          setEditDraft({
                            ...editDraft,
                            businessObjectiveAddressed: e.target.value,
                          })
                        }
                        className="w-full border border-[#2C2A27] bg-[#101010] px-3 py-1.5 text-[#F3F0E9]"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[#E4D4B5]">Target Audience</label>
                      <AutoGrowTextarea
                        minRows={1}
                        value={editDraft.targetAudience}
                        onChange={(e) =>
                          setEditDraft({
                            ...editDraft,
                            targetAudience: e.target.value,
                          })
                        }
                        className="w-full border border-[#2C2A27] bg-[#101010] px-3 py-1.5 text-[#F3F0E9]"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[#E4D4B5]">
                        {brief.primaryBrand || 'Focal Brand'} Contribution
                      </label>
                      <input
                        type="text"
                        value={editDraft.primaryBrandContribution}
                        onChange={(e) =>
                          setEditDraft({
                            ...editDraft,
                            primaryBrandContribution: e.target.value,
                          })
                        }
                        className="w-full border border-[#2C2A27] bg-[#101010] px-3 py-1.5 text-[#F3F0E9]"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[#E4D4B5]">Partner Contribution</label>
                      <input
                        type="text"
                        value={editDraft.partnerBrandContribution}
                        onChange={(e) =>
                          setEditDraft({
                            ...editDraft,
                            partnerBrandContribution: e.target.value,
                          })
                        }
                        className="w-full border border-[#2C2A27] bg-[#101010] px-3 py-1.5 text-[#F3F0E9]"
                      />
                    </div>
                  </div>

                  <div className="space-y-1 text-xs">
                    <label className="text-[#E4D4B5]">
                      Strategic Rationale & Creative Connection
                    </label>
                    <AutoGrowTextarea
                      minRows={1}
                      value={editDraft.creativeConnectionExplanation}
                      onChange={(e) =>
                        setEditDraft({
                          ...editDraft,
                          creativeConnectionExplanation: e.target.value,
                        })
                      }
                      className="w-full border border-[#2C2A27] bg-[#101010] px-3 py-1.5 text-[#F3F0E9]"
                    />
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2 text-xs">
                    <div className="space-y-1">
                      <label className="text-[#E4D4B5]">
                        Preliminary Risks & Assumptions (1 per line)
                      </label>
                      <AutoGrowTextarea
                        minRows={1}
                        value={editDraft.risksText}
                        onChange={(e) =>
                          setEditDraft({ ...editDraft, risksText: e.target.value })
                        }
                        className="w-full border border-[#2C2A27] bg-[#101010] px-3 py-1.5 text-[#F3F0E9]"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[#E4D4B5]">
                        Additional Information
                      </label>
                      <AutoGrowTextarea
                        minRows={1}
                        value={editDraft.additionalInformation}
                        onChange={(e) =>
                          setEditDraft({
                            ...editDraft,
                            additionalInformation: e.target.value,
                          })
                        }
                        className="w-full border border-[#2C2A27] bg-[#101010] px-3 py-1.5 text-[#F3F0E9]"
                      />
                    </div>
                  </div>

                  <UserEvidenceManager
                    items={editDraft.userEvidence}
                    onChange={(userEvidence) =>
                      setEditDraft({ ...editDraft, userEvidence })
                    }
                    compact
                  />

                  <div className="space-y-1 text-xs">
                    <label className="text-[#C6A66B]">
                      Revision Note (Recorded in Version History)
                    </label>
                    <input
                      type="text"
                      value={editDraft.editSummary}
                      onChange={(e) =>
                        setEditDraft({ ...editDraft, editSummary: e.target.value })
                      }
                      placeholder="Summarize what you changed and why..."
                      className="w-full border border-[#2C2A27] bg-[#101010] px-3 py-1.5 text-[#F3F0E9]"
                    />
                  </div>

                  {isEvaluated && (
                    <p className="text-[11px] text-[#E4D4B5] border border-[#8A6D3B] bg-[#1D1912] px-3 py-2">
                      Saving this manual edit will preserve v{concept.versionNumber} and mark
                      the existing evaluation as requiring reassessment.
                    </p>
                  )}

                  <div className="flex justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(null);
                        setEditDraft(null);
                      }}
                      className="border border-[#2C2A27] px-3 py-1.5 text-xs text-[#A09D96]"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSaveManualEdit(concept.id)}
                      className="bg-[#C6A66B] px-4 py-1.5 text-xs font-semibold text-[#101010]"
                    >
                      Save Manual Revision (v{concept.versionNumber + 1})
                    </button>
                  </div>
                </div>
              ) : (
                /* Read View: Essential Summary Upfront + Progressive Disclosure */
                <>
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#A09D96] border-b border-[#2C2A27] pb-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium text-[#C6A66B]">
                          {concept.riskTier} Tier
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="capitalize">{concept.collaborationType}</span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {TECHNIQUE_METADATA[concept.techniqueUsed]?.shortLabel ||
                            concept.techniqueUsed}
                        </span>
                      </div>
                      <span className="font-mono text-[11px] text-[#E4D4B5]">
                        {originLabel} · v{concept.versionNumber} · H:{contribs.human}/AI:{contribs.ai}
                      </span>
                    </div>

                    {needsReassessment && (
                      <div className="border border-[#8A6D3B] bg-[#1D1912] px-3.5 py-2 text-xs text-[#E4D4B5] flex items-center justify-between gap-3">
                        <span>
                          Reassessment Required: concept edited after last evaluation.
                        </span>
                        <button
                          type="button"
                          onClick={() => onSelectForEvaluation(concept.id)}
                          className="underline underline-offset-4 text-[#C6A66B] shrink-0"
                        >
                          Re-Evaluate
                        </button>
                      </div>
                    )}

                    <div>
                      <div className="text-xs text-[#E4D4B5]">
                        {brief.primaryBrand || 'Focal Brand'} × {concept.partnerBrand}
                      </div>
                      <h3 className="font-serif text-2xl font-medium text-[#F3F0E9] mt-0.5">
                        {concept.conceptName}
                      </h3>
                    </div>

                    <p className="text-sm leading-relaxed text-[#F3F0E9]">
                      {concept.description}
                    </p>

                    <div className="grid gap-3 sm:grid-cols-2 border-t border-[#2C2A27] pt-3 text-xs">
                      <div>
                        <div className="text-[#C6A66B] font-medium mb-1">
                          {brief.primaryBrand || 'Primary Brand'} Contribution
                        </div>
                        <p className="text-[#A09D96] leading-relaxed">
                          {concept.primaryBrandContribution}
                        </p>
                      </div>
                      <div>
                        <div className="text-[#C6A66B] font-medium mb-1">
                          {concept.partnerBrand} Contribution
                        </div>
                        <p className="text-[#A09D96] leading-relaxed">
                          {concept.partnerBrandContribution}
                        </p>
                      </div>
                    </div>

                    <ExpandablePanel
                      title="Rationale, Risks, Precedents & Sources"
                      rightSummary={
                        <span className="font-mono text-[11px] text-[#A09D96]">
                          {concept.preliminaryRisksAndAssumptions.length} risks ·{' '}
                          {concept.sources.length + (concept.userEvidence?.length || 0)} sources
                        </span>
                      }
                    >
                      <div className="space-y-3 text-xs">
                        <div>
                          <span className="text-[#E4D4B5] font-medium">
                            Strategic Rationale:{' '}
                          </span>
                          <span className="text-[#A09D96]">
                            {concept.creativeConnectionExplanation}
                          </span>
                        </div>
                        {concept.targetAudience && (
                          <div>
                            <span className="text-[#E4D4B5] font-medium">
                              Target Audience:{' '}
                            </span>
                            <span className="text-[#A09D96]">
                              {concept.targetAudience}
                            </span>
                          </div>
                        )}
                        <div>
                          <span className="text-[#E4D4B5] font-medium">
                            Consumer Opportunity:{' '}
                          </span>
                          <span className="text-[#A09D96]">
                            {concept.consumerProblemOrOpportunity}
                          </span>
                        </div>
                        <div>
                          <span className="text-[#E4D4B5] font-medium">
                            Strategic Value:{' '}
                          </span>
                          <span className="text-[#A09D96]">
                            {concept.potentialStrategicValue}
                          </span>
                        </div>
                        {concept.additionalInformation && (
                          <div>
                            <span className="text-[#E4D4B5] font-medium">
                              Additional Notes:{' '}
                            </span>
                            <span className="text-[#A09D96]">
                              {concept.additionalInformation}
                            </span>
                          </div>
                        )}
                        {concept.creativeIntentPreservationNote && (
                          <div className="border border-[#2C2A27] bg-[#101010] p-3 space-y-1">
                            <div className="text-[#C6A66B] font-medium">
                              Collaborative Creative Intent Note
                            </div>
                            <p className="text-[#A09D96]">
                              {concept.creativeIntentPreservationNote}
                            </p>
                          </div>
                        )}
                        {concept.comparableExistingCollaborations.length > 0 && (
                          <div className="text-[#A09D96]">
                            <span className="text-[#E4D4B5] font-medium">
                              Researched Precedents:{' '}
                            </span>
                            {concept.comparableExistingCollaborations.join(' · ')}
                          </div>
                        )}
                        {concept.preliminaryRisksAndAssumptions.length > 0 && (
                          <div className="text-[#A09D96]">
                            <span className="text-[#E4D4B5] font-medium">
                              Preliminary Risks:{' '}
                            </span>
                            {concept.preliminaryRisksAndAssumptions.join(' · ')}
                          </div>
                        )}
                        {concept.userEvidence && concept.userEvidence.length > 0 && (
                          <div className="border-t border-[#2C2A27] pt-2 space-y-1">
                            <div className="text-[#E4D4B5] font-medium">
                              User-Provided Evidence ({concept.userEvidence.length}):
                            </div>
                            {concept.userEvidence.map((ue) => (
                              <div key={ue.id} className="text-[#A09D96]">
                                · [{ue.insightType}] {ue.title}
                              </div>
                            ))}
                          </div>
                        )}
                        {concept.sources.length > 0 && (
                          <div className="flex flex-wrap gap-3 pt-1">
                            {concept.sources.map((src) => (
                              <a
                                key={src.id}
                                href={src.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                title={src.snippet || src.title}
                                className="inline-flex items-center gap-1 text-[11px] text-[#E4D4B5] hover:text-[#C6A66B] underline underline-offset-2"
                              >
                                <span className="font-mono text-[#C6A66B]">[{src.id}]</span>
                                <span>
                                  {src.title} ({src.domain})
                                </span>
                                <ExternalLink className="h-3 w-3" />
                              </a>
                            ))}
                          </div>
                        )}
                      </div>
                    </ExpandablePanel>

                    {concept.rejected && concept.rejectionReason && (
                      <div className="border border-[#8B3A3A] bg-[#1F1515] p-3 text-xs text-[#E07A7A]">
                        Rejection rationale: {concept.rejectionReason}
                      </div>
                    )}
                  </div>

                  {/* Confirmation & Action Bars */}
                  {confirmReplaceId === concept.id ? (
                    <div className="border-t border-[#8A6D3B] pt-4 space-y-2 text-xs">
                      <p className="text-[#E4D4B5]">
                        This concept contains manual authorship, collaborative
                        work, or an existing evaluation. Replace it with a newly
                        generated AI concept?
                      </p>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => void executeRegenerateSingle(concept)}
                          className="bg-[#C6A66B] px-3 py-1.5 font-semibold text-[#101010]"
                        >
                          Confirm Replace
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmReplaceId(null)}
                          className="border border-[#2C2A27] px-3 py-1.5 text-[#A09D96]"
                        >
                          Keep Current Concept
                        </button>
                      </div>
                    </div>
                  ) : confirmDeleteId === concept.id ? (
                    <div className="border-t border-[#8B3A3A] pt-4 space-y-2 text-xs">
                      <p className="text-[#E07A7A]">
                        Permanently remove "{concept.conceptName}" from this
                        session portfolio?
                      </p>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteConcept(concept.id);
                            setConfirmDeleteId(null);
                          }}
                          className="bg-[#8B3A3A] px-3 py-1.5 text-[#F3F0E9]"
                        >
                          Confirm Remove
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="border border-[#2C2A27] px-3 py-1.5 text-[#A09D96]"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : rejectingId === concept.id ? (
                    <div className="border-t border-[#2C2A27] pt-4 space-y-2">
                      <label
                        htmlFor={`reject-reason-${concept.id}`}
                        className="block text-xs text-[#E4D4B5]"
                      >
                        Why are you rejecting this concept? (Saved to session log)
                      </label>
                      <input
                        id={`reject-reason-${concept.id}`}
                        type="text"
                        value={rejectionReason}
                        onChange={(e) => setRejectionReason(e.target.value)}
                        placeholder="e.g., Price tier mismatch, capability gap too wide..."
                        className="w-full border border-[#2C2A27] bg-[#101010] px-3 py-1.5 text-xs text-[#F3F0E9]"
                      />
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => handleConfirmReject(concept.id)}
                          className="bg-[#8B3A3A] px-3 py-1.5 text-xs text-[#F3F0E9]"
                        >
                          Confirm Reject
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setRejectingId(null);
                            setRejectionReason('');
                          }}
                          className="border border-[#2C2A27] px-3 py-1.5 text-xs text-[#A09D96]"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="border-t border-[#2C2A27] pt-4 space-y-3">
                      {!concept.rejected && (
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onSelectForEvaluation(concept.id)}
                            className="flex-1 inline-flex items-center justify-center gap-1.5 bg-[#C6A66B] px-3.5 py-2 text-xs font-semibold text-[#101010] hover:bg-[#E4D4B5] transition-colors whitespace-nowrap"
                          >
                            <BarChart3 className="h-3.5 w-3.5" />
                            {isEvaluated
                              ? needsReassessment
                                ? 'Reassess & Audit'
                                : 'View Evaluation'
                              : 'Evaluate & Research'}
                            <ArrowRight className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onSelectForRefinement(concept.id)}
                            className="inline-flex items-center gap-1 border border-[#2C2A27] bg-[#101010] px-3 py-2 text-xs text-[#E4D4B5] hover:border-[#C6A66B] whitespace-nowrap"
                          >
                            <GitBranch className="h-3 w-3 text-[#C6A66B]" />
                            Refine
                          </button>
                          <button
                            type="button"
                            onClick={() => onSelectForStudio(concept.id)}
                            className="inline-flex items-center gap-1 border border-[#2C2A27] bg-[#101010] px-3 py-2 text-xs text-[#E4D4B5] hover:border-[#C6A66B] whitespace-nowrap"
                          >
                            <Layers className="h-3 w-3 text-[#C6A66B]" />
                            Prototype
                          </button>
                        </div>
                      )}

                      <div className="flex flex-wrap items-center gap-2">
                        {!concept.rejected && (
                          <>
                            <button
                              type="button"
                              onClick={() => openEditorForConcept(concept)}
                              className="inline-flex items-center gap-1.5 border border-[#2C2A27] px-2.5 py-1.5 text-xs text-[#E4D4B5] hover:border-[#C6A66B] whitespace-nowrap"
                            >
                              <Edit3 className="h-3 w-3 text-[#C6A66B]" />
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRequestReplace(concept)}
                              disabled={loadingMode !== null}
                              className="inline-flex items-center gap-1.5 border border-[#2C2A27] px-2.5 py-1.5 text-xs text-[#A09D96] hover:text-[#F3F0E9] hover:border-[#C6A66B] disabled:opacity-50 whitespace-nowrap"
                            >
                              <RefreshCw
                                className={`h-3 w-3 ${isRegenerating ? 'animate-spin' : ''}`}
                              />
                              {isRegenerating ? 'Replacing...' : 'Replace'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setRejectingId(concept.id)}
                              className="inline-flex items-center gap-1.5 border border-[#2C2A27] px-2.5 py-1.5 text-xs text-[#A09D96] hover:text-[#E07A7A] whitespace-nowrap"
                            >
                              <ThumbsDown className="h-3 w-3" />
                              Reject
                            </button>
                          </>
                        )}
                        {concept.rejected && (
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateConcepts(
                                concepts.map((c) =>
                                  c.id === concept.id
                                    ? {
                                        ...c,
                                        rejected: false,
                                        rejectionReason: undefined,
                                      }
                                    : c
                                )
                              )
                            }
                            className="border border-[#2C2A27] px-3 py-1.5 text-xs text-[#E4D4B5]"
                          >
                            Restore Concept
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(concept.id)}
                          aria-label={`Remove ${concept.conceptName}`}
                          className="inline-flex items-center gap-1 border border-[#2C2A27] px-2.5 py-1.5 text-xs text-[#A09D96] hover:text-[#E07A7A]"
                        >
                          <Trash2 className="h-3 w-3" />
                          Remove
                        </button>
                      </div>
                    </div>
                  )}
                </>
              )}
            </article>
          );
        })}
      </div>

      <WorkflowFooterNav
        backLabel="Back to Discover"
        onBack={onGoToBrandIntelligence}
        continueLabel={
          onProceedToEvaluation ? 'Continue to Evaluate' : undefined
        }
        onContinue={onProceedToEvaluation}
        continueDisabled={activeConceptsCount === 0}
        helperText={
          activeConceptsCount === 0
            ? 'Add or generate at least one concept to unlock evaluation.'
            : 'Human-Led, Collaborative, and AI-Led concepts follow the identical evaluation pipeline.'
        }
      />
    </div>
  );
}

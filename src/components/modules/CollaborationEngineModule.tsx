import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Edit3,
  GitBranch,
  History,
  Layers,
  MessageSquarePlus,
  Plus,
  RefreshCw,
  RotateCcw,
  Sparkles,
  ThumbsDown,
  Trash2,
  User,
  Users,
  X,
} from 'lucide-react';
import { inferConceptIdeationMode } from '../../core/conceptLifecycle';
import {
  filterExcludePartnersForConstraint,
  formatPartnerPreferenceSummary,
  getActivePreferredPartner,
  getEffectivePartnerMode,
} from '../../core/partnerPreference';
import { analyzePortfolioDiversity } from '../../core/refinementRules';
import {
  getConceptMethodologyAttribution,
  IDEATION_MODE_METADATA,
  TECHNIQUE_METADATA,
} from '../../core/rubric';
import {
  getConceptPrimaryBrand,
  partitionConceptsByActiveBrief,
  stampConceptContext,
  summarizeBriefDifferences,
} from '../../core/sessionContext';
import type {
  BrandIntelligenceProfile,
  BusinessBrief,
  CollaborationConcept,
  CollaborationType,
  ConceptEvaluation,
  ConceptVersion,
  CreativityTechniqueId,
  DiscoveryQuestion,
  GroundedSource,
  IdeationMode,
  PartnerPreferenceMode,
  RiskTier,
  UserEvidenceItem,
} from '../../core/types';
import {
  apiCollaborativeExpand,
  apiCollaborativeQuestions,
  apiGenerateCollaborations,
  ApiClientError,
  isSessionAbortError,
} from '../../services/apiClient';
import {
  condenseToBullet,
  condenseToShortSummary,
  deriveConceptKeyFindings,
} from '../../core/presentation';
import { AiLoadingPanel, ApiEstimateNotice, ErrorBanner } from '../ErrorBanner';
import { ConceptCardDetailsAccordion } from '../ConceptCardDetailsAccordion';
import { ExpandableFindingList } from '../ExpandableFinding';
import { BrandLogoPair } from '../PartnerBrandLogo';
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

interface CollaborationEngineModuleProps {
  sessionId: string;
  briefId: string;
  versionHistory?: Record<string, ConceptVersion[]>;
  brief: BusinessBrief;
  brandProfile: BrandIntelligenceProfile | null;
  selectedTechniques: CreativityTechniqueId[];
  techniqueRationale: string;
  suggestedPartner: string;
  concepts: CollaborationConcept[];
  evaluations: Record<string, ConceptEvaluation>;
  evaluatedIds: Set<string>;
  deletedConceptName?: string;
  onRestoreDeletedConcept?: () => void;
  onDismissDeletedConcept?: () => void;
  onUpdateTechniqueState: (
    techniques: CreativityTechniqueId[],
    rationale: string,
    suggestedPartner: string
  ) => void;
  onUpdatePartnerPreference: (
    preferredPartner: string,
    mode: PartnerPreferenceMode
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
  onLoadDemoSession?: () => void;
}

const SELECTABLE_TECHNIQUES: CreativityTechniqueId[] = [
  'adaptive-combined',
  'forced-association',
  'conceptual-blending',
  'analogical-thinking',
  'assumption-reversal',
];

const MODE_ORDER: IdeationMode[] = ['ai-led', 'human-led', 'collaborative'];

const TIER_GROUP_META: Record<RiskTier, { title: string; subtitle: string }> = {
  Safe: {
    title: 'Safe Tier · Near-Adjacency & Proven Fit',
    subtitle: 'Lower operational friction, clear channel synergy, and faster launch readiness.',
  },
  Balanced: {
    title: 'Balanced Tier · Distinctive Cross-Industry Synergy',
    subtitle: 'Original co-creation pairing complementary capabilities with manageable execution risk.',
  },
  Bold: {
    title: 'Bold Tier · Category-Redefining Exploration',
    subtitle: 'High-upside strategic stretch challenging category conventions and requiring pilot validation.',
  },
};

export function CollaborationEngineModule({
  sessionId,
  briefId,
  versionHistory = {},
  brief,
  brandProfile,
  selectedTechniques,
  techniqueRationale,
  suggestedPartner,
  concepts,
  evaluations,
  evaluatedIds,
  deletedConceptName,
  onRestoreDeletedConcept,
  onDismissDeletedConcept,
  onUpdateTechniqueState,
  onUpdatePartnerPreference,
  onUpdateConcepts,
  onManualEditConcept,
  onDeleteConcept,
  onSelectForEvaluation,
  onSelectForRefinement,
  onSelectForStudio,
  onGoToBrandIntelligence,
  onProceedToEvaluation,
  onLoadDemoSession,
}: CollaborationEngineModuleProps) {
  const sessionIdRef = useRef(sessionId);
  sessionIdRef.current = sessionId;

  const activePreferredPartner =
    getActivePreferredPartner(brief) || suggestedPartner.trim();
  const preferredPartnerDraft = brief.preferredPartnerUnknown
    ? suggestedPartner
    : brief.preferredPartner || suggestedPartner;
  const selectedPartnerMode: PartnerPreferenceMode =
    brief.preferredPartnerMode || 'preferred-only';
  const effectivePartnerMode = getEffectivePartnerMode(
    brief,
    undefined,
    activePreferredPartner
  );
  const partnerSummary = formatPartnerPreferenceSummary(
    brief,
    activePreferredPartner
  );

  const { activeBriefConcepts, historicalBriefConcepts } = useMemo(
    () => partitionConceptsByActiveBrief(concepts, brief, sessionId),
    [concepts, brief, sessionId]
  );
  const historicalActiveConcepts = useMemo(
    () => historicalBriefConcepts.filter((c) => !c.rejected),
    [historicalBriefConcepts]
  );

  const [activeMode, setActiveMode] = useState<IdeationMode>('ai-led');
  const [studioOpen, setStudioOpen] = useState<boolean>(
    () => activeBriefConcepts.filter((c) => !c.rejected).length === 0
  );
  const [showHistoricalSection, setShowHistoricalSection] = useState<boolean>(true);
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
  const [expandedConceptDetails, setExpandedConceptDetails] = useState<
    Record<string, boolean>
  >({});

  // Confirmation gates (never overwrite manual work without explicit consent)
  const [confirmPortfolioReplace, setConfirmPortfolioReplace] = useState(false);
  const [confirmReplaceId, setConfirmReplaceId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectionReason, setRejectionReason] = useState('');
  const [compareIds, setCompareIds] = useState<string[]>([]);

  const toggleCompareConcept = (conceptId: string) => {
    setCompareIds((prev) => {
      if (prev.includes(conceptId)) return prev.filter((id) => id !== conceptId);
      if (prev.length >= 3) return [...prev.slice(1), conceptId];
      return [...prev, conceptId];
    });
  };

  const comparedConcepts = useMemo(
    () =>
      compareIds
        .map((id) => concepts.find((c) => c.id === id && !c.rejected))
        .filter((c): c is CollaborationConcept => Boolean(c)),
    [compareIds, concepts]
  );

  // Human-Led Ideation Form State (synced cleanly from Brief unless edited)
  const [humanPartner, setHumanPartner] = useState(activePreferredPartner);
  const [humanPartnerTouched, setHumanPartnerTouched] = useState(false);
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
    if (!humanPartnerTouched) {
      setHumanPartner(activePreferredPartner);
    }
  }, [activePreferredPartner, humanPartnerTouched]);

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
  const [collabPartner, setCollabPartner] = useState(activePreferredPartner);
  const [collabPartnerTouched, setCollabPartnerTouched] = useState(false);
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

  useEffect(() => {
    if (!collabPartnerTouched) {
      setCollabPartner(activePreferredPartner);
    }
  }, [activePreferredPartner, collabPartnerTouched]);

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

  // Reset all session-scoped transient UI state whenever switching sessions
  useEffect(() => {
    setLoadingMode(null);
    setError(null);
    setPortfolioResearchInfo(null);
    setStagedProposal(null);
    setCollabQuestions([]);
    setCompareIds([]);
    setEditingId(null);
    setEditDraft(null);
    setConfirmPortfolioReplace(false);
    setConfirmReplaceId(null);
    setConfirmDeleteId(null);
    setRejectingId(null);
    setRejectionReason('');
    setHumanPartnerTouched(false);
    setHumanObjectiveTouched(false);
    setHumanAudienceTouched(false);
    setCollabPartnerTouched(false);
    setExpandedConceptDetails({});
    setTierFilter('All');
    setOriginFilter('all');
  }, [sessionId]);

  const uneditedAiConceptsExist = activeBriefConcepts.some(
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
    const requestSessionId = sessionId;
    const requestBriefId = briefId;
    const requestBriefSnapshot = { ...brief };
    setLoadingMode('portfolio');
    try {
      const existingPartners = filterExcludePartnersForConstraint(
        activeBriefConcepts.map((c) => c.partnerBrand),
        activePreferredPartner,
        effectivePartnerMode
      );
      const res = await apiGenerateCollaborations({
        brief: requestBriefSnapshot,
        brandProfile,
        techniques: selectedTechniques,
        suggestedPartner: activePreferredPartner || undefined,
        partnerPreferenceMode:
          effectivePartnerMode === 'autonomous'
            ? undefined
            : effectivePartnerMode,
        count: 6,
        excludePartners: existingPartners,
        groundedResearch: true,
        dedupKey: 'generate-portfolio',
        sessionId: requestSessionId,
        briefId: requestBriefId,
      });
      if (sessionIdRef.current !== requestSessionId) return;

      const stampedNewConcepts = res.concepts.map((c) =>
        stampConceptContext(c, {
          brief: requestBriefSnapshot,
          sessionId: requestSessionId,
          briefId: res.briefId || requestBriefId,
          forceOverwrite: true,
        })
      );

      // Preserve ALL historical-brief concepts separately + preserved active-brief work
      // Replace ONLY unedited, unevaluated AI-led concepts belonging to the CURRENT active brief
      const preservedActive = activeBriefConcepts.filter(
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
        activePreferredPartner
      );
      setPortfolioResearchInfo({
        sources: res.sources || [],
        researchFailed: res.researchFailed,
        disclosure: res.researchDisclosure,
      });
      onUpdateConcepts([
        ...preservedActive,
        ...stampedNewConcepts,
        ...historicalBriefConcepts,
      ]);
      setStudioOpen(false);
    } catch (err) {
      if (sessionIdRef.current !== requestSessionId || isSessionAbortError(err)) return;
      setError(err instanceof Error ? err : String(err));
    } finally {
      if (sessionIdRef.current === requestSessionId) {
        setLoadingMode(null);
      }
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
    const requestSessionId = sessionId;
    const requestBriefId = briefId;
    const requestBriefSnapshot = { ...brief };
    setLoadingMode(target.id);
    try {
      const excludePartners = filterExcludePartnersForConstraint(
        activeBriefConcepts.map((c) => c.partnerBrand),
        activePreferredPartner,
        effectivePartnerMode
      );
      const res = await apiGenerateCollaborations({
        brief: requestBriefSnapshot,
        brandProfile,
        techniques: selectedTechniques,
        suggestedPartner: activePreferredPartner || undefined,
        partnerPreferenceMode:
          effectivePartnerMode === 'autonomous'
            ? undefined
            : effectivePartnerMode,
        count: 1,
        regenerateTier: target.riskTier,
        excludePartners,
        groundedResearch: true,
        dedupKey: `regen-${target.id}`,
        sessionId: requestSessionId,
        briefId: requestBriefId,
      });
      if (sessionIdRef.current !== requestSessionId) return;
      const replacement = res.concepts[0]
        ? stampConceptContext(res.concepts[0], {
            brief: requestBriefSnapshot,
            sessionId: requestSessionId,
            briefId: res.briefId || requestBriefId,
            forceOverwrite: true,
          })
        : null;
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
      if (sessionIdRef.current !== requestSessionId || isSessionAbortError(err)) return;
      setError(err instanceof Error ? err : String(err));
    } finally {
      if (sessionIdRef.current === requestSessionId) {
        setLoadingMode(null);
      }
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

    return stampConceptContext(newConcept, {
      brief,
      sessionId,
      briefId,
      forceOverwrite: true,
    });
  };

  const resetHumanForm = () => {
    setHumanPartner(activePreferredPartner);
    setHumanPartnerTouched(false);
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
    const requestSessionId = sessionId;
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
        sessionId: requestSessionId,
        briefId,
      });
      if (sessionIdRef.current !== requestSessionId) return;
      setCollabQuestions(res.questions);
    } catch (err) {
      if (sessionIdRef.current !== requestSessionId || isSessionAbortError(err)) return;
      setError(err instanceof Error ? err : String(err));
    } finally {
      if (sessionIdRef.current === requestSessionId) {
        setLoadingMode(null);
      }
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
    const requestSessionId = sessionId;
    const requestBriefId = briefId;
    const requestBriefSnapshot = { ...brief };
    setLoadingMode('collab-expand');
    try {
      const res = await apiCollaborativeExpand({
        brief: requestBriefSnapshot,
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
        sessionId: requestSessionId,
        briefId: requestBriefId,
      });
      if (sessionIdRef.current !== requestSessionId) return;
      const stampedConcept = stampConceptContext(res.concept, {
        brief: requestBriefSnapshot,
        sessionId: requestSessionId,
        briefId: requestBriefId,
        forceOverwrite: true,
      });
      setStagedProposal({
        concept: stampedConcept,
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
      if (sessionIdRef.current !== requestSessionId || isSessionAbortError(err)) return;
      setError(err instanceof Error ? err : String(err));
    } finally {
      if (sessionIdRef.current === requestSessionId) {
        setLoadingMode(null);
      }
    }
  };

  const handleAcceptStagedProposal = (openEditorAfter: boolean) => {
    if (!stagedProposal) return;
    const accepted = stagedProposal.concept;
    onUpdateConcepts([accepted, ...concepts]);
    setStagedProposal(null);
    setCollabQuestions([]);
    setCollabPartner(activePreferredPartner);
    setCollabPartnerTouched(false);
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

  const filteredConcepts = (
    tierFilter === 'Rejected' ? concepts : activeBriefConcepts
  ).filter((c) => {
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

  const activeBriefNonRejectedCount = activeBriefConcepts.filter((c) => !c.rejected).length;
  const activeConceptsCount = concepts.filter((c) => !c.rejected).length;
  const rejectedCount = concepts.filter((c) => c.rejected).length;

  const diversitySummary = useMemo(
    () =>
      activeBriefNonRejectedCount >= 3
        ? analyzePortfolioDiversity(activeBriefConcepts, {
            lockedPreferredPartner:
              effectivePartnerMode === 'preferred-only'
                ? activePreferredPartner
                : undefined,
          })
        : null,
    [
      activeBriefConcepts,
      activeBriefNonRejectedCount,
      effectivePartnerMode,
      activePreferredPartner,
    ]
  );

  const briefChangeDiffs = useMemo(() => {
    if (historicalActiveConcepts.length === 0) return [];
    const referenceBrief = historicalActiveConcepts[0]?.briefSnapshot;
    return summarizeBriefDifferences(referenceBrief, brief);
  }, [historicalActiveConcepts, brief]);

  const nextActionHint =
    activeBriefNonRejectedCount === 0 && historicalActiveConcepts.length > 0
      ? 'Brief parameters updated. Click Generate New Portfolio to create concepts for your current brief, or inspect preserved earlier-brief concepts below.'
      : activeConceptsCount === 0
        ? 'Select AI-Led, Human-Led, or Collaborative mode below to add your first partnership concept.'
        : `${activeBriefNonRejectedCount} active brief concept${activeBriefNonRejectedCount === 1 ? '' : 's'} ready. Click Evaluate Concept on any card or Continue to Evaluate.`;

  const renderConceptCard = (
    concept: CollaborationConcept,
    options?: { isHistoricalBrief?: boolean }
  ) => {
    const isRegenerating = loadingMode === concept.id;
    const isEvaluated = evaluatedIds.has(concept.id);
    const currentEval = evaluations[concept.id];
    const needsReassessment = Boolean(currentEval?.needsReassessment);
    const mode = inferConceptIdeationMode(concept);
    const isEditing = editingId === concept.id && editDraft !== null;
    const conceptPrimaryBrand = getConceptPrimaryBrand(concept, brief.primaryBrand);
    const isHistorical = Boolean(options?.isHistoricalBrief);
    const originalBriefPartner = concept.briefSnapshot
      ? formatPartnerPreferenceSummary(concept.briefSnapshot).shortLabel
      : null;

    const originLabel =
      mode === 'human-led'
        ? 'Human-Led'
        : mode === 'collaborative'
          ? 'Collaborative'
          : 'AI-Led';

    const hasConflicts = Boolean(
      concept.briefAlignmentCheck &&
        !concept.briefAlignmentCheck.aligned &&
        concept.briefAlignmentCheck.conflicts.length > 0
    );

    return (
      <article
        key={concept.id}
        data-testid={isHistorical ? 'historical-concept-card' : 'active-concept-card'}
        className={`border bg-[var(--cf-surface)] p-5 flex flex-col justify-between space-y-4 ${
          isHistorical
            ? 'border-[var(--cf-border)]/80 opacity-95'
            : 'border-[var(--cf-border)]'
        }`}
      >
        {isEditing && editDraft ? (
          /* Inline Manual Edit View */
          <div className="space-y-3.5">
            <div className="flex items-center justify-between border-b border-[var(--cf-border)] pb-2.5">
              <div>
                <span className="text-[11px] uppercase tracking-wider text-[var(--cf-gold-text)] font-medium">
                  Manual Revision · Preserves v{concept.versionNumber}
                </span>
                <h3 className="font-serif text-xl text-[var(--cf-text)]">
                  Editing: {concept.conceptName}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setEditingId(null);
                  setEditDraft(null);
                }}
                className="text-xs text-[var(--cf-text-muted)] hover:text-[var(--cf-text)]"
              >
                Cancel
              </button>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 text-xs">
              <div className="space-y-1">
                <label className="text-[var(--cf-gold-soft-text)]">Concept Name *</label>
                <input
                  type="text"
                  value={editDraft.conceptName}
                  onChange={(e) =>
                    setEditDraft({ ...editDraft, conceptName: e.target.value })
                  }
                  className="w-full border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] px-3 py-1.5 text-[var(--cf-text)]"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[var(--cf-gold-soft-text)]">Partner Brand *</label>
                <input
                  type="text"
                  value={editDraft.partnerBrand}
                  onChange={(e) =>
                    setEditDraft({ ...editDraft, partnerBrand: e.target.value })
                  }
                  className="w-full border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] px-3 py-1.5 text-[var(--cf-text)]"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[var(--cf-gold-soft-text)]">Collaboration Type</label>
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
                  className="w-full border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] px-3 py-1.5 text-[var(--cf-text)]"
                >
                  <option value="product">Product</option>
                  <option value="service">Service</option>
                  <option value="experience">Experience</option>
                  <option value="campaign">Campaign</option>
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-[var(--cf-gold-soft-text)]">Risk Tier</label>
                <select
                  value={editDraft.riskTier}
                  onChange={(e) =>
                    setEditDraft({
                      ...editDraft,
                      riskTier: e.target.value as RiskTier,
                    })
                  }
                  className="w-full border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] px-3 py-1.5 text-[var(--cf-text)]"
                >
                  <option value="Safe">Safe</option>
                  <option value="Balanced">Balanced</option>
                  <option value="Bold">Bold</option>
                </select>
              </div>
            </div>

            <div className="space-y-1 text-xs">
              <label className="text-[var(--cf-gold-soft-text)]">Concept Description *</label>
              <AutoGrowTextarea
                minRows={1}
                value={editDraft.description}
                onChange={(e) =>
                  setEditDraft({ ...editDraft, description: e.target.value })
                }
                className="w-full border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] px-3 py-1.5 text-[var(--cf-text)]"
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2 text-xs">
              <div className="space-y-1">
                <label className="text-[var(--cf-gold-soft-text)]">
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
                  className="w-full border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] px-3 py-1.5 text-[var(--cf-text)]"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[var(--cf-gold-soft-text)]">Target Audience</label>
                <AutoGrowTextarea
                  minRows={1}
                  value={editDraft.targetAudience}
                  onChange={(e) =>
                    setEditDraft({
                      ...editDraft,
                      targetAudience: e.target.value,
                    })
                  }
                  className="w-full border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] px-3 py-1.5 text-[var(--cf-text)]"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[var(--cf-gold-soft-text)]">
                  {conceptPrimaryBrand} Contribution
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
                  className="w-full border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] px-3 py-1.5 text-[var(--cf-text)]"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[var(--cf-gold-soft-text)]">Partner Contribution</label>
                <input
                  type="text"
                  value={editDraft.partnerBrandContribution}
                  onChange={(e) =>
                    setEditDraft({
                      ...editDraft,
                      partnerBrandContribution: e.target.value,
                    })
                  }
                  className="w-full border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] px-3 py-1.5 text-[var(--cf-text)]"
                />
              </div>
            </div>

            <div className="space-y-1 text-xs">
              <label className="text-[var(--cf-gold-soft-text)]">
                Strategic Rationale &amp; Creative Connection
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
                className="w-full border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] px-3 py-1.5 text-[var(--cf-text)]"
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2 text-xs">
              <div className="space-y-1">
                <label className="text-[var(--cf-gold-soft-text)]">
                  Preliminary Risks &amp; Assumptions (1 per line)
                </label>
                <AutoGrowTextarea
                  minRows={1}
                  value={editDraft.risksText}
                  onChange={(e) =>
                    setEditDraft({ ...editDraft, risksText: e.target.value })
                  }
                  className="w-full border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] px-3 py-1.5 text-[var(--cf-text)]"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[var(--cf-gold-soft-text)]">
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
                  className="w-full border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] px-3 py-1.5 text-[var(--cf-text)]"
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
              <label className="text-[var(--cf-gold-text)] font-medium">
                Revision Note (Recorded in Version History)
              </label>
              <input
                type="text"
                value={editDraft.editSummary}
                onChange={(e) =>
                  setEditDraft({ ...editDraft, editSummary: e.target.value })
                }
                placeholder="Summarize what you changed and why..."
                className="w-full border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] px-3 py-1.5 text-[var(--cf-text)]"
              />
            </div>

            {isEvaluated && (
              <p className="text-[11px] text-[var(--cf-warn-text)] border border-[var(--cf-warn-border)] bg-[var(--cf-warn-bg)] px-3 py-2">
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
                className="border border-[var(--cf-border)] px-3 py-1.5 text-xs text-[var(--cf-text-muted)]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => handleSaveManualEdit(concept.id)}
                className="bg-[var(--cf-gold)] px-4 py-1.5 text-xs font-semibold text-[var(--cf-gold-on-bg)]"
              >
                Save Manual Revision (v{concept.versionNumber + 1})
              </button>
            </div>
          </div>
        ) : (
          /* Read View: Redesigned Summary-First Card (Levels 1 & 2 Upfront + 8 Separate Level 3 Sections) */
          <>
            <div className="space-y-3.5">
              {isHistorical && (
                <div className="border border-[var(--cf-warn-border)]/70 bg-[var(--cf-warn-bg)] px-3 py-1.5 text-[11px] text-[var(--cf-warn-text)] flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium">
                    Earlier Brief (Preserved)
                  </span>
                  <span className="font-mono text-[10px]">
                    {conceptPrimaryBrand}
                    {originalBriefPartner ? ` · ${originalBriefPartner}` : ''}
                  </span>
                </div>
              )}

              {/* Top Brand Pairing Row + Simplified Origin Label */}
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--cf-border)] pb-3">
                <BrandLogoPair
                  primaryBrand={conceptPrimaryBrand}
                  partnerBrand={concept.partnerBrand}
                  sources={concept.sources}
                  size="md"
                  showNames
                />
                <div className="text-right shrink-0">
                  <span
                    data-testid="concept-origin-label"
                    className="font-mono text-[11px] text-[var(--cf-gold-soft-text)]"
                  >
                    {originLabel}
                  </span>
                </div>
              </div>

              {/* Clean Unboxed Classification Line */}
              {(() => {
                const attr = getConceptMethodologyAttribution(concept);
                return (
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[var(--cf-text-muted)]">
                    <span className="font-semibold text-[var(--cf-gold-text)]">
                      {concept.riskTier}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="capitalize">{concept.collaborationType}</span>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1">
                      <span className="text-[var(--cf-text)]">
                        {attr.methodologyShortLabel}
                      </span>
                      <ContextualHint
                        label={`Creativity Methodology: ${attr.methodologyLabel}`}
                        detail={
                          attr.creativeMechanism
                            ? `Methodology: ${attr.methodologyLabel}. Creative Mechanism: ${attr.creativeMechanism}. ${attr.detailText}`
                            : attr.detailText
                        }
                      />
                    </span>
                    {attr.creativeMechanism && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-[11px] text-[var(--cf-text-secondary)]">
                          Mechanism: {attr.creativeMechanism}
                        </span>
                      </>
                    )}
                    {concept.branchedFromConceptId && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-[11px] font-medium text-[var(--cf-gold-text)]">
                          Pivot Branch (from v{concept.branchedFromVersion || 1})
                        </span>
                      </>
                    )}
                  </div>
                );
              })()}

              {/* Always-Visible Critical Warnings */}
              {needsReassessment && (
                <div className="border border-[var(--cf-warn-border)] bg-[var(--cf-warn-bg)] px-3.5 py-2 text-xs text-[var(--cf-warn-text)] flex items-center justify-between gap-3">
                  <span>
                    Reassessment Required: edited after last evaluation.
                  </span>
                  <button
                    type="button"
                    onClick={() => onSelectForEvaluation(concept.id)}
                    className="underline underline-offset-4 font-medium text-[var(--cf-gold-text)] shrink-0"
                  >
                    Re-Evaluate
                  </button>
                </div>
              )}

              {hasConflicts && concept.briefAlignmentCheck && (
                <div className="border border-[var(--cf-warn-border)] bg-[var(--cf-warn-bg)] px-3.5 py-2 text-xs space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-medium text-[var(--cf-warn-text)]">
                      <AlertTriangle className="h-3.5 w-3.5 text-[var(--cf-gold-text)] shrink-0" />
                      Brief Tension ({concept.briefAlignmentCheck.conflicts.length})
                    </span>
                    {concept.briefConflictsAcknowledged ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--cf-ok-text)]">
                        <CheckCircle2 className="h-3 w-3" />
                        Acknowledged
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateConcepts(
                            concepts.map((c) =>
                              c.id === concept.id
                                ? { ...c, briefConflictsAcknowledged: true }
                                : c
                            )
                          )
                        }
                        className="border border-[var(--cf-warn-border)] bg-[var(--cf-surface)] px-2 py-0.5 text-[11px] font-medium text-[var(--cf-warn-text)] hover:border-[var(--cf-gold)]"
                      >
                        Acknowledge
                      </button>
                    )}
                  </div>
                  <p className="text-[11px] text-[var(--cf-warn-text)]">
                    {concept.briefAlignmentCheck.conflicts
                      .map((conf) => `${conf.constraint}: ${condenseToBullet(conf.tension, 14)}`)
                      .join(' · ')}
                  </p>
                </div>
              )}

              {/* Level 1: Title + 1-2 Sentence Concept Summary */}
              <div className="space-y-1.5">
                <h3 className="font-serif text-xl sm:text-2xl font-medium text-[var(--cf-text)] leading-snug">
                  {concept.conceptName}
                </h3>
                <p className="text-xs sm:text-sm leading-relaxed text-[var(--cf-text-secondary)]">
                  {condenseToShortSummary(concept.description, 2, 220)}
                </p>
              </div>

              {/* Level 2: Up to 3 Individually Expandable Key Strategic Findings */}
              <ExpandableFindingList
                title="Key Strategic Findings"
                findings={deriveConceptKeyFindings(concept)}
                showExpandAllToggle={false}
              />

              {/* Level 3: Separate Expandable Supporting Analysis & Concept History Sections */}
              <ConceptCardDetailsAccordion
                primaryBrand={conceptPrimaryBrand}
                concept={concept}
                versionHistory={versionHistory[concept.id]}
                forceExpandedAll={Boolean(expandedConceptDetails[concept.id])}
              />

              {concept.rejected && concept.rejectionReason && (
                <div className="border border-[var(--cf-danger-border)] bg-[var(--cf-danger-bg)] p-3 text-xs text-[var(--cf-danger-text)]">
                  Rejection rationale: {concept.rejectionReason}
                </div>
              )}
            </div>

            {/* Confirmation & Action Bars */}
            {confirmReplaceId === concept.id ? (
              <div className="border-t border-[var(--cf-warn-border)] pt-4 space-y-2 text-xs">
                <p className="text-[var(--cf-warn-text)]">
                  This concept contains manual authorship, collaborative work, or an
                  existing evaluation. Replace it with a newly generated AI concept?
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => void executeRegenerateSingle(concept)}
                    className="bg-[var(--cf-gold)] px-3 py-1.5 font-semibold text-[var(--cf-gold-on-bg)]"
                  >
                    Confirm Replace
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmReplaceId(null)}
                    className="border border-[var(--cf-border)] px-3 py-1.5 text-[var(--cf-text-muted)]"
                  >
                    Keep Current Concept
                  </button>
                </div>
              </div>
            ) : confirmDeleteId === concept.id ? (
              <div className="border-t border-[var(--cf-danger-border)] pt-4 space-y-2 text-xs">
                <p className="text-[var(--cf-danger-text)]">
                  Remove &ldquo;{concept.conceptName}&rdquo; from this session portfolio? (You can undo immediately after removal.)
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onDeleteConcept(concept.id);
                      setConfirmDeleteId(null);
                    }}
                    className="bg-[var(--cf-danger-border)] px-3 py-1.5 text-white font-medium"
                  >
                    Confirm Remove
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(null)}
                    className="border border-[var(--cf-border)] px-3 py-1.5 text-[var(--cf-text-muted)]"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ) : rejectingId === concept.id ? (
              <div className="border-t border-[var(--cf-border)] pt-4 space-y-2">
                <label
                  htmlFor={`reject-reason-${concept.id}`}
                  className="block text-xs text-[var(--cf-gold-soft-text)]"
                >
                  Why are you rejecting this concept? (Saved to session log)
                </label>
                <input
                  id={`reject-reason-${concept.id}`}
                  type="text"
                  value={rejectionReason}
                  onChange={(e) => setRejectionReason(e.target.value)}
                  placeholder="e.g., Price tier mismatch, capability gap too wide..."
                  className="w-full border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] px-3 py-1.5 text-xs text-[var(--cf-text)]"
                />
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => handleConfirmReject(concept.id)}
                    className="bg-[var(--cf-danger-border)] px-3 py-1.5 text-xs text-white font-medium"
                  >
                    Confirm Reject
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setRejectingId(null);
                      setRejectionReason('');
                    }}
                    className="border border-[var(--cf-border)] px-3 py-1.5 text-xs text-[var(--cf-text-muted)]"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <div className="border-t border-[var(--cf-border)] pt-4 space-y-2.5">
                {/* One Clear Primary Action */}
                {!concept.rejected && (
                  <button
                    type="button"
                    onClick={() => onSelectForEvaluation(concept.id)}
                    className="w-full inline-flex items-center justify-center gap-1.5 bg-[var(--cf-gold)] px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-[var(--cf-gold-on-bg)] hover:bg-[var(--cf-gold-hover)] transition-colors whitespace-nowrap"
                  >
                    <BarChart3 className="h-3.5 w-3.5" />
                    {isEvaluated
                      ? needsReassessment
                        ? 'Reassess & Audit'
                        : 'View Evaluation'
                      : 'Evaluate Concept'}
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                )}

                {/* Compact Secondary Controls Preserving Full User Autonomy */}
                <div className="flex flex-wrap items-center gap-1.5">
                  {!concept.rejected && (
                    <>
                      <button
                        type="button"
                        onClick={() => toggleCompareConcept(concept.id)}
                        aria-pressed={compareIds.includes(concept.id)}
                        className={`inline-flex items-center gap-1 border px-2.5 py-1.5 text-xs transition-colors whitespace-nowrap ${
                          compareIds.includes(concept.id)
                            ? 'border-[var(--cf-gold)] bg-[var(--cf-gold-soft-bg)] text-[var(--cf-gold-text)] font-medium'
                            : 'border-[var(--cf-border)] text-[var(--cf-text-secondary)] hover:border-[var(--cf-gold)]'
                        }`}
                      >
                        <Check className="h-3 w-3" />
                        {compareIds.includes(concept.id) ? 'Comparing' : 'Compare'}
                      </button>
                      <button
                        type="button"
                        onClick={() => onSelectForRefinement(concept.id)}
                        className="inline-flex items-center gap-1 border border-[var(--cf-border)] px-2.5 py-1.5 text-xs text-[var(--cf-text-secondary)] hover:text-[var(--cf-text)] hover:border-[var(--cf-gold)] whitespace-nowrap"
                      >
                        <GitBranch className="h-3 w-3 text-[var(--cf-gold-text)]" />
                        Refine
                      </button>
                      <button
                        type="button"
                        onClick={() => onSelectForStudio(concept.id)}
                        className="inline-flex items-center gap-1 border border-[var(--cf-border)] px-2.5 py-1.5 text-xs text-[var(--cf-text-secondary)] hover:text-[var(--cf-text)] hover:border-[var(--cf-gold)] whitespace-nowrap"
                      >
                        <Layers className="h-3 w-3 text-[var(--cf-gold-text)]" />
                        Prototype
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditorForConcept(concept)}
                        className="inline-flex items-center gap-1 border border-[var(--cf-border)] px-2.5 py-1.5 text-xs text-[var(--cf-text-secondary)] hover:text-[var(--cf-text)] hover:border-[var(--cf-gold)] whitespace-nowrap"
                      >
                        <Edit3 className="h-3 w-3 text-[var(--cf-gold-text)]" />
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRequestReplace(concept)}
                        disabled={loadingMode !== null}
                        className="inline-flex items-center gap-1 border border-[var(--cf-border)] px-2.5 py-1.5 text-xs text-[var(--cf-text-muted)] hover:text-[var(--cf-text)] hover:border-[var(--cf-gold)] disabled:opacity-50 whitespace-nowrap"
                      >
                        <RefreshCw
                          className={`h-3 w-3 ${isRegenerating ? 'animate-spin' : ''}`}
                        />
                        {isRegenerating ? 'Replacing...' : 'Replace'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setRejectingId(concept.id)}
                        className="inline-flex items-center gap-1 border border-[var(--cf-border)] px-2.5 py-1.5 text-xs text-[var(--cf-text-muted)] hover:text-[var(--cf-danger-text)] whitespace-nowrap"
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
                      className="border border-[var(--cf-border)] px-3 py-1.5 text-xs text-[var(--cf-gold-soft-text)] hover:border-[var(--cf-gold)]"
                    >
                      Restore Concept
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(concept.id)}
                    aria-label={`Remove ${concept.conceptName}`}
                    className="inline-flex items-center gap-1 border border-[var(--cf-border)] px-2.5 py-1.5 text-xs text-[var(--cf-text-muted)] hover:text-[var(--cf-danger-text)]"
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
  };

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
              className="inline-flex items-center gap-2 border border-[var(--cf-gold)] bg-[var(--cf-surface)] px-3.5 py-2 text-xs font-medium text-[var(--cf-gold-soft-text)] hover:bg-[var(--cf-gold-soft-bg)] transition-colors whitespace-nowrap shrink-0"
            >
              {studioOpen ? (
                <>
                  <ChevronUp className="h-3.5 w-3.5 text-[var(--cf-gold-text)]" />
                  Hide Studio
                </>
              ) : (
                <>
                  <Plus className="h-3.5 w-3.5 text-[var(--cf-gold-text)]" />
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
          <span className="text-[var(--cf-text-muted)] whitespace-nowrap">
            {brandProfile
              ? brandProfile.confirmed
                ? 'Brand Profile Confirmed'
                : 'Brand Profile Draft'
              : 'No Brand Profile Yet'}
          </span>
        }
      />

      {/* Undo Concept Removal Banner */}
      {deletedConceptName && onRestoreDeletedConcept && (
        <div
          role="status"
          data-testid="undo-delete-banner"
          className="border border-[var(--cf-gold)] bg-[var(--cf-warn-bg)] px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
        >
          <span className="text-[var(--cf-warn-text)]">
            Removed <strong>&ldquo;{deletedConceptName}&rdquo;</strong> from the portfolio.
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onRestoreDeletedConcept}
              className="inline-flex items-center gap-1.5 bg-[var(--cf-gold)] px-3 py-1.5 font-semibold text-[var(--cf-gold-on-bg)] hover:bg-[var(--cf-gold-hover)]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Undo Removal
            </button>
            {onDismissDeletedConcept && (
              <button
                type="button"
                onClick={onDismissDeletedConcept}
                className="border border-[var(--cf-border)] bg-[var(--cf-surface)] px-2.5 py-1.5 text-[var(--cf-text-muted)] hover:text-[var(--cf-text)]"
              >
                Dismiss
              </button>
            )}
          </div>
        </div>
      )}

      {/* Persistent Preferred Partner & Mode Control Bar */}
      <section
        aria-label="Partner Preference Settings"
        data-testid="ideate-partner-preference-bar"
        className="border border-[var(--cf-border)] bg-[var(--cf-surface)] p-4 space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="text-xs uppercase tracking-[0.14em] text-[var(--cf-gold-text)] font-medium">
              Partner Preference
            </span>
            <ContextualHint
              label="Partner preference mode hint"
              detail="Synced with Brand Discovery. Choose Preferred Partner Only to generate 6 diverse concepts with your chosen brand, or Explore Alternatives to prioritize it alongside other candidates."
            />
          </div>
          <span
            data-testid="ideate-partner-status"
            className="text-[11px] font-mono text-[var(--cf-text-muted)]"
          >
            {partnerSummary.label}
          </span>
        </div>

        <div className="grid gap-3 lg:grid-cols-12 items-start">
          <div className="lg:col-span-5 space-y-1">
            <label
              htmlFor="ideate-preferred-partner"
              className="block text-[11px] font-medium text-[var(--cf-gold-soft-text)]"
            >
              Preferred Partner Brand (Synced with Discover)
            </label>
            <div className="flex items-center gap-2">
              <input
                id="ideate-preferred-partner"
                type="text"
                value={preferredPartnerDraft}
                onChange={(e) => {
                  onUpdatePartnerPreference(e.target.value, selectedPartnerMode);
                  if (!humanPartnerTouched) setHumanPartner(e.target.value.trim());
                  if (!collabPartnerTouched) setCollabPartner(e.target.value.trim());
                }}
                placeholder="Leave blank for autonomous cross-industry discovery"
                className="w-full border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] px-3 py-1.5 text-sm text-[var(--cf-text)] placeholder:text-[var(--cf-text-muted)]/60 focus:border-[var(--cf-gold)] focus:outline-none"
              />
              {activePreferredPartner && (
                <button
                  type="button"
                  onClick={() => {
                    onUpdatePartnerPreference('', 'preferred-only');
                    setHumanPartnerTouched(false);
                    setCollabPartnerTouched(false);
                  }}
                  className="border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] px-2.5 py-1.5 text-xs text-[var(--cf-text-muted)] hover:text-[var(--cf-text)] whitespace-nowrap"
                >
                  Clear
                </button>
              )}
            </div>
          </div>

          <div className="lg:col-span-7 space-y-1.5">
            {activePreferredPartner ? (
              <>
                <span className="block text-[11px] font-medium text-[var(--cf-gold-soft-text)]">
                  Ideation Partner Constraint
                </span>
                <div className="grid gap-2 sm:grid-cols-2">
                  {(
                    [
                      {
                        id: 'preferred-only',
                        title: 'Preferred Partner Only (Default)',
                        detail: `All 6 concepts pair ${brief.primaryBrand.trim() || 'your brand'} with ${activePreferredPartner} across varied formats and mechanisms.`,
                      },
                      {
                        id: 'explore-alternatives',
                        title: 'Explore Alternatives',
                        detail: `Prioritize ${activePreferredPartner} while allowing strategically relevant alternative partners.`,
                      },
                    ] as Array<{
                      id: PartnerPreferenceMode;
                      title: string;
                      detail: string;
                    }>
                  ).map((option) => {
                    const isSelected = selectedPartnerMode === option.id;
                    return (
                      <button
                        key={option.id}
                        type="button"
                        data-testid={`partner-mode-${option.id}`}
                        aria-pressed={isSelected}
                        onClick={() =>
                          onUpdatePartnerPreference(preferredPartnerDraft, option.id)
                        }
                        className={`border px-3 py-2 text-left transition-colors space-y-0.5 ${
                          isSelected
                            ? 'border-[var(--cf-gold)] bg-[var(--cf-gold-soft-bg)]'
                            : 'border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] hover:border-[var(--cf-gold)]/70'
                        }`}
                      >
                        <div className="text-xs font-medium text-[var(--cf-text)]">
                          {option.title}
                        </div>
                        <p className="text-[11px] leading-snug text-[var(--cf-text-muted)]">
                          {option.detail}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </>
            ) : (
              <div className="border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] px-3.5 py-2.5 text-xs text-[var(--cf-text-muted)] mt-4">
                <strong className="text-[var(--cf-text)] font-medium">
                  Autonomous Cross-Industry Discovery Active:
                </strong>{' '}
                No preferred partner is specified. AI will discover diverse partners across industries, or enter a brand on the left to constrain ideation.
              </div>
            )}
          </div>
        </div>
      </section>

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
                  ? 'border-[var(--cf-gold)] bg-[var(--cf-surface)]'
                  : 'border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] hover:border-[var(--cf-gold)]/70'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 text-xs uppercase tracking-[0.14em] text-[var(--cf-gold-text)] font-medium">
                  <Icon className="h-3.5 w-3.5" />
                  {meta.label}
                </span>
                {isActive && (
                  <span className="text-[11px] font-mono text-[var(--cf-gold-soft-text)]">
                    Active
                  </span>
                )}
              </div>
              <p className="text-xs leading-relaxed text-[var(--cf-text-muted)]">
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
          onLoadDemoSession={onLoadDemoSession}
        />
      )}

      {/* Creation Studio Panels (Collapsible once concepts exist) */}
      {studioOpen && activeMode === 'ai-led' && (
        <section className="border border-[var(--cf-border)] bg-[var(--cf-surface)] p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--cf-border)] pb-4">
            <div>
              <h2 className="font-serif text-2xl font-medium text-[var(--cf-text)]">
                AI-Led Automated Discovery &amp; Generation
              </h2>
              <p className="text-xs text-[var(--cf-text-muted)]">
                Synthesizes 2 Safe, 2 Balanced, and 2 Bold concepts using
                structured creativity methodologies, partner replacement checks, and web grounding.
              </p>
            </div>
            <div className="flex flex-col items-end gap-1.5">
              <button
                type="button"
                onClick={handleClickGeneratePortfolio}
                disabled={loadingMode !== null}
                className="inline-flex items-center gap-2 bg-[var(--cf-gold)] px-5 py-2.5 text-xs font-semibold uppercase tracking-wider text-[var(--cf-gold-on-bg)] hover:bg-[var(--cf-gold-hover)] disabled:opacity-50 transition-colors whitespace-nowrap"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Generate 6 Concepts
              </button>
              <ApiEstimateNotice action="ideate-portfolio" compact />
            </div>
          </div>

          {confirmPortfolioReplace && (
            <div className="border border-[var(--cf-warn-border)] bg-[var(--cf-warn-bg)] p-4 flex flex-wrap items-center justify-between gap-4 text-xs">
              <div className="space-y-1 text-[var(--cf-warn-text)]">
                <div className="font-medium flex items-center gap-1.5">
                  <AlertTriangle className="h-3.5 w-3.5 text-[var(--cf-gold-text)]" />
                  Confirm Replacing Unedited AI Concepts
                </div>
                <p className="text-[var(--cf-text-secondary)]">
                  Existing Human-Led, Collaborative, manually edited, evaluated,
                  and rejected concepts will be preserved. Unedited, unevaluated
                  AI-led concepts will be replaced by the new batch.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmPortfolioReplace(false)}
                  className="border border-[var(--cf-border)] bg-[var(--cf-surface)] px-3 py-1.5 text-[var(--cf-text-muted)] hover:text-[var(--cf-text)]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => void executeGeneratePortfolio()}
                  className="bg-[var(--cf-gold)] px-4 py-1.5 font-semibold text-[var(--cf-gold-on-bg)]"
                >
                  Confirm &amp; Generate 6
                </button>
              </div>
            </div>
          )}

          <div className="grid gap-6 lg:grid-cols-12">
            <div className="lg:col-span-8 space-y-3">
              <div className="flex items-center gap-1.5">
                <span className="text-xs uppercase tracking-wider text-[var(--cf-gold-text)] font-medium">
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
                          ? 'border-[var(--cf-gold)] bg-[var(--cf-gold-soft-bg)] text-[var(--cf-text)] font-medium'
                          : 'border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] text-[var(--cf-text-muted)] hover:text-[var(--cf-text)]'
                      }`}
                    >
                      {meta.label}
                    </button>
                  );
                })}
              </div>
              <p className="text-xs text-[var(--cf-text-muted)]">
                {selectedTechniques
                  .map((id) => TECHNIQUE_METADATA[id]?.description)
                  .join(' ')}
              </p>
            </div>

            <div className="lg:col-span-4 border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] p-3.5 space-y-2 text-xs">
              <div className="text-[11px] uppercase tracking-wider text-[var(--cf-gold-text)] font-medium">
                Active Generation Scope
              </div>
              {activePreferredPartner ? (
                <>
                  <p className="text-[var(--cf-text)] font-medium">
                    {brief.primaryBrand.trim() || 'Focal Brand'} × {activePreferredPartner}
                  </p>
                  <p className="text-[11px] leading-relaxed text-[var(--cf-text-muted)]">
                    {effectivePartnerMode === 'preferred-only'
                      ? `Mandatory constraint: every generated concept (2 Safe, 2 Balanced, 2 Bold) must use ${activePreferredPartner}. Compatibility concerns will be disclosed candidly rather than replacing the partner.`
                      : `Prioritizing ${activePreferredPartner} while permitting strategically relevant alternative partners across tiers.`}
                  </p>
                </>
              ) : (
                <p className="text-[11px] leading-relaxed text-[var(--cf-text-muted)]">
                  Open discovery: generating 2 Safe, 2 Balanced, and 2 Bold partnerships across distinct cross-industry brands. Enter a Preferred Partner above to lock or prioritize a specific brand.
                </p>
              )}
            </div>
          </div>

          {techniqueRationale && (
            <div className="border-t border-[var(--cf-border)] pt-4 text-xs text-[var(--cf-gold-soft-text)]">
              <span className="text-[var(--cf-gold-text)] font-medium mr-2">
                Selection Rationale:
              </span>
              {techniqueRationale}
            </div>
          )}
        </section>
      )}

      {/* MODE 2: HUMAN-LED IDEATION */}
      {studioOpen && activeMode === 'human-led' && (
        <section className="border border-[var(--cf-gold)]/60 bg-[var(--cf-surface)] p-5 space-y-4">
          <div className="border-b border-[var(--cf-border)] pb-3 space-y-0.5">
            <span className="text-[11px] uppercase tracking-wider text-[var(--cf-gold-text)] font-medium">
              Direct Strategist Authorship · Zero AI Generation Required
            </span>
            <h2 className="font-serif text-xl sm:text-2xl font-medium text-[var(--cf-text)]">
              Author Human-Led Concept
            </h2>
            <p className="text-xs text-[var(--cf-text-muted)]">
              Enter the core partnership below and proceed directly to grounded evaluation, Devil&rsquo;s Advocate critique, and prototyping.
            </p>
          </div>

          {humanAddedNotice && (
            <div className="border border-[var(--cf-gold)] bg-[var(--cf-surface-subtle)] px-4 py-2.5 text-xs text-[var(--cf-gold-soft-text)] flex items-center justify-between gap-2">
              <span>{humanAddedNotice}</span>
              <button
                type="button"
                onClick={() => setHumanAddedNotice(null)}
                className="text-[var(--cf-text-muted)] hover:text-[var(--cf-text)]"
              >
                Dismiss
              </button>
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-1">
              <label htmlFor="h-partner" className="block text-xs text-[var(--cf-gold-soft-text)]">
                Partner *
              </label>
              <input
                id="h-partner"
                type="text"
                value={humanPartner}
                onChange={(e) => {
                  setHumanPartner(e.target.value);
                  setHumanPartnerTouched(true);
                }}
                placeholder="e.g., Teenage Engineering"
                className="w-full border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] px-3 py-2 text-sm text-[var(--cf-text)] focus:border-[var(--cf-gold)] focus:outline-none"
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="h-name" className="block text-xs text-[var(--cf-gold-soft-text)]">
                Title *
              </label>
              <input
                id="h-name"
                type="text"
                value={humanName}
                onChange={(e) => setHumanName(e.target.value)}
                placeholder="e.g., Pocket Botanical Acoustic Ritual"
                className="w-full border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] px-3 py-2 text-sm text-[var(--cf-text)] focus:border-[var(--cf-gold)] focus:outline-none"
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="h-type" className="block text-xs text-[var(--cf-gold-soft-text)]">
                Format
              </label>
              <select
                id="h-type"
                value={humanType}
                onChange={(e) =>
                  setHumanType(e.target.value as Exclude<CollaborationType, 'open'>)
                }
                className="w-full border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] px-3 py-2 text-sm text-[var(--cf-text)]"
              >
                <option value="product">Product</option>
                <option value="service">Service</option>
                <option value="experience">Experience</option>
                <option value="campaign">Campaign</option>
              </select>
            </div>
            <div className="space-y-1">
              <label htmlFor="h-tier" className="block text-xs text-[var(--cf-gold-soft-text)]">
                Risk Tier
              </label>
              <select
                id="h-tier"
                value={humanTier}
                onChange={(e) => setHumanTier(e.target.value as RiskTier)}
                className="w-full border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] px-3 py-2 text-sm text-[var(--cf-text)]"
              >
                <option value="Safe">Safe</option>
                <option value="Balanced">Balanced</option>
                <option value="Bold">Bold</option>
              </select>
            </div>
          </div>

          <div className="space-y-1">
            <label htmlFor="h-desc" className="block text-xs text-[var(--cf-gold-soft-text)]">
              Concept Summary *
            </label>
            <AutoGrowTextarea
              id="h-desc"
              minRows={1}
              value={humanDesc}
              onChange={(e) => setHumanDesc(e.target.value)}
              placeholder="Explain what the partnership offers consumers, how it works operationally, and its core distinction..."
              className="w-full border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] px-3 py-2 text-sm text-[var(--cf-text)] focus:border-[var(--cf-gold)] focus:outline-none"
            />
          </div>

          <ExpandablePanel
            title="Strategic Details, Brand Contributions & User Evidence"
            subtitle="Objectives and audience inherit automatically from your Discover brief unless customized."
            rightSummary={
              <span className="text-[11px] font-mono text-[var(--cf-text-muted)]">
                {humanEvidence.length} evidence item{humanEvidence.length === 1 ? '' : 's'}
              </span>
            }
          >
            <div className="space-y-3.5">
              <div className="grid gap-3 md:grid-cols-2">
                <div className="space-y-1">
                  <label htmlFor="h-obj" className="block text-xs text-[var(--cf-gold-soft-text)]">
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
                    className="w-full border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] px-3 py-2 text-sm text-[var(--cf-text)] focus:border-[var(--cf-gold)] focus:outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="h-audience" className="block text-xs text-[var(--cf-gold-soft-text)]">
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
                    className="w-full border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] px-3 py-2 text-sm text-[var(--cf-text)] focus:border-[var(--cf-gold)] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid gap-3 md:grid-cols-2">
                <div className="space-y-1">
                  <label htmlFor="h-rationale" className="block text-xs text-[var(--cf-gold-soft-text)]">
                    Strategic Rationale
                  </label>
                  <AutoGrowTextarea
                    id="h-rationale"
                    minRows={1}
                    value={humanRationale}
                    onChange={(e) => setHumanRationale(e.target.value)}
                    placeholder="Why do these two brands belong together right now?"
                    className="w-full border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] px-3 py-2 text-sm text-[var(--cf-text)] focus:border-[var(--cf-gold)] focus:outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="h-consumer" className="block text-xs text-[var(--cf-gold-soft-text)]">
                    Consumer Problem / Opportunity
                  </label>
                  <AutoGrowTextarea
                    id="h-consumer"
                    minRows={1}
                    value={humanConsumerOpp}
                    onChange={(e) => setHumanConsumerOpp(e.target.value)}
                    placeholder="Unmet consumer tension addressed or reciprocal partnership upside..."
                    className="w-full border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] px-3 py-2 text-sm text-[var(--cf-text)] focus:border-[var(--cf-gold)] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label htmlFor="h-p1" className="block text-xs text-[var(--cf-gold-soft-text)]">
                    {brief.primaryBrand || 'Primary Brand'} Contribution
                  </label>
                  <input
                    id="h-p1"
                    type="text"
                    value={humanPrimaryContrib}
                    onChange={(e) => setHumanPrimaryContrib(e.target.value)}
                    placeholder="Core assets, design language, distribution..."
                    className="w-full border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] px-3 py-2 text-sm text-[var(--cf-text)] focus:border-[var(--cf-gold)] focus:outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="h-p2" className="block text-xs text-[var(--cf-gold-soft-text)]">
                    Partner Contribution
                  </label>
                  <input
                    id="h-p2"
                    type="text"
                    value={humanPartnerContrib}
                    onChange={(e) => setHumanPartnerContrib(e.target.value)}
                    placeholder="Hardware, operational capability, audience..."
                    className="w-full border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] px-3 py-2 text-sm text-[var(--cf-text)] focus:border-[var(--cf-gold)] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid gap-3 md:grid-cols-2">
                <div className="space-y-1">
                  <label htmlFor="h-val" className="block text-xs text-[var(--cf-gold-soft-text)]">
                    Expected Commercial Value
                  </label>
                  <input
                    id="h-val"
                    type="text"
                    value={humanStrategicVal}
                    onChange={(e) => setHumanStrategicVal(e.target.value)}
                    placeholder="e.g., High-margin limited edition driving urban footfall"
                    className="w-full border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] px-3 py-2 text-sm text-[var(--cf-text)] focus:border-[var(--cf-gold)] focus:outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="h-extra" className="block text-xs text-[var(--cf-gold-soft-text)]">
                    Additional Notes
                  </label>
                  <input
                    id="h-extra"
                    type="text"
                    value={humanAdditionalInfo}
                    onChange={(e) => setHumanAdditionalInfo(e.target.value)}
                    placeholder="Channel constraints, pilot timing, internal stakeholders..."
                    className="w-full border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] px-3 py-2 text-sm text-[var(--cf-text)] focus:border-[var(--cf-gold)] focus:outline-none"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label htmlFor="h-risks" className="block text-xs text-[var(--cf-gold-soft-text)]">
                  Preliminary Risks &amp; Assumptions (one per line)
                </label>
                <AutoGrowTextarea
                  id="h-risks"
                  minRows={1}
                  value={humanRisksText}
                  onChange={(e) => setHumanRisksText(e.target.value)}
                  placeholder="Margin compression under retail wholesale split"
                  className="w-full border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] px-3 py-2 text-sm text-[var(--cf-text)] focus:border-[var(--cf-gold)] focus:outline-none"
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
              className="inline-flex items-center gap-2 border border-[var(--cf-gold)] bg-[var(--cf-surface-subtle)] px-5 py-2.5 text-xs font-medium text-[var(--cf-gold-soft-text)] hover:bg-[var(--cf-gold-soft-bg)] whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5 text-[var(--cf-gold-text)]" />
              Add Concept &amp; Add Another
            </button>
            <button
              type="button"
              onClick={() => handleSubmitHumanConcept(true)}
              className="inline-flex items-center gap-2 bg-[var(--cf-gold)] px-5 py-2.5 text-xs font-semibold uppercase tracking-wider text-[var(--cf-gold-on-bg)] hover:bg-[var(--cf-gold-hover)] whitespace-nowrap"
            >
              <BarChart3 className="h-3.5 w-3.5" />
              Add Concept &amp; Go to Evaluation
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </section>
      )}

      {/* MODE 3: COLLABORATIVE IDEATION */}
      {studioOpen && activeMode === 'collaborative' && (
        <section className="border border-[var(--cf-gold)]/60 bg-[var(--cf-surface)] p-5 space-y-4">
          <div className="border-b border-[var(--cf-border)] pb-3 space-y-0.5">
            <span className="text-[11px] uppercase tracking-wider text-[var(--cf-gold-text)] font-medium">
              Human Creative Seed + AI Inquiry &amp; Expansion
            </span>
            <h2 className="font-serif text-xl sm:text-2xl font-medium text-[var(--cf-text)]">
              Collaborative Concept Co-Creation
            </h2>
            <p className="text-xs text-[var(--cf-text-muted)]">
              Share a partial direction or preferred partner. AI asks targeted
              follow-up questions and expands your seed while preserving your
              original intent, so you can accept or reject proposals without losing
              your draft.
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-1">
              <label htmlFor="c-partner" className="block text-xs text-[var(--cf-gold-soft-text)]">
                Partner (Optional)
              </label>
              <input
                id="c-partner"
                type="text"
                value={collabPartner}
                onChange={(e) => {
                  setCollabPartner(e.target.value);
                  setCollabPartnerTouched(true);
                }}
                placeholder="e.g., Leica, Muji, or leave blank"
                className="w-full border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] px-3 py-2 text-sm text-[var(--cf-text)]"
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="c-name" className="block text-xs text-[var(--cf-gold-soft-text)]">
                Working Title (Optional)
              </label>
              <input
                id="c-name"
                type="text"
                value={collabName}
                onChange={(e) => setCollabName(e.target.value)}
                placeholder="e.g., Sensory Field Atelier"
                className="w-full border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] px-3 py-2 text-sm text-[var(--cf-text)]"
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="c-type" className="block text-xs text-[var(--cf-gold-soft-text)]">
                Format
              </label>
              <select
                id="c-type"
                value={collabType}
                onChange={(e) =>
                  setCollabType(e.target.value as Exclude<CollaborationType, 'open'>)
                }
                className="w-full border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] px-3 py-2 text-sm text-[var(--cf-text)]"
              >
                <option value="product">Product</option>
                <option value="service">Service</option>
                <option value="experience">Experience</option>
                <option value="campaign">Campaign</option>
              </select>
            </div>
            <div className="space-y-1">
              <label htmlFor="c-tier" className="block text-xs text-[var(--cf-gold-soft-text)]">
                Risk Tier
              </label>
              <select
                id="c-tier"
                value={collabTier}
                onChange={(e) => setCollabTier(e.target.value as RiskTier)}
                className="w-full border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] px-3 py-2 text-sm text-[var(--cf-text)]"
              >
                <option value="Safe">Safe</option>
                <option value="Balanced">Balanced</option>
                <option value="Bold">Bold</option>
              </select>
            </div>
          </div>

          <div className="space-y-1">
            <label htmlFor="c-dir" className="block text-xs text-[var(--cf-gold-soft-text)]">
              Initial Concept Spark *
            </label>
            <AutoGrowTextarea
              id="c-dir"
              minRows={1}
              value={collabDirection}
              onChange={(e) => setCollabDirection(e.target.value)}
              placeholder="Describe the core spark, mechanism, consumer ritual, or creative hypothesis you want AI to expand and stress-test..."
              className="w-full border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] px-3 py-2 text-sm text-[var(--cf-text)] focus:border-[var(--cf-gold)] focus:outline-none"
            />
          </div>

          <ExpandablePanel
            title="Optional Audience, Guardrails & Seed Evidence"
            rightSummary={
              <span className="text-[11px] font-mono text-[var(--cf-text-muted)]">
                {collabEvidence.length} evidence item{collabEvidence.length === 1 ? '' : 's'}
              </span>
            }
          >
            <div className="space-y-4">
              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-1.5">
                  <label htmlFor="c-audience" className="block text-xs text-[var(--cf-gold-soft-text)]">
                    Target Audience Direction
                  </label>
                  <input
                    id="c-audience"
                    type="text"
                    value={collabTargetAudience}
                    onChange={(e) => setCollabTargetAudience(e.target.value)}
                    placeholder="e.g., Design-conscious urban travelers"
                    className="w-full border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] px-3 py-2 text-sm text-[var(--cf-text)]"
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="c-notes" className="block text-xs text-[var(--cf-gold-soft-text)]">
                    Guardrails or Non-Negotiables to Preserve
                  </label>
                  <input
                    id="c-notes"
                    type="text"
                    value={collabAdditionalNotes}
                    onChange={(e) => setCollabAdditionalNotes(e.target.value)}
                    placeholder="e.g., Avoid plastic packaging; keep retail pricing under $180"
                    className="w-full border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] px-3 py-2 text-sm text-[var(--cf-text)]"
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

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <ApiEstimateNotice action="collab-questions" compact />
              <span className="text-[var(--cf-border)] hidden sm:inline">·</span>
              <ApiEstimateNotice action="collab-expand" compact />
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={handleAskCollabQuestions}
                disabled={loadingMode !== null}
                className="inline-flex items-center gap-2 border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] px-4 py-2.5 text-xs text-[var(--cf-gold-soft-text)] hover:border-[var(--cf-gold)] disabled:opacity-50 whitespace-nowrap"
              >
                <MessageSquarePlus className="h-3.5 w-3.5 text-[var(--cf-gold-text)]" />
                Ask Strategic Follow-Up Questions
              </button>
              <button
                type="button"
                onClick={handleExpandCollabConcept}
                disabled={loadingMode !== null}
                className="inline-flex items-center gap-2 bg-[var(--cf-gold)] px-5 py-2.5 text-xs font-semibold uppercase tracking-wider text-[var(--cf-gold-on-bg)] hover:bg-[var(--cf-gold-hover)] disabled:opacity-50 whitespace-nowrap"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Expand &amp; Challenge with AI
              </button>
            </div>
          </div>

          {/* Follow-Up Questions Drawer */}
          {collabQuestions.length > 0 && (
            <div className="border-t border-[var(--cf-border)] pt-5 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-serif text-xl text-[var(--cf-text)]">
                  Targeted Strategic Follow-Up Questions ({collabQuestions.length})
                </h3>
                <button
                  type="button"
                  onClick={() => setCollabQuestions([])}
                  className="text-xs text-[var(--cf-text-muted)] hover:text-[var(--cf-text)]"
                >
                  Clear Questions
                </button>
              </div>
              <div className="grid gap-4 md:grid-cols-2">
                {collabQuestions.map((q, idx) => (
                  <div
                    key={q.id}
                    className="border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] p-4 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <span className="text-xs font-medium text-[var(--cf-text)]">
                        {idx + 1}. {q.question}
                      </span>
                      <label className="inline-flex items-center gap-1.5 text-[11px] text-[var(--cf-text-muted)] shrink-0 cursor-pointer">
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
                          className="accent-[var(--cf-gold)]"
                        />
                        Unknown
                      </label>
                    </div>
                    <p className="text-[11px] text-[var(--cf-text-muted)]">{q.rationale}</p>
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
                      className="w-full border border-[var(--cf-border)] bg-[var(--cf-surface)] px-3 py-1.5 text-xs text-[var(--cf-text)] disabled:opacity-50"
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Staged AI Co-Creation Proposal */}
          {stagedProposal && (
            <div className="border border-[var(--cf-gold)] bg-[var(--cf-surface-subtle)] p-6 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--cf-border)] pb-4">
                <div>
                  <span className="text-xs uppercase tracking-wider text-[var(--cf-gold-text)] font-medium">
                    Staged AI Co-Creation Proposal · Pending Your Approval
                  </span>
                  <h3 className="font-serif text-2xl font-medium text-[var(--cf-text)] mt-0.5">
                    {stagedProposal.concept.conceptName} ({brief.primaryBrand || 'Focal Brand'} ×{' '}
                    {stagedProposal.concept.partnerBrand})
                  </h3>
                </div>
                <span className="text-xs font-mono text-[var(--cf-gold-soft-text)]">
                  {stagedProposal.concept.riskTier} Tier ·{' '}
                  {stagedProposal.concept.collaborationType}
                </span>
              </div>

              <div className="grid gap-4 md:grid-cols-2 text-xs">
                <div className="border border-[var(--cf-border)] bg-[var(--cf-surface)] p-4 space-y-1.5">
                  <div className="text-[var(--cf-gold-text)] font-medium">
                    How Your Original Creative Intent Was Preserved
                  </div>
                  <p className="text-[var(--cf-text)] leading-relaxed">
                    {stagedProposal.creativeIntentPreservationNote}
                  </p>
                  {stagedProposal.concept.creativeIntentOriginal && (
                    <p className="text-[var(--cf-text-muted)] pt-1 border-t border-[var(--cf-border)]">
                      Your Seed: &ldquo;{stagedProposal.concept.creativeIntentOriginal}&rdquo;
                    </p>
                  )}
                </div>
                <div className="border border-[var(--cf-danger-border)] bg-[var(--cf-danger-bg)] p-4 space-y-1.5">
                  <div className="text-[var(--cf-danger-text)] font-medium">
                    Strategic Challenges &amp; Blind Spots Raised by AI
                  </div>
                  <ul className="space-y-1 text-[var(--cf-text)]">
                    {stagedProposal.challenges.map((ch, i) => (
                      <li key={i}>· {ch}</li>
                    ))}
                  </ul>
                </div>
              </div>

              <p className="text-sm leading-relaxed text-[var(--cf-text)]">
                {stagedProposal.concept.description}
              </p>

              <div className="grid gap-4 sm:grid-cols-2 text-xs border-t border-[var(--cf-border)] pt-4">
                <div>
                  <span className="text-[var(--cf-gold-text)] font-medium block mb-1">
                    {getConceptPrimaryBrand(stagedProposal.concept, brief.primaryBrand)} Contribution
                  </span>
                  <p className="text-[var(--cf-text-secondary)]">
                    {stagedProposal.concept.primaryBrandContribution}
                  </p>
                </div>
                <div>
                  <span className="text-[var(--cf-gold-text)] font-medium block mb-1">
                    {stagedProposal.concept.partnerBrand} Contribution
                  </span>
                  <p className="text-[var(--cf-text-secondary)]">
                    {stagedProposal.concept.partnerBrandContribution}
                  </p>
                </div>
              </div>

              {stagedProposal.researchDisclosure && (
                <div className="border border-[var(--cf-warn-border)] bg-[var(--cf-warn-bg)] px-3.5 py-2 text-xs text-[var(--cf-warn-text)]">
                  {stagedProposal.researchDisclosure}
                </div>
              )}

              {stagedProposal.concept.sources.length > 0 && (
                <div className="border-t border-[var(--cf-border)] pt-3 space-y-1.5 text-xs">
                  <span className="text-[var(--cf-gold-text)] font-medium block">
                    Retrieved Grounding Sources ({stagedProposal.concept.sources.length})
                  </span>
                  <InlineSourceLinks sources={stagedProposal.concept.sources} />
                </div>
              )}

              <div className="flex flex-wrap items-center justify-end gap-3 border-t border-[var(--cf-border)] pt-4">
                <button
                  type="button"
                  onClick={handleRejectStagedProposal}
                  className="inline-flex items-center gap-1.5 border border-[var(--cf-danger-border)] bg-[var(--cf-danger-bg)] px-4 py-2 text-xs font-medium text-[var(--cf-danger-text)]"
                >
                  <X className="h-3.5 w-3.5" />
                  Reject AI Suggestion (Keep My Draft)
                </button>
                <button
                  type="button"
                  onClick={() => handleAcceptStagedProposal(true)}
                  className="inline-flex items-center gap-1.5 border border-[var(--cf-gold)] px-4 py-2 text-xs text-[var(--cf-gold-soft-text)] hover:bg-[var(--cf-gold-soft-bg)]"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  Accept &amp; Edit Manually
                </button>
                <button
                  type="button"
                  onClick={() => handleAcceptStagedProposal(false)}
                  className="inline-flex items-center gap-1.5 bg-[var(--cf-gold)] px-5 py-2 text-xs font-semibold text-[var(--cf-gold-on-bg)] hover:bg-[var(--cf-gold-hover)]"
                >
                  <Check className="h-3.5 w-3.5" />
                  Accept &amp; Add to Portfolio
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
            'Running Partner Replacement Checks and brief conflict audits',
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
        <div className="border border-[var(--cf-warn-border)] bg-[var(--cf-warn-bg)] px-4 py-2.5 text-xs text-[var(--cf-warn-text)]">
          {portfolioResearchInfo.disclosure}
        </div>
      )}

      {portfolioResearchInfo && portfolioResearchInfo.sources.length > 0 && (
        <ExpandablePanel
          title={`Ideation Web Grounding Sources (${portfolioResearchInfo.sources.length})`}
          subtitle="Live Google Search sources consulted during precedent and partner discovery."
        >
          <SourceCardList sources={portfolioResearchInfo.sources} compact />
        </ExpandablePanel>
      )}

      {/* Brief / Preferred Partner Change Separation Banner */}
      {historicalActiveConcepts.length > 0 &&
        activeBriefConcepts.length === 0 &&
        loadingMode !== 'portfolio' && (
        <section
          aria-label="Brief updated notice"
          data-testid="brief-changed-banner"
          className="border border-[var(--cf-gold)] bg-[var(--cf-warn-bg)] p-4 flex flex-wrap items-center justify-between gap-4 text-xs"
        >
          <div className="space-y-1 min-w-0 flex-1">
            <div className="flex items-center gap-2 font-semibold text-[var(--cf-text)]">
              <History className="h-4 w-4 text-[var(--cf-gold-text)] shrink-0" />
              <span>
                Brief Updated ({historicalActiveConcepts.length} Earlier-Brief Concept
                {historicalActiveConcepts.length === 1 ? '' : 's'} Preserved Separately)
              </span>
            </div>
            <p className="text-[var(--cf-warn-text)] leading-relaxed">
              Changes detected: {briefChangeDiffs.join(' · ')}. Earlier concepts remain
              preserved below under their original brief so incompatible results are never
              mixed into your active portfolio.
            </p>
          </div>
          <button
            type="button"
            data-testid="generate-new-portfolio-btn"
            disabled={loadingMode !== null}
            onClick={() => void executeGeneratePortfolio()}
            className="inline-flex items-center gap-2 bg-[var(--cf-gold)] px-4 py-2 text-xs font-semibold uppercase tracking-wider text-[var(--cf-gold-on-bg)] hover:bg-[var(--cf-gold-hover)] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Generate New Portfolio
          </button>
        </section>
      )}

      {/* Portfolio Diversity Strip + Filters */}
      {concepts.length > 0 && (
        <div className="space-y-3 pt-2">
          {diversitySummary && (
            <div className="border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] px-4 py-2.5 text-xs space-y-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-medium text-[var(--cf-gold-text)]">
                  Portfolio Diversity Snapshot
                </span>
                <span className="font-mono text-[11px] text-[var(--cf-text-muted)]">
                  {diversitySummary.uniquePartnersCount} unique partners ·{' '}
                  {diversitySummary.uniqueFormatsCount} formats ·{' '}
                  {diversitySummary.uniqueMechanismsCount || '-'} creative mechanisms
                </span>
              </div>
              {(diversitySummary.duplicatePartners.length > 0 ||
                diversitySummary.formatConcentrationWarning ||
                diversitySummary.mechanismOverlapWarning) && (
                <div className="text-[11px] text-[var(--cf-warn-text)] space-y-0.5">
                  {diversitySummary.duplicatePartners.length > 0 && (
                    <div>
                      · Repeated partner detected: {diversitySummary.duplicatePartners.join(', ')}
                    </div>
                  )}
                  {diversitySummary.formatConcentrationWarning && (
                    <div>· {diversitySummary.formatConcentrationWarning}</div>
                  )}
                  {diversitySummary.mechanismOverlapWarning && (
                    <div>· {diversitySummary.mechanismOverlapWarning}</div>
                  )}
                </div>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--cf-border)] pb-4">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex flex-wrap items-center gap-1 bg-[var(--cf-surface)] p-1 border border-[var(--cf-border)]">
                {(['All', 'Safe', 'Balanced', 'Bold', 'Rejected'] as const).map(
                  (tab) => (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => setTierFilter(tab)}
                      className={`px-3 py-1.5 text-xs transition-colors whitespace-nowrap ${
                        tierFilter === tab
                          ? 'bg-[var(--cf-gold)] text-[var(--cf-gold-on-bg)] font-semibold'
                          : 'text-[var(--cf-text-muted)] hover:text-[var(--cf-text)]'
                      }`}
                    >
                      {tab === 'Rejected'
                        ? `Rejected (${rejectedCount})`
                        : tab === 'All'
                          ? `Active Brief (${activeBriefNonRejectedCount})`
                          : tab}
                    </button>
                  )
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1 bg-[var(--cf-surface)] p-1 border border-[var(--cf-border)]">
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
                        ? 'border border-[var(--cf-gold)] bg-[var(--cf-gold-soft-bg)] text-[var(--cf-text)] font-medium'
                        : 'text-[var(--cf-text-muted)] hover:text-[var(--cf-text)]'
                    }`}
                  >
                    {org.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-3">
              {filteredConcepts.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    const allOpen = filteredConcepts.every(
                      (c) => expandedConceptDetails[c.id]
                    );
                    const next: Record<string, boolean> = {
                      ...expandedConceptDetails,
                    };
                    filteredConcepts.forEach((c) => {
                      next[c.id] = !allOpen;
                    });
                    setExpandedConceptDetails(next);
                  }}
                  className="text-xs text-[var(--cf-gold-text)] hover:underline underline-offset-4 whitespace-nowrap"
                >
                  {filteredConcepts.every((c) => expandedConceptDetails[c.id])
                    ? 'Collapse All Details'
                    : 'Expand All Details'}
                </button>
              )}
              {!studioOpen && (
                <button
                  type="button"
                  onClick={() => setStudioOpen(true)}
                  className="inline-flex items-center gap-1.5 text-xs text-[var(--cf-gold-text)] hover:underline underline-offset-4 whitespace-nowrap"
                >
                  <ChevronDown className="h-3.5 w-3.5" />
                  Open Creation Studio
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Empty State */}
      {concepts.length === 0 && loadingMode !== 'portfolio' && (
        <div className="border border-[var(--cf-border)] bg-[var(--cf-surface)] p-10 text-center space-y-4">
          <h2 className="font-serif text-2xl font-medium text-[var(--cf-text)]">
            Portfolio Ready for {brief.primaryBrand || 'Your Brand'}
          </h2>
          <p className="mx-auto max-w-xl text-sm text-[var(--cf-text-muted)]">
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
              className="inline-flex items-center gap-2 border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] px-5 py-2.5 text-xs text-[var(--cf-gold-soft-text)] hover:border-[var(--cf-gold)]"
            >
              <User className="h-3.5 w-3.5 text-[var(--cf-gold-text)]" />
              Author Human-Led Concept
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveMode('collaborative');
                setStudioOpen(true);
              }}
              className="inline-flex items-center gap-2 border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] px-5 py-2.5 text-xs text-[var(--cf-gold-soft-text)] hover:border-[var(--cf-gold)]"
            >
              <Users className="h-3.5 w-3.5 text-[var(--cf-gold-text)]" />
              Start Collaborative Seed
            </button>
            <button
              type="button"
              onClick={handleClickGeneratePortfolio}
              className="inline-flex items-center gap-2 bg-[var(--cf-gold)] px-5 py-2.5 text-xs font-semibold uppercase tracking-wider text-[var(--cf-gold-on-bg)] hover:bg-[var(--cf-gold-hover)]"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Generate AI-Led Portfolio
            </button>
          </div>
        </div>
      )}

      {/* Side-by-Side Collaboration Comparison Panel */}
      {comparedConcepts.length >= 2 && (
        <section
          aria-label="Collaboration comparison"
          className="border border-[var(--cf-gold)]/70 bg-[var(--cf-surface)] p-4 sm:p-5 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--cf-border)] pb-3">
            <div>
              <h2 className="font-serif text-xl font-medium text-[var(--cf-text)]">
                Side-by-Side Collaboration Comparison ({comparedConcepts.length})
              </h2>
              <p className="text-xs text-[var(--cf-text-muted)]">
                Comparing partner distinctiveness, strategic value, and brief alignment across selected concepts.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setCompareIds([])}
              className="border border-[var(--cf-border)] px-3 py-1.5 text-xs text-[var(--cf-text-secondary)] hover:border-[var(--cf-gold)] whitespace-nowrap"
            >
              Clear Comparison
            </button>
          </div>

          <div
            className={`grid gap-4 ${
              comparedConcepts.length === 2 ? 'md:grid-cols-2' : 'md:grid-cols-3'
            }`}
          >
            {comparedConcepts.map((c) => {
              const conflicts = c.briefAlignmentCheck?.conflicts?.length || 0;
              return (
                <div
                  key={c.id}
                  className="border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] p-4 flex flex-col justify-between space-y-3 text-xs"
                >
                  <div className="space-y-2.5">
                    <BrandLogoPair
                      primaryBrand={getConceptPrimaryBrand(c, brief.primaryBrand)}
                      partnerBrand={c.partnerBrand}
                      sources={c.sources}
                      size="sm"
                      showNames
                    />
                    <div>
                      <div className="font-serif text-base font-medium text-[var(--cf-text)]">
                        {c.conceptName}
                      </div>
                      <div className="text-[11px] text-[var(--cf-text-muted)] mt-0.5">
                        {c.riskTier} · <span className="capitalize">{c.collaborationType}</span> ·{' '}
                        {getConceptMethodologyAttribution(c).methodologyShortLabel}
                        {c.creativeMechanismTag ? ` · Mechanism: ${c.creativeMechanismTag}` : ''}
                      </div>
                    </div>
                    <p className="text-[var(--cf-text-secondary)] leading-relaxed">
                      {condenseToShortSummary(c.description, 1, 150)}
                    </p>
                    <ul className="space-y-1.5 border-t border-[var(--cf-border)] pt-2 text-[var(--cf-text-secondary)]">
                      <li>
                        <strong className="font-medium text-[var(--cf-text)]">Value:</strong>{' '}
                        {condenseToBullet(c.potentialStrategicValue, 14)}
                      </li>
                      {c.partnerReplacementCheck && (
                        <li>
                          <strong className="font-medium text-[var(--cf-text)]">Partner Check:</strong>{' '}
                          {condenseToBullet(c.partnerReplacementCheck.assessmentSummary, 14)}
                        </li>
                      )}
                      <li>
                        <strong className="font-medium text-[var(--cf-text)]">Brief Fit:</strong>{' '}
                        {conflicts > 0 ? (
                          <span className="text-[var(--cf-warn-text)]">
                            {conflicts} tension{conflicts === 1 ? '' : 's'} flagged
                          </span>
                        ) : (
                          <span className="text-[var(--cf-ok-text)]">Aligned</span>
                        )}
                      </li>
                    </ul>
                  </div>

                  <button
                    type="button"
                    onClick={() => onSelectForEvaluation(c.id)}
                    className="w-full bg-[var(--cf-gold)] px-3 py-2 text-xs font-semibold text-[var(--cf-gold-on-bg)] hover:bg-[var(--cf-gold-hover)]"
                  >
                    Evaluate Concept
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Active Brief Empty Prompt when only Earlier-Brief concepts exist */}
      {tierFilter !== 'Rejected' &&
        activeBriefNonRejectedCount === 0 &&
        historicalActiveConcepts.length > 0 &&
        loadingMode !== 'portfolio' && (
          <div
            data-testid="active-brief-empty-prompt"
            className="border border-[var(--cf-border)] bg-[var(--cf-surface)] p-7 text-center space-y-3"
          >
            <h2 className="font-serif text-xl font-medium text-[var(--cf-text)]">
              No Concepts Generated Yet for Current Brief ({brief.primaryBrand || 'Focal Brand'}
              {activePreferredPartner ? ` × ${activePreferredPartner}` : ''})
            </h2>
            <p className="mx-auto max-w-xl text-xs text-[var(--cf-text-muted)]">
              Your {historicalActiveConcepts.length} earlier-brief concept
              {historicalActiveConcepts.length === 1 ? '' : 's'} remain preserved
              separately below. Generate a fresh portfolio to match your updated brief
              requirements.
            </p>
            <div className="flex justify-center">
              <button
                type="button"
                onClick={() => void executeGeneratePortfolio()}
                className="inline-flex items-center gap-2 bg-[var(--cf-gold)] px-5 py-2.5 text-xs font-semibold uppercase tracking-wider text-[var(--cf-gold-on-bg)] hover:bg-[var(--cf-gold-hover)]"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Generate New Portfolio
              </button>
            </div>
          </div>
        )}

      {/* Active Brief Concept Cards: Grouped by Safe / Balanced / Bold when viewing Active ('All') */}
      {tierFilter === 'All' && filteredConcepts.length > 0 ? (
        <div data-testid="active-portfolio-section" className="space-y-8">
          {(['Safe', 'Balanced', 'Bold'] as RiskTier[]).map((tier) => {
            const tierConcepts = filteredConcepts.filter((c) => c.riskTier === tier);
            if (tierConcepts.length === 0) return null;
            const meta = TIER_GROUP_META[tier];
            return (
              <section key={tier} aria-label={`${tier} tier concepts`} className="space-y-3">
                <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[var(--cf-border)] pb-2">
                  <div>
                    <h2 className="font-serif text-xl font-medium text-[var(--cf-text)]">
                      {meta.title}
                    </h2>
                    <p className="text-xs text-[var(--cf-text-muted)]">{meta.subtitle}</p>
                  </div>
                  <span className="font-mono text-xs text-[var(--cf-gold-text)]">
                    {tierConcepts.length} concept{tierConcepts.length === 1 ? '' : 's'}
                  </span>
                </div>
                <div className="grid gap-5 lg:grid-cols-2">
                  {tierConcepts.map((concept) => renderConceptCard(concept))}
                </div>
              </section>
            );
          })}
        </div>
      ) : (
        filteredConcepts.length > 0 && (
          <div data-testid="active-portfolio-section" className="grid gap-5 lg:grid-cols-2">
            {filteredConcepts.map((concept) => renderConceptCard(concept))}
          </div>
        )
      )}

      {/* Separated Earlier-Brief Concepts (Preserved under Original Brief) */}
      {tierFilter !== 'Rejected' && historicalActiveConcepts.length > 0 && (
        <section
          aria-label="Earlier brief concepts"
          data-testid="historical-concepts-section"
          className="border-t-2 border-[var(--cf-border)] pt-6 space-y-4"
        >
          <button
            type="button"
            onClick={() => setShowHistoricalSection((v) => !v)}
            aria-expanded={showHistoricalSection}
            className="w-full flex flex-wrap items-center justify-between gap-2 border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] px-4 py-3 text-left hover:border-[var(--cf-gold)] transition-colors"
          >
            <div className="space-y-0.5">
              <div className="flex items-center gap-2 text-sm font-medium text-[var(--cf-text)]">
                <History className="h-4 w-4 text-[var(--cf-gold-text)] shrink-0" />
                <span>
                  Earlier Brief Concepts (Preserved · {historicalActiveConcepts.length})
                </span>
              </div>
              <p className="text-xs text-[var(--cf-text-muted)]">
                Generated under earlier brief or partner settings. Retained for reference
                and comparison without mixing into the active brief portfolio.
              </p>
            </div>
            <span className="inline-flex items-center gap-1 text-xs text-[var(--cf-gold-text)] shrink-0">
              {showHistoricalSection ? 'Hide' : 'Show'}
              {showHistoricalSection ? (
                <ChevronUp className="h-4 w-4" />
              ) : (
                <ChevronDown className="h-4 w-4" />
              )}
            </span>
          </button>

          {showHistoricalSection && (
            <div className="grid gap-5 lg:grid-cols-2">
              {historicalActiveConcepts.map((concept) =>
                renderConceptCard(concept, { isHistoricalBrief: true })
              )}
            </div>
          )}
        </section>
      )}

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

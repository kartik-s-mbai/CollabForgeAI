import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  HelpCircle,
  PencilLine,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type {
  BrandIntelligenceProfile,
  BusinessBrief,
  BusinessSize,
  CollaborationType,
  DiscoveryQuestion,
  PartnerPreferenceMode,
  RiskTolerance,
  StrategicContradiction,
  UserEvidenceItem,
} from '../../core/types';
import {
  apiBrandResearch,
  apiDiscoveryQuestions,
  ApiClientError,
  isSessionAbortError,
} from '../../services/apiClient';
import {
  BUSINESS_SIZE_OPTIONS,
  formatBusinessResourceTags,
} from '../../core/businessProfile';
import { summarizeDiscoveryQuestionStatus } from '../../core/discoveryStatus';
import { deriveBrandProfileFindings } from '../../core/presentation';
import { isMaterialPrimaryBrandChange } from '../../core/sessionContext';
import { AiLoadingPanel, ApiEstimateNotice, ErrorBanner } from '../ErrorBanner';
import { ExpandableFindingList } from '../ExpandableFinding';
import { PartnerBrandLogo } from '../PartnerBrandLogo';
import { InlineSourceLinks, SourceCardList } from '../SourcePresentation';
import { UserEvidenceManager } from '../UserEvidenceManager';
import {
  AutoGrowTextarea,
  ContextualHint,
  ExpandablePanel,
  WorkflowFooterNav,
  WorkflowStageHeader,
} from '../WorkflowChrome';

interface BrandIntelligenceModuleProps {
  sessionId: string;
  briefId: string;
  hasExistingContext: boolean;
  committedPrimaryBrand?: string;
  onConfirmPrimaryBrandChange: (nextBrand: string) => void;
  brief: BusinessBrief;
  discoveryQuestions: DiscoveryQuestion[];
  brandProfile: BrandIntelligenceProfile | null;
  onUpdateBrief: (brief: BusinessBrief) => void;
  onUpdateQuestions: (questions: DiscoveryQuestion[]) => void;
  onUpdateProfile: (profile: BrandIntelligenceProfile | null) => void;
  onProceedToIdeation: () => void;
  onGoHome?: () => void;
  onLoadSampleBrief: () => void;
  onLoadDemoSession?: () => void;
}

type ProfileTab = 'tensions' | 'capabilities' | 'evidence';

export function BrandIntelligenceModule({
  sessionId,
  briefId,
  hasExistingContext,
  committedPrimaryBrand,
  onConfirmPrimaryBrandChange,
  brief,
  discoveryQuestions,
  brandProfile,
  onUpdateBrief,
  onUpdateQuestions,
  onUpdateProfile,
  onProceedToIdeation,
  onGoHome,
  onLoadSampleBrief,
  onLoadDemoSession,
}: BrandIntelligenceModuleProps) {
  const [profileTab, setProfileTab] = useState<ProfileTab>('tensions');
  const [loadingStage, setLoadingStage] = useState<'questions' | 'research' | null>(null);
  const [error, setError] = useState<ApiClientError | Error | string | null>(null);
  const [editingProfile, setEditingProfile] = useState(false);
  const [confirmOverwriteResearch, setConfirmOverwriteResearch] = useState(false);
  const [primaryBrandInput, setPrimaryBrandInput] = useState(brief.primaryBrand);
  const sessionIdRef = useRef(sessionId);
  sessionIdRef.current = sessionId;

  useEffect(() => {
    setPrimaryBrandInput(brief.primaryBrand);
  }, [sessionId, brief.primaryBrand]);

  useEffect(() => {
    setLoadingStage(null);
    setError(null);
    setEditingProfile(false);
    setConfirmOverwriteResearch(false);
  }, [sessionId]);

  const activeCommittedBrand = (committedPrimaryBrand || brief.primaryBrand).trim();
  const pendingBrandChange =
    hasExistingContext &&
    isMaterialPrimaryBrandChange(activeCommittedBrand, primaryBrandInput);

  const setField = <K extends keyof BusinessBrief>(key: K, value: BusinessBrief[K]) => {
    onUpdateBrief({ ...brief, [key]: value });
  };

  const handlePrimaryBrandChange = (nextValue: string) => {
    setPrimaryBrandInput(nextValue);
    if (
      hasExistingContext &&
      isMaterialPrimaryBrandChange(activeCommittedBrand, nextValue)
    ) {
      // Do NOT overwrite brief.primaryBrand in place while existing strategic context belongs to another brand
      return;
    }
    if (!hasExistingContext) {
      setField('primaryBrand', nextValue);
    }
  };

  const applyManualProfileUpdate = (patch: Partial<BrandIntelligenceProfile>) => {
    if (!brandProfile) return;
    onUpdateProfile({
      ...brandProfile,
      ...patch,
      primaryBrand: brandProfile.primaryBrand || brief.primaryBrand.trim() || undefined,
      sessionId: brandProfile.sessionId || sessionId,
      briefId: brandProfile.briefId || briefId,
      confirmed: false,
      hasManualEdits: true,
      origin:
        brandProfile.origin === 'ai-researched'
          ? 'hybrid'
          : brandProfile.origin || 'human-authored',
    });
  };

  const handleCreateManualProfile = () => {
    const seededCapabilities = brief.availableResources
      ? brief.availableResources
          .split(/[;\n,]+/)
          .map((item) => item.trim())
          .filter(Boolean)
      : [];
    const seededIdentity = brief.manualBusinessOverview?.trim()
      ? brief.manualBusinessOverview.trim()
      : brief.brandValuesAndConstraints
        ? `${brief.primaryBrand || 'Focal Brand'}: ${brief.brandValuesAndConstraints}`
        : `Manual strategic profile for ${brief.primaryBrand || 'Focal Brand'}.`;

    const manualProfile: BrandIntelligenceProfile = {
      primaryBrand: brief.primaryBrand.trim() || undefined,
      sessionId,
      briefId,
      confirmed: false,
      origin: 'human-authored',
      hasManualEdits: true,
      generatedAt: new Date().toISOString(),
      modelUsed: 'Human Strategist (Manual)',
      brandIdentity: seededIdentity,
      productsAndServices: [],
      organizationalCapabilities: seededCapabilities,
      targetConsumers: brief.targetAudienceUnknown
        ? 'Marked Unknown'
        : brief.targetAudience || '',
      competitors: [],
      previousCollaborations: [],
      marketTrends: [],
      strategicOpportunities: brief.businessObjective ? [brief.businessObjective] : [],
      strategicContradictions: [],
      claims: [],
      assumptions: [],
      uncertainties: brief.operationalConstraints?.trim()
        ? [`Operational constraints noted: ${brief.operationalConstraints.trim()}`]
        : [],
      sources: [],
      userEvidence: brandProfile?.userEvidence || [],
    };
    onUpdateProfile(manualProfile);
    setProfileTab('capabilities');
    setEditingProfile(true);
    setError(null);
  };

  const handleGenerateFollowUps = async () => {
    setError(null);
    if (pendingBrandChange) {
      setError(
        `Confirm the primary brand change to "${primaryBrandInput.trim()}" (or keep "${activeCommittedBrand}") before running discovery questions.`
      );
      return;
    }
    if (!brief.primaryBrand.trim() || !brief.businessObjective.trim()) {
      setError('Enter both a Brand and a Business Goal before generating questions.');
      return;
    }
    const requestSessionId = sessionId;
    setLoadingStage('questions');
    try {
      const res = await apiDiscoveryQuestions(brief, {
        sessionId: requestSessionId,
        briefId,
      });
      if (sessionIdRef.current !== requestSessionId) return;
      onUpdateQuestions(res.questions);
    } catch (err) {
      if (sessionIdRef.current !== requestSessionId || isSessionAbortError(err)) return;
      setError(err instanceof Error ? err : String(err));
    } finally {
      if (sessionIdRef.current === requestSessionId) {
        setLoadingStage(null);
      }
    }
  };

  const executeGroundedResearch = async () => {
    setError(null);
    if (pendingBrandChange) {
      setError(
        `Confirm the primary brand change to "${primaryBrandInput.trim()}" (or keep "${activeCommittedBrand}") before running brand research.`
      );
      return;
    }
    if (!brief.primaryBrand.trim() || !brief.businessObjective.trim()) {
      setError('Brand and Business Goal are required to run brand research.');
      return;
    }
    const requestSessionId = sessionId;
    setConfirmOverwriteResearch(false);
    setLoadingStage('research');
    try {
      const preservedUserEvidence = brandProfile?.userEvidence || [];
      const res = await apiBrandResearch(brief, discoveryQuestions, {
        sessionId: requestSessionId,
        briefId,
      });
      if (sessionIdRef.current !== requestSessionId) return;
      onUpdateProfile({
        ...res.profile,
        primaryBrand: res.profile.primaryBrand || brief.primaryBrand.trim(),
        sessionId: requestSessionId,
        briefId,
        origin: 'ai-researched',
        hasManualEdits: false,
        userEvidence: preservedUserEvidence,
      });
      setProfileTab('tensions');
      setEditingProfile(false);
    } catch (err) {
      if (sessionIdRef.current !== requestSessionId || isSessionAbortError(err)) return;
      setError(err instanceof Error ? err : String(err));
    } finally {
      if (sessionIdRef.current === requestSessionId) {
        setLoadingStage(null);
      }
    }
  };

  const handleRunGroundedResearch = () => {
    if (
      brandProfile &&
      (brandProfile.hasManualEdits || brandProfile.origin === 'human-authored')
    ) {
      setConfirmOverwriteResearch(true);
      return;
    }
    void executeGroundedResearch();
  };

  const handleConfirmProfile = () => {
    if (!brandProfile) return;
    onUpdateProfile({ ...brandProfile, confirmed: true });
    onProceedToIdeation();
  };

  const hasCoreInputs = Boolean(brief.primaryBrand.trim() && brief.businessObjective.trim());
  const questionStatus = summarizeDiscoveryQuestionStatus(discoveryQuestions);
  const researchedBrands = [
    brief.primaryBrand,
    !brief.preferredPartnerUnknown && brief.preferredPartner
      ? brief.preferredPartner
      : '',
  ].filter(Boolean);

  const resourceTags = formatBusinessResourceTags(brief);
  const parametersSummaryParts: string[] = [
    ...resourceTags.slice(0, 2),
    `${brief.riskTolerance} risk`,
    brief.collaborationType === 'open' ? 'open format' : brief.collaborationType,
    brief.budgetRange.trim() ? brief.budgetRange.trim() : 'budget open',
  ];
  if (brief.timeRequirements?.trim()) {
    parametersSummaryParts.push(brief.timeRequirements.trim());
  }
  if (brief.brandValuesAndConstraints.trim()) {
    parametersSummaryParts.push('guardrails set');
  }

  return (
    <div className="space-y-5">
      <WorkflowStageHeader
        stageLabel="Stage 01 · Discover"
        title="Brand Discovery"
        description="Set the brand mandate, surface clarifying questions inline, and ground a strategic profile before moving into Ideate."
        nextActionHint={
          !hasCoreInputs
            ? 'Enter Brand and Business Goal, or load the Aesop sample brief.'
            : !brandProfile
              ? 'Run grounded research to build your profile, ask follow-up questions, or skip directly to Ideate.'
              : !brandProfile.confirmed
                ? 'Review key insights and confirm your profile to continue to Ideate.'
                : 'Profile confirmed. Ready for partnership ideation.'
        }
        rightControls={
          <>
            <button
              type="button"
              onClick={onLoadSampleBrief}
              className="border border-[var(--cf-border)] bg-[var(--cf-surface)] px-3.5 py-2 text-xs text-[var(--cf-gold-soft-text)] hover:border-[var(--cf-gold)] transition-colors whitespace-nowrap"
            >
              Load Aesop Sample
            </button>
            <button
              type="button"
              onClick={onProceedToIdeation}
              className="inline-flex items-center gap-1.5 border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] px-3.5 py-2 text-xs text-[var(--cf-text-muted)] hover:text-[var(--cf-text)] hover:border-[var(--cf-gold)] transition-colors whitespace-nowrap"
            >
              Skip to Ideate
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </>
        }
      />

      {error && (
        <ErrorBanner
          error={error}
          onRetry={handleRunGroundedResearch}
          onDismiss={() => setError(null)}
          onLoadDemoSession={onLoadDemoSession}
        />
      )}

      {/* CONSOLIDATED BRIEF: Essential Mandate + Expandable Parameters & Guardrails */}
      <section
        aria-label="Strategic brief"
        className="border border-[var(--cf-border)] bg-[var(--cf-surface)] p-5 sm:p-6 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-serif text-2xl font-medium text-[var(--cf-text)]">
            Brief &amp; Strategic Mandate
          </h2>
          <span className="text-[11px] text-[var(--cf-text-muted)]">
            Mark any field Unknown to keep gaps explicit rather than guessed.
          </span>
        </div>

        {/* Row 1: Essential Brand + Partner */}
        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-1.5">
            <label
              htmlFor="primary-brand"
              className="block text-xs font-medium text-[var(--cf-gold-soft-text)]"
            >
              Brand *
            </label>
            <input
              id="primary-brand"
              type="text"
              value={primaryBrandInput}
              onChange={(e) => handlePrimaryBrandChange(e.target.value)}
              placeholder="e.g., Aesop, Patagonia, Leica"
              className="w-full border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] px-3.5 py-2 text-sm text-[var(--cf-text)] placeholder:text-[var(--cf-text-muted)]/60 focus:border-[var(--cf-gold)] focus:outline-none"
            />
            {pendingBrandChange && (
              <div
                data-testid="brand-change-confirmation"
                role="alert"
                className="border border-[var(--cf-gold)] bg-[var(--cf-warn-bg)] p-3 space-y-2.5 text-xs"
              >
                <div className="flex items-start gap-2 text-[var(--cf-warn-text)]">
                  <AlertTriangle className="h-4 w-4 text-[var(--cf-gold-text)] shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <p className="font-semibold text-[var(--cf-text)]">
                      Primary brand change detected ({activeCommittedBrand} {'->'}{' '}
                      {primaryBrandInput.trim()})
                    </p>
                    <p className="leading-relaxed">
                      Existing {activeCommittedBrand} brand research, collaboration
                      concepts, evaluations, and prototypes are no longer applicable to{' '}
                      {primaryBrandInput.trim()}. Confirming will preserve{' '}
                      {activeCommittedBrand} in Session History and initialize a fresh
                      isolated session for {primaryBrandInput.trim()}.
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    data-testid="confirm-brand-change-btn"
                    onClick={() => onConfirmPrimaryBrandChange(primaryBrandInput.trim())}
                    className="bg-[var(--cf-gold)] px-3.5 py-1.5 text-[11px] font-semibold text-[var(--cf-gold-on-bg)] hover:bg-[var(--cf-gold-hover)] transition-colors"
                  >
                    Preserve {activeCommittedBrand} &amp; Start Fresh{' '}
                    {primaryBrandInput.trim()} Session
                  </button>
                  <button
                    type="button"
                    data-testid="cancel-brand-change-btn"
                    onClick={() => setPrimaryBrandInput(activeCommittedBrand)}
                    className="border border-[var(--cf-border)] bg-[var(--cf-surface)] px-3 py-1.5 text-[11px] text-[var(--cf-text-secondary)] hover:text-[var(--cf-text)]"
                  >
                    Keep {activeCommittedBrand} Session
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <label
                  htmlFor="preferred-partner"
                  className="block text-xs font-medium text-[var(--cf-gold-soft-text)]"
                >
                  Preferred Partner (optional)
                </label>
                <ContextualHint
                  label="Partner preference hint"
                  detail="Leave blank for open cross-industry discovery, or name a specific brand you already have in mind."
                />
              </div>
              <label className="inline-flex items-center gap-1.5 text-[11px] text-[var(--cf-text-muted)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={brief.preferredPartnerUnknown}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    onUpdateBrief({
                      ...brief,
                      preferredPartnerUnknown: checked,
                      preferredPartner: checked ? '' : brief.preferredPartner,
                    });
                  }}
                  className="accent-[var(--cf-gold)]"
                />
                Open / Unknown
              </label>
            </div>
            <input
              id="preferred-partner"
              type="text"
              disabled={brief.preferredPartnerUnknown}
              value={brief.preferredPartnerUnknown ? '' : brief.preferredPartner}
              onChange={(e) => {
                const nextPartner = e.target.value;
                onUpdateBrief({
                  ...brief,
                  preferredPartner: nextPartner,
                  preferredPartnerUnknown: false,
                  preferredPartnerMode:
                    brief.preferredPartnerMode || 'preferred-only',
                });
              }}
              placeholder="Leave blank for open discovery"
              className="w-full border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] px-3.5 py-2 text-sm text-[var(--cf-text)] placeholder:text-[var(--cf-text-muted)]/60 disabled:opacity-45 focus:border-[var(--cf-gold)] focus:outline-none"
            />
            {!brief.preferredPartnerUnknown && brief.preferredPartner.trim() && (
              <div
                data-testid="discover-partner-mode"
                className="border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] p-2.5 space-y-2"
              >
                <div className="flex flex-wrap items-center gap-2">
                  {(
                    [
                      {
                        id: 'preferred-only',
                        label: 'Preferred Partner Only (Default)',
                      },
                      {
                        id: 'explore-alternatives',
                        label: 'Explore Alternatives',
                      },
                    ] as Array<{ id: PartnerPreferenceMode; label: string }>
                  ).map((opt) => {
                    const currentMode: PartnerPreferenceMode =
                      brief.preferredPartnerMode || 'preferred-only';
                    const active = currentMode === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setField('preferredPartnerMode', opt.id)}
                        className={`border px-2.5 py-1 text-[11px] transition-colors ${
                          active
                            ? 'border-[var(--cf-gold)] bg-[var(--cf-gold-soft-bg)] text-[var(--cf-text)] font-medium'
                            : 'border-[var(--cf-border)] bg-[var(--cf-surface)] text-[var(--cf-text-muted)] hover:text-[var(--cf-text)]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
                <p className="text-[11px] leading-relaxed text-[var(--cf-text-muted)]">
                  {(brief.preferredPartnerMode || 'preferred-only') ===
                  'preferred-only'
                    ? `All 6 generated concepts in Ideate will pair ${brief.primaryBrand.trim() || 'your brand'} with ${brief.preferredPartner.trim()}, diversifying formats and mechanisms.`
                    : `Ideate will prioritize ${brief.preferredPartner.trim()} while also surfacing strategically relevant alternative partners.`}
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Row 2: Auto-growing Business Goal */}
        <div className="space-y-1.5">
          <label
            htmlFor="business-objective"
            className="block text-xs font-medium text-[var(--cf-gold-soft-text)]"
          >
            Business Goal *
          </label>
          <AutoGrowTextarea
            id="business-objective"
            minRows={1}
            value={brief.businessObjective}
            onChange={(e) => setField('businessObjective', e.target.value)}
            placeholder="What strategic outcome should this partnership drive?"
            className="w-full border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] px-3.5 py-2 text-sm leading-relaxed text-[var(--cf-text)] placeholder:text-[var(--cf-text-muted)]/60 focus:border-[var(--cf-gold)] focus:outline-none"
          />
        </div>

        {/* Row 3: Compact Auto-growing Target Audience + Target Market */}
        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="target-audience"
                className="block text-xs font-medium text-[var(--cf-gold-soft-text)]"
              >
                Target Audience
              </label>
              <label className="inline-flex items-center gap-1.5 text-[11px] text-[var(--cf-text-muted)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={brief.targetAudienceUnknown}
                  onChange={(e) =>
                    setField('targetAudienceUnknown', e.target.checked)
                  }
                  className="accent-[var(--cf-gold)]"
                />
                Unknown
              </label>
            </div>
            <AutoGrowTextarea
              id="target-audience"
              minRows={1}
              disabled={brief.targetAudienceUnknown}
              value={brief.targetAudienceUnknown ? '' : brief.targetAudience}
              onChange={(e) => setField('targetAudience', e.target.value)}
              placeholder="Who is this partnership designed for?"
              className="w-full border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] px-3.5 py-2 text-sm leading-relaxed text-[var(--cf-text)] placeholder:text-[var(--cf-text-muted)]/60 disabled:opacity-45 focus:border-[var(--cf-gold)] focus:outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="geographic-market"
                className="block text-xs font-medium text-[var(--cf-gold-soft-text)]"
              >
                Markets &amp; Regions
              </label>
              <label className="inline-flex items-center gap-1.5 text-[11px] text-[var(--cf-text-muted)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={brief.geographicMarketUnknown}
                  onChange={(e) =>
                    setField('geographicMarketUnknown', e.target.checked)
                  }
                  className="accent-[var(--cf-gold)]"
                />
                Unknown
              </label>
            </div>
            <AutoGrowTextarea
              id="geographic-market"
              minRows={1}
              disabled={brief.geographicMarketUnknown}
              value={brief.geographicMarketUnknown ? '' : brief.geographicMarket}
              onChange={(e) => setField('geographicMarket', e.target.value)}
              placeholder="e.g., North America, Europe, Japan"
              className="w-full border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] px-3.5 py-2 text-sm leading-relaxed text-[var(--cf-text)] placeholder:text-[var(--cf-text-muted)]/60 disabled:opacity-45 focus:border-[var(--cf-gold)] focus:outline-none"
            />
          </div>
        </div>

        {/* Expandable Business Profile, Budget, Resources & Guardrails */}
        <ExpandablePanel
          title="Business Profile, Budget, Resources & Guardrails"
          subtitle="Optional inputs for business size, resources, constraints, and manual context"
          rightSummary={
            <span className="text-[11px] font-mono text-[var(--cf-text-muted)] hidden sm:inline">
              {parametersSummaryParts.join(' · ')}
            </span>
          }
        >
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div className="space-y-1.5">
                <div className="flex items-center gap-1.5">
                  <label
                    htmlFor="business-size"
                    className="block text-xs font-medium text-[var(--cf-gold-soft-text)]"
                  >
                    Business Size (Optional)
                  </label>
                  <ContextualHint
                    label="Business size hint"
                    detail="Helps calibrate concept scale and feasibility expectations for lean SMEs, emerging brands, or larger organizations without restricting partner choice."
                  />
                </div>
                <select
                  id="business-size"
                  data-testid="business-size-select"
                  value={brief.businessSize || ''}
                  onChange={(e) =>
                    setField('businessSize', e.target.value as BusinessSize)
                  }
                  className="w-full border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] px-3 py-2 text-xs text-[var(--cf-text)] focus:border-[var(--cf-gold)] focus:outline-none"
                >
                  {BUSINESS_SIZE_OPTIONS.map((opt) => (
                    <option key={opt.value || 'none'} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="budget-range"
                  className="block text-xs font-medium text-[var(--cf-gold-soft-text)]"
                >
                  Estimated Collaboration Budget (Optional)
                </label>
                <input
                  id="budget-range"
                  type="text"
                  value={brief.budgetRange}
                  onChange={(e) => setField('budgetRange', e.target.value)}
                  placeholder="e.g., $5k local pilot, $50k launch, or $250k+"
                  className="w-full border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] px-3 py-2 text-xs text-[var(--cf-text)] focus:border-[var(--cf-gold)] focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="budget-flexibility"
                  className="block text-xs font-medium text-[var(--cf-gold-soft-text)]"
                >
                  Budget Flexibility
                </label>
                <select
                  id="budget-flexibility"
                  value={brief.budgetFlexibility}
                  onChange={(e) =>
                    setField(
                      'budgetFlexibility',
                      e.target.value as BusinessBrief['budgetFlexibility']
                    )
                  }
                  className="w-full border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] px-3 py-2 text-xs text-[var(--cf-text)] focus:border-[var(--cf-gold)] focus:outline-none"
                >
                  <option value="strict">Strict ceiling</option>
                  <option value="moderate">Moderate (ROI-driven)</option>
                  <option value="flexible">Flexible / Co-funded</option>
                  <option value="unknown">Unknown</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center gap-1.5">
                  <label
                    htmlFor="time-requirements"
                    className="block text-xs font-medium text-[var(--cf-gold-soft-text)]"
                  >
                    Timeline &amp; Launch Window
                  </label>
                  <ContextualHint
                    label="Timeline hint"
                    detail="Specify target launch windows, seasonal deadlines, or pilot durations so concepts are checked for schedule realism."
                  />
                </div>
                <input
                  id="time-requirements"
                  type="text"
                  value={brief.timeRequirements || ''}
                  onChange={(e) => setField('timeRequirements', e.target.value)}
                  placeholder="e.g., Q3 launch / 12-week pilot window"
                  className="w-full border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] px-3 py-2 text-xs text-[var(--cf-text)] focus:border-[var(--cf-gold)] focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <span className="block text-xs font-medium text-[var(--cf-gold-soft-text)]">
                  Risk Posture
                </span>
                <div className="grid grid-cols-3 border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)]">
                  {(['conservative', 'balanced', 'ambitious'] as RiskTolerance[]).map(
                    (r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => setField('riskTolerance', r)}
                        className={`py-2 px-2 text-xs capitalize transition-colors ${
                          brief.riskTolerance === r
                            ? 'bg-[var(--cf-gold)] text-[var(--cf-gold-on-bg)] font-semibold'
                            : 'text-[var(--cf-text-muted)] hover:text-[var(--cf-text)]'
                        }`}
                      >
                        {r}
                      </button>
                    )
                  )}
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="collaboration-type"
                  className="block text-xs font-medium text-[var(--cf-gold-soft-text)]"
                >
                  Format Preference
                </label>
                <select
                  id="collaboration-type"
                  value={brief.collaborationType}
                  onChange={(e) =>
                    setField(
                      'collaborationType',
                      e.target.value as CollaborationType
                    )
                  }
                  className="w-full border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] px-3 py-2 text-xs text-[var(--cf-text)] focus:border-[var(--cf-gold)] focus:outline-none"
                >
                  <option value="open">Open Exploration</option>
                  <option value="product">Co-Developed Product</option>
                  <option value="service">Collaborative Service</option>
                  <option value="experience">Experiential / Pop-Up</option>
                  <option value="campaign">Strategic Campaign</option>
                </select>
              </div>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-1.5">
                <div className="flex items-center gap-1.5">
                  <label
                    htmlFor="available-resources"
                    className="block text-xs font-medium text-[var(--cf-gold-soft-text)]"
                  >
                    Available Resources &amp; Capabilities (Optional)
                  </label>
                  <ContextualHint
                    label="Available resources hint"
                    detail="Share team capacity, channels, retail space, production assets, or community reach so concepts reflect what your business can contribute directly."
                  />
                </div>
                <AutoGrowTextarea
                  id="available-resources"
                  data-testid="available-resources-input"
                  minRows={1}
                  value={brief.availableResources || ''}
                  onChange={(e) => setField('availableResources', e.target.value)}
                  placeholder="e.g., 4-person team, 1 studio storefront, small-batch workshop, 6k email subscribers"
                  className="w-full border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] px-3 py-2 text-xs leading-relaxed text-[var(--cf-text)] focus:border-[var(--cf-gold)] focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center gap-1.5">
                  <label
                    htmlFor="operational-constraints"
                    className="block text-xs font-medium text-[var(--cf-gold-soft-text)]"
                  >
                    Operational Constraints (Optional)
                  </label>
                  <ContextualHint
                    label="Operational constraints hint"
                    detail="Note production caps, regional fulfillment limits, regulatory rules, or team bandwidth so Safe and Balanced concepts stay realistic while Bold ideas flag extra resources needed."
                  />
                </div>
                <AutoGrowTextarea
                  id="operational-constraints"
                  data-testid="operational-constraints-input"
                  minRows={1}
                  value={brief.operationalConstraints || ''}
                  onChange={(e) => setField('operationalConstraints', e.target.value)}
                  placeholder="e.g., Max 500 units/month, regional shipping only, limited founder bandwidth"
                  className="w-full border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] px-3 py-2 text-xs leading-relaxed text-[var(--cf-text)] focus:border-[var(--cf-gold)] focus:outline-none"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center gap-1.5">
                <label
                  htmlFor="manual-business-overview"
                  className="block text-xs font-medium text-[var(--cf-gold-soft-text)]"
                >
                  Manual Business Information (Optional, helpful when public online data is limited)
                </label>
                <ContextualHint
                  label="Manual business information hint"
                  detail="If your business is emerging, local, or has limited press coverage, describe your offerings, positioning, and differentiators here. CollabForgeAI treats this transparently as user-provided context distinct from verified web citations."
                />
              </div>
              <AutoGrowTextarea
                id="manual-business-overview"
                data-testid="manual-business-overview-input"
                minRows={2}
                value={brief.manualBusinessOverview || ''}
                onChange={(e) => setField('manualBusinessOverview', e.target.value)}
                placeholder="Describe your products or services, brand story, price tier, customer community, or key differentiators if limited public information exists online."
                className="w-full border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] px-3 py-2 text-xs leading-relaxed text-[var(--cf-text)] focus:border-[var(--cf-gold)] focus:outline-none"
              />
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-1.5">
                <label
                  htmlFor="brand-values"
                  className="block text-xs font-medium text-[var(--cf-gold-soft-text)]"
                >
                  Values &amp; Non-Negotiables
                </label>
                <AutoGrowTextarea
                  id="brand-values"
                  minRows={1}
                  value={brief.brandValuesAndConstraints}
                  onChange={(e) =>
                    setField('brandValuesAndConstraints', e.target.value)
                  }
                  placeholder="Ethical boundaries, design restraint, prohibited categories"
                  className="w-full border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] px-3 py-2 text-xs leading-relaxed text-[var(--cf-text)] focus:border-[var(--cf-gold)] focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="additional-context"
                  className="block text-xs font-medium text-[var(--cf-gold-soft-text)]"
                >
                  Additional Notes or Hypotheses
                </label>
                <AutoGrowTextarea
                  id="additional-context"
                  minRows={1}
                  value={brief.additionalContext}
                  onChange={(e) => setField('additionalContext', e.target.value)}
                  placeholder="Internal priorities, channel constraints, or partner ideas to explore"
                  className="w-full border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] px-3 py-2 text-xs leading-relaxed text-[var(--cf-text)] focus:border-[var(--cf-gold)] focus:outline-none"
                />
              </div>
            </div>
          </div>
        </ExpandablePanel>

        {/* Primary Discovery Actions Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[var(--cf-border)]">
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={loadingStage !== null}
              onClick={handleRunGroundedResearch}
              className="inline-flex items-center gap-2 bg-[var(--cf-gold)] px-5 py-2.5 text-xs font-semibold uppercase tracking-wider text-[var(--cf-gold-on-bg)] hover:bg-[var(--cf-gold-hover)] disabled:opacity-50 transition-colors whitespace-nowrap"
            >
              <Search className="h-3.5 w-3.5" />
              {brandProfile ? 'Refresh Brand Research' : 'Research & Build Profile'}
            </button>

            <button
              type="button"
              disabled={loadingStage !== null}
              onClick={handleGenerateFollowUps}
              className="inline-flex items-center gap-1.5 border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] px-4 py-2.5 text-xs text-[var(--cf-gold-soft-text)] hover:border-[var(--cf-gold)] disabled:opacity-50 transition-colors whitespace-nowrap"
            >
              <HelpCircle className="h-3.5 w-3.5 text-[var(--cf-gold-text)]" />
              {discoveryQuestions.length > 0
                ? 'Refresh Follow-Up Questions'
                : 'Ask Clarifying Questions'}
            </button>

            <button
              type="button"
              onClick={handleCreateManualProfile}
              className="inline-flex items-center gap-1.5 border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] px-4 py-2.5 text-xs text-[var(--cf-text-muted)] hover:text-[var(--cf-text)] hover:border-[var(--cf-gold)] transition-colors whitespace-nowrap"
            >
              <PencilLine className="h-3.5 w-3.5 text-[var(--cf-gold-text)]" />
              Write Profile Manually
            </button>
          </div>

          {brandProfile?.confirmed && (
            <button
              type="button"
              onClick={onProceedToIdeation}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--cf-gold-text)] hover:underline whitespace-nowrap"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              Confirmed · Go to Ideate →
            </button>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <ApiEstimateNotice action="brand-research" compact />
          <span className="text-[var(--cf-border)] hidden sm:inline">·</span>
          <ApiEstimateNotice action="discovery-questions" compact />
        </div>
      </section>

      {/* CONTEXTUAL FOLLOW-UP QUESTIONS (Inline, zero intermediate step) */}
      {loadingStage === 'questions' && (
        <AiLoadingPanel
          title="Analyzing Brief for Strategic Gaps"
          stageDescription="Identifying missing context or implicit tensions to suggest targeted clarifying questions."
        />
      )}

      {discoveryQuestions.length > 0 && loadingStage !== 'questions' && (
        <ExpandablePanel
          defaultOpen
          title={`Clarifying Questions (${discoveryQuestions.length})`}
          subtitle="Contextually tailored to ambiguities or open variables in your brief."
          rightSummary={
            <span
              data-testid="discovery-questions-status"
              className="font-mono text-[11px] text-[var(--cf-gold-soft-text)]"
            >
              {questionStatus.summaryLabel}
            </span>
          }
        >
          <div className="space-y-3">
            <div className="grid gap-3 md:grid-cols-2">
              {discoveryQuestions.map((q, idx) => (
                <div
                  key={q.id}
                  className="border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] p-3.5 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-0.5">
                      <div className="text-[11px] text-[var(--cf-gold-text)] font-medium">
                        Q{idx + 1} · {q.targetField}
                      </div>
                      <p className="text-xs font-medium text-[var(--cf-text)] leading-snug">
                        {q.question}
                      </p>
                      <p className="text-[11px] text-[var(--cf-text-muted)]">{q.rationale}</p>
                    </div>
                    <label className="inline-flex items-center gap-1 text-[11px] text-[var(--cf-text-muted)] cursor-pointer shrink-0">
                      <input
                        type="checkbox"
                        checked={q.markedUnknown}
                        onChange={(e) => {
                          const updated = discoveryQuestions.map((item) =>
                            item.id === q.id
                              ? { ...item, markedUnknown: e.target.checked }
                              : item
                          );
                          onUpdateQuestions(updated);
                        }}
                        className="accent-[var(--cf-gold)]"
                      />
                      Unknown
                    </label>
                  </div>
                  <AutoGrowTextarea
                    minRows={1}
                    disabled={q.markedUnknown}
                    value={q.markedUnknown ? 'Marked Unknown' : q.answer}
                    onChange={(e) => {
                      const updated = discoveryQuestions.map((item) =>
                        item.id === q.id
                          ? { ...item, answer: e.target.value }
                          : item
                      );
                      onUpdateQuestions(updated);
                    }}
                    placeholder="Your response..."
                    className="w-full border border-[var(--cf-border)] bg-[var(--cf-surface)] px-3 py-1.5 text-xs text-[var(--cf-text)] disabled:opacity-45 focus:border-[var(--cf-gold)] focus:outline-none"
                  />
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={handleGenerateFollowUps}
                className="inline-flex items-center gap-1.5 border border-[var(--cf-border)] px-3 py-1.5 text-xs text-[var(--cf-text-muted)] hover:text-[var(--cf-text)]"
              >
                <RefreshCw className="h-3 w-3" />
                Regenerate Questions
              </button>
              <button
                type="button"
                onClick={handleRunGroundedResearch}
                className="inline-flex items-center gap-1.5 bg-[var(--cf-gold)] px-4 py-1.5 text-xs font-semibold text-[var(--cf-gold-on-bg)] hover:bg-[var(--cf-gold-hover)]"
              >
                <Search className="h-3.5 w-3.5" />
                {brandProfile
                  ? 'Re-Run Research with Answers'
                  : 'Run Research with Answers'}
              </button>
            </div>
          </div>
        </ExpandablePanel>
      )}

      {/* BRAND INTELLIGENCE RESEARCH LOADING OR PROFILE SUMMARY */}
      {loadingStage === 'research' && (
        <AiLoadingPanel
          title="Executing Grounded Brand Intelligence Research"
          stageDescription="Querying live Google Search grounding for verifiable brand positioning, capabilities, prior partnerships, and strategic tensions."
          substeps={[
            'Retrieving web sources and partner precedents',
            'Classifying evidence (Source-supported, Inferred, Assumed, Unknown)',
            'Identifying strategic contradictions & uncertainties',
          ]}
        />
      )}

      {brandProfile && loadingStage !== 'research' && (
        <section
          aria-label="Brand intelligence profile"
          className="border border-[var(--cf-border)] bg-[var(--cf-surface)] p-5 sm:p-6 space-y-5"
        >
          {brandProfile.researchDisclosure && (
            <div className="border border-[var(--cf-warn-border)] bg-[var(--cf-warn-bg)] px-4 py-2.5 text-xs text-[var(--cf-warn-text)]">
              {brandProfile.researchDisclosure}
            </div>
          )}

          {confirmOverwriteResearch && (
            <div className="border border-[var(--cf-gold)] bg-[var(--cf-warn-bg)] p-4 flex flex-wrap items-center justify-between gap-4 text-xs">
              <p className="text-[var(--cf-warn-text)]">
                Manual edits detected on this profile. Overwrite synthesized fields
                with fresh research? User-provided evidence will be preserved.
              </p>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setConfirmOverwriteResearch(false)}
                  className="border border-[var(--cf-border)] bg-[var(--cf-surface)] px-3 py-1.5 text-[var(--cf-text-muted)]"
                >
                  Keep Manual Edits
                </button>
                <button
                  type="button"
                  onClick={() => void executeGroundedResearch()}
                  className="bg-[var(--cf-gold)] px-4 py-1.5 font-semibold text-[var(--cf-gold-on-bg)]"
                >
                  Confirm Refresh
                </button>
              </div>
            </div>
          )}

          {/* Profile Header with Authentic Focal Brand Logo + Confirm CTA Upfront */}
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--cf-border)] pb-4">
            <div className="flex items-start gap-3 min-w-0">
              <PartnerBrandLogo
                brandName={brandProfile.primaryBrand || brief.primaryBrand || 'Brand'}
                sources={brandProfile.sources}
                size="lg"
              />
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--cf-gold-text)] font-medium">
                  <span>
                    {brandProfile.origin === 'human-authored'
                      ? 'Manual Profile'
                      : brandProfile.origin === 'hybrid'
                        ? 'Hybrid Profile (AI + Edits)'
                        : 'Grounded Brand Profile'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono text-[var(--cf-gold-soft-text)]">
                    {brandProfile.sources.length} Web Sources ·{' '}
                    {(brandProfile.userEvidence || []).length} User Notes
                  </span>
                </div>
                <h2 className="font-serif text-2xl sm:text-3xl font-medium text-[var(--cf-text)]">
                  {brandProfile.primaryBrand || brief.primaryBrand || 'Brand Profile'}
                </h2>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setEditingProfile((v) => !v)}
                className="inline-flex items-center gap-1.5 border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] px-3 py-2 text-xs text-[var(--cf-gold-soft-text)] hover:border-[var(--cf-gold)] whitespace-nowrap"
              >
                <PencilLine className="h-3.5 w-3.5" />
                {editingProfile ? 'Done Editing' : 'Edit'}
              </button>
              <button
                type="button"
                onClick={handleConfirmProfile}
                className="inline-flex items-center gap-2 bg-[var(--cf-gold)] px-5 py-2 text-xs font-semibold uppercase tracking-wider text-[var(--cf-gold-on-bg)] hover:bg-[var(--cf-gold-hover)] transition-colors whitespace-nowrap"
              >
                <Sparkles className="h-3.5 w-3.5" />
                {brandProfile.confirmed
                  ? 'Continue to Ideate'
                  : 'Confirm & Continue to Ideate'}
              </button>
            </div>
          </div>

          {/* LEVEL 2: CONCISE INDIVIDUALLY EXPANDABLE KEY FINDINGS (or Inline Edit Fields) */}
          {editingProfile ? (
            <div className="grid gap-4 md:grid-cols-2">
              <div className="border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] p-4 space-y-1.5">
                <h3 className="text-[11px] uppercase tracking-wider text-[var(--cf-gold-text)] font-medium">
                  Identity &amp; Positioning
                </h3>
                <AutoGrowTextarea
                  minRows={2}
                  value={brandProfile.brandIdentity}
                  onChange={(e) =>
                    applyManualProfileUpdate({ brandIdentity: e.target.value })
                  }
                  className="w-full border border-[var(--cf-border)] bg-[var(--cf-surface)] p-2.5 text-xs text-[var(--cf-text)]"
                />
              </div>

              <div className="border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] p-4 space-y-1.5">
                <h3 className="text-[11px] uppercase tracking-wider text-[var(--cf-gold-text)] font-medium">
                  Target Consumers
                </h3>
                <AutoGrowTextarea
                  minRows={2}
                  value={brandProfile.targetConsumers}
                  onChange={(e) =>
                    applyManualProfileUpdate({ targetConsumers: e.target.value })
                  }
                  className="w-full border border-[var(--cf-border)] bg-[var(--cf-surface)] p-2.5 text-xs text-[var(--cf-text)]"
                />
              </div>
            </div>
          ) : (
            <ExpandableFindingList
              title="Key Brand Intelligence Findings"
              subtitle="Click any finding to inspect supporting details, sources, and assumptions."
              findings={deriveBrandProfileFindings(brandProfile)}
            />
          )}

          {/* Transparent Risk, Tension & Uncertainty Strip */}
          {(brandProfile.strategicContradictions.length > 0 ||
            brandProfile.assumptions.length > 0 ||
            brandProfile.uncertainties.length > 0) && (
            <div className="flex flex-wrap items-center justify-between gap-3 border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] px-4 py-2.5 text-xs">
              <div className="flex flex-wrap items-center gap-3 text-[var(--cf-gold-soft-text)]">
                <span className="inline-flex items-center gap-1.5">
                  <AlertCircle className="h-3.5 w-3.5 text-[var(--cf-gold-text)]" />
                  {brandProfile.strategicContradictions.length} Strategic Tensions
                </span>
                <span aria-hidden="true" className="text-[var(--cf-border)]">
                  ·
                </span>
                <span>{brandProfile.assumptions.length} Assumptions</span>
                <span aria-hidden="true" className="text-[var(--cf-border)]">
                  ·
                </span>
                <span>{brandProfile.uncertainties.length} Uncertainties</span>
              </div>
              {profileTab !== 'tensions' && (
                <button
                  type="button"
                  onClick={() => setProfileTab('tensions')}
                  className="text-xs text-[var(--cf-gold-text)] hover:underline"
                >
                  Inspect Tensions &amp; Uncertainties
                </button>
              )}
            </div>
          )}

          {/* Supporting Details Tabs */}
          <div
            role="tablist"
            aria-label="Brand profile details"
            className="flex flex-wrap border-b border-[var(--cf-border)]"
          >
            {(
              [
                {
                  id: 'tensions',
                  label: `Tensions, Claims & Uncertainties (${
                    brandProfile.strategicContradictions.length +
                    brandProfile.claims.length
                  })`,
                },
                { id: 'capabilities', label: 'Capabilities & Precedents' },
                {
                  id: 'evidence',
                  label: `Sources & User Notes (${
                    brandProfile.sources.length +
                    (brandProfile.userEvidence || []).length
                  })`,
                },
              ] as const
            ).map((t) => {
              const active = profileTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setProfileTab(t.id)}
                  className={`px-4 py-2 text-xs font-medium border-b-2 transition-colors whitespace-nowrap ${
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

          {profileTab === 'tensions' && (
            <div className="space-y-5">
              {(brandProfile.strategicContradictions.length > 0 || editingProfile) && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <h3 className="text-xs uppercase tracking-wider text-[var(--cf-gold-text)] font-medium">
                        Strategic Tensions &amp; Creative Opportunities
                      </h3>
                      <ContextualHint
                        label="Strategic contradictions hint"
                        detail="Brand tensions highlight natural dualities (e.g., clinical precision vs. sensory warmth) that cross-industry partners can bridge."
                      />
                    </div>
                    {editingProfile && (
                      <button
                        type="button"
                        onClick={() => {
                          const nextTension: StrategicContradiction = {
                            id: `tension-${Date.now().toString(36)}`,
                            tensionTitle: 'New Strategic Tension',
                            poleA: '',
                            poleB: '',
                            strategicImplication: '',
                            creativeOpportunity: '',
                          };
                          applyManualProfileUpdate({
                            strategicContradictions: [
                              ...brandProfile.strategicContradictions,
                              nextTension,
                            ],
                          });
                        }}
                        className="inline-flex items-center gap-1 border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] px-2.5 py-1 text-xs text-[var(--cf-gold-soft-text)] hover:border-[var(--cf-gold)]"
                      >
                        <Plus className="h-3 w-3 text-[var(--cf-gold-text)]" />
                        Add Tension
                      </button>
                    )}
                  </div>

                  <div className="grid gap-3 md:grid-cols-2">
                    {brandProfile.strategicContradictions.map((tension, idx) => (
                      <div
                        key={tension.id}
                        className="border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] p-4 space-y-2 text-xs"
                      >
                        {editingProfile ? (
                          <div className="space-y-2">
                            <div className="flex items-center justify-between gap-2">
                              <input
                                type="text"
                                value={tension.tensionTitle}
                                placeholder="Tension Title"
                                onChange={(e) => {
                                  const next = brandProfile.strategicContradictions.map(
                                    (item, i) =>
                                      i === idx
                                        ? { ...item, tensionTitle: e.target.value }
                                        : item
                                  );
                                  applyManualProfileUpdate({
                                    strategicContradictions: next,
                                  });
                                }}
                                className="flex-1 border border-[var(--cf-border)] bg-[var(--cf-surface)] px-2.5 py-1.5 text-xs text-[var(--cf-gold-soft-text)]"
                              />
                              <button
                                type="button"
                                aria-label={`Remove ${tension.tensionTitle}`}
                                onClick={() =>
                                  applyManualProfileUpdate({
                                    strategicContradictions:
                                      brandProfile.strategicContradictions.filter(
                                        (_, i) => i !== idx
                                      ),
                                  })
                                }
                                className="p-1 text-[var(--cf-text-muted)] hover:text-[var(--cf-danger-text)]"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                            <input
                              type="text"
                              value={tension.poleA}
                              placeholder="Pole A"
                              onChange={(e) => {
                                const next = brandProfile.strategicContradictions.map(
                                  (item, i) =>
                                    i === idx ? { ...item, poleA: e.target.value } : item
                                );
                                applyManualProfileUpdate({ strategicContradictions: next });
                              }}
                              className="w-full border border-[var(--cf-border)] bg-[var(--cf-surface)] px-2.5 py-1.5 text-[var(--cf-text)]"
                            />
                            <input
                              type="text"
                              value={tension.poleB}
                              placeholder="Pole B"
                              onChange={(e) => {
                                const next = brandProfile.strategicContradictions.map(
                                  (item, i) =>
                                    i === idx ? { ...item, poleB: e.target.value } : item
                                );
                                applyManualProfileUpdate({ strategicContradictions: next });
                              }}
                              className="w-full border border-[var(--cf-border)] bg-[var(--cf-surface)] px-2.5 py-1.5 text-[var(--cf-text)]"
                            />
                            <input
                              type="text"
                              value={tension.creativeOpportunity}
                              placeholder="Creative Opportunity"
                              onChange={(e) => {
                                const next = brandProfile.strategicContradictions.map(
                                  (item, i) =>
                                    i === idx
                                      ? { ...item, creativeOpportunity: e.target.value }
                                      : item
                                );
                                applyManualProfileUpdate({ strategicContradictions: next });
                              }}
                              className="w-full border border-[var(--cf-border)] bg-[var(--cf-surface)] px-2.5 py-1.5 text-[var(--cf-gold-soft-text)]"
                            />
                          </div>
                        ) : (
                          <>
                            <div className="font-serif text-lg font-medium text-[var(--cf-gold-soft-text)]">
                              {tension.tensionTitle}
                            </div>
                            <div className="text-[var(--cf-text-muted)]">
                              {tension.poleA}{' '}
                              <span className="text-[var(--cf-gold-text)] font-medium">vs</span>{' '}
                              {tension.poleB}
                            </div>
                            <p className="text-[var(--cf-text)] leading-relaxed">
                              <span className="text-[var(--cf-gold-text)] font-medium">
                                Opportunity:
                              </span>{' '}
                              {tension.creativeOpportunity}
                            </p>
                          </>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="grid gap-4 lg:grid-cols-12">
                <div className="lg:col-span-7 space-y-2">
                  <h3 className="text-xs uppercase tracking-wider text-[var(--cf-gold-text)] font-medium">
                    Verified Claims &amp; Classification
                  </h3>
                  {brandProfile.claims.length === 0 ? (
                    <p className="text-xs text-[var(--cf-text-muted)] border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] p-3.5">
                      No automated claims recorded yet. Attach supporting evidence in Sources &amp; User Notes.
                    </p>
                  ) : (
                    <div className="divide-y divide-[var(--cf-border)] border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)]">
                      {brandProfile.claims.map((c, idx) => {
                        const citedSources = c.sourceIds
                          .map((sid) => brandProfile.sources.find((s) => s.id === sid))
                          .filter((s): s is NonNullable<typeof s> => Boolean(s));
                        return (
                          <div key={idx} className="p-3 space-y-1.5 text-xs">
                            <div className="font-mono text-[11px] text-[var(--cf-gold-text)]">
                              {c.classification}
                              {c.sourceIds.length > 0 && ` · ${c.sourceIds.join(', ')}`}
                            </div>
                            <p className="text-[var(--cf-text)] leading-relaxed">{c.claim}</p>
                            {citedSources.length > 0 && (
                              <InlineSourceLinks
                                sourceIds={c.sourceIds}
                                sources={brandProfile.sources}
                              />
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className="lg:col-span-5 space-y-3">
                  <div className="border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] p-3.5 space-y-1.5">
                    <h3 className="text-[11px] uppercase tracking-wider text-[var(--cf-gold-text)] font-medium">
                      Explicit Assumptions
                    </h3>
                    {editingProfile ? (
                      <AutoGrowTextarea
                        minRows={2}
                        placeholder="One assumption per line..."
                        value={brandProfile.assumptions.join('\n')}
                        onChange={(e) =>
                          applyManualProfileUpdate({
                            assumptions: e.target.value
                              .split('\n')
                              .map((s) => s.trim())
                              .filter(Boolean),
                          })
                        }
                        className="w-full border border-[var(--cf-border)] bg-[var(--cf-surface)] p-2 text-xs text-[var(--cf-text)]"
                      />
                    ) : (
                      <ul className="space-y-1 text-xs text-[var(--cf-text-muted)]">
                        {brandProfile.assumptions.length > 0 ? (
                          brandProfile.assumptions.map((a, i) => <li key={i}>· {a}</li>)
                        ) : (
                          <li>None listed.</li>
                        )}
                      </ul>
                    )}
                  </div>

                  <div className="border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] p-3.5 space-y-1.5">
                    <h3 className="text-[11px] uppercase tracking-wider text-[var(--cf-gold-text)] font-medium">
                      Open Uncertainties
                    </h3>
                    {editingProfile ? (
                      <AutoGrowTextarea
                        minRows={2}
                        placeholder="One uncertainty per line..."
                        value={brandProfile.uncertainties.join('\n')}
                        onChange={(e) =>
                          applyManualProfileUpdate({
                            uncertainties: e.target.value
                              .split('\n')
                              .map((s) => s.trim())
                              .filter(Boolean),
                          })
                        }
                        className="w-full border border-[var(--cf-border)] bg-[var(--cf-surface)] p-2 text-xs text-[var(--cf-text)]"
                      />
                    ) : (
                      <ul className="space-y-1 text-xs text-[var(--cf-text-muted)]">
                        {brandProfile.uncertainties.length > 0 ? (
                          brandProfile.uncertainties.map((u, i) => <li key={i}>· {u}</li>)
                        ) : (
                          <li>None listed.</li>
                        )}
                      </ul>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {profileTab === 'capabilities' && (
            <div className="grid gap-5 md:grid-cols-2 text-xs">
              <div className="space-y-2">
                <h3 className="uppercase tracking-wider text-[var(--cf-gold-text)] font-medium">
                  Core Capabilities
                </h3>
                {editingProfile ? (
                  <AutoGrowTextarea
                    minRows={2}
                    placeholder="One capability per line..."
                    value={brandProfile.organizationalCapabilities.join('\n')}
                    onChange={(e) =>
                      applyManualProfileUpdate({
                        organizationalCapabilities: e.target.value
                          .split('\n')
                          .map((s) => s.trim())
                          .filter(Boolean),
                      })
                    }
                    className="w-full border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] p-2.5 text-[var(--cf-text)]"
                  />
                ) : (
                  <ul className="space-y-1 text-[var(--cf-text)]">
                    {brandProfile.organizationalCapabilities.length > 0 ? (
                      brandProfile.organizationalCapabilities.map((cap, i) => (
                        <li key={i}>· {cap}</li>
                      ))
                    ) : (
                      <li className="text-[var(--cf-text-muted)]">None listed.</li>
                    )}
                  </ul>
                )}
              </div>

              <div className="space-y-2">
                <h3 className="uppercase tracking-wider text-[var(--cf-gold-text)] font-medium">
                  Products &amp; Services
                </h3>
                {editingProfile ? (
                  <AutoGrowTextarea
                    minRows={2}
                    placeholder="One product/service per line..."
                    value={brandProfile.productsAndServices.join('\n')}
                    onChange={(e) =>
                      applyManualProfileUpdate({
                        productsAndServices: e.target.value
                          .split('\n')
                          .map((s) => s.trim())
                          .filter(Boolean),
                      })
                    }
                    className="w-full border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] p-2.5 text-[var(--cf-text)]"
                  />
                ) : (
                  <ul className="space-y-1 text-[var(--cf-text)]">
                    {brandProfile.productsAndServices.length > 0 ? (
                      brandProfile.productsAndServices.map((item, i) => (
                        <li key={i}>· {item}</li>
                      ))
                    ) : (
                      <li className="text-[var(--cf-text-muted)]">None listed.</li>
                    )}
                  </ul>
                )}
              </div>

              <div className="space-y-2">
                <h3 className="uppercase tracking-wider text-[var(--cf-gold-text)] font-medium">
                  Previous Collaborations
                </h3>
                {editingProfile ? (
                  <AutoGrowTextarea
                    minRows={2}
                    placeholder="One prior collaboration per line..."
                    value={brandProfile.previousCollaborations.join('\n')}
                    onChange={(e) =>
                      applyManualProfileUpdate({
                        previousCollaborations: e.target.value
                          .split('\n')
                          .map((s) => s.trim())
                          .filter(Boolean),
                      })
                    }
                    className="w-full border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] p-2.5 text-[var(--cf-text)]"
                  />
                ) : (
                  <ul className="space-y-1 text-[var(--cf-text-muted)]">
                    {brandProfile.previousCollaborations.length > 0 ? (
                      brandProfile.previousCollaborations.map((c, i) => (
                        <li key={i}>· {c}</li>
                      ))
                    ) : (
                      <li>No prior partnerships documented.</li>
                    )}
                  </ul>
                )}
              </div>

              <div className="space-y-2">
                <h3 className="uppercase tracking-wider text-[var(--cf-gold-text)] font-medium">
                  Competitors &amp; Market Trends
                </h3>
                {editingProfile ? (
                  <div className="space-y-2">
                    <input
                      type="text"
                      placeholder="Competitors (comma-separated)"
                      value={brandProfile.competitors.join(', ')}
                      onChange={(e) =>
                        applyManualProfileUpdate({
                          competitors: e.target.value
                            .split(',')
                            .map((s) => s.trim())
                            .filter(Boolean),
                        })
                      }
                      className="w-full border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] px-2.5 py-1.5 text-[var(--cf-text)]"
                    />
                    <AutoGrowTextarea
                      minRows={2}
                      placeholder="Market trends (one per line)"
                      value={brandProfile.marketTrends.join('\n')}
                      onChange={(e) =>
                        applyManualProfileUpdate({
                          marketTrends: e.target.value
                            .split('\n')
                            .map((s) => s.trim())
                            .filter(Boolean),
                        })
                      }
                      className="w-full border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] p-2.5 text-[var(--cf-text)]"
                    />
                  </div>
                ) : (
                  <>
                    <p className="text-[var(--cf-text-muted)]">
                      Competitors:{' '}
                      <span className="text-[var(--cf-text)]">
                        {brandProfile.competitors.join(', ') || 'None specified'}
                      </span>
                    </p>
                    <ul className="space-y-1 text-[var(--cf-text)]">
                      {brandProfile.marketTrends.map((t, i) => (
                        <li key={i}>· {t}</li>
                      ))}
                    </ul>
                  </>
                )}
              </div>
            </div>
          )}

          {profileTab === 'evidence' && (
            <div className="space-y-5">
              <UserEvidenceManager
                items={brandProfile.userEvidence || []}
                onChange={(nextItems: UserEvidenceItem[]) =>
                  onUpdateProfile({
                    ...brandProfile,
                    userEvidence: nextItems,
                  })
                }
                compact
                heading="User-Provided Research & Links"
                subheading="Kept distinct from Google Search grounding."
              />

              <div className="space-y-2.5 border-t border-[var(--cf-border)] pt-4">
                <h3 className="text-xs uppercase tracking-wider text-[var(--cf-gold-text)] font-medium">
                  Google Search Grounding Sources ({brandProfile.sources.length})
                </h3>
                {brandProfile.sources.length === 0 ? (
                  <p className="text-xs text-[var(--cf-text-muted)]">
                    No web grounding sources attached yet.
                  </p>
                ) : (
                  <SourceCardList
                    sources={brandProfile.sources}
                    researchedBrands={researchedBrands}
                    compact
                  />
                )}
              </div>
            </div>
          )}
        </section>
      )}

      <WorkflowFooterNav
        backLabel={onGoHome ? 'Home Overview' : undefined}
        onBack={onGoHome}
        continueLabel="Continue to Ideate"
        onContinue={onProceedToIdeation}
        helperText="Edit any brief input or re-run research anytime without losing session work."
      />
    </div>
  );
}

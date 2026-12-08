import { useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  ExternalLink,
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
  CollaborationType,
  DiscoveryQuestion,
  RiskTolerance,
  StrategicContradiction,
  UserEvidenceItem,
} from '../../core/types';
import {
  apiBrandResearch,
  apiDiscoveryQuestions,
  ApiClientError,
} from '../../services/apiClient';
import { AiLoadingPanel, ErrorBanner } from '../ErrorBanner';
import { UserEvidenceManager } from '../UserEvidenceManager';
import {
  AutoGrowTextarea,
  ContextualHint,
  ExpandablePanel,
  WorkflowFooterNav,
  WorkflowStageHeader,
} from '../WorkflowChrome';

interface BrandIntelligenceModuleProps {
  brief: BusinessBrief;
  discoveryQuestions: DiscoveryQuestion[];
  brandProfile: BrandIntelligenceProfile | null;
  onUpdateBrief: (brief: BusinessBrief) => void;
  onUpdateQuestions: (questions: DiscoveryQuestion[]) => void;
  onUpdateProfile: (profile: BrandIntelligenceProfile | null) => void;
  onProceedToIdeation: () => void;
  onGoHome?: () => void;
  onLoadSampleBrief: () => void;
}

type ProfileTab = 'tensions' | 'capabilities' | 'evidence';

export function BrandIntelligenceModule({
  brief,
  discoveryQuestions,
  brandProfile,
  onUpdateBrief,
  onUpdateQuestions,
  onUpdateProfile,
  onProceedToIdeation,
  onGoHome,
  onLoadSampleBrief,
}: BrandIntelligenceModuleProps) {
  const [profileTab, setProfileTab] = useState<ProfileTab>('tensions');
  const [loadingStage, setLoadingStage] = useState<'questions' | 'research' | null>(null);
  const [error, setError] = useState<ApiClientError | Error | string | null>(null);
  const [editingProfile, setEditingProfile] = useState(false);
  const [confirmOverwriteResearch, setConfirmOverwriteResearch] = useState(false);

  const setField = <K extends keyof BusinessBrief>(key: K, value: BusinessBrief[K]) => {
    onUpdateBrief({ ...brief, [key]: value });
  };

  const applyManualProfileUpdate = (patch: Partial<BrandIntelligenceProfile>) => {
    if (!brandProfile) return;
    onUpdateProfile({
      ...brandProfile,
      ...patch,
      confirmed: false,
      hasManualEdits: true,
      origin:
        brandProfile.origin === 'ai-researched'
          ? 'hybrid'
          : brandProfile.origin || 'human-authored',
    });
  };

  const handleCreateManualProfile = () => {
    const manualProfile: BrandIntelligenceProfile = {
      confirmed: false,
      origin: 'human-authored',
      hasManualEdits: true,
      generatedAt: new Date().toISOString(),
      modelUsed: 'Human Strategist (Manual)',
      brandIdentity: brief.brandValuesAndConstraints
        ? `${brief.primaryBrand || 'Focal Brand'} — ${brief.brandValuesAndConstraints}`
        : `Manual strategic profile for ${brief.primaryBrand || 'Focal Brand'}.`,
      productsAndServices: [],
      organizationalCapabilities: [],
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
      uncertainties: [],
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
    if (!brief.primaryBrand.trim() || !brief.businessObjective.trim()) {
      setError('Enter both a Brand and a Business Goal before generating questions.');
      return;
    }
    setLoadingStage('questions');
    try {
      const res = await apiDiscoveryQuestions(brief);
      onUpdateQuestions(res.questions);
    } catch (err) {
      setError(err instanceof Error ? err : String(err));
    } finally {
      setLoadingStage(null);
    }
  };

  const executeGroundedResearch = async () => {
    setError(null);
    if (!brief.primaryBrand.trim() || !brief.businessObjective.trim()) {
      setError('Brand and Business Goal are required to run brand research.');
      return;
    }
    setConfirmOverwriteResearch(false);
    setLoadingStage('research');
    try {
      const preservedUserEvidence = brandProfile?.userEvidence || [];
      const res = await apiBrandResearch(brief, discoveryQuestions);
      onUpdateProfile({
        ...res.profile,
        origin: 'ai-researched',
        hasManualEdits: false,
        userEvidence: preservedUserEvidence,
      });
      setProfileTab('tensions');
      setEditingProfile(false);
    } catch (err) {
      setError(err instanceof Error ? err : String(err));
    } finally {
      setLoadingStage(null);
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
  const answeredCount = discoveryQuestions.filter(
    (q) => q.markedUnknown || q.answer.trim().length > 0
  ).length;

  const parametersSummaryParts: string[] = [
    `${brief.riskTolerance} risk`,
    brief.collaborationType === 'open' ? 'open format' : brief.collaborationType,
    brief.budgetRange.trim() ? brief.budgetRange.trim() : 'budget open',
  ];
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
              className="border border-[#2C2A27] bg-[#1B1B1B] px-3.5 py-2 text-xs text-[#E4D4B5] hover:border-[#C6A66B] transition-colors whitespace-nowrap"
            >
              Load Aesop Sample
            </button>
            <button
              type="button"
              onClick={onProceedToIdeation}
              className="inline-flex items-center gap-1.5 border border-[#2C2A27] bg-[#141414] px-3.5 py-2 text-xs text-[#A09D96] hover:text-[#F3F0E9] hover:border-[#C6A66B] transition-colors whitespace-nowrap"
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
        />
      )}

      {/* CONSOLIDATED BRIEF: Essential Mandate + Expandable Parameters & Guardrails */}
      <section
        aria-label="Strategic brief"
        className="border border-[#2C2A27] bg-[#1B1B1B] p-5 sm:p-6 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-serif text-2xl font-medium text-[#F3F0E9]">
            Brief & Strategic Mandate
          </h2>
          <span className="text-[11px] text-[#A09D96]">
            Mark any field Unknown to keep gaps explicit rather than guessed.
          </span>
        </div>

        {/* Row 1: Essential Brand + Partner */}
        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-1.5">
            <label
              htmlFor="primary-brand"
              className="block text-xs font-medium text-[#E4D4B5]"
            >
              Brand *
            </label>
            <input
              id="primary-brand"
              type="text"
              value={brief.primaryBrand}
              onChange={(e) => setField('primaryBrand', e.target.value)}
              placeholder="e.g., Aesop, Patagonia, Leica"
              className="w-full border border-[#2C2A27] bg-[#101010] px-3.5 py-2 text-sm text-[#F3F0E9] placeholder:text-[#A09D96]/50 focus:border-[#C6A66B] focus:outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <label
                  htmlFor="preferred-partner"
                  className="block text-xs font-medium text-[#E4D4B5]"
                >
                  Preferred Partner (optional)
                </label>
                <ContextualHint
                  label="Partner preference hint"
                  detail="Leave blank for open cross-industry discovery, or name a specific brand you already have in mind."
                />
              </div>
              <label className="inline-flex items-center gap-1.5 text-[11px] text-[#A09D96] cursor-pointer">
                <input
                  type="checkbox"
                  checked={brief.preferredPartnerUnknown}
                  onChange={(e) =>
                    setField('preferredPartnerUnknown', e.target.checked)
                  }
                  className="accent-[#C6A66B]"
                />
                Open / Unknown
              </label>
            </div>
            <input
              id="preferred-partner"
              type="text"
              disabled={brief.preferredPartnerUnknown}
              value={brief.preferredPartnerUnknown ? '' : brief.preferredPartner}
              onChange={(e) => setField('preferredPartner', e.target.value)}
              placeholder="Leave blank for open discovery"
              className="w-full border border-[#2C2A27] bg-[#101010] px-3.5 py-2 text-sm text-[#F3F0E9] placeholder:text-[#A09D96]/50 disabled:opacity-40 focus:border-[#C6A66B] focus:outline-none"
            />
          </div>
        </div>

        {/* Row 2: Auto-growing Business Goal */}
        <div className="space-y-1.5">
          <label
            htmlFor="business-objective"
            className="block text-xs font-medium text-[#E4D4B5]"
          >
            Business Goal *
          </label>
          <AutoGrowTextarea
            id="business-objective"
            minRows={1}
            value={brief.businessObjective}
            onChange={(e) => setField('businessObjective', e.target.value)}
            placeholder="What strategic outcome should this partnership drive?"
            className="w-full border border-[#2C2A27] bg-[#101010] px-3.5 py-2 text-sm leading-relaxed text-[#F3F0E9] placeholder:text-[#A09D96]/50 focus:border-[#C6A66B] focus:outline-none"
          />
        </div>

        {/* Row 3: Compact Auto-growing Target Audience + Target Market */}
        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="target-audience"
                className="block text-xs font-medium text-[#E4D4B5]"
              >
                Target Audience
              </label>
              <label className="inline-flex items-center gap-1.5 text-[11px] text-[#A09D96] cursor-pointer">
                <input
                  type="checkbox"
                  checked={brief.targetAudienceUnknown}
                  onChange={(e) =>
                    setField('targetAudienceUnknown', e.target.checked)
                  }
                  className="accent-[#C6A66B]"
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
              className="w-full border border-[#2C2A27] bg-[#101010] px-3.5 py-2 text-sm leading-relaxed text-[#F3F0E9] placeholder:text-[#A09D96]/50 disabled:opacity-40 focus:border-[#C6A66B] focus:outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="geographic-market"
                className="block text-xs font-medium text-[#E4D4B5]"
              >
                Markets & Regions
              </label>
              <label className="inline-flex items-center gap-1.5 text-[11px] text-[#A09D96] cursor-pointer">
                <input
                  type="checkbox"
                  checked={brief.geographicMarketUnknown}
                  onChange={(e) =>
                    setField('geographicMarketUnknown', e.target.checked)
                  }
                  className="accent-[#C6A66B]"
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
              className="w-full border border-[#2C2A27] bg-[#101010] px-3.5 py-2 text-sm leading-relaxed text-[#F3F0E9] placeholder:text-[#A09D96]/50 disabled:opacity-40 focus:border-[#C6A66B] focus:outline-none"
            />
          </div>
        </div>

        {/* Expandable Guardrails, Budget & Advanced Parameters */}
        <ExpandablePanel
          title="Budget, Risk Posture & Brand Guardrails"
          subtitle="Optional constraints and collaboration scope"
          rightSummary={
            <span className="text-[11px] font-mono text-[#A09D96] hidden sm:inline">
              {parametersSummaryParts.join(' · ')}
            </span>
          }
        >
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label
                  htmlFor="budget-range"
                  className="block text-xs font-medium text-[#E4D4B5]"
                >
                  Budget
                </label>
                <input
                  id="budget-range"
                  type="text"
                  value={brief.budgetRange}
                  onChange={(e) => setField('budgetRange', e.target.value)}
                  placeholder="e.g., $250k pilot or Unknown"
                  className="w-full border border-[#2C2A27] bg-[#101010] px-3 py-2 text-xs text-[#F3F0E9] focus:border-[#C6A66B] focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="budget-flexibility"
                  className="block text-xs font-medium text-[#E4D4B5]"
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
                  className="w-full border border-[#2C2A27] bg-[#101010] px-3 py-2 text-xs text-[#F3F0E9] focus:border-[#C6A66B] focus:outline-none"
                >
                  <option value="strict">Strict ceiling</option>
                  <option value="moderate">Moderate (ROI-driven)</option>
                  <option value="flexible">Flexible / Co-funded</option>
                  <option value="unknown">Unknown</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <span className="block text-xs font-medium text-[#E4D4B5]">
                  Risk Posture
                </span>
                <div className="grid grid-cols-3 border border-[#2C2A27] bg-[#101010]">
                  {(['conservative', 'balanced', 'ambitious'] as RiskTolerance[]).map(
                    (r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => setField('riskTolerance', r)}
                        className={`py-2 px-2 text-xs capitalize transition-colors ${
                          brief.riskTolerance === r
                            ? 'bg-[#C6A66B] text-[#101010] font-semibold'
                            : 'text-[#A09D96] hover:text-[#F3F0E9]'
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
                  className="block text-xs font-medium text-[#E4D4B5]"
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
                  className="w-full border border-[#2C2A27] bg-[#101010] px-3 py-2 text-xs text-[#F3F0E9] focus:border-[#C6A66B] focus:outline-none"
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
                <label
                  htmlFor="brand-values"
                  className="block text-xs font-medium text-[#E4D4B5]"
                >
                  Values & Non-Negotiables
                </label>
                <AutoGrowTextarea
                  id="brand-values"
                  minRows={1}
                  value={brief.brandValuesAndConstraints}
                  onChange={(e) =>
                    setField('brandValuesAndConstraints', e.target.value)
                  }
                  placeholder="Ethical boundaries, design restraint, prohibited categories"
                  className="w-full border border-[#2C2A27] bg-[#101010] px-3 py-2 text-xs leading-relaxed text-[#F3F0E9] focus:border-[#C6A66B] focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="additional-context"
                  className="block text-xs font-medium text-[#E4D4B5]"
                >
                  Additional Notes or Hypotheses
                </label>
                <AutoGrowTextarea
                  id="additional-context"
                  minRows={1}
                  value={brief.additionalContext}
                  onChange={(e) => setField('additionalContext', e.target.value)}
                  placeholder="Timing, internal priorities, or partner ideas to explore"
                  className="w-full border border-[#2C2A27] bg-[#101010] px-3 py-2 text-xs leading-relaxed text-[#F3F0E9] focus:border-[#C6A66B] focus:outline-none"
                />
              </div>
            </div>
          </div>
        </ExpandablePanel>

        {/* Primary Discovery Actions Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-[#2C2A27]/70">
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={loadingStage !== null}
              onClick={handleRunGroundedResearch}
              className="inline-flex items-center gap-2 bg-[#C6A66B] px-5 py-2.5 text-xs font-semibold uppercase tracking-wider text-[#101010] hover:bg-[#E4D4B5] disabled:opacity-50 transition-colors whitespace-nowrap"
            >
              <Search className="h-3.5 w-3.5" />
              {brandProfile ? 'Refresh Brand Research' : 'Research & Build Profile'}
            </button>

            <button
              type="button"
              disabled={loadingStage !== null}
              onClick={handleGenerateFollowUps}
              className="inline-flex items-center gap-1.5 border border-[#2C2A27] bg-[#101010] px-4 py-2.5 text-xs text-[#E4D4B5] hover:border-[#C6A66B] disabled:opacity-50 transition-colors whitespace-nowrap"
            >
              <HelpCircle className="h-3.5 w-3.5 text-[#C6A66B]" />
              {discoveryQuestions.length > 0
                ? 'Refresh Follow-Up Questions'
                : 'Ask Clarifying Questions'}
            </button>

            <button
              type="button"
              onClick={handleCreateManualProfile}
              className="inline-flex items-center gap-1.5 border border-[#2C2A27] bg-[#101010] px-4 py-2.5 text-xs text-[#A09D96] hover:text-[#F3F0E9] hover:border-[#C6A66B] transition-colors whitespace-nowrap"
            >
              <PencilLine className="h-3.5 w-3.5 text-[#C6A66B]" />
              Write Profile Manually
            </button>
          </div>

          {brandProfile?.confirmed && (
            <button
              type="button"
              onClick={onProceedToIdeation}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#C6A66B] hover:text-[#E4D4B5] whitespace-nowrap"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              Confirmed · Go to Ideate →
            </button>
          )}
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
            <span className="font-mono text-[11px] text-[#E4D4B5]">
              {answeredCount}/{discoveryQuestions.length} answered
            </span>
          }
        >
          <div className="space-y-3">
            <div className="grid gap-3 md:grid-cols-2">
              {discoveryQuestions.map((q, idx) => (
                <div
                  key={q.id}
                  className="border border-[#2C2A27] bg-[#101010] p-3.5 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-0.5">
                      <div className="text-[11px] text-[#C6A66B]">
                        Q{idx + 1} · {q.targetField}
                      </div>
                      <p className="text-xs font-medium text-[#F3F0E9] leading-snug">
                        {q.question}
                      </p>
                      <p className="text-[11px] text-[#A09D96]">{q.rationale}</p>
                    </div>
                    <label className="inline-flex items-center gap-1 text-[11px] text-[#A09D96] cursor-pointer shrink-0">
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
                        className="accent-[#C6A66B]"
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
                    className="w-full border border-[#2C2A27] bg-[#1B1B1B] px-3 py-1.5 text-xs text-[#F3F0E9] disabled:opacity-40 focus:border-[#C6A66B] focus:outline-none"
                  />
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={handleGenerateFollowUps}
                className="inline-flex items-center gap-1.5 border border-[#2C2A27] px-3 py-1.5 text-xs text-[#A09D96] hover:text-[#F3F0E9]"
              >
                <RefreshCw className="h-3 w-3" />
                Regenerate Questions
              </button>
              <button
                type="button"
                onClick={handleRunGroundedResearch}
                className="inline-flex items-center gap-1.5 bg-[#C6A66B] px-4 py-1.5 text-xs font-semibold text-[#101010] hover:bg-[#E4D4B5]"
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
          className="border border-[#2C2A27] bg-[#1B1B1B] p-5 sm:p-6 space-y-5"
        >
          {brandProfile.researchDisclosure && (
            <div className="border border-[#8A6D3B] bg-[#1D1912] px-4 py-2.5 text-xs text-[#E4D4B5]">
              {brandProfile.researchDisclosure}
            </div>
          )}

          {confirmOverwriteResearch && (
            <div className="border border-[#C6A66B] bg-[#1D1912] p-4 flex flex-wrap items-center justify-between gap-4 text-xs">
              <p className="text-[#E4D4B5]">
                Manual edits detected on this profile. Overwrite synthesized fields
                with fresh research? User-provided evidence will be preserved.
              </p>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setConfirmOverwriteResearch(false)}
                  className="border border-[#2C2A27] px-3 py-1.5 text-[#A09D96]"
                >
                  Keep Manual Edits
                </button>
                <button
                  type="button"
                  onClick={() => void executeGroundedResearch()}
                  className="bg-[#C6A66B] px-4 py-1.5 font-semibold text-[#101010]"
                >
                  Confirm Refresh
                </button>
              </div>
            </div>
          )}

          {/* Profile Header + Confirm CTA Upfront */}
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#2C2A27] pb-4">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2 text-xs text-[#C6A66B]">
                <span>
                  {brandProfile.origin === 'human-authored'
                    ? 'Manual Profile'
                    : brandProfile.origin === 'hybrid'
                      ? 'Hybrid Profile (AI + Edits)'
                      : 'Grounded Brand Profile'}
                </span>
                <span aria-hidden="true">·</span>
                <span className="text-[#A09D96]">{brandProfile.modelUsed}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono text-[#E4D4B5]">
                  {brandProfile.sources.length} Web Sources ·{' '}
                  {(brandProfile.userEvidence || []).length} User Notes
                </span>
              </div>
              <h2 className="font-serif text-2xl sm:text-3xl font-medium text-[#F3F0E9]">
                {brief.primaryBrand || 'Brand Profile'}
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setEditingProfile((v) => !v)}
                className="inline-flex items-center gap-1.5 border border-[#2C2A27] bg-[#101010] px-3 py-2 text-xs text-[#E4D4B5] hover:border-[#C6A66B] whitespace-nowrap"
              >
                <PencilLine className="h-3.5 w-3.5" />
                {editingProfile ? 'Done Editing' : 'Edit'}
              </button>
              <button
                type="button"
                onClick={handleConfirmProfile}
                className="inline-flex items-center gap-2 bg-[#C6A66B] px-5 py-2 text-xs font-semibold uppercase tracking-wider text-[#101010] hover:bg-[#E4D4B5] transition-colors whitespace-nowrap"
              >
                <Sparkles className="h-3.5 w-3.5" />
                {brandProfile.confirmed
                  ? 'Continue to Ideate'
                  : 'Confirm & Continue to Ideate'}
              </button>
            </div>
          </div>

          {/* STRATEGIC SUMMARY FIRST */}
          <div className="grid gap-4 md:grid-cols-2">
            <div className="border border-[#2C2A27] bg-[#141414] p-4 space-y-1.5">
              <h3 className="text-[11px] uppercase tracking-wider text-[#C6A66B]">
                Identity & Positioning
              </h3>
              {editingProfile ? (
                <AutoGrowTextarea
                  minRows={2}
                  value={brandProfile.brandIdentity}
                  onChange={(e) =>
                    applyManualProfileUpdate({ brandIdentity: e.target.value })
                  }
                  className="w-full border border-[#2C2A27] bg-[#101010] p-2.5 text-xs text-[#F3F0E9]"
                />
              ) : (
                <p className="text-xs sm:text-sm leading-relaxed text-[#F3F0E9]">
                  {brandProfile.brandIdentity}
                </p>
              )}
            </div>

            <div className="border border-[#2C2A27] bg-[#141414] p-4 space-y-1.5">
              <h3 className="text-[11px] uppercase tracking-wider text-[#C6A66B]">
                Target Consumers
              </h3>
              {editingProfile ? (
                <AutoGrowTextarea
                  minRows={2}
                  value={brandProfile.targetConsumers}
                  onChange={(e) =>
                    applyManualProfileUpdate({ targetConsumers: e.target.value })
                  }
                  className="w-full border border-[#2C2A27] bg-[#101010] p-2.5 text-xs text-[#F3F0E9]"
                />
              ) : (
                <p className="text-xs sm:text-sm leading-relaxed text-[#F3F0E9]">
                  {brandProfile.targetConsumers || 'No consumer details entered.'}
                </p>
              )}
            </div>
          </div>

          {/* Transparent Risk, Tension & Uncertainty Strip */}
          {(brandProfile.strategicContradictions.length > 0 ||
            brandProfile.assumptions.length > 0 ||
            brandProfile.uncertainties.length > 0) && (
            <div className="flex flex-wrap items-center justify-between gap-3 border border-[#2C2A27] bg-[#141414] px-4 py-2.5 text-xs">
              <div className="flex flex-wrap items-center gap-3 text-[#E4D4B5]">
                <span className="inline-flex items-center gap-1.5">
                  <AlertCircle className="h-3.5 w-3.5 text-[#C6A66B]" />
                  {brandProfile.strategicContradictions.length} Strategic Tensions
                </span>
                <span aria-hidden="true" className="text-[#2C2A27]">
                  ·
                </span>
                <span>{brandProfile.assumptions.length} Assumptions</span>
                <span aria-hidden="true" className="text-[#2C2A27]">
                  ·
                </span>
                <span>{brandProfile.uncertainties.length} Uncertainties</span>
              </div>
              {profileTab !== 'tensions' && (
                <button
                  type="button"
                  onClick={() => setProfileTab('tensions')}
                  className="text-xs text-[#C6A66B] hover:underline"
                >
                  Inspect Tensions & Uncertainties
                </button>
              )}
            </div>
          )}

          {/* Supporting Details Tabs */}
          <div
            role="tablist"
            aria-label="Brand profile details"
            className="flex flex-wrap border-b border-[#2C2A27]"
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
                      ? 'border-[#C6A66B] text-[#F3F0E9]'
                      : 'border-transparent text-[#A09D96] hover:text-[#F3F0E9]'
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
                    <h3 className="text-xs uppercase tracking-wider text-[#C6A66B]">
                      Strategic Tensions & Creative Opportunities
                    </h3>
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
                        className="inline-flex items-center gap-1 border border-[#2C2A27] bg-[#101010] px-2.5 py-1 text-xs text-[#E4D4B5] hover:border-[#C6A66B]"
                      >
                        <Plus className="h-3 w-3 text-[#C6A66B]" />
                        Add Tension
                      </button>
                    )}
                  </div>

                  <div className="grid gap-3 md:grid-cols-2">
                    {brandProfile.strategicContradictions.map((tension, idx) => (
                      <div
                        key={tension.id}
                        className="border border-[#2C2A27] bg-[#101010] p-4 space-y-2 text-xs"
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
                                className="flex-1 border border-[#2C2A27] bg-[#1B1B1B] px-2.5 py-1.5 text-xs text-[#E4D4B5]"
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
                                className="p-1 text-[#A09D96] hover:text-[#E07A7A]"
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
                              className="w-full border border-[#2C2A27] bg-[#1B1B1B] px-2.5 py-1.5 text-[#F3F0E9]"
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
                              className="w-full border border-[#2C2A27] bg-[#1B1B1B] px-2.5 py-1.5 text-[#F3F0E9]"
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
                              className="w-full border border-[#2C2A27] bg-[#1B1B1B] px-2.5 py-1.5 text-[#E4D4B5]"
                            />
                          </div>
                        ) : (
                          <>
                            <div className="font-serif text-lg font-medium text-[#E4D4B5]">
                              {tension.tensionTitle}
                            </div>
                            <div className="text-[#A09D96]">
                              {tension.poleA} <span className="text-[#C6A66B]">vs</span>{' '}
                              {tension.poleB}
                            </div>
                            <p className="text-[#F3F0E9] leading-relaxed">
                              <span className="text-[#C6A66B]">Opportunity:</span>{' '}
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
                  <h3 className="text-xs uppercase tracking-wider text-[#C6A66B]">
                    Verified Claims & Classification
                  </h3>
                  {brandProfile.claims.length === 0 ? (
                    <p className="text-xs text-[#A09D96] border border-[#2C2A27] bg-[#101010] p-3.5">
                      No automated claims recorded yet. Attach supporting evidence in Sources & User Notes.
                    </p>
                  ) : (
                    <div className="divide-y divide-[#2C2A27] border border-[#2C2A27] bg-[#101010]">
                      {brandProfile.claims.map((c, idx) => {
                        const citedSources = c.sourceIds
                          .map((sid) => brandProfile.sources.find((s) => s.id === sid))
                          .filter((s): s is NonNullable<typeof s> => Boolean(s));
                        return (
                          <div key={idx} className="p-3 space-y-1.5 text-xs">
                            <div className="font-mono text-[11px] text-[#C6A66B]">
                              {c.classification}
                              {c.sourceIds.length > 0 && ` · ${c.sourceIds.join(', ')}`}
                            </div>
                            <p className="text-[#F3F0E9] leading-relaxed">{c.claim}</p>
                            {citedSources.length > 0 && (
                              <div className="flex flex-wrap gap-x-3 gap-y-1 pt-0.5">
                                {citedSources.map((src) => (
                                  <a
                                    key={src.id}
                                    href={src.url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    title={src.snippet || src.title}
                                    className="inline-flex items-center gap-1 text-[11px] text-[#E4D4B5] hover:text-[#C6A66B] underline underline-offset-2"
                                  >
                                    <span className="font-mono text-[#C6A66B]">[{src.id}]</span>
                                    <span>{src.domain}</span>
                                    <ExternalLink className="h-2.5 w-2.5" />
                                  </a>
                                ))}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className="lg:col-span-5 space-y-3">
                  <div className="border border-[#2C2A27] bg-[#101010] p-3.5 space-y-1.5">
                    <h3 className="text-[11px] uppercase tracking-wider text-[#C6A66B]">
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
                        className="w-full border border-[#2C2A27] bg-[#1B1B1B] p-2 text-xs text-[#F3F0E9]"
                      />
                    ) : (
                      <ul className="space-y-1 text-xs text-[#A09D96]">
                        {brandProfile.assumptions.length > 0 ? (
                          brandProfile.assumptions.map((a, i) => <li key={i}>· {a}</li>)
                        ) : (
                          <li>None listed.</li>
                        )}
                      </ul>
                    )}
                  </div>

                  <div className="border border-[#2C2A27] bg-[#101010] p-3.5 space-y-1.5">
                    <h3 className="text-[11px] uppercase tracking-wider text-[#C6A66B]">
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
                        className="w-full border border-[#2C2A27] bg-[#1B1B1B] p-2 text-xs text-[#F3F0E9]"
                      />
                    ) : (
                      <ul className="space-y-1 text-xs text-[#A09D96]">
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
                <h3 className="uppercase tracking-wider text-[#C6A66B]">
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
                    className="w-full border border-[#2C2A27] bg-[#101010] p-2.5 text-[#F3F0E9]"
                  />
                ) : (
                  <ul className="space-y-1 text-[#F3F0E9]">
                    {brandProfile.organizationalCapabilities.length > 0 ? (
                      brandProfile.organizationalCapabilities.map((cap, i) => (
                        <li key={i}>· {cap}</li>
                      ))
                    ) : (
                      <li className="text-[#A09D96]">None listed.</li>
                    )}
                  </ul>
                )}
              </div>

              <div className="space-y-2">
                <h3 className="uppercase tracking-wider text-[#C6A66B]">
                  Products & Services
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
                    className="w-full border border-[#2C2A27] bg-[#101010] p-2.5 text-[#F3F0E9]"
                  />
                ) : (
                  <ul className="space-y-1 text-[#F3F0E9]">
                    {brandProfile.productsAndServices.length > 0 ? (
                      brandProfile.productsAndServices.map((item, i) => (
                        <li key={i}>· {item}</li>
                      ))
                    ) : (
                      <li className="text-[#A09D96]">None listed.</li>
                    )}
                  </ul>
                )}
              </div>

              <div className="space-y-2">
                <h3 className="uppercase tracking-wider text-[#C6A66B]">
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
                    className="w-full border border-[#2C2A27] bg-[#101010] p-2.5 text-[#F3F0E9]"
                  />
                ) : (
                  <ul className="space-y-1 text-[#A09D96]">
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
                <h3 className="uppercase tracking-wider text-[#C6A66B]">
                  Competitors & Market Trends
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
                      className="w-full border border-[#2C2A27] bg-[#101010] px-2.5 py-1.5 text-[#F3F0E9]"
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
                      className="w-full border border-[#2C2A27] bg-[#101010] p-2.5 text-[#F3F0E9]"
                    />
                  </div>
                ) : (
                  <>
                    <p className="text-[#A09D96]">
                      Competitors:{' '}
                      <span className="text-[#F3F0E9]">
                        {brandProfile.competitors.join(', ') || 'None specified'}
                      </span>
                    </p>
                    <ul className="space-y-1 text-[#F3F0E9]">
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

              <div className="space-y-2.5 border-t border-[#2C2A27] pt-4">
                <h3 className="text-xs uppercase tracking-wider text-[#C6A66B]">
                  Google Search Grounding Sources ({brandProfile.sources.length})
                </h3>
                {brandProfile.sources.length === 0 ? (
                  <p className="text-xs text-[#A09D96]">
                    No web grounding sources attached yet.
                  </p>
                ) : (
                  <div className="grid gap-2 sm:grid-cols-2">
                    {brandProfile.sources.map((src) => (
                      <a
                        key={src.id}
                        href={src.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center justify-between gap-2 border border-[#2C2A27] bg-[#101010] px-3 py-2 text-xs hover:border-[#C6A66B] transition-colors"
                      >
                          <span className="truncate">
                            <span className="font-mono text-[#C6A66B] mr-1.5">
                              [{src.id}]
                            </span>
                            <span className="text-[#F3F0E9]">{src.title}</span>
                            <span className="text-[#A09D96] ml-1.5">({src.domain})</span>
                          </span>
                        <ExternalLink className="h-3 w-3 shrink-0 text-[#A09D96]" />
                      </a>
                    ))}
                  </div>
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

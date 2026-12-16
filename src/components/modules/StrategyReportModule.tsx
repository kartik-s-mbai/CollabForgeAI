import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronsDownUp,
  ChevronsUpDown,
  Download,
  FileText,
  Printer,
  Sparkles,
} from 'lucide-react';
import {
  countContributionsByActor,
  inferConceptIdeationMode,
} from '../../core/conceptLifecycle';
import {
  EVALUATION_RUBRIC,
  getConceptMethodologyAttribution,
  IDEATION_MODE_METADATA,
  TECHNIQUE_METADATA,
} from '../../core/rubric';
import {
  getBusinessSizeLabel,
  getBusinessSizeShortLabel,
} from '../../core/businessProfile';
import { formatPartnerPreferenceSummary } from '../../core/partnerPreference';
import { buildConsecutiveReportSections } from '../../core/reportSections';
import { calculateEvaluationScores, roundDisplayScore } from '../../core/scoring';
import { formatSourceForDisplay } from '../../core/sources';
import type {
  GroundedSource,
  SessionState,
  UserEvidenceItem,
} from '../../core/types';
import {
  buildEvaluationOverviewFindings,
  condenseToBullet,
} from '../../core/presentation';
import {
  getConceptEffectiveBrief,
  getConceptPrimaryBrand,
} from '../../core/sessionContext';
import {
  apiGenerateReportSummary,
  ApiClientError,
  isSessionAbortError,
} from '../../services/apiClient';
import { downloadTextFile } from '../../utils/storage';
import { AiLoadingPanel, ApiEstimateNotice, ErrorBanner } from '../ErrorBanner';
import { ExpandableFindingList } from '../ExpandableFinding';
import { BrandLogoPair, PartnerBrandLogo } from '../PartnerBrandLogo';
import { InlineSourceLinks, SourceCardList } from '../SourcePresentation';
import {
  ExpandablePanel,
  WorkflowFooterNav,
  WorkflowStageHeader,
} from '../WorkflowChrome';

interface StrategyReportModuleProps {
  session: SessionState;
  onSaveReportSummary: (summary: string) => void;
  onExportSessionJson: () => void;
  onGoToStudio?: () => void;
  onOpenExperimentLab?: () => void;
  onLoadDemoSession?: () => void;
}

type DossierSectionKey =
  | 'brief'
  | 'brand'
  | 'portfolio'
  | 'evaluation'
  | 'critique'
  | 'versions'
  | 'prototype'
  | 'sources';

const DEFAULT_SECTION_STATE: Record<DossierSectionKey, boolean> = {
  brief: false,
  brand: false,
  portfolio: false,
  evaluation: false,
  critique: false,
  versions: false,
  prototype: false,
  sources: false,
};

export function StrategyReportModule({
  session,
  onSaveReportSummary,
  onExportSessionJson,
  onGoToStudio,
  onOpenExperimentLab,
  onLoadDemoSession,
}: StrategyReportModuleProps) {
  const sessionIdRef = useRef(session.sessionId);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<ApiClientError | Error | string | null>(null);
  const [openSections, setOpenSections] = useState<Record<DossierSectionKey, boolean>>(
    DEFAULT_SECTION_STATE
  );
  const [isPrinting, setIsPrinting] = useState(false);

  useEffect(() => {
    sessionIdRef.current = session.sessionId;
    setLoading(false);
    setError(null);
  }, [session.sessionId]);

  useEffect(() => {
    const onBeforePrint = () => setIsPrinting(true);
    const onAfterPrint = () => setIsPrinting(false);
    window.addEventListener('beforeprint', onBeforePrint);
    window.addEventListener('afterprint', onAfterPrint);
    return () => {
      window.removeEventListener('beforeprint', onBeforePrint);
      window.removeEventListener('afterprint', onAfterPrint);
    };
  }, []);

  const allExpanded = useMemo(
    () => Object.values(openSections).every(Boolean),
    [openSections]
  );

  const toggleAllSections = () => {
    const nextVal = !allExpanded;
    setOpenSections({
      brief: nextVal,
      brand: nextVal,
      portfolio: nextVal,
      evaluation: nextVal,
      critique: nextVal,
      versions: nextVal,
      prototype: nextVal,
      sources: nextVal,
    });
  };

  const setSectionOpen = (key: DossierSectionKey, next: boolean) => {
    setOpenSections((prev) => ({ ...prev, [key]: next }));
  };

  const handlePrint = () => {
    setIsPrinting(true);
    window.setTimeout(() => {
      window.print();
    }, 60);
  };

  const activeConcepts = session.concepts.filter((c) => !c.rejected);
  const selectedConcept =
    activeConcepts.find((c) => c.id === session.activeConceptId) ||
    activeConcepts[0] ||
    null;
  const evaluation = selectedConcept
    ? session.evaluations[selectedConcept.id]
    : undefined;
  const prototype = selectedConcept
    ? session.prototypes[selectedConcept.id]
    : undefined;
  const versions = selectedConcept
    ? session.versionHistory[selectedConcept.id] || []
    : [];
  const conceptPrimaryBrand = selectedConcept
    ? getConceptPrimaryBrand(selectedConcept, session.brief.primaryBrand)
    : session.brief.primaryBrand || 'Focal Brand';
  const conceptBrief = useMemo(
    () =>
      selectedConcept
        ? getConceptEffectiveBrief(selectedConcept, session.brief)
        : session.brief,
    [selectedConcept, session.brief]
  );

  const scoreSummary = useMemo(() => {
    if (!evaluation) return null;
    try {
      return calculateEvaluationScores(evaluation.criteria, session.criterionWeights);
    } catch {
      return null;
    }
  }, [evaluation, session.criterionWeights]);

  const reportOverviewFindings = useMemo(() => {
    if (!evaluation) return { strengths: [], risks: [], actions: [] };
    return buildEvaluationOverviewFindings(evaluation);
  }, [evaluation]);

  // Deduplicated sources preserving stage membership AND grouped view by stage
  const { allSources, sourcesByStage } = useMemo(() => {
    const globalMap = new Map<string, GroundedSource & { stages: string[] }>();
    const groups: Array<{ stage: string; sources: GroundedSource[] }> = [];

    const addStage = (stageName: string, list: GroundedSource[] | undefined) => {
      if (!list || list.length === 0) return;
      const stageDedupe = new Map<string, GroundedSource>();
      for (const s of list) {
        if (!s.url) continue;
        if (!stageDedupe.has(s.url)) {
          stageDedupe.set(s.url, s);
        }
        const existing = globalMap.get(s.url);
        if (existing) {
          if (!existing.stages.includes(stageName)) existing.stages.push(stageName);
          if (!existing.snippet && s.snippet) existing.snippet = s.snippet;
        } else {
          globalMap.set(s.url, { ...s, stages: [stageName] });
        }
      }
      if (stageDedupe.size > 0) {
        groups.push({ stage: stageName, sources: Array.from(stageDedupe.values()) });
      }
    };

    addStage('Discover', session.brandProfile?.sources);
    const ideateCombined = session.concepts.flatMap((c) => c.sources || []);
    addStage('Ideate', ideateCombined);
    addStage('Evaluate', evaluation?.sources);
    addStage("Devil's Advocate", evaluation?.devilsAdvocate?.sources);

    return {
      allSources: Array.from(globalMap.values()),
      sourcesByStage: groups,
    };
  }, [session.brandProfile, session.concepts, evaluation]);

  const researchedBrands = useMemo(
    () =>
      [
        session.brief.primaryBrand,
        conceptPrimaryBrand,
        selectedConcept?.partnerBrand || '',
        ...session.concepts.map((c) => getConceptPrimaryBrand(c, session.brief.primaryBrand)),
        ...session.concepts.map((c) => c.partnerBrand),
      ].filter(Boolean),
    [session.brief.primaryBrand, conceptPrimaryBrand, selectedConcept?.partnerBrand, session.concepts]
  );

  const reportSections = useMemo(
    () =>
      buildConsecutiveReportSections({
        hasBrandProfile: Boolean(session.brandProfile),
        hasEvaluation: Boolean(selectedConcept && evaluation && scoreSummary),
        hasCritique: Boolean(evaluation?.devilsAdvocate),
        hasMultipleVersions: versions.length > 1,
        hasPrototype: Boolean(prototype),
      }),
    [session.brandProfile, selectedConcept, evaluation, scoreSummary, versions.length, prototype]
  );

  const sectionNumberOf = (key: DossierSectionKey): string =>
    reportSections.numberByKey[key] || '';

  // Distinct user-provided research, source URLs & strategic insights
  const allUserEvidence = useMemo(() => {
    const items: Array<{ scope: string; item: UserEvidenceItem }> = [];
    (session.brandProfile?.userEvidence || []).forEach((item) =>
      items.push({ scope: 'Brand Profile', item })
    );
    (selectedConcept?.userEvidence || []).forEach((item) =>
      items.push({ scope: selectedConcept?.conceptName || 'Concept', item })
    );
    return items;
  }, [session.brandProfile, selectedConcept]);

  const handleGenerateSynthesis = async () => {
    if (!conceptBrief.primaryBrand.trim() || !conceptBrief.businessObjective.trim()) {
      setError('Complete your Business Brief in Discover before generating an Executive Synthesis.');
      return;
    }
    const requestSessionId = session.sessionId;
    const targetBriefId = selectedConcept?.briefId || session.briefId;
    setError(null);
    setLoading(true);
    try {
      const res = await apiGenerateReportSummary({
        brief: conceptBrief,
        concept: selectedConcept || undefined,
        evaluation,
        sessionId: requestSessionId,
        briefId: targetBriefId,
      });
      if (sessionIdRef.current !== requestSessionId) return;
      onSaveReportSummary(res.summary);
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

  const handleExportMarkdown = () => {
    const subcriterionLines: string[] = [];
    if (evaluation && scoreSummary) {
      EVALUATION_RUBRIC.forEach((def) => {
        const crit = evaluation.criteria.find((c) => c.criterionId === def.id);
        if (!crit) return;
        subcriterionLines.push(`### ${def.label}`);
        crit.subcriteria.forEach((sub) => {
          const cited = sub.sourceIds
            .map((sid) => evaluation.sources.find((s) => s.id === sid))
            .filter((s): s is GroundedSource => Boolean(s))
            .map((s) => {
              const d = formatSourceForDisplay(s);
              return `[${d.id}: ${d.displayTitle} [${d.sourceCategory}]${d.publisherLabel ? ` · ${d.publisherLabel}` : ''}${d.publicationDate ? ` (${d.publicationDate})` : ''} | ${d.href}]`;
            })
            .join(', ');
          const eqLine = sub.evidenceQuality
            ? `\n  Evidence Quality (${sub.evidenceQuality.overallStrength}${sub.evidenceQuality.highScoreCappedByEvidence ? ', high score capped' : ''}): ${sub.evidenceQuality.summary}`
            : '';
          subcriterionLines.push(
            `- **${sub.subcriterionLabel}** | Rating: ${
              sub.rating === null ? 'N/A' : `${sub.rating}/4`
            } | Evidence: ${sub.evidenceClassification}\n  Reasoning: ${
              sub.explanation
            }\n  Supporting Evidence: ${sub.supportingEvidence}${eqLine}${
              cited ? `\n  Citations: ${cited}` : ''
            }`
          );
        });
        subcriterionLines.push('');
      });
    }

    let mdSectionIndex = 0;
    const nextMdNum = () => ++mdSectionIndex;

    const advocateLines: string[] = [];
    if (evaluation?.devilsAdvocate) {
      const da = evaluation.devilsAdvocate;
      advocateLines.push(`## ${nextMdNum()}. Strategic Devil's Advocate Critique`);
      if (da.researchDisclosure) {
        advocateLines.push(`> Disclosure: ${da.researchDisclosure}`);
      }
      advocateLines.push(
        `### Case FOR Proceeding`,
        ...da.strongestArgumentsFor.map((a) => `- ${a}`),
        '',
        `### Case AGAINST Proceeding`,
        ...da.strongestArgumentsAgainst.map((a) => `- ${a}`),
        '',
        `### Adversarial Sources (${da.sources.length})`,
        ...(da.sources.length > 0
          ? da.sources.map((s) => {
              const d = formatSourceForDisplay(s, { researchedBrands });
              return `- [${d.id} · ${d.sourceCategory}] ${d.displayTitle}${d.publisherLabel ? ` (${d.publisherLabel})` : ''}${d.publicationDate ? ` · ${d.publicationDate}` : ''} | ${d.href}`;
            })
          : ['None retrieved.']),
        ''
      );
    }

    const originalityMd = selectedConcept?.originalityAssessment
      ? `\n\nOriginality & Precedent Check (${selectedConcept.originalityAssessment.searchStatus}): ${
          selectedConcept.originalityAssessment.searchStatus === 'no-precedent-found'
            ? 'No comparable precedent found in the available search results (absence of retrieved precedent does not prove global novelty).'
            : `${selectedConcept.originalityAssessment.closestComparable}. Differences: ${selectedConcept.originalityAssessment.meaningfulDifferences}. Uncertainty: ${selectedConcept.originalityAssessment.remainingUncertainty}`
        }`
      : '';

    const selectedAttr = selectedConcept
      ? getConceptMethodologyAttribution(selectedConcept)
      : null;

    // Reset counter so top-level sections are numbered strictly 1, 2, 3...
    mdSectionIndex = 0;
    const numBrief = nextMdNum();
    const numConcept = nextMdNum();
    const numEval = nextMdNum();
    const numAdvocate = evaluation?.devilsAdvocate ? nextMdNum() : null;
    const numUserEv = nextMdNum();
    const numSources = nextMdNum();

    const numberedAdvocateLines =
      numAdvocate !== null && advocateLines.length > 0
        ? [`## ${numAdvocate}. Strategic Devil's Advocate Critique`, ...advocateLines.slice(1)]
        : [];

    const partnerSummary = formatPartnerPreferenceSummary(session.brief);

    const lines: string[] = [
      `# CollabForgeAI: Strategic Collaboration Report`,
      `Platform: CollabForgeAI | Generated: ${new Date().toISOString()}`,
      `Focal Brand: ${session.brief.primaryBrand || 'Unspecified'}`,
      `Preferred Partner: ${partnerSummary.label}`,
      ...(session.isDemoSession
        ? [`> PROVENANCE NOTICE: Saved Demonstration Data (Not Live Web Research).`]
        : []),
      '',
      `## Executive Synthesis`,
      session.reportSummary || 'Not yet generated.',
      '',
      `## ${numBrief}. Business Brief`,
      `- Preferred Partner: ${partnerSummary.label}`,
      `- Objective: ${session.brief.businessObjective}`,
      `- Target Audience: ${session.brief.targetAudienceUnknown ? 'Unknown' : session.brief.targetAudience}`,
      `- Geographic Market: ${session.brief.geographicMarketUnknown ? 'Unknown' : session.brief.geographicMarket}`,
      ...(getBusinessSizeLabel(session.brief.businessSize)
        ? [`- Business Size: ${getBusinessSizeLabel(session.brief.businessSize)}`]
        : []),
      `- Estimated Collaboration Budget: ${session.brief.budgetRange || 'Unknown'} (${session.brief.budgetFlexibility})`,
      ...(session.brief.availableResources?.trim()
        ? [`- Available Resources: ${session.brief.availableResources.trim()}`]
        : []),
      ...(session.brief.operationalConstraints?.trim()
        ? [`- Operational Constraints: ${session.brief.operationalConstraints.trim()}`]
        : []),
      `- Time Requirements: ${session.brief.timeRequirements || 'Unspecified'}`,
      `- Risk Tolerance: ${session.brief.riskTolerance}`,
      `- Constraints: ${session.brief.brandValuesAndConstraints}`,
      ...(session.brief.manualBusinessOverview?.trim()
        ? [
            `- User-Provided Business Overview (distinct from verified web citations): ${session.brief.manualBusinessOverview.trim()}`,
          ]
        : []),
      '',
      `## ${numConcept}. Selected Collaboration Concept (Hypothetical)`,
      selectedConcept && selectedAttr
        ? `**${selectedConcept.conceptName}** (${conceptPrimaryBrand} × ${selectedConcept.partnerBrand}) | Creativity Methodology: ${selectedAttr.methodologyLabel}${
            selectedAttr.creativeMechanism
              ? ` | Creative Mechanism: ${selectedAttr.creativeMechanism}`
              : ''
          } | Origin: ${IDEATION_MODE_METADATA[inferConceptIdeationMode(selectedConcept)].shortLabel} | Human contributions: ${countContributionsByActor(selectedConcept).human} | AI contributions: ${countContributionsByActor(selectedConcept).ai}\n${selectedConcept.description}${
            selectedConcept.partnerReplacementCheck
              ? `\n\nPartner Replacement Check: ${selectedConcept.partnerReplacementCheck.assessmentSummary}`
              : ''
          }${originalityMd}`
        : 'No concept selected.',
      '',
      `## ${numEval}. Evaluation Summary (${scoreSummary?.rubricVersion || 'v1.0.0'})`,
      scoreSummary
        ? `- Model Audit: ${evaluation?.modelUsed || 'N/A'}\n- Assessment Status: ${
            scoreSummary.overallStatus === 'complete'
              ? 'Complete'
              : 'Provisional: Incomplete Assessment'
          }\n- ${
            scoreSummary.overallStatus === 'complete'
              ? `Overall Score: ${roundDisplayScore(scoreSummary.overallScore)} / 100`
              : `Provisional Weighted Index: ${
                  scoreSummary.provisionalWeightedIndex !== null
                    ? `${roundDisplayScore(scoreSummary.provisionalWeightedIndex)} / 100 (partial, not a definitive overall score)`
                    : 'Incomplete'
                }`
          }\n- Subcriteria Assessed: ${scoreSummary.ratedSubcriteriaCount}/${scoreSummary.totalSubcriteriaCount}\n- Fully Assessed Criterion Weight: ${scoreSummary.completeWeightCoveragePct.toFixed(0)}%\n- Evidence Confidence: ${evaluation?.confidence.level}${
            evaluation?.researchLimitedDisclosure
              ? `\n- Research Disclosure: ${evaluation.researchLimitedDisclosure}`
              : ''
          }${
            evaluation?.needsReassessment
              ? '\n- Note: REASSESSMENT REQUIRED (concept modified after evaluation)'
              : ''
          }`
        : 'No formal evaluation recorded.',
      '',
      ...subcriterionLines,
      ...numberedAdvocateLines,
      `## ${numUserEv}. User-Provided Research, URLs & Strategic Insights`,
      ...(allUserEvidence.length > 0
        ? allUserEvidence.map(
            (e, i) =>
              `${i + 1}. [${e.scope} · ${e.item.insightType}] ${e.item.title}: ${e.item.summary}${e.item.url ? ` (${e.item.url})` : ''}`
          )
        : ['None recorded.']),
      '',
      `## ${numSources}. Independently Researched Grounding Sources (Google Search)`,
      ...(allSources.length > 0
        ? allSources.map((s, i) => {
            const d = formatSourceForDisplay(s, { researchedBrands });
            return `${i + 1}. [${d.id} · ${s.stages.join(', ')} · ${d.sourceCategory}] ${d.displayTitle}${d.publisherLabel ? ` (${d.publisherLabel})` : ''}${d.publicationDate ? ` · ${d.publicationDate}` : ''} | ${d.href}${
              d.snippet ? `\n   Excerpt: ${d.snippet}` : ''
            }`;
          })
        : ['None recorded.']),
    ];
    downloadTextFile(
      `collabforgeai-report-${(session.brief.primaryBrand || 'brief').toLowerCase().replace(/\s+/g, '-')}.md`,
      lines.join('\n'),
      'text/markdown;charset=utf-8'
    );
  };

  const jumpLinks = [
    { href: '#exec-summary', label: 'Executive Summary' },
    ...reportSections.sections.map((sec) => ({
      href: `#${sec.anchorId}`,
      label: sec.jumpLabel,
    })),
  ];

  const isSectionOpen = (key: DossierSectionKey) =>
    isPrinting ? true : openSections[key];

  return (
    <div className="space-y-5">
      <div className="no-print space-y-3">
        <WorkflowStageHeader
          stageLabel="Stage 06 · Report"
          title="Strategic Collaboration Report"
          description="Executive synthesis upfront with expandable consulting dossier sections for brief constraints, 18-subcriterion scoring, Devil's Advocate critique, service blueprint roadmap, and stage-grouped citations."
          nextActionHint={
            session.reportSummary
              ? 'Review the Executive Summary below, expand any dossier section, or export Markdown / JSON / PDF.'
              : 'Generate an Executive Summary anchored in verified session findings, or print/export directly.'
          }
          rightControls={
            <>
              <button
                type="button"
                onClick={handleGenerateSynthesis}
                disabled={loading}
                className="inline-flex items-center gap-2 bg-[var(--cf-gold)] px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-[var(--cf-gold-on-bg)] hover:bg-[var(--cf-gold-hover)] disabled:opacity-50 whitespace-nowrap"
              >
                <Sparkles className="h-3.5 w-3.5" />
                {session.reportSummary ? 'Refresh Executive Summary' : 'Generate Executive Summary'}
              </button>
              <button
                type="button"
                onClick={toggleAllSections}
                className="inline-flex items-center gap-1.5 border border-[var(--cf-border)] bg-[var(--cf-surface)] px-3.5 py-2.5 text-xs text-[var(--cf-text)] hover:border-[var(--cf-gold)] whitespace-nowrap"
              >
                {allExpanded ? (
                  <>
                    <ChevronsDownUp className="h-3.5 w-3.5 text-[var(--cf-gold-text)]" />
                    Collapse Dossier Sections
                  </>
                ) : (
                  <>
                    <ChevronsUpDown className="h-3.5 w-3.5 text-[var(--cf-gold-text)]" />
                    Expand All Dossier Sections
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={handlePrint}
                className="inline-flex items-center gap-1.5 border border-[var(--cf-border)] bg-[var(--cf-surface)] px-3.5 py-2.5 text-xs text-[var(--cf-text)] hover:border-[var(--cf-gold)] whitespace-nowrap"
              >
                <Printer className="h-3.5 w-3.5 text-[var(--cf-gold-text)]" />
                Print / PDF
              </button>
              <button
                type="button"
                onClick={handleExportMarkdown}
                className="inline-flex items-center gap-1.5 border border-[var(--cf-border)] bg-[var(--cf-surface)] px-3.5 py-2.5 text-xs text-[var(--cf-text)] hover:border-[var(--cf-gold)] whitespace-nowrap"
              >
                <FileText className="h-3.5 w-3.5 text-[var(--cf-gold-text)]" />
                Markdown
              </button>
              <button
                type="button"
                onClick={onExportSessionJson}
                className="inline-flex items-center gap-1.5 border border-[var(--cf-border)] bg-[var(--cf-surface)] px-3.5 py-2.5 text-xs text-[var(--cf-text)] hover:border-[var(--cf-gold)] whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5 text-[var(--cf-gold-text)]" />
                JSON
              </button>
            </>
          }
        />

        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--cf-border)] pb-2.5">
          <nav
            aria-label="Report sections"
            className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs"
          >
            <span className="text-[11px] uppercase tracking-wider text-[var(--cf-text-muted)]">
              Sections:
            </span>
            {jumpLinks.map((link) => (
              <a
                key={link.href}
                href={link.href}
                className="text-xs text-[var(--cf-gold-soft-text)] hover:text-[var(--cf-gold-text)] transition-colors whitespace-nowrap"
              >
                {link.label}
              </a>
            ))}
          </nav>
          <ApiEstimateNotice action="report-summary" compact />
        </div>
      </div>

      {error && (
        <div className="no-print">
          <ErrorBanner
            error={error}
            onRetry={handleGenerateSynthesis}
            onLoadDemoSession={onLoadDemoSession}
            onDismiss={() => setError(null)}
          />
        </div>
      )}

      {loading && (
        <div className="no-print">
          <AiLoadingPanel
            title="Synthesizing Executive Report Summary"
            stageDescription="Drafting an impartial consulting synthesis anchored strictly in verified session findings, scores, and limitations."
          />
        </div>
      )}

      {/* Printable Report Document */}
      <article className="print-report border border-[var(--cf-border)] bg-[var(--cf-surface)] p-5 sm:p-8 space-y-6">
        {/* Document Masthead */}
        <header className="border-b border-[var(--cf-border)] pb-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-4 text-xs text-[var(--cf-gold-text)]">
            <span className="uppercase tracking-[0.2em] font-semibold">
              CollabForgeAI · Strategic Collaboration Dossier
            </span>
            <span className="font-mono text-[var(--cf-text-muted)]">
              Generated {new Date().toLocaleDateString()}
            </span>
          </div>
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1.5 min-w-0">
              <h2 className="font-serif text-3xl sm:text-4xl font-medium text-[var(--cf-text)]">
                {session.brief.primaryBrand || 'Untitled Brand'}: Strategic Partnership Evaluation
              </h2>
              {selectedConcept && (
                <p className="text-xs text-[var(--cf-text-muted)]">
                  Featured Hypothetical Concept: <span className="text-[var(--cf-text)] font-medium">{selectedConcept.conceptName}</span> · v
                  {selectedConcept.versionNumber} ·{' '}
                  {IDEATION_MODE_METADATA[inferConceptIdeationMode(selectedConcept)].shortLabel}{' '}
                  · Human: {countContributionsByActor(selectedConcept).human} / AI:{' '}
                  {countContributionsByActor(selectedConcept).ai}
                </p>
              )}
            </div>
            {selectedConcept ? (
              <BrandLogoPair
                primaryBrand={conceptPrimaryBrand}
                partnerBrand={selectedConcept.partnerBrand}
                sources={allSources}
                size="md"
                showDisclaimerHint
              />
            ) : session.brief.primaryBrand ? (
              <PartnerBrandLogo
                brandName={session.brief.primaryBrand}
                sources={allSources}
                size="lg"
                showName
              />
            ) : null}
          </div>
          {session.isDemoSession && (
            <p className="text-xs border border-[var(--cf-warn-border)] bg-[var(--cf-warn-bg)] px-3 py-1.5 text-[var(--cf-warn-text)] inline-block">
              Saved Demonstration Data (Not Live Web Research)
            </p>
          )}
        </header>

        {/* Upfront Executive Summary Card */}
        <section id="exec-summary" className="print-break-avoid space-y-4 scroll-mt-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-serif text-2xl font-medium text-[var(--cf-text)]">
              Executive Summary
            </h3>
            {scoreSummary && (
              <span
                className={`border px-2.5 py-1 text-[11px] font-semibold ${
                  scoreSummary.overallStatus === 'complete'
                    ? 'border-[var(--cf-ok-border)] bg-[var(--cf-ok-bg)] text-[var(--cf-ok-text)]'
                    : 'border-[var(--cf-warn-border)] bg-[var(--cf-warn-bg)] text-[var(--cf-warn-text)]'
                }`}
              >
                {scoreSummary.overallStatus === 'complete'
                  ? 'Complete Assessment'
                  : 'Provisional: Incomplete Assessment'}
              </span>
            )}
          </div>

          {/* Key Quantitative & Provenance Metrics */}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 text-xs">
            <div className="print-subtle-box border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] p-4">
              <div className="text-[var(--cf-text-muted)]">
                {scoreSummary?.overallStatus === 'complete'
                  ? 'Overall Score'
                  : 'Provisional Weighted Index'}
              </div>
              <div className="font-mono text-2xl font-medium text-[var(--cf-gold-text)] mt-1 tabular-nums">
                {scoreSummary
                  ? scoreSummary.overallStatus === 'complete'
                    ? `${roundDisplayScore(scoreSummary.overallScore)}/100`
                    : scoreSummary.provisionalWeightedIndex !== null
                      ? `${roundDisplayScore(scoreSummary.provisionalWeightedIndex)}/100`
                      : 'Incomplete'
                  : 'Not Scored'}
              </div>
              {scoreSummary && (
                <div className="text-[11px] text-[var(--cf-text-muted)] mt-0.5">
                  {scoreSummary.ratedSubcriteriaCount}/{scoreSummary.totalSubcriteriaCount}{' '}
                  subcriteria assessed
                </div>
              )}
            </div>

            <div className="print-subtle-box border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] p-4">
              <div className="text-[var(--cf-text-muted)]">Evidence Confidence</div>
              <div className="font-serif text-xl font-medium text-[var(--cf-text)] mt-1">
                {evaluation?.confidence.level || 'Unassessed'}
              </div>
              <div className="text-[11px] text-[var(--cf-text-muted)] mt-0.5">
                {allSources.length} unique grounding sources
              </div>
            </div>

            <div className="print-subtle-box border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] p-4">
              <div className="text-[var(--cf-text-muted)]">Portfolio & Versions</div>
              <div className="font-mono text-xl font-medium text-[var(--cf-text)] mt-1 tabular-nums">
                {activeConcepts.length} active
              </div>
              <div className="text-[11px] text-[var(--cf-text-muted)] mt-0.5">
                {versions.length} concept version{versions.length === 1 ? '' : 's'}
              </div>
            </div>

            <div className="print-subtle-box border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] p-4">
              <div className="text-[var(--cf-text-muted)]">Prototype & Roadmap</div>
              <div className="font-serif text-lg font-medium text-[var(--cf-text)] mt-1">
                {prototype ? `${prototype.implementationRoadmap.length} Launch Phases` : 'Pending Studio'}
              </div>
              <div className="text-[11px] text-[var(--cf-text-muted)] mt-0.5">
                {prototype ? `${prototype.customerJourney.length}-stage service blueprint` : 'Build in Prototype tab'}
              </div>
            </div>
          </div>

          {/* Synthesized Prose Overview */}
          <div className="print-subtle-box border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] p-5 text-sm leading-relaxed text-[var(--cf-text)] whitespace-pre-line">
            {session.reportSummary ||
              'Executive narrative synthesis has not been generated yet. Click "Generate Executive Summary" above to synthesize verified session findings, or inspect the structured dossier highlights below.'}
          </div>

          {/* Upfront Individually Expandable Strengths, Risks & Validation Highlights */}
          {(evaluation || prototype) && (
            <div className="grid gap-4 md:grid-cols-3 text-xs">
              <div className="print-subtle-box border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] p-4">
                <ExpandableFindingList
                  title="Top Strategic Strengths"
                  tone="positive"
                  findings={reportOverviewFindings.strengths}
                  defaultExpandAll={isPrinting}
                  emptyText="Evaluate concept to summarize strengths."
                />
              </div>

              <div className="print-subtle-box border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] p-4">
                <ExpandableFindingList
                  title="Major Risks & Weaknesses"
                  tone="risk"
                  findings={reportOverviewFindings.risks}
                  defaultExpandAll={isPrinting}
                  emptyText="Evaluate concept to summarize risks."
                />
              </div>

              <div className="print-subtle-box border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] p-4">
                <ExpandableFindingList
                  title="Validation & Feasibility Focus"
                  tone="neutral"
                  findings={
                    reportOverviewFindings.actions.length > 0
                      ? reportOverviewFindings.actions
                      : prototype
                        ? [
                            {
                              id: 'report-proto-start',
                              categoryLabel: 'Roadmap Start',
                              severity: 'info',
                              summary: condenseToBullet(
                                `${prototype.implementationRoadmap[0]?.phase || 'Pilot Phase'} (${prototype.implementationRoadmap[0]?.timeframe || 'TBD'})`,
                                18
                              ),
                              reasoning:
                                prototype.implementationRoadmap[0]?.milestones.join(' · '),
                            },
                          ]
                        : []
                  }
                  defaultExpandAll={isPrinting}
                  emptyText="Run evaluation or build prototype for validation tests."
                />
              </div>
            </div>
          )}
        </section>

        {/* Collapsible Supporting Dossier */}
        <div className="space-y-3 border-t border-[var(--cf-border)] pt-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-serif text-xl font-medium text-[var(--cf-text)]">
              Detailed Consulting Dossier
            </h3>
            <span className="no-print text-[11px] text-[var(--cf-text-muted)]">
              Expand individual sections below or click “Expand All Dossier Sections” for full review. All sections auto-expand when printing.
            </span>
          </div>

          {/* Business Brief */}
          <div id="brief-section" className="scroll-mt-6">
            {(() => {
              const briefPartnerSummary = formatPartnerPreferenceSummary(session.brief);
              const businessSizeShort = getBusinessSizeShortLabel(session.brief.businessSize);
              const businessSizeFull = getBusinessSizeLabel(session.brief.businessSize);
              return (
                <ExpandablePanel
                  title={`${sectionNumberOf('brief')}. Confirmed Business Brief & Constraints`}
                  subtitle={`${session.brief.primaryBrand || 'Brand'}${businessSizeShort ? ` (${businessSizeShort})` : ''}${briefPartnerSummary.activePartner ? ` × ${briefPartnerSummary.activePartner} (${briefPartnerSummary.shortLabel})` : ''} · ${session.brief.riskTolerance} risk · ${session.brief.budgetRange || 'Budget open'}${session.brief.timeRequirements ? ` · Timeline: ${session.brief.timeRequirements}` : ''}`}
                  open={isSectionOpen('brief')}
                  onOpenChange={(next) => setSectionOpen('brief', next)}
                >
                  <dl className="grid gap-4 sm:grid-cols-2 text-xs">
                    <div className="print-subtle-box border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] p-4">
                      <dt className="text-[var(--cf-gold-text)] font-medium mb-1">Business Objective</dt>
                      <dd className="text-[var(--cf-text)] leading-relaxed">
                        {session.brief.businessObjective || 'Not specified'}
                      </dd>
                    </div>
                    <div
                      data-testid="report-brief-partner"
                      className="print-subtle-box border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] p-4"
                    >
                      <dt className="text-[var(--cf-gold-text)] font-medium mb-1">
                        Preferred Partner &amp; Discovery Mode
                      </dt>
                      <dd className="text-[var(--cf-text)] leading-relaxed">
                        {briefPartnerSummary.label}
                      </dd>
                    </div>
                    <div className="print-subtle-box border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] p-4">
                      <dt className="text-[var(--cf-gold-text)] font-medium mb-1">Target Audience &amp; Market</dt>
                      <dd className="text-[var(--cf-text)] leading-relaxed">
                        {session.brief.targetAudienceUnknown
                          ? 'Audience marked Unknown'
                          : session.brief.targetAudience || 'Not specified'}{' '}
                        ·{' '}
                        {session.brief.geographicMarketUnknown
                          ? 'Market marked Unknown'
                          : session.brief.geographicMarket || 'Not specified'}
                      </dd>
                    </div>
                    <div className="print-subtle-box border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] p-4">
                      <dt className="text-[var(--cf-gold-text)] font-medium mb-1">
                        {businessSizeFull
                          ? 'Business Size, Budget & Risk Posture'
                          : 'Budget, Timeline & Risk Posture'}
                      </dt>
                      <dd className="text-[var(--cf-text)] leading-relaxed">
                        {businessSizeFull ? `${businessSizeFull} · ` : ''}
                        {session.brief.budgetRange || 'Unknown'} ({session.brief.budgetFlexibility}) · Risk:{' '}
                        {session.brief.riskTolerance} · Format: {session.brief.collaborationType}
                        {session.brief.timeRequirements
                          ? ` · Timeline: ${session.brief.timeRequirements}`
                          : ''}
                      </dd>
                    </div>
                    {(session.brief.availableResources?.trim() ||
                      session.brief.operationalConstraints?.trim()) && (
                      <>
                        {session.brief.availableResources?.trim() && (
                          <div
                            data-testid="report-available-resources"
                            className="print-subtle-box border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] p-4"
                          >
                            <dt className="text-[var(--cf-gold-text)] font-medium mb-1">
                              Available Resources &amp; Capabilities
                            </dt>
                            <dd className="text-[var(--cf-text)] leading-relaxed">
                              {session.brief.availableResources}
                            </dd>
                          </div>
                        )}
                        {session.brief.operationalConstraints?.trim() && (
                          <div
                            data-testid="report-operational-constraints"
                            className="print-subtle-box border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] p-4"
                          >
                            <dt className="text-[var(--cf-gold-text)] font-medium mb-1">
                              Operational Constraints
                            </dt>
                            <dd className="text-[var(--cf-text)] leading-relaxed">
                              {session.brief.operationalConstraints}
                            </dd>
                          </div>
                        )}
                      </>
                    )}
                    {session.brief.manualBusinessOverview?.trim() && (
                      <div
                        data-testid="report-manual-business-overview"
                        className="print-subtle-box border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] p-4 sm:col-span-2"
                      >
                        <dt className="text-[var(--cf-gold-soft-text)] font-medium mb-1">
                          User-Provided Business Information (Distinct from Verified Web Sources)
                        </dt>
                        <dd className="text-[var(--cf-text)] leading-relaxed">
                          {session.brief.manualBusinessOverview}
                        </dd>
                      </div>
                    )}
                    <div className="print-subtle-box border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] p-4 sm:col-span-2">
                      <dt className="text-[var(--cf-gold-text)] font-medium mb-1">
                        Brand Values &amp; Non-Negotiables
                      </dt>
                      <dd className="text-[var(--cf-text)] leading-relaxed">
                        {session.brief.brandValuesAndConstraints || 'None specified'}
                      </dd>
                    </div>
                  </dl>
                </ExpandablePanel>
              );
            })()}
          </div>

          {/* Brand Intelligence */}
          {session.brandProfile && (
            <div id="brand-section" className="scroll-mt-6">
              <ExpandablePanel
                title={`${sectionNumberOf('brand')}. Brand Intelligence & Strategic Contradictions`}
                subtitle={`${session.brandProfile.strategicContradictions.length} strategic tensions · Model: ${session.brandProfile.modelUsed}`}
                open={isSectionOpen('brand')}
                onOpenChange={(next) => setSectionOpen('brand', next)}
              >
                <div className="space-y-4">
                  <p className="text-sm leading-relaxed text-[var(--cf-text)]">
                    {session.brandProfile.brandIdentity}
                  </p>
                  {session.brandProfile.strategicContradictions.length > 0 && (
                    <div className="grid gap-3 md:grid-cols-2">
                      {session.brandProfile.strategicContradictions.map((t) => (
                        <div
                          key={t.id}
                          className="print-subtle-box border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] p-4 text-xs space-y-1"
                        >
                          <div className="font-medium text-[var(--cf-gold-soft-text)]">
                            {t.tensionTitle}
                          </div>
                          <div className="text-[var(--cf-text-muted)]">
                            {t.poleA} vs {t.poleB}
                          </div>
                          <div className="text-[var(--cf-text)] pt-1">
                            Opportunity: {t.creativeOpportunity}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </ExpandablePanel>
            </div>
          )}

          {/* Ideation Methodology & Portfolio */}
          <div id="portfolio-section" className="scroll-mt-6">
            <ExpandablePanel
              title={`${sectionNumberOf('portfolio')}. Ideation Methodology & Portfolio (${session.concepts.length})`}
              subtitle={session.selectedTechniques
                .map((t) => TECHNIQUE_METADATA[t]?.shortLabel || t)
                .join(' + ')}
              open={isSectionOpen('portfolio')}
              onOpenChange={(next) => setSectionOpen('portfolio', next)}
            >
              <div className="space-y-4">
                <p className="text-xs text-[var(--cf-text-secondary)]">
                  Methodologies applied:{' '}
                  {session.selectedTechniques
                    .map((t) => TECHNIQUE_METADATA[t]?.label || t)
                    .join(', ')}
                  . {session.techniqueRationale}
                </p>
                {session.concepts.length === 0 ? (
                  <p className="text-xs text-[var(--cf-text-muted)]">
                    No concepts recorded in this session yet.
                  </p>
                ) : (
                  <div className="divide-y divide-[var(--cf-border)] border border-[var(--cf-border)]">
                    {session.concepts.map((c) => {
                      const mode = inferConceptIdeationMode(c);
                      const contribs = countContributionsByActor(c);
                      const attr = getConceptMethodologyAttribution(c);
                      return (
                        <div key={c.id} className="p-4 text-xs space-y-1.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-medium text-[var(--cf-text)]">
                              {c.conceptName} ({c.partnerBrand})
                            </span>
                            <span className="text-[var(--cf-gold-text)] font-mono">
                              {IDEATION_MODE_METADATA[mode].shortLabel} · H:{contribs.human}/AI:
                              {contribs.ai} · {c.riskTier} · {c.collaborationType} ·{' '}
                              {c.rejected
                                ? 'Rejected'
                                : c.id === selectedConcept?.id
                                  ? 'Featured'
                                  : 'Active'}
                            </span>
                          </div>
                          <p className="text-[var(--cf-text-secondary)]">{c.description}</p>
                          <p className="text-[11px] text-[var(--cf-gold-soft-text)]">
                            Creativity Methodology: {attr.methodologyLabel}
                            {attr.creativeMechanism
                              ? ` · Creative Mechanism: ${attr.creativeMechanism}`
                              : ''}
                          </p>
                          {c.partnerReplacementCheck && (
                            <p className="text-[11px] text-[var(--cf-text-muted)]">
                              Partner Replacement Check: {c.partnerReplacementCheck.assessmentSummary}
                            </p>
                          )}
                          {c.originalityAssessment && (
                            <p className="text-[11px] text-[var(--cf-text-muted)]">
                              Originality &amp; Precedent Check:{' '}
                              {c.originalityAssessment.searchStatus === 'no-precedent-found'
                                ? 'No comparable precedent found in the available search results.'
                                : c.originalityAssessment.searchStatus === 'search-unavailable'
                                  ? 'Search unavailable; precedent status unverified.'
                                  : `${c.originalityAssessment.closestComparable} (Differences: ${c.originalityAssessment.meaningfulDifferences})`}
                            </p>
                          )}
                          {c.rejected && c.rejectionReason && (
                            <p className="text-[var(--cf-danger-text)]">
                              Rejection note: {c.rejectionReason}
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </ExpandablePanel>
          </div>

          {/* Full Evaluation Rubric, Conditional Feasibility, Validation Plan & Funnel */}
          {selectedConcept && evaluation && scoreSummary && (
            <div id="eval-section" className="scroll-mt-6">
              <ExpandablePanel
                title={`${sectionNumberOf('evaluation')}. Evidence-Based Evaluation & 18-Subcriterion Rubric Dossier`}
                subtitle={`Rubric ${scoreSummary.rubricVersion} · Model: ${evaluation.modelUsed} · ${scoreSummary.ratedSubcriteriaCount}/${scoreSummary.totalSubcriteriaCount} assessed`}
                open={isSectionOpen('evaluation')}
                onOpenChange={(next) => setSectionOpen('evaluation', next)}
              >
                <div className="space-y-5">
                  {evaluation.needsReassessment && (
                    <div className="border border-[var(--cf-warn-border)] bg-[var(--cf-warn-bg)] p-3 text-xs text-[var(--cf-warn-text)]">
                      Reassessment Required: Concept specification or user evidence was manually revised after this v{evaluation.versionNumber} evaluation was recorded.
                    </div>
                  )}

                  <div className="print-subtle-box border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] p-4 text-xs space-y-2">
                    <div className="flex flex-wrap justify-between gap-4">
                      <span className="text-[var(--cf-text-secondary)]">
                        Rubric {scoreSummary.rubricVersion} · Audit Model:{' '}
                        <span className="font-mono text-[var(--cf-text)]">
                          {evaluation.modelUsed}
                        </span>{' '}
                        · {scoreSummary.completeWeightCoveragePct.toFixed(0)}% complete weight
                      </span>
                      <span className="font-mono font-semibold text-[var(--cf-gold-text)]">
                        {scoreSummary.overallStatus === 'complete'
                          ? `Overall Score: ${roundDisplayScore(scoreSummary.overallScore)} / 100`
                          : `Provisional: Incomplete Assessment (${
                              scoreSummary.provisionalWeightedIndex !== null
                                ? `Provisional Index ${roundDisplayScore(scoreSummary.provisionalWeightedIndex)}/100`
                                : 'N/A'
                            })`}
                      </span>
                    </div>
                    <p className="text-[var(--cf-text-secondary)]">
                      Evidence Confidence:{' '}
                      <strong className="text-[var(--cf-text)]">
                        {evaluation.confidence.level}
                      </strong>
                      : {evaluation.confidence.explanation}
                    </p>
                  </div>

                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-[var(--cf-border)] text-[var(--cf-text-muted)]">
                        <th className="py-2 pr-4">Criterion</th>
                        <th className="py-2 px-3 text-right">Weight</th>
                        <th className="py-2 px-3 text-right">Rated</th>
                        <th className="py-2 pl-3 text-right">Score</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--cf-border)]">
                      {scoreSummary.criterionResults.map((cr) => (
                        <tr key={cr.criterionId}>
                          <td className="py-2.5 pr-4 font-medium text-[var(--cf-text)]">
                            {cr.criterionLabel}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[var(--cf-text-muted)]">
                            {cr.normalizedWeight.toFixed(1)}%
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[var(--cf-text-muted)]">
                            {cr.ratedCount}/3
                          </td>
                          <td className="py-2.5 pl-3 text-right font-mono tabular-nums text-[var(--cf-gold-text)]">
                            {cr.status === 'complete'
                              ? roundDisplayScore(cr.completeScore)
                              : cr.status === 'provisional'
                                ? `Provisional ${roundDisplayScore(cr.provisionalScore)}`
                                : 'N/A'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>

                  {evaluation.researchLimitedDisclosure && (
                    <div className="border border-[var(--cf-warn-border)] bg-[var(--cf-warn-bg)] p-3 text-xs text-[var(--cf-warn-text)]">
                      {evaluation.researchLimitedDisclosure}
                    </div>
                  )}

                  {evaluation.conditionalFeasibility && (
                    <div className="border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] p-4 space-y-2 text-xs">
                      <div className="font-semibold text-[var(--cf-gold-text)]">
                        Conditional Feasibility Assessment
                      </div>
                      <p className="text-[var(--cf-text)]">
                        {evaluation.conditionalFeasibility.verifiedVsProposedCapabilities}
                      </p>
                      <p className="text-[var(--cf-text-secondary)]">
                        {evaluation.conditionalFeasibility.budgetFitNote}
                      </p>
                    </div>
                  )}

                  {evaluation.strategicValidationPlan && (
                    <div className="border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] p-4 space-y-2 text-xs">
                      <div className="font-semibold text-[var(--cf-gold-text)]">
                        Strategic Validation Plan & Success Thresholds
                      </div>
                      <ul className="space-y-1.5 text-[var(--cf-text-secondary)]">
                        {evaluation.strategicValidationPlan.lowCostValidationTests.map(
                          (t, idx) => (
                            <li key={idx}>
                              <strong className="text-[var(--cf-text)]">{t.assumption}:</strong>{' '}
                              {t.testMethod} (Signal: {t.expectedSignal})
                            </li>
                          )
                        )}
                      </ul>
                      <p className="text-[11px] text-[var(--cf-text-muted)]">
                        {evaluation.strategicValidationPlan.successThresholdNote}
                      </p>
                    </div>
                  )}

                  {evaluation.businessOutcomeFramework && (
                    <div className="border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] p-4 space-y-2 text-xs">
                      <div className="font-semibold text-[var(--cf-gold-text)]">
                        7-Stage Engagement & Business Outcome Framework
                      </div>
                      <p className="text-[11px] text-[var(--cf-text-muted)]">
                        {evaluation.businessOutcomeFramework.funnelDisciplineNote}
                      </p>
                      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4 text-[11px]">
                        <div>
                          <strong className="text-[var(--cf-text)]">1. Awareness:</strong>{' '}
                          {evaluation.businessOutcomeFramework.awarenessMetrics.join('; ')}
                        </div>
                        <div>
                          <strong className="text-[var(--cf-text)]">2. Participation:</strong>{' '}
                          {evaluation.businessOutcomeFramework.participationMetrics.join('; ')}
                        </div>
                        <div>
                          <strong className="text-[var(--cf-text)]">3. Product Trial:</strong>{' '}
                          {evaluation.businessOutcomeFramework.productTrialMetrics.join('; ')}
                        </div>
                        <div>
                          <strong className="text-[var(--cf-text)]">4. Engagement:</strong>{' '}
                          {evaluation.businessOutcomeFramework.engagementMetrics.join('; ')}
                        </div>
                        <div>
                          <strong className="text-[var(--cf-text)]">5. Store Visits:</strong>{' '}
                          {evaluation.businessOutcomeFramework.storeVisitMetrics.join('; ')}
                        </div>
                        <div>
                          <strong className="text-[var(--cf-text)]">6. Purchase Conversion:</strong>{' '}
                          {evaluation.businessOutcomeFramework.purchaseConversionMetrics.join('; ')}
                        </div>
                        <div>
                          <strong className="text-[var(--cf-text)]">7. Repeat Purchase:</strong>{' '}
                          {evaluation.businessOutcomeFramework.repeatPurchaseMetrics.join('; ')}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Full 18-Subcriterion Rubric Breakdown */}
                  <div className="space-y-3 pt-1">
                    {EVALUATION_RUBRIC.map((def) => {
                      const crit = evaluation.criteria.find(
                        (c) => c.criterionId === def.id
                      );
                      if (!crit) return null;
                      return (
                        <div
                          key={def.id}
                          className="print-break-avoid border border-[var(--cf-border)] p-4 space-y-2.5 text-xs"
                        >
                          <div className="font-medium text-[var(--cf-gold-soft-text)]">
                            {def.label}
                          </div>
                          {crit.subcriteria.map((sub) => {
                            const citedSources = sub.sourceIds
                              .map((sid) => evaluation.sources.find((s) => s.id === sid))
                              .filter((s): s is GroundedSource => Boolean(s));
                            return (
                              <div
                                key={sub.subcriterionId}
                                className="pt-1.5 space-y-1 border-t border-[var(--cf-border)]/60 first:border-t-0"
                              >
                                <div>
                                  <span className="font-medium text-[var(--cf-text)]">
                                    {sub.subcriterionLabel} (
                                    {sub.rating === null ? 'N/A' : `${sub.rating}/4`} ·{' '}
                                    {sub.evidenceClassification}):{' '}
                                  </span>
                                  <span className="text-[var(--cf-text-secondary)]">
                                    {sub.explanation}
                                  </span>
                                </div>
                                {sub.supportingEvidence && (
                                  <div className="text-[11px] text-[var(--cf-text-muted)]">
                                    <span className="text-[var(--cf-gold-soft-text)]">
                                      Evidence:
                                    </span>{' '}
                                    {sub.supportingEvidence}
                                  </div>
                                )}
                                {sub.evidenceQuality && (
                                  <div className="text-[11px] text-[var(--cf-text-muted)]">
                                    <span className="text-[var(--cf-gold-text)] font-medium">
                                      Evidence Quality ({sub.evidenceQuality.overallStrength}
                                      {sub.evidenceQuality.highScoreCappedByEvidence
                                        ? ', high score capped'
                                        : ''}
                                      ):
                                    </span>{' '}
                                    {sub.evidenceQuality.summary}
                                  </div>
                                )}
                                {citedSources.length > 0 && (
                                  <InlineSourceLinks
                                    sourceIds={sub.sourceIds}
                                    sources={evaluation.sources}
                                    researchedBrands={researchedBrands}
                                  />
                                )}
                              </div>
                            );
                          })}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </ExpandablePanel>
            </div>
          )}

          {/* Devil's Advocate */}
          {evaluation?.devilsAdvocate && (
            <div id="critique-section" className="scroll-mt-6">
              <ExpandablePanel
                title={`${sectionNumberOf('critique')}. Strategic Devil's Advocate Critique`}
                subtitle={`Model: ${evaluation.devilsAdvocate.modelUsed} · ${evaluation.devilsAdvocate.sources.length} adversarial sources`}
                open={isSectionOpen('critique')}
                onOpenChange={(next) => setSectionOpen('critique', next)}
              >
                <div className="space-y-4">
                  <p className="text-xs text-[var(--cf-text-secondary)]">
                    {evaluation.devilsAdvocate.disclaimer}
                  </p>
                  {evaluation.devilsAdvocate.researchDisclosure && (
                    <div className="border border-[var(--cf-warn-border)] bg-[var(--cf-warn-bg)] p-3 text-xs text-[var(--cf-warn-text)]">
                      {evaluation.devilsAdvocate.researchDisclosure}
                    </div>
                  )}
                  <div className="grid gap-4 md:grid-cols-2 text-xs">
                    <div className="print-subtle-box border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] p-4 space-y-1.5">
                      <div className="font-semibold text-[var(--cf-gold-text)]">
                        Case FOR Proceeding
                      </div>
                      {evaluation.devilsAdvocate.strongestArgumentsFor.map((a, i) => (
                        <p key={i} className="text-[var(--cf-text)]">
                          · {a}
                        </p>
                      ))}
                    </div>
                    <div className="print-subtle-box border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] p-4 space-y-1.5">
                      <div className="font-semibold text-[var(--cf-danger-text)]">
                        Case AGAINST Proceeding
                      </div>
                      {evaluation.devilsAdvocate.strongestArgumentsAgainst.map((a, i) => (
                        <p key={i} className="text-[var(--cf-text)]">
                          · {a}
                        </p>
                      ))}
                    </div>
                  </div>
                  {evaluation.devilsAdvocate.sources.length > 0 && (
                    <div className="space-y-1.5 text-xs">
                      <div className="text-[var(--cf-gold-text)] font-medium">
                        Adversarial Research Sources ({evaluation.devilsAdvocate.sources.length})
                      </div>
                      <InlineSourceLinks
                        sources={evaluation.devilsAdvocate.sources}
                        researchedBrands={researchedBrands}
                      />
                    </div>
                  )}
                </div>
              </ExpandablePanel>
            </div>
          )}

          {/* Refinement Version History */}
          {versions.length > 1 && (
            <div id="versions-section" className="scroll-mt-6">
              <ExpandablePanel
                title={`${sectionNumberOf('versions')}. Refinement Version History & Audit Metadata (${versions.length} versions)`}
                subtitle={`Latest v${versions[versions.length - 1]?.versionNumber} · Scope & trade-off audit`}
                open={isSectionOpen('versions')}
                onOpenChange={(next) => setSectionOpen('versions', next)}
              >
                <div className="space-y-2.5 text-xs">
                  {versions.map((v) => (
                    <div
                      key={v.versionNumber}
                      className="print-subtle-box border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] p-3.5 space-y-1"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-medium text-[var(--cf-gold-text)]">
                          v{v.versionNumber} · {v.concept.conceptName}
                        </span>
                        <span className="font-mono text-[11px] text-[var(--cf-text-muted)]">
                          {v.refinementMethod ? `${v.refinementMethod}` : v.editType || 'snapshot'}
                          {v.refinementScope ? ` · ${v.refinementScope}` : ''} ·{' '}
                          {new Date(v.timestamp).toLocaleString()}
                        </span>
                      </div>
                      {v.changeSummary && (
                        <p className="text-[var(--cf-text)]">{v.changeSummary}</p>
                      )}
                      {v.strategicTradeOffs && v.strategicTradeOffs.length > 0 && (
                        <p className="text-[var(--cf-text-secondary)]">
                          Trade-offs: {v.strategicTradeOffs.join(' · ')}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </ExpandablePanel>
            </div>
          )}

          {/* Partial Prototype & GEO */}
          {prototype && (
            <div id="proto-section" className="scroll-mt-6">
              <ExpandablePanel
                title={`${sectionNumberOf('prototype')}. Service Blueprint, Implementation Roadmap & Hypothetical GEO Plan`}
                subtitle={`Model: ${prototype.modelUsed} · ${prototype.implementationRoadmap.length} roadmap phases`}
                open={isSectionOpen('prototype')}
                onOpenChange={(next) => setSectionOpen('prototype', next)}
              >
                <div className="space-y-4">
                  <p className="text-sm font-medium text-[var(--cf-gold-soft-text)]">
                    {prototype.valueProposition}
                  </p>
                  <p className="text-xs leading-relaxed text-[var(--cf-text-secondary)]">
                    {prototype.offeringDescription}
                  </p>
                  <div className="grid gap-3 sm:grid-cols-2 text-xs">
                    <div className="print-subtle-box border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] p-4 space-y-1">
                      <div className="font-medium text-[var(--cf-gold-text)]">
                        Hypothetical GEO Discovery Queries
                      </div>
                      {prototype.geoOpportunities.consumerDiscoveryQueries.map((q, i) => (
                        <p key={i} className="text-[var(--cf-text)]">
                          “{q}”
                        </p>
                      ))}
                    </div>
                    <div className="print-subtle-box border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] p-4 space-y-1">
                      <div className="font-medium text-[var(--cf-gold-text)]">
                        Recommended Validation Methods
                      </div>
                      {prototype.recommendedValidationMethods.map((m, i) => (
                        <p key={i} className="text-[var(--cf-text-secondary)]">
                          · {m}
                        </p>
                      ))}
                    </div>
                  </div>
                  <p className="text-[11px] text-[var(--cf-text-muted)]">
                    {prototype.geoOpportunities.disclaimer}
                  </p>
                </div>
              </ExpandablePanel>
            </div>
          )}

          {/* Stage-Grouped Sources Bibliography & Limitations */}
          <div id="sources-section" className="scroll-mt-6">
            <ExpandablePanel
              title={`${sectionNumberOf('sources')}. Provenance-Separated Sources by Stage (${allSources.length}) & Methodology Limitations`}
              subtitle={`${sourcesByStage.length} research stages · ${allUserEvidence.length} user-supplied evidence items`}
              open={isSectionOpen('sources')}
              onOpenChange={(next) => setSectionOpen('sources', next)}
            >
              <div className="space-y-5">
                <div className="space-y-2">
                  <h4 className="text-xs uppercase tracking-wider text-[var(--cf-gold-soft-text)] font-semibold">
                    A. User-Provided Research, Source URLs & Strategic Insights ({allUserEvidence.length})
                  </h4>
                  {allUserEvidence.length === 0 ? (
                    <p className="text-xs text-[var(--cf-text-muted)]">
                      No user-supplied research or source URLs attached.
                    </p>
                  ) : (
                    <ol className="space-y-1.5 text-xs">
                      {allUserEvidence.map((entry, i) => (
                        <li key={entry.item.id} className="text-[var(--cf-text-secondary)]">
                          <span className="font-mono text-[var(--cf-gold-soft-text)] mr-1.5">
                            {i + 1}.
                          </span>
                          <span className="text-[var(--cf-text)] font-medium">
                            [{entry.scope} · {entry.item.insightType}] {entry.item.title}:
                          </span>{' '}
                          {entry.item.summary}
                          {entry.item.url && (
                            <a
                              href={entry.item.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="ml-1.5 text-[var(--cf-gold-text)] underline underline-offset-2"
                            >
                              {entry.item.url}
                            </a>
                          )}
                        </li>
                      ))}
                    </ol>
                  )}
                </div>

                <div className="space-y-4">
                  <h4 className="text-xs uppercase tracking-wider text-[var(--cf-gold-text)] font-semibold">
                    B. Independently Researched Grounding Sources by Stage ({allSources.length} unique)
                  </h4>
                  {sourcesByStage.length === 0 ? (
                    <p className="text-xs text-[var(--cf-text-muted)]">
                      No external web grounding URLs recorded in this session.
                    </p>
                  ) : (
                    <div className="space-y-4">
                      {sourcesByStage.map((group) => (
                        <div key={group.stage} className="space-y-2">
                          <div className="text-xs font-semibold text-[var(--cf-text)] border-b border-[var(--cf-border)] pb-1">
                            {group.stage} Stage ({group.sources.length})
                          </div>
                          <SourceCardList
                            sources={group.sources}
                            researchedBrands={researchedBrands}
                          />
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="print-subtle-box border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] p-4 text-xs text-[var(--cf-text-secondary)] space-y-1">
                  <p>
                    <strong className="text-[var(--cf-text)]">Methodology Limitations:</strong>{' '}
                    All collaboration concepts in this dossier are hypothetical strategic
                    proposals generated or assisted by AI. Criterion weights (25/20/20/15/10/10
                    default) are configurable design parameters, not empirically calibrated
                    predictors of market return. GEO opportunities are unmeasured hypotheses
                    requiring post-launch generative search auditing and do not guarantee
                    improved search or AI visibility.
                  </p>
                </div>
              </div>
            </ExpandablePanel>
          </div>
        </div>
      </article>

      <div className="no-print">
        <WorkflowFooterNav
          backLabel="Back to Prototype"
          onBack={onGoToStudio}
          secondaryAction={
            onOpenExperimentLab
              ? { label: 'Open Experiment Lab', onClick: onOpenExperimentLab }
              : undefined
          }
          helperText="Dossier exports preserve provenance between user-provided evidence and stage-grouped Google Search grounding."
        />
      </div>
    </div>
  );
}

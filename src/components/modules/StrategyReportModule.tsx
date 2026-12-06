import { useMemo, useState } from 'react';
import {
  Download,
  ExternalLink,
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
  IDEATION_MODE_METADATA,
  TECHNIQUE_METADATA,
} from '../../core/rubric';
import { calculateEvaluationScores, roundDisplayScore } from '../../core/scoring';
import type {
  GroundedSource,
  SessionState,
  UserEvidenceItem,
} from '../../core/types';
import {
  apiGenerateReportSummary,
  ApiClientError,
} from '../../services/apiClient';
import { downloadTextFile } from '../../utils/storage';
import { AiLoadingPanel, ErrorBanner } from '../ErrorBanner';
import { WorkflowFooterNav, WorkflowStageHeader } from '../WorkflowChrome';

interface StrategyReportModuleProps {
  session: SessionState;
  onSaveReportSummary: (summary: string) => void;
  onExportSessionJson: () => void;
  onGoToStudio?: () => void;
  onOpenExperimentLab?: () => void;
}

export function StrategyReportModule({
  session,
  onSaveReportSummary,
  onExportSessionJson,
  onGoToStudio,
  onOpenExperimentLab,
}: StrategyReportModuleProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<ApiClientError | Error | string | null>(null);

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

  const scoreSummary = useMemo(() => {
    if (!evaluation) return null;
    try {
      return calculateEvaluationScores(evaluation.criteria, session.criterionWeights);
    } catch {
      return null;
    }
  }, [evaluation, session.criterionWeights]);

  // Deduplicated independently researched bibliography across Brand Profile, Concepts, Evaluation, and Devil's Advocate
  const allSources = useMemo(() => {
    const map = new Map<string, GroundedSource>();
    const addList = (list?: GroundedSource[]) => {
      if (!list) return;
      for (const s of list) {
        if (s.url && !map.has(s.url)) {
          map.set(s.url, s);
        }
      }
    };
    addList(session.brandProfile?.sources);
    session.concepts.forEach((c) => addList(c.sources));
    addList(evaluation?.sources);
    addList(evaluation?.devilsAdvocate?.sources);
    return Array.from(map.values());
  }, [session.brandProfile, session.concepts, evaluation]);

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
    if (!session.brief.primaryBrand.trim() || !session.brief.businessObjective.trim()) {
      setError('Complete your Business Brief in Discover before generating an Executive Synthesis.');
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const res = await apiGenerateReportSummary({
        brief: session.brief,
        concept: selectedConcept || undefined,
        evaluation,
      });
      onSaveReportSummary(res.summary);
    } catch (err) {
      setError(err instanceof Error ? err : String(err));
    } finally {
      setLoading(false);
    }
  };

  const handleExportMarkdown = () => {
    const lines: string[] = [
      `# CollabForgeAI — Strategic Collaboration Report`,
      `Generated: ${new Date().toISOString()}`,
      `Focal Brand: ${session.brief.primaryBrand || 'Unspecified'}`,
      '',
      `## Executive Synthesis`,
      session.reportSummary || 'Not yet generated.',
      '',
      `## 1. Business Brief`,
      `- Objective: ${session.brief.businessObjective}`,
      `- Target Audience: ${session.brief.targetAudienceUnknown ? 'Unknown' : session.brief.targetAudience}`,
      `- Geographic Market: ${session.brief.geographicMarketUnknown ? 'Unknown' : session.brief.geographicMarket}`,
      `- Budget: ${session.brief.budgetRange || 'Unknown'} (${session.brief.budgetFlexibility})`,
      `- Risk Tolerance: ${session.brief.riskTolerance}`,
      `- Constraints: ${session.brief.brandValuesAndConstraints}`,
      '',
      `## 2. Selected Collaboration Concept (Hypothetical)`,
      selectedConcept
        ? `**${selectedConcept.conceptName}** (${session.brief.primaryBrand} × ${selectedConcept.partnerBrand}) — Origin: ${IDEATION_MODE_METADATA[inferConceptIdeationMode(selectedConcept)].shortLabel} | Human contributions: ${countContributionsByActor(selectedConcept).human} | AI contributions: ${countContributionsByActor(selectedConcept).ai}\n${selectedConcept.description}`
        : 'No concept selected.',
      '',
      `## 3. Evaluation Summary (${scoreSummary?.rubricVersion || 'v1.0.0'})`,
      scoreSummary
        ? `- Overall Status: ${scoreSummary.overallStatus}\n- Overall Score: ${roundDisplayScore(scoreSummary.overallScore)}\n- Confidence: ${evaluation?.confidence.level}${evaluation?.needsReassessment ? '\n- Note: REASSESSMENT REQUIRED (concept modified after evaluation)' : ''}`
        : 'No formal evaluation recorded.',
      '',
      `## 4. User-Provided Research, URLs & Strategic Insights`,
      ...(allUserEvidence.length > 0
        ? allUserEvidence.map(
            (e, i) =>
              `${i + 1}. [${e.scope} · ${e.item.insightType}] ${e.item.title}: ${e.item.summary}${e.item.url ? ` (${e.item.url})` : ''}`
          )
        : ['None recorded.']),
      '',
      `## 5. Independently Researched Grounding Sources (Google Search)`,
      ...(allSources.length > 0
        ? allSources.map((s, i) => `${i + 1}. ${s.title} (${s.domain}) — ${s.url}`)
        : ['None recorded.']),
    ];
    downloadTextFile(
      `collabforgeai-report-${(session.brief.primaryBrand || 'brief').toLowerCase().replace(/\s+/g, '-')}.md`,
      lines.join('\n'),
      'text/markdown;charset=utf-8'
    );
  };

  const jumpLinks = [
    ...(session.reportSummary ? [{ href: '#exec-summary', label: 'Executive Summary' }] : []),
    { href: '#brief-section', label: '01 Brief' },
    ...(session.brandProfile ? [{ href: '#brand-section', label: '02 Brand Profile' }] : []),
    { href: '#portfolio-section', label: '03 Portfolio' },
    ...(selectedConcept && evaluation && scoreSummary
      ? [{ href: '#eval-section', label: '04 Evaluation' }]
      : []),
    ...(evaluation?.devilsAdvocate ? [{ href: '#critique-section', label: '05 Critique' }] : []),
    ...(prototype ? [{ href: '#proto-section', label: '07 Prototype' }] : []),
    { href: '#sources-section', label: '08 Sources & Limits' },
  ];

  return (
    <div className="space-y-5">
      <div className="no-print space-y-3">
        <WorkflowStageHeader
          stageLabel="Stage 06 · Report"
          title="Strategic Collaboration Report"
          description="Compile brief intelligence, provenance-separated sources, scoring calculations, Devil’s Advocate critique, version history, and operational prototype into an exportable consulting dossier."
          nextActionHint={
            session.reportSummary
              ? 'Dossier is ready to print or export as Markdown / JSON.'
              : 'Optional: generate an Executive Summary grounded in your verified session findings, or export directly.'
          }
          rightControls={
            <>
              <button
                type="button"
                onClick={handleGenerateSynthesis}
                disabled={loading}
                className="inline-flex items-center gap-2 bg-[#C6A66B] px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-[#101010] hover:bg-[#E4D4B5] disabled:opacity-50 whitespace-nowrap"
              >
                <Sparkles className="h-3.5 w-3.5" />
                {session.reportSummary ? 'Refresh Executive Summary' : 'Generate Executive Summary'}
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 border border-[#2C2A27] bg-[#1B1B1B] px-3.5 py-2.5 text-xs text-[#F3F0E9] hover:border-[#C6A66B] whitespace-nowrap"
              >
                <Printer className="h-3.5 w-3.5 text-[#C6A66B]" />
                Print / PDF
              </button>
              <button
                type="button"
                onClick={handleExportMarkdown}
                className="inline-flex items-center gap-1.5 border border-[#2C2A27] bg-[#1B1B1B] px-3.5 py-2.5 text-xs text-[#F3F0E9] hover:border-[#C6A66B] whitespace-nowrap"
              >
                <FileText className="h-3.5 w-3.5 text-[#C6A66B]" />
                Markdown
              </button>
              <button
                type="button"
                onClick={onExportSessionJson}
                className="inline-flex items-center gap-1.5 border border-[#2C2A27] bg-[#1B1B1B] px-3.5 py-2.5 text-xs text-[#F3F0E9] hover:border-[#C6A66B] whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5 text-[#C6A66B]" />
                JSON
              </button>
            </>
          }
        />

        {/* Quick Section Navigation Strip (unboxed inline links) */}
        <nav
          aria-label="Report sections"
          className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-b border-[#2C2A27] pb-2.5 text-xs"
        >
          <span className="text-[11px] uppercase tracking-wider text-[#A09D96]">
            Sections:
          </span>
          {jumpLinks.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className="text-xs text-[#E4D4B5] hover:text-[#C6A66B] transition-colors whitespace-nowrap"
            >
              {link.label}
            </a>
          ))}
        </nav>
      </div>

      {error && (
        <div className="no-print">
          <ErrorBanner
            error={error}
            onRetry={handleGenerateSynthesis}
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

      {/* Printable Report Document (switches to clean light paper in @media print) */}
      <article className="print-report border border-[#2C2A27] bg-[#1B1B1B] p-5 sm:p-8 space-y-8">
        {/* Document Masthead */}
        <header className="border-b border-[#2C2A27] pb-6 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-4 text-xs text-[#C6A66B]">
            <span className="uppercase tracking-[0.2em]">
              CollabForgeAI · Strategic Collaboration Dossier
            </span>
            <span className="font-mono text-[#A09D96]">
              Generated {new Date().toLocaleDateString()}
            </span>
          </div>
          <h2 className="font-serif text-3xl sm:text-4xl font-medium text-[#F3F0E9]">
            {session.brief.primaryBrand || 'Untitled Brand'} — Strategic Partnership Evaluation
          </h2>
          {selectedConcept && (
            <p className="text-sm text-[#E4D4B5]">
              Featured Hypothetical Concept: {selectedConcept.conceptName} ({session.brief.primaryBrand} × {selectedConcept.partnerBrand} · v{selectedConcept.versionNumber} · {IDEATION_MODE_METADATA[inferConceptIdeationMode(selectedConcept)].shortLabel} · Human: {countContributionsByActor(selectedConcept).human} / AI: {countContributionsByActor(selectedConcept).ai})
            </p>
          )}
        </header>

        {/* Executive Synthesis */}
        {session.reportSummary && (
          <section id="exec-summary" className="print-break-avoid space-y-3 scroll-mt-6">
            <h3 className="font-serif text-2xl font-medium text-[#F3F0E9]">
              Executive Synthesis
            </h3>
            <div className="print-subtle-box border border-[#2C2A27] bg-[#101010] p-5 text-sm leading-relaxed text-[#F3F0E9] whitespace-pre-line">
              {session.reportSummary}
            </div>
          </section>
        )}

        {/* 1. Business Brief */}
        <section id="brief-section" className="print-break-avoid space-y-4 border-t border-[#2C2A27] pt-6 scroll-mt-6">
          <h3 className="font-serif text-2xl font-medium text-[#F3F0E9]">
            01. Confirmed Business Brief
          </h3>
          <dl className="grid gap-4 sm:grid-cols-2 text-xs">
            <div className="print-subtle-box border border-[#2C2A27] bg-[#101010] p-4">
              <dt className="text-[#C6A66B] font-medium mb-1">Business Objective</dt>
              <dd className="text-[#F3F0E9] leading-relaxed">
                {session.brief.businessObjective || 'Not specified'}
              </dd>
            </div>
            <div className="print-subtle-box border border-[#2C2A27] bg-[#101010] p-4">
              <dt className="text-[#C6A66B] font-medium mb-1">Target Audience & Market</dt>
              <dd className="text-[#F3F0E9] leading-relaxed">
                {session.brief.targetAudienceUnknown
                  ? 'Audience marked Unknown'
                  : session.brief.targetAudience || 'Not specified'}{' '}
                ·{' '}
                {session.brief.geographicMarketUnknown
                  ? 'Market marked Unknown'
                  : session.brief.geographicMarket || 'Not specified'}
              </dd>
            </div>
            <div className="print-subtle-box border border-[#2C2A27] bg-[#101010] p-4">
              <dt className="text-[#C6A66B] font-medium mb-1">Budget & Risk Posture</dt>
              <dd className="text-[#F3F0E9]">
                {session.brief.budgetRange || 'Unknown'} ({session.brief.budgetFlexibility}) · Risk: {session.brief.riskTolerance} · Format: {session.brief.collaborationType}
              </dd>
            </div>
            <div className="print-subtle-box border border-[#2C2A27] bg-[#101010] p-4">
              <dt className="text-[#C6A66B] font-medium mb-1">Brand Values & Non-Negotiables</dt>
              <dd className="text-[#F3F0E9] leading-relaxed">
                {session.brief.brandValuesAndConstraints || 'None specified'}
              </dd>
            </div>
          </dl>
        </section>

        {/* 2. Brand Intelligence */}
        {session.brandProfile && (
          <section id="brand-section" className="print-break-avoid space-y-4 border-t border-[#2C2A27] pt-6 scroll-mt-6">
            <h3 className="font-serif text-2xl font-medium text-[#F3F0E9]">
              02. Brand Intelligence & Strategic Contradictions
            </h3>
            <p className="text-sm leading-relaxed text-[#F3F0E9]">
              {session.brandProfile.brandIdentity}
            </p>
            {session.brandProfile.strategicContradictions.length > 0 && (
              <div className="grid gap-3 md:grid-cols-2">
                {session.brandProfile.strategicContradictions.map((t) => (
                  <div
                    key={t.id}
                    className="print-subtle-box border border-[#2C2A27] bg-[#101010] p-4 text-xs space-y-1"
                  >
                    <div className="font-medium text-[#E4D4B5]">{t.tensionTitle}</div>
                    <div className="text-[#A09D96]">
                      {t.poleA} vs {t.poleB}
                    </div>
                    <div className="text-[#F3F0E9] pt-1">
                      Opportunity: {t.creativeOpportunity}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* 3. Ideation Methodology & Portfolio */}
        <section id="portfolio-section" className="print-break-avoid space-y-4 border-t border-[#2C2A27] pt-6 scroll-mt-6">
          <h3 className="font-serif text-2xl font-medium text-[#F3F0E9]">
            03. Ideation Methodology & Portfolio ({session.concepts.length})
          </h3>
          <p className="text-xs text-[#A09D96]">
            Methodologies applied:{' '}
            {session.selectedTechniques
              .map((t) => TECHNIQUE_METADATA[t]?.label || t)
              .join(', ')}
            . {session.techniqueRationale}
          </p>
          {session.concepts.length === 0 ? (
            <p className="text-xs text-[#A09D96]">
              No concepts recorded in this session yet.
            </p>
          ) : (
            <div className="divide-y divide-[#2C2A27] border border-[#2C2A27]">
              {session.concepts.map((c) => {
                const mode = inferConceptIdeationMode(c);
                const contribs = countContributionsByActor(c);
                return (
                  <div key={c.id} className="p-4 text-xs space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-medium text-[#F3F0E9]">
                        {c.conceptName} ({c.partnerBrand})
                      </span>
                      <span className="text-[#C6A66B]">
                        {IDEATION_MODE_METADATA[mode].shortLabel} · Human:{' '}
                        {contribs.human} / AI: {contribs.ai} · {c.riskTier} ·{' '}
                        {c.collaborationType} ·{' '}
                        {c.rejected ? 'Rejected' : c.id === selectedConcept?.id ? 'Featured' : 'Active'}
                      </span>
                    </div>
                    <p className="text-[#A09D96]">{c.description}</p>
                    {c.rejected && c.rejectionReason && (
                      <p className="text-[#E07A7A]">Rejection note: {c.rejectionReason}</p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* 4. Evaluation Methodology & Scores */}
        {selectedConcept && evaluation && scoreSummary && (
          <section id="eval-section" className="space-y-4 border-t border-[#2C2A27] pt-6 scroll-mt-6">
            <h3 className="font-serif text-2xl font-medium text-[#F3F0E9]">
              04. Evidence-Based Evaluation & Scoring Methodology
            </h3>
            {evaluation.needsReassessment && (
              <div className="border border-[#C6A66B] bg-[#1D1912] p-3 text-xs text-[#E4D4B5]">
                Reassessment Required: Concept specification or user evidence was manually revised after this v{evaluation.versionNumber} evaluation was recorded.
              </div>
            )}
            <div className="print-subtle-box border border-[#2C2A27] bg-[#101010] p-4 text-xs space-y-2">
              <div className="flex flex-wrap justify-between gap-4">
                <span>
                  Rubric {scoreSummary.rubricVersion} · Ordinal scale 0–4 or N/A · Criterion Score = (Sum ÷ 12) × 100
                </span>
                <span className="font-mono font-semibold text-[#C6A66B]">
                  Overall:{' '}
                  {scoreSummary.overallStatus === 'complete'
                    ? `${roundDisplayScore(scoreSummary.overallScore)} / 100`
                    : `Incomplete (${scoreSummary.completeWeightCoveragePct.toFixed(0)}% complete coverage)`}
                </span>
              </div>
              <p className="text-[#A09D96]">
                Evidence Confidence: <strong className="text-[#F3F0E9]">{evaluation.confidence.level}</strong> — {evaluation.confidence.explanation}
              </p>
            </div>

            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-[#2C2A27] text-[#A09D96]">
                  <th className="py-2 pr-4">Criterion</th>
                  <th className="py-2 px-3 text-right">Weight</th>
                  <th className="py-2 px-3 text-right">Rated</th>
                  <th className="py-2 pl-3 text-right">Score</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#2C2A27]">
                {scoreSummary.criterionResults.map((cr) => (
                  <tr key={cr.criterionId}>
                    <td className="py-2.5 pr-4 font-medium text-[#F3F0E9]">
                      {cr.criterionLabel}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#A09D96]">
                      {cr.normalizedWeight.toFixed(1)}%
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#A09D96]">
                      {cr.ratedCount}/3
                    </td>
                    <td className="py-2.5 pl-3 text-right font-mono tabular-nums text-[#C6A66B]">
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

            {/* Subcriterion justifications */}
            <div className="space-y-3 pt-2">
              {EVALUATION_RUBRIC.map((def) => {
                const crit = evaluation.criteria.find(
                  (c) => c.criterionId === def.id
                );
                if (!crit) return null;
                return (
                  <div
                    key={def.id}
                    className="print-break-avoid border border-[#2C2A27] p-4 space-y-2 text-xs"
                  >
                    <div className="font-medium text-[#E4D4B5]">{def.label}</div>
                    {crit.subcriteria.map((sub) => (
                      <div key={sub.subcriterionId} className="pt-1">
                        <span className="font-medium text-[#F3F0E9]">
                          {sub.subcriterionLabel} ({sub.rating === null ? 'N/A' : `${sub.rating}/4`} · {sub.evidenceClassification}):{' '}
                        </span>
                        <span className="text-[#A09D96]">{sub.explanation}</span>
                      </div>
                    ))}
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* 5. Devil's Advocate & Refinement History */}
        {evaluation?.devilsAdvocate && (
          <section id="critique-section" className="print-break-avoid space-y-4 border-t border-[#2C2A27] pt-6 scroll-mt-6">
            <h3 className="font-serif text-2xl font-medium text-[#F3F0E9]">
              05. Strategic Devil’s Advocate Critique
            </h3>
            <p className="text-xs text-[#A09D96]">
              {evaluation.devilsAdvocate.disclaimer}
            </p>
            <div className="grid gap-4 md:grid-cols-2 text-xs">
              <div className="print-subtle-box border border-[#2C2A27] bg-[#101010] p-4 space-y-1.5">
                <div className="font-medium text-[#C6A66B]">Case FOR Proceeding</div>
                {evaluation.devilsAdvocate.strongestArgumentsFor.map((a, i) => (
                  <p key={i} className="text-[#F3F0E9]">· {a}</p>
                ))}
              </div>
              <div className="print-subtle-box border border-[#2C2A27] bg-[#101010] p-4 space-y-1.5">
                <div className="font-medium text-[#E07A7A]">Case AGAINST Proceeding</div>
                {evaluation.devilsAdvocate.strongestArgumentsAgainst.map((a, i) => (
                  <p key={i} className="text-[#F3F0E9]">· {a}</p>
                ))}
              </div>
            </div>
          </section>
        )}

        {versions.length > 1 && (
          <section className="print-break-avoid space-y-3 border-t border-[#2C2A27] pt-6">
            <h3 className="font-serif text-2xl font-medium text-[#F3F0E9]">
              06. Refinement Version History
            </h3>
            <div className="space-y-2 text-xs">
              {versions.map((v) => (
                <div
                  key={v.versionNumber}
                  className="print-subtle-box border border-[#2C2A27] bg-[#101010] p-3.5 space-y-1"
                >
                  <div className="font-medium text-[#C6A66B]">
                    v{v.versionNumber} · {v.concept.conceptName}
                  </div>
                  {v.changeSummary && (
                    <p className="text-[#F3F0E9]">{v.changeSummary}</p>
                  )}
                  {v.strategicTradeOffs && v.strategicTradeOffs.length > 0 && (
                    <p className="text-[#A09D96]">
                      Trade-offs: {v.strategicTradeOffs.join(' · ')}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}

        {/* 7. Partial Prototype & GEO */}
        {prototype && (
          <section id="proto-section" className="print-break-avoid space-y-4 border-t border-[#2C2A27] pt-6 scroll-mt-6">
            <h3 className="font-serif text-2xl font-medium text-[#F3F0E9]">
              07. Partial Prototype & Hypothetical GEO Plan
            </h3>
            <p className="text-sm text-[#E4D4B5]">{prototype.valueProposition}</p>
            <p className="text-xs leading-relaxed text-[#A09D96]">
              {prototype.offeringDescription}
            </p>
            <div className="grid gap-3 sm:grid-cols-2 text-xs">
              <div className="print-subtle-box border border-[#2C2A27] bg-[#101010] p-4 space-y-1">
                <div className="font-medium text-[#C6A66B]">
                  Hypothetical GEO Discovery Queries
                </div>
                {prototype.geoOpportunities.consumerDiscoveryQueries.map((q, i) => (
                  <p key={i} className="text-[#F3F0E9]">“{q}”</p>
                ))}
              </div>
              <div className="print-subtle-box border border-[#2C2A27] bg-[#101010] p-4 space-y-1">
                <div className="font-medium text-[#C6A66B]">
                  Recommended Validation Methods
                </div>
                {prototype.recommendedValidationMethods.map((m, i) => (
                  <p key={i} className="text-[#A09D96]">· {m}</p>
                ))}
              </div>
            </div>
            <p className="text-[11px] text-[#A09D96]">
              {prototype.geoOpportunities.disclaimer}
            </p>
          </section>
        )}

        {/* 8. Sources Bibliography & Limitations (Separated Provenance) */}
        <section id="sources-section" className="print-break-avoid space-y-5 border-t border-[#2C2A27] pt-6 scroll-mt-6">
          <h3 className="font-serif text-2xl font-medium text-[#F3F0E9]">
            08. Provenance-Separated Sources & Methodology Limitations
          </h3>

          <div className="space-y-2">
            <h4 className="text-xs uppercase tracking-wider text-[#E4D4B5]">
              A. User-Provided Research, Source URLs & Strategic Insights ({allUserEvidence.length})
            </h4>
            {allUserEvidence.length === 0 ? (
              <p className="text-xs text-[#A09D96]">
                No user-supplied research or source URLs attached.
              </p>
            ) : (
              <ol className="space-y-1.5 text-xs">
                {allUserEvidence.map((entry, i) => (
                  <li key={entry.item.id} className="text-[#A09D96]">
                    <span className="font-mono text-[#E4D4B5] mr-1.5">{i + 1}.</span>
                    <span className="text-[#F3F0E9] font-medium">
                      [{entry.scope} · {entry.item.insightType}] {entry.item.title}:
                    </span>{' '}
                    {entry.item.summary}
                    {entry.item.url && (
                      <a
                        href={entry.item.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="ml-1.5 text-[#C6A66B] underline underline-offset-2"
                      >
                        {entry.item.url}
                      </a>
                    )}
                  </li>
                ))}
              </ol>
            )}
          </div>

          <div className="space-y-2">
            <h4 className="text-xs uppercase tracking-wider text-[#C6A66B]">
              B. Independently Researched Grounding Sources — Google Search ({allSources.length})
            </h4>
            {allSources.length === 0 ? (
              <p className="text-xs text-[#A09D96]">
                No external web grounding URLs recorded in this session.
              </p>
            ) : (
              <ol className="space-y-1.5 text-xs">
                {allSources.map((src, i) => (
                  <li key={src.url} className="flex items-center gap-2">
                    <span className="font-mono text-[#C6A66B]">{i + 1}.</span>
                    <a
                      href={src.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[#F3F0E9] hover:text-[#C6A66B] underline underline-offset-2 inline-flex items-center gap-1"
                    >
                      <span>
                        {src.title} ({src.domain})
                      </span>
                      <ExternalLink className="h-3 w-3 no-print" />
                    </a>
                  </li>
                ))}
              </ol>
            )}
          </div>
          <div className="print-subtle-box border border-[#2C2A27] bg-[#101010] p-4 text-xs text-[#A09D96] space-y-1">
            <p>
              <strong className="text-[#F3F0E9]">Methodology Limitations:</strong>{' '}
              All collaboration concepts in this dossier are hypothetical strategic
              proposals generated or assisted by AI. Criterion weights (25/20/20/15/10/10
              default) are configurable design parameters, not empirically calibrated
              predictors of market return. GEO opportunities are unmeasured hypotheses
              requiring post-launch generative search auditing.
            </p>
          </div>
        </section>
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
          helperText="Dossier exports preserve provenance between user-provided evidence and Google Search grounding."
        />
      </div>
    </div>
  );
}

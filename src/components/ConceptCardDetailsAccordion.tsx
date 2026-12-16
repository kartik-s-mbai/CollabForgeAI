import { useEffect, useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import {
  countContributionsByActor,
  inferConceptIdeationMode,
} from '../core/conceptLifecycle';
import { getBusinessSizeShortLabel } from '../core/businessProfile';
import { formatPartnerPreferenceSummary } from '../core/partnerPreference';
import { getConceptMethodologyAttribution } from '../core/rubric';
import { getConceptPrimaryBrand } from '../core/sessionContext';
import type { CollaborationConcept, ConceptVersion } from '../core/types';
import { InlineSourceLinks } from './SourcePresentation';

interface ConceptCardDetailsAccordionProps {
  primaryBrand: string;
  concept: CollaborationConcept;
  versionHistory?: ConceptVersion[];
  forceExpandedAll?: boolean;
}

type SectionKey =
  | 'contributions'
  | 'rationale'
  | 'replacement'
  | 'methodology'
  | 'alignment'
  | 'originality'
  | 'risks'
  | 'evidence'
  | 'history';

/**
 * Separate, individually expandable Level-3 analytical sections for a Collaboration Card.
 * Keeps detailed analytical and provenance dimensions collapsed by default until the user
 * chooses to inspect a specific dimension (or toggles Expand All).
 */
export function ConceptCardDetailsAccordion({
  primaryBrand,
  concept,
  versionHistory = [],
  forceExpandedAll = false,
}: ConceptCardDetailsAccordionProps) {
  const [openSections, setOpenSections] = useState<Partial<Record<SectionKey, boolean>>>({});

  useEffect(() => {
    if (forceExpandedAll) {
      setOpenSections({
        contributions: true,
        rationale: true,
        replacement: true,
        methodology: true,
        alignment: true,
        originality: true,
        risks: true,
        evidence: true,
        history: true,
      });
    } else {
      setOpenSections({});
    }
  }, [forceExpandedAll]);

  const toggle = (key: SectionKey) => {
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const effectivePrimaryBrand = getConceptPrimaryBrand(concept, primaryBrand);
  const sourceTotal =
    (concept.sources?.length || 0) + (concept.userEvidence?.length || 0);
  const conflictCount = concept.briefAlignmentCheck?.conflicts?.length || 0;
  const origStatus = concept.originalityAssessment?.searchStatus;
  const methodologyAttribution = getConceptMethodologyAttribution(concept);
  const researchedBrands = [effectivePrimaryBrand, concept.partnerBrand].filter(Boolean);
  const contribs = countContributionsByActor(concept);
  const mode = inferConceptIdeationMode(concept);
  const originLabel =
    mode === 'human-led'
      ? 'Human-Led'
      : mode === 'collaborative'
        ? 'Collaborative'
        : 'AI-Led';
  const briefPartnerSummary = concept.briefSnapshot
    ? formatPartnerPreferenceSummary(concept.briefSnapshot)
    : null;

  const sections: Array<{
    key: SectionKey;
    label: string;
    meta: string;
    available: boolean;
    render: () => React.ReactNode;
  }> = [
    {
      key: 'contributions',
      label: 'Partner Contributions',
      meta: `${effectivePrimaryBrand} & ${concept.partnerBrand}`,
      available: Boolean(
        concept.primaryBrandContribution || concept.partnerBrandContribution
      ),
      render: () => (
        <div className="grid gap-3 sm:grid-cols-2 text-xs">
          <div>
            <div className="font-medium text-[var(--cf-gold-text)] mb-1">
              {effectivePrimaryBrand}
            </div>
            <p className="text-[var(--cf-text-secondary)] leading-relaxed">
              {concept.primaryBrandContribution}
            </p>
          </div>
          <div>
            <div className="font-medium text-[var(--cf-gold-text)] mb-1">
              {concept.partnerBrand}
            </div>
            <p className="text-[var(--cf-text-secondary)] leading-relaxed">
              {concept.partnerBrandContribution}
            </p>
          </div>
        </div>
      ),
    },
    {
      key: 'rationale',
      label: 'Strategic Rationale',
      meta: concept.targetAudience ? 'Objective & audience' : 'Strategic value',
      available: Boolean(
        concept.creativeConnectionExplanation ||
          concept.potentialStrategicValue ||
          concept.consumerProblemOrOpportunity
      ),
      render: () => (
        <div className="space-y-2 text-xs text-[var(--cf-text-secondary)]">
          {concept.creativeConnectionExplanation && (
            <div>
              <span className="font-medium text-[var(--cf-text)]">Connection: </span>
              <span>{concept.creativeConnectionExplanation}</span>
            </div>
          )}
          {concept.consumerProblemOrOpportunity && (
            <div>
              <span className="font-medium text-[var(--cf-text)]">
                Consumer Opportunity:{' '}
              </span>
              <span>{concept.consumerProblemOrOpportunity}</span>
            </div>
          )}
          {concept.potentialStrategicValue && (
            <div>
              <span className="font-medium text-[var(--cf-text)]">
                Strategic Value:{' '}
              </span>
              <span>{concept.potentialStrategicValue}</span>
            </div>
          )}
          {concept.targetAudience && (
            <div>
              <span className="font-medium text-[var(--cf-text)]">
                Target Audience:{' '}
              </span>
              <span>{concept.targetAudience}</span>
            </div>
          )}
          {concept.additionalInformation && (
            <div>
              <span className="font-medium text-[var(--cf-text)]">
                Additional Notes:{' '}
              </span>
              <span>{concept.additionalInformation}</span>
            </div>
          )}
          {concept.creativeIntentPreservationNote && (
            <div className="border-t border-[var(--cf-border)] pt-2">
              <span className="font-medium text-[var(--cf-gold-text)]">
                Creative Intent Note:{' '}
              </span>
              <span>{concept.creativeIntentPreservationNote}</span>
            </div>
          )}
        </div>
      ),
    },
    {
      key: 'replacement',
      label: 'Partner Replacement Check',
      meta: concept.partnerReplacementCheck?.isPrimarilyDistributionArrangement
        ? 'Distribution-heavy'
        : 'Distinctiveness test',
      available: Boolean(concept.partnerReplacementCheck),
      render: () =>
        concept.partnerReplacementCheck ? (
          <div className="space-y-2 text-xs text-[var(--cf-text-secondary)]">
            {concept.partnerReplacementCheck.isPrimarilyDistributionArrangement && (
              <div className="text-[var(--cf-warn-text)] font-medium">
                Disclosure: Functions primarily as a distribution or channel arrangement.
              </div>
            )}
            <div className="grid gap-2 sm:grid-cols-2">
              <div>
                <span className="font-medium text-[var(--cf-text)]">
                  {effectivePrimaryBrand} Distinctive Value:{' '}
                </span>
                <span>{concept.partnerReplacementCheck.primaryDistinctiveValue}</span>
              </div>
              <div>
                <span className="font-medium text-[var(--cf-text)]">
                  {concept.partnerBrand} Distinctive Value:{' '}
                </span>
                <span>{concept.partnerReplacementCheck.partnerDistinctiveValue}</span>
              </div>
            </div>
            <div>
              <span className="font-medium text-[var(--cf-text)]">
                Combined Enablement:{' '}
              </span>
              <span>{concept.partnerReplacementCheck.combinedEnablement}</span>
            </div>
            <div>
              <span className="font-medium text-[var(--cf-text)]">
                Generic Substitute Test:{' '}
              </span>
              <span>{concept.partnerReplacementCheck.substitutabilityAssessment}</span>
            </div>
            <p className="text-[var(--cf-text-muted)] italic">
              {concept.partnerReplacementCheck.assessmentSummary}
            </p>
          </div>
        ) : null,
    },
    {
      key: 'methodology',
      label: 'Creativity Methodology',
      meta: methodologyAttribution.methodologyShortLabel,
      available: true,
      render: () => (
        <div className="space-y-1.5 text-xs text-[var(--cf-text-secondary)]">
          <div>
            <span className="font-medium text-[var(--cf-text)]">
              Creativity Methodology:{' '}
            </span>
            <span>{methodologyAttribution.methodologyLabel}</span>
            {methodologyAttribution.isUnverified && (
              <span className="ml-1.5 text-[11px] text-[var(--cf-warn-text)]">
                (Unverified)
              </span>
            )}
          </div>
          {methodologyAttribution.contributingLabels.length > 0 && (
            <div>
              <span className="font-medium text-[var(--cf-text)]">
                Contributing Technique(s):{' '}
              </span>
              <span>
                {methodologyAttribution.contributingLabels.join(', ')}
              </span>
            </div>
          )}
          {methodologyAttribution.creativeMechanism && (
            <div>
              <span className="font-medium text-[var(--cf-text)]">
                Creative Mechanism:{' '}
              </span>
              <span>{methodologyAttribution.creativeMechanism}</span>
            </div>
          )}
          <div>
            <span className="font-medium text-[var(--cf-text)]">
              Ideation Origin:{' '}
            </span>
            <span>{methodologyAttribution.originLabel}</span>
          </div>
          <p className="leading-relaxed pt-0.5">
            {methodologyAttribution.detailText}
          </p>
        </div>
      ),
    },
    {
      key: 'alignment',
      label: 'Business Brief Alignment',
      meta:
        conflictCount > 0
          ? `${conflictCount} conflict${conflictCount === 1 ? '' : 's'}`
          : concept.additionalResourcesRequired
            ? 'Extra resources noted'
            : 'Aligned with brief',
      available: true,
      render: () => (
        <div className="space-y-2 text-xs text-[var(--cf-text-secondary)]">
          <div>
            <span className="font-medium text-[var(--cf-text)]">
              Objective Addressed:{' '}
            </span>
            <span>{concept.businessObjectiveAddressed}</span>
          </div>
          {concept.additionalResourcesRequired && (
            <div
              data-testid="concept-additional-resources"
              className="border-l-2 border-[var(--cf-gold)]/70 pl-2.5 py-0.5"
            >
              <span className="font-medium text-[var(--cf-gold-soft-text)]">
                Additional Resources or Partners Required:{' '}
              </span>
              <span>{concept.additionalResourcesRequired}</span>
            </div>
          )}
          {conflictCount > 0 && concept.briefAlignmentCheck ? (
            <ul className="space-y-1 text-[var(--cf-warn-text)]">
              {concept.briefAlignmentCheck.conflicts.map((conf, idx) => (
                <li key={idx}>
                  <strong className="font-medium">{conf.constraint}:</strong>{' '}
                  {conf.tension}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-[var(--cf-ok-text)]">
              No material constraint conflicts flagged against the current brief.
            </p>
          )}
        </div>
      ),
    },
    {
      key: 'originality',
      label: 'Originality & Existing Precedents',
      meta:
        origStatus === 'precedents-found'
          ? 'Precedents found'
          : origStatus === 'no-precedent-found'
            ? 'No precedent in search'
            : origStatus === 'search-unavailable'
              ? 'Search unavailable'
              : `${concept.comparableExistingCollaborations.length} noted`,
      available: Boolean(
        concept.originalityAssessment ||
          concept.comparableExistingCollaborations.length > 0
      ),
      render: () => (
        <div className="space-y-1.5 text-xs text-[var(--cf-text-secondary)]">
          {concept.originalityAssessment && (
            <>
              {origStatus === 'no-precedent-found' && (
                <p className="text-[var(--cf-text)] font-medium">
                  No comparable precedent found in available search results (absence of hits does not prove absolute novelty).
                </p>
              )}
              {origStatus === 'search-unavailable' && (
                <p className="text-[var(--cf-warn-text)]">
                  Live web precedent search was unavailable during generation; novelty remains unverified externally.
                </p>
              )}
              {concept.originalityAssessment.closestComparable && (
                <div>
                  <span className="font-medium text-[var(--cf-text)]">
                    Closest Comparable:{' '}
                  </span>
                  <span>{concept.originalityAssessment.closestComparable}</span>
                </div>
              )}
              {concept.originalityAssessment.supportingSource && (
                <div>
                  <span className="font-medium text-[var(--cf-text)]">
                    Precedent Reference:{' '}
                  </span>
                  <span className="break-all">
                    {concept.originalityAssessment.supportingSource}
                  </span>
                </div>
              )}
              {concept.originalityAssessment.similarities && (
                <div>
                  <span className="font-medium text-[var(--cf-text)]">
                    Shared Elements:{' '}
                  </span>
                  <span>{concept.originalityAssessment.similarities}</span>
                </div>
              )}
              {concept.originalityAssessment.meaningfulDifferences && (
                <div>
                  <span className="font-medium text-[var(--cf-text)]">
                    Meaningful Differences:{' '}
                  </span>
                  <span>{concept.originalityAssessment.meaningfulDifferences}</span>
                </div>
              )}
              {concept.originalityAssessment.remainingUncertainty && (
                <p className="text-[var(--cf-text-muted)] italic">
                  Remaining Uncertainty: {concept.originalityAssessment.remainingUncertainty}
                </p>
              )}
            </>
          )}
          {concept.comparableExistingCollaborations.length > 0 && (
            <div className="pt-1 border-t border-[var(--cf-border)]/60">
              <span className="font-medium text-[var(--cf-text)]">
                Researched Precedents:{' '}
              </span>
              <span>{concept.comparableExistingCollaborations.join(' · ')}</span>
            </div>
          )}
        </div>
      ),
    },
    {
      key: 'risks',
      label: 'Risks & Assumptions',
      meta: `${concept.preliminaryRisksAndAssumptions.length} item${
        concept.preliminaryRisksAndAssumptions.length === 1 ? '' : 's'
      }`,
      available: concept.preliminaryRisksAndAssumptions.length > 0,
      render: () => (
        <ul className="space-y-1.5 text-xs text-[var(--cf-text-secondary)]">
          {concept.preliminaryRisksAndAssumptions.map((risk, idx) => (
            <li key={idx} className="leading-relaxed">
              · {risk}
            </li>
          ))}
        </ul>
      ),
    },
    {
      key: 'evidence',
      label: 'Supporting Evidence',
      meta: `${concept.sources.length} web · ${concept.userEvidence?.length || 0} user`,
      available: sourceTotal > 0,
      render: () => (
        <div className="space-y-2.5 text-xs">
          {concept.userEvidence && concept.userEvidence.length > 0 && (
            <div className="space-y-1">
              <div className="font-medium text-[var(--cf-gold-soft-text)]">
                User-Provided Evidence ({concept.userEvidence.length})
              </div>
              {concept.userEvidence.map((ue) => (
                <div key={ue.id} className="text-[var(--cf-text-secondary)]">
                  · [{ue.insightType}] <strong className="font-medium text-[var(--cf-text)]">{ue.title}</strong>
                  {ue.summary ? `: ${ue.summary}` : ''}
                </div>
              ))}
            </div>
          )}
          {concept.sources.length > 0 && (
            <div className="space-y-1">
              <div className="font-medium text-[var(--cf-gold-text)]">
                Web Grounding Sources ({concept.sources.length})
              </div>
              <InlineSourceLinks
                sources={concept.sources}
                researchedBrands={researchedBrands}
              />
            </div>
          )}
        </div>
      ),
    },
    {
      key: 'history',
      label: 'Concept History',
      meta: `v${concept.versionNumber} · ${contribs.human}H / ${contribs.ai}AI`,
      available: true,
      render: () => (
        <div
          data-testid="concept-history-panel"
          className="space-y-2.5 text-xs text-[var(--cf-text-secondary)]"
        >
          <div className="grid gap-2 sm:grid-cols-2">
            <div>
              <span className="font-medium text-[var(--cf-text)]">Revision: </span>
              <span className="font-mono">v{concept.versionNumber}</span>
              {concept.hasManualEdits && (
                <span className="ml-1.5 text-[11px] text-[var(--cf-gold-text)]">
                  (Manually edited)
                </span>
              )}
            </div>
            <div>
              <span className="font-medium text-[var(--cf-text)]">Ideation Origin: </span>
              <span>{originLabel}</span>
            </div>
            <div>
              <span className="font-medium text-[var(--cf-text)]">Contributions: </span>
              <span className="font-mono">
                Human: {contribs.human} · AI: {contribs.ai}
              </span>
            </div>
            <div>
              <span className="font-medium text-[var(--cf-text)]">Brand Context: </span>
              <span>
                {effectivePrimaryBrand} × {concept.partnerBrand}
              </span>
            </div>
          </div>

          {concept.briefSnapshot && (
            <div className="border-t border-[var(--cf-border)]/70 pt-2 space-y-1">
              <div className="font-medium text-[var(--cf-text)]">
                Originating Brief Context
              </div>
              {briefPartnerSummary && (
                <div className="text-[11px] text-[var(--cf-text-muted)]">
                  Partner scope: {briefPartnerSummary.label}
                </div>
              )}
              {getBusinessSizeShortLabel(concept.briefSnapshot.businessSize) && (
                <div className="text-[11px] text-[var(--cf-text-muted)]">
                  Business size: {getBusinessSizeShortLabel(concept.briefSnapshot.businessSize)}
                </div>
              )}
              {concept.briefSnapshot.operationalConstraints && (
                <div className="text-[11px] text-[var(--cf-text-muted)]">
                  Operational constraints: {concept.briefSnapshot.operationalConstraints}
                </div>
              )}
              {concept.briefSnapshot.businessObjective && (
                <div className="text-[11px] text-[var(--cf-text-muted)]">
                  Goal: {concept.briefSnapshot.businessObjective}
                </div>
              )}
            </div>
          )}

          {concept.branchedFromConceptId && (
            <div className="text-[11px] text-[var(--cf-gold-text)]">
              Pivot Branch: branched from v{concept.branchedFromVersion || 1}
            </div>
          )}

          {concept.contributions && concept.contributions.length > 0 && (
            <div className="border-t border-[var(--cf-border)]/70 pt-2 space-y-1">
              <div className="font-medium text-[var(--cf-text)]">
                Provenance Log ({concept.contributions.length})
              </div>
              <ul className="space-y-1 text-[11px]">
                {concept.contributions.map((entry) => (
                  <li key={entry.id}>
                    <span className="font-mono uppercase text-[var(--cf-gold-soft-text)]">
                      [{entry.actor}]
                    </span>{' '}
                    <span>{entry.summary}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {versionHistory.length > 0 && (
            <div className="border-t border-[var(--cf-border)]/70 pt-2 space-y-1">
              <div className="font-medium text-[var(--cf-text)]">
                Recorded Revisions ({versionHistory.length})
              </div>
              <ul className="space-y-1 text-[11px]">
                {versionHistory.map((rev) => (
                  <li key={`${rev.versionNumber}-${rev.timestamp}`}>
                    <span className="font-mono text-[var(--cf-gold-text)]">
                      v{rev.versionNumber}
                    </span>{' '}
                    <span className="text-[var(--cf-text-muted)]">
                      ({rev.editType || 'revision'}
                      {rev.actor ? ` · ${rev.actor}` : ''})
                    </span>
                    {rev.changeSummary ? `: ${rev.changeSummary}` : ''}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="text-[10px] font-mono text-[var(--cf-text-muted)] pt-1 border-t border-[var(--cf-border)]/50">
            Created {new Date(concept.createdAt).toLocaleString()}
          </div>
        </div>
      ),
    },
  ];

  const visibleSections = sections.filter((s) => s.available);
  const anyOpen = visibleSections.some((s) => Boolean(openSections[s.key]));

  return (
    <div className="border-t border-[var(--cf-border)] pt-2.5 space-y-1">
      <div className="flex items-center justify-between text-[11px] pb-1">
        <span className="uppercase tracking-[0.14em] text-[var(--cf-text-muted)] font-medium">
          Supporting Analysis ({visibleSections.length})
        </span>
        <button
          type="button"
          onClick={() => {
            if (anyOpen) {
              setOpenSections({});
            } else {
              const all: Partial<Record<SectionKey, boolean>> = {};
              for (const s of visibleSections) all[s.key] = true;
              setOpenSections(all);
            }
          }}
          className="text-[var(--cf-gold-text)] hover:underline underline-offset-4"
        >
          {anyOpen ? 'Collapse Sections' : 'Expand All'}
        </button>
      </div>

      <div className="divide-y divide-[var(--cf-border)]/70 border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)]">
        {visibleSections.map((sec) => {
          const isOpen = Boolean(openSections[sec.key]);
          return (
            <div key={sec.key}>
              <button
                type="button"
                data-testid={sec.key === 'history' ? 'concept-history-toggle' : undefined}
                aria-expanded={isOpen}
                onClick={() => toggle(sec.key)}
                className="w-full px-3 py-2 flex items-center justify-between gap-2 text-left text-xs hover:bg-[var(--cf-surface)] transition-colors"
              >
                <span className="font-medium text-[var(--cf-text)] truncate">
                  {sec.label}
                </span>
                <span className="inline-flex items-center gap-2 shrink-0 text-[11px] text-[var(--cf-text-muted)]">
                  <span className="hidden sm:inline truncate max-w-[140px]">
                    {sec.meta}
                  </span>
                  {isOpen ? (
                    <ChevronUp className="h-3.5 w-3.5" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5" />
                  )}
                </span>
              </button>
              {isOpen && (
                <div className="border-t border-[var(--cf-border)]/70 bg-[var(--cf-surface)] px-3.5 py-3">
                  {sec.render()}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

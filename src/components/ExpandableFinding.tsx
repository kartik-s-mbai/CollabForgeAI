import React, { useId, useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import type { StructuredFinding } from '../core/presentation';
import { InlineSourceLinks } from './SourcePresentation';

interface ExpandableFindingProps {
  finding: StructuredFinding;
  expanded?: boolean;
  onToggle?: () => void;
  defaultExpanded?: boolean;
  extraContent?: React.ReactNode;
}

/**
 * Individually expandable strategic finding (Level 2 summary -> Level 3 evidence & reasoning).
 * Uses clean hairline typography without pill clutter so users can inspect one specific
 * finding at a time without opening an entire wall of prose.
 */
export function ExpandableFinding({
  finding,
  expanded: controlledExpanded,
  onToggle,
  defaultExpanded = false,
  extraContent,
}: ExpandableFindingProps) {
  const [internalOpen, setInternalOpen] = useState(defaultExpanded);
  const contentId = useId();
  const isControlled = controlledExpanded !== undefined;
  const open = isControlled ? controlledExpanded : internalOpen;

  const hasDetail = Boolean(
    (finding.reasoning && finding.reasoning !== finding.summary) ||
      finding.supportingEvidence ||
      finding.contradictoryEvidence ||
      (finding.assumptions && finding.assumptions.length > 0) ||
      finding.uncertainties ||
      (finding.sources && finding.sources.length > 0) ||
      extraContent
  );

  const handleToggle = () => {
    if (!hasDetail) return;
    if (isControlled) {
      onToggle?.();
    } else {
      setInternalOpen((v) => !v);
    }
  };

  const labelTone =
    finding.severity === 'risk'
      ? 'text-[var(--cf-danger-text)]'
      : finding.severity === 'warning'
        ? 'text-[var(--cf-warn-text)]'
        : finding.severity === 'positive'
          ? 'text-[var(--cf-ok-text)]'
          : 'text-[var(--cf-gold-text)]';

  return (
    <div className="border-b border-[var(--cf-border)]/70 last:border-b-0 py-2">
      <button
        type="button"
        onClick={handleToggle}
        disabled={!hasDetail}
        aria-expanded={hasDetail ? open : undefined}
        aria-controls={hasDetail ? contentId : undefined}
        className={`w-full flex items-start justify-between gap-3 text-left transition-colors ${
          hasDetail
            ? 'hover:text-[var(--cf-gold-text)] cursor-pointer'
            : 'cursor-default'
        }`}
      >
        <div className="min-w-0 flex-1 text-xs leading-relaxed text-[var(--cf-text)]">
          {finding.categoryLabel && (
            <>
              <span className={`font-semibold ${labelTone}`}>
                {finding.categoryLabel}
              </span>
              <span className="mx-1.5 text-[var(--cf-border)]" aria-hidden="true">
                ·
              </span>
            </>
          )}
          <span>{finding.summary}</span>
        </div>

        {hasDetail && (
          <span className="inline-flex items-center gap-1 shrink-0 text-[11px] text-[var(--cf-text-muted)] pt-0.5">
            <span className="hidden sm:inline">{open ? 'Hide' : 'Details'}</span>
            {open ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
          </span>
        )}
      </button>

      {hasDetail && open && (
        <div
          id={contentId}
          className="mt-2.5 ml-0 sm:ml-2 pl-3 border-l border-[var(--cf-border)] space-y-2 text-xs text-[var(--cf-text-secondary)]"
        >
          {finding.reasoning && finding.reasoning !== finding.summary && (
            <p className="leading-relaxed text-[var(--cf-text)]">
              {finding.reasoning}
            </p>
          )}

          {finding.supportingEvidence && (
            <div>
              <span className="font-medium text-[var(--cf-text)]">
                Supporting Evidence:{' '}
              </span>
              <span>{finding.supportingEvidence}</span>
            </div>
          )}

          {finding.contradictoryEvidence && (
            <div>
              <span className="font-medium text-[var(--cf-warn-text)]">
                Counter-Evidence / Tension:{' '}
              </span>
              <span>{finding.contradictoryEvidence}</span>
            </div>
          )}

          {finding.assumptions && finding.assumptions.length > 0 && (
            <div>
              <span className="font-medium text-[var(--cf-text)]">
                Assumptions:{' '}
              </span>
              <span>{finding.assumptions.join(' · ')}</span>
            </div>
          )}

          {finding.uncertainties && (
            <div className="text-[var(--cf-text-muted)]">
              <span className="font-medium text-[var(--cf-text-secondary)]">
                Uncertainty:{' '}
              </span>
              <span>{finding.uncertainties}</span>
            </div>
          )}

          {finding.sources && finding.sources.length > 0 && (
            <InlineSourceLinks
              sourceIds={
                finding.sourceIds && finding.sourceIds.length > 0
                  ? finding.sourceIds
                  : finding.sources.map((s) => s.id)
              }
              sources={finding.sources}
            />
          )}

          {extraContent}
        </div>
      )}
    </div>
  );
}

interface ExpandableFindingListProps {
  title?: string;
  subtitle?: string;
  findings: StructuredFinding[];
  showExpandAllToggle?: boolean;
  defaultExpandAll?: boolean;
  emptyText?: string;
  tone?: 'neutral' | 'positive' | 'risk';
}

export function ExpandableFindingList({
  title,
  subtitle,
  findings,
  showExpandAllToggle = true,
  defaultExpandAll = false,
  emptyText,
  tone = 'neutral',
}: ExpandableFindingListProps) {
  const [openMap, setOpenMap] = useState<Record<string, boolean>>(() => {
    if (!defaultExpandAll) return {};
    const initial: Record<string, boolean> = {};
    for (const f of findings) initial[f.id] = true;
    return initial;
  });

  if (findings.length === 0) {
    if (!emptyText) return null;
    return <p className="text-xs text-[var(--cf-text-muted)]">{emptyText}</p>;
  }

  const allExpanded = findings.every((f) => Boolean(openMap[f.id]));

  const toggleAll = () => {
    const next: Record<string, boolean> = {};
    for (const f of findings) {
      next[f.id] = !allExpanded;
    }
    setOpenMap(next);
  };

  const titleClass =
    tone === 'risk'
      ? 'text-[var(--cf-danger-text)]'
      : tone === 'positive'
        ? 'text-[var(--cf-ok-text)]'
        : 'text-[var(--cf-gold-text)]';

  return (
    <div className="space-y-1.5">
      {(title || (showExpandAllToggle && findings.length > 1)) && (
        <div className="flex flex-wrap items-baseline justify-between gap-2 pb-1 border-b border-[var(--cf-border)]">
          <div>
            {title && (
              <h3 className={`text-[11px] uppercase tracking-[0.14em] font-semibold ${titleClass}`}>
                {title}
              </h3>
            )}
            {subtitle && (
              <p className="text-[11px] text-[var(--cf-text-muted)]">{subtitle}</p>
            )}
          </div>
          {showExpandAllToggle && findings.length > 1 && (
            <button
              type="button"
              onClick={toggleAll}
              className="text-[11px] text-[var(--cf-gold-text)] hover:underline underline-offset-4 whitespace-nowrap"
            >
              {allExpanded ? 'Collapse All' : 'Expand All'}
            </button>
          )}
        </div>
      )}

      <div>
        {findings.map((finding) => (
          <ExpandableFinding
            key={finding.id}
            finding={finding}
            expanded={Boolean(openMap[finding.id])}
            onToggle={() =>
              setOpenMap((prev) => ({ ...prev, [finding.id]: !prev[finding.id] }))
            }
          />
        ))}
      </div>
    </div>
  );
}

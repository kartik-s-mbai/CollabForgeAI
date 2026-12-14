import { ExternalLink } from 'lucide-react';
import { formatSourceForDisplay } from '../core/sources';
import type { GroundedSource, SourceTypeCategory } from '../core/types';
import { SafeInlineMarkdown, stripInlineMarkdown } from './SafeInlineMarkdown';

function categoryBadgeClass(cat: SourceTypeCategory): string {
  switch (cat) {
    case 'Peer-reviewed academic research':
    case 'Government and institutional publications':
      return 'border-[var(--cf-ok-border)] bg-[var(--cf-ok-bg)] text-[var(--cf-ok-text)]';
    case 'Academic institution publications':
    case 'Official company publications':
    case 'Established media and trade publications':
      return 'border-[var(--cf-gold)]/50 bg-[var(--cf-gold-soft-bg)] text-[var(--cf-gold-soft-text)]';
    case 'Specialist publications and blogs':
    case 'Collaborative reference sources':
      return 'border-[var(--cf-border)] bg-[var(--cf-surface)] text-[var(--cf-text-secondary)]';
    case 'Commercial and affiliate publications':
    case 'Forums and social media':
      return 'border-[var(--cf-warn-border)] bg-[var(--cf-warn-bg)] text-[var(--cf-warn-text)]';
    default:
      return 'border-[var(--cf-border)] bg-[var(--cf-surface)] text-[var(--cf-text-muted)]';
  }
}

interface InlineSourceLinksProps {
  sourceIds?: string[];
  sources: GroundedSource[];
  researchedBrands?: string[];
}

export function InlineSourceLinks({
  sourceIds,
  sources,
  researchedBrands,
}: InlineSourceLinksProps) {
  const resolved = sourceIds
    ? sourceIds
        .map((sid) => sources.find((s) => s.id === sid))
        .filter((s): s is GroundedSource => Boolean(s))
    : sources;

  if (resolved.length === 0) return null;

  return (
    <div className="flex flex-wrap gap-x-3 gap-y-1.5 pt-1">
      {resolved.map((src) => {
        const display = formatSourceForDisplay(src, { researchedBrands });
        const badgeText = display.publisherLabel || display.displayTitle;
        const cleanSnippetForTooltip = display.snippet
          ? stripInlineMarkdown(display.snippet)
          : undefined;
        return (
          <a
            key={src.id}
            href={display.href}
            target="_blank"
            rel="noopener noreferrer"
            title={
              cleanSnippetForTooltip
                ? `[${display.sourceCategory}] ${display.displayTitle}: ${cleanSnippetForTooltip}`
                : `[${display.sourceCategory}] ${display.displayTitle}`
            }
            className="inline-flex items-center gap-1 text-[11px] text-[var(--cf-gold-soft-text)] hover:text-[var(--cf-gold-text)] underline underline-offset-2"
          >
            <span className="font-mono text-[var(--cf-gold-text)]">[{display.id}]</span>
            <span className="max-w-[200px] truncate">{badgeText}</span>
            <span className="text-[10px] text-[var(--cf-text-muted)] no-underline">
              ({display.sourceCategory})
            </span>
            {display.publicationDate && (
              <span className="text-[var(--cf-text-muted)] no-underline">
                {display.publicationDate}
              </span>
            )}
            <ExternalLink className="h-2.5 w-2.5 shrink-0" />
          </a>
        );
      })}
    </div>
  );
}

interface SourceCardListProps {
  sources: Array<GroundedSource & { stages?: string[] }>;
  showSnippets?: boolean;
  compact?: boolean;
  researchedBrands?: string[];
}

export function SourceCardList({
  sources,
  showSnippets = true,
  compact = false,
  researchedBrands,
}: SourceCardListProps) {
  if (sources.length === 0) return null;

  // Detect identical snippet strings duplicated across multiple distinct sources
  // so legacy or shared AI summaries are never presented as verbatim source-specific excerpts.
  const snippetFrequency = new Map<string, number>();
  for (const s of sources) {
    const trimmed = s.snippet?.trim();
    if (trimmed) {
      snippetFrequency.set(trimmed, (snippetFrequency.get(trimmed) || 0) + 1);
    }
  }

  return (
    <div className={compact ? 'grid gap-2 sm:grid-cols-2' : 'grid gap-2.5 sm:grid-cols-2'}>
      {sources.map((src) => {
        const display = formatSourceForDisplay(src, { researchedBrands });
        const rawSnippet = display.snippet;
        const isDuplicatedAcrossSources =
          Boolean(rawSnippet) && (snippetFrequency.get(rawSnippet!) || 0) > 1;
        const isRetrievedExcerpt =
          display.snippetType === 'retrieved-excerpt' && !isDuplicatedAcrossSources;
        const isAiSynthesis =
          Boolean(rawSnippet) &&
          (display.snippetType === 'ai-synthesis' || isDuplicatedAcrossSources);

        return (
          <a
            key={`${src.id}-${src.url}`}
            href={display.href}
            target="_blank"
            rel="noopener noreferrer"
            className="group border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] px-3.5 py-2.5 text-xs hover:border-[var(--cf-gold)] transition-colors flex flex-col justify-between gap-1.5"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px]">
                  <span className="font-mono text-[var(--cf-gold-text)] font-medium">
                    [{display.id}]
                  </span>
                  {display.publisherLabel && (
                    <span className="text-[var(--cf-gold-soft-text)] font-medium">
                      {display.publisherLabel}
                    </span>
                  )}
                  {display.publicationDate && (
                    <span className="font-mono text-[var(--cf-text-muted)]">
                      · {display.publicationDate}
                    </span>
                  )}
                  {src.stages && src.stages.length > 0 && (
                    <span className="text-[var(--cf-text-muted)]">
                      · {src.stages.join(', ')}
                    </span>
                  )}
                </div>
                <div className="text-[var(--cf-text)] group-hover:text-[var(--cf-gold-text)] leading-snug line-clamp-2 font-medium">
                  {display.displayTitle}
                </div>
                <div>
                  <span
                    className={`inline-block border px-1.5 py-0.5 text-[10px] leading-tight ${categoryBadgeClass(
                      display.sourceCategory
                    )}`}
                  >
                    {display.sourceCategory}
                  </span>
                </div>
              </div>
              <ExternalLink className="h-3.5 w-3.5 shrink-0 text-[var(--cf-text-muted)] group-hover:text-[var(--cf-gold-text)] mt-0.5" />
            </div>
            {showSnippets && rawSnippet && !isDuplicatedAcrossSources && (
              <div className="text-[11px] leading-relaxed text-[var(--cf-text-secondary)] line-clamp-3 border-t border-[var(--cf-border)]/70 pt-1.5">
                <span className="font-medium text-[var(--cf-text-muted)] mr-1">
                  {isRetrievedExcerpt
                    ? 'Source excerpt:'
                    : isAiSynthesis
                      ? 'Grounded synthesis:'
                      : 'Source context:'}
                </span>
                <SafeInlineMarkdown text={rawSnippet} />
              </div>
            )}
            {showSnippets && (!rawSnippet || isDuplicatedAcrossSources) && (
              <div className="text-[10px] text-[var(--cf-text-muted)] border-t border-[var(--cf-border)]/50 pt-1">
                Source-specific excerpt unavailable; open link to verify full text.
              </div>
            )}
          </a>
        );
      })}
    </div>
  );
}

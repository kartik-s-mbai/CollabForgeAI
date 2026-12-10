import { ExternalLink } from 'lucide-react';
import { formatSourceForDisplay } from '../core/sources';
import type { GroundedSource } from '../core/types';

interface InlineSourceLinksProps {
  sourceIds?: string[];
  sources: GroundedSource[];
}

export function InlineSourceLinks({ sourceIds, sources }: InlineSourceLinksProps) {
  const resolved = sourceIds
    ? sourceIds
        .map((sid) => sources.find((s) => s.id === sid))
        .filter((s): s is GroundedSource => Boolean(s))
    : sources;

  if (resolved.length === 0) return null;

  return (
    <div className="flex flex-wrap gap-x-3 gap-y-1.5 pt-1">
      {resolved.map((src) => {
        const display = formatSourceForDisplay(src);
        const badgeText = display.publisherLabel || display.displayTitle;
        return (
          <a
            key={src.id}
            href={display.href}
            target="_blank"
            rel="noopener noreferrer"
            title={
              display.snippet
                ? `${display.displayTitle} — ${display.snippet}`
                : display.displayTitle
            }
            className="inline-flex items-center gap-1 text-[11px] text-[#E4D4B5] hover:text-[#C6A66B] underline underline-offset-2"
          >
            <span className="font-mono text-[#C6A66B]">[{display.id}]</span>
            <span className="max-w-[220px] truncate">{badgeText}</span>
            {display.publicationDate && (
              <span className="text-[#A09D96] no-underline">
                ({display.publicationDate})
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
}

export function SourceCardList({
  sources,
  showSnippets = true,
  compact = false,
}: SourceCardListProps) {
  if (sources.length === 0) return null;

  return (
    <div className={compact ? 'grid gap-2 sm:grid-cols-2' : 'grid gap-2.5 sm:grid-cols-2'}>
      {sources.map((src) => {
        const display = formatSourceForDisplay(src);
        return (
          <a
            key={`${src.id}-${src.url}`}
            href={display.href}
            target="_blank"
            rel="noopener noreferrer"
            className="group border border-[#2C2A27] bg-[#101010] px-3.5 py-2.5 text-xs hover:border-[#C6A66B] transition-colors flex flex-col justify-between gap-1.5"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0 space-y-0.5">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px]">
                  <span className="font-mono text-[#C6A66B] font-medium">
                    [{display.id}]
                  </span>
                  {display.publisherLabel && (
                    <span className="text-[#E4D4B5] font-medium">
                      {display.publisherLabel}
                    </span>
                  )}
                  {display.publicationDate && (
                    <span className="font-mono text-[#A09D96]">
                      · {display.publicationDate}
                    </span>
                  )}
                  {src.stages && src.stages.length > 0 && (
                    <span className="text-[#A09D96]">· {src.stages.join(', ')}</span>
                  )}
                </div>
                <div className="text-[#F3F0E9] group-hover:text-[#E4D4B5] leading-snug line-clamp-2">
                  {display.displayTitle}
                </div>
              </div>
              <ExternalLink className="h-3.5 w-3.5 shrink-0 text-[#A09D96] group-hover:text-[#C6A66B] mt-0.5" />
            </div>
            {showSnippets && display.snippet && (
              <p className="text-[11px] leading-relaxed text-[#A09D96] line-clamp-2 border-t border-[#2C2A27]/60 pt-1.5">
                {display.snippet}
              </p>
            )}
          </a>
        );
      })}
    </div>
  );
}

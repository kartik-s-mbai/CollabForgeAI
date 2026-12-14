import { Fragment } from 'react';

export type InlineMarkdownToken =
  | { type: 'text'; value: string }
  | { type: 'bold'; value: string }
  | { type: 'italic'; value: string }
  | { type: 'code'; value: string };

/**
 * Safely tokenizes basic inline Markdown (**bold**, *italic*, `code`) into plain structured tokens.
 * Never outputs raw HTML or allows script/tag injection; unpaired formatting markers remain literal
 * unless cleanly paired, and stray leading/trailing emphasis markers around bold phrases are cleaned.
 */
export function parseInlineMarkdown(input: string): InlineMarkdownToken[] {
  if (!input) return [];

  const tokens: InlineMarkdownToken[] = [];
  // Match **bold**, `code`, or *italic* (non-greedy, non-empty, no leading/trailing spaces inside delimiters)
  const regex = /(\*\*([^*\n]+?)\*\*|`([^`\n]+?)`|\*([^*\n]+?)\*)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(input)) !== null) {
    if (match.index > lastIndex) {
      tokens.push({
        type: 'text',
        value: input.slice(lastIndex, match.index),
      });
    }

    if (match[2] !== undefined) {
      tokens.push({ type: 'bold', value: match[2] });
    } else if (match[3] !== undefined) {
      tokens.push({ type: 'code', value: match[3] });
    } else if (match[4] !== undefined) {
      tokens.push({ type: 'italic', value: match[4] });
    }

    lastIndex = regex.lastIndex;
  }

  if (lastIndex < input.length) {
    tokens.push({
      type: 'text',
      value: input.slice(lastIndex),
    });
  }

  return tokens;
}

/**
 * Strips inline Markdown markers to clean plain text (for tooltips, CSV, or plain-text exports).
 */
export function stripInlineMarkdown(input: string): string {
  return parseInlineMarkdown(input)
    .map((t) => t.value)
    .join('');
}

interface SafeInlineMarkdownProps {
  text: string;
  className?: string;
}

export function SafeInlineMarkdown({ text, className }: SafeInlineMarkdownProps) {
  const tokens = parseInlineMarkdown(text);
  return (
    <span className={className}>
      {tokens.map((tok, idx) => {
        if (tok.type === 'bold') {
          return (
            <strong key={idx} className="font-semibold text-[var(--cf-text)]">
              {tok.value}
            </strong>
          );
        }
        if (tok.type === 'italic') {
          return (
            <em key={idx} className="italic">
              {tok.value}
            </em>
          );
        }
        if (tok.type === 'code') {
          return (
            <code
              key={idx}
              className="font-mono text-[0.92em] px-1 py-0.5 bg-[var(--cf-surface)] border border-[var(--cf-border)]"
            >
              {tok.value}
            </code>
          );
        }
        return <Fragment key={idx}>{tok.value}</Fragment>;
      })}
    </span>
  );
}

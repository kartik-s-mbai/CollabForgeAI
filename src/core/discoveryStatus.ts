import type { DiscoveryQuestion } from './types.ts';

export interface DiscoveryQuestionStatusSummary {
  totalCount: number;
  answeredCount: number;
  unknownCount: number;
  unansweredCount: number;
  resolvedOrAcknowledgedCount: number;
  summaryLabel: string;
}

/**
 * Separates genuinely answered discovery questions from those marked Unknown or left unanswered.
 * Questions marked Unknown are NEVER counted as answered, while still allowing users to proceed.
 */
export function summarizeDiscoveryQuestionStatus(
  questions: DiscoveryQuestion[]
): DiscoveryQuestionStatusSummary {
  const totalCount = questions.length;
  let answeredCount = 0;
  let unknownCount = 0;
  let unansweredCount = 0;

  for (const q of questions) {
    if (q.markedUnknown) {
      unknownCount += 1;
    } else if (typeof q.answer === 'string' && q.answer.trim().length > 0) {
      answeredCount += 1;
    } else {
      unansweredCount += 1;
    }
  }

  const parts: string[] = [`${answeredCount} of ${totalCount} answered`];
  if (unknownCount > 0) {
    parts.push(`${unknownCount} marked Unknown`);
  }
  if (unansweredCount > 0 && unknownCount === 0 && answeredCount < totalCount) {
    parts.push(`${unansweredCount} unanswered`);
  } else if (unansweredCount > 0 && unknownCount > 0) {
    parts.push(`${unansweredCount} unanswered`);
  }

  return {
    totalCount,
    answeredCount,
    unknownCount,
    unansweredCount,
    resolvedOrAcknowledgedCount: answeredCount + unknownCount,
    summaryLabel: parts.join(' · '),
  };
}

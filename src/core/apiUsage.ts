export type EstimatedWorkflowAction =
  | 'brand-research'
  | 'discovery-questions'
  | 'ideate-portfolio'
  | 'collab-questions'
  | 'collab-expand'
  | 'evaluate-concept'
  | 'reassess-criterion'
  | 'devils-advocate'
  | 'refine-concept'
  | 'generate-prototype'
  | 'report-summary'
  | 'experiment-run';

export interface ApiCallEstimate {
  estimatedCalls: number;
  label: string;
  breakdown: string;
  disclaimer: string;
}

const ESTIMATE_DISCLAIMER =
  'Approximate Gemini API call count only. CollabForgeAI does not inspect real-time quota, billing credits, or response times.';

export function estimateWorkflowApiCalls(
  action: EstimatedWorkflowAction,
  options: {
    groundedResearch?: boolean;
    repeatCount?: number;
  } = {}
): ApiCallEstimate {
  const grounded = options.groundedResearch ?? true;
  const repeats = Math.max(1, options.repeatCount ?? 1);

  switch (action) {
    case 'brand-research':
      return {
        estimatedCalls: 2,
        label: 'Approx. 2 API requests',
        breakdown: '1 Google Search grounded brand research pass + 1 profile synthesis call.',
        disclaimer: ESTIMATE_DISCLAIMER,
      };
    case 'discovery-questions':
      return {
        estimatedCalls: 1,
        label: 'Approx. 1 API request',
        breakdown: '1 brief gap analysis call for follow-up questions.',
        disclaimer: ESTIMATE_DISCLAIMER,
      };
    case 'ideate-portfolio':
      return {
        estimatedCalls: grounded ? 2 : 1,
        label: `Approx. ${grounded ? 2 : 1} API request${grounded ? 's' : ''}`,
        breakdown: grounded
          ? '1 Google Search precedent research call + 1 portfolio synthesis call.'
          : '1 ungrounded ideation synthesis call.',
        disclaimer: ESTIMATE_DISCLAIMER,
      };
    case 'collab-questions':
      return {
        estimatedCalls: 1,
        label: 'Approx. 1 API request',
        breakdown: '1 collaborative follow-up question generation call.',
        disclaimer: ESTIMATE_DISCLAIMER,
      };
    case 'collab-expand':
      return {
        estimatedCalls: grounded ? 2 : 1,
        label: `Approx. ${grounded ? 2 : 1} API request${grounded ? 's' : ''}`,
        breakdown: grounded
          ? '1 Google Search partner research call + 1 collaborative expansion call.'
          : '1 collaborative expansion call.',
        disclaimer: ESTIMATE_DISCLAIMER,
      };
    case 'evaluate-concept':
      return {
        estimatedCalls: grounded ? 2 : 1,
        label: `Approx. ${grounded ? 2 : 1} API request${grounded ? 's' : ''}`,
        breakdown: grounded
          ? '1 concept-specific Google Search research call + 1 structured 18-subcriterion scoring call.'
          : '1 structured 18-subcriterion scoring call.',
        disclaimer: ESTIMATE_DISCLAIMER,
      };
    case 'reassess-criterion':
      return {
        estimatedCalls: grounded ? 2 : 1,
        label: `Approx. ${grounded ? 2 : 1} API request${grounded ? 's' : ''}`,
        breakdown: grounded
          ? '1 targeted Google Search evidence call + 1 single-criterion re-audit call.'
          : '1 single-criterion re-audit call (reusing existing verified and user-supplied evidence).',
        disclaimer: ESTIMATE_DISCLAIMER,
      };
    case 'devils-advocate':
      return {
        estimatedCalls: grounded ? 2 : 1,
        label: `Approx. ${grounded ? 2 : 1} API request${grounded ? 's' : ''}`,
        breakdown: grounded
          ? '1 adversarial risk web research call + 1 Devil’s Advocate critique call.'
          : '1 Devil’s Advocate critique call.',
        disclaimer: ESTIMATE_DISCLAIMER,
      };
    case 'refine-concept':
      return {
        estimatedCalls: grounded ? 2 : 1,
        label: `Approx. ${grounded ? 2 : 1} API request${grounded ? 's' : ''}`,
        breakdown: grounded
          ? '1 concept revision call + 1 matched rubric re-scoring call.'
          : '1 concept revision call.',
        disclaimer: ESTIMATE_DISCLAIMER,
      };
    case 'generate-prototype':
      return {
        estimatedCalls: 1,
        label: 'Approx. 1 API request',
        breakdown: '1 partial prototype, service blueprint, and hypothetical GEO plan call.',
        disclaimer: ESTIMATE_DISCLAIMER,
      };
    case 'report-summary':
      return {
        estimatedCalls: 1,
        label: 'Approx. 1 API request',
        breakdown: '1 executive report narrative synthesis call.',
        disclaimer: ESTIMATE_DISCLAIMER,
      };
    case 'experiment-run': {
      const perRun = grounded ? 2 : 1;
      const total = perRun * repeats;
      return {
        estimatedCalls: total,
        label: `Approx. ${total} API request${total === 1 ? '' : 's'} (${repeats} sequential run${repeats === 1 ? '' : 's'})`,
        breakdown: grounded
          ? `${repeats} run${repeats === 1 ? '' : 's'} x (1 grounded research call + 1 synthesis call), executed sequentially.`
          : `${repeats} run${repeats === 1 ? '' : 's'} x 1 ungrounded generation call, executed sequentially.`,
        disclaimer: ESTIMATE_DISCLAIMER,
      };
    }
  }
}

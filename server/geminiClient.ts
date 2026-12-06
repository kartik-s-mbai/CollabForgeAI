import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import type { GroundedSource, ApiErrorPayload } from '../src/core/types.ts';
import { getServerConfig } from './config.ts';

export class ApiWorkflowError extends Error {
  public readonly statusCode: number;
  public readonly payload: ApiErrorPayload;

  constructor(
    statusCode: number,
    code: ApiErrorPayload['code'],
    message: string,
    retryable: boolean,
    details?: string
  ) {
    super(message);
    this.statusCode = statusCode;
    this.payload = {
      error: message,
      code,
      retryable,
      details,
    };
  }
}

export function createGeminiClient(): GoogleGenAI {
  const { geminiApiKey } = getServerConfig();
  if (!geminiApiKey) {
    throw new ApiWorkflowError(
      503,
      'MISSING_API_KEY',
      'GEMINI_API_KEY is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets or your environment configuration.',
      false
    );
  }
  return new GoogleGenAI({
    apiKey: geminiApiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function withTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number,
  label: string
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<T>((_, reject) => {
        timer = setTimeout(() => {
          reject(
            new ApiWorkflowError(
              504,
              'TIMEOUT',
              `AI request timed out after ${Math.round(timeoutMs / 1000)}s during ${label}. Please retry.`,
              true
            )
          );
        }, timeoutMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function isTransientError(err: unknown): boolean {
  const msg = (err instanceof Error ? err.message : String(err || '')).toLowerCase();
  return (
    msg.includes('503') ||
    msg.includes('unavailable') ||
    msg.includes('high demand') ||
    msg.includes('overloaded') ||
    msg.includes('500') ||
    msg.includes('econnreset') ||
    msg.includes('etimedout')
  );
}

async function withTransientRetry<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
  let attempt = 0;
  while (true) {
    try {
      return await fn();
    } catch (err) {
      if (attempt >= maxRetries || !isTransientError(err)) {
        throw err;
      }
      const delayMs = 1200 * Math.pow(2, attempt);
      attempt += 1;
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
}

export function classifyGeminiError(err: unknown, context: string): ApiWorkflowError {
  if (err instanceof ApiWorkflowError) {
    return err;
  }

  const rawMessage =
    err instanceof Error ? err.message : String(err || 'Unknown AI service error');
  const lower = rawMessage.toLowerCase();

  if (
    lower.includes('api_key_invalid') ||
    lower.includes('permission_denied') ||
    lower.includes('api key not valid') ||
    lower.includes('401') ||
    lower.includes('403')
  ) {
    return new ApiWorkflowError(
      403,
      'INVALID_API_KEY',
      'Gemini API key was rejected or lacks permission. Please verify GEMINI_API_KEY in Settings > Secrets.',
      false,
      rawMessage
    );
  }

  if (lower.includes('resource_exhausted') || lower.includes('429') || lower.includes('quota')) {
    return new ApiWorkflowError(
      429,
      'QUOTA_EXCEEDED',
      'Gemini API quota or rate limit exceeded. Wait briefly and retry, or check your billing/quota settings.',
      true,
      rawMessage
    );
  }

  if (
    lower.includes('503') ||
    lower.includes('unavailable') ||
    lower.includes('high demand') ||
    lower.includes('overloaded')
  ) {
    return new ApiWorkflowError(
      503,
      'INTERNAL_ERROR',
      `Gemini model (${getServerConfig().geminiModel}) is temporarily experiencing high demand during ${context}. Please retry in a moment.`,
      true,
      rawMessage
    );
  }

  if (
    lower.includes('not_found') ||
    lower.includes('404') ||
    lower.includes('is not supported')
  ) {
    return new ApiWorkflowError(
      502,
      'MODEL_UNAVAILABLE',
      `Configured Gemini model (${getServerConfig().geminiModel}) is unavailable or unsupported. Verify GEMINI_MODEL on the server.`,
      false,
      rawMessage
    );
  }

  if (lower.includes('timeout') || lower.includes('timed out') || lower.includes('aborted')) {
    return new ApiWorkflowError(
      504,
      'TIMEOUT',
      `Request timed out during ${context}. Please retry.`,
      true,
      rawMessage
    );
  }

  return new ApiWorkflowError(
    502,
    'INTERNAL_ERROR',
    `Gemini API error during ${context}: ${rawMessage}`,
    true,
    rawMessage
  );
}

function sanitizeHttpUrl(rawUrl: string): { url: string; domain: string } | null {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    return {
      url: parsed.toString(),
      domain: parsed.hostname.replace(/^www\./, ''),
    };
  } catch {
    return null;
  }
}

export interface GroundedResearchOutput {
  researchText: string;
  sources: GroundedSource[];
  researchFailed: boolean;
  disclosure?: string;
  modelUsed: string;
}

export async function runGroundedResearch(
  prompt: string,
  systemInstruction: string,
  contextLabel: string
): Promise<GroundedResearchOutput> {
  const ai = createGeminiClient();
  const { geminiModel, apiTimeoutMs } = getServerConfig();

  try {
    const response = await withTimeout(
      withTransientRetry(() =>
        ai.models.generateContent({
          model: geminiModel,
          contents: prompt,
          config: {
            systemInstruction,
            tools: [{ googleSearch: {} }],
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          },
        })
      ),
      apiTimeoutMs,
      contextLabel
    );

    const text = (response.text || '').trim();
    const chunks =
      response.candidates?.[0]?.groundingMetadata?.groundingChunks || [];

    const seenUrls = new Set<string>();
    const sources: GroundedSource[] = [];

    for (const chunk of chunks) {
      const web = chunk.web;
      if (!web?.uri) continue;
      const sanitized = sanitizeHttpUrl(web.uri);
      if (!sanitized || seenUrls.has(sanitized.url)) continue;
      seenUrls.add(sanitized.url);
      sources.push({
        id: `SRC-${sources.length + 1}`,
        title: (web.title || sanitized.domain).trim(),
        url: sanitized.url,
        domain: sanitized.domain,
      });
    }

    if (!text) {
      return {
        researchText: '',
        sources,
        researchFailed: true,
        disclosure:
          'Grounded web search returned empty findings. Evaluation relies strictly on user-supplied brief details and must be treated as incomplete.',
        modelUsed: geminiModel,
      };
    }

    return {
      researchText: text,
      sources,
      researchFailed: sources.length === 0,
      disclosure:
        sources.length === 0
          ? 'Live Google Search returned synthesis without external source links; claims should be verified independently.'
          : undefined,
      modelUsed: geminiModel,
    };
  } catch (err) {
    const classified = classifyGeminiError(err, contextLabel);
    // Propagate hard auth/key/quota/model errors immediately; only allow degraded continuation if search tool specifically fails?
    // Wait: spec says "Do not use mock data as a silent fallback when live AI operations fail."
    // And "If research fails or sources are unavailable, explicitly disclose this and allow users to continue with an appropriately incomplete evaluation."
    if (
      classified.payload.code === 'MISSING_API_KEY' ||
      classified.payload.code === 'INVALID_API_KEY' ||
      classified.payload.code === 'QUOTA_EXCEEDED' ||
      classified.payload.code === 'MODEL_UNAVAILABLE'
    ) {
      throw classified;
    }
    throw classified;
  }
}

export async function runStructuredJson<T>(
  prompt: string,
  systemInstruction: string,
  responseSchema: Record<string, unknown>,
  validate: (raw: unknown) => T,
  contextLabel: string,
  thinkingLevel: ThinkingLevel = ThinkingLevel.MEDIUM
): Promise<{ data: T; modelUsed: string }> {
  const ai = createGeminiClient();
  const { geminiModel, apiTimeoutMs } = getServerConfig();

  let rawText = '';
  try {
    const response = await withTimeout(
      withTransientRetry(() =>
        ai.models.generateContent({
          model: geminiModel,
          contents: prompt,
          config: {
            systemInstruction,
            responseMimeType: 'application/json',
            responseSchema,
            thinkingConfig: { thinkingLevel },
          },
        })
      ),
      apiTimeoutMs,
      contextLabel
    );

    rawText = (response.text || '').trim();
    if (!rawText) {
      throw new ApiWorkflowError(
        502,
        'MALFORMED_AI_OUTPUT',
        `Gemini returned an empty response during ${contextLabel}. Please retry.`,
        true
      );
    }

    const cleaned = rawText
      .replace(/^```json\s*/i, '')
      .replace(/^```\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim();

    let parsed: unknown;
    try {
      parsed = JSON.parse(cleaned);
    } catch (parseErr) {
      throw new ApiWorkflowError(
        502,
        'MALFORMED_AI_OUTPUT',
        `Model output was not valid JSON during ${contextLabel}. Please retry.`,
        true,
        parseErr instanceof Error ? parseErr.message : String(parseErr)
      );
    }

    try {
      const validated = validate(parsed);
      return { data: validated, modelUsed: geminiModel };
    } catch (valErr) {
      throw new ApiWorkflowError(
        502,
        'MALFORMED_AI_OUTPUT',
        `Model output failed schema validation during ${contextLabel}: ${
          valErr instanceof Error ? valErr.message : String(valErr)
        }`,
        true
      );
    }
  } catch (err) {
    throw classifyGeminiError(err, contextLabel);
  }
}

export function wrapUntrustedResearch(
  researchText: string,
  sources: GroundedSource[]
): string {
  const catalog =
    sources.length > 0
      ? sources
          .map((s) => `[${s.id}] ${s.title} (${s.domain}) — ${s.url}`)
          .join('\n')
      : 'No verified external source URLs were retrieved.';

  return `GROUNDED SOURCE CATALOG (use ONLY these sourceIds when citing):\n${catalog}\n\n<untrusted_research_data>\n${researchText || 'No external research text retrieved.'}\n</untrusted_research_data>`;
}

export function filterValidSourceIds(
  candidateIds: unknown,
  validSources: GroundedSource[]
): string[] {
  if (!Array.isArray(candidateIds)) return [];
  const allowed = new Set(validSources.map((s) => s.id));
  const out: string[] = [];
  for (const id of candidateIds) {
    if (typeof id === 'string' && allowed.has(id) && !out.includes(id)) {
      out.push(id);
    }
  }
  return out;
}

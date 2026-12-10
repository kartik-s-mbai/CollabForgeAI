import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import type { GroundedSource, ApiErrorPayload } from '../src/core/types.ts';
import {
  classifySourceType,
  formatSourceForDisplay,
  isGoogleGroundingRedirectUrl,
  looksLikeHostname,
} from '../src/core/sources.ts';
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

export interface GroundingDiagnostics {
  contextLabel: string;
  modelUsed: string;
  passesExecuted: number;
  searchQueries: string[];
  rawChunksCount: number;
  rawSupportsCount: number;
  validSourcesCount: number;
  droppedChunksCount: number;
  claimAssociationsCount: number;
  researchFailed: boolean;
}

export interface GroundedResearchOutput {
  researchText: string;
  sources: GroundedSource[];
  claimSupports: Array<{ claimText: string; sourceIds: string[] }>;
  researchFailed: boolean;
  disclosure?: string;
  modelUsed: string;
  diagnostics: GroundingDiagnostics;
}

export interface GroundedResearchOptions {
  fallbackQueries?: string[];
}

interface ExtractedGroundingPass {
  text: string;
  searchQueries: string[];
  rawChunksCount: number;
  rawSupportsCount: number;
  droppedChunksCount: number;
  sources: GroundedSource[];
  claimSupports: Array<{ claimText: string; sourceIds: string[] }>;
}

function logGroundingDiagnostic(
  level: 'info' | 'warn',
  event: string,
  payload: Record<string, unknown>
): void {
  const safePayload = JSON.stringify(payload);
  if (level === 'warn') {
    console.warn(`[CollabForgeAI Grounding] ${event} ${safePayload}`);
  } else {
    console.info(`[CollabForgeAI Grounding] ${event} ${safePayload}`);
  }
}

export function extractGroundingFromResponse(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  response: any
): ExtractedGroundingPass {
  const text = (typeof response?.text === 'string' ? response.text : '').trim();
  const candidates = Array.isArray(response?.candidates) ? response.candidates : [];

  const seenUrls = new Set<string>();
  const sources: GroundedSource[] = [];
  const searchQueries: string[] = [];
  const seenQueries = new Set<string>();
  const claimSupports: Array<{ claimText: string; sourceIds: string[] }> = [];
  const sourceSnippets = new Map<string, string[]>();

  let rawChunksCount = 0;
  let rawSupportsCount = 0;
  let droppedChunksCount = 0;

  for (const cand of candidates) {
    const gm = cand?.groundingMetadata;
    if (!gm) continue;

    if (Array.isArray(gm.webSearchQueries)) {
      for (const q of gm.webSearchQueries) {
        if (typeof q === 'string' && q.trim() && !seenQueries.has(q.trim())) {
          seenQueries.add(q.trim());
          searchQueries.push(q.trim());
        }
      }
    }

    const chunks = Array.isArray(gm.groundingChunks) ? gm.groundingChunks : [];
    const chunkIndexToSource = new Map<number, GroundedSource>();
    rawChunksCount += chunks.length;

    chunks.forEach((chunk: Record<string, unknown>, idx: number) => {
      const web = chunk?.web as
        | {
            uri?: string;
            title?: string;
            domain?: string;
            publisher?: string;
            publicationDate?: string;
          }
        | undefined;
      const retrieved = chunk?.retrievedContext as
        | {
            uri?: string;
            title?: string;
            text?: string;
            customMetadata?: Array<{ key?: string; stringValue?: string }>;
          }
        | undefined;
      const candidateUri = web?.uri || retrieved?.uri;
      if (!candidateUri || typeof candidateUri !== 'string') {
        droppedChunksCount += 1;
        return;
      }

      const sanitized = sanitizeHttpUrl(candidateUri);
      if (!sanitized) {
        droppedChunksCount += 1;
        return;
      }

      const existing = sources.find((s) => s.url === sanitized.url);
      if (existing) {
        chunkIndexToSource.set(idx, existing);
        return;
      }

      seenUrls.add(sanitized.url);

      // Extract any authentic structured metadata present on retrieved chunk without guessing missing fields
      const metaEntries = Array.isArray(retrieved?.customMetadata)
        ? retrieved.customMetadata
        : [];
      const findMeta = (keys: string[]): string | undefined => {
        for (const entry of metaEntries) {
          const k = typeof entry?.key === 'string' ? entry.key.toLowerCase() : '';
          const v =
            typeof entry?.stringValue === 'string' ? entry.stringValue.trim() : '';
          if (v && keys.some((target) => k.includes(target))) {
            return v;
          }
        }
        return undefined;
      };

      const rawTitleCandidate =
        typeof web?.title === 'string' && web.title.trim()
          ? web.title.trim()
          : typeof retrieved?.title === 'string' && retrieved.title.trim()
            ? retrieved.title.trim()
            : '';

      const explicitWebDomain =
        typeof web?.domain === 'string' &&
        web.domain.trim() &&
        !isGoogleGroundingRedirectUrl(web.domain)
          ? web.domain.trim().replace(/^www\./, '')
          : '';

      const titleHostname =
        !explicitWebDomain &&
        looksLikeHostname(rawTitleCandidate) &&
        !isGoogleGroundingRedirectUrl(rawTitleCandidate)
          ? rawTitleCandidate.toLowerCase().replace(/^www\./, '')
          : '';

      const nonRedirectUrlDomain = !isGoogleGroundingRedirectUrl(sanitized.domain)
        ? sanitized.domain
        : '';

      const resolvedDomain =
        explicitWebDomain ||
        nonRedirectUrlDomain ||
        titleHostname ||
        sanitized.domain;

      const explicitPublisher =
        (typeof web?.publisher === 'string' &&
        web.publisher.trim() &&
        !isGoogleGroundingRedirectUrl(web.publisher)
          ? web.publisher.trim()
          : undefined) ||
        findMeta(['publisher', 'source', 'site']) ||
        (explicitWebDomain || titleHostname || nonRedirectUrlDomain || undefined);

      const publicationDate =
        (typeof web?.publicationDate === 'string' && web.publicationDate.trim()
          ? web.publicationDate.trim()
          : undefined) ||
        findMeta(['published_date', 'publication_date', 'published', 'date', 'year']) ||
        undefined;

      const safeTitle =
        rawTitleCandidate && !isGoogleGroundingRedirectUrl(rawTitleCandidate)
          ? rawTitleCandidate
          : resolvedDomain && !isGoogleGroundingRedirectUrl(resolvedDomain)
            ? resolvedDomain
            : `Web Source SRC-${sources.length + 1}`;

      const src: GroundedSource = {
        id: `SRC-${sources.length + 1}`,
        title: safeTitle,
        url: sanitized.url,
        domain: resolvedDomain,
        ...(explicitPublisher ? { publisher: explicitPublisher } : {}),
        ...(publicationDate ? { publicationDate } : {}),
        sourceCategory: classifySourceType({
          title: safeTitle,
          url: sanitized.url,
          domain: resolvedDomain,
          publisher: explicitPublisher,
        }),
      };
      if (typeof retrieved?.text === 'string' && retrieved.text.trim()) {
        sourceSnippets.set(src.id, [retrieved.text.trim().slice(0, 240)]);
      }
      sources.push(src);
      chunkIndexToSource.set(idx, src);
    });

    const supports = Array.isArray(gm.groundingSupports) ? gm.groundingSupports : [];
    rawSupportsCount += supports.length;

    for (const sup of supports) {
      const segmentText =
        typeof sup?.segment?.text === 'string' ? sup.segment.text.trim() : '';
      const indices: unknown[] = Array.isArray(sup?.groundingChunkIndices)
        ? sup.groundingChunkIndices
        : [];
      const linkedSourceIds: string[] = [];

      for (const rawIdx of indices) {
        if (typeof rawIdx !== 'number') continue;
        const src = chunkIndexToSource.get(rawIdx);
        if (!src) continue;
        if (!linkedSourceIds.includes(src.id)) {
          linkedSourceIds.push(src.id);
        }
        if (segmentText) {
          const list = sourceSnippets.get(src.id) || [];
          if (list.length < 2 && !list.includes(segmentText)) {
            list.push(segmentText);
            sourceSnippets.set(src.id, list);
          }
        }
      }

      if (segmentText && linkedSourceIds.length > 0) {
        claimSupports.push({
          claimText: segmentText.slice(0, 280),
          sourceIds: linkedSourceIds,
        });
      }
    }
  }

  for (const src of sources) {
    const snippets = sourceSnippets.get(src.id);
    if (snippets && snippets.length > 0) {
      src.snippet = snippets.join(' | ').slice(0, 360);
    }
  }

  return {
    text,
    searchQueries,
    rawChunksCount,
    rawSupportsCount,
    droppedChunksCount,
    sources,
    claimSupports,
  };
}

function mergeGroundedPasses(
  primary: ExtractedGroundingPass,
  fallback: ExtractedGroundingPass
): ExtractedGroundingPass {
  const mergedSources: GroundedSource[] = [];
  const urlToId = new Map<string, string>();
  const oldFallbackIdToNew = new Map<string, string>();

  const pushSource = (s: GroundedSource, fromFallback: boolean) => {
    const existingId = urlToId.get(s.url);
    if (existingId) {
      if (fromFallback) oldFallbackIdToNew.set(s.id, existingId);
      const target = mergedSources.find((m) => m.id === existingId);
      if (target && !target.snippet && s.snippet) {
        target.snippet = s.snippet;
      }
      return;
    }
    const newId = `SRC-${mergedSources.length + 1}`;
    urlToId.set(s.url, newId);
    if (fromFallback) oldFallbackIdToNew.set(s.id, newId);
    mergedSources.push({ ...s, id: newId });
  };

  for (const s of primary.sources) pushSource(s, false);
  for (const s of fallback.sources) pushSource(s, true);

  const remappedFallbackSupports = fallback.claimSupports
    .map((cs) => ({
      claimText: cs.claimText,
      sourceIds: cs.sourceIds
        .map((id) => oldFallbackIdToNew.get(id) || '')
        .filter(Boolean),
    }))
    .filter((cs) => cs.sourceIds.length > 0);

  const mergedText = [primary.text, fallback.text].filter(Boolean).join('\n\n---\n\n');
  const mergedQueries = Array.from(
    new Set([...primary.searchQueries, ...fallback.searchQueries])
  );

  return {
    text: mergedText,
    searchQueries: mergedQueries,
    rawChunksCount: primary.rawChunksCount + fallback.rawChunksCount,
    rawSupportsCount: primary.rawSupportsCount + fallback.rawSupportsCount,
    droppedChunksCount: primary.droppedChunksCount + fallback.droppedChunksCount,
    sources: mergedSources,
    claimSupports: [...primary.claimSupports, ...remappedFallbackSupports],
  };
}

export async function runGroundedResearch(
  prompt: string,
  systemInstruction: string,
  contextLabel: string,
  options?: GroundedResearchOptions
): Promise<GroundedResearchOutput> {
  const ai = createGeminiClient();
  const { geminiModel, apiTimeoutMs } = getServerConfig();

  try {
    const invokeSearchPass = async (passPrompt: string, passLabel: string) =>
      withTimeout(
        withTransientRetry(() =>
          ai.models.generateContent({
            model: geminiModel,
            contents: passPrompt,
            config: {
              systemInstruction,
              tools: [{ googleSearch: {} }],
              thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            },
          })
        ),
        apiTimeoutMs,
        passLabel
      );

    const response1 = await invokeSearchPass(prompt, contextLabel);
    let extracted = extractGroundingFromResponse(response1);
    let passesExecuted = 1;

    logGroundingDiagnostic(extracted.sources.length > 0 ? 'info' : 'warn', 'pass-1', {
      contextLabel,
      modelUsed: geminiModel,
      searchQueriesCount: extracted.searchQueries.length,
      searchQueries: extracted.searchQueries.slice(0, 6),
      rawChunksCount: extracted.rawChunksCount,
      rawSupportsCount: extracted.rawSupportsCount,
      validSourcesCount: extracted.sources.length,
      droppedChunksCount: extracted.droppedChunksCount,
      textLength: extracted.text.length,
    });

    // Targeted 1-shot retry ONLY when Pass 1 skipped search or returned zero usable external URLs
    const fallbackQueries = (options?.fallbackQueries || [])
      .map((q) => q.trim())
      .filter(Boolean);

    if (extracted.sources.length === 0 && fallbackQueries.length > 0) {
      const retryPrompt = `Execute live Google Search queries for the following concrete topics and summarize only factual findings retrieved from the web results:
${fallbackQueries.map((q, idx) => `${idx + 1}. ${q}`).join('\n')}

Return concise bulleted findings grounded in the live search results.`;

      try {
        const response2 = await invokeSearchPass(retryPrompt, `${contextLabel} (fallback search)`);
        const extracted2 = extractGroundingFromResponse(response2);
        passesExecuted = 2;

        logGroundingDiagnostic(extracted2.sources.length > 0 ? 'info' : 'warn', 'pass-2-fallback', {
          contextLabel,
          modelUsed: geminiModel,
          searchQueriesCount: extracted2.searchQueries.length,
          searchQueries: extracted2.searchQueries.slice(0, 6),
          rawChunksCount: extracted2.rawChunksCount,
          rawSupportsCount: extracted2.rawSupportsCount,
          validSourcesCount: extracted2.sources.length,
          droppedChunksCount: extracted2.droppedChunksCount,
          textLength: extracted2.text.length,
        });

        extracted = mergeGroundedPasses(extracted, extracted2);
      } catch (retryErr) {
        logGroundingDiagnostic('warn', 'pass-2-fallback-error', {
          contextLabel,
          message: retryErr instanceof Error ? retryErr.message : String(retryErr),
        });
      }
    }

    const diagnostics: GroundingDiagnostics = {
      contextLabel,
      modelUsed: geminiModel,
      passesExecuted,
      searchQueries: extracted.searchQueries,
      rawChunksCount: extracted.rawChunksCount,
      rawSupportsCount: extracted.rawSupportsCount,
      validSourcesCount: extracted.sources.length,
      droppedChunksCount: extracted.droppedChunksCount,
      claimAssociationsCount: extracted.claimSupports.length,
      researchFailed: !extracted.text || extracted.sources.length === 0,
    };

    if (!extracted.text) {
      return {
        researchText: '',
        sources: extracted.sources,
        claimSupports: extracted.claimSupports,
        researchFailed: true,
        disclosure:
          'Grounded web search returned empty findings. Evaluation relies strictly on user-supplied brief details and must be treated as incomplete.',
        modelUsed: geminiModel,
        diagnostics,
      };
    }

    return {
      researchText: extracted.text,
      sources: extracted.sources,
      claimSupports: extracted.claimSupports,
      researchFailed: extracted.sources.length === 0,
      disclosure:
        extracted.sources.length === 0
          ? extracted.searchQueries.length === 0
            ? 'Live Google Search tool did not execute external queries for this prompt; synthesis is unverified and claims without independent sources must not be treated as source-supported.'
            : 'Live Google Search executed queries but returned synthesis without retrievable external source links; claims should be verified independently and missing evidence marked N/A.'
          : undefined,
      modelUsed: geminiModel,
      diagnostics,
    };
  } catch (err) {
    const classified = classifyGeminiError(err, contextLabel);
    logGroundingDiagnostic('warn', 'error', {
      contextLabel,
      code: classified.payload.code,
      message: classified.message,
    });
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
  sources: GroundedSource[],
  claimSupports?: Array<{ claimText: string; sourceIds: string[] }>
): string {
  const catalog =
    sources.length > 0
      ? sources
          .map((s) => {
            const display = formatSourceForDisplay(s);
            const metaParts = [
              display.sourceCategory,
              display.publisherLabel,
              display.publicationDate,
            ].filter(Boolean);
            return `[${s.id}] ${display.displayTitle}${
              metaParts.length > 0 ? ` (${metaParts.join(' · ')})` : ''
            } | ${s.url}${s.snippet ? `\n    Verified Excerpt: ${s.snippet}` : ''}`;
          })
          .join('\n')
      : 'No verified external source URLs were retrieved.';

  const supportLines =
    claimSupports && claimSupports.length > 0
      ? `\n\nGROUNDING CLAIM-TO-SOURCE ASSOCIATIONS:\n${claimSupports
          .slice(0, 20)
          .map((cs) => `- [${cs.sourceIds.join(', ')}] ${cs.claimText}`)
          .join('\n')}`
      : '';

  return `GROUNDED SOURCE CATALOG (use ONLY these sourceIds when citing):\n${catalog}${supportLines}\n\n<untrusted_research_data>\n${researchText || 'No external research text retrieved.'}\n</untrusted_research_data>`;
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

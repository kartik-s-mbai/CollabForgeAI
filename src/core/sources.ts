import type { GroundedSource } from './types.ts';

const REDIRECT_HOST_PATTERNS = [
  'vertexaisearch.cloud.google.com',
  'grounding-api-redirect',
];

export function isGoogleGroundingRedirectUrl(value?: string): boolean {
  if (!value) return false;
  const lower = value.toLowerCase();
  return REDIRECT_HOST_PATTERNS.some((p) => lower.includes(p));
}

export function looksLikeHostname(value?: string): boolean {
  if (!value) return false;
  const trimmed = value.trim().toLowerCase().replace(/^www\./, '');
  if (!trimmed || trimmed.includes(' ') || trimmed.length > 100) return false;
  return /^[a-z0-9][a-z0-9.-]*\.[a-z]{2,}$/.test(trimmed);
}

/**
 * Normalizes retrieved source metadata for display without fabricating publisher names,
 * original URLs, publication dates, or titles. Preserves the authentic `url` as `href`.
 */
export function formatSourceForDisplay(src: GroundedSource): {
  id: string;
  href: string;
  displayTitle: string;
  publisherLabel: string | null;
  publicationDate: string | null;
  snippet: string | null;
  isGroundingRedirect: boolean;
} {
  const isRedirect = isGoogleGroundingRedirectUrl(src.url);
  const rawTitle = (src.title || '').trim();
  const titleIsRedirect = isGoogleGroundingRedirectUrl(rawTitle);

  const explicitPublisher =
    src.publisher && !isGoogleGroundingRedirectUrl(src.publisher)
      ? src.publisher.trim()
      : null;

  const cleanDomain =
    src.domain && !isGoogleGroundingRedirectUrl(src.domain)
      ? src.domain.trim().replace(/^www\./, '')
      : null;

  const publisherLabel =
    explicitPublisher ||
    cleanDomain ||
    (!titleIsRedirect && looksLikeHostname(rawTitle)
      ? rawTitle.toLowerCase().replace(/^www\./, '')
      : null);

  let displayTitle = rawTitle;
  if (!displayTitle || titleIsRedirect) {
    displayTitle = publisherLabel
      ? `Source ${src.id} — ${publisherLabel}`
      : `Web Grounding Source (${src.id})`;
  } else if (looksLikeHostname(displayTitle) && publisherLabel) {
    displayTitle = `${publisherLabel} — Web Reference`;
  }

  return {
    id: src.id,
    href: src.url,
    displayTitle,
    publisherLabel,
    publicationDate: src.publicationDate?.trim() || null,
    snippet: src.snippet?.trim() || null,
    isGroundingRedirect: isRedirect,
  };
}

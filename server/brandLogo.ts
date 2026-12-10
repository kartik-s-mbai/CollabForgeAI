import {
  computeBrandInitials,
  resolveBrandDomain,
  type BrandLogoResolution,
} from '../src/core/brandLogos.ts';

interface CachedLogoEntry {
  resolution: BrandLogoResolution;
  expiresAt: number;
}

const POSITIVE_TTL_MS = 1000 * 60 * 60 * 12; // 12 hours
const NEGATIVE_TTL_MS = 1000 * 60 * 30; // 30 minutes
const MAX_CACHE_ENTRIES = 250;

const logoCache = new Map<string, CachedLogoEntry>();

function setCache(key: string, resolution: BrandLogoResolution): void {
  if (logoCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = logoCache.keys().next().value;
    if (oldestKey) logoCache.delete(oldestKey);
  }
  const ttl = resolution.available ? POSITIVE_TTL_MS : NEGATIVE_TTL_MS;
  logoCache.set(key, {
    resolution,
    expiresAt: Date.now() + ttl,
  });
}

async function fetchImageAsDataUrl(
  url: string,
  minBytes = 400
): Promise<string | null> {
  try {
    const response = await fetch(url, {
      method: 'GET',
      redirect: 'follow',
      signal: AbortSignal.timeout(3500),
      headers: {
        'User-Agent': 'CollabForgeAI/1.0 (+brand-logo-fetcher)',
        Accept: 'image/png,image/svg+xml,image/webp,image/x-icon,image/*;q=0.8',
      },
    });
    if (!response.ok) return null;

    const rawContentType = (response.headers.get('content-type') || '').toLowerCase();
    const contentType = rawContentType.split(';')[0].trim();
    if (!contentType.startsWith('image/')) return null;

    const arrayBuffer = await response.arrayBuffer();
    if (arrayBuffer.byteLength < minBytes || arrayBuffer.byteLength > 250_000) {
      return null;
    }

    const base64 = Buffer.from(arrayBuffer).toString('base64');
    return `data:${contentType};base64,${base64}`;
  } catch {
    return null;
  }
}

/**
 * Fetches an authentic official brand logo/icon for a brand name and optional domain.
 * Uses free public icon/official-site retrieval (no paid API keys, no AI image generation),
 * caches both hits and misses, and always returns a clean resolution object so the UI
 * never renders broken image placeholders or 404 console errors.
 */
export async function resolveBrandLogoServer(
  brandName: string,
  explicitDomain?: string
): Promise<BrandLogoResolution> {
  const cleanName = brandName.trim();
  const initials = computeBrandInitials(cleanName);

  if (!cleanName) {
    return { available: false, initials, brandName: cleanName, domain: null };
  }

  const { domain, confidence } = resolveBrandDomain(cleanName, {
    explicitDomain,
  });

  const cacheKey = `${cleanName.toLowerCase()}::${domain || ''}`;
  const cached = logoCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.resolution;
  }

  if (!domain) {
    const miss: BrandLogoResolution = {
      available: false,
      initials,
      brandName: cleanName,
      domain: null,
    };
    setCache(cacheKey, miss);
    return miss;
  }

  // Candidate authentic logo sources (all free, zero subscription, official brand domain)
  const candidates: Array<{ url: string; minBytes: number }> = [
    // Official Apple Touch Icon directly from brand website (crisp high-res square mark)
    { url: `https://${domain}/apple-touch-icon.png`, minBytes: 700 },
    // Google high-res favicon resolver for verified brand domain (128px PNG)
    {
      url: `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=128`,
      // Require > 750 bytes for heuristic domains so Google's tiny default globe icon (~726 bytes) is rejected
      minBytes: confidence === 'heuristic' ? 900 : 500,
    },
    // DuckDuckGo domain icon fallback
    {
      url: `https://icons.duckduckgo.com/ip3/${encodeURIComponent(domain)}.ico`,
      minBytes: 600,
    },
  ];

  for (const candidate of candidates) {
    const dataUrl = await fetchImageAsDataUrl(candidate.url, candidate.minBytes);
    if (dataUrl) {
      const hit: BrandLogoResolution = {
        available: true,
        dataUrl,
        domain,
        initials,
        brandName: cleanName,
      };
      setCache(cacheKey, hit);
      return hit;
    }
  }

  const miss: BrandLogoResolution = {
    available: false,
    initials,
    brandName: cleanName,
    domain,
  };
  setCache(cacheKey, miss);
  return miss;
}

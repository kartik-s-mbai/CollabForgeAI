import { useEffect, useMemo, useState } from 'react';
import {
  computeBrandInitials,
  normalizeBrandKey,
  resolveBrandDomain,
  type BrandLogoResolution,
} from '../core/brandLogos';
import type { GroundedSource } from '../core/types';

const SESSION_CACHE_PREFIX = 'cf_brand_logo_v1:';
const memoryCache = new Map<string, BrandLogoResolution>();
const inflightRequests = new Map<string, Promise<BrandLogoResolution>>();

function readCachedLogo(cacheKey: string): BrandLogoResolution | null {
  const mem = memoryCache.get(cacheKey);
  if (mem) return mem;
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(`${SESSION_CACHE_PREFIX}${cacheKey}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as BrandLogoResolution;
    memoryCache.set(cacheKey, parsed);
    return parsed;
  } catch {
    return null;
  }
}

function writeCachedLogo(cacheKey: string, resolution: BrandLogoResolution): void {
  memoryCache.set(cacheKey, resolution);
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(
      `${SESSION_CACHE_PREFIX}${cacheKey}`,
      JSON.stringify(resolution)
    );
  } catch {
    // Ignore storage quota issues silently
  }
}

async function fetchBrandLogoCached(
  brandName: string,
  domainHint?: string | null
): Promise<BrandLogoResolution> {
  const normalized = normalizeBrandKey(brandName);
  const cacheKey = `${normalized}::${domainHint || ''}`;

  const existing = readCachedLogo(cacheKey);
  if (existing) return existing;

  const inflight = inflightRequests.get(cacheKey);
  if (inflight) return inflight;

  const fallback: BrandLogoResolution = {
    available: false,
    initials: computeBrandInitials(brandName),
    brandName,
    domain: domainHint || null,
  };

  const promise = (async () => {
    try {
      const params = new URLSearchParams({ name: brandName });
      if (domainHint) params.set('domain', domainHint);
      const res = await fetch(`/api/brand-logo?${params.toString()}`);
      if (!res.ok) {
        writeCachedLogo(cacheKey, fallback);
        return fallback;
      }
      const data = (await res.json()) as BrandLogoResolution;
      const result: BrandLogoResolution = {
        available: Boolean(data.available && data.dataUrl),
        dataUrl: data.dataUrl,
        domain: data.domain ?? domainHint ?? null,
        initials: data.initials || fallback.initials,
        brandName,
      };
      writeCachedLogo(cacheKey, result);
      return result;
    } catch {
      writeCachedLogo(cacheKey, fallback);
      return fallback;
    } finally {
      inflightRequests.delete(cacheKey);
    }
  })();

  inflightRequests.set(cacheKey, promise);
  return promise;
}

const SIZE_CLASSES = {
  xs: 'h-6 w-6 text-[10px] p-0.5',
  sm: 'h-7 w-7 text-[10px] p-1',
  md: 'h-9 w-9 text-xs p-1',
  lg: 'h-11 w-11 text-sm p-1.5',
} as const;

interface PartnerBrandLogoProps {
  brandName: string;
  sources?: GroundedSource[];
  size?: keyof typeof SIZE_CLASSES;
  showName?: boolean;
  nameClassName?: string;
}

/**
 * Displays an authentic retrieved brand logo inside a neutral light container
 * so original brand colors remain legible in both Light and Dark themes.
 * Falls back cleanly to restrained typographic initials without ever showing
 * broken image placeholders.
 */
export function PartnerBrandLogo({
  brandName,
  sources,
  size = 'md',
  showName = false,
  nameClassName = 'text-xs font-medium text-[var(--cf-text)]',
}: PartnerBrandLogoProps) {
  const trimmed = brandName.trim();
  const resolvedDomain = useMemo(
    () => resolveBrandDomain(trimmed, { sources }).domain,
    [trimmed, sources]
  );

  const initials = useMemo(() => computeBrandInitials(trimmed), [trimmed]);
  const cacheKey = `${normalizeBrandKey(trimmed)}::${resolvedDomain || ''}`;

  const [resolution, setResolution] = useState<BrandLogoResolution | null>(() =>
    trimmed ? readCachedLogo(cacheKey) : null
  );
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
    if (!trimmed) {
      setResolution(null);
      return;
    }
    const cached = readCachedLogo(cacheKey);
    if (cached) {
      setResolution(cached);
      return;
    }

    let cancelled = false;
    void fetchBrandLogoCached(trimmed, resolvedDomain).then((res) => {
      if (!cancelled) {
        setResolution(res);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [trimmed, resolvedDomain, cacheKey]);

  const showImage = Boolean(resolution?.available && resolution.dataUrl && !imgFailed);
  const titleText = `${trimmed || 'Brand'} (referenced for hypothetical strategic analysis; no official brand endorsement implied)`;

  const badge = (
    <span
      title={titleText}
      className={`inline-flex shrink-0 items-center justify-center border border-[var(--cf-border)] select-none overflow-hidden ${
        showImage
          ? 'bg-white'
          : 'bg-[var(--cf-surface-subtle)] font-serif font-semibold tracking-tight text-[var(--cf-text)]'
      } ${SIZE_CLASSES[size]}`}
    >
      {showImage && resolution?.dataUrl ? (
        <img
          src={resolution.dataUrl}
          alt={`${trimmed} logo`}
          referrerPolicy="no-referrer"
          loading="lazy"
          onError={() => setImgFailed(true)}
          className="h-full w-full object-contain"
        />
      ) : (
        <span aria-label={`${trimmed || 'Brand'} monogram`}>{initials}</span>
      )}
    </span>
  );

  if (!showName) return badge;

  return (
    <span className="inline-flex items-center gap-2 min-w-0">
      {badge}
      <span className={`truncate ${nameClassName}`}>{trimmed || 'Unspecified Brand'}</span>
    </span>
  );
}

interface BrandLogoPairProps {
  primaryBrand: string;
  partnerBrand: string;
  sources?: GroundedSource[];
  size?: keyof typeof SIZE_CLASSES;
  showNames?: boolean;
  showDisclaimerHint?: boolean;
}

/**
 * Displays two participating brands side by side separated by a clean multiplication symbol (×).
 */
export function BrandLogoPair({
  primaryBrand,
  partnerBrand,
  sources,
  size = 'md',
  showNames = true,
  showDisclaimerHint = false,
}: BrandLogoPairProps) {
  const primary = primaryBrand.trim() || 'Primary Brand';
  const partner = partnerBrand.trim() || 'Partner Brand';

  return (
    <div className="inline-flex flex-wrap items-center gap-2 min-w-0">
      <div className="inline-flex items-center gap-1.5 shrink-0">
        <PartnerBrandLogo brandName={primary} sources={sources} size={size} />
        <span
          aria-hidden="true"
          className="text-sm font-serif text-[var(--cf-text-muted)] px-0.5 select-none"
        >
          ×
        </span>
        <PartnerBrandLogo brandName={partner} sources={sources} size={size} />
      </div>

      {showNames && (
        <div className="min-w-0">
          <div className="text-xs font-medium text-[var(--cf-text)] leading-snug">
            <span>{primary}</span>
            <span className="mx-1.5 text-[var(--cf-text-muted)]" aria-hidden="true">
              ×
            </span>
            <span className="text-[var(--cf-gold-text)]">{partner}</span>
          </div>
          {showDisclaimerHint && (
            <div className="text-[10px] text-[var(--cf-text-muted)] leading-tight">
              Hypothetical pairing; no official brand endorsement implied
            </div>
          )}
        </div>
      )}
    </div>
  );
}

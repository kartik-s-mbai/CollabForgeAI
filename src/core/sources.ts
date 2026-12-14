import type { GroundedSource, SourceTypeCategory } from './types.ts';

export const SOURCE_TYPE_CATEGORIES: readonly SourceTypeCategory[] = [
  'Peer-reviewed academic research',
  'Academic institution publications',
  'Government and institutional publications',
  'Official company publications',
  'Established media and trade publications',
  'Specialist publications and blogs',
  'Collaborative reference sources',
  'Commercial and affiliate publications',
  'Forums and social media',
  'Unclassified sources',
] as const;

export const REDIRECT_HOST_LABELS = [
  'vertexaisearch.cloud.google.com',
  'grounding-api-redirect',
  'google.com',
  'goo.gl',
  'bit.ly',
  't.co',
  'lnkd.in',
];

const COLLABORATIVE_REFERENCE_DOMAINS = [
  'wikipedia.org',
  'wikimedia.org',
  'wikidata.org',
  'wiktionary.org',
  'wikiquote.org',
  'wikibooks.org',
  'wikisource.org',
  'fandom.com',
  'wikia.com',
  'tvtropes.org',
];

const COMMERCIAL_AFFILIATE_DOMAINS = [
  'shopback.com',
  'shopback.sg',
  'shopback.my',
  'shopback.com.au',
  'shopback.co.id',
  'shopback.ph',
  'shopback.co.th',
  'shopback.com.tw',
  'shopback.co.kr',
  'rakuten.com',
  'retailmenot.com',
  'slickdeals.net',
  'joinhoney.com',
  'groupon.com',
  'coupons.com',
  'topcashback.com',
  'topcashback.co.uk',
  'quidco.com',
  'amazon.com',
  'amazon.co.uk',
  'amazon.de',
  'amazon.co.jp',
  'amazon.sg',
  'ebay.com',
  'walmart.com',
  'target.com',
  'etsy.com',
  'aliexpress.com',
  'alibaba.com',
  'shopee.sg',
  'shopee.com',
  'lazada.sg',
  'lazada.com',
  'temu.com',
  'bestbuy.com',
  'sephora.com',
  'ulta.com',
  'nordstrom.com',
  'net-a-porter.com',
  'farfetch.com',
  'ssense.com',
  'g2.com',
  'capterra.com',
  'nerdwallet.com',
  'bankrate.com',
  'comparethemarket.com',
  'moneysmart.sg',
  'singsaver.com.sg',
  'price.com',
  'idealo.de',
];

const PEER_REVIEWED_PUBLISHER_DOMAINS = [
  'pubmed.ncbi.nlm.nih.gov',
  'pmc.ncbi.nlm.nih.gov',
  'sciencedirect.com',
  'link.springer.com',
  'springer.com',
  'nature.com',
  'science.org',
  'ieeexplore.ieee.org',
  'dl.acm.org',
  'jstor.org',
  'onlinelibrary.wiley.com',
  'tandfonline.com',
  'journals.sagepub.com',
  'sagepub.com',
  'journals.plos.org',
  'plos.org',
  'academic.oup.com',
  'frontiersin.org',
  'mdpi.com',
  'doi.org',
  'mitpress.mit.edu',
  'pnas.org',
  'bmj.com',
  'thelancet.com',
  'nejm.org',
  'emerald.com',
  'apa.org',
  'psycnet.apa.org',
];

const ACADEMIC_INSTITUTION_NON_PEER_REVIEWED_DOMAINS = [
  'arxiv.org',
  'ssrn.com',
  'nber.org',
  'researchgate.net',
  'academia.edu',
  'cambridge.org',
  'oup.com',
  'scholar.google.com',
];

const GOVERNMENT_INSTITUTIONAL_DOMAINS = [
  'europa.eu',
  'ec.europa.eu',
  'who.int',
  'oecd.org',
  'un.org',
  'unesco.org',
  'worldbank.org',
  'imf.org',
  'iso.org',
  'wipo.int',
  'wto.org',
  'nih.gov',
  'ftc.gov',
  'sec.gov',
  'nist.gov',
  'census.gov',
  'bls.gov',
  'fda.gov',
  'epa.gov',
  'gov.uk',
  'gov.au',
  'gov.sg',
  'canada.ca',
  'brookings.edu',
  'pewresearch.org',
  'rand.org',
  'chathamhouse.org',
  'ellenmacarthurfoundation.org',
  'weforum.org',
];

const FORUMS_SOCIAL_DOMAINS = [
  'reddit.com',
  'quora.com',
  'x.com',
  'twitter.com',
  'facebook.com',
  'instagram.com',
  'tiktok.com',
  'threads.net',
  'youtube.com',
  'youtu.be',
  'news.ycombinator.com',
  'discord.com',
  'stackoverflow.com',
  'stackexchange.com',
  'pinterest.com',
  'trustpilot.com',
  'glassdoor.com',
  'yelp.com',
  'tripadvisor.com',
];

const ESTABLISHED_MEDIA_TRADE_DOMAINS = [
  'nytimes.com',
  'ft.com',
  'wsj.com',
  'bloomberg.com',
  'reuters.com',
  'apnews.com',
  'bbc.com',
  'bbc.co.uk',
  'theguardian.com',
  'economist.com',
  'forbes.com',
  'fortune.com',
  'fastcompany.com',
  'wired.com',
  'theverge.com',
  'techcrunch.com',
  'vogue.com',
  'voguebusiness.com',
  'businessoffashion.com',
  'wwd.com',
  'adweek.com',
  'adage.com',
  'campaignlive.com',
  'campaignlive.co.uk',
  'thedrum.com',
  'dezeen.com',
  'wallpaper.com',
  'monocle.com',
  'hbr.org',
  'sloanreview.mit.edu',
  'mckinsey.com',
  'bain.com',
  'bcg.com',
  'deloitte.com',
  'pwc.com',
  'ey.com',
  'kpmg.com',
  'kantar.com',
  'euromonitor.com',
  'statista.com',
  'nielsen.com',
  'ipsos.com',
  'cnbc.com',
  'cnn.com',
  'time.com',
  'newyorker.com',
  'architecturaldigest.com',
  'cosmeticsbusiness.com',
  'beautyindependent.com',
  'modernretail.co',
  'glossy.co',
  'retaildive.com',
  'marketingweek.com',
  'straitstimes.com',
  'channelnewsasia.com',
  'nikkei.com',
  'asia.nikkei.com',
  'scmp.com',
];

const SPECIALIST_BLOG_DOMAINS = [
  'substack.com',
  'medium.com',
  'ghost.io',
  'wordpress.com',
  'blogspot.com',
  'design-milk.com',
  'highsnobiety.com',
  'hypebeast.com',
  'core77.com',
  'itsnicethat.com',
  'creativeboom.com',
  'brandingmag.com',
  'brandnew.underconsideration.com',
  'underconsideration.com',
];

const PRESS_WIRE_HOSTS = [
  'prnewswire.com',
  'businesswire.com',
  'globenewswire.com',
  'accesswire.com',
  'sec.report',
];

export interface SourceClassificationOptions {
  researchedBrands?: string[];
}

export function normalizeLegacySourceCategory(
  raw: string | undefined
): SourceTypeCategory | undefined {
  if (!raw) return undefined;
  if ((SOURCE_TYPE_CATEGORIES as readonly string[]).includes(raw)) {
    return raw as SourceTypeCategory;
  }
  switch (raw) {
    case 'Academic and peer-reviewed research':
      return 'Peer-reviewed academic research';
    case 'Specialist blogs and publications':
      return 'Specialist publications and blogs';
    case 'Unclassified or insufficient information':
      return 'Unclassified sources';
    default:
      return undefined;
  }
}

export function isGoogleGroundingRedirectUrl(value: string | undefined): boolean {
  if (!value) return false;
  const lower = value.trim().toLowerCase();
  return (
    lower.includes('vertexaisearch.cloud.google.com') ||
    lower.includes('grounding-api-redirect')
  );
}

export function looksLikeHostname(value: string | undefined): boolean {
  if (!value) return false;
  const trimmed = value.trim();
  if (!trimmed || trimmed.includes(' ') || trimmed.includes('/')) return false;
  return /^[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(trimmed);
}

export function isOpaqueRedirectDomain(domain: string | undefined): boolean {
  if (!domain) return true;
  const d = domain.trim().toLowerCase().replace(/^www\./, '');
  if (!d) return true;
  return REDIRECT_HOST_LABELS.some(
    (host) => d === host || d.endsWith(`.${host}`) || d.includes(host)
  );
}

function normalizeHost(rawDomain: string | undefined, url: string | undefined): string {
  const fromField = (rawDomain || '').trim().toLowerCase().replace(/^www\./, '');
  if (fromField && !isOpaqueRedirectDomain(fromField)) {
    return fromField;
  }
  if (url) {
    try {
      const host = new URL(url).hostname.toLowerCase().replace(/^www\./, '');
      if (host && !isOpaqueRedirectDomain(host)) {
        return host;
      }
    } catch {
      // Ignore invalid URL
    }
  }
  return '';
}

function hostMatchesList(host: string, list: string[]): boolean {
  if (!host) return false;
  return list.some((entry) => host === entry || host.endsWith(`.${entry}`));
}

function normalizeBrandSlug(name: string): string {
  return name
    .toLowerCase()
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]/g, '');
}

function hostMatchesResearchedBrand(
  host: string,
  researchedBrands?: string[]
): boolean {
  if (!host || !researchedBrands || researchedBrands.length === 0) return false;
  const labels = host
    .split('.')
    .map((part) => part.replace(/[^a-z0-9]/g, ''))
    .filter((p) => p.length >= 2);
  const fullHostFlat = host.replace(/[^a-z0-9]/g, '');

  for (const brand of researchedBrands) {
    const cleanBrand = brand.trim();
    if (!cleanBrand) continue;
    const slug = normalizeBrandSlug(cleanBrand);
    const noAndSlug = cleanBrand.toLowerCase().replace(/[^a-z0-9]/g, '');
    const candidates = Array.from(new Set([slug, noAndSlug])).filter((c) => c.length >= 3);
    for (const cand of candidates) {
      if (labels.some((label) => label === cand)) return true;
      if (cand.length >= 5 && fullHostFlat.includes(cand)) return true;
    }
  }
  return false;
}

function hasPeerReviewedPublicationSignal(
  host: string,
  pathLower: string,
  publisherLower: string,
  titleLower: string
): boolean {
  if (hostMatchesList(host, PEER_REVIEWED_PUBLISHER_DOMAINS)) return true;
  if (host === 'cambridge.org' && pathLower.includes('/core/journals/')) return true;
  if (host === 'oup.com' && pathLower.includes('/journals/')) return true;
  const combined = `${publisherLower} ${titleLower}`;
  if (/\b10\.\d{4,9}\/[-._;()/:a-z0-9]+/i.test(`${pathLower} ${titleLower}`)) return true;
  if (
    /\b(peer[- ]reviewed|journal of|international journal|quarterly journal|annals of|proceedings of|issn\b|pubmed|sciencedirect|springer nature|wiley online library)\b/.test(
      combined
    )
  ) {
    return true;
  }
  return false;
}

function isUniversityDomain(host: string): boolean {
  if (!host) return false;
  return (
    host.endsWith('.edu') ||
    /\.edu\.[a-z]{2,}$/.test(host) ||
    /\.ac\.[a-z]{2,}$/.test(host) ||
    /\.uni-[a-z0-9-]+\.[a-z]{2,}$/.test(host)
  );
}

/**
 * Classifies a source conservatively into one of 10 explicit categories using ONLY
 * verified domain, URL, publisher, and title metadata. Never relies on AI self-labeling
 * and never over-classifies unknown domains or generic commercial websites as official.
 */
export function classifySourceType(
  src: Pick<GroundedSource, 'domain' | 'publisher' | 'title' | 'url'> & {
    sourceCategory?: SourceTypeCategory;
  },
  options?: SourceClassificationOptions
): SourceTypeCategory {
  const host = normalizeHost(src.domain, src.url);
  const rawPublisher = (src.publisher || '').trim();
  const cleanPublisher = isOpaqueRedirectDomain(rawPublisher) ? '' : rawPublisher;
  const publisherLower = cleanPublisher.toLowerCase();
  const titleLower = (src.title || '').trim().toLowerCase();

  let pathLower = '';
  if (src.url) {
    try {
      pathLower = new URL(src.url).pathname.toLowerCase();
    } catch {
      pathLower = '';
    }
  }

  // Guardrail: opaque redirect URL with no verified non-redirect host or publisher -> Unclassified
  if (!host && !cleanPublisher) {
    return 'Unclassified sources';
  }

  // 1. Collaborative reference sources (Wikipedia, Wikimedia, Fandom, etc.)
  if (
    hostMatchesList(host, COLLABORATIVE_REFERENCE_DOMAINS) ||
    /\b(wikipedia|wikimedia|wikidata|wiktionary|fandom wiki)\b/.test(
      `${publisherLower} ${titleLower}`
    )
  ) {
    return 'Collaborative reference sources';
  }

  // 2. Forums and social media
  if (hostMatchesList(host, FORUMS_SOCIAL_DOMAINS)) {
    return 'Forums and social media';
  }
  if (
    host === 'linkedin.com' &&
    (pathLower.includes('/posts/') ||
      pathLower.includes('/feed/') ||
      pathLower.includes('/pulse/'))
  ) {
    return 'Forums and social media';
  }
  if (
    /\b(reddit|quora|forum|subreddit|community thread|trustpilot|yelp)\b/.test(
      publisherLower
    )
  ) {
    return 'Forums and social media';
  }

  // 3. Commercial and affiliate publications (ShopBack, cashback, coupons, marketplaces, retail aggregators)
  if (
    hostMatchesList(host, COMMERCIAL_AFFILIATE_DOMAINS) ||
    /\b(shopback|cashback|coupon|promo code|discount code|voucher|affiliate|deal finder|retailmenot|slickdeals|rakuten)\b/.test(
      `${host} ${publisherLower} ${titleLower}`
    )
  ) {
    return 'Commercial and affiliate publications';
  }

  // 4. Government and institutional publications (checked before .edu so Brookings/gov institutions match cleanly)
  if (
    hostMatchesList(host, GOVERNMENT_INSTITUTIONAL_DOMAINS) ||
    host.endsWith('.gov') ||
    /\.gov\.[a-z]{2,}$/.test(host) ||
    host.endsWith('.mil') ||
    host.endsWith('.int') ||
    /\b(government|ministry|federal |commission|parliament|european union|oecd|united nations|world bank|unesco|iso standard|wipo|brookings|pew research|rand corporation)\b/.test(
      publisherLower
    )
  ) {
    return 'Government and institutional publications';
  }

  // 5. Established media and trade publications (checked before .edu so MIT Sloan Review maps to trade publication)
  if (
    hostMatchesList(host, ESTABLISHED_MEDIA_TRADE_DOMAINS) ||
    /\b(financial times|wall street journal|new york times|bloomberg|reuters|forbes|fortune|fast company|vogue business|business of fashion|harvard business review|mit sloan management review|mckinsey|bain|bcg|deloitte|kantar|euromonitor|statista|adweek|adage|campaign|dezeen|monocle|wallpaper|wired|techcrunch|guardian|economist)\b/.test(
      publisherLower
    )
  ) {
    return 'Established media and trade publications';
  }

  // 6. Peer-reviewed academic research (STRICT: requires publication-level evidence, NOT bare .edu/.ac.*)
  if (hasPeerReviewedPublicationSignal(host, pathLower, publisherLower, titleLower)) {
    return 'Peer-reviewed academic research';
  }

  // 7. Academic institution publications (university websites, course/department pages, working papers/preprints)
  if (
    isUniversityDomain(host) ||
    hostMatchesList(host, ACADEMIC_INSTITUTION_NON_PEER_REVIEWED_DOMAINS) ||
    /\b(university|college|school of business|business school|institute of technology|faculty of|working paper|preprint|arxiv|ssrn|nber)\b/.test(
      publisherLower
    )
  ) {
    return 'Academic institution publications';
  }

  // 8. Specialist publications and blogs
  if (
    hostMatchesList(host, SPECIALIST_BLOG_DOMAINS) ||
    /\b(substack|medium|blog|newsletter)\b/.test(publisherLower) ||
    (host && (pathLower.startsWith('/blog') || host.startsWith('blog.')))
  ) {
    return 'Specialist publications and blogs';
  }

  // 9. Official company publications (CONSERVATIVE: press wires, explicit corporate investor/newsroom disclosures,
  //    or verified domain match against a researched focal/partner brand)
  if (
    hostMatchesList(host, PRESS_WIRE_HOSTS) ||
    host.startsWith('newsroom.') ||
    host.startsWith('press.') ||
    host.startsWith('ir.') ||
    host.startsWith('investors.') ||
    host.startsWith('investor.') ||
    pathLower.includes('/press-release') ||
    pathLower.includes('/newsroom') ||
    pathLower.includes('/investor-relations') ||
    pathLower.includes('/investors/') ||
    pathLower.includes('/annual-report') ||
    pathLower.includes('/sustainability-report') ||
    /\b(press release|investor relations|annual report|sustainability report|official press|sec filing)\b/.test(
      `${publisherLower} ${titleLower}`
    ) ||
    hostMatchesResearchedBrand(host, options?.researchedBrands)
  ) {
    return 'Official company publications';
  }

  // 10. Conservative fallback: never assume unknown commercial sites are official company publications
  return 'Unclassified sources';
}

/**
 * Deduplicates sources by normalized URL while preserving stable IDs and returning
 * an oldId -> canonicalId map so claim-to-source links remain intact.
 */
export function deduplicateSourcesPreservingIds(
  sources: GroundedSource[],
  options?: SourceClassificationOptions
): {
  sources: GroundedSource[];
  idMap: Map<string, string>;
} {
  const deduped: GroundedSource[] = [];
  const urlToCanonicalId = new Map<string, string>();
  const idMap = new Map<string, string>();

  for (const src of sources) {
    const normalizedUrl = (src.url || '').trim();
    if (!normalizedUrl) continue;

    const existingId = urlToCanonicalId.get(normalizedUrl);
    if (existingId) {
      idMap.set(src.id, existingId);
      const target = deduped.find((d) => d.id === existingId);
      if (target) {
        if (!target.publisher && src.publisher) target.publisher = src.publisher;
        if (!target.publicationDate && src.publicationDate) {
          target.publicationDate = src.publicationDate;
        }
        // Prefer an authentic retrieved excerpt over missing snippet or AI synthesis
        if (
          src.snippet &&
          (!target.snippet ||
            (target.snippetType === 'ai-synthesis' &&
              src.snippetType === 'retrieved-excerpt'))
        ) {
          target.snippet = src.snippet;
          target.snippetType = src.snippetType;
        }
      }
      continue;
    }

    const canonicalId = src.id || `SRC-${deduped.length + 1}`;
    urlToCanonicalId.set(normalizedUrl, canonicalId);
    idMap.set(src.id, canonicalId);
    const classified = classifySourceType(src, options);
    deduped.push({
      ...src,
      id: canonicalId,
      sourceCategory: classified,
    });
  }

  return { sources: deduped, idMap };
}

/**
 * Normalizes a GroundedSource for UI display so raw Google Search redirect domains
 * or placeholder slugs are never shown as visible titles, and legacy categories
 * are mapped cleanly to the 10-category taxonomy.
 */
export function formatSourceForDisplay(
  src: GroundedSource,
  options?: SourceClassificationOptions
): {
  id: string;
  displayTitle: string;
  publisherLabel: string;
  publicationDate?: string;
  sourceCategory: SourceTypeCategory;
  href: string;
  snippet?: string;
  snippetType?: 'retrieved-excerpt' | 'ai-synthesis';
} {
  const cleanPublisher =
    src.publisher && !isOpaqueRedirectDomain(src.publisher)
      ? src.publisher.trim()
      : '';
  const cleanDomain =
    src.domain && !isOpaqueRedirectDomain(src.domain)
      ? src.domain.trim()
      : '';
  const publisherLabel = cleanPublisher || cleanDomain;

  const rawTitle = (src.title || '').trim();
  const titleLooksLikeSingleSlug =
    rawTitle.length > 0 &&
    !rawTitle.includes(' ') &&
    rawTitle.length <= 28 &&
    !rawTitle.includes('.');
  const titleIsRedirectHost = isOpaqueRedirectDomain(rawTitle);

  let displayTitle = rawTitle;
  if (!displayTitle || titleIsRedirectHost) {
    displayTitle = publisherLabel
      ? `Source ${src.id}: ${publisherLabel}`
      : `Web Reference (${src.id})`;
  } else if (titleLooksLikeSingleSlug && publisherLabel) {
    displayTitle = `${publisherLabel}: Web Reference`;
  }

  // Always recompute via deterministic classifier so saved legacy or misclassified
  // sources (e.g. Wikipedia/ShopBack/university pages) display accurately.
  const sourceCategory = classifySourceType(src, options);

  return {
    id: src.id,
    displayTitle,
    publisherLabel,
    publicationDate: src.publicationDate?.trim() || undefined,
    sourceCategory,
    href: src.url,
    snippet: src.snippet?.trim() || undefined,
    snippetType: src.snippetType,
  };
}

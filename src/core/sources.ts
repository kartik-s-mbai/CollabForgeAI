import type { GroundedSource, SourceTypeCategory } from './types.ts';

export const SOURCE_TYPE_CATEGORIES: readonly SourceTypeCategory[] = [
  'Academic and peer-reviewed research',
  'Government and institutional publications',
  'Official company publications',
  'Established media and trade publications',
  'Specialist blogs and publications',
  'Forums and social media',
  'Unclassified or insufficient information',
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

const ACADEMIC_DOMAINS = [
  'arxiv.org',
  'scholar.google.com',
  'pubmed.ncbi.nlm.nih.gov',
  'ncbi.nlm.nih.gov',
  'sciencedirect.com',
  'springer.com',
  'link.springer.com',
  'nature.com',
  'science.org',
  'ieee.org',
  'ieeexplore.ieee.org',
  'acm.org',
  'dl.acm.org',
  'jstor.org',
  'wiley.com',
  'onlinelibrary.wiley.com',
  'tandfonline.com',
  'sagepub.com',
  'journals.sagepub.com',
  'ssrn.com',
  'doi.org',
  'researchgate.net',
  'plos.org',
  'journals.plos.org',
  'oup.com',
  'academic.oup.com',
  'cambridge.org',
  'mitpress.mit.edu',
  'nber.org',
  'frontiersin.org',
  'mdpi.com',
  'ama.org',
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
  'canada.ca',
  'brookings.edu',
  'pewresearch.org',
  'rand.org',
  'chathamhouse.org',
  'ellenmacarthurfoundation.org',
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

const PRESS_WIRE_OR_CORPORATE_HOSTS = [
  'prnewswire.com',
  'businesswire.com',
  'globenewswire.com',
  'sec.report',
];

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
  return REDIRECT_HOST_LABELS.some((host) => d === host || d.endsWith(`.${host}`) || d.includes(host));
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

/**
 * Classifies a source conservatively using ONLY verified domain/publisher/URL/title metadata.
 * Never fabricates or over-infers when metadata is unavailable or obscured behind redirect URLs.
 */
export function classifySourceType(
  src: Pick<GroundedSource, 'domain' | 'publisher' | 'title' | 'url'> & {
    sourceCategory?: SourceTypeCategory;
  }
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

  // Strict guardrail: no real non-redirect domain and no explicit non-redirect publisher -> Unclassified
  if (!host && !cleanPublisher) {
    return 'Unclassified or insufficient information';
  }

  // Check social/forums first (including platform sub-paths like linkedin.com/posts)
  if (hostMatchesList(host, FORUMS_SOCIAL_DOMAINS)) {
    return 'Forums and social media';
  }
  if (
    host === 'linkedin.com' &&
    (pathLower.includes('/posts/') || pathLower.includes('/feed/'))
  ) {
    return 'Forums and social media';
  }
  if (
    /\b(reddit|quora|forum|subreddit|community thread)\b/.test(publisherLower)
  ) {
    return 'Forums and social media';
  }

  // 1. Academic and peer-reviewed research
  if (
    hostMatchesList(host, ACADEMIC_DOMAINS) ||
    host.endsWith('.edu') ||
    /\.ac\.[a-z]{2,}$/.test(host) ||
    /\b(university|journal of|peer-reviewed|proceedings|arxiv|pubmed|sciencedirect|springer|ieee|jstor|nber|ssrn)\b/.test(
      publisherLower
    )
  ) {
    // Distinguish Brookings / RAND / Pew (.org/.edu) if explicitly listed institutional
    if (hostMatchesList(host, GOVERNMENT_INSTITUTIONAL_DOMAINS)) {
      return 'Government and institutional publications';
    }
    return 'Academic and peer-reviewed research';
  }

  // 2. Government and institutional publications
  if (
    hostMatchesList(host, GOVERNMENT_INSTITUTIONAL_DOMAINS) ||
    host.endsWith('.gov') ||
    /\.gov\.[a-z]{2,}$/.test(host) ||
    host.endsWith('.mil') ||
    host.endsWith('.int') ||
    /\b(government|ministry|federal |commission|parliament|european union|oecd|united nations|world bank|unesco|iso standard|wipo)\b/.test(
      publisherLower
    )
  ) {
    return 'Government and institutional publications';
  }

  // 4. Established media and trade publications
  if (
    hostMatchesList(host, ESTABLISHED_MEDIA_TRADE_DOMAINS) ||
    /\b(financial times|wall street journal|new york times|bloomberg|reuters|forbes|fortune|fast company|vogue business|business of fashion|harvard business review|mckinsey|bain|bcg|deloitte|kantar|euromonitor|statista|adweek|adage|campaign|dezeen|monocle|wallpaper|wired|techcrunch|guardian|economist)\b/.test(
      publisherLower
    )
  ) {
    return 'Established media and trade publications';
  }

  // 5. Specialist blogs and publications
  if (
    hostMatchesList(host, SPECIALIST_BLOG_DOMAINS) ||
    /\b(substack|medium|blog|newsletter)\b/.test(publisherLower) ||
    (host && (pathLower.startsWith('/blog') || host.startsWith('blog.')))
  ) {
    return 'Specialist blogs and publications';
  }

  // 3. Official company publications (only when concrete official/corporate cues exist)
  if (
    hostMatchesList(host, PRESS_WIRE_OR_CORPORATE_HOSTS) ||
    host.startsWith('newsroom.') ||
    host.startsWith('press.') ||
    host.startsWith('ir.') ||
    host.startsWith('investors.') ||
    host.startsWith('about.') ||
    host.startsWith('corporate.') ||
    /\b(press release|investor relations|annual report|sustainability report|official|newsroom|corporate|inc\.|corp\.|gmbh|ag|llc|ltd)\b/.test(
      `${publisherLower} ${titleLower}`
    ) ||
    pathLower.includes('/press') ||
    pathLower.includes('/newsroom') ||
    pathLower.includes('/investor') ||
    pathLower.includes('/sustainability') ||
    pathLower.includes('/annual-report') ||
    pathLower.includes('/corporate') ||
    pathLower.includes('/about')
  ) {
    return 'Official company publications';
  }

  // Brand-owned domain with matching named publisher (e.g. publisher "Aesop" on domain "aesop.com")
  if (host && cleanPublisher) {
    const hostStem = host.split('.')[0].replace(/[^a-z0-9]/g, '');
    const pubStem = publisherLower.replace(/[^a-z0-9]/g, '');
    if (hostStem.length >= 3 && (pubStem.includes(hostStem) || hostStem.includes(pubStem))) {
      return 'Official company publications';
    }
  }

  // Known established-format corporate newsrooms on LinkedIn company pages
  if (host === 'linkedin.com' && pathLower.startsWith('/company/')) {
    return 'Official company publications';
  }

  // Conservative fallback: do not over-infer unknown domains without metadata cues
  return 'Unclassified or insufficient information';
}

/**
 * Normalizes a GroundedSource so UI components never display ugly placeholder
 * titles like "aesop" or raw Google Search redirect domains as visible titles.
 */
export function formatSourceForDisplay(src: GroundedSource): {
  id: string;
  displayTitle: string;
  publisherLabel: string;
  publicationDate?: string;
  sourceCategory: SourceTypeCategory;
  href: string;
  snippet?: string;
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

  const sourceCategory = src.sourceCategory || classifySourceType(src);

  return {
    id: src.id,
    displayTitle,
    publisherLabel,
    publicationDate: src.publicationDate?.trim() || undefined,
    sourceCategory,
    href: src.url,
    snippet: src.snippet?.trim() || undefined,
  };
}

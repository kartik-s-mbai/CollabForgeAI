import type { GroundedSource } from './types.ts';

/**
 * Curated directory of verifiable official brand domains for fast,
 * zero-subscription logo retrieval without guessing unrelated domains.
 * Never fabricates logos; domains are strictly used to fetch authentic
 * official site icons/logos via the server proxy, falling back cleanly
 * to typographic initials whenever unavailable.
 */
const KNOWN_BRAND_DOMAINS: Record<string, string> = {
  aesop: 'aesop.com',
  'bang & olufsen': 'bang-olufsen.com',
  'bang and olufsen': 'bang-olufsen.com',
  'b&o': 'bang-olufsen.com',
  leica: 'leica-camera.com',
  'leica camera': 'leica-camera.com',
  'jr east': 'jreast.co.jp',
  'east japan railway': 'jreast.co.jp',
  rimowa: 'rimowa.com',
  'le labo': 'lelabofragrances.com',
  diptyque: 'diptyqueparis.com',
  byredo: 'byredo.com',
  'malin+goetz': 'malinandgoetz.com',
  'malin + goetz': 'malinandgoetz.com',
  patagonia: 'patagonia.com',
  nike: 'nike.com',
  adidas: 'adidas.com',
  apple: 'apple.com',
  sony: 'sony.com',
  bose: 'bose.com',
  sonos: 'sonos.com',
  dyson: 'dyson.com',
  spotify: 'spotify.com',
  lego: 'lego.com',
  ikea: 'ikea.com',
  muji: 'muji.com',
  uniqlo: 'uniqlo.com',
  porsche: 'porsche.com',
  polestar: 'polestar.com',
  rivian: 'rivian.com',
  brompton: 'brompton.com',
  hermes: 'hermes.com',
  'hermès': 'hermes.com',
  chanel: 'chanel.com',
  prada: 'prada.com',
  gucci: 'gucci.com',
  'louis vuitton': 'louisvuitton.com',
  lvmh: 'lvmh.com',
  monocle: 'monocle.com',
  taschen: 'taschen.com',
  vitra: 'vitra.com',
  flos: 'flos.com',
  hay: 'hay.dk',
  marimekko: 'marimekko.com',
  'snow peak': 'snowpeak.com',
  yeti: 'yeti.com',
  allbirds: 'allbirds.com',
  'on running': 'on.com',
  salomon: 'salomon.com',
  "arc'teryx": 'arcteryx.com',
  arcteryx: 'arcteryx.com',
  rapha: 'rapha.cc',
  peloton: 'onepeloton.com',
  oura: 'ouraring.com',
  nothing: 'nothing.tech',
  'teenage engineering': 'teenage.engineering',
  moleskine: 'moleskine.com',
  montblanc: 'montblanc.com',
  fujifilm: 'fujifilm.com',
  hasselblad: 'hasselblad.com',
  alessi: 'alessi.com',
  lush: 'lush.com',
  glossier: 'glossier.com',
  sephora: 'sephora.com',
  airbnb: 'airbnb.com',
  aman: 'aman.com',
  'ace hotel': 'acehotel.com',
  'blue bottle': 'bluebottlecoffee.com',
  'blue bottle coffee': 'bluebottlecoffee.com',
  starbucks: 'starbucks.com',
  oatly: 'oatly.com',
  nintendo: 'nintendo.com',
  'new balance': 'newbalance.com',
  asics: 'asics.com',
  lululemon: 'lululemon.com',
  'ralph lauren': 'ralphlauren.com',
  burberry: 'burberry.com',
  cartier: 'cartier.com',
  rolex: 'rolex.com',
  omega: 'omegawatches.com',
  'tag heuer': 'tagheuer.com',
  samsung: 'samsung.com',
  google: 'google.com',
  microsoft: 'microsoft.com',
  airbnbx: 'airbnb.com',
  'whole foods': 'wholefoodsmarket.com',
  traderjoes: 'traderjoes.com',
  "trader joe's": 'traderjoes.com',
  'coca-cola': 'coca-cola.com',
  pepsi: 'pepsi.com',
  redbull: 'redbull.com',
  'red bull': 'redbull.com',
  bmw: 'bmw.com',
  mercedes: 'mercedes-benz.com',
  'mercedes-benz': 'mercedes-benz.com',
  audi: 'audi.com',
  volvo: 'volvocars.com',
  tesla: 'tesla.com',
  ferrari: 'ferrari.com',
  mclaren: 'mclaren.com',
  airbnb_hq: 'airbnb.com',
  netflix: 'netflix.com',
  disney: 'disney.com',
  pixar: 'pixar.com',
  'national geographic': 'nationalgeographic.com',
  'the new york times': 'nytimes.com',
  'new york times': 'nytimes.com',
  'the new yorker': 'newyorker.com',
  kinfolk: 'kinfolk.com',
  cereal: 'readcereal.com',
  'four seasons': 'fourseasons.com',
  'soho house': 'sohohouse.com',
  equinox: 'equinox.com',
  headspace: 'headspace.com',
  calm: 'calm.com',
  strava: 'strava.com',
  garmin: 'garmin.com',
  'the north face': 'thenorthface.com',
  northface: 'thenorthface.com',
  carhartt: 'carhartt.com',
  vans: 'vans.com',
  converse: 'converse.com',
  'dr. martens': 'drmartens.com',
  birkenstock: 'birkenstock.com',
  crocs: 'crocs.com',
  swatch: 'swatch.com',
  seiko: 'seikowatches.com',
  casio: 'casio.com',
  'g-shock': 'gshock.com',
  canon: 'canon.com',
  nikon: 'nikon.com',
  polaroid: 'polaroid.com',
  kodak: 'kodak.com',
  fender: 'fender.com',
  gibson: 'gibson.com',
  marshall: 'marshall.com',
  sennheiser: 'sennheiser.com',
  shure: 'shure.com',
  technics: 'technics.com',
  bowers: 'bowerswilkins.com',
  'bowers & wilkins': 'bowerswilkins.com',
  kef: 'kef.com',
  nespresso: 'nespresso.com',
  'la marzocco': 'lamarzocco.com',
  fellow: 'fellowproducts.com',
  smeg: 'smeg.com',
  breville: 'breville.com',
  kitchenaid: 'kitchenaid.com',
  'le creuset': 'lecreuset.com',
  staub: 'zwilling.com',
  'staub cookware': 'zwilling.com',
  'st. regis': 'st-regis.marriott.com',
  marriott: 'marriott.com',
  hilton: 'hilton.com',
  hyatt: 'hyatt.com',
  delta: 'delta.com',
  'delta air lines': 'delta.com',
  'united airlines': 'united.com',
  'american airlines': 'aa.com',
  'british airways': 'britishairways.com',
  'singapore airlines': 'singaporeair.com',
  'japan airlines': 'jal.co.jp',
  ana: 'ana.co.jp',
  lufthansa: 'lufthansa.com',
  'air france': 'airfrance.com',
  klm: 'klm.com',
  emirates: 'emirates.com',
  qantas: 'qantas.com',
  eurostar: 'eurostar.com',
  amtrak: 'amtrak.com',
};

/**
 * Strips parenthetical qualifiers (e.g. "JR East (Shinkansen Gran Class)" -> "JR East")
 * and normalizes spacing/casing for lookup.
 */
export function normalizeBrandKey(brandName: string): string {
  const withoutParens = brandName.replace(/\([^)]*\)/g, ' ');
  return withoutParens
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

/**
 * Computes clean 1-2 character typographic initials for graceful fallback
 * when an authentic logo is unavailable or offline.
 */
export function computeBrandInitials(brandName: string): string {
  const cleaned = brandName
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[&+/.,:;-]+/g, ' ')
    .trim();
  if (!cleaned) return '?';

  const tokens = cleaned
    .split(/\s+/)
    .filter((t) => t.length > 0 && !['the', 'of', 'and', 'by'].includes(t.toLowerCase()));

  const sourceTokens = tokens.length > 0 ? tokens : cleaned.split(/\s+/).filter(Boolean);
  if (sourceTokens.length === 1) {
    const word = sourceTokens[0];
    return word.slice(0, 2).toUpperCase();
  }
  return `${sourceTokens[0][0] || ''}${sourceTokens[1][0] || ''}`.toUpperCase();
}

/**
 * Extracts a safe hostname from a URL string (excluding Google grounding redirect hosts).
 */
export function extractDomainFromUrl(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
    if (
      !host ||
      host.includes('vertexaisearch.cloud.google.com') ||
      host.includes('googleusercontent.com') ||
      host.includes('googleapis.com')
    ) {
      return null;
    }
    return host;
  } catch {
    return null;
  }
}

/**
 * Checks whether a hostname plausibly belongs to the official website of a brand.
 */
export function isOfficialDomainForBrand(brandName: string, domain: string): boolean {
  const normBrand = normalizeBrandKey(brandName).replace(/[^a-z0-9]/g, '');
  if (!normBrand || normBrand.length < 2) return false;
  const labels = domain.toLowerCase().replace(/^www\./, '').split('.');
  const rootLabel = (labels[0] || '').replace(/[^a-z0-9]/g, '');
  if (!rootLabel) return false;
  return (
    rootLabel === normBrand ||
    (normBrand.length >= 4 && rootLabel.includes(normBrand)) ||
    (rootLabel.length >= 4 && normBrand.includes(rootLabel))
  );
}

/**
 * Resolves the best official domain candidate for a brand name using:
 * 1. Explicit verified domain hint (if valid)
 * 2. Official company URLs present in grounded sources matching the brand
 * 3. Curated official brand domain directory
 * 4. Conservative single-slug `.com` candidate (only verified live by server proxy)
 */
export function resolveBrandDomain(
  brandName: string,
  options?: {
    explicitDomain?: string;
    sources?: GroundedSource[];
  }
): { domain: string | null; confidence: 'curated' | 'source-matched' | 'heuristic' | 'none' } {
  const explicit = options?.explicitDomain?.trim().toLowerCase().replace(/^www\./, '');
  if (explicit && /^[a-z0-9.-]+\.[a-z]{2,}$/.test(explicit)) {
    return { domain: explicit, confidence: 'curated' };
  }

  const key = normalizeBrandKey(brandName);
  if (!key) {
    return { domain: null, confidence: 'none' };
  }

  if (KNOWN_BRAND_DOMAINS[key]) {
    return { domain: KNOWN_BRAND_DOMAINS[key], confidence: 'curated' };
  }

  // Check substring prefix match against curated entries (e.g. "Aesop Skincare" -> "aesop")
  for (const [knownKey, domain] of Object.entries(KNOWN_BRAND_DOMAINS)) {
    if (knownKey.length >= 4 && (key === knownKey || key.startsWith(`${knownKey} `))) {
      return { domain, confidence: 'curated' };
    }
  }

  // Inspect grounded sources for an official company domain matching the brand
  if (options?.sources && options.sources.length > 0) {
    for (const src of options.sources) {
      const candidate = extractDomainFromUrl(src.url);
      if (candidate && isOfficialDomainForBrand(brandName, candidate)) {
        return { domain: candidate, confidence: 'source-matched' };
      }
    }
  }

  // Conservative `.com` heuristic for clean brand names (server will verify live)
  const slug = key.replace(/[^a-z0-9]/g, '');
  if (slug.length >= 3 && slug.length <= 28 && /^[a-z0-9]+$/.test(slug)) {
    return { domain: `${slug}.com`, confidence: 'heuristic' };
  }

  return { domain: null, confidence: 'none' };
}

export interface BrandLogoResolution {
  available: boolean;
  dataUrl?: string;
  domain?: string | null;
  initials: string;
  brandName: string;
}

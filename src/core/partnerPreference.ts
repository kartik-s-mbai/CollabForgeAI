import { normalizeBrandIdentity } from './refinementRules.ts';
import type {
  BusinessBrief,
  CollaborationConcept,
  PartnerPreferenceMode,
} from './types.ts';

export type ResolvedPartnerMode = PartnerPreferenceMode | 'autonomous';

export interface ResolvedPartnerConstraint {
  preferredPartner: string;
  mode: ResolvedPartnerMode;
  hasPreferredPartner: boolean;
}

export interface PortfolioPartnerValidationResult {
  valid: boolean;
  mode: ResolvedPartnerMode;
  preferredPartner: string;
  preferredMatchCount: number;
  totalCount: number;
  offendingIndices: number[];
  offendingPartners: string[];
  reason?: string;
}

/**
 * Returns the active preferred partner from a BusinessBrief, or empty string
 * when marked Unknown or blank.
 */
export function getActivePreferredPartner(
  brief: Pick<BusinessBrief, 'preferredPartner' | 'preferredPartnerUnknown'>
): string {
  if (brief.preferredPartnerUnknown) return '';
  return typeof brief.preferredPartner === 'string'
    ? brief.preferredPartner.trim()
    : '';
}

/**
 * Resolves the effective partner preference mode.
 * Whenever a preferred partner is specified, defaults strictly to 'preferred-only'.
 */
export function getEffectivePartnerMode(
  brief: Pick<
    BusinessBrief,
    'preferredPartner' | 'preferredPartnerUnknown' | 'preferredPartnerMode'
  >,
  overrideMode?: PartnerPreferenceMode,
  overridePartner?: string
): ResolvedPartnerMode {
  const activePartner =
    typeof overridePartner === 'string'
      ? overridePartner.trim()
      : getActivePreferredPartner(brief);
  if (!activePartner) return 'autonomous';
  if (overrideMode === 'preferred-only' || overrideMode === 'explore-alternatives') {
    return overrideMode;
  }
  return brief.preferredPartnerMode === 'explore-alternatives'
    ? 'explore-alternatives'
    : 'preferred-only';
}

/**
 * Resolves the canonical partner constraint for an ideation request, ensuring
 * the brief's preferredPartner is always honored unless explicitly overridden
 * or cleared by the user.
 */
export function resolveIdeationPartnerConstraint(params: {
  brief: Pick<
    BusinessBrief,
    'preferredPartner' | 'preferredPartnerUnknown' | 'preferredPartnerMode'
  >;
  suggestedPartner?: string;
  partnerPreferenceMode?: PartnerPreferenceMode;
}): ResolvedPartnerConstraint {
  const explicitSuggested =
    typeof params.suggestedPartner === 'string'
      ? params.suggestedPartner.trim()
      : '';
  const briefPartner = getActivePreferredPartner(params.brief);
  const preferredPartner = explicitSuggested || briefPartner;

  if (!preferredPartner) {
    return {
      preferredPartner: '',
      mode: 'autonomous',
      hasPreferredPartner: false,
    };
  }

  const mode = getEffectivePartnerMode(
    params.brief,
    params.partnerPreferenceMode,
    preferredPartner
  );

  return {
    preferredPartner,
    mode,
    hasPreferredPartner: true,
  };
}

/**
 * Compares a generated partnerBrand against the user's preferred partner using
 * brand identity normalization (case, punctuation, & vs and, legal suffixes).
 * Rejects unrelated brands and vague composite substitutions.
 */
export function doesPartnerMatchPreferred(
  candidatePartner: string,
  preferredPartner: string
): boolean {
  const candNorm = normalizeBrandIdentity(candidatePartner || '');
  const prefNorm = normalizeBrandIdentity(preferredPartner || '');
  if (!candNorm || !prefNorm) return false;
  if (candNorm === prefNorm) return true;

  // Allow exact brand match with minor descriptor suffix (e.g. "Bang & Olufsen Audio" vs "Bang & Olufsen")
  // only when the preferred brand has >= 4 chars and appears as a full token prefix/phrase without another brand connector
  const hasMultiBrandConnector = /\b(x|with|plus|featuring|ft)\b|[×/+]/i.test(
    candidatePartner
  );
  if (!hasMultiBrandConnector && prefNorm.length >= 4) {
    const escapedPref = prefNorm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const prefBoundary = new RegExp(`^${escapedPref}(?:\\s+(?:group|brand|global|studio|labs|audio|design|studios|international))?$`);
    if (prefBoundary.test(candNorm)) return true;

    const escapedCand = candNorm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const candBoundary = new RegExp(`^${escapedCand}(?:\\s+(?:group|brand|global|studio|labs|audio|design|studios|international))?$`);
    if (candBoundary.test(prefNorm)) return true;
  }

  return false;
}

/**
 * Ensures the user's preferred partner is never accidentally banned via excludePartners
 * during portfolio generation or single-card regeneration.
 */
export function filterExcludePartnersForConstraint(
  excludePartners: string[],
  preferredPartner: string,
  mode: ResolvedPartnerMode
): string[] {
  if (!Array.isArray(excludePartners) || excludePartners.length === 0) return [];
  if (!preferredPartner || mode === 'autonomous') {
    return excludePartners.filter((p) => typeof p === 'string' && p.trim().length > 0);
  }
  return excludePartners.filter(
    (p) =>
      typeof p === 'string' &&
      p.trim().length > 0 &&
      !doesPartnerMatchPreferred(p, preferredPartner)
  );
}

/**
 * Programmatically validates generated concepts against the active partner constraint.
 * - preferred-only: 100% of generated concepts MUST use preferredPartner.
 * - explore-alternatives: when generating a multi-concept batch (>= 2), at least 1 concept
 *   MUST feature preferredPartner (prioritizing the user's preference).
 * - autonomous: always valid.
 */
export function validatePortfolioPartnerConstraint(params: {
  concepts: Array<Pick<CollaborationConcept, 'partnerBrand' | 'conceptName' | 'riskTier'>>;
  preferredPartner: string;
  mode: ResolvedPartnerMode;
  isSingleReplacement?: boolean;
}): PortfolioPartnerValidationResult {
  const { concepts, preferredPartner, mode, isSingleReplacement = false } = params;
  const totalCount = concepts.length;

  if (mode === 'autonomous' || !preferredPartner.trim()) {
    return {
      valid: true,
      mode: 'autonomous',
      preferredPartner: '',
      preferredMatchCount: 0,
      totalCount,
      offendingIndices: [],
      offendingPartners: [],
    };
  }

  const offendingIndices: number[] = [];
  const offendingPartners: string[] = [];
  let preferredMatchCount = 0;

  concepts.forEach((c, idx) => {
    if (doesPartnerMatchPreferred(c.partnerBrand, preferredPartner)) {
      preferredMatchCount += 1;
    } else {
      offendingIndices.push(idx);
      offendingPartners.push(c.partnerBrand || '(empty)');
    }
  });

  if (mode === 'preferred-only') {
    if (offendingIndices.length > 0) {
      return {
        valid: false,
        mode,
        preferredPartner,
        preferredMatchCount,
        totalCount,
        offendingIndices,
        offendingPartners,
        reason: `Preferred Partner Only mode requires every generated concept to pair with "${preferredPartner}", but the AI returned unrelated partner(s): ${Array.from(
          new Set(offendingPartners)
        ).join(', ')}.`,
      };
    }
    return {
      valid: true,
      mode,
      preferredPartner,
      preferredMatchCount,
      totalCount,
      offendingIndices: [],
      offendingPartners: [],
    };
  }

  // explore-alternatives
  const requiredMinMatches = isSingleReplacement || totalCount < 2 ? 0 : 1;
  if (preferredMatchCount < requiredMinMatches) {
    return {
      valid: false,
      mode,
      preferredPartner,
      preferredMatchCount,
      totalCount,
      offendingIndices,
      offendingPartners,
      reason: `Explore Alternatives mode prioritizes "${preferredPartner}" alongside alternative partners, but none of the ${totalCount} generated concepts included "${preferredPartner}".`,
    };
  }

  return {
    valid: true,
    mode,
    preferredPartner,
    preferredMatchCount,
    totalCount,
    offendingIndices: [],
    offendingPartners: [],
  };
}

/**
 * Formats a concise human-readable label for partner preference mode (no em/en dashes).
 */
export function formatPartnerPreferenceSummary(
  brief: Pick<
    BusinessBrief,
    'preferredPartner' | 'preferredPartnerUnknown' | 'preferredPartnerMode'
  >,
  overridePartner?: string
): {
  activePartner: string;
  mode: ResolvedPartnerMode;
  modeLabel: string;
  shortLabel: string;
  label: string;
} {
  const activePartner =
    typeof overridePartner === 'string' && overridePartner.trim().length > 0
      ? overridePartner.trim()
      : getActivePreferredPartner(brief);
  const mode = getEffectivePartnerMode(brief, undefined, activePartner);
  if (!activePartner || mode === 'autonomous') {
    return {
      activePartner: '',
      mode: 'autonomous',
      modeLabel: 'Autonomous Partner Discovery',
      shortLabel: 'Open Discovery',
      label: 'Open / Autonomous Discovery',
    };
  }
  if (mode === 'preferred-only') {
    return {
      activePartner,
      mode: 'preferred-only',
      modeLabel: 'Preferred Partner Only',
      shortLabel: 'Preferred Only',
      label: `${activePartner} (Preferred Partner Only)`,
    };
  }
  return {
    activePartner,
    mode: 'explore-alternatives',
    modeLabel: 'Explore Alternatives',
    shortLabel: 'Explore Alternatives',
    label: `${activePartner} (Explore Alternatives)`,
  };
}

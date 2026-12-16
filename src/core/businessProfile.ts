import type {
  BusinessBrief,
  BusinessSize,
  EvidenceClassification,
} from './types.ts';

export interface BusinessSizeOption {
  value: BusinessSize;
  label: string;
  shortLabel: string;
}

export const BUSINESS_SIZE_OPTIONS: readonly BusinessSizeOption[] = [
  { value: '', label: 'Not specified (optional)', shortLabel: '' },
  {
    value: 'solo-micro',
    label: 'Solo / Micro Business (1 to 9 people)',
    shortLabel: 'Solo / Micro',
  },
  {
    value: 'small',
    label: 'Small Business (10 to 49 people)',
    shortLabel: 'Small Business',
  },
  {
    value: 'medium',
    label: 'Medium Enterprise (50 to 249 people)',
    shortLabel: 'Medium Enterprise',
  },
  {
    value: 'large-enterprise',
    label: 'Large Organization (250+ people)',
    shortLabel: 'Large Organization',
  },
] as const;

export function normalizeBusinessSize(raw: unknown): BusinessSize {
  if (
    raw === 'solo-micro' ||
    raw === 'small' ||
    raw === 'medium' ||
    raw === 'large-enterprise'
  ) {
    return raw;
  }
  return '';
}

export function getBusinessSizeLabel(size?: BusinessSize): string {
  const match = BUSINESS_SIZE_OPTIONS.find((opt) => opt.value === (size || ''));
  return match && match.value ? match.label : '';
}

export function getBusinessSizeShortLabel(size?: BusinessSize): string {
  const match = BUSINESS_SIZE_OPTIONS.find((opt) => opt.value === (size || ''));
  return match?.shortLabel || '';
}

export function hasOptionalResourceInputs(
  brief: Pick<
    BusinessBrief,
    | 'businessSize'
    | 'availableResources'
    | 'operationalConstraints'
    | 'manualBusinessOverview'
  >
): boolean {
  return Boolean(
    normalizeBusinessSize(brief.businessSize) ||
      (brief.availableResources || '').trim() ||
      (brief.operationalConstraints || '').trim() ||
      (brief.manualBusinessOverview || '').trim()
  );
}

/**
 * Returns concise summary tags for optional business profile & resource fields
 * that were explicitly entered by the user. Empty fields are omitted cleanly so
 * workflows without optional inputs stay uncluttered.
 */
export function formatBusinessResourceTags(
  brief: Pick<
    BusinessBrief,
    | 'businessSize'
    | 'budgetRange'
    | 'availableResources'
    | 'operationalConstraints'
    | 'manualBusinessOverview'
  >
): string[] {
  const tags: string[] = [];
  const sizeShort = getBusinessSizeShortLabel(brief.businessSize);
  if (sizeShort) tags.push(sizeShort);
  if ((brief.availableResources || '').trim()) tags.push('resources noted');
  if ((brief.operationalConstraints || '').trim()) tags.push('constraints noted');
  if ((brief.manualBusinessOverview || '').trim()) tags.push('manual brief context');
  return tags;
}

export type ProvenanceTierId =
  | 'verified-external'
  | 'user-provided'
  | 'ai-assumption';

export interface ProvenanceTierMeta {
  id: ProvenanceTierId;
  label: string;
  shortLabel: string;
  description: string;
}

export const EVIDENCE_PROVENANCE_TIERS: readonly ProvenanceTierMeta[] = [
  {
    id: 'verified-external',
    label: 'Verified External Web Evidence',
    shortLabel: 'Verified Web',
    description:
      'Independently retrieved web citations from Google Search grounding ([SRC-n]).',
  },
  {
    id: 'user-provided',
    label: 'User-Provided Business Information',
    shortLabel: 'User-Provided',
    description:
      'Context, capabilities, or evidence supplied directly by the business team when public data is limited.',
  },
  {
    id: 'ai-assumption',
    label: 'AI-Generated Assumption or Inference',
    shortLabel: 'AI Inference',
    description:
      'Structured analytical reasoning or unverified hypotheses requiring real-world validation.',
  },
] as const;

export function classifyEvidenceProvenanceTier(params: {
  classification: EvidenceClassification;
  webSourceCount: number;
  hasUserProvidedContext: boolean;
}): ProvenanceTierMeta {
  if (params.classification === 'Source-supported' && params.webSourceCount > 0) {
    return EVIDENCE_PROVENANCE_TIERS[0];
  }
  if (params.hasUserProvidedContext && params.webSourceCount === 0) {
    return EVIDENCE_PROVENANCE_TIERS[1];
  }
  return EVIDENCE_PROVENANCE_TIERS[2];
}

import type { BusinessBrief } from './types.ts';

export const SAMPLE_BRIEF_LABEL = 'Sample Brief: Aesop (Global Luxury Botanical Skincare)';

export const SAMPLE_BUSINESS_BRIEF: BusinessBrief = {
  primaryBrand: 'Aesop',
  preferredPartner: '',
  preferredPartnerUnknown: true,
  preferredPartnerMode: 'preferred-only',
  businessObjective:
    'Expand brand discovery and daily sensory ritual adoption among design-conscious urban commuters and frequent international travelers without diluting Aesop’s architectural restraint or apothecary heritage.',
  targetAudience:
    'Design-literate urban professionals and frequent travelers aged 26-45 who value tactile materiality, calm rituals, and cultural substance over overt luxury logos.',
  targetAudienceUnknown: false,
  geographicMarket: 'North America, Western Europe, and Japan',
  geographicMarketUnknown: false,
  budgetRange: '$450,000 to $1.2M pilot partnership budget',
  budgetFlexibility: 'moderate',
  timeRequirements: '6-9 months from partnership sign-off to limited flagship pilot launch',
  riskTolerance: 'balanced',
  collaborationType: 'open',
  brandValuesAndConstraints:
    'Strict non-negotiables: zero loud external logo placements, cruelty-free and botanically credible formulations, architectural integrity in physical touchpoints, no fast-discounting or mass-market influencer gimmicks.',
  additionalContext:
    'Interested in exploring unexpected categories outside traditional beauty retail (such as precision acoustic hardware, rail/aviation hospitality, industrial design, or archival publishing) while building credible organic discoverability.',
};

export function createEmptyBrief(): BusinessBrief {
  return {
    primaryBrand: '',
    preferredPartner: '',
    preferredPartnerUnknown: false,
    preferredPartnerMode: 'preferred-only',
    businessObjective: '',
    targetAudience: '',
    targetAudienceUnknown: false,
    geographicMarket: '',
    geographicMarketUnknown: false,
    businessSize: '',
    budgetRange: '',
    budgetFlexibility: 'unknown',
    availableResources: '',
    operationalConstraints: '',
    manualBusinessOverview: '',
    timeRequirements: '',
    riskTolerance: 'balanced',
    collaborationType: 'open',
    brandValuesAndConstraints: '',
    additionalContext: '',
  };
}

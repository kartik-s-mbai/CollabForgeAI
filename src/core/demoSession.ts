import { DEFAULT_CRITERION_WEIGHTS, EVALUATION_RUBRIC } from './rubric.ts';
import { createEvaluationHistoryEntry } from './evaluationHistory.ts';
import { calculateEvaluationScores } from './scoring.ts';
import { SAMPLE_BUSINESS_BRIEF } from './sampleBrief.ts';
import {
  computeBriefFingerprint,
  stampConceptContext,
} from './sessionContext.ts';
import type {
  BrandIntelligenceProfile,
  CollaborationConcept,
  ConceptEvaluation,
  ConceptPrototype,
  CriterionAssessment,
  SessionState,
} from './types.ts';

const DEMO_TIMESTAMP_V1 = '2026-12-01T09:15:00.000Z';
const DEMO_TIMESTAMP = '2026-12-01T10:00:00.000Z';
const DEMO_SESSION_ID = 'demo-aesop-session';
const DEMO_BRIEF_ID = computeBriefFingerprint(SAMPLE_BUSINESS_BRIEF);

const DEMO_BRAND_PROFILE: BrandIntelligenceProfile = {
  primaryBrand: SAMPLE_BUSINESS_BRIEF.primaryBrand,
  sessionId: DEMO_SESSION_ID,
  briefId: DEMO_BRIEF_ID,
  confirmed: true,
  origin: 'human-authored',
  hasManualEdits: false,
  generatedAt: DEMO_TIMESTAMP,
  modelUsed: 'Saved Classroom Demonstration Snapshot (Not Live Search)',
  brandIdentity:
    'Aesop is an Australian botanical skincare house founded in 1987, recognized for architectural retail spaces, amber glass apothecary packaging, sensory store rituals, and restrained intellectual brand communication.',
  productsAndServices: [
    'Botanical skin, hair, and body formulations',
    'Home aromatherapy, incense, and room sprays',
    'Architectural sink-side retail consultations',
  ],
  organizationalCapabilities: [
    'In-house formulation R&D and aromatic blending',
    'Bespoke spatial architecture across global flagship stores',
    'Curated editorial and literary cultural programming',
  ],
  targetConsumers:
    'Design-literate urban professionals and frequent travelers aged 26-45 who prioritize tactile quality and quiet design over overt logos.',
  competitors: ['Le Labo', 'Diptyque', 'Byredo', 'Malin+Goetz'],
  previousCollaborations: [
    'Aesop × Rimowa Köln Travel Kit (2018): collaborative aluminum travel kit with nine travel essentials',
    'Aesop Women’s Library & Queer Library cultural activations across flagship cities',
  ],
  marketTrends: [
    'Rising demand for sensory offline rituals amid digital fatigue',
    'Growing scrutiny on refillable packaging and travel-size waste reduction',
  ],
  strategicOpportunities: [
    'Extend daily olfactory rituals into commuter and transit routines without retail discounting',
    'Pair tactile acoustic or spatial hardware with botanical scent craft',
  ],
  strategicContradictions: [
    {
      id: 'demo-tension-1',
      tensionTitle: 'Architectural Intimacy vs. Mobile Reach',
      poleA: 'Quiet, brick-and-mortar apothecary sink rituals',
      poleB: 'High-frequency urban commuter and transit discovery',
      strategicImplication:
        'Mass airport kiosks risk eroding Aesop’s calm architectural equity.',
      creativeOpportunity:
        'Design portable, durable acoustic or transit-grade rituals that preserve tactile restraint.',
    },
    {
      id: 'demo-tension-2',
      tensionTitle: 'Cult Substance vs. Discoverability',
      poleA: 'Zero-logo intellectual understatement',
      poleB: 'Discoverability by new international audiences',
      strategicImplication:
        'Traditional influencer campaigns violate brand guardrails.',
      creativeOpportunity:
        'Earn organic discovery through enduring technical objects and co-authored editorial documentation.',
    },
  ],
  claims: [
    {
      claim:
        'Aesop previously collaborated with Rimowa on the limited-edition Köln Travel Kit combining aluminum luggage craftsmanship with botanical formulations.',
      classification: 'Inferred',
      sourceIds: [],
    },
    {
      claim:
        'Demo mode illustrates brief-to-report structure using preloaded classroom data; run Live AI Research for freshly retrieved Google Search citations.',
      classification: 'Assumed',
      sourceIds: [],
    },
  ],
  assumptions: [
    'Partner willingness, wholesale margin splits, and regional regulatory registrations require direct commercial negotiation.',
  ],
  uncertainties: [
    'Hardware co-development lead times could exceed a 6-month pilot window without existing chassis adaptation.',
  ],
  sources: [],
  userEvidence: [
    {
      id: 'demo-ue-1',
      title: 'Saved Demo Brief Note: Refill Ritual Priority',
      summary:
        'Illustrative internal assumption: urban flagship visitors respond strongly to tactile refill stations when paired with quiet acoustic ambiance.',
      insightType: 'strategic-insight',
      addedAt: DEMO_TIMESTAMP,
    },
  ],
  researchDisclosure:
    'Saved Demonstration Data: Preloaded classroom walkthrough snapshot stored locally without live Google Search calls. Switch to Live AI Research to retrieve external citations.',
};

const DEMO_CONCEPTS: CollaborationConcept[] = [
  {
    id: 'demo-concept-bo',
    isHypothetical: true,
    sourceOrigin: 'ai-generated',
    ideationMode: 'ai-led',
    partnerBrand: 'Bang & Olufsen',
    conceptName: 'Atelier Acoustic Sanctuary & Portable Aroma Ritual',
    collaborationType: 'experience',
    riskTier: 'Balanced',
    description:
      'A co-designed portable anodized aluminum sound-and-scent travel ritual paired with listening lounges inside select Aesop and Bang & Olufsen flagships across Tokyo, London, and New York.',
    businessObjectiveAddressed:
      'Drives sensory ritual discovery among design-conscious commuters and travelers across target urban flagships without logo clutter.',
    consumerProblemOrOpportunity:
      'Long-haul travelers and urban commuters experience sensory overload and crave calm restorative rituals.',
    targetAudience: SAMPLE_BUSINESS_BRIEF.targetAudience,
    primaryBrandContribution:
      'Bespoke calm botanical mist formulation, ceramic diffuser stones, and architectural flagship listening corners.',
    partnerBrandContribution:
      'Precision anodized aluminum acoustic engineering adapted from an existing portable speaker chassis plus B&O retail curation.',
    techniqueUsed: 'conceptual-blending',
    generationCondition: 'adaptive-combined',
    contributingTechniques: ['conceptual-blending'],
    techniqueAttributionStatus: 'verified',
    creativeMechanismTag: 'Multi-Sensory Chassis Adaptation',
    techniqueInfluenceDetail:
      'Blended B&O’s acoustic aluminum hardware capability with Aesop’s olfactory decompression ritual by adapting an existing speaker architecture rather than commissioning costly net-new electronics.',
    partnerReplacementCheck: {
      primaryDistinctiveValue:
        'Botanical formulation authority, zero-logo apothecary credibility, and tactile retail hospitality.',
      partnerDistinctiveValue:
        'Precision acoustic engineering, anodized aluminum materiality, and flagship listening-room network.',
      combinedEnablement:
        'Synchronized spatial soundscapes + calibrated scent diffusion engineered into one travel-grade tactile ritual.',
      substitutabilityAssessment:
        'A generic audio OEM could build a speaker, but only Bang & Olufsen shares Aesop’s architectural minimalism and European design credibility, though hardware costs require careful piloting.',
      isPrimarilyDistributionArrangement: false,
      assessmentSummary:
        'Strong design synergy if hardware co-engineering leverages an existing B&O chassis; if reduced merely to in-store playlists and gift bundles, partner differentiation would collapse.',
    },
    briefAlignmentCheck: {
      aligned: false,
      conflicts: [
        {
          constraint: 'Timeline (6-9 months)',
          tension:
            'Custom hardware tooling typically takes 12-18 months; meeting a 6-9 month pilot requires adapting an existing B&O hardware SKU and packaging finish.',
          approvalRequired: true,
        },
      ],
    },
    creativeConnectionExplanation:
      'Both houses treat industrial materiality, quiet acoustics/olfactory atmosphere, and spatial architecture as core brand signatures.',
    potentialStrategicValue:
      'Cross-pollinates design-oriented acoustic buyers and apothecary regulars while generating substantive craft documentation.',
    preliminaryRisksAndAssumptions: [
      'Hardware co-development timeline tension unless restricted to an existing B&O finish adaptation.',
      'Partner commercial terms and retail revenue split are unverified.',
    ],
    comparableExistingCollaborations: ['Aesop × Rimowa Köln Travel Kit (historical precedent)'],
    originalityAssessment: {
      closestComparable: 'Aesop × Rimowa Köln Travel Kit (illustrative historical precedent)',
      similarities: 'Tactile luxury travel hardware paired with apothecary care formulations.',
      meaningfulDifferences: 'Shifts from passive luggage containment to active acoustic + olfactory sensory decompression.',
      remainingUncertainty: 'Saved demonstration snapshot has not queried live web archives for newer acoustic-scent editions.',
      searchStatus: 'search-unavailable',
    },
    sources: [],
    userEvidence: [
      {
        id: 'demo-ue-c1',
        title: 'Illustrative Acoustic-Scent Pairing Hypothesis',
        summary:
          'User-supplied classroom demonstration note: bundling refillable scent stones with an existing acoustic SKU limits upfront tooling capex.',
        insightType: 'strategic-insight',
        addedAt: DEMO_TIMESTAMP,
      },
    ],
    versionNumber: 1,
    createdAt: DEMO_TIMESTAMP,
  },
  {
    id: 'demo-concept-leica',
    isHypothetical: true,
    sourceOrigin: 'ai-generated',
    ideationMode: 'ai-led',
    partnerBrand: 'Leica',
    conceptName: 'Quiet Observation Neighborhood Field Guides',
    collaborationType: 'campaign',
    riskTier: 'Safe',
    description:
      'A print-and-audio walking companion curated across six flagship neighborhoods, inviting travelers to slow down with refillable pocket balms and analog observational prompts hosted inside Aesop & Leica stores.',
    businessObjectiveAddressed:
      'Low-capex urban commuter & traveler engagement aligned strictly with zero-logo, intellectual brand restraint.',
    consumerProblemOrOpportunity:
      'Travelers rush through cultural neighborhoods via algorithmic checklists without mindful local grounding.',
    targetAudience: SAMPLE_BUSINESS_BRIEF.targetAudience,
    primaryBrandContribution:
      'Botanical pocket balm refill kits, store hospitality stations, and architectural city essays.',
    partnerBrandContribution:
      'Photographic observational prompts, Leica Akademie workshop hosts, and exhibition space.',
    techniqueUsed: 'forced-association',
    generationCondition: 'adaptive-combined',
    contributingTechniques: ['forced-association'],
    techniqueAttributionStatus: 'verified',
    creativeMechanismTag: 'Cultural Slow-Travel Residency',
    techniqueInfluenceDetail:
      'Paired optical craftsmanship with apothecary hospitality around the shared ethos of unhurried sensory attention.',
    partnerReplacementCheck: {
      primaryDistinctiveValue: 'Architectural retail sanctuaries and literary curation.',
      partnerDistinctiveValue: 'Leica Akademie visual storytelling workshops and heritage community.',
      combinedEnablement: 'Co-hosted tactile walking salons and physical city monographs.',
      substitutabilityAssessment:
        'Could be mirrored by cultural publishing houses if reduced to print booklets; Leica workshops add genuine experiential craft.',
      isPrimarilyDistributionArrangement: false,
      assessmentSummary: 'Genuine cultural parity, though commercial conversion relies on downstream flagship footfall.',
    },
    briefAlignmentCheck: { aligned: true, conflicts: [] },
    creativeConnectionExplanation:
      'Unites deliberate optical observation with tactile skincare rituals in shared urban neighborhoods.',
    potentialStrategicValue:
      'Fits comfortably inside pilot budget and 6-9 month timeline while building high-authority editorial artifacts.',
    preliminaryRisksAndAssumptions: [
      'Measuring post-walk retail purchase conversion without feeling transactional.',
    ],
    comparableExistingCollaborations: ['Aesop Queer Library'],
    originalityAssessment: {
      closestComparable: 'Aesop Queer Library & literary store residencies',
      similarities: 'Editorial neighborhood activations hosted inside flagship retail stores.',
      meaningfulDifferences: 'Extends from in-store book lending to partner-led analog photography walks and field monographs with Leica.',
      remainingUncertainty: 'Saved demonstration snapshot has not queried live web archives for similar camera-brand walking guides.',
      searchStatus: 'search-unavailable',
    },
    sources: [],
    versionNumber: 1,
    createdAt: DEMO_TIMESTAMP,
  },
  {
    id: 'demo-concept-jr',
    isHypothetical: true,
    sourceOrigin: 'ai-generated',
    ideationMode: 'ai-led',
    partnerBrand: 'JR East (Shinkansen Gran Class)',
    conceptName: 'Trans-Regional Refill & Sensory Transit Kit',
    collaborationType: 'service',
    riskTier: 'Bold',
    description:
      'An integrated rail-commuter and premium sleeper-car ritual introducing closed-loop glass botanical replenishment stations at curated Tokyo & Kyoto station lounges.',
    businessObjectiveAddressed:
      'Reaches high-frequency Japanese and international rail travelers directly inside daily transit rituals.',
    consumerProblemOrOpportunity:
      'Single-use travel amenities create waste and lack restorative botanical craft.',
    targetAudience: 'Frequent intercity rail travelers in Japan and international design tourists.',
    primaryBrandContribution:
      'Closed-loop glass refill engineering, compact transit hydration formulas, and trained hospitality ambassadors.',
    partnerBrandContribution:
      'Gran Class lounge placement, onboard ritual integration, and circular bottle collection logistics.',
    techniqueUsed: 'assumption-reversal',
    generationCondition: 'adaptive-combined',
    contributingTechniques: ['assumption-reversal'],
    techniqueAttributionStatus: 'verified',
    creativeMechanismTag: 'Closed-Loop Transit Hospitality',
    techniqueInfluenceDetail:
      'Reversed the assumption that luxury refillable apothecary rituals cannot operate inside high-throughput public transit.',
    partnerReplacementCheck: {
      primaryDistinctiveValue: 'Refillable apothecary formulations and calm sensory design.',
      partnerDistinctiveValue: 'Exclusive physical access to premium intercity rail lounges and closed-loop logistics.',
      combinedEnablement: 'Circular amenity replenishment embedded directly in daily rail travel.',
      substitutabilityAssessment:
        'Requires rail operator concession access (not trivially interchangeable, though airline hospitality is an alternative).',
      isPrimarilyDistributionArrangement: true,
      assessmentSummary:
        'Honest disclosure: functions substantially as a premium transit distribution & trial channel rather than joint R&D product innovation.',
    },
    briefAlignmentCheck: {
      aligned: false,
      conflicts: [
        {
          constraint: 'Geographic Scope (North America, Western Europe, Japan)',
          tension:
            'JR East confines the pilot strictly to Japan; North America and Europe would require separate rail partners.',
          approvalRequired: true,
        },
        {
          constraint: 'Timeline (6-9 months)',
          tension: 'Transit concession procurement and safety approvals typically exceed 9 months.',
          approvalRequired: true,
        },
      ],
    },
    creativeConnectionExplanation:
      'Reimagines transit recovery by embedding zero-waste apothecary moments inside architectural rail hospitality.',
    potentialStrategicValue:
      'High-visibility recurring product trial if institutional rail compliance is cleared.',
    preliminaryRisksAndAssumptions: [
      'Transit concession negotiation cycles and glass safety rules in rail cabins.',
    ],
    comparableExistingCollaborations: [],
    originalityAssessment: {
      closestComparable: 'Luxury airline amenity kits (e.g., prestige skincare on long-haul flights)',
      similarities: 'Premium travel replenishment touchpoints delivered via transport operators.',
      meaningfulDifferences: 'Replaces disposable airline amenity pouches with closed-loop glass refill stations inside intercity rail lounges.',
      remainingUncertainty: 'Saved demonstration snapshot has not queried live web archives for comparable Japanese rail amenity partnerships.',
      searchStatus: 'search-unavailable',
    },
    sources: [],
    versionNumber: 1,
    createdAt: DEMO_TIMESTAMP,
  },
  {
    id: 'demo-concept-monocle',
    isHypothetical: true,
    sourceOrigin: 'ai-generated',
    ideationMode: 'ai-led',
    partnerBrand: 'Monocle',
    conceptName: 'Quiet Departure City Dispatch & Pocket Ritual Edition',
    collaborationType: 'campaign',
    riskTier: 'Safe',
    description:
      'A limited-run pocket city dispatch and refillable hand-and-lip travel folio curated across Tokyo, London, and Zurich, uniting Monocle editorial city briefings with Aesop travel care inside joint bookshop-apothecary salons.',
    businessObjectiveAddressed:
      'Reaches international urban travelers within a 6-9 month window and modest capex while preserving restrained editorial authority.',
    consumerProblemOrOpportunity:
      'Frequent flyers lack thoughtful offline neighborhood guides and compact refillable rituals tailored to dry transit climates.',
    targetAudience: SAMPLE_BUSINESS_BRIEF.targetAudience,
    primaryBrandContribution:
      'Compact botanical travel formulations, zero-logo refill folios, and architectural retail salon hosts.',
    partnerBrandContribution:
      'Correspondent-authored neighborhood dispatches, Monocle Shop co-curation, and Monocle Radio audio companions.',
    techniqueUsed: 'analogical-thinking',
    generationCondition: 'adaptive-combined',
    contributingTechniques: ['analogical-thinking'],
    techniqueAttributionStatus: 'verified',
    creativeMechanismTag: 'Editorial Dispatch & Apothecary Salon',
    techniqueInfluenceDetail:
      'Borrowed the print-subscriber cultural companion model from independent publishing and adapted it into a tactile refillable travel ritual.',
    partnerReplacementCheck: {
      primaryDistinctiveValue: 'Botanical travel formulations and sensory store architecture.',
      partnerDistinctiveValue: 'Global correspondent network, loyal international readership, and physical café-bookshop footprint.',
      combinedEnablement: 'Co-authored physical travel companions paired with local refillable care kits across shared gateway cities.',
      substitutabilityAssessment:
        'Other design magazines could publish booklets, but Monocle pairs editorial authority with physical neighborhood retail in the exact target cities.',
      isPrimarilyDistributionArrangement: false,
      assessmentSummary:
        'Low-risk, high-affinity cultural partnership well inside pilot timeline, though incremental product novelty is moderate.',
    },
    briefAlignmentCheck: { aligned: true, conflicts: [] },
    creativeConnectionExplanation:
      'Both brands serve globally mobile design readers through restrained print craft and tactile physical spaces.',
    potentialStrategicValue:
      'Rapid execution inside 6-9 months with credible international editorial reach and repeat refill footfall.',
    preliminaryRisksAndAssumptions: [
      'Print-plus-balm bundles risk feeling familiar unless refill stations sustain post-launch engagement.',
    ],
    comparableExistingCollaborations: ['Aesop Queer Library', 'Monocle Travel Top 50 editions'],
    originalityAssessment: {
      closestComparable: 'Independent magazine retail pop-ups and branded travel guides',
      similarities: 'Combines print travel curation with retail lifestyle goods.',
      meaningfulDifferences: 'Integrates closed-loop botanical refills and correspondent-hosted evening salons across three gateway cities.',
      remainingUncertainty: 'Saved demonstration snapshot has not queried live web archives for recent Monocle skincare partnerships.',
      searchStatus: 'search-unavailable',
    },
    sources: [],
    versionNumber: 1,
    createdAt: DEMO_TIMESTAMP,
  },
  {
    id: 'demo-concept-snowpeak',
    isHypothetical: true,
    sourceOrigin: 'ai-generated',
    ideationMode: 'ai-led',
    partnerBrand: 'Snow Peak',
    conceptName: 'Anodized Titanium Field Wash & Urban Shelter Kit',
    collaborationType: 'product',
    riskTier: 'Balanced',
    description:
      'A durable, featherweight titanium vessel and collapsible rinse-ritual kit engineered in Niigata for restorative weekend escapes and micro-sanctuary travel, paired with Aesop cold-weather botanical cleansers.',
    businessObjectiveAddressed:
      'Extends Aesop sensory rituals from urban apartments into outdoor weekend decompression with enduring, refillable hardware.',
    consumerProblemOrOpportunity:
      'Design-literate urban dwellers seeking weekend nature resets rely on disposable travel plastics that clash with mindful gear.',
    targetAudience: SAMPLE_BUSINESS_BRIEF.targetAudience,
    primaryBrandContribution:
      'Biodegradable botanical formulations engineered for cool-water field rinsing and restrained vessel ergonomics.',
    partnerBrandContribution:
      'Japanese titanium metalworking craft, lifetime hardware durability standards, and Tokyo/Portland/London flagship co-placement.',
    techniqueUsed: 'conceptual-blending',
    generationCondition: 'adaptive-combined',
    contributingTechniques: ['conceptual-blending'],
    techniqueAttributionStatus: 'verified',
    creativeMechanismTag: 'Precision Material Vessel Fusion',
    techniqueInfluenceDetail:
      'Blended Snow Peak titanium craft durability with Aesop apothecary formulation discipline to replace single-use travel bottles permanently.',
    partnerReplacementCheck: {
      primaryDistinctiveValue: 'Botanical formulation craft and apothecary ritual language.',
      partnerDistinctiveValue: 'Niigata titanium fabrication heritage, repair-for-life ethos, and strong Japan/US/UK design following.',
      combinedEnablement: 'Refillable heirloom-grade metal care vessels engineered for both transit and field use.',
      substitutabilityAssessment:
        'Generic metal bottle makers cannot replicate Snow Peak Japanese craft heritage or overlap with Aesop’s Tokyo and Western design audience.',
      isPrimarilyDistributionArrangement: false,
      assessmentSummary:
        'Strong bilateral material craft synergy and high geographic overlap across Japan, North America, and Europe.',
    },
    briefAlignmentCheck: { aligned: true, conflicts: [] },
    creativeConnectionExplanation:
      'Unites Japanese outdoor minimalism and material longevity with Australian botanical apothecary rituals.',
    potentialStrategicValue:
      'Creates a collectible refillable hardware anchor with strong Japan and Western Europe cross-audience appeal.',
    preliminaryRisksAndAssumptions: [
      'Titanium vessel compatibility with essential oils requires stability testing.',
      'Niigata metalworking production batch lead times require early lock.',
    ],
    comparableExistingCollaborations: ['Aesop × Rimowa Köln Travel Kit'],
    originalityAssessment: {
      closestComparable: 'Aesop × Rimowa Köln Travel Kit (illustrative historical precedent)',
      similarities: 'Pairs precision metal travel hardware with curated botanical care refills.',
      meaningfulDifferences: 'Shifts from hard-shell airport luggage to ultralight outdoor-to-urban titanium rinse vessels with biodegradable formulas.',
      remainingUncertainty: 'Saved demonstration snapshot has not queried live web archives for newer titanium apothecary collaborations.',
      searchStatus: 'search-unavailable',
    },
    sources: [],
    versionNumber: 1,
    createdAt: DEMO_TIMESTAMP,
  },
  {
    id: 'demo-concept-vitra',
    isHypothetical: true,
    sourceOrigin: 'ai-generated',
    ideationMode: 'ai-led',
    partnerBrand: 'Vitra',
    conceptName: 'Modular Architectural Quietude Reading & Scent Pavilion',
    collaborationType: 'experience',
    riskTier: 'Bold',
    description:
      'A demountable, acoustic-felt architectural reading and olfactory decompression pavilion touring cultural districts in Tokyo, London, and New York before reassembling permanently into shared flagship libraries.',
    businessObjectiveAddressed:
      'Establishes a category-defining architectural signature that earns global design press and organic discovery without paid hype.',
    consumerProblemOrOpportunity:
      'Dense commercial districts lack non-transactional acoustic and sensory sanctuaries for urban recovery.',
    targetAudience: SAMPLE_BUSINESS_BRIEF.targetAudience,
    primaryBrandContribution:
      'Olfactory spatial diffusion architecture, curated literary collections, and trained architectural hosts.',
    partnerBrandContribution:
      'Modular acoustic furniture systems, Vitra Design Museum archival curation, and circular disassembly engineering.',
    techniqueUsed: 'assumption-reversal',
    generationCondition: 'adaptive-combined',
    contributingTechniques: ['assumption-reversal'],
    techniqueAttributionStatus: 'verified',
    creativeMechanismTag: 'Circular Demountable Civic Sanctuary',
    techniqueInfluenceDetail:
      'Reversed the assumption that brand pop-ups must be wasteful short-term retail stalls by engineering a zero-waste civic pavilion that permanently reconfigures into store fixtures.',
    partnerReplacementCheck: {
      primaryDistinctiveValue: 'Olfactory spatial design credibility and literary cultural programming.',
      partnerDistinctiveValue: 'Iconic architectural furniture engineering, museum archive authority, and European design network.',
      combinedEnablement: 'A museum-grade modular sanctuary uniting spatial acoustics, seating craft, and botanical scent.',
      substitutabilityAssessment:
        'Commercial exhibition contractors could build booths, but Vitra brings enduring architectural credibility and modular reuse value.',
      isPrimarilyDistributionArrangement: false,
      assessmentSummary:
        'High cultural authority and originality, balanced against substantial spatial fabrication budgets and municipal permitting timelines.',
    },
    briefAlignmentCheck: {
      aligned: false,
      conflicts: [
        {
          constraint: 'Budget Envelope ($450k - $1.2M)',
          tension:
            'Multi-city architectural pavilion fabrication and transport could exceed $1.2M unless scoped to a single flagship courtyard pilot first.',
          approvalRequired: true,
        },
      ],
    },
    creativeConnectionExplanation:
      'Extends both houses’ shared obsession with enduring architecture, material honesty, and civic cultural spaces.',
    potentialStrategicValue:
      'Generates enduring architecture press, museum-grade documentation, and reusable interior furniture assets.',
    preliminaryRisksAndAssumptions: [
      'Public-space permitting and shipping costs across three continents.',
      'Direct commercial conversion from free civic sanctuaries requires careful refill-bar adjacency.',
    ],
    comparableExistingCollaborations: ['Aesop architectural flagship collaborations', 'Vitra Campus architectural pavilions'],
    originalityAssessment: {
      closestComparable: 'Brand architectural pavilions at Salone del Mobile and design weeks',
      similarities: 'Temporary design installations pairing furniture and lifestyle houses.',
      meaningfulDifferences: 'Engineered from inception for zero-waste disassembly into permanent flagship library furniture across pilot cities.',
      remainingUncertainty: 'Saved demonstration snapshot has not queried live web archives for prior Vitra skincare collaborations.',
      searchStatus: 'search-unavailable',
    },
    sources: [],
    versionNumber: 1,
    createdAt: DEMO_TIMESTAMP,
  },
];

function buildDemoEvaluation(concept: CollaborationConcept): ConceptEvaluation {
  const specs: Array<{
    criterionId: CriterionAssessment['criterionId'];
    criterionLabel: string;
    subs: Array<{
      id: string;
      label: string;
      rating: 0 | 1 | 2 | 3 | 4 | null;
      explanation: string;
      supportingEvidence: string;
      contradictoryEvidence: string;
      assumptions: string[];
      weakEvidenceCapped?: boolean;
      overallStrength?: 'Moderate' | 'Weak' | 'Insufficient';
    }>;
  }> = [
    {
      criterionId: 'brandCompatibility',
      criterionLabel: 'Brand Compatibility',
      subs: [
        {
          id: 'identityAlignment',
          label: 'Brand identity and positioning alignment',
          rating: 4,
          overallStrength: 'Moderate',
          explanation:
            'Both brands reject overt logo display in favor of architectural restraint and tactile craftsmanship.',
          supportingEvidence:
            'Saved demo brief highlights zero-logo apothecary restraint paired with B&O anodized aluminum design.',
          contradictoryEvidence:
            'B&O operates consumer-electronics price tiers that occasionally use seasonal promotions.',
          assumptions: ['Shared creative governance keeps seasonal discounting off co-branded editions.'],
        },
        {
          id: 'capabilityComplementarity',
          label: 'Complementarity of organizational capabilities',
          rating: 3,
          overallStrength: 'Moderate',
          explanation:
            'Distinct bilateral capabilities: botanical formulation + store hospitality paired with precision acoustics.',
          supportingEvidence: 'Each partner delivers core mechanics the other lacks internally.',
          contradictoryEvidence: 'Joint firmware/diffuser servicing workflows are unverified.',
          assumptions: ['Existing B&O speaker chassis can accommodate non-electronic ceramic scent vessel cleanly.'],
        },
        {
          id: 'audienceCompatibility',
          label: 'Target audience compatibility',
          rating: 3,
          overallStrength: 'Moderate',
          explanation:
            'Strong psychographic overlap among design-literate urban professionals aged 26-45.',
          supportingEvidence: 'Saved brief and category profiles align on tactile luxury buyers.',
          contradictoryEvidence: 'Audio hardware shoppers skew slightly higher tech-spec focus than skincare buyers.',
          assumptions: ['Cross-store listening lounges convert acoustic visitors to scent rituals.'],
        },
      ],
    },
    {
      criterionId: 'originality',
      criterionLabel: 'Originality',
      subs: [
        {
          id: 'differentiation',
          label: 'Differentiation from existing collaborations',
          rating: 2,
          overallStrength: 'Weak',
          weakEvidenceCapped: true,
          explanation:
            'Conceptually moves beyond luggage drops (such as Aesop × Rimowa) into multi-sensory spatial rituals, but rating is capped at 2 because live web precedent verification has not been executed in offline demo mode.',
          supportingEvidence: 'Combines flagship listening spaces with portable dual-sensory hardware.',
          contradictoryEvidence: 'Scent-and-sound pop-ups exist broadly in hospitality.',
          assumptions: ['Co-authored acoustic compositions remain exclusive to the partnership.'],
        },
        {
          id: 'combinationNovelty',
          label: 'Novelty of the creative combination',
          rating: 2,
          overallStrength: 'Weak',
          weakEvidenceCapped: true,
          explanation:
            'Unites luxury consumer acoustics with botanical apothecary care in a coherent travel object; capped at 2 pending live precedent retrieval.',
          supportingEvidence: 'Non-obvious bridge anchored in sensory decompression.',
          contradictoryEvidence: 'Portable travel speakers remain a familiar hardware category.',
          assumptions: ['Integration avoids feeling like a speaker bundled with hand balm.'],
        },
        {
          id: 'creativeValue',
          label: 'Meaningful creative value',
          rating: 3,
          overallStrength: 'Moderate',
          explanation:
            'Generates tangible sensory decompression utility across transit and home environments.',
          supportingEvidence: 'Tactile ceramic diffuser + spatial audio lounge architecture supported by user brief note.',
          contradictoryEvidence: 'Long-term repeat engagement depends on refill convenience.',
          assumptions: ['Refill pods fit standard travel baggage norms cleanly.'],
        },
      ],
    },
    {
      criterionId: 'consumerAppeal',
      criterionLabel: 'Consumer Appeal',
      subs: [
        {
          id: 'consumerNeedEvidence',
          label: 'Evidence of relevant consumer needs',
          rating: 2,
          overallStrength: 'Weak',
          explanation:
            'Supported by macro digital-fatigue and sensory wellness interest, though willingness to pay for combined hardware+scent lacks live primary validation.',
          supportingEvidence: 'Saved demonstration insight notes flagship interest in calm tactile rituals.',
          contradictoryEvidence: 'Combined audio + skincare pricing elasticity is untested.',
          assumptions: ['Target travelers value combined sensory objects above standalone purchases.'],
        },
        {
          id: 'targetRelevance',
          label: 'Relevance to the target audience',
          rating: 3,
          overallStrength: 'Moderate',
          explanation:
            'Directly serves mobile design-literate travelers aged 26-45 in key flagship cities.',
          supportingEvidence: 'Matches Tokyo, London, and New York urban commuter contexts specified in brief.',
          contradictoryEvidence: 'Weight/size of portable hardware must remain travel-friendly.',
          assumptions: ['Under-600g travel footprint preserves daily commuter portability.'],
        },
        {
          id: 'customerValue',
          label: 'Proposed customer value',
          rating: 3,
          overallStrength: 'Moderate',
          explanation:
            'Clear restorative benefit pairing tactile botanical scent with acoustic calm.',
          supportingEvidence: 'Dual-modality experience unattainable by either brand independently.',
          contradictoryEvidence: 'Customers who already own headphones may hesitate on a new speaker.',
          assumptions: ['Scent vessel can be sold standalone or as part of a curated kit.'],
        },
      ],
    },
    {
      criterionId: 'feasibility',
      criterionLabel: 'Feasibility',
      subs: [
        {
          id: 'capabilityAccess',
          label: 'Existing or obtainable organizational capabilities',
          rating: 3,
          overallStrength: 'Moderate',
          explanation:
            'Feasible if scoped to an existing B&O speaker finish plus external ceramic vessel fabrication.',
          supportingEvidence: 'Avoids bespoke PCB engineering by leveraging current B&O hardware.',
          contradictoryEvidence: 'New electronic integration would extend timelines beyond 12 months.',
          assumptions: ['B&O agrees to co-branded color/material finish and sleeve packaging.'],
        },
        {
          id: 'resourceRequirements',
          label: 'Resource and budget requirements',
          rating: 2,
          overallStrength: 'Weak',
          explanation:
            'Fits the $450k to $1.2M pilot envelope only if hardware tooling is avoided and lounges reuse existing flagship rooms.',
          supportingEvidence: 'Co-funded launch across 3 flagship cities controls spatial capex.',
          contradictoryEvidence: 'Minimum production order quantities (MOQs) for anodized aluminum could strain pilot budget.',
          assumptions: ['B&O absorbs base chassis inventory risk via limited batch allocation.'],
        },
        {
          id: 'implementationBarriers',
          label: 'Implementation barriers',
          rating: 2,
          overallStrength: 'Weak',
          explanation:
            'Dual-brand warranty governance, electronics import certification, and 6-9 month timeline pose moderate execution hurdles.',
          supportingEvidence: 'Phased flagship rollout mitigates global logistics friction.',
          contradictoryEvidence: 'Cross-border lithium battery & liquid transport rules complicate travel kits.',
          assumptions: ['Scent refills ship locally per region to avoid hazmat air-freight limits.'],
        },
      ],
    },
    {
      criterionId: 'commercialPotential',
      criterionLabel: 'Commercial Potential',
      subs: [
        {
          id: 'revenueOpportunities',
          label: 'Plausible revenue opportunities',
          rating: 2,
          overallStrength: 'Weak',
          explanation:
            'Plausible halo revenue from limited-edition bundles and follow-on botanical refill sales, though standalone profit scale is unproven.',
          supportingEvidence: 'Premium pricing potential across both houses’ flagship retail.',
          contradictoryEvidence: 'Hardware-skincare bundles face asymmetric retail gross margin expectations.',
          assumptions: ['Refill ecosystem drives recurring visits after initial edition sell-through.'],
        },
        {
          id: 'mutualStrategicBenefit',
          label: 'Strategic benefits to both partners',
          rating: 3,
          overallStrength: 'Moderate',
          explanation:
            'Aesop gains precision lifestyle adjacency; B&O gains daily hospitality-ritual relevance and botanical retail footfall.',
          supportingEvidence: 'Balanced cultural and audience-bridging rationale.',
          contradictoryEvidence: 'Actual partner commercial priorities require direct confirmation.',
          assumptions: ['B&O prioritizes urban design lifestyle positioning in target markets.'],
        },
        {
          id: 'commercialViability',
          label: 'Cost and commercial viability considerations',
          rating: null,
          overallStrength: 'Insufficient',
          explanation:
            'Marked N/A in Saved Demo Mode because verified BOM cost, wholesale margin split, and MOQ figures are unavailable without partner commercial terms.',
          supportingEvidence: 'Withheld responsibly rather than fabricating unit-economics figures.',
          contradictoryEvidence: 'Electronics gross margins are typically lower than prestige skincare margins.',
          assumptions: [
            'Exact landed unit cost and wholesale margin split between Aesop and B&O.',
            'Minimum hardware batch volume required to amortize custom packaging.',
          ],
        },
      ],
    },
    {
      criterionId: 'geoPotential',
      criterionLabel: 'GEO Potential',
      subs: [
        {
          id: 'discoveryQueryRelevance',
          label: 'Relevance to plausible consumer discovery queries',
          rating: 2,
          overallStrength: 'Weak',
          weakEvidenceCapped: true,
          explanation:
            'Aligns plausibly with conversational discovery queries on restorative travel rituals and architectural gifting; capped at 2 because live search-engine query evidence is absent in demo mode (hypothetical; requires post-launch testing).',
          supportingEvidence: 'High-intent attribute overlap (travel + sound + botanical ritual).',
          contradictoryEvidence: 'Unproven query volume without live search-engine auditing.',
          assumptions: ['Consumers search across sensory wellness and industrial design categories.'],
        },
        {
          id: 'newBrandAssociations',
          label: 'Potential to establish meaningful new brand associations',
          rating: 3,
          overallStrength: 'Moderate',
          explanation:
            'Hypothetically bridges Aesop into spatial acoustics and tactile travel hardware without aesthetic dilution.',
          supportingEvidence: 'Strong entity coherence between two design-led brands defined in brief.',
          contradictoryEvidence: 'Ephemeral pop-up coverage would fade if technical specs lack enduring pages.',
          assumptions: ['Joint editorial documentation remains permanently indexed post-campaign.'],
        },
        {
          id: 'discoverableInformationAssets',
          label: 'Potential to create credible, distinctive, discoverable information',
          rating: 3,
          overallStrength: 'Moderate',
          explanation:
            'Can anchor durable material specifications, soundscape composer notes, and independent design press reviews (hypothetical GEO asset opportunity).',
          supportingEvidence: 'Material craft + acoustic curation offers concrete citation hooks.',
          contradictoryEvidence: 'Requires structured non-promotional technical documentation.',
          assumptions: ['Co-published design specification dossier is hosted with open schema.'],
        },
      ],
    },
  ];

  const criteria: CriterionAssessment[] = specs.map((crit) => {
    const def = EVALUATION_RUBRIC.find((d) => d.id === crit.criterionId)!;
    return {
      criterionId: crit.criterionId,
      criterionLabel: crit.criterionLabel,
      subcriteria: crit.subs.map((s) => {
        const subDef = def.subcriteria.find((sd) => sd.id === s.id)!;
        const anchorKey = s.rating === null ? 'NA' : (String(s.rating) as '0' | '1' | '2' | '3' | '4');
        const strength = s.overallStrength || (s.rating === null ? 'Insufficient' : 'Weak');
        const capDisclosure = s.weakEvidenceCapped
          ? ' Rating capped at 2 because supporting evidence was assessed as weak, uncorroborated, or assumed.'
          : '';
        return {
          subcriterionId: s.id,
          subcriterionLabel: s.label,
          rating: s.rating,
          selectedAnchorText: subDef.anchors[anchorKey],
          explanation: s.explanation,
          supportingEvidence: s.supportingEvidence,
          evidenceClassification:
            s.rating === null ? 'Unknown' : strength === 'Moderate' ? 'Inferred' : 'Assumed',
          evidenceQuality: {
            sourceAuthority: strength === 'Moderate' ? 'Moderate' : 'Insufficient',
            relevance: strength === 'Moderate' ? 'Strong' : 'Moderate',
            independenceAndBias: 'Insufficient',
            recency: 'Insufficient',
            corroboration: strength === 'Moderate' ? 'Weak' : 'Insufficient',
            directness: strength === 'Moderate' ? 'Moderate' : 'Weak',
            overallStrength: strength,
            highScoreCappedByEvidence: Boolean(s.weakEvidenceCapped),
            summary: s.weakEvidenceCapped
              ? 'High score capped at 2 because offline classroom demo mode lacks live external corroboration for this claim.'
              : 'Saved classroom demonstration item grounded in illustrative brief specifications and internal notes (no live web citations).',
          },
          sourceIds: [],
          contradictoryEvidence: s.contradictoryEvidence,
          materialAssumptions: s.assumptions,
          uncertaintyAndLimitations:
            `Saved Demonstration Mode: illustrative analysis based on brief and internal assumptions; not backed by live web retrieval.${capDisclosure}`,
          improvementActions: [
            'Run Live Grounded Evaluation to retrieve current external web citations.',
            'Attach partner unit economics or BOM assumptions to resolve Commercial Viability N/A.',
          ],
        };
      }),
    };
  });

  return {
    conceptId: concept.id,
    primaryBrand: concept.primaryBrand || SAMPLE_BUSINESS_BRIEF.primaryBrand,
    partnerBrand: concept.partnerBrand,
    sessionId: DEMO_SESSION_ID,
    briefId: DEMO_BRIEF_ID,
    versionNumber: concept.versionNumber,
    evaluatedAt: DEMO_TIMESTAMP,
    modelUsed: 'Saved Classroom Demonstration Snapshot (Not Live Search)',
    rubricVersion: 'v1.0.0',
    criteria,
    confidence: {
      level: 'Low',
      explanation:
        'Saved Demonstration Data uses local brief assumptions with zero live Google Search citations and intentionally leaves unverified commercial viability rated N/A (17/18 subcriteria assessed).',
      evidenceQualityNotes:
        '0 live web sources · 1 illustrative user note attached · 3 subcriterion score(s) capped at 2 due to weak or uncorroborated evidence.',
    },
    strategicStrengths: [
      'Exceptional aesthetic and zero-logo restraint alignment between Aesop and Bang & Olufsen.',
      'Adapting an existing B&O acoustic hardware SKU keeps pilot capital exposure bounded.',
      'Strong multi-sensory differentiation beyond typical luggage or apparel drops.',
    ],
    strategicStrengthFindings: [
      {
        text: 'Exceptional aesthetic and zero-logo restraint alignment between Aesop and Bang & Olufsen.',
        criterionIds: ['brandCompatibility'],
        subcriterionIds: ['identityAlignment'],
      },
      {
        text: 'Adapting an existing B&O acoustic hardware SKU keeps pilot capital exposure bounded.',
        criterionIds: ['feasibility'],
        subcriterionIds: ['capabilityAccess', 'resourceRequirements'],
      },
      {
        text: 'Strong multi-sensory differentiation beyond typical luggage or apparel drops.',
        criterionIds: ['originality'],
        subcriterionIds: ['differentiation', 'creativeValue'],
      },
    ],
    strategicWeaknesses: [
      'Commercial Viability remains N/A without verified hardware BOM costs and wholesale margin split.',
      'Hardware certification and cross-border battery/liquid freight add operational friction within 6-9 months.',
      'Combined hardware-plus-scent consumer demand and pricing elasticity remain unvalidated.',
    ],
    strategicWeaknessFindings: [
      {
        text: 'Commercial Viability remains N/A without verified hardware BOM costs and wholesale margin split.',
        criterionIds: ['commercialPotential'],
        subcriterionIds: ['commercialViability'],
      },
      {
        text: 'Hardware certification and cross-border battery/liquid freight add operational friction within 6-9 months.',
        criterionIds: ['feasibility'],
        subcriterionIds: ['implementationBarriers'],
      },
      {
        text: 'Combined hardware-plus-scent consumer demand and pricing elasticity remain unvalidated.',
        criterionIds: ['consumerAppeal', 'commercialPotential'],
        subcriterionIds: ['consumerNeedEvidence', 'revenueOpportunities'],
      },
    ],
    recommendedValidationSteps: [
      'Validate existing B&O chassis availability and MOQ thresholds with partner engineering leads.',
      'Run 15-person traveler concept preference interviews comparing standalone vs. bundled hardware pricing.',
      'Test local refill fulfillment logistics separately from audio hardware shipping.',
    ],
    recommendedActionFindings: [
      {
        text: 'Validate existing B&O chassis availability and MOQ thresholds with partner engineering leads.',
        criterionIds: ['feasibility', 'commercialPotential'],
        subcriterionIds: ['resourceRequirements', 'commercialViability'],
      },
      {
        text: 'Run 15-person traveler concept preference interviews comparing standalone vs. bundled hardware pricing.',
        criterionIds: ['consumerAppeal'],
        subcriterionIds: ['consumerNeedEvidence', 'customerValue'],
      },
      {
        text: 'Test local refill fulfillment logistics separately from audio hardware shipping.',
        criterionIds: ['feasibility'],
        subcriterionIds: ['implementationBarriers'],
      },
    ],
    conditionalFeasibility: {
      majorCostCategories: [
        'Finished anodized hardware unit procurement & custom ceramic vessel fabrication',
        'Co-branded FSC archival packaging and botanical refill vials',
        'Flagship spatial acoustic corner installation across 3 pilot cities (Tokyo, London, NYC)',
      ],
      resourceAndCapabilityNeeds: [
        'Adapt existing B&O portable speaker SKU rather than tooling custom PCBs',
        'External industrial ceramicist for botanical diffuser insert',
        'Joint retail staff training on sensory consultation',
      ],
      largestUncertainties: [
        'Partner hardware wholesale transfer pricing and minimum order quantities (MOQs)',
        'Consumer willingness to pay for bundled hardware + apothecary refills at ~$420 to $550',
      ],
      implementationBarriers: [
        'Cross-border lithium-ion battery + alcohol-based botanical liquid compliance',
        '6-9 month timeline compression if any custom electronics certification is triggered',
      ],
      partnerAssumptions: [
        'Bang & Olufsen is open to non-discounting apothecary flagship co-placement and shared launch underwriting.',
      ],
      verifiedVsProposedCapabilities:
        'Verified in brief: Aesop’s botanical retail craft & prior luxury hardware collaboration precedent (Rimowa). Proposed/Unverified: B&O co-engineering schedule, transfer margins, and store lounge capacity.',
      budgetFitNote:
        'Budget fit cannot be confirmed unconditionally without BOM and MOQ quotes; fits $450k to $1.2M pilot envelope ONLY if reusing an existing hardware SKU and existing retail footprints.',
    },
    strategicValidationPlan: {
      materialAssumptions: [
        'Urban travelers will pay a meaningful bundle premium rather than buying Aesop mist and a speaker separately.',
        'An existing B&O portable unit can be customized in finish/packaging within 6-9 months without triggering new FCC/CE electronics recertification.',
        'Acoustic listening corners in flagship stores drive measurable post-experience product trial without disrupting quiet store flow.',
      ],
      lowCostValidationTests: [
        {
          assumption: 'Consumers perceive cohesive value in bundled sound + scent hardware',
          testMethod: 'Structured 15-customer concept preference & price-sensitivity interviews in flagship waiting areas',
          expectedSignal: 'Preferred bundle price point and clear understanding of why both brands co-author the ritual',
        },
        {
          assumption: 'Pilot timeline fits 6-9 months without hardware recertification',
          testMethod: '2-week technical scoping review & supplier quote check using current B&O Beosound SKU specs',
          expectedSignal: 'Written confirmation of cosmetic-only finish MOQ and lead time under 16 weeks',
        },
        {
          assumption: 'Listening lounges increase flagship dwell and trial meaningfully',
          testMethod: '2-week unbranded single-store concierge pilot with acoustic corner + ceramic mist diffuser',
          expectedSignal: 'Qualitative dwell feedback and controlled bottle-refill interest separated from purchase conversion',
        },
      ],
      successThresholdNote:
        'Illustrative validation targets below are strategist recommendations for pilot design (not empirically calibrated industry standards).',
    },
    businessOutcomeFramework: {
      awarenessMetrics: ['Earned design & architecture press features', 'Non-paid organic search mentions'],
      participationMetrics: ['Flagship listening-corner session bookings', 'Walk-in soundscape lounge check-ins'],
      productTrialMetrics: ['In-store botanical mist & balm consultations (never counted as purchases)'],
      engagementMetrics: ['QR/editorial guide reads & listening-lounge dwell duration (engagement only, not conversion)'],
      storeVisitMetrics: ['Incremental qualified traffic at the 3 pilot flagships during activation weeks'],
      purchaseConversionMetrics: ['Direct bundle unit sell-through & standalone mist/diffuser checkouts'],
      repeatPurchaseMetrics: ['90-day and 180-day botanical scent refill repurchases per buyer cohort'],
      funnelDisciplineNote:
        'Strict funnel discipline: QR scans, editorial reads, consultations, store visits, and sampling trials measure upper/mid-funnel engagement or trial, and should never be misclassified as purchases.',
    },
    sources: [],
    userEvidenceUsed: concept.userEvidence,
    researchLimitedDisclosure:
      'Saved Demonstration Mode: This evaluation is an illustrative offline classroom example using saved brief assumptions (17/18 subcriteria assessed; Commercial Viability kept N/A). Run Live Evaluation for real Google Search grounding.',
    needsReassessment: false,
  };
}

function buildDemoPrototype(concept: CollaborationConcept): ConceptPrototype {
  return {
    conceptId: concept.id,
    versionNumber: concept.versionNumber,
    generatedAt: DEMO_TIMESTAMP,
    modelUsed: 'Saved Classroom Demonstration Snapshot',
    conceptName: concept.conceptName,
    valueProposition:
      'A quiet acoustic-and-olfactory decompression ritual pairing precision anodized aluminum sound with bespoke botanical mist diffusion.',
    targetPersona: {
      name: 'The Restorative Design Traveler',
      profile: 'Urban creative directors, architects, and consultants (26-45) traveling between dense cities who reject loud branded merchandise.',
      coreMotivations: ['Tactile quietude', 'Enduring industrial objects', 'Low-waste refill rituals'],
      painPoints: ['Hotel & airport sensory fatigue', 'Disposable hotel amenities', 'Tech hardware that feels clinical'],
    },
    consumerProblemAddressed: concept.consumerProblemOrOpportunity,
    offeringDescription: concept.description,
    coreFeatures: [
      {
        title: 'Acoustic-Olfactory Cradle',
        mechanism: 'Machined ceramic scent vessel nests cleanly beside an anodized B&O portable speaker without electronics modification.',
        benefit: 'Maintains under-9-month timeline and avoids new electrical certification.',
      },
      {
        title: 'Flagship Listening Alcoves',
        mechanism: 'Six-seat sound-damped listening corner inside existing Aesop & B&O flagships.',
        benefit: 'Converts footfall into memorable multi-sensory trial without pop-up real-estate leases.',
      },
      {
        title: 'Closed-Loop Amber Refills',
        mechanism: 'Locally bottled regional essential-oil refills eligible for in-store glass exchange.',
        benefit: 'Builds recurring flagship visits while preventing lithium-plus-liquid air freight.',
      },
    ],
    customerJourney: [
      {
        stageNumber: 1,
        stageName: 'Discovery',
        consumerAction: 'Encounters architectural display or long-form design essay',
        frontstageTouchpoint: 'Editorial city soundscape dossier & calm window vitrine',
        backstagePartnerOperations: 'Synchronized editorial publishing & press embargo',
        valueDelivered: 'Intrigue grounded in craft rather than hype',
      },
      {
        stageNumber: 2,
        stageName: 'Listening Trial',
        consumerAction: 'Books or steps into 12-minute flagship acoustic session',
        frontstageTouchpoint: 'Warm sink consultation + acoustic listening alcove',
        backstagePartnerOperations: 'B&O acoustic calibration & trained store hosts',
        valueDelivered: 'Immediate sensory decompression & product proof',
      },
      {
        stageNumber: 3,
        stageName: 'Acquisition',
        consumerAction: 'Selects numbered kit or standalone diffuser stone',
        frontstageTouchpoint: 'Archival linen-bound box & serial registration',
        backstagePartnerOperations: 'Shared inventory allocation & split-margin SKU POS',
        valueDelivered: 'Frictionless dual-brand warranty & setup',
      },
      {
        stageNumber: 4,
        stageName: 'Daily Ritual',
        consumerAction: 'Uses portable soundscape & calm mist during travel or evening',
        frontstageTouchpoint: 'Tactile hardware controls & curated ambient audio stream',
        backstagePartnerOperations: 'Seasonal audio curation & hardware support SLA',
        valueDelivered: 'Consistent restorative habit across home and transit',
      },
      {
        stageNumber: 5,
        stageName: 'Refill & Return',
        consumerAction: 'Returns empty amber dropper for discounted botanical refill',
        frontstageTouchpoint: 'Refill bar in Tokyo, London, and NYC stores',
        backstagePartnerOperations: 'Regional formulation replenishment & retention CRM',
        valueDelivered: 'Long-term repeat relationship independent of hardware cycle',
      },
    ],
    stepByStepInteraction: [
      'Traveler reads neighborhood sound-and-scent monograph online or passes store window.',
      'Experiences 12-minute sink & listening sanctuary session in flagship.',
      'Acquires numbered kit with regionally shipped botanical refill.',
      'Revisits flagship quarterly for closed-loop scent refills.',
    ],
    partnerRoles: {
      primaryBrandContributions: [
        'Botanical formulation, amber glass vessel & refill supply chain',
        'Flagship sink hospitality & restrained editorial voice',
      ],
      primaryBrandBenefits: [
        'Credible entry into tactile travel hardware & home acoustics',
        'Recurring store visits tied to botanical refills',
      ],
      partnerBrandContributions: [
        'Existing anodized aluminum speaker SKU & acoustic spatial tuning',
        'B&O flagship co-placement & hardware warranty fulfillment',
      ],
      partnerBrandBenefits: [
        'Softer sensory hospitality positioning & cross-category gifting demand',
      ],
    },
    resourceAndPartnershipRequirements: [
      'SKU cosmetic adaptation agreement (under 16-week production lead)',
      'Joint flagship merchandising guidelines & staff training deck',
      'Separate regional shipping for liquid refills vs. lithium audio units',
    ],
    brandPositioningImplications:
      'Elevates Aesop from topical skincare into holistic environmental architecture without sacrificing zero-logo discipline.',
    commercialConsiderations:
      'Recommended pilot caps hardware exposure at 1,500 numbered units across 3 cities while validating margin parity on refills.',
    implementationRoadmap: [
      {
        phase: 'Phase 1: Validation & BOM Lock',
        timeframe: 'Months 1-2',
        milestones: ['Verify B&O chassis MOQ', 'Run 15-traveler preference interviews'],
      },
      {
        phase: 'Phase 2: Acoustic & Botanical Calibration',
        timeframe: 'Months 3-5',
        milestones: ['Produce ceramic diffuser inserts', 'Record exclusive flagship soundscapes'],
      },
      {
        phase: 'Phase 3: 3-City Flagship Pilot',
        timeframe: 'Months 6-9',
        milestones: ['Open Tokyo, London, NYC alcoves', 'Track funnel metrics without conflating trial with sales'],
      },
    ],
    risksAndAssumptions: concept.preliminaryRisksAndAssumptions,
    recommendedValidationMethods: [
      'Confirm hardware BOM & MOQs before signing retail commitments',
      'Test standalone vs. bundle price elasticity with existing flagship members',
    ],
    geoOpportunities: {
      disclaimer:
        'Hypothetical GEO considerations for future testing; not measured AI engine visibility.',
      consumerDiscoveryQueries: [
        'minimalist travel scent and portable speaker gift for design lovers',
        'quiet sensory flagship experiences in Tokyo and London',
      ],
      potentialNewBrandAssociations: ['Tactile travel acoustics', 'Architectural home ritual'],
      credibleContentAssets: [
        'Co-authored acoustic materiality & botanical formulation technical monograph',
      ],
      thirdPartyAuthorityOpportunities: [
        'Independent industrial design and architecture press reviews',
      ],
      proposedTestingMethods: ['Post-pilot multi-engine citation tracking on non-branded ritual queries'],
    },
  };
}

export function createSavedDemoSession(): SessionState {
  const demoBrief = { ...SAMPLE_BUSINESS_BRIEF };
  const stampDemo = (c: CollaborationConcept) =>
    stampConceptContext(c, {
      brief: demoBrief,
      sessionId: DEMO_SESSION_ID,
      briefId: DEMO_BRIEF_ID,
      forceOverwrite: true,
    });

  const featuredV1 = stampDemo(DEMO_CONCEPTS[0]);
  const featuredV2: CollaborationConcept = stampDemo({
    ...featuredV1,
    versionNumber: 2,
    description:
      'A co-designed anodized aluminum listening-and-scent ritual adapting an existing Bang & Olufsen portable speaker SKU paired with a separate machined ceramic botanical diffuser stone and flagship listening alcoves in Tokyo, London, and New York.',
    briefAlignmentCheck: { aligned: true, conflicts: [] },
    preliminaryRisksAndAssumptions: [
      'Partner wholesale margin split and minimum finish batch MOQs remain unverified.',
      'Separate regional botanical liquid shipping required alongside audio hardware distribution.',
    ],
  });

  const evalV1Base = buildDemoEvaluation(featuredV1);
  // Illustrative v1 snapshot before feasibility scoping refinement (resourceRequirements 1 -> 2, implementationBarriers 1 -> 2)
  const evalV1: ConceptEvaluation = {
    ...evalV1Base,
    versionNumber: 1,
    evaluatedAt: DEMO_TIMESTAMP_V1,
    criteria: evalV1Base.criteria.map((crit) =>
      crit.criterionId === 'feasibility'
        ? {
            ...crit,
            subcriteria: crit.subcriteria.map((sub) =>
              sub.subcriterionId === 'resourceRequirements' ||
              sub.subcriterionId === 'implementationBarriers'
                ? {
                    ...sub,
                    rating: 1 as const,
                    explanation:
                      'Initial v1 draft proposed net-new electronics integration, creating significant 12-18 month tooling and certification barriers.',
                  }
                : sub
            ),
          }
        : crit
    ),
  };

  const evalV2 = buildDemoEvaluation(featuredV2);
  const prototype: ConceptPrototype = {
    ...buildDemoPrototype(featuredV2),
    primaryBrand: SAMPLE_BUSINESS_BRIEF.primaryBrand,
    partnerBrand: featuredV2.partnerBrand,
    sessionId: DEMO_SESSION_ID,
    briefId: DEMO_BRIEF_ID,
  };
  const demoScore = calculateEvaluationScores(evalV2.criteria, DEFAULT_CRITERION_WEIGHTS);
  const provText =
    demoScore.provisionalWeightedIndex !== null
      ? demoScore.provisionalWeightedIndex.toFixed(1)
      : 'Incomplete';

  const conceptsPortfolio: CollaborationConcept[] = [
    featuredV2,
    ...DEMO_CONCEPTS.slice(1).map(stampDemo),
  ];

  const evalHistoryV1 = createEvaluationHistoryEntry({
    conceptId: featuredV2.id,
    evaluation: evalV1,
    weights: DEFAULT_CRITERION_WEIGHTS,
    changeContext: 'initial',
    changeNote: 'Illustrative offline demonstration baseline prior to hardware-scope refinement (v1).',
  });
  const evalHistoryV2 = createEvaluationHistoryEntry({
    conceptId: featuredV2.id,
    evaluation: evalV2,
    weights: DEFAULT_CRITERION_WEIGHTS,
    changeContext: 'concept-refinement',
    changeNote: 'Illustrative offline demonstration snapshot after Optimize refinement decoupling ceramic diffuser from existing B&O speaker chassis (v2).',
  });

  return {
    schemaVersion: '2.1.0',
    sessionId: DEMO_SESSION_ID,
    briefId: DEMO_BRIEF_ID,
    committedPrimaryBrand: SAMPLE_BUSINESS_BRIEF.primaryBrand,
    lastUpdated: new Date().toISOString(),
    activeModule: 'collaboration-engine',
    brief: demoBrief,
    discoveryQuestions: [
      {
        id: 'demo-q-1',
        question: 'Can pilot hardware rely on cosmetic adaptations of an existing partner SKU to stay inside 6-9 months?',
        rationale: 'Custom electronic hardware tooling typically exceeds a 9-month pilot timeline.',
        targetField: 'timeRequirements',
        answer: 'Yes: cosmetic finish and modular vessel attachments only; avoid net-new PCBs.',
        markedUnknown: false,
      },
      {
        id: 'demo-q-2',
        question: 'What minimum flagship retail margin or cost split must the partner structure satisfy?',
        rationale: 'Hardware and skincare carry materially different wholesale margin structures.',
        targetField: 'budgetRange',
        answer: '',
        markedUnknown: true,
      },
    ],
    brandProfile: DEMO_BRAND_PROFILE,
    selectedTechniques: ['adaptive-combined'],
    techniqueRationale:
      'Saved Demonstration Portfolio illustrates a complete 6-concept balance (2 Safe, 2 Balanced, 2 Bold) applying Forced Association, Conceptual Blending, Analogical Thinking, and Assumption Reversal.',
    suggestedPartner: '',
    concepts: conceptsPortfolio,
    evaluations: {
      [featuredV2.id]: evalV2,
    },
    evaluationHistory: {
      [featuredV2.id]: [evalHistoryV1, evalHistoryV2],
    },
    criterionWeights: { ...DEFAULT_CRITERION_WEIGHTS },
    versionHistory: {
      [featuredV2.id]: [
        {
          versionNumber: 1,
          timestamp: DEMO_TIMESTAMP_V1,
          actor: 'ai',
          editType: 'initial',
          concept: featuredV1,
          evaluation: evalV1,
        },
        {
          versionNumber: 2,
          timestamp: DEMO_TIMESTAMP,
          actor: 'ai',
          editType: 'ai-refinement',
          refinementMethod: 'guided',
          refinementScope: 'optimize',
          feedbackApplied:
            'Decouple botanical ceramic diffuser from speaker electronics and adapt an existing B&O SKU to fit the 6-9 month timeline.',
          changeSummary:
            'Scoped hardware to a cosmetic anodized finish on an existing B&O speaker paired with a separate machined ceramic scent stone.',
          whyChanged:
            'Resolved the 6-9 month timeline and electronics recertification bottleneck identified in v1 evaluation.',
          strategicTradeOffs: [
            'Lower bespoke mechanical integration in exchange for avoiding 12-18 month FCC/CE recertification.',
            'Requires regional liquid refill distribution separate from lithium battery hardware.',
          ],
          evidenceVsConceptChanges:
            'Concept specification changed (hardware decoupling); Commercial Viability remains N/A pending live BOM quotes.',
          concept: featuredV2,
          evaluation: evalV2,
        },
      ],
    },
    activeConceptId: featuredV2.id,
    prototypes: {
      [featuredV2.id]: prototype,
    },
    experimentRuns: [],
    reportSummary:
      `SAVED DEMONSTRATION SUMMARY (NOT LIVE RESEARCH): Across the illustrative 6-concept Aesop portfolio (2 Safe, 2 Balanced, 2 Bold), the refined v2 "Atelier Acoustic Sanctuary" (Aesop × Bang & Olufsen) demonstrates strong positioning fit and multi-sensory differentiation, yielding a Provisional Weighted Index of ${provText} / 100 across ${demoScore.ratedSubcriteriaCount}/${demoScore.totalSubcriteriaCount} subcriteria (Commercial Viability deliberately left N/A pending BOM and wholesale margin terms). Proceed only by adapting an existing B&O hardware SKU within 6-9 months, and complete low-cost traveler pricing interviews before capital commitment.`,
    isDemoSession: true,
    demoLabel: 'Aesop Saved Classroom Demonstration (Illustrative Offline Walkthrough)',
    demoGeneratedAt: DEMO_TIMESTAMP,
  };
}

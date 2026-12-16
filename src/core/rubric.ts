import type {
  CollaborationConcept,
  CreativityTechniqueId,
  CriterionId,
  CriterionWeights,
} from './types.ts';

export const RUBRIC_VERSION = 'v1.0.0';

export const DEFAULT_CRITERION_WEIGHTS: CriterionWeights = {
  brandCompatibility: 25,
  originality: 20,
  consumerAppeal: 20,
  feasibility: 15,
  commercialPotential: 10,
  geoPotential: 10,
};

export const RATING_LABELS: Record<0 | 1 | 2 | 3 | 4, string> = {
  0: 'Incompatible',
  1: 'Weak',
  2: 'Moderate',
  3: 'Strong',
  4: 'Exceptional',
};

export interface SubcriterionRubricDefinition {
  id: string;
  label: string;
  description: string;
  anchors: Record<'0' | '1' | '2' | '3' | '4' | 'NA', string>;
}

export interface CriterionRubricDefinition {
  id: CriterionId;
  label: string;
  defaultWeight: number;
  description: string;
  subcriteria: [
    SubcriterionRubricDefinition,
    SubcriterionRubricDefinition,
    SubcriterionRubricDefinition,
  ];
}

export const EVALUATION_RUBRIC: CriterionRubricDefinition[] = [
  {
    id: 'brandCompatibility',
    label: 'Brand Compatibility',
    defaultWeight: 25,
    description:
      'Strategic alignment of brand positioning, complementarity of real organizational capabilities, and audience overlap or bridgeability. Limited public online visibility is treated as insufficient evidence (N/A), never penalized as negative compatibility.',
    subcriteria: [
      {
        id: 'identityAlignment',
        label: 'Brand identity and positioning alignment',
        description:
          'How coherently the two brands’ values, heritage, aesthetic codes, and strategic positioning reinforce one another without diluting core equity.',
        anchors: {
          '0': 'Fundamental value or positioning clash (e.g., ultra-discount fast fashion paired with heritage conservation luxury) that undermines trust.',
          '1': 'Surface-level or forced thematic link with clear brand tension and high risk of confusing loyal customers.',
          '2': 'Acceptable thematic alignment with minor positioning gaps requiring careful messaging guardrails.',
          '3': 'Strong alignment of brand ethos, quality standards, and cultural codes supported by documented brand positioning.',
          '4': 'Exceptional mutual reinforcement where verified brand philosophies and equity codes elevate both partners symmetrically.',
          NA: 'Insufficient verified or user-provided information on one or both brands’ positioning or values; limited online visibility must be marked N/A rather than scored negatively.',
        },
      },
      {
        id: 'capabilityComplementarity',
        label: 'Complementarity of organizational capabilities',
        description:
          'Whether each partner brings distinct, verifiable operational, technical, design, or distribution strengths that the other lacks.',
        anchors: {
          '0': 'Redundant or conflicting operational models where neither partner adds a capability the other cannot source trivially.',
          '1': 'Highly asymmetric capability contribution (one partner supplies everything while the other acts purely as a logo stamp).',
          '2': 'Modest complementarity in one domain (e.g., co-marketing), though core product/service execution remains largely single-sided.',
          '3': 'Clear evidence of distinct complementary capabilities (e.g., material R&D paired with specialized experiential retail).',
          '4': 'Exceptional bilateral capability synergy supported by concrete operational assets enabling an offering neither could build independently.',
          NA: 'Insufficient public or user-provided evidence regarding one or both partners’ actual operational capabilities; missing public coverage must not be scored as negative complementarity.',
        },
      },
      {
        id: 'audienceCompatibility',
        label: 'Target audience compatibility',
        description:
          'Extent to which the partners’ core audiences overlap, share adjacent psychographics, or offer a credible cross-pollination bridge.',
        anchors: {
          '0': 'Mutually alienating audiences with conflicting expectations (e.g., price sensitivity, age ethics, or lifestyle values).',
          '1': 'Minimal audience overlap with no clear behavioral bridge to justify crossover adoption.',
          '2': 'Partial demographic or psychographic adjacency, though meaningful education or repositioning is needed to convert the secondary audience.',
          '3': 'Strong psychographic and lifestyle affinity across both customer bases with documented purchase/cultural overlap.',
          '4': 'Exceptional shared or mutually aspirational audience ecosystem corroborated by consumer behavior or past category crossovers.',
          NA: 'Target audience was marked unknown or public audience evidence is limited; insufficient visibility must be marked N/A rather than penalized as poor audience fit.',
        },
      },
    ],
  },
  {
    id: 'originality',
    label: 'Originality',
    defaultWeight: 20,
    description:
      'Documented differentiation from existing market collaborations, structural novelty of the combination, and meaningful creative value.',
    subcriteria: [
      {
        id: 'differentiation',
        label: 'Differentiation from existing collaborations',
        description:
          'Degree to which the concept stands apart from past partnerships by either brand or well-known category precedents.',
        anchors: {
          '0': 'Direct duplication of an existing or previously announced partnership by either brand or immediate competitors.',
          '1': 'Closely mirrors common category co-branding clichés (e.g., standard logo-printed merchandise drop) with minimal variation.',
          '2': 'Differs in partner selection or packaging, though the underlying collaboration format is well-worn in the industry.',
          '3': 'Distinctive departure from researched category precedents with clear structural differentiation in format or utility.',
          '4': 'Exceptional originality corroborated by grounded precedent checks confirming no comparable partnership model exists in-category.',
          NA: 'Insufficient precedent research retrieved to verify whether comparable collaborations already exist.',
        },
      },
      {
        id: 'combinationNovelty',
        label: 'Novelty of the creative combination',
        description:
          'How unexpected yet conceptually coherent the pairing of industries, assets, or mechanisms is.',
        anchors: {
          '0': 'Predictable, obvious pairing within the exact same vertical following standard industry playbook.',
          '1': 'Adjacent category pairing with conventional mechanics and little conceptual surprise.',
          '2': 'Moderately unexpected pairing or mechanism, though the bridge relies on familiar tropes.',
          '3': 'Non-obvious cross-category bridge that reframes how consumers perceive both brands.',
          '4': 'Exceptional conceptual leap uniting distant industries or mechanisms through an insightful, structurally sound strategic link.',
          NA: 'Concept description is too vague to evaluate the novelty of the underlying combination.',
        },
      },
      {
        id: 'creativeValue',
        label: 'Meaningful creative value',
        description:
          'Whether the novelty creates genuine cultural, experiential, or functional substance rather than gimmickry.',
        anchors: {
          '0': 'Pure publicity stunt or superficial shock value with zero functional or cultural substance.',
          '1': 'Novelty exists primarily in marketing copy rather than meaningful product, service, or experience utility.',
          '2': 'Delivers modest creative interest or storytelling value, but limited enduring utility beyond initial launch buzz.',
          '3': 'Creates tangible functional or cultural value where the creative twist directly improves the customer experience.',
          '4': 'Exceptional creative synthesis that establishes a genuinely new category behavior, artifact, or cultural ritual.',
          NA: 'Insufficient concept detail to distinguish substantive value from surface novelty.',
        },
      },
    ],
  },
  {
    id: 'consumerAppeal',
    label: 'Consumer Appeal',
    defaultWeight: 20,
    description:
      'Evidence-grounded consumer demand, relevance to the specified target segment, and clarity of the customer value proposition.',
    subcriteria: [
      {
        id: 'consumerNeedEvidence',
        label: 'Evidence of relevant consumer needs',
        description:
          'Whether real-world market trends, behavioral shifts, or documented pain points support demand for this collaboration.',
        anchors: {
          '0': 'Addresses a fabricated problem or directly contradicts documented consumer preferences.',
          '1': 'Relies on speculative assumptions with weak or anecdotal market signals.',
          '2': 'Supported by broad macro trends, though specific evidence for this combined offering remains indirect.',
          '3': 'Backed by credible market trends or documented consumer frustrations within the target category.',
          '4': 'Exceptional alignment with corroborated consumer demand signals, cited research, or proven category pain points.',
          NA: 'Insufficient market or consumer trend evidence available to assess underlying demand.',
        },
      },
      {
        id: 'targetRelevance',
        label: 'Relevance to the target audience',
        description:
          'How directly the concept fits the lived context, rituals, price expectations, and channels of the stated target audience.',
        anchors: {
          '0': 'Misaligned with the target audience’s budget, life stage, or consumption habits.',
          '1': 'Peripheral relevance; likely appeals only to a narrow niche outside the core brief target.',
          '2': 'Relevant to a subset of the target audience, though friction in price, channel, or usage frequency limits reach.',
          '3': 'Strong resonance with the target segment’s established rituals, aesthetic expectations, and purchase channels.',
          '4': 'Exceptional fit with the target audience’s core motivations and context, supported by clear behavioral evidence.',
          NA: 'Target audience definition is missing or too broad to assess specific relevance.',
        },
      },
      {
        id: 'customerValue',
        label: 'Proposed customer value',
        description:
          'Clarity and magnitude of functional, emotional, or experiential benefit delivered to the end customer.',
        anchors: {
          '0': 'No discernible incremental benefit over existing standalone offerings from either brand.',
          '1': 'Marginal value (e.g., cosmetic co-branding) that does not justify price premium or switching effort.',
          '2': 'Clear convenience or novelty benefit, though comparable standalone alternatives exist.',
          '3': 'Compelling combined value proposition delivering distinct utility or experiential depth.',
          '4': 'Exceptional, unmistakable customer value where the joint offering solves a problem or creates an experience unattainable separately.',
          NA: 'Insufficient specification of deliverables or customer touchpoints to evaluate realized value.',
        },
      },
    ],
  },
  {
    id: 'feasibility',
    label: 'Feasibility',
    defaultWeight: 15,
    description:
      'Access to required capabilities (directly or via partners/vendors), alignment with stated business size, budget, and available resources, and realism against operational constraints.',
    subcriteria: [
      {
        id: 'capabilityAccess',
        label: 'Existing or obtainable organizational capabilities',
        description:
          'Whether the partners possess (or can realistically obtain via partner leverage, licensing, co-development, or specialist vendors) the capabilities needed given stated business size and available resources.',
        anchors: {
          '0': 'Requires unproven scientific breakthroughs or fundamentally inaccessible regulatory licenses.',
          '1': 'Major capability gaps across core functions with unclear or prohibitive outsourcing pathways.',
          '2': 'Notable capability gaps exist relative to stated resources, but plausible partner support, licensing, contract manufacturing, or specialist vendor pathways are identifiable.',
          '3': 'Majority of required capabilities already exist across the two partners or stated available resources, with manageable external sourcing.',
          '4': 'Exceptional operational readiness: verified or stated in-house infrastructure of both partners covers virtually all execution needs.',
          NA: 'Insufficient public or user-provided operational visibility into partners’ production or service delivery capabilities.',
        },
      },
      {
        id: 'resourceRequirements',
        label: 'Resource and budget requirements',
        description:
          'Alignment of estimated capital, R&D, staffing, inventory, and marketing demands with the user’s stated business size, budget range, flexibility, and available resources.',
        anchors: {
          '0': 'Resource requirements exceed stated budget and capacity constraints by an order of magnitude with no phased MVP option.',
          '1': 'Likely over-budget or beyond team capacity unless scope is severely stripped back; high fixed capital exposure.',
          '2': 'Stretches stated budget or resource parameters, requiring disciplined pilot scoping, external funding, or shared partner cost underwriting.',
          '3': 'Realistic fit within stated business size, available resources, and budget parameters using practical or co-funded partnership structures.',
          '4': 'Exceptional capital efficiency utilizing existing channels, team capacity, or inventory with minimal incremental fixed outlay.',
          NA: 'Budget range, business size, and available resources were left unspecified and cost benchmarks could not be verified.',
        },
      },
      {
        id: 'implementationBarriers',
        label: 'Implementation barriers',
        description:
          'Severity of supply chain, legal/IP, regulatory, fulfillment, bandwidth, retail integration, and timeline complexity relative to stated operational constraints.',
        anchors: {
          '0': 'Severe regulatory prohibitions, IP conflicts, or insurmountable cross-border compliance or capacity barriers.',
          '1': 'High multi-party coordination complexity, long lead times, or fragile supply dependencies that directly conflict with stated operational constraints.',
          '2': 'Moderate legal, supply-chain, bandwidth, or operational friction requiring dedicated governance and staged rollout.',
          '3': 'Manageable execution hurdles aligned with stated operational constraints and clear mitigation pathways.',
          '4': 'Exceptional execution simplicity with minimal regulatory friction and straightforward operational integration.',
          NA: 'Insufficient geographic, regulatory, or operational constraint detail to assess execution barriers responsibly.',
        },
      },
    ],
  },
  {
    id: 'commercialPotential',
    label: 'Commercial Potential',
    defaultWeight: 10,
    description:
      'Plausible revenue mechanics, reciprocal strategic upside for both partners, and realistic cost-to-margin viability.',
    subcriteria: [
      {
        id: 'revenueOpportunities',
        label: 'Plausible revenue opportunities',
        description:
          'Credibility of direct sales, customer acquisition, margin expansion, or lifetime value drivers.',
        anchors: {
          '0': 'No credible monetization or customer acquisition mechanism; pure unrecoverable expense.',
          '1': 'Speculative or negligible revenue upside relative to partner effort.',
          '2': 'Plausible short-term awareness or seasonal revenue spike, though sustained commercial scale is uncertain.',
          '3': 'Clear, realistic revenue or high-intent customer acquisition mechanics supported by category benchmarks.',
          '4': 'Exceptional multi-layered commercial upside combining direct margin, new customer acquisition, and recurring retention value.',
          NA: 'Insufficient commercial model details to evaluate revenue potential.',
        },
      },
      {
        id: 'mutualStrategicBenefit',
        label: 'Strategic benefits to both partners',
        description:
          'Whether the collaboration creates clear, balanced incentives for the partner brand as well as the focal brand.',
        anchors: {
          '0': 'Severely one-sided benefit; the partner brand assumes reputational or operational risk with negligible upside.',
          '1': 'Weak partner incentive, making deal negotiation unlikely without heavy financial guarantees.',
          '2': 'Asymmetric value where one brand gains strategic positioning and the other gains modest transactional volume.',
          '3': 'Balanced mutual benefit aligned with both brands’ documented strategic priorities.',
          '4': 'Exceptional bilateral win-win addressing known strategic gaps or growth mandates for both organizations.',
          NA: 'Insufficient evidence regarding the partner brand’s current strategic priorities.',
        },
      },
      {
        id: 'commercialViability',
        label: 'Cost and commercial viability considerations',
        description:
          'Unit economics plausibility, channel margin sharing, cannibalization risk, and post-pilot scalability.',
        anchors: {
          '0': 'Structurally unprofitable unit economics or severe cannibalization of core high-margin offerings.',
          '1': 'Thin margins after dual-brand revenue sharing and elevated operational overhead.',
          '2': 'Viable primarily as a halo marketing investment or limited edition, rather than a standalone profit center.',
          '3': 'Sound unit economics and low cannibalization risk with viable commercial scaling options.',
          '4': 'Exceptional commercial durability with attractive dual-partner margins and low cannibalization exposure.',
          NA: 'Insufficient pricing, volume, or cost structure information to assess commercial viability.',
        },
      },
    ],
  },
  {
    id: 'geoPotential',
    label: 'GEO Potential',
    defaultWeight: 10,
    description:
      'Hypothetical Generative Engine Optimization potential: alignment with consumer discovery queries, distinctive brand associations, and credible information assets. Strictly hypothetical; does not promise or guarantee improved search or AI visibility.',
    subcriteria: [
      {
        id: 'discoveryQueryRelevance',
        label: 'Relevance to plausible consumer discovery queries',
        description:
          'How naturally the collaboration maps to high-intent informational and recommendation prompts consumers ask AI answer engines.',
        anchors: {
          '0': 'Disconnected from natural consumer search or conversational AI discovery intent.',
          '1': 'Relies on obscure branded phrasing that consumers are unlikely to query organically.',
          '2': 'Aligns with broad category queries, though heavy competition limits distinctive query ownership.',
          '3': 'Maps cleanly to specific multi-attribute consumer discovery queries (e.g., context + need + ethos).',
          '4': 'Exceptional fit with underserved, high-intent conversational discovery queries where joint attributes create a unique answer space.',
          NA: 'Offering format and target context are too undefined to model plausible discovery queries.',
        },
      },
      {
        id: 'newBrandAssociations',
        label: 'Potential to establish meaningful new brand associations',
        description:
          'Plausibility that the partnership helps associate the focal brand with new semantic attributes, contexts, or use cases.',
        anchors: {
          '0': 'Reinforces unwanted or contradictory associations that muddle brand entity clarity.',
          '1': 'Adds minimal semantic breadth; keeps the brand confined to existing narrow associations.',
          '2': 'Introduces a plausible secondary association, though temporary campaign visibility may fade quickly.',
          '3': 'Establishes a coherent, memorable semantic bridge connecting the brand to a desirable new use case or category.',
          '4': 'Exceptional entity-bridging potential linking two authoritative domains into a durable, differentiated category association.',
          NA: 'Insufficient clarity on desired brand positioning shifts to evaluate association potential.',
        },
      },
      {
        id: 'discoverableInformationAssets',
        label: 'Potential to create credible, distinctive, discoverable information',
        description:
          'Capacity to generate verifiable specifications, editorial coverage, research artifacts, or structured product documentation suitable for citation.',
        anchors: {
          '0': 'Ephemeral offline-only stunt producing no durable, verifiable digital documentation or third-party authority.',
          '1': 'Thin promotional press release without substantive specifications, data, or independent third-party validation.',
          '2': 'Produces standard campaign microsite and social coverage, but limited authoritative or structured reference material.',
          '3': 'Generates substantive, structured documentation (technical specs, methodology, third-party reviews) likely to earn credible citations.',
          '4': 'Exceptional opportunity for authoritative, co-published technical/editorial artifacts and verifiable third-party coverage (hypothetical; requires post-launch GEO testing).',
          NA: 'Insufficient concept execution detail to assess what credible information assets would be produced.',
        },
      },
    ],
  },
];

export const TECHNIQUE_METADATA = {
  'adaptive-combined': {
    label: 'CollabForge Adaptive Engine',
    shortLabel: 'Adaptive Engine',
    description:
      'Dynamically selects and blends all four structured creativity methodologies to produce a calibrated Safe, Balanced, and Bold portfolio.',
  },
  'forced-association': {
    label: 'Strategic Forced Association',
    shortLabel: 'Forced Association',
    description:
      'Pairs seemingly unrelated brands with complementary capabilities, audiences, or cultural values to uncover non-obvious strategic bridges.',
  },
  'conceptual-blending': {
    label: 'Capability-Based Conceptual Blending',
    shortLabel: 'Conceptual Blending',
    description:
      'Fuses distinct organizational capabilities, customer rituals, and assets from each partner to build offerings neither could deliver alone.',
  },
  'analogical-thinking': {
    label: 'Cross-Industry Analogical Thinking',
    shortLabel: 'Analogical Thinking',
    description:
      'Extracts proven business or experiential mechanisms from unrelated industries and adapts them to the focal brand’s strategic objective.',
  },
  'assumption-reversal': {
    label: 'Strategic Assumption Reversal',
    shortLabel: 'Assumption Reversal',
    description:
      'Surfaces unspoken category dogmas and reverses them to unlock commercially viable, contrarian partnership formats.',
  },
  'baseline-direct': {
    label: 'Baseline Direct Prompt',
    shortLabel: 'Baseline Prompt',
    description:
      'Standard unguided LLM ideation without structured creativity heuristics, used strictly as an experimental control in Experiment Lab.',
  },
  'human-supplied': {
    label: 'Human-Supplied Concept',
    shortLabel: 'Human-Led',
    description:
      'Partnership concept authored directly by a brand strategist and evaluated through the identical evidence-based rubric.',
  },
  'collaborative-co-creation': {
    label: 'Collaborative Human-AI Co-Creation',
    shortLabel: 'Collaborative',
    description:
      'Co-developed from a human creative seed through targeted follow-up inquiry and grounded AI expansion that preserves human intent.',
  },
  unverified: {
    label: 'Unverified Technique',
    shortLabel: 'Unverified',
    description:
      'Historical concept without verified creativity methodology attribution recorded at generation time.',
  },
} as const;

export const STRUCTURED_CREATIVITY_TECHNIQUES: readonly CreativityTechniqueId[] = [
  'forced-association',
  'conceptual-blending',
  'analogical-thinking',
  'assumption-reversal',
] as const;

export const ALL_VALID_TECHNIQUE_IDS: readonly CreativityTechniqueId[] = [
  'forced-association',
  'conceptual-blending',
  'analogical-thinking',
  'assumption-reversal',
  'adaptive-combined',
  'baseline-direct',
  'human-supplied',
  'collaborative-co-creation',
  'unverified',
] as const;

export function isValidCreativityTechniqueId(
  value: unknown
): value is CreativityTechniqueId {
  return (
    typeof value === 'string' &&
    (ALL_VALID_TECHNIQUE_IDS as readonly string[]).includes(value)
  );
}

export function isStructuredCreativityTechniqueId(
  value: unknown
): value is
  | 'forced-association'
  | 'conceptual-blending'
  | 'analogical-thinking'
  | 'assumption-reversal' {
  return (
    typeof value === 'string' &&
    (STRUCTURED_CREATIVITY_TECHNIQUES as readonly string[]).includes(value)
  );
}

/**
 * Normalizes a creativity technique identifier strictly against recognized CollabForgeAI identifiers.
 * Rejects invented or unrecognized AI labels; falls back to 'unverified' unless an explicit verified fallback is supplied.
 */
export function normalizeCreativityTechniqueId(
  raw: unknown,
  verifiedFallback: CreativityTechniqueId = 'unverified'
): CreativityTechniqueId {
  if (isValidCreativityTechniqueId(raw)) {
    return raw;
  }
  return verifiedFallback;
}

/**
 * Returns clean, strictly separated labels for a concept's Creativity Methodology,
 * Contributing Techniques (only when explicitly recorded), and Creative Mechanism.
 */
export function getConceptMethodologyAttribution(
  concept: Pick<
    CollaborationConcept,
    | 'techniqueUsed'
    | 'generationCondition'
    | 'contributingTechniques'
    | 'techniqueAttributionStatus'
    | 'creativeMechanismTag'
    | 'sourceOrigin'
  > & { techniqueInfluenceDetail?: string }
): {
  methodologyId: CreativityTechniqueId;
  methodologyLabel: string;
  methodologyShortLabel: string;
  contributingLabels: string[];
  creativeMechanism: string | null;
  originLabel: string;
  detailText: string;
  isUnverified: boolean;
} {
  const expectedFallback: CreativityTechniqueId =
    concept.sourceOrigin === 'human-supplied'
      ? 'human-supplied'
      : concept.sourceOrigin === 'collaborative'
        ? 'collaborative-co-creation'
        : 'unverified';

  const rawPrimary = concept.generationCondition || concept.techniqueUsed;
  const methodologyId = normalizeCreativityTechniqueId(rawPrimary, expectedFallback);
  const meta = TECHNIQUE_METADATA[methodologyId] || TECHNIQUE_METADATA.unverified;

  const validContributing = Array.isArray(concept.contributingTechniques)
    ? concept.contributingTechniques.filter(isStructuredCreativityTechniqueId)
    : concept.generationCondition === 'adaptive-combined' &&
        isStructuredCreativityTechniqueId(concept.techniqueUsed)
      ? [concept.techniqueUsed]
      : [];

  const uniqueContributing = Array.from(new Set(validContributing));
  const contributingLabels = uniqueContributing.map(
    (id) => TECHNIQUE_METADATA[id].label
  );

  const creativeMechanism =
    typeof concept.creativeMechanismTag === 'string' &&
    concept.creativeMechanismTag.trim().length > 0
      ? concept.creativeMechanismTag.trim()
      : null;

  const originLabel =
    concept.sourceOrigin === 'human-supplied'
      ? 'Human-Authored'
      : concept.sourceOrigin === 'collaborative'
        ? 'Human-AI Co-Created'
        : 'AI-Generated';

  const detailText =
    typeof concept.techniqueInfluenceDetail === 'string' &&
    concept.techniqueInfluenceDetail.trim().length > 0
      ? concept.techniqueInfluenceDetail.trim()
      : meta.description;

  return {
    methodologyId,
    methodologyLabel: meta.label,
    methodologyShortLabel: meta.shortLabel,
    contributingLabels,
    creativeMechanism,
    originLabel,
    detailText,
    isUnverified:
      methodologyId === 'unverified' ||
      concept.techniqueAttributionStatus === 'unverified',
  };
}

export function getCriterionLabel(criterionId: CriterionId): string {
  return (
    EVALUATION_RUBRIC.find((c) => c.id === criterionId)?.label ||
    'General Strategic Finding'
  );
}

export function getSubcriterionMeta(
  subcriterionId: string
): {
  criterionId: CriterionId;
  criterionLabel: string;
  subcriterionLabel: string;
} | null {
  for (const crit of EVALUATION_RUBRIC) {
    const sub = crit.subcriteria.find((s) => s.id === subcriterionId);
    if (sub) {
      return {
        criterionId: crit.id,
        criterionLabel: crit.label,
        subcriterionLabel: sub.label,
      };
    }
  }
  return null;
}

export const IDEATION_MODE_METADATA = {
  'ai-led': {
    label: 'AI-Led Ideation',
    shortLabel: 'AI-Led',
    description:
      'Automated cross-industry partner discovery and calibrated 6-concept portfolio generation.',
  },
  'human-led': {
    label: 'Human-Led Ideation',
    shortLabel: 'Human-Led',
    description:
      'Full strategist authorship of partner, concept, objectives, rationale, and evidence, proceeding directly to research and evaluation without AI generation.',
  },
  collaborative: {
    label: 'Collaborative Ideation',
    shortLabel: 'Collaborative',
    description:
      'Share an initial idea or partner direction; AI asks targeted follow-up questions and expands, challenges, and develops your concept while preserving creative intent.',
  },
} as const;

export interface AcademicHumanCriterionDefinition {
  id: 'originality' | 'practicality' | 'integrativeDepth' | 'briefRelevance';
  label: string;
  description: string;
  anchors: Record<'0' | '1' | '2' | '3' | '4' | 'NA', string>;
}

export const HUMAN_ACADEMIC_EVALUATION_RUBRIC: AcademicHumanCriterionDefinition[] = [
  {
    id: 'originality',
    label: 'Originality',
    description:
      'Conceptual freshness, departure from category co-branding clichés, and non-obvious partner pairing.',
    anchors: {
      '0': 'Predictable cliché or near-duplicate of an existing partnership.',
      '1': 'Conventional logo-swap or standard co-marketing trope.',
      '2': 'Moderately interesting partner or format with familiar mechanics.',
      '3': 'Distinctive cross-category pairing offering fresh consumer utility.',
      '4': 'Category-redefining collaboration mechanism with genuine creative leap.',
      NA: 'Insufficient detail to judge originality fairly.',
    },
  },
  {
    id: 'practicality',
    label: 'Practicality',
    description:
      'Operational realism, capability plausibility, resource fit, and clarity of execution path.',
    anchors: {
      '0': 'Operationally implausible or incompatible with realistic capabilities.',
      '1': 'Severe feasibility gaps or prohibitive resource demands.',
      '2': 'Viable only with major scoping compromises or external underwriting.',
      '3': 'Operationally realistic with clear partner roles and manageable barriers.',
      '4': 'Immediately actionable with verified, complementary execution assets.',
      NA: 'Insufficient operational detail to assess practicality.',
    },
  },
  {
    id: 'integrativeDepth',
    label: 'Integrative Depth',
    description:
      'True bilateral synthesis where neither partner is trivially interchangeable (passes the Partner Replacement Check).',
    anchors: {
      '0': 'Purely cosmetic co-branding; partner is completely interchangeable.',
      '1': 'Superficial distribution/logo arrangement with minimal joint value creation.',
      '2': 'One partner contributes substantive mechanics while the other mostly distributes.',
      '3': 'Clear mutual capability integration creating distinct combined value.',
      '4': 'Deep structural interdependence impossible for either brand or a substitute alone.',
      NA: 'Insufficient role breakdown to evaluate partner interdependence.',
    },
  },
  {
    id: 'briefRelevance',
    label: 'Relevance to Business Brief',
    description:
      'Direct alignment with focal brand objective, target audience, market, budget, timeline, and non-negotiables.',
    anchors: {
      '0': 'Violates stated non-negotiables or misses the core business objective.',
      '1': 'Loosely connected to the brief with unaddressed constraint tensions.',
      '2': 'Addresses primary goal generally, though secondary constraints are neglected.',
      '3': 'Strong, explicit fit across objective, audience, budget, timeline, and guardrails.',
      '4': 'Exemplary strategic fit resolving core brief tensions cleanly and transparently.',
      NA: 'Brief constraints or concept specifics insufficient for alignment check.',
    },
  },
];


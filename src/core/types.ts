export type ModuleId =
  | 'brand-intelligence'
  | 'collaboration-engine'
  | 'strategic-evaluation'
  | 'intelligent-refinement'
  | 'concept-studio'
  | 'strategy-report'
  | 'experiment-lab'
  | 'methodology'
  | 'scoring-rubric';

export type CollaborationType =
  | 'product'
  | 'service'
  | 'experience'
  | 'campaign'
  | 'open';

export type RiskTolerance = 'conservative' | 'balanced' | 'ambitious';

export type RiskTier = 'Safe' | 'Balanced' | 'Bold';

export type IdeationMode = 'ai-led' | 'human-led' | 'collaborative';

export type CreativityTechniqueId =
  | 'forced-association'
  | 'conceptual-blending'
  | 'analogical-thinking'
  | 'assumption-reversal'
  | 'adaptive-combined'
  | 'baseline-direct'
  | 'human-supplied'
  | 'collaborative-co-creation';

export type EvidenceClassification =
  | 'Source-supported'
  | 'Inferred'
  | 'Assumed'
  | 'Unknown';

export type ConfidenceLevel =
  | 'High'
  | 'Moderate'
  | 'Low'
  | 'Insufficient Evidence';

export type CriterionId =
  | 'brandCompatibility'
  | 'originality'
  | 'consumerAppeal'
  | 'feasibility'
  | 'commercialPotential'
  | 'geoPotential';

export type SubcriterionRating = 0 | 1 | 2 | 3 | 4 | null;

export interface GroundedSource {
  id: string;
  title: string;
  url: string;
  domain: string;
  publisher?: string;
  publicationDate?: string;
  snippet?: string;
}

export interface UserEvidenceItem {
  id: string;
  title: string;
  url?: string;
  summary: string;
  insightType: 'user-research' | 'user-source' | 'strategic-insight';
  addedAt: string;
}

export interface ConceptContribution {
  id: string;
  actor: 'human' | 'ai';
  mode?: IdeationMode;
  action: string;
  summary: string;
  timestamp: string;
}

export interface EvidenceClaim {
  claim: string;
  classification: EvidenceClassification;
  sourceIds: string[];
}

export interface BusinessBrief {
  primaryBrand: string;
  preferredPartner: string;
  preferredPartnerUnknown: boolean;
  businessObjective: string;
  targetAudience: string;
  targetAudienceUnknown: boolean;
  geographicMarket: string;
  geographicMarketUnknown: boolean;
  budgetRange: string;
  budgetFlexibility: 'strict' | 'moderate' | 'flexible' | 'unknown';
  riskTolerance: RiskTolerance;
  collaborationType: CollaborationType;
  brandValuesAndConstraints: string;
  additionalContext: string;
}

export interface DiscoveryQuestion {
  id: string;
  question: string;
  rationale: string;
  targetField: string;
  answer: string;
  markedUnknown: boolean;
}

export interface StrategicContradiction {
  id: string;
  tensionTitle: string;
  poleA: string;
  poleB: string;
  strategicImplication: string;
  creativeOpportunity: string;
}

export interface BrandIntelligenceProfile {
  confirmed: boolean;
  origin?: 'ai-researched' | 'human-authored' | 'hybrid';
  hasManualEdits?: boolean;
  generatedAt: string;
  modelUsed: string;
  brandIdentity: string;
  productsAndServices: string[];
  organizationalCapabilities: string[];
  targetConsumers: string;
  competitors: string[];
  previousCollaborations: string[];
  marketTrends: string[];
  strategicOpportunities: string[];
  strategicContradictions: StrategicContradiction[];
  claims: EvidenceClaim[];
  assumptions: string[];
  uncertainties: string[];
  sources: GroundedSource[];
  userEvidence?: UserEvidenceItem[];
  researchFailed?: boolean;
  researchDisclosure?: string;
}

export interface CollaborationConcept {
  id: string;
  isHypothetical: true;
  sourceOrigin: 'ai-generated' | 'human-supplied' | 'collaborative';
  ideationMode?: IdeationMode;
  partnerBrand: string;
  conceptName: string;
  collaborationType: Exclude<CollaborationType, 'open'>;
  riskTier: RiskTier;
  description: string;
  businessObjectiveAddressed: string;
  consumerProblemOrOpportunity: string;
  targetAudience?: string;
  additionalInformation?: string;
  primaryBrandContribution: string;
  partnerBrandContribution: string;
  techniqueUsed: CreativityTechniqueId;
  creativeConnectionExplanation: string;
  potentialStrategicValue: string;
  preliminaryRisksAndAssumptions: string[];
  comparableExistingCollaborations: string[];
  sources: GroundedSource[];
  userEvidence?: UserEvidenceItem[];
  creativeIntentOriginal?: string;
  creativeIntentPreservationNote?: string;
  collaborativeChallenges?: string[];
  contributions?: ConceptContribution[];
  hasManualEdits?: boolean;
  rejected?: boolean;
  rejectionReason?: string;
  selectedForEvaluation?: boolean;
  versionNumber: number;
  createdAt: string;
}

export interface SubcriterionAssessment {
  subcriterionId: string;
  subcriterionLabel: string;
  rating: SubcriterionRating;
  selectedAnchorText: string;
  explanation: string;
  supportingEvidence: string;
  evidenceClassification: EvidenceClassification;
  sourceIds: string[];
  contradictoryEvidence: string;
  materialAssumptions: string[];
  uncertaintyAndLimitations: string;
  improvementActions: string[];
}

export interface CriterionAssessment {
  criterionId: CriterionId;
  criterionLabel: string;
  subcriteria: SubcriterionAssessment[];
}

export interface ConfidenceAssessment {
  level: ConfidenceLevel;
  explanation: string;
  evidenceQualityNotes: string;
}

export interface DevilsAdvocateCritique {
  generatedAt: string;
  modelUsed: string;
  disclaimer: string;
  brandDilutionRisks: string[];
  strategicContradictions: string[];
  consumerRejectionRisks: string[];
  comparableExistingCollaborations: string[];
  capabilityGapsAndMitigationPaths: Array<{
    gap: string;
    mitigationOptions: string;
  }>;
  implementationBarriers: string[];
  reputationalRisks: string[];
  commercialWeaknesses: string[];
  unsupportedGeoAssumptions: string[];
  strongestArgumentsFor: string[];
  strongestArgumentsAgainst: string[];
  sources: GroundedSource[];
  researchDisclosure?: string;
}

export interface ConceptEvaluation {
  conceptId: string;
  versionNumber: number;
  evaluatedAt: string;
  modelUsed: string;
  rubricVersion: string;
  criteria: CriterionAssessment[];
  confidence: ConfidenceAssessment;
  strategicStrengths: string[];
  strategicWeaknesses: string[];
  recommendedValidationSteps: string[];
  sources: GroundedSource[];
  userEvidenceUsed?: UserEvidenceItem[];
  researchLimitedDisclosure?: string;
  needsReassessment?: boolean;
  reassessmentReason?: string;
  devilsAdvocate?: DevilsAdvocateCritique;
}

export type CriterionWeights = Record<CriterionId, number>;

export interface CriterionScoreResult {
  criterionId: CriterionId;
  criterionLabel: string;
  defaultWeight: number;
  normalizedWeight: number;
  ratedCount: number;
  totalSubcriteria: 3;
  status: 'complete' | 'provisional' | 'insufficient';
  completeScore: number | null;
  provisionalScore: number | null;
  weightedContribution: number | null;
}

export interface OverallScoreSummary {
  rubricVersion: string;
  overallStatus: 'complete' | 'incomplete';
  overallScore: number | null;
  provisionalWeightedIndex: number | null;
  completeWeightCoveragePct: number;
  assessedWeightCoveragePct: number;
  ratedSubcriteriaCount: number;
  totalSubcriteriaCount: number;
  incompleteWeightedCriteria: CriterionId[];
  criterionResults: CriterionScoreResult[];
  radarData: Array<{
    criterionId: CriterionId;
    criterionLabel: string;
    score: number | null;
    provisionalScore: number | null;
    status: 'complete' | 'provisional' | 'insufficient';
  }>;
}

export interface ConceptVersion {
  versionNumber: number;
  timestamp: string;
  actor?: 'human' | 'ai';
  editType?: 'initial' | 'ai-refinement' | 'human-edit' | 'collaborative-expansion';
  feedbackApplied?: string;
  changeSummary?: string;
  whyChanged?: string;
  strategicTradeOffs?: string[];
  evidenceVsConceptChanges?: string;
  concept: CollaborationConcept;
  evaluation?: ConceptEvaluation;
}

export interface JourneyStage {
  stageNumber: number;
  stageName: string;
  consumerAction: string;
  frontstageTouchpoint: string;
  backstagePartnerOperations: string;
  valueDelivered: string;
}

export interface GeoOpportunityPlan {
  disclaimer: string;
  consumerDiscoveryQueries: string[];
  potentialNewBrandAssociations: string[];
  credibleContentAssets: string[];
  thirdPartyAuthorityOpportunities: string[];
  proposedTestingMethods: string[];
}

export interface ConceptPrototype {
  conceptId: string;
  versionNumber: number;
  generatedAt: string;
  modelUsed: string;
  hasManualEdits?: boolean;
  conceptName: string;
  valueProposition: string;
  targetPersona: {
    name: string;
    profile: string;
    coreMotivations: string[];
    painPoints: string[];
  };
  consumerProblemAddressed: string;
  offeringDescription: string;
  coreFeatures: Array<{
    title: string;
    mechanism: string;
    benefit: string;
  }>;
  customerJourney: JourneyStage[];
  stepByStepInteraction: string[];
  partnerRoles: {
    primaryBrandContributions: string[];
    primaryBrandBenefits: string[];
    partnerBrandContributions: string[];
    partnerBrandBenefits: string[];
  };
  resourceAndPartnershipRequirements: string[];
  brandPositioningImplications: string;
  commercialConsiderations: string;
  implementationRoadmap: Array<{
    phase: string;
    timeframe: string;
    milestones: string[];
  }>;
  risksAndAssumptions: string[];
  recommendedValidationMethods: string[];
  geoOpportunities: GeoOpportunityPlan;
}

export interface HumanBlindEvaluation {
  id: string;
  evaluatorAlias: string;
  evaluatedAt: string;
  blindToTechnique: boolean;
  techniqueRevealedAtEvaluation: boolean;
  criterionRatings: Record<CriterionId, SubcriterionRating>;
  writtenFeedback: string;
  outcomeAssessment: 'successful' | 'mixed' | 'unsuccessful';
}

export interface ExperimentRun {
  id: string;
  createdAt: string;
  ideationMode?: IdeationMode;
  technique: CreativityTechniqueId;
  modelIdentifier: string;
  promptVersion: string;
  groundedResearchEnabled: boolean;
  ideaCountRequested: number;
  briefSnapshot: BusinessBrief;
  concepts: CollaborationConcept[];
  aiEvaluations?: Record<string, ConceptEvaluation>;
  humanEvaluations: Record<string, HumanBlindEvaluation[]>;
  notes: string;
  usabilityFeedback: string;
  proposedImprovements: string;
  prototypeVersion: string;
}

export interface SessionState {
  schemaVersion: string;
  lastUpdated: string;
  activeModule: ModuleId;
  brief: BusinessBrief;
  discoveryQuestions: DiscoveryQuestion[];
  brandProfile: BrandIntelligenceProfile | null;
  selectedTechniques: CreativityTechniqueId[];
  techniqueRationale: string;
  suggestedPartner: string;
  concepts: CollaborationConcept[];
  evaluations: Record<string, ConceptEvaluation>;
  criterionWeights: CriterionWeights;
  versionHistory: Record<string, ConceptVersion[]>;
  activeConceptId: string | null;
  prototypes: Record<string, ConceptPrototype>;
  experimentRuns: ExperimentRun[];
  reportSummary: string | null;
}

export interface ApiErrorPayload {
  error: string;
  code:
    | 'MISSING_API_KEY'
    | 'INVALID_API_KEY'
    | 'QUOTA_EXCEEDED'
    | 'MODEL_UNAVAILABLE'
    | 'TIMEOUT'
    | 'VALIDATION_ERROR'
    | 'MALFORMED_AI_OUTPUT'
    | 'UNAUTHORIZED'
    | 'NETWORK_ERROR'
    | 'INTERNAL_ERROR';
  retryable: boolean;
  details?: string;
}

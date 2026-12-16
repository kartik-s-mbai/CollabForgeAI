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
  | 'collaborative-co-creation'
  | 'unverified';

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

export type SourceTypeCategory =
  | 'Peer-reviewed academic research'
  | 'Academic institution publications'
  | 'Government and institutional publications'
  | 'Official company publications'
  | 'Established media and trade publications'
  | 'Specialist publications and blogs'
  | 'Collaborative reference sources'
  | 'Commercial and affiliate publications'
  | 'Forums and social media'
  | 'Unclassified sources';

export type EvidenceQualityRating =
  | 'Strong'
  | 'Moderate'
  | 'Weak'
  | 'Insufficient';

export interface ClaimEvidenceQuality {
  sourceAuthority: EvidenceQualityRating;
  relevance: EvidenceQualityRating;
  independenceAndBias: EvidenceQualityRating;
  recency: EvidenceQualityRating;
  corroboration: EvidenceQualityRating;
  directness: EvidenceQualityRating;
  overallStrength: EvidenceQualityRating;
  summary: string;
  highScoreCappedByEvidence?: boolean;
}

export interface OriginalityPrecedentCheck {
  closestComparable: string;
  supportingSource?: string;
  similarities: string;
  meaningfulDifferences: string;
  remainingUncertainty: string;
  searchStatus: 'precedents-found' | 'no-precedent-found' | 'search-unavailable';
}

export interface GroundedSource {
  id: string;
  title: string;
  url: string;
  domain: string;
  publisher?: string;
  publicationDate?: string;
  snippet?: string;
  snippetType?: 'retrieved-excerpt' | 'ai-synthesis';
  sourceCategory?: SourceTypeCategory;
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

export type PartnerPreferenceMode = 'preferred-only' | 'explore-alternatives';

export type BusinessSize =
  | ''
  | 'solo-micro'
  | 'small'
  | 'medium'
  | 'large-enterprise';

export interface BusinessBrief {
  primaryBrand: string;
  preferredPartner: string;
  preferredPartnerUnknown: boolean;
  preferredPartnerMode?: PartnerPreferenceMode;
  businessObjective: string;
  targetAudience: string;
  targetAudienceUnknown: boolean;
  geographicMarket: string;
  geographicMarketUnknown: boolean;
  businessSize?: BusinessSize;
  budgetRange: string;
  budgetFlexibility: 'strict' | 'moderate' | 'flexible' | 'unknown';
  availableResources?: string;
  operationalConstraints?: string;
  manualBusinessOverview?: string;
  timeRequirements?: string;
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
  primaryBrand?: string;
  sessionId?: string;
  briefId?: string;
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

export interface PartnerReplacementCheck {
  primaryDistinctiveValue: string;
  partnerDistinctiveValue: string;
  combinedEnablement: string;
  substitutabilityAssessment: string;
  isPrimarilyDistributionArrangement: boolean;
  assessmentSummary: string;
}

export interface BriefConflictItem {
  constraint: string;
  tension: string;
  approvalRequired: boolean;
}

export interface BriefAlignmentCheck {
  aligned: boolean;
  conflicts: BriefConflictItem[];
}

export interface CollaborationConcept {
  id: string;
  isHypothetical: true;
  sourceOrigin: 'ai-generated' | 'human-supplied' | 'collaborative';
  ideationMode?: IdeationMode;
  primaryBrand?: string;
  partnerBrand: string;
  sessionId?: string;
  briefId?: string;
  briefSnapshot?: BusinessBrief;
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
  generationCondition?: CreativityTechniqueId;
  contributingTechniques?: CreativityTechniqueId[];
  techniqueAttributionStatus?: 'verified' | 'unverified';
  creativeMechanismTag?: string;
  techniqueInfluenceDetail?: string;
  partnerReplacementCheck?: PartnerReplacementCheck;
  briefAlignmentCheck?: BriefAlignmentCheck;
  briefConflictsAcknowledged?: boolean;
  creativeConnectionExplanation: string;
  potentialStrategicValue: string;
  additionalResourcesRequired?: string;
  preliminaryRisksAndAssumptions: string[];
  comparableExistingCollaborations: string[];
  originalityAssessment?: OriginalityPrecedentCheck;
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
  branchedFromConceptId?: string;
  branchedFromVersion?: number;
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
  evidenceQuality?: ClaimEvidenceQuality;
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

export interface ConditionalFeasibilityAssessment {
  majorCostCategories: string[];
  resourceAndCapabilityNeeds: string[];
  largestUncertainties: string[];
  implementationBarriers: string[];
  partnerAssumptions: string[];
  verifiedVsProposedCapabilities: string;
  budgetFitNote: string;
}

export interface StrategicValidationPlan {
  materialAssumptions: string[];
  lowCostValidationTests: Array<{
    assumption: string;
    testMethod: string;
    expectedSignal: string;
  }>;
  successThresholdNote: string;
}

export interface BusinessOutcomeFramework {
  awarenessMetrics: string[];
  participationMetrics: string[];
  productTrialMetrics: string[];
  engagementMetrics: string[];
  storeVisitMetrics: string[];
  purchaseConversionMetrics: string[];
  repeatPurchaseMetrics: string[];
  funnelDisciplineNote: string;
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

export interface CriterionLinkedFinding {
  text: string;
  criterionIds: CriterionId[];
  subcriterionIds?: string[];
  isGeneral?: boolean;
}

export interface ConceptEvaluation {
  conceptId: string;
  primaryBrand?: string;
  partnerBrand?: string;
  sessionId?: string;
  briefId?: string;
  versionNumber: number;
  evaluatedAt: string;
  modelUsed: string;
  promptVersion?: string;
  rubricVersion: string;
  criteria: CriterionAssessment[];
  confidence: ConfidenceAssessment;
  strategicStrengths: string[];
  strategicWeaknesses: string[];
  recommendedValidationSteps: string[];
  strategicStrengthFindings?: CriterionLinkedFinding[];
  strategicWeaknessFindings?: CriterionLinkedFinding[];
  recommendedActionFindings?: CriterionLinkedFinding[];
  conditionalFeasibility?: ConditionalFeasibilityAssessment;
  strategicValidationPlan?: StrategicValidationPlan;
  businessOutcomeFramework?: BusinessOutcomeFramework;
  sources: GroundedSource[];
  userEvidenceUsed?: UserEvidenceItem[];
  researchLimitedDisclosure?: string;
  needsReassessment?: boolean;
  reassessmentReason?: string;
  devilsAdvocate?: DevilsAdvocateCritique;
}

export type EvaluationChangeContext =
  | 'initial'
  | 'concept-refinement'
  | 'evidence-update'
  | 'targeted-criterion-reassessment'
  | 'repeated-unchanged-concept';

export interface EvaluationHistoryEntry {
  id: string;
  conceptId: string;
  conceptVersion: number;
  recordedAt: string;
  changeContext: EvaluationChangeContext;
  changeNote?: string;
  targetedCriterionId?: CriterionId;
  modelUsed: string;
  promptVersion?: string;
  rubricVersion: string;
  weightsSnapshot: CriterionWeights;
  evaluation: ConceptEvaluation;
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

export type RefinementMethod = 'auto' | 'guided' | 'manual';
export type RefinementScope = 'optimize' | 'reimagine' | 'strategic-pivot';

export interface ConceptVersion {
  versionNumber: number;
  timestamp: string;
  actor?: 'human' | 'ai';
  editType?: 'initial' | 'ai-refinement' | 'human-edit' | 'collaborative-expansion';
  refinementMethod?: RefinementMethod;
  refinementScope?: RefinementScope;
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
  primaryBrand?: string;
  partnerBrand?: string;
  sessionId?: string;
  briefId?: string;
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

export type AcademicHumanCriterionId =
  | 'originality'
  | 'practicality'
  | 'integrativeDepth'
  | 'briefRelevance';

export type HumanAcademicRatings = Record<AcademicHumanCriterionId, SubcriterionRating>;

export interface HumanBlindEvaluation {
  id: string;
  evaluatorAlias: string;
  evaluatedAt: string;
  blindToTechnique: boolean;
  techniqueRevealedAtEvaluation: boolean;
  criterionRatings: Record<CriterionId, SubcriterionRating>;
  academicRatings?: HumanAcademicRatings;
  academicJustifications?: Partial<Record<AcademicHumanCriterionId, string>>;
  writtenFeedback: string;
  outcomeAssessment: 'successful' | 'mixed' | 'unsuccessful';
}

export type ExperimentScope = 'prompt-only-pilot' | 'full-platform';

export interface ExperimentRun {
  id: string;
  createdAt: string;
  status?: 'success' | 'failed';
  errorMessage?: string;
  durationMs?: number;
  experimentScope?: ExperimentScope;
  comparableConditionNotes?: string;
  ideationMode?: IdeationMode;
  technique: CreativityTechniqueId;
  modelIdentifier: string;
  promptVersion: string;
  rubricVersion?: string;
  groundedResearchEnabled: boolean;
  ideaCountRequested: number;
  repeatGroupId?: string;
  repeatIndex?: number;
  repeatTotal?: number;
  briefId?: string;
  briefVersion?: string;
  rawOutputSnapshot?: string;
  briefSnapshot: BusinessBrief;
  concepts: CollaborationConcept[];
  aiEvaluations?: Record<string, ConceptEvaluation>;
  humanEvaluations: Record<string, HumanBlindEvaluation[]>;
  notes: string;
  usabilityFeedback: string;
  proposedImprovements: string;
  prototypeVersion: string;
}

export interface StandardizedExperimentalBrief {
  schemaVersion: 'collabforgeai-standardized-brief-v1';
  briefId: string;
  version: string;
  title: string;
  notes?: string;
  updatedAt: string;
  brief: BusinessBrief;
}

export interface AnonymizedConceptItem {
  anonId: string;
  conceptName: string;
  partnerBrand: string;
  collaborationType: Exclude<CollaborationType, 'open'>;
  description: string;
  businessObjectiveAddressed: string;
  consumerProblemOrOpportunity: string;
  primaryBrandContribution: string;
  partnerBrandContribution: string;
  targetAudience?: string;
  potentialStrategicValue: string;
  preliminaryRisksAndAssumptions: string[];
}

export interface AnonymizedRatingPack {
  schemaVersion: 'collabforgeai-anonymized-rating-pack-v1';
  packId: string;
  createdAt: string;
  packTitle: string;
  evaluatorInstructions: string;
  briefId?: string;
  briefVersion?: string;
  briefSnapshot: BusinessBrief;
  academicRubricVersion: string;
  concepts: AnonymizedConceptItem[];
}

export interface OrganizerConceptConditionRecord {
  anonId: string;
  runId: string;
  originalConceptId: string;
  ideationMode: IdeationMode;
  technique: CreativityTechniqueId;
  sourceOrigin: 'ai-generated' | 'human-supplied' | 'collaborative';
  modelIdentifier: string;
  promptVersion: string;
  rubricVersion?: string;
  groundedResearchEnabled: boolean;
  experimentScope: ExperimentScope;
  repeatGroupId?: string;
  briefId?: string;
  briefVersion?: string;
}

export interface OrganizerConditionMapping {
  schemaVersion: 'collabforgeai-organizer-mapping-v1';
  packId: string;
  createdAt: string;
  records: OrganizerConceptConditionRecord[];
}

export interface AnonymizedReviewerRatingEntry {
  submissionId: string;
  anonId: string;
  evaluatedAt: string;
  academicRatings: HumanAcademicRatings;
  academicJustifications?: Partial<Record<AcademicHumanCriterionId, string>>;
  writtenFeedback: string;
  outcomeAssessment: 'successful' | 'mixed' | 'unsuccessful';
}

export interface CompletedAnonymizedRatingsExport {
  schemaVersion: 'collabforgeai-completed-anonymized-ratings-v1';
  packId: string;
  exportedAt: string;
  evaluatorAlias: string;
  ratings: AnonymizedReviewerRatingEntry[];
}

export interface ConceptDispersionStats {
  anonId: string;
  conceptName: string;
  partnerBrand: string;
  n: number;
  meanOverall: number | null;
  minOverall: number | null;
  maxOverall: number | null;
  rangeOverall: number | null;
  stdDevOverall: number | null;
  criterionMeans: Record<AcademicHumanCriterionId, number | null>;
  conditionRecord?: OrganizerConceptConditionRecord;
}

export interface ConditionDispersionStats {
  conditionKey: string;
  conditionLabel: string;
  ideationMode: IdeationMode;
  technique: CreativityTechniqueId;
  conceptCount: number;
  ratingCount: number;
  meanOverall: number | null;
  minOverall: number | null;
  maxOverall: number | null;
  rangeOverall: number | null;
  stdDevOverall: number | null;
}

export interface MergedRatingPackAnalysis {
  packId: string;
  packTitle: string;
  totalSubmissions: number;
  uniqueEvaluators: string[];
  duplicatesSkipped: number;
  perConcept: ConceptDispersionStats[];
  perCondition: ConditionDispersionStats[];
  conditionDifferenceRange: number | null;
  dispersionNote: string;
  inferenceCaveat: string;
}

export interface SessionState {
  schemaVersion: string;
  sessionId: string;
  briefId: string;
  committedPrimaryBrand?: string;
  lastUpdated: string;
  activeModule: ModuleId;
  activeStandardizedBrief?: {
    briefId: string;
    version: string;
    title: string;
  };
  brief: BusinessBrief;
  discoveryQuestions: DiscoveryQuestion[];
  brandProfile: BrandIntelligenceProfile | null;
  selectedTechniques: CreativityTechniqueId[];
  techniqueRationale: string;
  suggestedPartner: string;
  concepts: CollaborationConcept[];
  evaluations: Record<string, ConceptEvaluation>;
  evaluationHistory?: Record<string, EvaluationHistoryEntry[]>;
  criterionWeights: CriterionWeights;
  versionHistory: Record<string, ConceptVersion[]>;
  activeConceptId: string | null;
  prototypes: Record<string, ConceptPrototype>;
  experimentRuns: ExperimentRun[];
  reportSummary: string | null;
  isDemoSession?: boolean;
  demoLabel?: string;
  demoGeneratedAt?: string;
}

export interface SavedSessionRecord {
  sessionId: string;
  title: string;
  primaryBrand: string;
  preferredPartner: string;
  savedAt: string;
  conceptCount: number;
  evaluationCount: number;
  isDemoSession?: boolean;
  state: SessionState;
}

export interface ApiErrorPayload {
  error: string;
  code:
    | 'MISSING_API_KEY'
    | 'INVALID_API_KEY'
    | 'BILLING_ERROR'
    | 'RATE_LIMITED'
    | 'QUOTA_EXCEEDED'
    | 'MODEL_UNAVAILABLE'
    | 'TIMEOUT'
    | 'VALIDATION_ERROR'
    | 'MALFORMED_AI_OUTPUT'
    | 'UNAUTHORIZED'
    | 'NETWORK_ERROR'
    | 'ABORTED'
    | 'INTERNAL_ERROR';
  retryable: boolean;
  retryAfterSec?: number;
  details?: string;
}

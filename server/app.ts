import express from 'express';
import { getServerConfig } from './config.ts';
import {
  isTeamProtectionEnabled,
  issueSessionToken,
  requireTeamAccess,
  verifyTeamPasscode,
} from './auth.ts';
import { ApiWorkflowError } from './geminiClient.ts';
import { resolveBrandLogoServer } from './brandLogo.ts';
import { PROMPT_VERSIONS } from './prompts.ts';
import { CRITERION_IDS } from '../src/core/scoring.ts';
import {
  type CollaborativeDraftInput,
  evaluateConcept,
  expandCollaborativeConcept,
  generateCollaborationPortfolio,
  generateCollaborativeQuestions,
  generateConceptPrototype,
  generateDiscoveryQuestions,
  generateReportExecutiveSummary,
  reassessSingleCriterion,
  refineConceptAndReevaluate,
  researchBrandProfile,
  runDevilsAdvocate,
  validateBriefInput,
} from './workflows.ts';
import type {
  BrandIntelligenceProfile,
  CollaborationConcept,
  ConceptEvaluation,
  CreativityTechniqueId,
  CriterionId,
  DiscoveryQuestion,
  PartnerPreferenceMode,
  RefinementMethod,
  RefinementScope,
  RiskTier,
} from '../src/core/types.ts';

export function createApiApp(): express.Express {
  const app = express();
  const config = getServerConfig();

  app.use(express.json({ limit: config.maxBodySize }));

  app.get('/api/health', (_req, res) => {
    const cfg = getServerConfig();
    res.json({
      status: 'ok',
      aiConfigured: Boolean(cfg.geminiApiKey),
      model: cfg.geminiModel,
      teamProtectionEnabled: isTeamProtectionEnabled(),
      promptVersions: PROMPT_VERSIONS,
    });
  });

  app.get('/api/auth/status', (_req, res) => {
    res.json({
      protected: isTeamProtectionEnabled(),
    });
  });

  app.get('/api/brand-logo', async (req, res) => {
    const name = typeof req.query.name === 'string' ? req.query.name.slice(0, 120) : '';
    const domain =
      typeof req.query.domain === 'string' ? req.query.domain.slice(0, 120) : undefined;
    const resolution = await resolveBrandLogoServer(name, domain);
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.json(resolution);
  });

  app.post('/api/auth/verify', (req, res) => {
    if (!isTeamProtectionEnabled()) {
      res.json({ authenticated: true, protected: false });
      return;
    }

    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode : '';
    if (!verifyTeamPasscode(passcode)) {
      res.status(401).json({
        error: 'Invalid team access passcode.',
        code: 'UNAUTHORIZED',
        retryable: false,
      });
      return;
    }

    const token = issueSessionToken();
    res.json({
      authenticated: true,
      protected: true,
      token,
    });
  });

  const parseContextIds = (body: unknown): { sessionId?: string; briefId?: string } => {
    const obj = (body || {}) as Record<string, unknown>;
    const sessionId =
      typeof obj.sessionId === 'string' && obj.sessionId.trim()
        ? obj.sessionId.trim().slice(0, 80)
        : undefined;
    const briefId =
      typeof obj.briefId === 'string' && obj.briefId.trim()
        ? obj.briefId.trim().slice(0, 80)
        : undefined;
    return { sessionId, briefId };
  };

  // Protected AI workflows
  app.post('/api/ai/discovery-questions', requireTeamAccess, async (req, res, next) => {
    try {
      const brief = validateBriefInput(req.body?.brief);
      const { sessionId, briefId } = parseContextIds(req.body);
      const result = await generateDiscoveryQuestions(brief, { sessionId, briefId });
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/ai/brand-research', requireTeamAccess, async (req, res, next) => {
    try {
      const brief = validateBriefInput(req.body?.brief);
      const discoveryQuestions = Array.isArray(req.body?.discoveryQuestions)
        ? (req.body.discoveryQuestions as DiscoveryQuestion[])
        : [];
      const { sessionId, briefId } = parseContextIds(req.body);
      const result = await researchBrandProfile(brief, discoveryQuestions, {
        sessionId,
        briefId,
      });
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/ai/generate-collaborations', requireTeamAccess, async (req, res, next) => {
    try {
      const brief = validateBriefInput(req.body?.brief);
      const { sessionId, briefId } = parseContextIds(req.body);
      const brandProfile = (req.body?.brandProfile || null) as BrandIntelligenceProfile | null;
      const techniques = Array.isArray(req.body?.techniques)
        ? (req.body.techniques as CreativityTechniqueId[])
        : (['adaptive-combined'] as CreativityTechniqueId[]);
      const suggestedPartner =
        typeof req.body?.suggestedPartner === 'string' ? req.body.suggestedPartner : '';
      const partnerPreferenceMode: PartnerPreferenceMode | undefined =
        req.body?.partnerPreferenceMode === 'preferred-only' ||
        req.body?.partnerPreferenceMode === 'explore-alternatives'
          ? req.body.partnerPreferenceMode
          : undefined;
      const count =
        typeof req.body?.count === 'number' && req.body.count >= 1 && req.body.count <= 8
          ? Math.floor(req.body.count)
          : 6;
      const regenerateTier =
        req.body?.regenerateTier === 'Safe' ||
        req.body?.regenerateTier === 'Balanced' ||
        req.body?.regenerateTier === 'Bold'
          ? (req.body.regenerateTier as RiskTier)
          : undefined;
      const excludePartners = Array.isArray(req.body?.excludePartners)
        ? (req.body.excludePartners as string[])
        : [];
      const groundedResearch =
        typeof req.body?.groundedResearch === 'boolean' ? req.body.groundedResearch : true;

      const result = await generateCollaborationPortfolio({
        brief,
        brandProfile,
        techniques,
        suggestedPartner,
        partnerPreferenceMode,
        count,
        regenerateTier,
        excludePartners,
        groundedResearch,
        sessionId,
        briefId,
      });
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/ai/collaborative-questions', requireTeamAccess, async (req, res, next) => {
    try {
      const brief = validateBriefInput(req.body?.brief);
      const { sessionId, briefId } = parseContextIds(req.body);
      const brandProfile = (req.body?.brandProfile || null) as BrandIntelligenceProfile | null;
      const draft = (req.body?.draft || {}) as CollaborativeDraftInput;
      const result = await generateCollaborativeQuestions({
        brief,
        brandProfile,
        draft,
        sessionId,
        briefId,
      });
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/ai/collaborative-expand', requireTeamAccess, async (req, res, next) => {
    try {
      const brief = validateBriefInput(req.body?.brief);
      const { sessionId, briefId } = parseContextIds(req.body);
      const brandProfile = (req.body?.brandProfile || null) as BrandIntelligenceProfile | null;
      const draft = (req.body?.draft || {}) as CollaborativeDraftInput;
      const followUpAnswers = Array.isArray(req.body?.followUpAnswers)
        ? (req.body.followUpAnswers as DiscoveryQuestion[])
        : [];
      const result = await expandCollaborativeConcept({
        brief,
        brandProfile,
        draft,
        followUpAnswers,
        sessionId,
        briefId,
      });
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/ai/evaluate-concept', requireTeamAccess, async (req, res, next) => {
    try {
      const brief = validateBriefInput(req.body?.brief);
      const { sessionId, briefId } = parseContextIds(req.body);
      const brandProfile = (req.body?.brandProfile || null) as BrandIntelligenceProfile | null;
      const concept = req.body?.concept as CollaborationConcept | undefined;
      if (!concept || !concept.conceptName || !concept.partnerBrand) {
        throw new ApiWorkflowError(
          400,
          'VALIDATION_ERROR',
          'A valid collaboration concept with partnerBrand and conceptName is required.',
          false
        );
      }
      const result = await evaluateConcept({
        brief,
        brandProfile,
        concept,
        sessionId,
        briefId,
      });
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/ai/reassess-criterion', requireTeamAccess, async (req, res, next) => {
    try {
      const brief = validateBriefInput(req.body?.brief);
      const { sessionId, briefId } = parseContextIds(req.body);
      const brandProfile = (req.body?.brandProfile || null) as BrandIntelligenceProfile | null;
      const concept = req.body?.concept as CollaborationConcept | undefined;
      const existingEvaluation = req.body?.existingEvaluation as ConceptEvaluation | undefined;
      const criterionId = req.body?.criterionId as CriterionId | undefined;

      if (!concept || !concept.conceptName || !concept.partnerBrand) {
        throw new ApiWorkflowError(
          400,
          'VALIDATION_ERROR',
          'A valid collaboration concept with partnerBrand and conceptName is required.',
          false
        );
      }
      if (!existingEvaluation || !Array.isArray(existingEvaluation.criteria)) {
        throw new ApiWorkflowError(
          400,
          'VALIDATION_ERROR',
          'An existing evaluation is required for single-criterion reassessment.',
          false
        );
      }
      if (!criterionId || !CRITERION_IDS.includes(criterionId)) {
        throw new ApiWorkflowError(
          400,
          'VALIDATION_ERROR',
          'A valid rubric criterionId is required for targeted reassessment.',
          false
        );
      }

      const fetchFreshWebResearch =
        typeof req.body?.fetchFreshWebResearch === 'boolean'
          ? req.body.fetchFreshWebResearch
          : undefined;

      const result = await reassessSingleCriterion({
        brief,
        brandProfile,
        concept,
        existingEvaluation,
        criterionId,
        fetchFreshWebResearch,
        sessionId,
        briefId,
      });
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/ai/devils-advocate', requireTeamAccess, async (req, res, next) => {
    try {
      const brief = validateBriefInput(req.body?.brief);
      const { sessionId, briefId } = parseContextIds(req.body);
      const concept = req.body?.concept as CollaborationConcept | undefined;
      const evaluation = req.body?.evaluation as ConceptEvaluation | undefined;
      if (!concept || !concept.conceptName || !concept.partnerBrand) {
        throw new ApiWorkflowError(
          400,
          'VALIDATION_ERROR',
          'A valid collaboration concept is required for Devil’s Advocate analysis.',
          false
        );
      }
      const result = await runDevilsAdvocate({
        brief,
        concept,
        evaluation,
        sessionId,
        briefId,
      });
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/ai/refine-concept', requireTeamAccess, async (req, res, next) => {
    try {
      const brief = validateBriefInput(req.body?.brief);
      const { sessionId, briefId } = parseContextIds(req.body);
      const brandProfile = (req.body?.brandProfile || null) as BrandIntelligenceProfile | null;
      const concept = req.body?.concept as CollaborationConcept | undefined;
      const previousEvaluation = req.body?.previousEvaluation as ConceptEvaluation | undefined;
      const method: RefinementMethod =
        req.body?.method === 'auto' || req.body?.method === 'manual' ? req.body.method : 'guided';
      const scope: RefinementScope =
        req.body?.scope === 'reimagine' || req.body?.scope === 'strategic-pivot'
          ? req.body.scope
          : 'optimize';
      const selectedWeaknesses = Array.isArray(req.body?.selectedWeaknesses)
        ? (req.body.selectedWeaknesses as string[]).filter((s) => typeof s === 'string')
        : [];
      const feedback = typeof req.body?.feedback === 'string' ? req.body.feedback : '';
      const updatedConstraints =
        typeof req.body?.updatedConstraints === 'string' ? req.body.updatedConstraints : '';
      const allowPartnerPivot = Boolean(req.body?.allowPartnerPivot);

      if (!concept || !concept.conceptName) {
        throw new ApiWorkflowError(
          400,
          'VALIDATION_ERROR',
          'A valid existing concept is required for refinement.',
          false
        );
      }

      const result = await refineConceptAndReevaluate({
        brief,
        brandProfile,
        concept,
        previousEvaluation,
        method,
        scope,
        allowPartnerPivot,
        selectedWeaknesses,
        feedback,
        updatedConstraints,
        sessionId,
        briefId,
      });
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/ai/concept-prototype', requireTeamAccess, async (req, res, next) => {
    try {
      const brief = validateBriefInput(req.body?.brief);
      const { sessionId, briefId } = parseContextIds(req.body);
      const brandProfile = (req.body?.brandProfile || null) as BrandIntelligenceProfile | null;
      const concept = req.body?.concept as CollaborationConcept | undefined;
      const evaluation = req.body?.evaluation as ConceptEvaluation | undefined;
      if (!concept || !concept.conceptName) {
        throw new ApiWorkflowError(
          400,
          'VALIDATION_ERROR',
          'A valid collaboration concept is required to generate a prototype.',
          false
        );
      }
      const result = await generateConceptPrototype({
        brief,
        brandProfile,
        concept,
        evaluation,
        sessionId,
        briefId,
      });
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/ai/report-summary', requireTeamAccess, async (req, res, next) => {
    try {
      const brief = validateBriefInput(req.body?.brief);
      const { sessionId, briefId } = parseContextIds(req.body);
      const concept = req.body?.concept as CollaborationConcept | undefined;
      const evaluation = req.body?.evaluation as ConceptEvaluation | undefined;
      const result = await generateReportExecutiveSummary({
        brief,
        concept,
        evaluation,
        sessionId,
        briefId,
      });
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  // Centralized safe JSON error handler (never leaks keys or stack traces)
  app.use(
    (
      err: unknown,
      _req: express.Request,
      res: express.Response,
      _next: express.NextFunction
    ) => {
      if (err instanceof ApiWorkflowError) {
        res.status(err.statusCode).json(err.payload);
        return;
      }
      const msg =
        err instanceof Error ? err.message : 'An unexpected server error occurred.';
      res.status(500).json({
        error: msg,
        code: 'INTERNAL_ERROR',
        retryable: true,
      });
    }
  );

  return app;
}

import { useEffect, useRef, useState } from 'react';
import { SAMPLE_BUSINESS_BRIEF } from './core/sampleBrief';
import { createSavedDemoSession } from './core/demoSession';
import { applyManualConceptEdit, normalizeConceptProvenance } from './core/conceptLifecycle';
import { createBranchedConceptFromPivot } from './core/refinementRules';
import { appendEvaluationHistory } from './core/evaluationHistory';
import { getActivePreferredPartner } from './core/partnerPreference';
import { RUBRIC_VERSION } from './core/rubric';
import {
  computeBriefFingerprint,
  createSessionId,
  getConceptPrimaryBrand,
  hasSessionStrategicContext,
  initializeFreshSessionForBrand,
  isResponseForActiveSession,
  stampConceptContext,
} from './core/sessionContext';
import type {
  CollaborationConcept,
  ConceptEvaluation,
  ConceptVersion,
  CriterionId,
  EvaluationChangeContext,
  ModuleId,
  PartnerPreferenceMode,
  RefinementMethod,
  RefinementScope,
  SavedSessionRecord,
  SessionState,
  StandardizedExperimentalBrief,
  UserEvidenceItem,
} from './core/types';
import {
  clearSessionStorage,
  createInitialSessionState,
  downloadTextFile,
  loadSessionFromStorage,
  loadSessionHistory,
  migrateSessionState,
  persistSessionInHistory,
  saveSessionToStorage,
  SESSION_SCHEMA_VERSION,
  validateImportedSession,
} from './utils/storage';
import {
  abortRequestsForSession,
  fetchHealthStatus,
  hasAuthToken,
  verifyTeamAccess,
} from './services/apiClient';
import { LandingView } from './components/LandingView';
import { WorkspaceShell } from './components/WorkspaceShell';
import { BrandIntelligenceModule } from './components/modules/BrandIntelligenceModule';
import { CollaborationEngineModule } from './components/modules/CollaborationEngineModule';
import { StrategicEvaluationModule } from './components/modules/StrategicEvaluationModule';
import { IntelligentRefinementModule } from './components/modules/IntelligentRefinementModule';
import { ConceptStudioModule } from './components/modules/ConceptStudioModule';
import { StrategyReportModule } from './components/modules/StrategyReportModule';
import { ExperimentLabModule } from './components/modules/ExperimentLabModule';
import { MethodologyResourceView } from './components/modules/MethodologyResourceView';
import { ScoringRubricResourceView } from './components/modules/ScoringRubricResourceView';

interface DeletedConceptSnapshot {
  concept: CollaborationConcept;
  evaluation?: ConceptEvaluation;
  history?: ConceptVersion[];
  prototype?: SessionState['prototypes'][string];
}

export default function App() {
  const [session, setSession] = useState<SessionState>(() => {
    const saved = loadSessionFromStorage();
    return saved || createInitialSessionState();
  });
  const [sessionHistory, setSessionHistory] = useState<SavedSessionRecord[]>(() =>
    loadSessionHistory()
  );
  const activeSessionIdRef = useRef<string>(session.sessionId);
  activeSessionIdRef.current = session.sessionId;

  const [inWorkspace, setInWorkspace] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('autostart') === '1') return true;
    }
    return false;
  });

  const [hasSavedSession, setHasSavedSession] = useState<boolean>(() =>
    Boolean(loadSessionFromStorage()?.brief?.primaryBrand)
  );
  const [teamProtectionEnabled, setTeamProtectionEnabled] = useState(false);
  const [teamAuthenticated, setTeamAuthenticated] = useState(true);
  const [importNotice, setImportNotice] = useState<string | null>(null);
  const [deletedSnapshot, setDeletedSnapshot] =
    useState<DeletedConceptSnapshot | null>(null);

  useEffect(() => {
    saveSessionToStorage(session);
    const hasMeaningfulState = Boolean(
      session.brief.primaryBrand.trim() ||
        session.concepts.length > 0 ||
        session.experimentRuns.length > 0 ||
        session.brandProfile
    );
    setHasSavedSession(hasMeaningfulState);
    if (hasMeaningfulState) {
      setSessionHistory((prev) => persistSessionInHistory(prev, session));
    }
  }, [session]);

  useEffect(() => {
    fetchHealthStatus()
      .then((health) => {
        setTeamProtectionEnabled(health.teamProtectionEnabled);
        setTeamAuthenticated(!health.teamProtectionEnabled || hasAuthToken());
      })
      .catch(() => {
        // Handled cleanly per-request
      });
  }, []);

  const updateSession = (updater: (prev: SessionState) => SessionState) => {
    setSession((prev) => ({
      ...updater(prev),
      lastUpdated: new Date().toISOString(),
    }));
  };

  const updateSessionForId = (
    expectedSessionId: string,
    updater: (prev: SessionState) => SessionState
  ) => {
    setSession((prev) => {
      if (!isResponseForActiveSession(expectedSessionId, prev.sessionId)) {
        return prev;
      }
      return {
        ...updater(prev),
        lastUpdated: new Date().toISOString(),
      };
    });
  };

  const archiveCurrentSession = (current: SessionState) => {
    if (current.brief.primaryBrand.trim() || hasSessionStrategicContext(current)) {
      setSessionHistory((prev) => persistSessionInHistory(prev, current));
    }
  };

  const handleConfirmPrimaryBrandChange = (nextPrimaryBrand: string) => {
    const trimmed = nextPrimaryBrand.trim();
    if (!trimmed) return;
    const previousBrand =
      session.committedPrimaryBrand || session.brief.primaryBrand || 'Previous brand';
    abortRequestsForSession(session.sessionId);
    archiveCurrentSession(session);
    setDeletedSnapshot(null);

    const freshSession = initializeFreshSessionForBrand({
      nextPrimaryBrand: trimmed,
      schemaVersion: SESSION_SCHEMA_VERSION,
      criterionWeights: session.criterionWeights,
    });
    activeSessionIdRef.current = freshSession.sessionId;
    setSession(freshSession);
    setImportNotice(
      `Previous "${previousBrand}" session preserved in Session History. Initialized a fresh isolated session for "${trimmed}".`
    );
    window.setTimeout(() => setImportNotice(null), 5000);
  };

  const handleSwitchSavedSession = (targetSessionId: string) => {
    if (targetSessionId === session.sessionId) return;
    const record = sessionHistory.find((r) => r.sessionId === targetSessionId);
    if (!record) return;

    abortRequestsForSession(session.sessionId);
    archiveCurrentSession(session);
    setDeletedSnapshot(null);

    const restored = migrateSessionState(
      JSON.parse(JSON.stringify(record.state)) as Partial<SessionState>
    );
    activeSessionIdRef.current = restored.sessionId;
    setSession(restored);
    setInWorkspace(true);
    setImportNotice(`Switched to saved session "${record.title}".`);
    window.setTimeout(() => setImportNotice(null), 3500);
  };

  const handleStartNewBlankSession = () => {
    abortRequestsForSession(session.sessionId);
    archiveCurrentSession(session);
    setDeletedSnapshot(null);
    const blank = createInitialSessionState();
    activeSessionIdRef.current = blank.sessionId;
    setSession(blank);
    setInWorkspace(true);
  };

  const handleLoadSampleBrief = () => {
    abortRequestsForSession(session.sessionId);
    archiveCurrentSession(session);
    setDeletedSnapshot(null);
    const sampleBrief = { ...SAMPLE_BUSINESS_BRIEF };
    const fresh: SessionState = {
      ...createInitialSessionState(),
      sessionId: createSessionId(),
      briefId: computeBriefFingerprint(sampleBrief),
      committedPrimaryBrand: sampleBrief.primaryBrand,
      activeModule: 'brand-intelligence',
      brief: sampleBrief,
      suggestedPartner: getActivePreferredPartner(sampleBrief),
      criterionWeights: { ...session.criterionWeights },
    };
    activeSessionIdRef.current = fresh.sessionId;
    setSession(fresh);
    setInWorkspace(true);
  };

  const handleLoadDemoSession = () => {
    abortRequestsForSession(session.sessionId);
    archiveCurrentSession(session);
    setDeletedSnapshot(null);
    const demo = createSavedDemoSession();
    activeSessionIdRef.current = demo.sessionId;
    setSession(demo);
    setInWorkspace(true);
  };

  const handleExitDemoKeepBrief = () => {
    updateSession((prev) => ({
      ...prev,
      isDemoSession: false,
      demoLabel: undefined,
      demoGeneratedAt: undefined,
    }));
  };

  const handleExportSessionJson = () => {
    const slug = (session.brief.primaryBrand || 'session')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-');
    downloadTextFile(
      `collabforgeai-session-${slug}.json`,
      JSON.stringify(session, null, 2),
      'application/json;charset=utf-8'
    );
  };

  const handleImportSessionJson = (rawText: string) => {
    try {
      const imported = validateImportedSession(rawText);
      abortRequestsForSession(session.sessionId);
      archiveCurrentSession(session);
      setDeletedSnapshot(null);
      activeSessionIdRef.current = imported.sessionId;
      setSession(imported);
      setInWorkspace(true);
      setImportNotice('Session imported successfully.');
      setTimeout(() => setImportNotice(null), 4000);
    } catch (err) {
      setImportNotice(
        err instanceof Error ? err.message : 'Failed to import session JSON.'
      );
    }
  };

  const handleResetSession = () => {
    abortRequestsForSession(session.sessionId);
    archiveCurrentSession(session);
    setDeletedSnapshot(null);
    clearSessionStorage();
    const fresh = createInitialSessionState();
    activeSessionIdRef.current = fresh.sessionId;
    setSession(fresh);
    setHasSavedSession(false);
  };

  const handleUnlockTeamAccess = async (passcode: string) => {
    const res = await verifyTeamAccess(passcode);
    if (res.authenticated) {
      setTeamAuthenticated(true);
    }
  };

  const handleSelectModule = (moduleId: ModuleId) => {
    updateSession((prev) => ({ ...prev, activeModule: moduleId }));
  };

  const handleSaveEvaluation = (
    conceptId: string,
    evaluation: ConceptEvaluation,
    meta?: {
      changeContext?: EvaluationChangeContext;
      changeNote?: string;
      targetedCriterionId?: CriterionId;
    }
  ) => {
    updateSession((prev) => {
      const concept = prev.concepts.find((c) => c.id === conceptId);
      const previousEval = prev.evaluations[conceptId];
      const existingHistory = prev.versionHistory[conceptId] || [];
      let nextHistory = existingHistory;

      if (concept) {
        if (existingHistory.length === 0) {
          nextHistory = [
            {
              versionNumber: concept.versionNumber,
              timestamp: concept.createdAt,
              concept,
              evaluation,
            },
          ];
        } else {
          nextHistory = existingHistory.map((v) =>
            v.versionNumber === concept.versionNumber ? { ...v, evaluation } : v
          );
        }
      }

      const inferredContext: EvaluationChangeContext =
        meta?.changeContext ||
        (meta?.targetedCriterionId
          ? 'targeted-criterion-reassessment'
          : !previousEval || previousEval.criteria.length === 0
            ? 'initial'
            : previousEval.needsReassessment &&
                /user-provided evidence|evidence|source/i.test(
                  previousEval.reassessmentReason || ''
                )
              ? 'evidence-update'
              : previousEval.versionNumber !== evaluation.versionNumber
                ? 'concept-refinement'
                : 'repeated-unchanged-concept');

      const nextEvalSnapshots = appendEvaluationHistory({
        existingHistory: prev.evaluationHistory?.[conceptId] || [],
        previousEvaluation: previousEval,
        newEvaluation: evaluation,
        weights: prev.criterionWeights,
        changeContext: inferredContext,
        changeNote: meta?.changeNote,
        targetedCriterionId: meta?.targetedCriterionId,
      });

      return {
        ...prev,
        evaluations: {
          ...prev.evaluations,
          [conceptId]: evaluation,
        },
        evaluationHistory: {
          ...(prev.evaluationHistory || {}),
          [conceptId]: nextEvalSnapshots,
        },
        versionHistory: {
          ...prev.versionHistory,
          [conceptId]: nextHistory,
        },
      };
    });
  };

  const handleManualEditConcept = (
    conceptId: string,
    updates: Partial<CollaborationConcept>,
    editSummary?: string
  ) => {
    updateSession((prev) => {
      const target = prev.concepts.find((c) => c.id === conceptId);
      if (!target) return prev;
      const { updatedConcept, nextHistory, nextEvaluation } =
        applyManualConceptEdit({
          concept: target,
          updates,
          existingHistory: prev.versionHistory[conceptId] || [],
          existingEvaluation: prev.evaluations[conceptId],
          editSummary,
        });

      return {
        ...prev,
        concepts: prev.concepts.map((c) =>
          c.id === conceptId ? updatedConcept : c
        ),
        evaluations: nextEvaluation
          ? { ...prev.evaluations, [conceptId]: nextEvaluation }
          : prev.evaluations,
        versionHistory: {
          ...prev.versionHistory,
          [conceptId]: nextHistory,
        },
      };
    });
  };

  const handleDeleteConcept = (conceptId: string) => {
    const target = session.concepts.find((c) => c.id === conceptId);
    if (target) {
      setDeletedSnapshot({
        concept: target,
        evaluation: session.evaluations[conceptId],
        history: session.versionHistory[conceptId],
        prototype: session.prototypes[conceptId],
      });
    }
    updateSession((prev) => {
      const remaining = prev.concepts.filter((c) => c.id !== conceptId);
      const nextActive =
        prev.activeConceptId === conceptId
          ? remaining.find((c) => !c.rejected)?.id || null
          : prev.activeConceptId;
      return {
        ...prev,
        concepts: remaining,
        activeConceptId: nextActive,
      };
    });
  };

  const handleRestoreDeletedConcept = () => {
    if (!deletedSnapshot) return;
    const snap = deletedSnapshot;
    setDeletedSnapshot(null);
    updateSession((prev) => {
      const alreadyExists = prev.concepts.some((c) => c.id === snap.concept.id);
      return {
        ...prev,
        concepts: alreadyExists ? prev.concepts : [snap.concept, ...prev.concepts],
        evaluations: snap.evaluation
          ? { ...prev.evaluations, [snap.concept.id]: snap.evaluation }
          : prev.evaluations,
        versionHistory: snap.history
          ? { ...prev.versionHistory, [snap.concept.id]: snap.history }
          : prev.versionHistory,
        prototypes: snap.prototype
          ? { ...prev.prototypes, [snap.concept.id]: snap.prototype }
          : prev.prototypes,
        activeConceptId: prev.activeConceptId || snap.concept.id,
      };
    });
  };

  const handleUpdateConceptUserEvidence = (
    conceptId: string,
    userEvidence: UserEvidenceItem[]
  ) => {
    updateSession((prev) => {
      const existingEval = prev.evaluations[conceptId];
      const nextConcepts = prev.concepts.map((c) => {
        if (c.id !== conceptId) return c;
        const normalized = normalizeConceptProvenance(c);
        return {
          ...normalized,
          userEvidence,
          contributions: [
            ...(normalized.contributions || []),
            {
              id: `contrib-ev-${Date.now().toString(36)}`,
              actor: 'human' as const,
              mode: normalized.ideationMode,
              action: 'user-evidence-updated',
              summary: `Updated user-provided evidence (${userEvidence.length} item${userEvidence.length === 1 ? '' : 's'}).`,
              timestamp: new Date().toISOString(),
            },
          ],
        };
      });

      return {
        ...prev,
        concepts: nextConcepts,
        evaluations: existingEval
          ? {
              ...prev.evaluations,
              [conceptId]: {
                ...existingEval,
                needsReassessment: true,
                reassessmentReason:
                  'User-provided evidence, source URLs, or strategic insights were modified after this evaluation was completed. Re-run evaluation to incorporate the updated evidence.',
              },
            }
          : prev.evaluations,
      };
    });
  };

  const handleApplyRefinement = (params: {
    conceptId: string;
    refinedConcept: CollaborationConcept;
    newEvaluation: ConceptEvaluation;
    feedbackApplied: string;
    changeSummary: string;
    whyChanged: string;
    strategicTradeOffs: string[];
    evidenceVsConceptChanges: string;
    actor?: 'human' | 'ai';
    editType?: ConceptVersion['editType'];
    refinementMethod?: RefinementMethod;
    refinementScope?: RefinementScope;
  }) => {
    updateSession((prev) => {
      const originalConcept = prev.concepts.find((c) => c.id === params.conceptId);
      const existingHistory = prev.versionHistory[params.conceptId] || [];
      const baseHistory: ConceptVersion[] =
        existingHistory.length > 0
          ? existingHistory
          : originalConcept
            ? [
                {
                  versionNumber: originalConcept.versionNumber,
                  timestamp: originalConcept.createdAt,
                  actor:
                    originalConcept.sourceOrigin === 'human-supplied' ? 'human' : 'ai',
                  editType: 'initial',
                  concept: originalConcept,
                  evaluation: prev.evaluations[params.conceptId],
                },
              ]
            : [];

      const actor = params.actor || 'ai';
      const editType = params.editType || 'ai-refinement';
      const now = new Date().toISOString();

      const mergedRefined = normalizeConceptProvenance({
        ...params.refinedConcept,
        contributions: [
          ...(originalConcept?.contributions || []),
          {
            id: `contrib-ref-${Date.now().toString(36)}`,
            actor,
            mode: originalConcept?.ideationMode,
            action: editType,
            summary: params.changeSummary || 'Refined concept and re-evaluated.',
            timestamp: now,
          },
        ],
      });

      const newEntry: ConceptVersion = {
        versionNumber: mergedRefined.versionNumber,
        timestamp: now,
        actor,
        editType,
        refinementMethod: params.refinementMethod,
        refinementScope: params.refinementScope,
        feedbackApplied: params.feedbackApplied,
        changeSummary: params.changeSummary,
        whyChanged: params.whyChanged,
        strategicTradeOffs: params.strategicTradeOffs,
        evidenceVsConceptChanges: params.evidenceVsConceptChanges,
        concept: mergedRefined,
        evaluation: params.newEvaluation,
      };

      const nextEvalSnapshots = appendEvaluationHistory({
        existingHistory: prev.evaluationHistory?.[params.conceptId] || [],
        previousEvaluation: prev.evaluations[params.conceptId],
        newEvaluation: params.newEvaluation,
        weights: prev.criterionWeights,
        changeContext: 'concept-refinement',
        changeNote: params.changeSummary || 'Evaluated after concept refinement.',
      });

      return {
        ...prev,
        concepts: prev.concepts.map((c) =>
          c.id === params.conceptId ? mergedRefined : c
        ),
        evaluations: {
          ...prev.evaluations,
          [params.conceptId]: params.newEvaluation,
        },
        evaluationHistory: {
          ...(prev.evaluationHistory || {}),
          [params.conceptId]: nextEvalSnapshots,
        },
        versionHistory: {
          ...prev.versionHistory,
          [params.conceptId]: [...baseHistory, newEntry],
        },
      };
    });
  };

  const handleBranchPivotConcept = (params: {
    originalConceptId: string;
    pivotedConcept: CollaborationConcept;
    newEvaluation: ConceptEvaluation;
    feedbackApplied: string;
    changeSummary: string;
    whyChanged: string;
    strategicTradeOffs: string[];
    evidenceVsConceptChanges: string;
  }) => {
    updateSession((prev) => {
      const original = prev.concepts.find((c) => c.id === params.originalConceptId);
      if (!original) return prev;
      const branched = stampConceptContext(
        createBranchedConceptFromPivot({
          originalConcept: original,
          pivotedConcept: params.pivotedConcept,
          rationaleSummary: params.changeSummary,
        }),
        {
          brief: original.briefSnapshot || prev.brief,
          sessionId: original.sessionId || prev.sessionId,
          briefId: original.briefId || prev.briefId,
        }
      );
      const branchedEval: ConceptEvaluation = {
        ...params.newEvaluation,
        conceptId: branched.id,
        primaryBrand: getConceptPrimaryBrand(branched, prev.brief.primaryBrand),
        partnerBrand: branched.partnerBrand,
        sessionId: branched.sessionId || prev.sessionId,
        briefId: branched.briefId || prev.briefId,
        versionNumber: branched.versionNumber,
      };
      const initialEntry: ConceptVersion = {
        versionNumber: 1,
        timestamp: branched.createdAt,
        actor: 'ai',
        editType: 'ai-refinement',
        refinementMethod: 'guided',
        refinementScope: 'strategic-pivot',
        feedbackApplied: params.feedbackApplied,
        changeSummary: params.changeSummary,
        whyChanged: params.whyChanged,
        strategicTradeOffs: params.strategicTradeOffs,
        evidenceVsConceptChanges: params.evidenceVsConceptChanges,
        concept: branched,
        evaluation: branchedEval,
      };

      return {
        ...prev,
        concepts: [branched, ...prev.concepts],
        evaluations: {
          ...prev.evaluations,
          [branched.id]: branchedEval,
        },
        versionHistory: {
          ...prev.versionHistory,
          [branched.id]: [initialEntry],
        },
        activeConceptId: branched.id,
      };
    });
  };

  if (!inWorkspace) {
    return (
      <LandingView
        hasExistingSession={hasSavedSession}
        onStartWorkspace={() => {
          updateSession((prev) => ({
            ...prev,
            activeModule: 'brand-intelligence',
          }));
          setInWorkspace(true);
        }}
        onResumeSession={() => setInWorkspace(true)}
        onLoadSampleBrief={handleLoadSampleBrief}
        onLoadDemoSession={handleLoadDemoSession}
        onImportSessionJson={handleImportSessionJson}
        onOpenExperimentLab={() => {
          updateSession((prev) => ({
            ...prev,
            activeModule: 'experiment-lab',
          }));
          setInWorkspace(true);
        }}
      />
    );
  }

  return (
    <WorkspaceShell
      session={session}
      sessionHistory={sessionHistory}
      onSwitchSession={handleSwitchSavedSession}
      onStartNewSession={handleStartNewBlankSession}
      onSelectModule={handleSelectModule}
      onGoHome={() => setInWorkspace(false)}
      onLoadSampleBrief={handleLoadSampleBrief}
      onLoadDemoSession={handleLoadDemoSession}
      onExitDemoKeepBrief={handleExitDemoKeepBrief}
      onExportSessionJson={handleExportSessionJson}
      onImportSessionJson={handleImportSessionJson}
      onResetSession={handleResetSession}
      teamProtectionEnabled={teamProtectionEnabled}
      teamAuthenticated={teamAuthenticated}
      onUnlockTeamAccess={handleUnlockTeamAccess}
    >
      {importNotice && (
        <div
          data-testid="session-notice-banner"
          className="mb-6 border border-[var(--cf-gold)] bg-[var(--cf-surface)] px-4 py-3 text-xs text-[var(--cf-text)]"
        >
          {importNotice}
        </div>
      )}

      {session.activeModule === 'brand-intelligence' && (
        <BrandIntelligenceModule
          sessionId={session.sessionId}
          briefId={session.briefId}
          hasExistingContext={hasSessionStrategicContext(session)}
          committedPrimaryBrand={
            session.committedPrimaryBrand || session.brief.primaryBrand
          }
          onConfirmPrimaryBrandChange={handleConfirmPrimaryBrandChange}
          brief={session.brief}
          discoveryQuestions={session.discoveryQuestions}
          brandProfile={session.brandProfile}
          onUpdateBrief={(brief) => {
            const expectedId = session.sessionId;
            updateSessionForId(expectedId, (prev) => ({
              ...prev,
              brief,
              briefId: computeBriefFingerprint(brief),
              committedPrimaryBrand: hasSessionStrategicContext(prev)
                ? prev.committedPrimaryBrand || prev.brief.primaryBrand
                : brief.primaryBrand.trim() || prev.committedPrimaryBrand,
              suggestedPartner: getActivePreferredPartner(brief),
            }));
          }}
          onUpdateQuestions={(discoveryQuestions) => {
            const expectedId = session.sessionId;
            updateSessionForId(expectedId, (prev) => ({
              ...prev,
              committedPrimaryBrand:
                prev.committedPrimaryBrand || prev.brief.primaryBrand.trim() || undefined,
              discoveryQuestions,
            }));
          }}
          onUpdateProfile={(brandProfile) => {
            const expectedId = session.sessionId;
            updateSessionForId(expectedId, (prev) => ({
              ...prev,
              committedPrimaryBrand:
                prev.committedPrimaryBrand || prev.brief.primaryBrand.trim() || undefined,
              brandProfile: brandProfile
                ? {
                    ...brandProfile,
                    primaryBrand:
                      brandProfile.primaryBrand || prev.brief.primaryBrand.trim() || undefined,
                    sessionId: brandProfile.sessionId || prev.sessionId,
                    briefId: brandProfile.briefId || prev.briefId,
                  }
                : null,
            }));
          }}
          onProceedToIdeation={() => handleSelectModule('collaboration-engine')}
          onGoHome={() => setInWorkspace(false)}
          onLoadSampleBrief={handleLoadSampleBrief}
          onLoadDemoSession={handleLoadDemoSession}
        />
      )}

      {session.activeModule === 'collaboration-engine' && (
        <CollaborationEngineModule
          sessionId={session.sessionId}
          briefId={session.briefId}
          versionHistory={session.versionHistory}
          brief={session.brief}
          brandProfile={session.brandProfile}
          selectedTechniques={session.selectedTechniques}
          techniqueRationale={session.techniqueRationale}
          suggestedPartner={session.suggestedPartner}
          concepts={session.concepts}
          evaluations={session.evaluations}
          evaluatedIds={new Set(Object.keys(session.evaluations))}
          deletedConceptName={deletedSnapshot?.concept.conceptName}
          onRestoreDeletedConcept={handleRestoreDeletedConcept}
          onDismissDeletedConcept={() => setDeletedSnapshot(null)}
          onUpdateTechniqueState={(
            selectedTechniques,
            techniqueRationale,
            suggestedPartner
          ) => {
            const expectedId = session.sessionId;
            updateSessionForId(expectedId, (prev) => ({
              ...prev,
              selectedTechniques,
              techniqueRationale,
              suggestedPartner,
            }));
          }}
          onUpdatePartnerPreference={(
            preferredPartner: string,
            mode: PartnerPreferenceMode
          ) => {
            const expectedId = session.sessionId;
            updateSessionForId(expectedId, (prev) => {
              const trimmed = preferredPartner.trim();
              const nextBrief = {
                ...prev.brief,
                preferredPartner,
                preferredPartnerUnknown: trimmed.length === 0,
                preferredPartnerMode: mode,
              };
              return {
                ...prev,
                suggestedPartner: trimmed,
                brief: nextBrief,
                briefId: computeBriefFingerprint(nextBrief),
              };
            });
          }}
          onUpdateConcepts={(concepts) => {
            const expectedId = session.sessionId;
            updateSessionForId(expectedId, (prev) => {
              const stamped = concepts.map((c) =>
                stampConceptContext(normalizeConceptProvenance(c), {
                  brief: prev.brief,
                  sessionId: prev.sessionId,
                  briefId: prev.briefId,
                })
              );
              return {
                ...prev,
                committedPrimaryBrand:
                  prev.committedPrimaryBrand || prev.brief.primaryBrand.trim() || undefined,
                concepts: stamped,
                activeConceptId:
                  prev.activeConceptId &&
                  stamped.some((c) => c.id === prev.activeConceptId && !c.rejected)
                    ? prev.activeConceptId
                    : stamped.find((c) => !c.rejected)?.id || null,
              };
            });
          }}
          onManualEditConcept={handleManualEditConcept}
          onDeleteConcept={handleDeleteConcept}
          onSelectForEvaluation={(conceptId) =>
            updateSession((prev) => ({
              ...prev,
              activeConceptId: conceptId,
              activeModule: 'strategic-evaluation',
            }))
          }
          onSelectForRefinement={(conceptId) =>
            updateSession((prev) => ({
              ...prev,
              activeConceptId: conceptId,
              activeModule: 'intelligent-refinement',
            }))
          }
          onSelectForStudio={(conceptId) =>
            updateSession((prev) => ({
              ...prev,
              activeConceptId: conceptId,
              activeModule: 'concept-studio',
            }))
          }
          onGoToBrandIntelligence={() =>
            handleSelectModule('brand-intelligence')
          }
          onProceedToEvaluation={() => {
            updateSession((prev) => {
              const firstActive =
                prev.concepts.find((c) => c.id === prev.activeConceptId && !c.rejected) ||
                prev.concepts.find((c) => !c.rejected);
              return {
                ...prev,
                activeConceptId: firstActive?.id || prev.activeConceptId,
                activeModule: 'strategic-evaluation',
              };
            });
          }}
          onLoadDemoSession={handleLoadDemoSession}
        />
      )}

      {session.activeModule === 'strategic-evaluation' && (
        <StrategicEvaluationModule
          sessionId={session.sessionId}
          briefId={session.briefId}
          brief={session.brief}
          brandProfile={session.brandProfile}
          concepts={session.concepts}
          activeConceptId={session.activeConceptId}
          evaluations={session.evaluations}
          evaluationHistory={session.evaluationHistory || {}}
          weights={session.criterionWeights}
          onSelectActiveConcept={(activeConceptId) =>
            updateSession((prev) => ({ ...prev, activeConceptId }))
          }
          onSaveEvaluation={handleSaveEvaluation}
          onSaveDevilsAdvocate={(conceptId, critique) => {
            const expectedId = session.sessionId;
            updateSessionForId(expectedId, (prev) => {
              const existing = prev.evaluations[conceptId];
              const concept = prev.concepts.find((c) => c.id === conceptId);
              if (existing) {
                return {
                  ...prev,
                  evaluations: {
                    ...prev.evaluations,
                    [conceptId]: { ...existing, devilsAdvocate: critique },
                  },
                };
              }
              return {
                ...prev,
                evaluations: {
                  ...prev.evaluations,
                  [conceptId]: {
                    conceptId,
                    primaryBrand: getConceptPrimaryBrand(
                      concept,
                      prev.brief.primaryBrand
                    ),
                    partnerBrand: concept?.partnerBrand,
                    sessionId: concept?.sessionId || prev.sessionId,
                    briefId: concept?.briefId || prev.briefId,
                    versionNumber: concept?.versionNumber || 1,
                    evaluatedAt: new Date().toISOString(),
                    modelUsed: critique.modelUsed,
                    rubricVersion: RUBRIC_VERSION,
                    criteria: [],
                    confidence: {
                      level: 'Insufficient Evidence',
                      explanation:
                        'Devil’s Advocate adversarial pass completed; run formal 18-subcriterion evaluation to score criteria.',
                      evidenceQualityNotes: `${critique.sources.length} adversarial source(s) retrieved.`,
                    },
                    strategicStrengths: [],
                    strategicWeaknesses: [],
                    recommendedValidationSteps: [],
                    sources: critique.sources,
                    devilsAdvocate: critique,
                  },
                },
              };
            });
          }}
          onUpdateConceptUserEvidence={handleUpdateConceptUserEvidence}
          onUpdateWeights={(criterionWeights) =>
            updateSession((prev) => ({ ...prev, criterionWeights }))
          }
          onGoToRefinement={() => handleSelectModule('intelligent-refinement')}
          onGoToStudio={() => handleSelectModule('concept-studio')}
          onGoToIdeation={() => handleSelectModule('collaboration-engine')}
          onLoadDemoSession={handleLoadDemoSession}
        />
      )}

      {session.activeModule === 'intelligent-refinement' && (
        <IntelligentRefinementModule
          sessionId={session.sessionId}
          briefId={session.briefId}
          brief={session.brief}
          brandProfile={session.brandProfile}
          concepts={session.concepts}
          activeConceptId={session.activeConceptId}
          evaluations={session.evaluations}
          weights={session.criterionWeights}
          versionHistory={session.versionHistory}
          onSelectActiveConcept={(activeConceptId) =>
            updateSession((prev) => ({ ...prev, activeConceptId }))
          }
          onApplyRefinement={handleApplyRefinement}
          onBranchPivotConcept={handleBranchPivotConcept}
          onManualEditConcept={handleManualEditConcept}
          onGoToEvaluation={() => handleSelectModule('strategic-evaluation')}
          onGoToStudio={() => handleSelectModule('concept-studio')}
          onGoToIdeation={() => handleSelectModule('collaboration-engine')}
          onLoadDemoSession={handleLoadDemoSession}
        />
      )}

      {session.activeModule === 'concept-studio' && (
        <ConceptStudioModule
          sessionId={session.sessionId}
          briefId={session.briefId}
          brief={session.brief}
          brandProfile={session.brandProfile}
          concepts={session.concepts}
          activeConceptId={session.activeConceptId}
          evaluations={session.evaluations}
          prototypes={session.prototypes}
          onSelectActiveConcept={(activeConceptId) =>
            updateSession((prev) => ({ ...prev, activeConceptId }))
          }
          onSavePrototype={(conceptId, prototype) => {
            const expectedId = session.sessionId;
            updateSessionForId(expectedId, (prev) => ({
              ...prev,
              prototypes: { ...prev.prototypes, [conceptId]: prototype },
            }));
          }}
          onGoToRefinement={() => handleSelectModule('intelligent-refinement')}
          onGoToReport={() => handleSelectModule('strategy-report')}
          onGoToIdeation={() => handleSelectModule('collaboration-engine')}
          onLoadDemoSession={handleLoadDemoSession}
        />
      )}

      {session.activeModule === 'strategy-report' && (
        <StrategyReportModule
          session={session}
          onSaveReportSummary={(reportSummary) => {
            const expectedId = session.sessionId;
            updateSessionForId(expectedId, (prev) => ({ ...prev, reportSummary }));
          }}
          onExportSessionJson={handleExportSessionJson}
          onGoToStudio={() => handleSelectModule('concept-studio')}
          onOpenExperimentLab={() => handleSelectModule('experiment-lab')}
          onLoadDemoSession={handleLoadDemoSession}
        />
      )}

      {session.activeModule === 'experiment-lab' && (
        <ExperimentLabModule
          brief={session.brief}
          activeStandardizedBrief={session.activeStandardizedBrief}
          brandProfile={session.brandProfile}
          experimentRuns={session.experimentRuns}
          workspaceConcepts={session.concepts}
          workspaceEvaluations={session.evaluations}
          onApplyStandardizedBrief={(stdBrief: StandardizedExperimentalBrief) => {
            abortRequestsForSession(session.sessionId);
            archiveCurrentSession(session);
            const nextBrief = { ...stdBrief.brief };
            const fresh: SessionState = {
              ...createInitialSessionState(),
              sessionId: createSessionId(),
              briefId: computeBriefFingerprint(nextBrief),
              committedPrimaryBrand: nextBrief.primaryBrand,
              activeModule: 'experiment-lab',
              brief: nextBrief,
              suggestedPartner: getActivePreferredPartner(nextBrief),
              activeStandardizedBrief: {
                briefId: stdBrief.briefId,
                version: stdBrief.version,
                title: stdBrief.title,
              },
              experimentRuns: session.experimentRuns,
              criterionWeights: { ...session.criterionWeights },
            };
            activeSessionIdRef.current = fresh.sessionId;
            setSession(fresh);
          }}
          onClearStandardizedBrief={() =>
            updateSession((prev) => ({
              ...prev,
              activeStandardizedBrief: undefined,
            }))
          }
          onAddExperimentRun={(run) =>
            updateSession((prev) => ({
              ...prev,
              experimentRuns: [run, ...prev.experimentRuns],
            }))
          }
          onUpdateExperimentRun={(updated) =>
            updateSession((prev) => ({
              ...prev,
              experimentRuns: prev.experimentRuns.map((r) =>
                r.id === updated.id ? updated : r
              ),
            }))
          }
          onReplaceExperimentRuns={(experimentRuns) =>
            updateSession((prev) => ({ ...prev, experimentRuns }))
          }
          onGoToIdeation={() => handleSelectModule('collaboration-engine')}
          onGoToReport={() => handleSelectModule('strategy-report')}
          onLoadDemoSession={handleLoadDemoSession}
        />
      )}

      {session.activeModule === 'methodology' && (
        <MethodologyResourceView
          onGoToDiscover={() => handleSelectModule('brand-intelligence')}
          onGoToIdeate={() => handleSelectModule('collaboration-engine')}
          onGoToScoringRubric={() => handleSelectModule('scoring-rubric')}
        />
      )}

      {session.activeModule === 'scoring-rubric' && (
        <ScoringRubricResourceView
          onGoToEvaluate={() => handleSelectModule('strategic-evaluation')}
          onGoToMethodology={() => handleSelectModule('methodology')}
        />
      )}
    </WorkspaceShell>
  );
}

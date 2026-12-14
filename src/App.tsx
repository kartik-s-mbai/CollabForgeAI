import { useEffect, useState } from 'react';
import { SAMPLE_BUSINESS_BRIEF } from './core/sampleBrief';
import { createSavedDemoSession } from './core/demoSession';
import { applyManualConceptEdit, normalizeConceptProvenance } from './core/conceptLifecycle';
import { createBranchedConceptFromPivot } from './core/refinementRules';
import { appendEvaluationHistory } from './core/evaluationHistory';
import { getActivePreferredPartner } from './core/partnerPreference';
import { RUBRIC_VERSION } from './core/rubric';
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
  SessionState,
  StandardizedExperimentalBrief,
  UserEvidenceItem,
} from './core/types';
import {
  clearSessionStorage,
  createInitialSessionState,
  downloadTextFile,
  loadSessionFromStorage,
  saveSessionToStorage,
  validateImportedSession,
} from './utils/storage';
import {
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
    setHasSavedSession(
      Boolean(
        session.brief.primaryBrand ||
          session.concepts.length > 0 ||
          session.experimentRuns.length > 0
      )
    );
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

  const handleLoadSampleBrief = () => {
    setDeletedSnapshot(null);
    updateSession((prev) => ({
      ...prev,
      activeModule: 'brand-intelligence',
      brief: { ...SAMPLE_BUSINESS_BRIEF },
      activeStandardizedBrief: undefined,
      discoveryQuestions: [],
      brandProfile: null,
      isDemoSession: false,
      demoLabel: undefined,
      demoGeneratedAt: undefined,
    }));
    setInWorkspace(true);
  };

  const handleLoadDemoSession = () => {
    setDeletedSnapshot(null);
    const demo = createSavedDemoSession();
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
      setDeletedSnapshot(null);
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
    setDeletedSnapshot(null);
    clearSessionStorage();
    setSession(createInitialSessionState());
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
      const branched = createBranchedConceptFromPivot({
        originalConcept: original,
        pivotedConcept: params.pivotedConcept,
        rationaleSummary: params.changeSummary,
      });
      const branchedEval: ConceptEvaluation = {
        ...params.newEvaluation,
        conceptId: branched.id,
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
        <div className="mb-6 border border-[var(--cf-gold)] bg-[var(--cf-surface)] px-4 py-3 text-xs text-[var(--cf-text)]">
          {importNotice}
        </div>
      )}

      {session.activeModule === 'brand-intelligence' && (
        <BrandIntelligenceModule
          brief={session.brief}
          discoveryQuestions={session.discoveryQuestions}
          brandProfile={session.brandProfile}
          onUpdateBrief={(brief) =>
            updateSession((prev) => ({
              ...prev,
              brief,
              suggestedPartner: getActivePreferredPartner(brief),
            }))
          }
          onUpdateQuestions={(discoveryQuestions) =>
            updateSession((prev) => ({ ...prev, discoveryQuestions }))
          }
          onUpdateProfile={(brandProfile) =>
            updateSession((prev) => ({ ...prev, brandProfile }))
          }
          onProceedToIdeation={() => handleSelectModule('collaboration-engine')}
          onGoHome={() => setInWorkspace(false)}
          onLoadSampleBrief={handleLoadSampleBrief}
          onLoadDemoSession={handleLoadDemoSession}
        />
      )}

      {session.activeModule === 'collaboration-engine' && (
        <CollaborationEngineModule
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
          ) =>
            updateSession((prev) => ({
              ...prev,
              selectedTechniques,
              techniqueRationale,
              suggestedPartner,
            }))
          }
          onUpdatePartnerPreference={(
            preferredPartner: string,
            mode: PartnerPreferenceMode
          ) =>
            updateSession((prev) => {
              const trimmed = preferredPartner.trim();
              return {
                ...prev,
                suggestedPartner: trimmed,
                brief: {
                  ...prev.brief,
                  preferredPartner,
                  preferredPartnerUnknown: trimmed.length === 0,
                  preferredPartnerMode: mode,
                },
              };
            })
          }
          onUpdateConcepts={(concepts) =>
            updateSession((prev) => ({
              ...prev,
              concepts: concepts.map(normalizeConceptProvenance),
              activeConceptId:
                prev.activeConceptId &&
                concepts.some((c) => c.id === prev.activeConceptId && !c.rejected)
                  ? prev.activeConceptId
                  : concepts.find((c) => !c.rejected)?.id || null,
            }))
          }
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
          onSaveDevilsAdvocate={(conceptId, critique) =>
            updateSession((prev) => {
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
            })
          }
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
          brief={session.brief}
          brandProfile={session.brandProfile}
          concepts={session.concepts}
          activeConceptId={session.activeConceptId}
          evaluations={session.evaluations}
          prototypes={session.prototypes}
          onSelectActiveConcept={(activeConceptId) =>
            updateSession((prev) => ({ ...prev, activeConceptId }))
          }
          onSavePrototype={(conceptId, prototype) =>
            updateSession((prev) => ({
              ...prev,
              prototypes: { ...prev.prototypes, [conceptId]: prototype },
            }))
          }
          onGoToRefinement={() => handleSelectModule('intelligent-refinement')}
          onGoToReport={() => handleSelectModule('strategy-report')}
          onGoToIdeation={() => handleSelectModule('collaboration-engine')}
          onLoadDemoSession={handleLoadDemoSession}
        />
      )}

      {session.activeModule === 'strategy-report' && (
        <StrategyReportModule
          session={session}
          onSaveReportSummary={(reportSummary) =>
            updateSession((prev) => ({ ...prev, reportSummary }))
          }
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
          onApplyStandardizedBrief={(stdBrief: StandardizedExperimentalBrief) =>
            updateSession((prev) => ({
              ...prev,
              brief: { ...stdBrief.brief },
              activeStandardizedBrief: {
                briefId: stdBrief.briefId,
                version: stdBrief.version,
                title: stdBrief.title,
              },
              discoveryQuestions: [],
              brandProfile: null,
              isDemoSession: false,
              demoLabel: undefined,
              demoGeneratedAt: undefined,
            }))
          }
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

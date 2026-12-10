import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Download,
  Eye,
  EyeOff,
  FileCheck,
  Lock,
  Package,
  Upload,
} from 'lucide-react';
import {
  BLIND_INFERENCE_CAVEAT,
  createAnonymizedRatingPack,
  DISPERSION_DISCIPLINE_NOTE,
  mergeAnonymizedRatings,
  validateCompletedRatingsJson,
  validateOrganizerMappingJson,
  validateRatingPackJson,
} from '../../core/experimentPacks';
import { HUMAN_ACADEMIC_EVALUATION_RUBRIC, TECHNIQUE_METADATA } from '../../core/rubric';
import type {
  AcademicHumanCriterionId,
  AnonymizedRatingPack,
  AnonymizedReviewerRatingEntry,
  CompletedAnonymizedRatingsExport,
  ExperimentRun,
  HumanAcademicRatings,
  MergedRatingPackAnalysis,
  OrganizerConditionMapping,
  SubcriterionRating,
} from '../../core/types';
import { downloadTextFile } from '../../utils/storage';
import { AutoGrowTextarea } from '../WorkflowChrome';

interface ExperimentBlindPacksPanelProps {
  experimentRuns: ExperimentRun[];
}

type PackSubMode = 'export' | 'review' | 'merge';

interface DraftReviewerConceptRating {
  academicRatings: HumanAcademicRatings;
  academicJustifications: Partial<Record<AcademicHumanCriterionId, string>>;
  writtenFeedback: string;
  outcomeAssessment: 'successful' | 'mixed' | 'unsuccessful';
  saved: boolean;
}

const DEFAULT_DRAFT: DraftReviewerConceptRating = {
  academicRatings: {
    originality: 2,
    practicality: 2,
    integrativeDepth: 2,
    briefRelevance: 2,
  },
  academicJustifications: {},
  writtenFeedback: '',
  outcomeAssessment: 'mixed',
  saved: false,
};

export function ExperimentBlindPacksPanel({
  experimentRuns,
}: ExperimentBlindPacksPanelProps) {
  const [subMode, setSubMode] = useState<PackSubMode>('export');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // 1. Organizer Export state
  const completedRuns = useMemo(
    () => experimentRuns.filter((r) => r.status !== 'failed' && r.concepts.length > 0),
    [experimentRuns]
  );
  const [selectedRunIds, setSelectedRunIds] = useState<string[]>([]);
  const [packTitle, setPackTitle] = useState('');
  const [evaluatorInstructions, setEvaluatorInstructions] = useState(
    'Score each anonymized concept strictly against the Business Brief on the 4-criterion academic rubric (0 to 4 or N/A). Do not attempt to guess which ideation method generated each concept.'
  );
  const [generatedBundle, setGeneratedBundle] = useState<{
    pack: AnonymizedRatingPack;
    mapping: OrganizerConditionMapping;
  } | null>(null);

  // 2. Standalone Reviewer Mode state
  const reviewPackInputRef = useRef<HTMLInputElement | null>(null);
  const [loadedReviewPack, setLoadedReviewPack] = useState<AnonymizedRatingPack | null>(
    null
  );
  const [reviewerAlias, setReviewerAlias] = useState('Reviewer-1');
  const [reviewerDrafts, setReviewerDrafts] = useState<
    Record<string, DraftReviewerConceptRating>
  >({});

  // 3. Organizer Merge state
  const mergePackInputRef = useRef<HTMLInputElement | null>(null);
  const mergeMappingInputRef = useRef<HTMLInputElement | null>(null);
  const mergeCompletedInputRef = useRef<HTMLInputElement | null>(null);
  const [mergePack, setMergePack] = useState<AnonymizedRatingPack | null>(null);
  const [mergeMapping, setMergeMapping] = useState<OrganizerConditionMapping | null>(null);
  const [mergeCompletedFiles, setMergeCompletedFiles] = useState<
    CompletedAnonymizedRatingsExport[]
  >([]);
  const [revealConditions, setRevealConditions] = useState(false);

  const toggleRunSelection = (runId: string) => {
    setSelectedRunIds((prev) =>
      prev.includes(runId) ? prev.filter((id) => id !== runId) : [...prev, runId]
    );
  };

  const handleGeneratePack = () => {
    setErrorMsg(null);
    setStatusMsg(null);
    const chosen = completedRuns.filter((r) => selectedRunIds.includes(r.id));
    if (chosen.length === 0) {
      setErrorMsg('Select at least one completed run containing concepts to build a rating pack.');
      return;
    }
    try {
      const result = createAnonymizedRatingPack({
        runs: chosen,
        packTitle: packTitle.trim() || undefined,
        evaluatorInstructions: evaluatorInstructions.trim() || undefined,
      });
      setGeneratedBundle(result);
      setStatusMsg(
        `Generated pack ${result.pack.packId} with ${result.pack.concepts.length} shuffled anonymized concepts (ANON-1 to ANON-${result.pack.concepts.length}). Download the Rating Pack for reviewers and keep the Organizer Mapping file separate.`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    }
  };

  const handleLoadReviewPackFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const text = await file.text();
      const pack = validateRatingPackJson(text);
      setLoadedReviewPack(pack);
      const initialDrafts: Record<string, DraftReviewerConceptRating> = {};
      for (const c of pack.concepts) {
        initialDrafts[c.anonId] = {
          academicRatings: { ...DEFAULT_DRAFT.academicRatings },
          academicJustifications: {},
          writtenFeedback: '',
          outcomeAssessment: 'mixed',
          saved: false,
        };
      }
      setReviewerDrafts(initialDrafts);
      setStatusMsg(
        `Loaded anonymized rating pack "${pack.packTitle}" (${pack.concepts.length} concepts). Generation origins and AI scores are stripped.`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    }
  };

  const updateReviewerDraft = (
    anonId: string,
    updater: (prev: DraftReviewerConceptRating) => DraftReviewerConceptRating
  ) => {
    setReviewerDrafts((prev) => ({
      ...prev,
      [anonId]: updater(prev[anonId] || { ...DEFAULT_DRAFT }),
    }));
  };

  const handleExportCompletedRatings = () => {
    if (!loadedReviewPack) return;
    setErrorMsg(null);
    const alias = reviewerAlias.trim() || 'Reviewer';
    const now = new Date().toISOString();
    const ratings: AnonymizedReviewerRatingEntry[] = loadedReviewPack.concepts.map((c) => {
      const draft = reviewerDrafts[c.anonId] || DEFAULT_DRAFT;
      const cleanedJust: Partial<Record<AcademicHumanCriterionId, string>> = {};
      for (const crit of HUMAN_ACADEMIC_EVALUATION_RUBRIC) {
        const txt = draft.academicJustifications[crit.id]?.trim();
        if (txt) cleanedJust[crit.id] = txt;
      }
      return {
        submissionId: `${loadedReviewPack.packId}::${alias.toLowerCase()}::${c.anonId}`,
        anonId: c.anonId,
        evaluatedAt: now,
        academicRatings: { ...draft.academicRatings },
        ...(Object.keys(cleanedJust).length > 0
          ? { academicJustifications: cleanedJust }
          : {}),
        writtenFeedback: draft.writtenFeedback.trim(),
        outcomeAssessment: draft.outcomeAssessment,
      };
    });

    const payload: CompletedAnonymizedRatingsExport = {
      schemaVersion: 'collabforgeai-completed-anonymized-ratings-v1',
      packId: loadedReviewPack.packId,
      exportedAt: now,
      evaluatorAlias: alias,
      ratings,
    };

    downloadTextFile(
      `collabforgeai-completed-ratings-${loadedReviewPack.packId}-${alias.toLowerCase().replace(/[^a-z0-9-_]+/g, '-')}.json`,
      JSON.stringify(payload, null, 2),
      'application/json;charset=utf-8'
    );
    setStatusMsg(
      `Exported ${ratings.length} completed blind ratings for ${alias}. Send this JSON file to the experiment organizer for merging.`
    );
  };

  const handleUploadMergePack = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMsg(null);
    try {
      const pack = validateRatingPackJson(await file.text());
      setMergePack(pack);
      setStatusMsg(`Loaded Rating Pack "${pack.packTitle}" (${pack.packId}) for merge.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    }
  };

  const handleUploadMergeMapping = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMsg(null);
    try {
      const mapping = validateOrganizerMappingJson(await file.text());
      setMergeMapping(mapping);
      setStatusMsg(
        `Loaded Organizer Condition Mapping (${mapping.records.length} concept records). Conditions remain hidden until you toggle Reveal Generation Conditions.`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    }
  };

  const handleUploadCompletedFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;
    setErrorMsg(null);
    try {
      const parsedList: CompletedAnonymizedRatingsExport[] = [];
      for (const file of files) {
        parsedList.push(validateCompletedRatingsJson(await file.text()));
      }
      setMergeCompletedFiles((prev) => [...prev, ...parsedList]);
      setStatusMsg(`Added ${parsedList.length} completed reviewer rating file(s).`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    }
  };

  const { mergedAnalysis, mergeError }: {
    mergedAnalysis: MergedRatingPackAnalysis | null;
    mergeError: string | null;
  } = useMemo(() => {
    if (!mergePack || mergeCompletedFiles.length === 0) {
      return { mergedAnalysis: null, mergeError: null };
    }
    try {
      const analysis = mergeAnonymizedRatings({
        pack: mergePack,
        mapping: mergeMapping,
        completedExports: mergeCompletedFiles,
        revealConditions: Boolean(mergeMapping && revealConditions),
      });
      return { mergedAnalysis: analysis, mergeError: null };
    } catch (err) {
      return {
        mergedAnalysis: null,
        mergeError: err instanceof Error ? err.message : String(err),
      };
    }
  }, [mergePack, mergeMapping, mergeCompletedFiles, revealConditions]);

  const ratedDraftCount = loadedReviewPack
    ? loadedReviewPack.concepts.filter((c) => reviewerDrafts[c.anonId]?.saved).length
    : 0;

  return (
    <div className="space-y-5" data-testid="blind-rating-packs-panel">
      {/* Sub-mode Switcher */}
      <section className="border border-[var(--cf-border)] bg-[var(--cf-surface)] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--cf-border)] pb-4">
          <div className="space-y-1">
            <h2 className="font-serif text-2xl font-medium text-[var(--cf-text)]">
              Cross-Browser Anonymized Rating Packs
            </h2>
            <p className="text-xs text-[var(--cf-text-secondary)]">
              Run genuine multi-evaluator blind studies without accounts or a database: export a stripped pack, let reviewers rate independently in any browser, and merge results with descriptive dispersion statistics.
            </p>
          </div>
          <div
            role="tablist"
            aria-label="Blind rating pack workflow"
            className="flex flex-wrap items-center gap-1 border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] p-1"
          >
            {(
              [
                { id: 'export' as const, label: 'A. Organizer Export' },
                { id: 'review' as const, label: 'B. Standalone Reviewer Mode' },
                { id: 'merge' as const, label: 'C. Organizer Merge & Stats' },
              ]
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={subMode === tab.id}
                onClick={() => {
                  setSubMode(tab.id);
                  setErrorMsg(null);
                }}
                className={`px-3 py-1.5 text-xs transition-colors whitespace-nowrap ${
                  subMode === tab.id
                    ? 'bg-[var(--cf-gold)] text-[var(--cf-gold-on-bg)] font-semibold'
                    : 'text-[var(--cf-text-secondary)] hover:text-[var(--cf-text)]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] px-4 py-2.5 text-[11px] text-[var(--cf-text-muted)]">
          {BLIND_INFERENCE_CAVEAT}
        </div>

        {errorMsg && (
          <div className="border border-[var(--cf-danger-border)] bg-[var(--cf-danger-bg)] px-4 py-2.5 text-xs text-[var(--cf-danger-text)]">
            {errorMsg}
          </div>
        )}
        {statusMsg && (
          <div
            role="status"
            className="border border-[var(--cf-ok-border)] bg-[var(--cf-ok-bg)] px-4 py-2.5 text-xs text-[var(--cf-ok-text)]"
          >
            {statusMsg}
          </div>
        )}

        {/* SUB-MODE A: ORGANIZER EXPORT */}
        {subMode === 'export' && (
          <div className="space-y-4 text-xs">
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-1.5">
                <label htmlFor="pack-title" className="block font-medium text-[var(--cf-text)]">
                  Pack Title (Optional)
                </label>
                <input
                  id="pack-title"
                  type="text"
                  value={packTitle}
                  onChange={(e) => setPackTitle(e.target.value)}
                  placeholder="e.g., Cohort A Blind Comparison Pack"
                  className="w-full border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] px-3 py-2 text-[var(--cf-text)]"
                />
              </div>
              <div className="space-y-1.5">
                <label
                  htmlFor="pack-instructions"
                  className="block font-medium text-[var(--cf-text)]"
                >
                  Evaluator Instructions
                </label>
                <input
                  id="pack-instructions"
                  type="text"
                  value={evaluatorInstructions}
                  onChange={(e) => setEvaluatorInstructions(e.target.value)}
                  className="w-full border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] px-3 py-2 text-[var(--cf-text)]"
                />
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-medium text-[var(--cf-text)]">
                  Select Completed Experiment Runs to Pool &amp; Shuffle ({selectedRunIds.length}/
                  {completedRuns.length} selected)
                </span>
                {completedRuns.length > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedRunIds(
                        selectedRunIds.length === completedRuns.length
                          ? []
                          : completedRuns.map((r) => r.id)
                      )
                    }
                    className="text-[11px] text-[var(--cf-gold-text)] hover:underline"
                  >
                    {selectedRunIds.length === completedRuns.length
                      ? 'Clear Selection'
                      : 'Select All Completed Runs'}
                  </button>
                )}
              </div>

              {completedRuns.length === 0 ? (
                <div className="border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] p-5 text-[var(--cf-text-muted)]">
                  No completed runs with concepts yet. Execute or log runs in Tab 1 first, then return here to generate an anonymized rating pack.
                </div>
              ) : (
                <div className="grid gap-2.5 md:grid-cols-2">
                  {completedRuns.map((run) => {
                    const checked = selectedRunIds.includes(run.id);
                    return (
                      <button
                        key={run.id}
                        type="button"
                        onClick={() => toggleRunSelection(run.id)}
                        className={`border p-3.5 text-left transition-colors space-y-1 ${
                          checked
                            ? 'border-[var(--cf-gold)] bg-[var(--cf-gold)]/10'
                            : 'border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] hover:border-[var(--cf-gold)]/60'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-medium text-[var(--cf-text)]">
                            {TECHNIQUE_METADATA[run.technique]?.label || run.technique}
                          </span>
                          <span className="inline-flex items-center gap-1 font-mono text-[11px] text-[var(--cf-gold-text)]">
                            {checked && <Check className="h-3.5 w-3.5" />}
                            {run.concepts.length} concepts
                          </span>
                        </div>
                        <div className="font-mono text-[11px] text-[var(--cf-text-muted)]">
                          {run.id} · {run.briefSnapshot.primaryBrand}
                          {run.briefId ? ` · ${run.briefId}@${run.briefVersion || 'v1'}` : ''}
                          {run.repeatIndex && run.repeatTotal
                            ? ` · Repeat ${run.repeatIndex}/${run.repeatTotal}`
                            : ''}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-end gap-3">
              <button
                type="button"
                disabled={selectedRunIds.length === 0}
                onClick={handleGeneratePack}
                className="inline-flex items-center gap-2 bg-[var(--cf-gold)] px-5 py-2.5 text-xs font-semibold uppercase tracking-wider text-[var(--cf-gold-on-bg)] hover:bg-[var(--cf-gold-hover)] disabled:opacity-40"
              >
                <Package className="h-3.5 w-3.5" />
                Build Anonymized Rating Pack &amp; Mapping
              </button>
            </div>

            {generatedBundle && (
              <div className="border border-[var(--cf-gold)] bg-[var(--cf-surface-subtle)] p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-[11px] uppercase tracking-wider text-[var(--cf-gold-text)] font-semibold">
                      Ready for Separate Download
                    </div>
                    <div className="font-serif text-lg text-[var(--cf-text)]">
                      {generatedBundle.pack.packTitle} ({generatedBundle.pack.concepts.length}{' '}
                      concepts)
                    </div>
                  </div>
                  <span className="font-mono text-[11px] text-[var(--cf-text-muted)]">
                    Pack ID: {generatedBundle.pack.packId}
                  </span>
                </div>

                <div className="grid gap-3 md:grid-cols-2">
                  <div className="border border-[var(--cf-border)] bg-[var(--cf-surface)] p-4 space-y-2">
                    <div className="font-medium text-[var(--cf-text)]">
                      1. Share With Blind Reviewers
                    </div>
                    <p className="text-[11px] text-[var(--cf-text-muted)]">
                      Contains randomized ANON-1..N concept texts, Business Brief, and 4-criterion academic rubric only. Ideation mode, creativity technique, model ID, prompt version, and AI scores are stripped.
                    </p>
                    <button
                      type="button"
                      onClick={() =>
                        downloadTextFile(
                          `collabforgeai-rating-pack-${generatedBundle.pack.packId}.json`,
                          JSON.stringify(generatedBundle.pack, null, 2),
                          'application/json;charset=utf-8'
                        )
                      }
                      className="inline-flex items-center gap-1.5 bg-[var(--cf-gold)] px-4 py-2 text-xs font-semibold text-[var(--cf-gold-on-bg)] hover:bg-[var(--cf-gold-hover)]"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Download Anonymized Rating Pack JSON
                    </button>
                  </div>

                  <div className="border border-[var(--cf-warn-border)] bg-[var(--cf-warn-bg)] p-4 space-y-2">
                    <div className="font-medium text-[var(--cf-warn-text)] flex items-center gap-1.5">
                      <Lock className="h-3.5 w-3.5" />
                      2. Keep Private (Organizer Condition Mapping)
                    </div>
                    <p className="text-[11px] text-[var(--cf-text-muted)]">
                      Maps each ANON-ID back to run ID, ideation mode, creativity technique, model, and brief version. Never share this file with blind evaluators before scoring concludes.
                    </p>
                    <button
                      type="button"
                      onClick={() =>
                        downloadTextFile(
                          `collabforgeai-organizer-mapping-${generatedBundle.mapping.packId}.json`,
                          JSON.stringify(generatedBundle.mapping, null, 2),
                          'application/json;charset=utf-8'
                        )
                      }
                      className="inline-flex items-center gap-1.5 border border-[var(--cf-gold)] bg-[var(--cf-surface)] px-4 py-2 text-xs font-medium text-[var(--cf-gold-text)] hover:bg-[var(--cf-gold)]/10"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Download Organizer Mapping JSON
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* SUB-MODE B: STANDALONE REVIEWER MODE */}
        {subMode === 'review' && (
          <div className="space-y-4 text-xs">
            <input
              ref={reviewPackInputRef}
              type="file"
              accept="application/json,.json"
              onChange={handleLoadReviewPackFile}
              className="hidden"
              aria-label="Import Anonymized Rating Pack JSON"
            />

            <div className="border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-0.5">
                <div className="font-medium text-[var(--cf-text)]">
                  Standalone Blind Reviewer Workspace (Works in Any Browser)
                </div>
                <p className="text-[var(--cf-text-muted)]">
                  Import ONLY the Anonymized Rating Pack JSON sent by the organizer. Score each concept and export your Completed Ratings JSON.
                </p>
              </div>
              <button
                type="button"
                onClick={() => reviewPackInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 bg-[var(--cf-gold)] px-4 py-2 text-xs font-semibold text-[var(--cf-gold-on-bg)] hover:bg-[var(--cf-gold-hover)]"
              >
                <Upload className="h-3.5 w-3.5" />
                Import Anonymized Rating Pack JSON
              </button>
            </div>

            {loadedReviewPack && (
              <div className="space-y-5">
                {/* Brief & Reviewer Alias */}
                <div className="border border-[var(--cf-gold)]/60 bg-[var(--cf-surface-subtle)] p-4 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--cf-border)] pb-3">
                    <div className="space-y-1">
                      <div className="font-serif text-xl text-[var(--cf-text)]">
                        {loadedReviewPack.packTitle}
                      </div>
                      <p className="text-[var(--cf-text-secondary)]">
                        {loadedReviewPack.evaluatorInstructions}
                      </p>
                    </div>
                    <div className="space-y-1">
                      <label
                        htmlFor="standalone-reviewer-alias"
                        className="block text-[11px] font-medium text-[var(--cf-gold-text)]"
                      >
                        Your Evaluator Alias
                      </label>
                      <input
                        id="standalone-reviewer-alias"
                        type="text"
                        value={reviewerAlias}
                        onChange={(e) => setReviewerAlias(e.target.value)}
                        placeholder="e.g., Reviewer-B"
                        className="border border-[var(--cf-border)] bg-[var(--cf-surface)] px-3 py-1.5 text-xs text-[var(--cf-text)]"
                      />
                    </div>
                  </div>

                  <div className="grid gap-3 md:grid-cols-3 text-[11px]">
                    <div>
                      <span className="font-medium text-[var(--cf-text)]">Focal Brand: </span>
                      <span className="text-[var(--cf-text-secondary)]">
                        {loadedReviewPack.briefSnapshot.primaryBrand}
                      </span>
                    </div>
                    <div className="md:col-span-2">
                      <span className="font-medium text-[var(--cf-text)]">Objective: </span>
                      <span className="text-[var(--cf-text-secondary)]">
                        {loadedReviewPack.briefSnapshot.businessObjective}
                      </span>
                    </div>
                    <div>
                      <span className="font-medium text-[var(--cf-text)]">Risk &amp; Budget: </span>
                      <span className="text-[var(--cf-text-secondary)]">
                        {loadedReviewPack.briefSnapshot.riskTolerance} ·{' '}
                        {loadedReviewPack.briefSnapshot.budgetRange || 'Open'}
                      </span>
                    </div>
                    <div className="md:col-span-2">
                      <span className="font-medium text-[var(--cf-text)]">Constraints: </span>
                      <span className="text-[var(--cf-text-secondary)]">
                        {loadedReviewPack.briefSnapshot.brandValuesAndConstraints || 'None noted'}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Concept Cards for Blind Rating */}
                <div className="space-y-4">
                  {loadedReviewPack.concepts.map((concept) => {
                    const draft = reviewerDrafts[concept.anonId] || DEFAULT_DRAFT;
                    return (
                      <article
                        key={concept.anonId}
                        className="border border-[var(--cf-border)] bg-[var(--cf-surface)] p-5 space-y-4"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[var(--cf-border)] pb-3">
                          <div className="space-y-1">
                            <div className="font-mono text-[11px] font-semibold text-[var(--cf-gold-text)]">
                              {concept.anonId} · Partner: {concept.partnerBrand} ·{' '}
                              {concept.collaborationType}
                            </div>
                            <h3 className="font-serif text-xl text-[var(--cf-text)]">
                              {concept.conceptName}
                            </h3>
                          </div>
                          {draft.saved && (
                            <span className="inline-flex items-center gap-1 border border-[var(--cf-ok-border)] bg-[var(--cf-ok-bg)] px-2 py-0.5 text-[11px] text-[var(--cf-ok-text)]">
                              <Check className="h-3 w-3" />
                              Marked Reviewed
                            </span>
                          )}
                        </div>

                        <p className="text-xs leading-relaxed text-[var(--cf-text)]">
                          {concept.description}
                        </p>

                        <div className="grid gap-3 md:grid-cols-2 text-[11px] bg-[var(--cf-surface-subtle)] border border-[var(--cf-border)] p-3">
                          <div>
                            <span className="font-medium text-[var(--cf-text)]">
                              Primary Brand Contribution:{' '}
                            </span>
                            <span className="text-[var(--cf-text-secondary)]">
                              {concept.primaryBrandContribution}
                            </span>
                          </div>
                          <div>
                            <span className="font-medium text-[var(--cf-text)]">
                              Partner Contribution:{' '}
                            </span>
                            <span className="text-[var(--cf-text-secondary)]">
                              {concept.partnerBrandContribution}
                            </span>
                          </div>
                          <div>
                            <span className="font-medium text-[var(--cf-text)]">
                              Consumer Opportunity:{' '}
                            </span>
                            <span className="text-[var(--cf-text-secondary)]">
                              {concept.consumerProblemOrOpportunity}
                            </span>
                          </div>
                          <div>
                            <span className="font-medium text-[var(--cf-text)]">
                              Strategic Value:{' '}
                            </span>
                            <span className="text-[var(--cf-text-secondary)]">
                              {concept.potentialStrategicValue}
                            </span>
                          </div>
                        </div>

                        {/* 4 Academic Criteria */}
                        <div className="grid gap-3 md:grid-cols-2">
                          {HUMAN_ACADEMIC_EVALUATION_RUBRIC.map((crit) => {
                            const val = draft.academicRatings[crit.id];
                            const anchorKey =
                              val === null
                                ? 'NA'
                                : (String(val) as '0' | '1' | '2' | '3' | '4');
                            return (
                              <div
                                key={crit.id}
                                className="border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] p-3 space-y-1.5"
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <div>
                                    <div className="font-semibold text-[var(--cf-text)]">
                                      {crit.label}
                                    </div>
                                    <div className="text-[11px] text-[var(--cf-text-muted)]">
                                      {crit.description}
                                    </div>
                                  </div>
                                  <select
                                    aria-label={`${concept.anonId} ${crit.label}`}
                                    value={val === null ? 'NA' : String(val)}
                                    onChange={(e) => {
                                      const raw = e.target.value;
                                      updateReviewerDraft(concept.anonId, (prev) => ({
                                        ...prev,
                                        saved: true,
                                        academicRatings: {
                                          ...prev.academicRatings,
                                          [crit.id]:
                                            raw === 'NA'
                                              ? null
                                              : (Number(raw) as SubcriterionRating),
                                        },
                                      }));
                                    }}
                                    className="border border-[var(--cf-border)] bg-[var(--cf-surface)] px-2 py-1 text-xs text-[var(--cf-text)] shrink-0"
                                  >
                                    <option value="0">0: Fails</option>
                                    <option value="1">1: Weak</option>
                                    <option value="2">2: Moderate</option>
                                    <option value="3">3: Strong</option>
                                    <option value="4">4: Exemplary</option>
                                    <option value="NA">N/A</option>
                                  </select>
                                </div>
                                <div className="text-[11px] text-[var(--cf-gold-soft-text)]">
                                  Anchor ({anchorKey}): {crit.anchors[anchorKey]}
                                </div>
                                <input
                                  type="text"
                                  value={draft.academicJustifications[crit.id] || ''}
                                  onChange={(e) =>
                                    updateReviewerDraft(concept.anonId, (prev) => ({
                                      ...prev,
                                      saved: true,
                                      academicJustifications: {
                                        ...prev.academicJustifications,
                                        [crit.id]: e.target.value,
                                      },
                                    }))
                                  }
                                  placeholder={`Short justification for ${crit.label}...`}
                                  className="w-full border border-[var(--cf-border)] bg-[var(--cf-surface)] px-2.5 py-1 text-xs text-[var(--cf-text)]"
                                />
                              </div>
                            );
                          })}
                        </div>

                        <div className="grid gap-3 md:grid-cols-3">
                          <div className="md:col-span-2 space-y-1">
                            <label className="block text-[11px] font-medium text-[var(--cf-text)]">
                              Written Critique / Failure Modes
                            </label>
                            <AutoGrowTextarea
                              minRows={1}
                              value={draft.writtenFeedback}
                              onChange={(e) =>
                                updateReviewerDraft(concept.anonId, (prev) => ({
                                  ...prev,
                                  saved: true,
                                  writtenFeedback: e.target.value,
                                }))
                              }
                              placeholder="Note strengths, partner substitutability, or execution concerns..."
                              className="w-full border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] p-2 text-xs text-[var(--cf-text)]"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="block text-[11px] font-medium text-[var(--cf-text)]">
                              Overall Outcome
                            </label>
                            <select
                              value={draft.outcomeAssessment}
                              onChange={(e) =>
                                updateReviewerDraft(concept.anonId, (prev) => ({
                                  ...prev,
                                  saved: true,
                                  outcomeAssessment: e.target.value as
                                    | 'successful'
                                    | 'mixed'
                                    | 'unsuccessful',
                                }))
                              }
                              className="w-full border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] px-2.5 py-2 text-xs text-[var(--cf-text)]"
                            >
                              <option value="successful">Successful Output</option>
                              <option value="mixed">Mixed / Needs Refinement</option>
                              <option value="unsuccessful">Unsuccessful Output</option>
                            </select>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--cf-border)] pt-4">
                  <span className="text-[var(--cf-text-muted)]">
                    {ratedDraftCount} of {loadedReviewPack.concepts.length} concept(s) modified
                    in this review session.
                  </span>
                  <button
                    type="button"
                    onClick={handleExportCompletedRatings}
                    className="inline-flex items-center gap-2 bg-[var(--cf-gold)] px-5 py-2.5 text-xs font-semibold uppercase tracking-wider text-[var(--cf-gold-on-bg)] hover:bg-[var(--cf-gold-hover)]"
                  >
                    <FileCheck className="h-3.5 w-3.5" />
                    Export Completed Ratings JSON
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* SUB-MODE C: ORGANIZER MERGE & DISPERSION ANALYSIS */}
        {subMode === 'merge' && (
          <div className="space-y-5 text-xs">
            <input
              ref={mergePackInputRef}
              type="file"
              accept="application/json,.json"
              onChange={handleUploadMergePack}
              className="hidden"
              aria-label="Upload Rating Pack JSON for Merge"
            />
            <input
              ref={mergeMappingInputRef}
              type="file"
              accept="application/json,.json"
              onChange={handleUploadMergeMapping}
              className="hidden"
              aria-label="Upload Organizer Mapping JSON for Merge"
            />
            <input
              ref={mergeCompletedInputRef}
              type="file"
              accept="application/json,.json"
              multiple
              onChange={handleUploadCompletedFiles}
              className="hidden"
              aria-label="Upload Completed Ratings JSON files"
            />

            <div className="grid gap-3 md:grid-cols-3">
              <div className="border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] p-4 space-y-2">
                <div className="font-medium text-[var(--cf-text)]">
                  1. Rating Pack JSON (Required)
                </div>
                <p className="text-[11px] text-[var(--cf-text-muted)]">
                  {mergePack
                    ? `Loaded: ${mergePack.packTitle} (${mergePack.concepts.length} concepts)`
                    : 'Upload the original anonymized rating pack JSON.'}
                </p>
                <button
                  type="button"
                  onClick={() => mergePackInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 border border-[var(--cf-gold)] bg-[var(--cf-surface)] px-3 py-1.5 text-[11px] text-[var(--cf-gold-text)] hover:bg-[var(--cf-gold)]/10"
                >
                  <Upload className="h-3.5 w-3.5" />
                  {mergePack ? 'Replace Pack JSON' : 'Upload Pack JSON'}
                </button>
              </div>

              <div className="border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] p-4 space-y-2">
                <div className="font-medium text-[var(--cf-text)]">
                  2. Completed Ratings JSONs ({mergeCompletedFiles.length})
                </div>
                <p className="text-[11px] text-[var(--cf-text-muted)]">
                  {mergeCompletedFiles.length > 0
                    ? `Loaded reviewers: ${mergeCompletedFiles.map((f) => f.evaluatorAlias).join(', ')}`
                    : 'Upload 1 or more reviewer exports (duplicates deduplicated automatically).'}
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => mergeCompletedInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 bg-[var(--cf-gold)] px-3 py-1.5 text-[11px] font-semibold text-[var(--cf-gold-on-bg)]"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    Add Completed Ratings
                  </button>
                  {mergeCompletedFiles.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setMergeCompletedFiles([])}
                      className="border border-[var(--cf-border)] px-2.5 py-1.5 text-[11px] text-[var(--cf-text-muted)]"
                    >
                      Clear
                    </button>
                  )}
                </div>
              </div>

              <div className="border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] p-4 space-y-2">
                <div className="font-medium text-[var(--cf-text)]">
                  3. Organizer Mapping (Optional)
                </div>
                <p className="text-[11px] text-[var(--cf-text-muted)]">
                  {mergeMapping
                    ? `Loaded mapping for ${mergeMapping.packId} (${mergeMapping.records.length} concepts).`
                    : 'Upload only when ready to unblind generation conditions.'}
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => mergeMappingInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 border border-[var(--cf-border)] bg-[var(--cf-surface)] px-3 py-1.5 text-[11px] text-[var(--cf-text)] hover:border-[var(--cf-gold)]"
                  >
                    <Upload className="h-3.5 w-3.5 text-[var(--cf-gold-text)]" />
                    {mergeMapping ? 'Replace Mapping' : 'Upload Mapping JSON'}
                  </button>
                  {mergeMapping && (
                    <button
                      type="button"
                      onClick={() => setRevealConditions((v) => !v)}
                      className={`inline-flex items-center gap-1.5 border px-3 py-1.5 text-[11px] ${
                        revealConditions
                          ? 'border-[var(--cf-gold)] bg-[var(--cf-gold)]/15 text-[var(--cf-gold-text)] font-medium'
                          : 'border-[var(--cf-border)] bg-[var(--cf-surface)] text-[var(--cf-text-secondary)]'
                      }`}
                    >
                      {revealConditions ? (
                        <Eye className="h-3.5 w-3.5" />
                      ) : (
                        <EyeOff className="h-3.5 w-3.5" />
                      )}
                      {revealConditions
                        ? 'Conditions Revealed'
                        : 'Reveal Generation Conditions'}
                    </button>
                  )}
                </div>
              </div>
            </div>

            {mergeError && (
              <div className="border border-[var(--cf-danger-border)] bg-[var(--cf-danger-bg)] px-4 py-3 text-[var(--cf-danger-text)] flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>{mergeError}</span>
              </div>
            )}

            {mergedAnalysis && (
              <div className="space-y-5">
                {/* Summary Strip */}
                <div className="grid gap-3 sm:grid-cols-4 border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] p-4">
                  <div>
                    <div className="text-[10px] uppercase tracking-wider text-[var(--cf-text-muted)]">
                      Unique Evaluators
                    </div>
                    <div className="font-mono text-lg text-[var(--cf-text)] mt-0.5">
                      {mergedAnalysis.uniqueEvaluators.length}
                    </div>
                    <div className="text-[11px] text-[var(--cf-text-muted)]">
                      {mergedAnalysis.uniqueEvaluators.join(', ')}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] uppercase tracking-wider text-[var(--cf-text-muted)]">
                      Merged Concept Ratings
                    </div>
                    <div className="font-mono text-lg text-[var(--cf-gold-text)] mt-0.5">
                      {mergedAnalysis.totalSubmissions}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] uppercase tracking-wider text-[var(--cf-text-muted)]">
                      Duplicates Skipped
                    </div>
                    <div className="font-mono text-lg text-[var(--cf-text)] mt-0.5">
                      {mergedAnalysis.duplicatesSkipped}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] uppercase tracking-wider text-[var(--cf-text-muted)]">
                      Condition Status
                    </div>
                    <div className="text-xs font-medium text-[var(--cf-gold-text)] mt-1">
                      {revealConditions && mergeMapping
                        ? 'Unblinded (Conditions Shown)'
                        : 'Blind (Conditions Concealed)'}
                    </div>
                  </div>
                </div>

                {/* Dispersion Discipline Notice */}
                <div className="border border-[var(--cf-warn-border)] bg-[var(--cf-warn-bg)] px-4 py-2.5 text-[11px] text-[var(--cf-warn-text)]">
                  {DISPERSION_DISCIPLINE_NOTE}
                </div>

                {/* Per-Concept Descriptive Dispersion */}
                <div className="overflow-x-auto border border-[var(--cf-border)] bg-[var(--cf-surface)] p-4 space-y-3">
                  <h3 className="font-serif text-lg text-[var(--cf-text)]">
                    Per-Concept Descriptive Dispersion (0 to 4 Academic Scale)
                  </h3>
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-[var(--cf-border)] text-[var(--cf-text-muted)]">
                        <th className="py-2 pr-3">Anon ID &amp; Concept</th>
                        {revealConditions && mergeMapping && (
                          <th className="py-2 px-3">Revealed Condition</th>
                        )}
                        <th className="py-2 px-2 text-right">n</th>
                        <th className="py-2 px-2 text-right">Mean</th>
                        <th className="py-2 px-2 text-right">Min to Max</th>
                        <th className="py-2 px-2 text-right">Range</th>
                        <th className="py-2 px-2 text-right">Sample SD</th>
                        <th className="py-2 pl-2 text-right">Orig / Prac / Depth / Rel</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--cf-border)]">
                      {mergedAnalysis.perConcept.map((row) => (
                        <tr key={row.anonId}>
                          <td className="py-2.5 pr-3">
                            <div className="font-medium text-[var(--cf-text)]">
                              <span className="font-mono text-[var(--cf-gold-text)] mr-1.5">
                                {row.anonId}
                              </span>
                              {row.conceptName}
                            </div>
                            <div className="text-[11px] text-[var(--cf-text-muted)]">
                              Partner: {row.partnerBrand}
                            </div>
                          </td>
                          {revealConditions && mergeMapping && (
                            <td className="py-2.5 px-3 text-[11px] text-[var(--cf-gold-soft-text)]">
                              {row.conditionRecord
                                ? `${row.conditionRecord.ideationMode} / ${
                                    TECHNIQUE_METADATA[row.conditionRecord.technique]?.shortLabel ||
                                    row.conditionRecord.technique
                                  }`
                                : 'Unmapped'}
                            </td>
                          )}
                          <td className="py-2.5 px-2 text-right font-mono tabular-nums text-[var(--cf-text-muted)]">
                            {row.n}
                          </td>
                          <td className="py-2.5 px-2 text-right font-mono tabular-nums font-medium text-[var(--cf-gold-text)]">
                            {row.meanOverall !== null ? row.meanOverall.toFixed(2) : '-'}
                          </td>
                          <td className="py-2.5 px-2 text-right font-mono tabular-nums text-[var(--cf-text-secondary)]">
                            {row.minOverall !== null && row.maxOverall !== null
                              ? `${row.minOverall.toFixed(2)} to ${row.maxOverall.toFixed(2)}`
                              : '-'}
                          </td>
                          <td className="py-2.5 px-2 text-right font-mono tabular-nums text-[var(--cf-text-muted)]">
                            {row.rangeOverall !== null ? row.rangeOverall.toFixed(2) : '-'}
                          </td>
                          <td className="py-2.5 px-2 text-right font-mono tabular-nums text-[var(--cf-text-muted)]">
                            {row.stdDevOverall !== null ? row.stdDevOverall.toFixed(2) : '-'}
                          </td>
                          <td className="py-2.5 pl-2 text-right font-mono tabular-nums text-[11px] text-[var(--cf-text-secondary)]">
                            {[
                              row.criterionMeans.originality,
                              row.criterionMeans.practicality,
                              row.criterionMeans.integrativeDepth,
                              row.criterionMeans.briefRelevance,
                            ]
                              .map((v) => (v !== null ? v.toFixed(1) : '-'))
                              .join(' / ')}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Per-Condition Dispersion (only when revealed) */}
                {revealConditions && mergeMapping && mergedAnalysis.perCondition.length > 0 && (
                  <div className="overflow-x-auto border border-[var(--cf-gold)]/60 bg-[var(--cf-surface)] p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="font-serif text-lg text-[var(--cf-text)]">
                        Unblinded Per-Condition Descriptive Dispersion
                      </h3>
                      {mergedAnalysis.conditionDifferenceRange !== null && (
                        <span className="font-mono text-xs text-[var(--cf-gold-text)]">
                          Spread Across Condition Means:{' '}
                          {mergedAnalysis.conditionDifferenceRange.toFixed(2)} pts
                        </span>
                      )}
                    </div>
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className="border-b border-[var(--cf-border)] text-[var(--cf-text-muted)]">
                          <th className="py-2 pr-3">Condition</th>
                          <th className="py-2 px-3 text-right">Concepts</th>
                          <th className="py-2 px-3 text-right">Ratings (n)</th>
                          <th className="py-2 px-3 text-right">Mean</th>
                          <th className="py-2 px-3 text-right">Min to Max</th>
                          <th className="py-2 px-3 text-right">Range</th>
                          <th className="py-2 pl-3 text-right">Sample SD</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--cf-border)]">
                        {mergedAnalysis.perCondition.map((cond) => (
                          <tr key={cond.conditionKey}>
                            <td className="py-2.5 pr-3 font-medium text-[var(--cf-text)]">
                              {cond.conditionLabel}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[var(--cf-text-muted)]">
                              {cond.conceptCount}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[var(--cf-text-muted)]">
                              {cond.ratingCount}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums font-medium text-[var(--cf-gold-text)]">
                              {cond.meanOverall !== null ? cond.meanOverall.toFixed(2) : '-'}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[var(--cf-text-secondary)]">
                              {cond.minOverall !== null && cond.maxOverall !== null
                                ? `${cond.minOverall.toFixed(2)} to ${cond.maxOverall.toFixed(2)}`
                                : '-'}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[var(--cf-text-muted)]">
                              {cond.rangeOverall !== null ? cond.rangeOverall.toFixed(2) : '-'}
                            </td>
                            <td className="py-2.5 pl-3 text-right font-mono tabular-nums text-[var(--cf-text-muted)]">
                              {cond.stdDevOverall !== null ? cond.stdDevOverall.toFixed(2) : '-'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}

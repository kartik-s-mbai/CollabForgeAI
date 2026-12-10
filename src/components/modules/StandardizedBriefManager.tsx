import React, { useEffect, useRef, useState } from 'react';
import { Check, Download, FileJson, FolderOpen, Plus, Trash2, Upload, X } from 'lucide-react';
import {
  buildStandardizedBriefArtifact,
  parseStandardizedBriefJson,
  STANDARDIZED_BRIEFS_STORAGE_KEY,
} from '../../core/experimentPacks';
import type {
  BusinessBrief,
  SessionState,
  StandardizedExperimentalBrief,
} from '../../core/types';
import { downloadTextFile } from '../../utils/storage';
import { ExpandablePanel } from '../WorkflowChrome';

interface StandardizedBriefManagerProps {
  currentBrief: BusinessBrief;
  activeStandardizedBrief?: SessionState['activeStandardizedBrief'];
  onApplyStandardizedBrief?: (stdBrief: StandardizedExperimentalBrief) => void;
  onClearStandardizedBrief?: () => void;
}

function loadSavedBriefs(): StandardizedExperimentalBrief[] {
  try {
    const raw = window.localStorage.getItem(STANDARDIZED_BRIEFS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as StandardizedExperimentalBrief[]) : [];
  } catch {
    return [];
  }
}

function persistSavedBriefs(items: StandardizedExperimentalBrief[]): void {
  try {
    window.localStorage.setItem(
      STANDARDIZED_BRIEFS_STORAGE_KEY,
      JSON.stringify(items)
    );
  } catch {
    // Ignore storage quota issues silently
  }
}

export function StandardizedBriefManager({
  currentBrief,
  activeStandardizedBrief,
  onApplyStandardizedBrief,
  onClearStandardizedBrief,
}: StandardizedBriefManagerProps) {
  const [savedBriefs, setSavedBriefs] = useState<StandardizedExperimentalBrief[]>(() =>
    typeof window !== 'undefined' ? loadSavedBriefs() : []
  );
  const [briefIdInput, setBriefIdInput] = useState(
    activeStandardizedBrief?.briefId || 'team-exp-brief-01'
  );
  const [versionInput, setVersionInput] = useState(
    activeStandardizedBrief?.version || 'v1.0'
  );
  const [titleInput, setTitleInput] = useState(
    activeStandardizedBrief?.title ||
      (currentBrief.primaryBrand
        ? `${currentBrief.primaryBrand} Standardized Brief`
        : '')
  );
  const [notesInput, setNotesInput] = useState('');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const importFileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    persistSavedBriefs(savedBriefs);
  }, [savedBriefs]);

  const handleSaveCurrentAsStandardized = (alsoExport: boolean) => {
    setErrorMsg(null);
    setStatusMsg(null);
    if (!currentBrief.primaryBrand.trim() || !currentBrief.businessObjective.trim()) {
      setErrorMsg(
        'Enter Primary Brand and Business Objective in Discover before saving a standardized experimental brief.'
      );
      return;
    }
    const artifact = buildStandardizedBriefArtifact({
      briefId: briefIdInput,
      version: versionInput,
      title: titleInput,
      notes: notesInput,
      brief: currentBrief,
    });

    setSavedBriefs((prev) => {
      const filtered = prev.filter(
        (b) => !(b.briefId === artifact.briefId && b.version === artifact.version)
      );
      return [artifact, ...filtered];
    });

    onApplyStandardizedBrief?.(artifact);

    if (alsoExport) {
      downloadTextFile(
        `collabforgeai-brief-${artifact.briefId}-${artifact.version}.json`,
        JSON.stringify(artifact, null, 2),
        'application/json;charset=utf-8'
      );
      setStatusMsg(
        `Saved, activated, and exported ${artifact.briefId} (${artifact.version}). Commit this JSON into experiments/briefs/ to share across the team.`
      );
    } else {
      setStatusMsg(
        `Saved and activated standardized brief ${artifact.briefId} (${artifact.version}). Subsequent runs will be tagged automatically.`
      );
    }
  };

  const handleImportBriefFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMsg(null);
    setStatusMsg(null);

    try {
      const text = await file.text();
      const parsed = parseStandardizedBriefJson(text);
      setSavedBriefs((prev) => {
        const filtered = prev.filter(
          (b) => !(b.briefId === parsed.briefId && b.version === parsed.version)
        );
        return [parsed, ...filtered];
      });
      onApplyStandardizedBrief?.(parsed);
      setBriefIdInput(parsed.briefId);
      setVersionInput(parsed.version);
      setTitleInput(parsed.title);
      setNotesInput(parsed.notes || '');
      setStatusMsg(
        `Imported and loaded "${parsed.title}" (${parsed.briefId} @ ${parsed.version}) into the workspace.`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    }
  };

  const handleDeleteSaved = (briefId: string, version: string) => {
    setSavedBriefs((prev) =>
      prev.filter((b) => !(b.briefId === briefId && b.version === version))
    );
    if (
      activeStandardizedBrief?.briefId === briefId &&
      activeStandardizedBrief?.version === version
    ) {
      onClearStandardizedBrief?.();
    }
  };

  return (
    <ExpandablePanel
      title="Standardized Experimental Briefs (Versioned JSON)"
      subtitle="Define, save locally, export to experiments/briefs/, or import a team-agreed experimental brief. Existing Aesop sample brief remains separate."
      rightSummary={
        activeStandardizedBrief ? (
          <span className="border border-[var(--cf-gold)] bg-[var(--cf-gold)]/10 px-2 py-0.5 font-mono text-[11px] text-[var(--cf-gold-text)]">
            Active: {activeStandardizedBrief.briefId} @ {activeStandardizedBrief.version}
          </span>
        ) : (
          <span className="font-mono text-[11px] text-[var(--cf-text-muted)]">
            {savedBriefs.length} saved locally
          </span>
        )
      }
    >
      <div className="space-y-4 text-xs" data-testid="standardized-brief-manager">
        <input
          ref={importFileRef}
          type="file"
          accept="application/json,.json"
          onChange={handleImportBriefFile}
          className="hidden"
          aria-label="Import standardized brief JSON"
        />

        {activeStandardizedBrief && (
          <div className="border border-[var(--cf-gold)]/60 bg-[var(--cf-gold)]/10 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
            <div className="text-[var(--cf-text)]">
              <span className="font-semibold text-[var(--cf-gold-text)]">
                Active Standardized Brief:
              </span>{' '}
              {activeStandardizedBrief.title} (
              <span className="font-mono">
                {activeStandardizedBrief.briefId} @ {activeStandardizedBrief.version}
              </span>
              ). Runs executed or logged now will record this brief ID and version.
            </div>
            {onClearStandardizedBrief && (
              <button
                type="button"
                onClick={onClearStandardizedBrief}
                className="inline-flex items-center gap-1 border border-[var(--cf-border)] bg-[var(--cf-surface)] px-2.5 py-1 text-[11px] text-[var(--cf-text-muted)] hover:text-[var(--cf-text)]"
              >
                <X className="h-3 w-3" />
                Detach Tag
              </button>
            )}
          </div>
        )}

        {errorMsg && (
          <div className="border border-[var(--cf-danger-border)] bg-[var(--cf-danger-bg)] px-3.5 py-2 text-[var(--cf-danger-text)]">
            {errorMsg}
          </div>
        )}

        {statusMsg && (
          <div
            role="status"
            className="border border-[var(--cf-ok-border)] bg-[var(--cf-ok-bg)] px-3.5 py-2 text-[var(--cf-ok-text)]"
          >
            {statusMsg}
          </div>
        )}

        {/* Define & Export Current Workspace Brief */}
        <div className="border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="font-medium text-[var(--cf-text)]">
              Snapshot Current Workspace Brief ({currentBrief.primaryBrand || 'Untitled'})
            </div>
            <button
              type="button"
              onClick={() => importFileRef.current?.click()}
              className="inline-flex items-center gap-1.5 border border-[var(--cf-gold)] bg-[var(--cf-surface)] px-3 py-1.5 text-[11px] font-medium text-[var(--cf-gold-text)] hover:bg-[var(--cf-gold)]/10"
            >
              <Upload className="h-3.5 w-3.5" />
              Import Standardized Brief JSON
            </button>
          </div>

          <div className="grid gap-3 md:grid-cols-4">
            <div className="space-y-1">
              <label htmlFor="std-brief-id" className="block text-[var(--cf-text-muted)]">
                Brief ID
              </label>
              <input
                id="std-brief-id"
                type="text"
                value={briefIdInput}
                onChange={(e) => setBriefIdInput(e.target.value)}
                placeholder="e.g., team-exp-brief-01"
                className="w-full border border-[var(--cf-border)] bg-[var(--cf-surface)] px-2.5 py-1.5 font-mono text-xs text-[var(--cf-text)]"
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="std-brief-ver" className="block text-[var(--cf-text-muted)]">
                Version
              </label>
              <input
                id="std-brief-ver"
                type="text"
                value={versionInput}
                onChange={(e) => setVersionInput(e.target.value)}
                placeholder="e.g., v1.0"
                className="w-full border border-[var(--cf-border)] bg-[var(--cf-surface)] px-2.5 py-1.5 font-mono text-xs text-[var(--cf-text)]"
              />
            </div>
            <div className="md:col-span-2 space-y-1">
              <label htmlFor="std-brief-title" className="block text-[var(--cf-text-muted)]">
                Title
              </label>
              <input
                id="std-brief-title"
                type="text"
                value={titleInput}
                onChange={(e) => setTitleInput(e.target.value)}
                placeholder="e.g., Cohort A Brand Collaboration Benchmark"
                className="w-full border border-[var(--cf-border)] bg-[var(--cf-surface)] px-2.5 py-1.5 text-xs text-[var(--cf-text)]"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label htmlFor="std-brief-notes" className="block text-[var(--cf-text-muted)]">
              Protocol Notes (Optional)
            </label>
            <input
              id="std-brief-notes"
              type="text"
              value={notesInput}
              onChange={(e) => setNotesInput(e.target.value)}
              placeholder="e.g., Fixed brief agreed for blind cross-condition study; do not modify constraints."
              className="w-full border border-[var(--cf-border)] bg-[var(--cf-surface)] px-2.5 py-1.5 text-xs text-[var(--cf-text)]"
            />
          </div>

          <div className="flex flex-wrap justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => handleSaveCurrentAsStandardized(false)}
              className="inline-flex items-center gap-1.5 border border-[var(--cf-border)] bg-[var(--cf-surface)] px-3.5 py-1.5 text-xs text-[var(--cf-text)] hover:border-[var(--cf-gold)]"
            >
              <Plus className="h-3.5 w-3.5 text-[var(--cf-gold-text)]" />
              Save Locally &amp; Activate
            </button>
            <button
              type="button"
              onClick={() => handleSaveCurrentAsStandardized(true)}
              className="inline-flex items-center gap-1.5 bg-[var(--cf-gold)] px-3.5 py-1.5 text-xs font-semibold text-[var(--cf-gold-on-bg)] hover:bg-[var(--cf-gold-hover)]"
            >
              <FileJson className="h-3.5 w-3.5" />
              Save &amp; Export Brief JSON
            </button>
          </div>
        </div>

        {/* Saved Library */}
        <div className="space-y-2">
          <div className="font-medium text-[var(--cf-text)]">
            Saved Standardized Briefs ({savedBriefs.length})
          </div>
          {savedBriefs.length === 0 ? (
            <p className="text-[var(--cf-text-muted)]">
              No standardized experimental briefs saved locally yet. Save your current brief above or import a JSON file from <code className="font-mono">experiments/briefs/</code>.
            </p>
          ) : (
            <div className="grid gap-2.5 md:grid-cols-2">
              {savedBriefs.map((item) => {
                const isActive =
                  activeStandardizedBrief?.briefId === item.briefId &&
                  activeStandardizedBrief?.version === item.version;
                return (
                  <div
                    key={`${item.briefId}:${item.version}`}
                    className={`border p-3.5 space-y-2 ${
                      isActive
                        ? 'border-[var(--cf-gold)] bg-[var(--cf-gold)]/10'
                        : 'border-[var(--cf-border)] bg-[var(--cf-surface-subtle)]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-medium text-[var(--cf-text)]">
                          {item.title}
                        </div>
                        <div className="font-mono text-[11px] text-[var(--cf-gold-text)]">
                          {item.briefId} @ {item.version} · {item.brief.primaryBrand}
                        </div>
                      </div>
                      {isActive && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-[var(--cf-gold-text)]">
                          <Check className="h-3 w-3" />
                          Active
                        </span>
                      )}
                    </div>
                    {item.notes && (
                      <p className="text-[11px] text-[var(--cf-text-muted)]">
                        {item.notes}
                      </p>
                    )}
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          onApplyStandardizedBrief?.(item);
                          setStatusMsg(
                            `Loaded "${item.title}" (${item.briefId} @ ${item.version}) into workspace.`
                          );
                        }}
                        className="inline-flex items-center gap-1 bg-[var(--cf-gold)] px-2.5 py-1 text-[11px] font-semibold text-[var(--cf-gold-on-bg)] hover:bg-[var(--cf-gold-hover)]"
                      >
                        <FolderOpen className="h-3 w-3" />
                        Load into Workspace
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          downloadTextFile(
                            `collabforgeai-brief-${item.briefId}-${item.version}.json`,
                            JSON.stringify(item, null, 2),
                            'application/json;charset=utf-8'
                          )
                        }
                        className="inline-flex items-center gap-1 border border-[var(--cf-border)] bg-[var(--cf-surface)] px-2.5 py-1 text-[11px] text-[var(--cf-text)] hover:border-[var(--cf-gold)]"
                      >
                        <Download className="h-3 w-3 text-[var(--cf-gold-text)]" />
                        Export JSON
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteSaved(item.briefId, item.version)}
                        className="inline-flex items-center gap-1 border border-[var(--cf-border)] bg-[var(--cf-surface)] px-2 py-1 text-[11px] text-[var(--cf-danger-text)] hover:border-[var(--cf-danger-border)]"
                        aria-label={`Remove ${item.title}`}
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </ExpandablePanel>
  );
}

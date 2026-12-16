import React, { useEffect, useRef, useState } from 'react';
import {
  BarChart3,
  BookOpen,
  Check,
  ChevronDown,
  ChevronRight,
  Compass,
  Download,
  FileText,
  FlaskConical,
  GitBranch,
  History,
  Home,
  Info,
  Layers,
  Lock,
  Menu,
  PlayCircle,
  Plus,
  RotateCcw,
  Scale,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import type { ModuleId, SavedSessionRecord, SessionState } from '../core/types';
import { BrandLogo } from './BrandLogo';
import { ThemeToggle } from './ThemeToggle';

export interface ModuleNavItem {
  id: ModuleId;
  num?: string;
  label: string;
  fullTitle: string;
  icon: React.ComponentType<{ className?: string }>;
  complete?: boolean;
  countBadge?: string;
  section: 'workflow' | 'resources';
}

interface WorkspaceShellProps {
  session: SessionState;
  sessionHistory?: SavedSessionRecord[];
  onSwitchSession?: (sessionId: string) => void;
  onStartNewSession?: () => void;
  onSelectModule: (id: ModuleId) => void;
  onGoHome: () => void;
  onLoadSampleBrief: () => void;
  onLoadDemoSession: () => void;
  onExitDemoKeepBrief: () => void;
  onExportSessionJson: () => void;
  onImportSessionJson: (raw: string) => void;
  onResetSession: () => void;
  teamProtectionEnabled: boolean;
  teamAuthenticated: boolean;
  onUnlockTeamAccess: (passcode: string) => Promise<void>;
  children: React.ReactNode;
}

export function WorkspaceShell({
  session,
  sessionHistory = [],
  onSwitchSession,
  onStartNewSession,
  onSelectModule,
  onGoHome,
  onLoadSampleBrief,
  onLoadDemoSession,
  onExitDemoKeepBrief,
  onExportSessionJson,
  onImportSessionJson,
  onResetSession,
  teamProtectionEnabled,
  teamAuthenticated,
  onUnlockTeamAccess,
  children,
}: WorkspaceShellProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sessionsOpen, setSessionsOpen] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [passcodeInput, setPasscodeInput] = useState('');
  const [passcodeError, setPasscodeError] = useState<string | null>(null);
  const [unlocking, setUnlocking] = useState(false);
  const [justSaved, setJustSaved] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const firstRenderRef = useRef(true);

  useEffect(() => {
    if (firstRenderRef.current) {
      firstRenderRef.current = false;
      return;
    }
    setJustSaved(true);
    const timer = window.setTimeout(() => setJustSaved(false), 2400);
    return () => window.clearTimeout(timer);
  }, [session.lastUpdated]);

  const activeConceptCount = session.concepts.filter((c) => !c.rejected).length;
  const evaluatedCount = Object.keys(session.evaluations).length;
  const refinedCount = Object.values(session.versionHistory).filter(
    (v) => v.length > 1
  ).length;
  const prototypeCount = Object.keys(session.prototypes).length;

  const workflowItems: ModuleNavItem[] = [
    {
      id: 'brand-intelligence',
      num: '01',
      label: 'Discover',
      fullTitle: '01. Discover · Brand Intelligence',
      icon: Compass,
      complete: Boolean(session.brandProfile?.confirmed),
      section: 'workflow',
    },
    {
      id: 'collaboration-engine',
      num: '02',
      label: 'Ideate',
      fullTitle: '02. Ideate · Collaboration Engine',
      icon: Sparkles,
      complete: activeConceptCount > 0,
      countBadge: activeConceptCount > 0 ? String(activeConceptCount) : undefined,
      section: 'workflow',
    },
    {
      id: 'strategic-evaluation',
      num: '03',
      label: 'Evaluate',
      fullTitle: '03. Evaluate · Strategic Evaluation',
      icon: BarChart3,
      complete: evaluatedCount > 0,
      countBadge: evaluatedCount > 0 ? String(evaluatedCount) : undefined,
      section: 'workflow',
    },
    {
      id: 'intelligent-refinement',
      num: '04',
      label: 'Refine',
      fullTitle: '04. Refine · Intelligent Refinement',
      icon: GitBranch,
      complete: refinedCount > 0,
      countBadge: refinedCount > 0 ? String(refinedCount) : undefined,
      section: 'workflow',
    },
    {
      id: 'concept-studio',
      num: '05',
      label: 'Prototype',
      fullTitle: '05. Prototype · Concept Studio',
      icon: Layers,
      complete: prototypeCount > 0,
      countBadge: prototypeCount > 0 ? String(prototypeCount) : undefined,
      section: 'workflow',
    },
    {
      id: 'strategy-report',
      num: '06',
      label: 'Report',
      fullTitle: '06. Report · Strategy Report',
      icon: FileText,
      complete: Boolean(session.reportSummary),
      section: 'workflow',
    },
  ];

  const resourceItems: ModuleNavItem[] = [
    {
      id: 'experiment-lab',
      label: 'Experiment Lab',
      fullTitle: 'Resource · Experiment Lab',
      icon: FlaskConical,
      complete: session.experimentRuns.length > 0,
      countBadge:
        session.experimentRuns.length > 0
          ? String(session.experimentRuns.length)
          : undefined,
      section: 'resources',
    },
    {
      id: 'methodology',
      label: 'Methodology',
      fullTitle: 'Resource · Ideation & Evidence Methodology',
      icon: BookOpen,
      section: 'resources',
    },
    {
      id: 'scoring-rubric',
      label: 'Scoring Rubric',
      fullTitle: 'Resource · 18-Subcriterion Scoring Rubric',
      icon: Scale,
      section: 'resources',
    },
  ];

  const allItems = [...workflowItems, ...resourceItems];
  const completedStages = workflowItems.filter((n) => n.complete).length;
  const currentItem =
    allItems.find((n) => n.id === session.activeModule) || workflowItems[0];

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onImportSessionJson(reader.result);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleUnlockSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasscodeError(null);
    setUnlocking(true);
    try {
      await onUnlockTeamAccess(passcodeInput);
      setPasscodeInput('');
    } catch (err) {
      setPasscodeError(err instanceof Error ? err.message : 'Invalid passcode');
    } finally {
      setUnlocking(false);
    }
  };

  const renderNavButton = (item: ModuleNavItem) => {
    const Icon = item.icon;
    const isActive = session.activeModule === item.id;

    return (
      <button
        key={item.id}
        type="button"
        onClick={() => {
          onSelectModule(item.id);
          setMobileMenuOpen(false);
        }}
        aria-current={isActive ? 'page' : undefined}
        aria-label={item.fullTitle}
        className={`w-full flex items-center justify-between gap-2 px-3 py-2 min-h-[38px] text-left text-sm transition-colors duration-150 ${
          isActive
            ? 'bg-[var(--cf-surface)] text-[var(--cf-text)] border border-[var(--cf-gold)] shadow-xs font-medium'
            : 'text-[var(--cf-text-secondary)] hover:bg-[var(--cf-surface)]/70 hover:text-[var(--cf-text)] border border-transparent'
        }`}
      >
        <span className="flex items-center gap-2.5 min-w-0">
          <Icon
            className={`h-4 w-4 shrink-0 ${
              isActive ? 'text-[var(--cf-gold-text)]' : 'text-[var(--cf-text-muted)]'
            }`}
          />
          <span className="truncate">{item.label}</span>
        </span>
        <span className="flex items-center gap-1.5 shrink-0">
          {item.countBadge && (
            <span className="font-mono text-[11px] tabular-nums text-[var(--cf-gold-soft-text)]">
              {item.countBadge}
            </span>
          )}
          {item.complete && (
            <Check
              className="h-3.5 w-3.5 text-[var(--cf-gold-text)]"
              aria-label="Stage completed"
            />
          )}
        </span>
      </button>
    );
  };

  return (
    <div className="min-h-screen bg-[var(--cf-bg)] text-[var(--cf-text)] flex flex-col lg:flex-row">
      {/* Compact Responsive Mobile Header */}
      <header className="no-print lg:hidden border-b border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] px-4 py-2.5 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onGoHome}
          className="flex items-center gap-2 text-left min-h-[44px]"
          aria-label="CollabForgeAI Home"
        >
          <BrandLogo size={22} />
          <span className="font-serif text-xl font-semibold text-[var(--cf-text)] whitespace-nowrap">
            CollabForgeAI
          </span>
        </button>
        <div className="flex items-center gap-2">
          <span className="text-xs text-[var(--cf-gold-text)] font-medium truncate max-w-[100px]">
            {currentItem.label}
          </span>
          <ThemeToggle compact />
          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileMenuOpen}
            className="border border-[var(--cf-border)] bg-[var(--cf-surface)] p-2 min-h-[40px] min-w-[40px] inline-flex items-center justify-center text-[var(--cf-text)] hover:border-[var(--cf-gold)]"
          >
            {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </header>

      {/* Persistent Left-Hand Workspace Sidebar */}
      <aside
        aria-label="Workspace navigation"
        className={`no-print ${
          mobileMenuOpen ? 'flex' : 'hidden'
        } lg:flex w-full lg:w-[252px] lg:sticky lg:top-0 lg:h-screen shrink-0 flex-col justify-between border-b lg:border-b-0 lg:border-r border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] overflow-y-auto`}
      >
        <div>
          {/* Desktop Brand Mark */}
          <div className="hidden lg:flex items-center justify-between px-4 py-3.5 border-b border-[var(--cf-border)]">
            <button
              type="button"
              onClick={onGoHome}
              className="flex items-center gap-2.5 text-left group min-w-0"
            >
              <BrandLogo size={24} />
              <span className="font-serif text-xl font-semibold tracking-tight text-[var(--cf-text)] group-hover:text-[var(--cf-gold-text)] transition-colors whitespace-nowrap">
                CollabForgeAI
              </span>
            </button>
          </div>

          {/* Compact Progress Summary */}
          <div className="border-b border-[var(--cf-border)] px-4 py-3 space-y-2">
            <div className="flex items-center justify-between text-[11px] text-[var(--cf-text-secondary)]">
              <span className="truncate font-medium">
                {session.brief.primaryBrand || 'New Session'}
              </span>
              <span className="font-mono tabular-nums text-[var(--cf-gold-soft-text)] shrink-0">
                {completedStages}/6 Stages
              </span>
            </div>
            <div className="h-1.5 w-full bg-[var(--cf-border)] overflow-hidden">
              <div
                className="h-full bg-[var(--cf-gold)] transition-all duration-200"
                style={{ width: `${Math.round((completedStages / 6) * 100)}%` }}
              />
            </div>

            {onSwitchSession && (
              <div data-testid="session-history-switcher" className="pt-1">
                <button
                  type="button"
                  data-testid="session-history-toggle"
                  aria-expanded={sessionsOpen}
                  onClick={() => setSessionsOpen((v) => !v)}
                  className="w-full flex items-center justify-between gap-2 text-[11px] text-[var(--cf-text-muted)] hover:text-[var(--cf-text)] py-1 transition-colors"
                >
                  <span className="inline-flex items-center gap-1.5 truncate">
                    <History className="h-3 w-3 text-[var(--cf-gold-text)] shrink-0" />
                    <span>
                      Sessions ({Math.max(sessionHistory.length, 1)})
                    </span>
                  </span>
                  {sessionsOpen ? (
                    <ChevronDown className="h-3 w-3 shrink-0" />
                  ) : (
                    <ChevronRight className="h-3 w-3 shrink-0" />
                  )}
                </button>

                {sessionsOpen && (
                  <div className="mt-1.5 space-y-1 max-h-44 overflow-y-auto border-t border-[var(--cf-border)] pt-1.5">
                    {sessionHistory.map((item) => {
                      const isCurrent = item.sessionId === session.sessionId;
                      return (
                        <button
                          key={item.sessionId}
                          type="button"
                          data-testid={`saved-session-${item.sessionId}`}
                          onClick={() => {
                            onSwitchSession(item.sessionId);
                            setSessionsOpen(false);
                            setMobileMenuOpen(false);
                          }}
                          className={`w-full text-left px-2 py-1.5 text-[11px] border transition-colors ${
                            isCurrent
                              ? 'border-[var(--cf-gold)] bg-[var(--cf-gold-soft-bg)] text-[var(--cf-text)] font-medium'
                              : 'border-transparent hover:border-[var(--cf-border)] hover:bg-[var(--cf-surface)] text-[var(--cf-text-secondary)]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1.5">
                            <span className="truncate">{item.title}</span>
                            {isCurrent && (
                              <span className="font-mono text-[9px] uppercase text-[var(--cf-gold-text)] shrink-0">
                                Active
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] font-mono text-[var(--cf-text-muted)]">
                            {item.conceptCount} concept{item.conceptCount === 1 ? '' : 's'}
                            {item.evaluationCount > 0 ? ` · ${item.evaluationCount} eval` : ''}
                          </div>
                        </button>
                      );
                    })}
                    {onStartNewSession && (
                      <button
                        type="button"
                        data-testid="start-new-session-btn"
                        onClick={() => {
                          onStartNewSession();
                          setSessionsOpen(false);
                          setMobileMenuOpen(false);
                        }}
                        className="w-full inline-flex items-center justify-center gap-1 border border-[var(--cf-border)] bg-[var(--cf-surface)] px-2 py-1 text-[11px] text-[var(--cf-gold-soft-text)] hover:border-[var(--cf-gold)] transition-colors"
                      >
                        <Plus className="h-3 w-3 text-[var(--cf-gold-text)]" />
                        New Brand Session
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Primary Navigation: Home + Workflow */}
          <nav aria-label="Workflow stages" className="p-2.5 space-y-0.5">
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onGoHome();
              }}
              aria-label="Home"
              className="w-full flex items-center gap-2.5 px-3 py-2 min-h-[38px] text-left text-sm text-[var(--cf-text-secondary)] hover:bg-[var(--cf-surface)]/70 hover:text-[var(--cf-text)] border border-transparent transition-colors"
            >
              <Home className="h-4 w-4 shrink-0 text-[var(--cf-text-muted)]" />
              <span>Home</span>
            </button>

            <div className="px-3 pt-2.5 pb-1 text-[10px] uppercase tracking-[0.16em] text-[var(--cf-text-muted)] font-medium">
              Workflow
            </div>
            {workflowItems.map((item) => renderNavButton(item))}
          </nav>

          {/* Resources Section */}
          <nav
            aria-label="Workspace resources"
            className="border-t border-[var(--cf-border)] p-2.5 space-y-0.5"
          >
            <div className="px-3 pt-1 pb-1 text-[10px] uppercase tracking-[0.16em] text-[var(--cf-text-muted)] font-medium">
              Resources
            </div>
            {resourceItems.map((item) => renderNavButton(item))}
          </nav>
        </div>

        {/* Compact Session Actions & Theme Toggle Footer */}
        <div className="border-t border-[var(--cf-border)] p-3 space-y-2">
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleFileChange}
            className="hidden"
            aria-label="Import session JSON file"
          />

          <ThemeToggle className="w-full" />

          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => {
                onLoadSampleBrief();
                setMobileMenuOpen(false);
              }}
              className="inline-flex items-center justify-center gap-1 border border-[var(--cf-border)] bg-[var(--cf-surface)] px-2 py-1.5 text-[11px] text-[var(--cf-text)] hover:border-[var(--cf-gold)] transition-colors whitespace-nowrap"
              title="Load Aesop sample brief into live workflow"
            >
              <BookOpen className="h-3 w-3 text-[var(--cf-gold-text)]" />
              Sample Brief
            </button>
            <button
              type="button"
              onClick={() => {
                onLoadDemoSession();
                setMobileMenuOpen(false);
              }}
              className="inline-flex items-center justify-center gap-1 border border-[var(--cf-gold)]/60 bg-[var(--cf-gold-soft-bg)] px-2 py-1.5 text-[11px] font-medium text-[var(--cf-gold-soft-text)] hover:border-[var(--cf-gold)] transition-colors whitespace-nowrap"
              title="Load illustrative preloaded demo session"
            >
              <PlayCircle className="h-3 w-3 text-[var(--cf-gold-text)]" />
              Demo Mode
            </button>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={onExportSessionJson}
              className="inline-flex items-center justify-center gap-1 border border-[var(--cf-border)] bg-[var(--cf-surface)] px-2 py-1.5 text-[11px] text-[var(--cf-text-secondary)] hover:text-[var(--cf-text)] hover:border-[var(--cf-gold)] transition-colors whitespace-nowrap"
            >
              <Download className="h-3 w-3 text-[var(--cf-gold-text)]" />
              Export
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center justify-center gap-1 border border-[var(--cf-border)] bg-[var(--cf-surface)] px-2 py-1.5 text-[11px] text-[var(--cf-text-secondary)] hover:text-[var(--cf-text)] hover:border-[var(--cf-gold)] transition-colors whitespace-nowrap"
            >
              <Upload className="h-3 w-3 text-[var(--cf-gold-text)]" />
              Import
            </button>
          </div>

          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="w-full inline-flex items-center justify-center gap-1.5 py-1 text-[11px] text-[var(--cf-text-muted)] hover:text-[var(--cf-text)] transition-colors whitespace-nowrap"
            >
              <RotateCcw className="h-3 w-3" />
              Reset Session
            </button>
          ) : (
            <div className="border border-[var(--cf-danger-border)] bg-[var(--cf-danger-bg)] p-2 space-y-1.5">
              <p className="text-[11px] text-[var(--cf-text)]">Clear all session data?</p>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    onResetSession();
                    setConfirmReset(false);
                    setMobileMenuOpen(false);
                  }}
                  className="flex-1 bg-[var(--cf-danger-border)] px-2 py-1 text-[11px] font-medium text-white"
                >
                  Confirm
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="flex-1 border border-[var(--cf-border)] bg-[var(--cf-surface)] px-2 py-1 text-[11px] text-[var(--cf-text-secondary)]"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Minimal Contextual Bar */}
        <div className="no-print border-b border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] px-6 py-2.5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 text-xs min-w-0">
            <span className="text-[var(--cf-text-muted)] whitespace-nowrap">
              {currentItem.section === 'resources' ? 'Resources' : 'Workspace'}
            </span>
            <span aria-hidden="true" className="text-[var(--cf-border)]">
              /
            </span>
            <span className="text-[var(--cf-text)] font-medium truncate">
              {currentItem.label}
            </span>
            {session.brief.primaryBrand && (
              <>
                <span aria-hidden="true" className="text-[var(--cf-border)] hidden sm:inline">
                  ·
                </span>
                <span className="text-[var(--cf-gold-text)] font-medium hidden sm:inline truncate">
                  {session.brief.primaryBrand}
                </span>
              </>
            )}
          </div>

          <span
            aria-live="polite"
            className={`inline-flex items-center gap-1.5 text-xs whitespace-nowrap transition-colors duration-200 ${
              justSaved ? 'text-[var(--cf-gold-soft-text)] font-medium' : 'text-[var(--cf-text-muted)]'
            }`}
          >
            {justSaved && <Check className="h-3.5 w-3.5 text-[var(--cf-gold-text)]" />}
            {justSaved
              ? 'Changes saved'
              : session.lastUpdated
                ? `Saved · ${new Date(session.lastUpdated).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}`
                : 'Local session'}
          </span>
        </div>

        {/* Explicit Saved Demonstration Mode Banner */}
        {session.isDemoSession && (
          <div
            role="status"
            className="no-print border-b border-[var(--cf-warn-border)] bg-[var(--cf-warn-bg)] px-6 py-2.5"
          >
            <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2 text-[var(--cf-warn-text)]">
                <Info className="h-4 w-4 shrink-0 text-[var(--cf-gold-text)]" />
                <span>
                  <strong className="font-semibold">
                    {session.demoLabel || 'Saved Demonstration Data: Not Live Web Research'}
                  </strong>
                  {' · '}
                  Preloaded illustrative walkthrough with zero fabricated search URLs or experimental results.
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={onExitDemoKeepBrief}
                  className="border border-[var(--cf-gold)] bg-[var(--cf-surface)] px-3 py-1 text-[11px] font-medium text-[var(--cf-text)] hover:bg-[var(--cf-gold-soft-bg)] transition-colors whitespace-nowrap"
                >
                  Switch to Live AI Mode
                </button>
                <button
                  type="button"
                  onClick={onResetSession}
                  className="border border-[var(--cf-border)] bg-[var(--cf-surface)] px-2.5 py-1 text-[11px] text-[var(--cf-text-secondary)] hover:text-[var(--cf-text)] transition-colors whitespace-nowrap"
                >
                  Start Blank
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Optional Server-Side Team Access Gate */}
        {teamProtectionEnabled && !teamAuthenticated && (
          <div className="no-print border-b border-[var(--cf-gold)]/50 bg-[var(--cf-surface)] px-6 py-3">
            <form
              onSubmit={handleUnlockSubmit}
              className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3"
            >
              <div className="flex items-center gap-2.5">
                <Lock className="h-4 w-4 text-[var(--cf-gold-text)] shrink-0" />
                <p className="text-xs text-[var(--cf-text)]">
                  Team passcode required to run live Gemini AI workflows.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="password"
                  value={passcodeInput}
                  onChange={(e) => setPasscodeInput(e.target.value)}
                  placeholder="Team passcode"
                  aria-label="Team access passcode"
                  className="border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] px-3 py-1.5 text-xs text-[var(--cf-text)] focus:border-[var(--cf-gold)] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={unlocking || !passcodeInput}
                  className="bg-[var(--cf-gold)] px-3.5 py-1.5 text-xs font-semibold text-[var(--cf-gold-on-bg)] disabled:opacity-50 whitespace-nowrap"
                >
                  {unlocking ? 'Verifying...' : 'Unlock'}
                </button>
              </div>
              {passcodeError && (
                <p className="w-full text-xs text-[var(--cf-danger-text)]">{passcodeError}</p>
              )}
            </form>
          </div>
        )}

        <main className="flex-1 px-4 sm:px-6 py-6 max-w-6xl w-full mx-auto min-w-0">
          {children}
        </main>
      </div>
    </div>
  );
}

import React, { useEffect, useRef, useState } from 'react';
import {
  BarChart3,
  BookOpen,
  Check,
  Compass,
  Download,
  FileText,
  FlaskConical,
  GitBranch,
  Home,
  Layers,
  Lock,
  Menu,
  RotateCcw,
  Scale,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import type { ModuleId, SessionState } from '../core/types';
import { BrandLogo } from './BrandLogo';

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
  onSelectModule: (id: ModuleId) => void;
  onGoHome: () => void;
  onLoadSampleBrief: () => void;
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
  onSelectModule,
  onGoHome,
  onLoadSampleBrief,
  onExportSessionJson,
  onImportSessionJson,
  onResetSession,
  teamProtectionEnabled,
  teamAuthenticated,
  onUnlockTeamAccess,
  children,
}: WorkspaceShellProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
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
            ? 'bg-[#1D1C19] text-[#F3F0E9] border border-[#C6A66B]/60'
            : 'text-[#A09D96] hover:bg-[#1B1B1B]/70 hover:text-[#F3F0E9] border border-transparent'
        }`}
      >
        <span className="flex items-center gap-2.5 min-w-0">
          <Icon
            className={`h-4 w-4 shrink-0 ${
              isActive ? 'text-[#C6A66B]' : 'text-[#A09D96]'
            }`}
          />
          <span className="truncate font-medium">{item.label}</span>
        </span>
        <span className="flex items-center gap-1.5 shrink-0">
          {item.countBadge && (
            <span className="font-mono text-[11px] tabular-nums text-[#E4D4B5]">
              {item.countBadge}
            </span>
          )}
          {item.complete && (
            <Check
              className="h-3.5 w-3.5 text-[#C6A66B]"
              aria-label="Stage completed"
            />
          )}
        </span>
      </button>
    );
  };

  return (
    <div className="min-h-screen bg-[#101010] text-[#F3F0E9] flex flex-col lg:flex-row">
      {/* Compact Responsive Mobile Header */}
      <header className="no-print lg:hidden border-b border-[#2C2A27] bg-[#101010] px-4 py-2.5 flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onGoHome}
          className="flex items-center gap-2 text-left min-h-[44px]"
          aria-label="CollabForgeAI Home"
        >
          <BrandLogo size={22} />
          <span className="font-serif text-xl font-semibold text-[#F3F0E9] whitespace-nowrap">
            CollabForgeAI
          </span>
        </button>
        <div className="flex items-center gap-2.5">
          <span className="text-xs text-[#C6A66B] truncate max-w-[130px]">
            {currentItem.label}
          </span>
          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileMenuOpen}
            className="border border-[#2C2A27] p-2 min-h-[44px] min-w-[44px] inline-flex items-center justify-center text-[#F3F0E9] hover:border-[#C6A66B]"
          >
            {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </header>

      {/* Persistent Left-Hand Workspace Sidebar (Always visible on desktop, collapsible on mobile) */}
      <aside
        aria-label="Workspace navigation"
        className={`no-print ${
          mobileMenuOpen ? 'flex' : 'hidden'
        } lg:flex w-full lg:w-[244px] lg:sticky lg:top-0 lg:h-screen shrink-0 flex-col justify-between border-b lg:border-b-0 lg:border-r border-[#2C2A27] bg-[#141414] overflow-y-auto`}
      >
        <div>
          {/* Desktop Brand Mark */}
          <div className="hidden lg:flex items-center justify-between px-4 py-4 border-b border-[#2C2A27]">
            <button
              type="button"
              onClick={onGoHome}
              className="flex items-center gap-2.5 text-left group min-w-0"
            >
              <BrandLogo size={24} />
              <span className="font-serif text-xl font-semibold tracking-tight text-[#F3F0E9] group-hover:text-[#E4D4B5] transition-colors whitespace-nowrap">
                CollabForgeAI
              </span>
            </button>
          </div>

          {/* Compact Progress Summary */}
          <div className="border-b border-[#2C2A27] px-4 py-3 space-y-1.5">
            <div className="flex items-center justify-between text-[11px] text-[#A09D96]">
              <span>{session.brief.primaryBrand || 'New Session'}</span>
              <span className="font-mono tabular-nums text-[#E4D4B5]">
                {completedStages}/6 Stages
              </span>
            </div>
            <div className="h-1 w-full bg-[#2C2A27] overflow-hidden">
              <div
                className="h-full bg-[#C6A66B] transition-all duration-200"
                style={{ width: `${Math.round((completedStages / 6) * 100)}%` }}
              />
            </div>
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
              className="w-full flex items-center gap-2.5 px-3 py-2 min-h-[38px] text-left text-sm text-[#A09D96] hover:bg-[#1B1B1B]/70 hover:text-[#F3F0E9] border border-transparent transition-colors"
            >
              <Home className="h-4 w-4 shrink-0 text-[#A09D96]" />
              <span>Home</span>
            </button>

            <div className="px-3 pt-2.5 pb-1 text-[10px] uppercase tracking-[0.16em] text-[#A09D96]/80">
              Workflow
            </div>
            {workflowItems.map((item) => renderNavButton(item))}
          </nav>

          {/* Resources Section */}
          <nav
            aria-label="Workspace resources"
            className="border-t border-[#2C2A27] p-2.5 space-y-0.5"
          >
            <div className="px-3 pt-1 pb-1 text-[10px] uppercase tracking-[0.16em] text-[#A09D96]/80">
              Resources
            </div>
            {resourceItems.map((item) => renderNavButton(item))}
          </nav>
        </div>

        {/* Compact Session Actions Footer */}
        <div className="border-t border-[#2C2A27] p-3 space-y-2">
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleFileChange}
            className="hidden"
            aria-label="Import session JSON file"
          />

          <button
            type="button"
            onClick={() => {
              onLoadSampleBrief();
              setMobileMenuOpen(false);
            }}
            className="w-full inline-flex items-center justify-center gap-1.5 border border-[#2C2A27] bg-[#1B1B1B] px-3 py-2 text-xs text-[#E4D4B5] hover:border-[#C6A66B] transition-colors whitespace-nowrap"
          >
            <BookOpen className="h-3.5 w-3.5 text-[#C6A66B]" />
            Load Sample (Aesop)
          </button>

          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={onExportSessionJson}
              className="inline-flex items-center justify-center gap-1 border border-[#2C2A27] bg-[#1B1B1B] px-2 py-1.5 text-[11px] text-[#A09D96] hover:text-[#F3F0E9] hover:border-[#C6A66B] transition-colors whitespace-nowrap"
            >
              <Download className="h-3 w-3 text-[#C6A66B]" />
              Export
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center justify-center gap-1 border border-[#2C2A27] bg-[#1B1B1B] px-2 py-1.5 text-[11px] text-[#A09D96] hover:text-[#F3F0E9] hover:border-[#C6A66B] transition-colors whitespace-nowrap"
            >
              <Upload className="h-3 w-3 text-[#C6A66B]" />
              Import
            </button>
          </div>

          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="w-full inline-flex items-center justify-center gap-1.5 py-1 text-[11px] text-[#A09D96] hover:text-[#F3F0E9] transition-colors whitespace-nowrap"
            >
              <RotateCcw className="h-3 w-3" />
              Reset Session
            </button>
          ) : (
            <div className="border border-[#8B3A3A] bg-[#1F1515] p-2 space-y-1.5">
              <p className="text-[11px] text-[#F3F0E9]">Clear all session data?</p>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    onResetSession();
                    setConfirmReset(false);
                    setMobileMenuOpen(false);
                  }}
                  className="flex-1 bg-[#8B3A3A] px-2 py-1 text-[11px] font-medium text-[#F3F0E9]"
                >
                  Confirm
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="flex-1 border border-[#2C2A27] px-2 py-1 text-[11px] text-[#A09D96]"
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
        {/* Minimal Contextual Bar (Zero duplicate navigation buttons) */}
        <div className="no-print border-b border-[#2C2A27] bg-[#101010] px-6 py-3 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 text-xs min-w-0">
            <span className="text-[#A09D96] whitespace-nowrap">
              {currentItem.section === 'resources' ? 'Resources' : 'Workspace'}
            </span>
            <span aria-hidden="true" className="text-[#2C2A27]">
              /
            </span>
            <span className="text-[#F3F0E9] font-medium truncate">
              {currentItem.label}
            </span>
            {session.brief.primaryBrand && (
              <>
                <span aria-hidden="true" className="text-[#2C2A27] hidden sm:inline">
                  ·
                </span>
                <span className="text-[#C6A66B] hidden sm:inline truncate">
                  {session.brief.primaryBrand}
                </span>
              </>
            )}
          </div>

          <span
            aria-live="polite"
            className={`inline-flex items-center gap-1.5 text-xs whitespace-nowrap transition-colors duration-200 ${
              justSaved ? 'text-[#E4D4B5]' : 'text-[#A09D96]'
            }`}
          >
            {justSaved && <Check className="h-3.5 w-3.5 text-[#C6A66B]" />}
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

        {/* Optional Server-Side Team Access Gate */}
        {teamProtectionEnabled && !teamAuthenticated && (
          <div className="no-print border-b border-[#C6A66B]/50 bg-[#1B1B1B] px-6 py-3">
            <form
              onSubmit={handleUnlockSubmit}
              className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3"
            >
              <div className="flex items-center gap-2.5">
                <Lock className="h-4 w-4 text-[#C6A66B] shrink-0" />
                <p className="text-xs text-[#E4D4B5]">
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
                  className="border border-[#2C2A27] bg-[#101010] px-3 py-1.5 text-xs text-[#F3F0E9] focus:border-[#C6A66B] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={unlocking || !passcodeInput}
                  className="bg-[#C6A66B] px-3.5 py-1.5 text-xs font-semibold text-[#101010] disabled:opacity-50 whitespace-nowrap"
                >
                  {unlocking ? 'Verifying...' : 'Unlock'}
                </button>
              </div>
              {passcodeError && (
                <p className="w-full text-xs text-[#E07A7A]">{passcodeError}</p>
              )}
            </form>
          </div>
        )}

        <main className="flex-1 px-6 py-6 max-w-6xl w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}

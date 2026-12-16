import React, { useRef } from 'react';
import {
  ArrowRight,
  BookOpen,
  FlaskConical,
  Layers,
  PlayCircle,
  ShieldAlert,
  Upload,
} from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { ThemeToggle } from './ThemeToggle';

interface LandingViewProps {
  onStartWorkspace: () => void;
  onLoadSampleBrief: () => void;
  onLoadDemoSession: () => void;
  onImportSessionJson: (raw: string) => void;
  onOpenExperimentLab: () => void;
  hasExistingSession: boolean;
  onResumeSession: () => void;
}

export function LandingView({
  onStartWorkspace,
  onLoadSampleBrief,
  onLoadDemoSession,
  onImportSessionJson,
  onOpenExperimentLab,
  hasExistingSession,
  onResumeSession,
}: LandingViewProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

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

  return (
    <div className="min-h-screen bg-[var(--cf-bg)] text-[var(--cf-text)] flex flex-col">
      <input
        ref={fileInputRef}
        type="file"
        accept="application/json,.json"
        onChange={handleFileChange}
        className="hidden"
        aria-label="Import saved session JSON file"
      />

      {/* Top Bar */}
      <header className="border-b border-[var(--cf-border)] bg-[var(--cf-bg)]/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 sm:gap-8 px-6 py-4">
          <div className="flex items-center gap-3 shrink-0">
            <BrandLogo size={28} />
            <span className="font-serif text-2xl font-semibold tracking-tight text-[var(--cf-text)] whitespace-nowrap shrink-0">
              CollabForgeAI
            </span>
          </div>

          <nav
            aria-label="Primary landing navigation"
            className="hidden md:flex items-center gap-7 text-sm text-[var(--cf-text-secondary)]"
          >
            <a
              href="#methodology"
              className="hover:text-[var(--cf-text)] transition-colors whitespace-nowrap shrink-0"
            >
              Methodology
            </a>
            <a
              href="#evaluation"
              className="hover:text-[var(--cf-text)] transition-colors whitespace-nowrap shrink-0"
            >
              Scoring Rubric
            </a>
            <a
              href="#architecture"
              className="hover:text-[var(--cf-text)] transition-colors whitespace-nowrap shrink-0"
            >
              Studio & Lab
            </a>
            <button
              type="button"
              onClick={onOpenExperimentLab}
              className="hover:text-[var(--cf-text)] transition-colors whitespace-nowrap shrink-0"
            >
              Experiment Lab
            </button>
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            <ThemeToggle compact />
            <button
              type="button"
              onClick={hasExistingSession ? onResumeSession : onStartWorkspace}
              className="inline-flex items-center gap-2 border border-[var(--cf-gold)] bg-[var(--cf-gold)] px-4 sm:px-5 py-2 text-xs font-semibold uppercase tracking-wider text-[var(--cf-gold-on-bg)] transition-colors hover:bg-[var(--cf-gold-hover)] whitespace-nowrap shrink-0"
            >
              {hasExistingSession ? 'Resume Session' : 'Start Discovery'}
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero Section */}
        <section className="mx-auto max-w-6xl px-6 pt-16 pb-14 border-b border-[var(--cf-border)]">
          <div className="grid gap-12 lg:grid-cols-12 items-stretch">
            <div className="lg:col-span-7 flex flex-col justify-between space-y-7">
              <div className="space-y-5">
                <p className="text-xs uppercase tracking-[0.2em] text-[var(--cf-gold-text)] font-medium">
                  Strategic Brand Collaboration Intelligence
                </p>
                <h1
                  style={{ textWrap: 'balance' }}
                  className="font-serif text-5xl sm:text-6xl font-medium leading-[1.06] text-[var(--cf-text)]"
                >
                  Extraordinary brands. Unexpected possibilities.
                </h1>
                <p className="max-w-2xl text-base leading-relaxed text-[var(--cf-text-secondary)]">
                  CollabForgeAI brings structured brand intelligence, creative
                  partnership ideation, and evidence-based evaluation within
                  reach of SMEs, emerging brands, and independent businesses
                  with limited resources, while scaling cleanly for established
                  enterprises. Grounded in live research, your own business
                  context, deterministic 18-subcriterion scoring, and
                  adversarial critique, every concept makes its evidence,
                  resource assumptions, and trade-offs transparent.
                </p>
              </div>

              <div className="space-y-3 pt-1">
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={onStartWorkspace}
                    className="inline-flex items-center gap-2.5 bg-[var(--cf-gold)] px-6 py-3.5 text-sm font-semibold text-[var(--cf-gold-on-bg)] transition-colors hover:bg-[var(--cf-gold-hover)] whitespace-nowrap shrink-0"
                  >
                    Begin Brand Discovery
                    <ArrowRight className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={onLoadSampleBrief}
                    className="inline-flex items-center gap-2 border border-[var(--cf-border)] bg-[var(--cf-surface)] px-5 py-3.5 text-sm font-medium text-[var(--cf-text)] transition-colors hover:border-[var(--cf-gold)] whitespace-nowrap shrink-0"
                  >
                    Load Sample Brief (Aesop)
                  </button>
                  <button
                    type="button"
                    onClick={onLoadDemoSession}
                    className="inline-flex items-center gap-2 border border-[var(--cf-gold)]/70 bg-[var(--cf-gold-soft-bg)] px-4 py-3.5 text-sm font-medium text-[var(--cf-gold-soft-text)] transition-colors hover:border-[var(--cf-gold)] whitespace-nowrap shrink-0"
                  >
                    <PlayCircle className="h-4 w-4 text-[var(--cf-gold-text)]" />
                    Load Saved Demo Session
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-4 text-xs text-[var(--cf-text-secondary)]">
                  {hasExistingSession && (
                    <button
                      type="button"
                      onClick={onResumeSession}
                      className="inline-flex items-center gap-1.5 text-[var(--cf-text)] underline underline-offset-4 hover:text-[var(--cf-gold-text)] whitespace-nowrap"
                    >
                      Continue Saved Workspace
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 text-[var(--cf-text-secondary)] hover:text-[var(--cf-text)] underline underline-offset-4 whitespace-nowrap"
                  >
                    <Upload className="h-3.5 w-3.5 text-[var(--cf-gold-text)]" />
                    Import Saved Session JSON
                  </button>
                  <span className="text-[var(--cf-text-muted)]">
                    Demo session uses illustrative preloaded data (no fabricated web citations).
                  </span>
                </div>
              </div>
            </div>

            {/* Right Architectural Summary Panel */}
            <div className="lg:col-span-5 border border-[var(--cf-border)] bg-[var(--cf-surface)] p-7 sm:p-8 flex flex-col justify-between space-y-6">
              <div className="space-y-2 border-b border-[var(--cf-border)] pb-5">
                <span className="text-xs uppercase tracking-[0.16em] text-[var(--cf-gold-text)] font-medium">
                  Built for lean teams and global brands alike
                </span>
                <h2 className="font-serif text-2xl font-medium text-[var(--cf-text)]">
                  Accessible strategy. Transparent scoring.
                </h2>
              </div>

              <dl className="space-y-4 text-sm">
                <div className="flex items-baseline justify-between gap-4 border-b border-[var(--cf-border)]/70 pb-3">
                  <dt className="text-[var(--cf-text-secondary)]">Research & Context</dt>
                  <dd className="text-right font-medium text-[var(--cf-text)]">
                    Live Web Search + Manual Input
                  </dd>
                </div>
                <div className="flex items-baseline justify-between gap-4 border-b border-[var(--cf-border)]/70 pb-3">
                  <dt className="text-[var(--cf-text-secondary)] whitespace-nowrap">Resource Fit</dt>
                  <dd className="text-right font-medium text-[var(--cf-text)]">
                    Calibrated to Size & Constraints
                  </dd>
                </div>
                <div className="flex items-baseline justify-between gap-4 border-b border-[var(--cf-border)]/70 pb-3">
                  <dt className="text-[var(--cf-text-secondary)] whitespace-nowrap">Rubric Scale</dt>
                  <dd className="text-right font-mono tabular-nums text-[var(--cf-gold-soft-text)] whitespace-nowrap">
                    6 Criteria · 18 Subcriteria
                  </dd>
                </div>
                <div className="flex items-baseline justify-between gap-4 border-b border-[var(--cf-border)]/70 pb-3">
                  <dt className="text-[var(--cf-text-secondary)]">Limited Visibility Rule</dt>
                  <dd className="text-right font-medium text-[var(--cf-text)]">
                    Missing Evidence Is Never Zero
                  </dd>
                </div>
                <div className="flex items-baseline justify-between gap-4">
                  <dt className="text-[var(--cf-text-secondary)]">Critical Challenge</dt>
                  <dd className="text-right font-medium text-[var(--cf-text)]">
                    Separate Devil’s Advocate Pass
                  </dd>
                </div>
              </dl>

              <p className="text-xs leading-relaxed text-[var(--cf-text-muted)]">
                All generated partnerships are explicitly labeled as hypothetical
                strategic concepts requiring real-world commercial and consumer
                validation.
              </p>
            </div>
          </div>
        </section>

        {/* Methodology Section */}
        <section id="methodology" className="mx-auto max-w-6xl px-6 py-16 border-b border-[var(--cf-border)]">
          <div className="mb-10 max-w-2xl space-y-2">
            <span className="text-xs uppercase tracking-[0.18em] text-[var(--cf-gold-text)] font-medium">
              Structured Creativity Engine
            </span>
            <h2 className="font-serif text-3xl font-medium text-[var(--cf-text)]">
              Four Complementary Ideation Methodologies
            </h2>
          </div>

          <div className="grid gap-6 md:grid-cols-2">
            {[
              {
                num: '01.',
                title: 'Strategic Forced Association',
                desc: 'Identifies unexpected brands across distant industries with complementary assets, cultural values, or rituals, forging non-obvious yet commercially defensible connections.',
              },
              {
                num: '02.',
                title: 'Capability-Based Conceptual Blending',
                desc: 'Synthesizes distinct operational, technical, or experiential capabilities from both organizations to create offerings neither could deliver independently.',
              },
              {
                num: '03.',
                title: 'Cross-Industry Analogical Thinking',
                desc: 'Extracts proven service, distribution, or loyalty mechanisms from unrelated sectors and adapts them to the focal brand’s strategic mandate.',
              },
              {
                num: '04.',
                title: 'Strategic Assumption Reversal',
                desc: 'Surfaces unspoken industry conventions and reverses them to uncover contrarian partnership formats that preserve brand integrity.',
              },
            ].map((item) => (
              <div
                key={item.num}
                className="border border-[var(--cf-border)] bg-[var(--cf-surface)] p-7 space-y-3"
              >
                <div className="flex items-baseline gap-3">
                  <span className="font-mono text-sm text-[var(--cf-gold-text)]">{item.num}</span>
                  <h3 className="font-serif text-2xl font-medium text-[var(--cf-text)]">
                    {item.title}
                  </h3>
                </div>
                <p className="text-sm leading-relaxed text-[var(--cf-text-secondary)]">{item.desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Evaluation Architecture */}
        <section id="evaluation" className="mx-auto max-w-6xl px-6 py-16 border-b border-[var(--cf-border)]">
          <div className="grid gap-10 lg:grid-cols-12">
            <div className="lg:col-span-5 space-y-4">
              <span className="text-xs uppercase tracking-[0.18em] text-[var(--cf-gold-text)] font-medium">
                Evidence-Based Evaluation
              </span>
              <h2 className="font-serif text-3xl font-medium text-[var(--cf-text)]">
                Transparent Weighted Scoring & Confidence Separation
              </h2>
              <p className="text-sm leading-relaxed text-[var(--cf-text-secondary)]">
                The AI never invents arbitrary overall percentages. It assigns
                anchor-calibrated ordinal ratings (0 to 4 or N/A) per subcriterion,
                classifies every claim as Source-supported, Inferred, Assumed, or
                Unknown, and delegates all numerical aggregation to deterministic
                application math.
              </p>
            </div>
            <div className="lg:col-span-7 border border-[var(--cf-border)] bg-[var(--cf-surface)] divide-y divide-[var(--cf-border)]">
              {[
                { name: 'Brand Compatibility', weight: '25%', detail: 'Identity alignment · Capability complementarity · Audience fit' },
                { name: 'Originality', weight: '20%', detail: 'Precedent differentiation · Combination novelty · Creative value' },
                { name: 'Consumer Appeal', weight: '20%', detail: 'Need evidence · Target relevance · Proposed customer value' },
                { name: 'Feasibility', weight: '15%', detail: 'Capability access · Budget realism · Implementation barriers' },
                { name: 'Commercial Potential', weight: '10%', detail: 'Revenue mechanics · Mutual strategic benefit · Unit viability' },
                { name: 'GEO Potential', weight: '10%', detail: 'Discovery queries · New brand associations · Discoverable assets' },
              ].map((row) => (
                <div
                  key={row.name}
                  className="flex flex-wrap items-center justify-between gap-4 px-6 py-4"
                >
                  <div>
                    <div className="text-sm font-medium text-[var(--cf-text)]">{row.name}</div>
                    <div className="text-xs text-[var(--cf-text-secondary)]">{row.detail}</div>
                  </div>
                  <div className="font-mono text-sm tabular-nums text-[var(--cf-gold-text)] font-medium">
                    {row.weight}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Architecture Overview */}
        <section id="architecture" className="mx-auto max-w-6xl px-6 py-16">
          <div className="mb-10 space-y-2">
            <span className="text-xs uppercase tracking-[0.18em] text-[var(--cf-gold-text)] font-medium">
              End-to-End Platform
            </span>
            <h2 className="font-serif text-3xl font-medium text-[var(--cf-text)]">
              Seven Integrated Strategy & Research Modules
            </h2>
          </div>

          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            <div className="border border-[var(--cf-border)] bg-[var(--cf-surface)] p-6 space-y-3">
              <BookOpen className="h-5 w-5 text-[var(--cf-gold-text)]" />
              <h3 className="font-serif text-xl font-medium text-[var(--cf-text)]">
                Intelligence & Ideation
              </h3>
              <p className="text-xs leading-relaxed text-[var(--cf-text-secondary)]">
                Progressive discovery, Partner Replacement checks, and
                Safe/Balanced/Bold portfolios plus human-authored ideas.
              </p>
            </div>
            <div className="border border-[var(--cf-border)] bg-[var(--cf-surface)] p-6 space-y-3">
              <ShieldAlert className="h-5 w-5 text-[var(--cf-gold-text)]" />
              <h3 className="font-serif text-xl font-medium text-[var(--cf-text)]">
                Evaluation & Devil’s Advocate
              </h3>
              <p className="text-xs leading-relaxed text-[var(--cf-text-secondary)]">
                Conditional feasibility, validation plans, outcome funnel stages,
                and adversarial critique of dilution and capability gaps.
              </p>
            </div>
            <div className="border border-[var(--cf-border)] bg-[var(--cf-surface)] p-6 space-y-3">
              <Layers className="h-5 w-5 text-[var(--cf-gold-text)]" />
              <h3 className="font-serif text-xl font-medium text-[var(--cf-text)]">
                Refinement & Concept Studio
              </h3>
              <p className="text-xs leading-relaxed text-[var(--cf-text-secondary)]">
                Auto, Guided, and Manual refinement with scope locks, Service
                Blueprints, and hypothetical GEO discovery plans.
              </p>
            </div>
            <div className="border border-[var(--cf-border)] bg-[var(--cf-surface)] p-6 space-y-3">
              <FlaskConical className="h-5 w-5 text-[var(--cf-gold-text)]" />
              <h3 className="font-serif text-xl font-medium text-[var(--cf-text)]">
                Report & Experiment Lab
              </h3>
              <p className="text-xs leading-relaxed text-[var(--cf-text-secondary)]">
                Executive strategy dossiers and blind academic human and AI
                creativity benchmarking with CSV and JSON exports.
              </p>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-[var(--cf-border)] bg-[var(--cf-bg)]">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-6 text-xs text-[var(--cf-text-muted)]">
          <span>CollabForgeAI · Strategic Brand Collaboration Platform</span>
          <span>Browser-local session storage · Powered by Gemini API</span>
        </div>
      </footer>
    </div>
  );
}

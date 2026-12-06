import { ArrowRight, BookOpen, FlaskConical, Layers, ShieldAlert } from 'lucide-react';
import { BrandLogo } from './BrandLogo';

interface LandingViewProps {
  onStartWorkspace: () => void;
  onLoadSampleBrief: () => void;
  onOpenExperimentLab: () => void;
  hasExistingSession: boolean;
  onResumeSession: () => void;
}

export function LandingView({
  onStartWorkspace,
  onLoadSampleBrief,
  onOpenExperimentLab,
  hasExistingSession,
  onResumeSession,
}: LandingViewProps) {
  return (
    <div className="min-h-screen bg-[#101010] text-[#F3F0E9] flex flex-col">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="border-b border-[#2C2A27] bg-[#101010]/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-8 px-6 py-5">
          <div className="flex items-center gap-3 shrink-0">
            <BrandLogo size={28} />
            <span className="font-serif text-2xl font-semibold tracking-tight text-[#F3F0E9] whitespace-nowrap shrink-0">
              CollabForgeAI
            </span>
          </div>

          <nav
            aria-label="Primary landing navigation"
            className="hidden md:flex items-center gap-7 text-sm text-[#A09D96]"
          >
            <a
              href="#methodology"
              className="hover:text-[#F3F0E9] transition-colors whitespace-nowrap shrink-0"
            >
              Methodology
            </a>
            <a
              href="#evaluation"
              className="hover:text-[#F3F0E9] transition-colors whitespace-nowrap shrink-0"
            >
              Scoring Rubric
            </a>
            <a
              href="#architecture"
              className="hover:text-[#F3F0E9] transition-colors whitespace-nowrap shrink-0"
            >
              Studio & Lab
            </a>
            <button
              type="button"
              onClick={onOpenExperimentLab}
              className="hover:text-[#F3F0E9] transition-colors whitespace-nowrap shrink-0"
            >
              Experiment Lab
            </button>
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={hasExistingSession ? onResumeSession : onStartWorkspace}
              className="inline-flex items-center gap-2 border border-[#C6A66B] bg-[#C6A66B] px-5 py-2.5 text-xs font-semibold uppercase tracking-wider text-[#101010] transition-colors hover:bg-[#E4D4B5] whitespace-nowrap shrink-0"
            >
              {hasExistingSession ? 'Resume Session' : 'Start Discovery'}
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero Section */}
        <section className="mx-auto max-w-6xl px-6 pt-20 pb-16 border-b border-[#2C2A27]">
          <div className="grid gap-12 lg:grid-cols-12 items-stretch">
            <div className="lg:col-span-7 flex flex-col justify-between space-y-8">
              <div className="space-y-6">
                <p className="text-xs uppercase tracking-[0.2em] text-[#C6A66B]">
                  Strategic Brand Collaboration Intelligence
                </p>
                <h1
                  style={{ textWrap: 'balance' }}
                  className="font-serif text-5xl sm:text-6xl font-medium leading-[1.06] text-[#F3F0E9]"
                >
                  Extraordinary brands. Unexpected possibilities.
                </h1>
                <p className="max-w-2xl text-base leading-relaxed text-[#A09D96]">
                  CollabForgeAI is an evidence-based partnership ideation and
                  strategic evaluation consultancy platform. Grounded in live
                  market research, four structured creativity methodologies,
                  deterministic 18-subcriterion scoring, and adversarial
                  critique—every recommendation shows its evidence, assumptions,
                  and trade-offs.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-4 pt-2">
                <button
                  type="button"
                  onClick={onStartWorkspace}
                  className="inline-flex items-center gap-2.5 bg-[#C6A66B] px-6 py-3.5 text-sm font-semibold text-[#101010] transition-colors hover:bg-[#E4D4B5] whitespace-nowrap shrink-0"
                >
                  Begin Brand Discovery
                  <ArrowRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={onLoadSampleBrief}
                  className="inline-flex items-center gap-2 border border-[#2C2A27] bg-[#1B1B1B] px-5 py-3.5 text-sm font-medium text-[#E4D4B5] transition-colors hover:border-[#C6A66B] whitespace-nowrap shrink-0"
                >
                  Load Sample Brief (Aesop)
                </button>
                {hasExistingSession && (
                  <button
                    type="button"
                    onClick={onResumeSession}
                    className="inline-flex items-center gap-2 px-3 py-3.5 text-sm text-[#A09D96] underline underline-offset-4 hover:text-[#F3F0E9] whitespace-nowrap shrink-0"
                  >
                    Continue Saved Workspace
                  </button>
                )}
              </div>
            </div>

            {/* Right Architectural Summary Panel */}
            <div className="lg:col-span-5 border border-[#2C2A27] bg-[#1B1B1B] p-8 flex flex-col justify-between space-y-6">
              <div className="space-y-2 border-b border-[#2C2A27] pb-5">
                <span className="text-xs uppercase tracking-[0.16em] text-[#C6A66B]">
                  Non-Negotiable Epistemic Standard
                </span>
                <h2 className="font-serif text-2xl font-medium text-[#F3F0E9]">
                  Zero Fabricated Evidence. Deterministic Math.
                </h2>
              </div>

              <dl className="space-y-4 text-sm">
                <div className="flex items-baseline justify-between gap-4 border-b border-[#2C2A27]/70 pb-3">
                  <dt className="text-[#A09D96]">Grounded Research</dt>
                  <dd className="text-right font-medium text-[#F3F0E9]">
                    Live Google Search Citations
                  </dd>
                </div>
                <div className="flex items-baseline justify-between gap-4 border-b border-[#2C2A27]/70 pb-3">
                  <dt className="text-[#A09D96] whitespace-nowrap">Rubric Scale</dt>
                  <dd className="text-right font-mono tabular-nums text-[#E4D4B5] whitespace-nowrap">
                    6 Criteria · 18 Subcriteria
                  </dd>
                </div>
                <div className="flex items-baseline justify-between gap-4 border-b border-[#2C2A27]/70 pb-3">
                  <dt className="text-[#A09D96]">Missing Evidence Rule</dt>
                  <dd className="text-right font-medium text-[#F3F0E9]">
                    Never Converted to Zero
                  </dd>
                </div>
                <div className="flex items-baseline justify-between gap-4">
                  <dt className="text-[#A09D96]">Critical Challenge</dt>
                  <dd className="text-right font-medium text-[#F3F0E9]">
                    Separate Devil’s Advocate Pass
                  </dd>
                </div>
              </dl>

              <p className="text-xs leading-relaxed text-[#A09D96]">
                All generated partnerships are explicitly labeled as hypothetical
                strategic concepts requiring real-world commercial and consumer
                validation.
              </p>
            </div>
          </div>
        </section>

        {/* Methodology Section */}
        <section id="methodology" className="mx-auto max-w-6xl px-6 py-16 border-b border-[#2C2A27]">
          <div className="mb-10 max-w-2xl space-y-2">
            <span className="text-xs uppercase tracking-[0.18em] text-[#C6A66B]">
              Structured Creativity Engine
            </span>
            <h2 className="font-serif text-3xl font-medium text-[#F3F0E9]">
              Four Complementary Ideation Methodologies
            </h2>
          </div>

          <div className="grid gap-6 md:grid-cols-2">
            {[
              {
                num: '01.',
                title: 'Strategic Forced Association',
                desc: 'Identifies unexpected brands across distant industries with complementary assets, cultural values, or rituals—forging non-obvious yet commercially defensible connections.',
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
                className="border border-[#2C2A27] bg-[#1B1B1B] p-7 space-y-3"
              >
                <div className="flex items-baseline gap-3">
                  <span className="font-mono text-sm text-[#C6A66B]">{item.num}</span>
                  <h3 className="font-serif text-2xl font-medium text-[#F3F0E9]">
                    {item.title}
                  </h3>
                </div>
                <p className="text-sm leading-relaxed text-[#A09D96]">{item.desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Evaluation Architecture */}
        <section id="evaluation" className="mx-auto max-w-6xl px-6 py-16 border-b border-[#2C2A27]">
          <div className="grid gap-10 lg:grid-cols-12">
            <div className="lg:col-span-5 space-y-4">
              <span className="text-xs uppercase tracking-[0.18em] text-[#C6A66B]">
                Evidence-Based Evaluation
              </span>
              <h2 className="font-serif text-3xl font-medium text-[#F3F0E9]">
                Transparent Weighted Scoring & Confidence Separation
              </h2>
              <p className="text-sm leading-relaxed text-[#A09D96]">
                The AI never invents arbitrary overall percentages. It assigns
                anchor-calibrated ordinal ratings (0–4 or N/A) per subcriterion,
                classifies every claim as Source-supported, Inferred, Assumed, or
                Unknown, and delegates all numerical aggregation to deterministic
                application math.
              </p>
            </div>
            <div className="lg:col-span-7 border border-[#2C2A27] bg-[#1B1B1B] divide-y divide-[#2C2A27]">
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
                    <div className="text-sm font-medium text-[#F3F0E9]">{row.name}</div>
                    <div className="text-xs text-[#A09D96]">{row.detail}</div>
                  </div>
                  <div className="font-mono text-sm tabular-nums text-[#C6A66B]">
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
            <span className="text-xs uppercase tracking-[0.18em] text-[#C6A66B]">
              End-to-End Platform
            </span>
            <h2 className="font-serif text-3xl font-medium text-[#F3F0E9]">
              Seven Integrated Strategy & Research Modules
            </h2>
          </div>

          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            <div className="border border-[#2C2A27] bg-[#1B1B1B] p-6 space-y-3">
              <BookOpen className="h-5 w-5 text-[#C6A66B]" />
              <h3 className="font-serif text-xl font-medium text-[#F3F0E9]">
                Intelligence & Ideation
              </h3>
              <p className="text-xs leading-relaxed text-[#A09D96]">
                Progressive discovery, strategic contradiction detection, and
                Safe/Balanced/Bold portfolios plus human-authored ideas.
              </p>
            </div>
            <div className="border border-[#2C2A27] bg-[#1B1B1B] p-6 space-y-3">
              <ShieldAlert className="h-5 w-5 text-[#C6A66B]" />
              <h3 className="font-serif text-xl font-medium text-[#F3F0E9]">
                Evaluation & Devil’s Advocate
              </h3>
              <p className="text-xs leading-relaxed text-[#A09D96]">
                Radar diagnostics, custom criterion weights, side-by-side matrices,
                and adversarial critique of dilution and capability gaps.
              </p>
            </div>
            <div className="border border-[#2C2A27] bg-[#1B1B1B] p-6 space-y-3">
              <Layers className="h-5 w-5 text-[#C6A66B]" />
              <h3 className="font-serif text-xl font-medium text-[#F3F0E9]">
                Refinement & Concept Studio
              </h3>
              <p className="text-xs leading-relaxed text-[#A09D96]">
                Versioned before-and-after trade-off tracking, interactive Service
                Blueprints, and hypothetical GEO discovery plans.
              </p>
            </div>
            <div className="border border-[#2C2A27] bg-[#1B1B1B] p-6 space-y-3">
              <FlaskConical className="h-5 w-5 text-[#C6A66B]" />
              <h3 className="font-serif text-xl font-medium text-[#F3F0E9]">
                Report & Experiment Lab
              </h3>
              <p className="text-xs leading-relaxed text-[#A09D96]">
                Print-ready strategic consulting reports and blind human–AI
                creativity benchmarking with CSV and JSON exports.
              </p>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-[#2C2A27] bg-[#101010]">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-6 text-xs text-[#A09D96]">
          <span>CollabForgeAI · V1 Strategic Brand Collaboration Prototype</span>
          <span>Browser-local session storage · Powered by Gemini API</span>
        </div>
      </footer>
    </div>
  );
}

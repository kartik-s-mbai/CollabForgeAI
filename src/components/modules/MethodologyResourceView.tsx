import {
  ArrowRight,
  CheckCircle2,
  Compass,
  ShieldAlert,
  Sparkles,
  User,
  Users,
} from 'lucide-react';
import { IDEATION_MODE_METADATA, TECHNIQUE_METADATA } from '../../core/rubric';
import { CHANGELOG_RELEASES, PLATFORM_LABEL, PLATFORM_VERSION } from '../../core/version';
import { WorkflowStageHeader } from '../WorkflowChrome';

interface MethodologyResourceViewProps {
  onGoToDiscover: () => void;
  onGoToIdeate: () => void;
  onGoToScoringRubric: () => void;
}

const METHODOLOGY_CARDS = [
  {
    id: 'forced-association' as const,
    num: '01',
    summary:
      'Bridges distant categories by pairing shared brand ethos, rituals, or under-monetized capabilities.',
  },
  {
    id: 'conceptual-blending' as const,
    num: '02',
    summary:
      'Combines distinct R&D, material, spatial, or digital strengths so the joint offering outperforms either partner alone.',
  },
  {
    id: 'analogical-thinking' as const,
    num: '03',
    summary:
      'Imports proven retention, service, or distribution architectures from outside the focal brand’s category.',
  },
  {
    id: 'assumption-reversal' as const,
    num: '04',
    summary:
      'Identifies rigid category dogmas and reverses them selectively to unlock contrarian yet disciplined collaborations.',
  },
];

export function MethodologyResourceView({
  onGoToDiscover,
  onGoToIdeate,
  onGoToScoringRubric,
}: MethodologyResourceViewProps) {
  return (
    <div className="space-y-8">
      <WorkflowStageHeader
        stageLabel={`Resource · ${PLATFORM_LABEL} Architecture`}
        title="Methodology & V2.0 Changelog"
        description="How CollabForgeAI combines live Google Search grounding, flexible human-AI authorship, Partner Replacement & Creative Diversity checks, and adversarial evaluation without fabricating evidence."
        rightControls={
          <>
            <button
              type="button"
              onClick={onGoToScoringRubric}
              className="border border-[var(--cf-border)] bg-[var(--cf-surface)] px-4 py-2 text-xs text-[var(--cf-gold-soft-text)] hover:border-[var(--cf-gold)] transition-colors whitespace-nowrap"
            >
              View Scoring Rubric
            </button>
            <button
              type="button"
              onClick={onGoToIdeate}
              className="inline-flex items-center gap-2 bg-[var(--cf-gold)] px-4 py-2 text-xs font-semibold uppercase tracking-wider text-[var(--cf-gold-on-bg)] hover:bg-[var(--cf-gold-hover)] transition-colors whitespace-nowrap"
            >
              Open Ideate
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </>
        }
      />

      {/* Three Ideation Modes */}
      <section className="space-y-4">
        <div className="space-y-1">
          <h2 className="font-serif text-2xl font-medium text-[var(--cf-text)]">
            Three Equal-Standing Ideation Pathways
          </h2>
          <p className="text-xs text-[var(--cf-text-secondary)]">
            Human-authored, collaborative, and AI-generated concepts coexist in the same portfolio and undergo identical, origin-blind evaluation.
          </p>
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          {(['ai-led', 'human-led', 'collaborative'] as const).map((mode) => {
            const meta = IDEATION_MODE_METADATA[mode];
            const Icon =
              mode === 'ai-led' ? Sparkles : mode === 'human-led' ? User : Users;
            return (
              <div
                key={mode}
                className="border border-[var(--cf-border)] bg-[var(--cf-surface)] p-6 space-y-2.5"
              >
                <div className="flex items-center gap-2 text-xs uppercase tracking-wider font-semibold text-[var(--cf-gold-text)]">
                  <Icon className="h-3.5 w-3.5" />
                  {meta.label}
                </div>
                <p className="text-xs leading-relaxed text-[var(--cf-text-secondary)]">
                  {meta.description}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Four Structured Creativity Methodologies */}
      <section className="space-y-4 border-t border-[var(--cf-border)] pt-8">
        <div className="space-y-1">
          <h2 className="font-serif text-2xl font-medium text-[var(--cf-text)]">
            Four Structured Creativity Methodologies
          </h2>
          <p className="text-xs text-[var(--cf-text-secondary)]">
            Applied individually or dynamically blended by the Adaptive Engine across Safe, Balanced, and Bold tiers, verified by portfolio-level creative diversity checks.
          </p>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          {METHODOLOGY_CARDS.map((card) => {
            const meta = TECHNIQUE_METADATA[card.id];
            return (
              <div
                key={card.id}
                className="border border-[var(--cf-border)] bg-[var(--cf-surface)] p-6 space-y-2"
              >
                <div className="flex items-baseline gap-2.5">
                  <span className="font-mono text-xs text-[var(--cf-gold-text)]">
                    {card.num}.
                  </span>
                  <h3 className="font-serif text-xl font-medium text-[var(--cf-text)]">
                    {meta.label}
                  </h3>
                </div>
                <p className="text-xs leading-relaxed text-[var(--cf-gold-soft-text)]">
                  {meta.description}
                </p>
                <p className="text-xs leading-relaxed text-[var(--cf-text-secondary)]">
                  {card.summary}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Epistemic Safeguards */}
      <section className="grid gap-4 md:grid-cols-3 border-t border-[var(--cf-border)] pt-8">
        <div className="border border-[var(--cf-border)] bg-[var(--cf-surface)] p-5 space-y-2">
          <div className="flex items-center gap-2 text-xs uppercase tracking-wider font-semibold text-[var(--cf-gold-text)]">
            <Compass className="h-3.5 w-3.5" />
            Provenance & Demo Separation
          </div>
          <p className="text-xs leading-relaxed text-[var(--cf-text-secondary)]">
            User-supplied insights, saved demonstration fixtures, and live Google Search grounding URLs are strictly distinguished. Claims are labeled Source-supported, Inferred, Assumed, or Unknown.
          </p>
        </div>

        <div className="border border-[var(--cf-border)] bg-[var(--cf-surface)] p-5 space-y-2">
          <div className="flex items-center gap-2 text-xs uppercase tracking-wider font-semibold text-[var(--cf-gold-text)]">
            <ShieldAlert className="h-3.5 w-3.5" />
            Partner Replacement & Devil’s Advocate
          </div>
          <p className="text-xs leading-relaxed text-[var(--cf-text-secondary)]">
            Every concept tests whether either partner could be replaced by a generic alternative, and undergoes adversarial scrutiny for brand dilution, capability gaps, and unverified GEO claims.
          </p>
        </div>

        <div className="border border-[var(--cf-border)] bg-[var(--cf-surface)] p-5 space-y-2">
          <div className="flex items-center gap-2 text-xs uppercase tracking-wider font-semibold text-[var(--cf-gold-text)]">
            <CheckCircle2 className="h-3.5 w-3.5" />
            Comparability & Reassessment Guard
          </div>
          <p className="text-xs leading-relaxed text-[var(--cf-text-secondary)]">
            Manual edits and refinements preserve full snapshots, suppress misleading overall score deltas when rubric N/A coverage changes, and require reassessment before trusting stale scores.
          </p>
        </div>
      </section>

      {/* Changelog & Platform Release History */}
      <section className="space-y-4 border-t border-[var(--cf-border)] pt-8">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 className="font-serif text-2xl font-medium text-[var(--cf-text)]">
              Version History & Known Limitations
            </h2>
            <p className="text-xs text-[var(--cf-text-secondary)]">
              Current runtime specification: CollabForgeAI v{PLATFORM_VERSION}.
            </p>
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          {CHANGELOG_RELEASES.map((release) => (
            <div
              key={release.version}
              className="border border-[var(--cf-border)] bg-[var(--cf-surface)] p-5 space-y-2.5"
            >
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs font-semibold text-[var(--cf-gold-text)]">
                  {release.version}
                </span>
                <span className="text-xs font-medium text-[var(--cf-text)]">
                  · {release.title}
                </span>
              </div>
              <ul className="space-y-1.5 text-xs text-[var(--cf-text-secondary)]">
                {release.highlights.map((h, i) => (
                  <li key={i}>· {h}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] p-4 text-xs text-[var(--cf-text-secondary)] space-y-1">
          <div className="font-semibold text-[var(--cf-text)]">
            Known Academic Prototype Limitations
          </div>
          <p>
            Generated concepts, conditional feasibility notes, and GEO opportunities are hypothetical strategic analyses, never guaranteed market forecasts or measured AI visibility metrics. Saved Demonstration sessions illustrate the complete CollabForgeAI V2.0 workflow locally using synthetic/demonstration fixtures rather than live Google Search results.
          </p>
        </div>
      </section>

      <div className="flex justify-end gap-3 border-t border-[var(--cf-border)] pt-6">
        <button
          type="button"
          onClick={onGoToDiscover}
          className="border border-[var(--cf-border)] bg-[var(--cf-surface)] px-4 py-2.5 text-xs text-[var(--cf-gold-soft-text)] hover:border-[var(--cf-gold)] whitespace-nowrap"
        >
          Go to Discover
        </button>
        <button
          type="button"
          onClick={onGoToIdeate}
          className="inline-flex items-center gap-2 bg-[var(--cf-gold)] px-5 py-2.5 text-xs font-semibold uppercase tracking-wider text-[var(--cf-gold-on-bg)] hover:bg-[var(--cf-gold-hover)] whitespace-nowrap"
        >
          Continue to Ideate
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}

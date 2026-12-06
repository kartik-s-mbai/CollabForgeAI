import { ArrowRight, CheckCircle2, Compass, ShieldAlert, Sparkles, User, Users } from 'lucide-react';
import { IDEATION_MODE_METADATA, TECHNIQUE_METADATA } from '../../core/rubric';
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
        stageLabel="Resource · Epistemic & Creative Architecture"
        title="Methodology"
        description="How CollabForgeAI combines live web grounding, flexible human–AI authorship, structured creativity heuristics, and adversarial challenge without fabricating evidence."
        rightControls={
          <>
            <button
              type="button"
              onClick={onGoToScoringRubric}
              className="border border-[#2C2A27] bg-[#1B1B1B] px-4 py-2 text-xs text-[#E4D4B5] hover:border-[#C6A66B] transition-colors whitespace-nowrap"
            >
              View Scoring Rubric
            </button>
            <button
              type="button"
              onClick={onGoToIdeate}
              className="inline-flex items-center gap-2 bg-[#C6A66B] px-4 py-2 text-xs font-semibold uppercase tracking-wider text-[#101010] hover:bg-[#E4D4B5] transition-colors whitespace-nowrap"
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
          <h2 className="font-serif text-2xl font-medium text-[#F3F0E9]">
            Three Equal-Standing Ideation Pathways
          </h2>
          <p className="text-xs text-[#A09D96]">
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
                className="border border-[#2C2A27] bg-[#1B1B1B] p-6 space-y-2.5"
              >
                <div className="flex items-center gap-2 text-xs uppercase tracking-wider text-[#C6A66B]">
                  <Icon className="h-3.5 w-3.5" />
                  {meta.label}
                </div>
                <p className="text-xs leading-relaxed text-[#A09D96]">
                  {meta.description}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Four Structured Creativity Methodologies */}
      <section className="space-y-4 border-t border-[#2C2A27] pt-8">
        <div className="space-y-1">
          <h2 className="font-serif text-2xl font-medium text-[#F3F0E9]">
            Four Structured Creativity Methodologies
          </h2>
          <p className="text-xs text-[#A09D96]">
            Applied individually or dynamically blended by the Adaptive Engine across Safe, Balanced, and Bold tiers.
          </p>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          {METHODOLOGY_CARDS.map((card) => {
            const meta = TECHNIQUE_METADATA[card.id];
            return (
              <div
                key={card.id}
                className="border border-[#2C2A27] bg-[#1B1B1B] p-6 space-y-2"
              >
                <div className="flex items-baseline gap-2.5">
                  <span className="font-mono text-xs text-[#C6A66B]">{card.num}.</span>
                  <h3 className="font-serif text-xl font-medium text-[#F3F0E9]">
                    {meta.label}
                  </h3>
                </div>
                <p className="text-xs leading-relaxed text-[#E4D4B5]">
                  {meta.description}
                </p>
                <p className="text-xs leading-relaxed text-[#A09D96]">{card.summary}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Epistemic Safeguards */}
      <section className="grid gap-4 md:grid-cols-3 border-t border-[#2C2A27] pt-8">
        <div className="border border-[#2C2A27] bg-[#1B1B1B] p-5 space-y-2">
          <div className="flex items-center gap-2 text-xs uppercase tracking-wider text-[#C6A66B]">
            <Compass className="h-3.5 w-3.5" />
            Provenance Separation
          </div>
          <p className="text-xs leading-relaxed text-[#A09D96]">
            User-supplied insights, briefs, and links are always kept clearly distinct from independently retrieved Google Search sources. Every claim is tagged Source-supported, Inferred, Assumed, or Unknown.
          </p>
        </div>

        <div className="border border-[#2C2A27] bg-[#1B1B1B] p-5 space-y-2">
          <div className="flex items-center gap-2 text-xs uppercase tracking-wider text-[#C6A66B]">
            <ShieldAlert className="h-3.5 w-3.5" />
            Devil’s Advocate Pass
          </div>
          <p className="text-xs leading-relaxed text-[#A09D96]">
            A separate adversarial pass probes brand dilution, capability gaps (with licensing or pilot mitigations), consumer rejection, and unverified GEO claims.
          </p>
        </div>

        <div className="border border-[#2C2A27] bg-[#1B1B1B] p-5 space-y-2">
          <div className="flex items-center gap-2 text-xs uppercase tracking-wider text-[#C6A66B]">
            <CheckCircle2 className="h-3.5 w-3.5" />
            Version & Reassessment Guard
          </div>
          <p className="text-xs leading-relaxed text-[#A09D96]">
            Manual edits preserve full version snapshots and automatically mark prior evaluations as requiring reassessment so scores never masquerade as current.
          </p>
        </div>
      </section>

      <div className="flex justify-end gap-3 border-t border-[#2C2A27] pt-6">
        <button
          type="button"
          onClick={onGoToDiscover}
          className="border border-[#2C2A27] bg-[#141414] px-4 py-2.5 text-xs text-[#E4D4B5] hover:border-[#C6A66B] whitespace-nowrap"
        >
          Go to Discover
        </button>
        <button
          type="button"
          onClick={onGoToIdeate}
          className="inline-flex items-center gap-2 bg-[#C6A66B] px-5 py-2.5 text-xs font-semibold uppercase tracking-wider text-[#101010] hover:bg-[#E4D4B5] whitespace-nowrap"
        >
          Continue to Ideate
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}

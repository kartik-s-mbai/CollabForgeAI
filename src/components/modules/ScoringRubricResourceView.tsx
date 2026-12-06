import { useState } from 'react';
import { ArrowRight, ChevronDown, ChevronUp } from 'lucide-react';
import {
  EVALUATION_RUBRIC,
  RATING_LABELS,
  RUBRIC_VERSION,
} from '../../core/rubric';
import { WorkflowStageHeader } from '../WorkflowChrome';

interface ScoringRubricResourceViewProps {
  onGoToEvaluate: () => void;
  onGoToMethodology: () => void;
}

export function ScoringRubricResourceView({
  onGoToEvaluate,
  onGoToMethodology,
}: ScoringRubricResourceViewProps) {
  const [expanded, setExpanded] = useState<Record<string, boolean>>({
    brandCompatibility: true,
  });

  const toggle = (id: string) => {
    setExpanded((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <div className="space-y-8">
      <WorkflowStageHeader
        stageLabel={`Resource · Evidence-Based Rubric ${RUBRIC_VERSION}`}
        title="Scoring Rubric"
        description="Complete 6-criterion, 18-subcriterion ordinal rating specification. Numerical aggregation runs deterministically in application code, and missing evidence (N/A) is never converted to zero."
        rightControls={
          <>
            <button
              type="button"
              onClick={onGoToMethodology}
              className="border border-[#2C2A27] bg-[#1B1B1B] px-4 py-2 text-xs text-[#E4D4B5] hover:border-[#C6A66B] transition-colors whitespace-nowrap"
            >
              View Methodology
            </button>
            <button
              type="button"
              onClick={onGoToEvaluate}
              className="inline-flex items-center gap-2 bg-[#C6A66B] px-4 py-2 text-xs font-semibold uppercase tracking-wider text-[#101010] hover:bg-[#E4D4B5] transition-colors whitespace-nowrap"
            >
              Open Evaluate
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </>
        }
      />

      {/* Deterministic Formula & Ordinal Scale */}
      <section className="grid gap-4 md:grid-cols-2">
        <div className="border border-[#2C2A27] bg-[#1B1B1B] p-6 space-y-2.5">
          <div className="text-xs uppercase tracking-wider text-[#C6A66B]">
            Deterministic Calculation Formula
          </div>
          <div className="font-mono text-sm text-[#F3F0E9]">
            Criterion Score = (Sum of 3 Subcriteria ÷ 12) × 100
          </div>
          <p className="text-xs leading-relaxed text-[#A09D96]">
            Composite scores multiply each complete criterion score by its normalized weight (default 25 / 20 / 20 / 15 / 10 / 10%). If any weighted criterion has missing subcriteria (N/A), overall ranking stays marked Incomplete rather than guessing or silently redistributing weight.
          </p>
        </div>

        <div className="border border-[#2C2A27] bg-[#1B1B1B] p-6 space-y-2.5">
          <div className="text-xs uppercase tracking-wider text-[#C6A66B]">
            Anchor-Calibrated Ordinal Scale
          </div>
          <div className="grid grid-cols-3 gap-2 text-xs">
            {([0, 1, 2, 3, 4] as const).map((score) => (
              <div
                key={score}
                className="border border-[#2C2A27] bg-[#101010] px-2.5 py-1.5 font-mono"
              >
                <span className="text-[#C6A66B]">{score}</span> ·{' '}
                <span className="text-[#F3F0E9]">{RATING_LABELS[score]}</span>
              </div>
            ))}
            <div className="border border-[#2C2A27] bg-[#101010] px-2.5 py-1.5 font-mono">
              <span className="text-[#E4D4B5]">N/A</span> ·{' '}
              <span className="text-[#A09D96]">No Data</span>
            </div>
          </div>
          <p className="text-xs text-[#A09D96]">
            Confidence (High / Moderate / Low / Insufficient Evidence) is assessed separately from strategic score.
          </p>
        </div>
      </section>

      {/* Expandable 6 Criteria × 18 Subcriteria */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-serif text-2xl font-medium text-[#F3F0E9]">
            All 6 Criteria & 18 Subcriterion Anchors
          </h2>
          <button
            type="button"
            onClick={() => {
              const anyClosed = EVALUATION_RUBRIC.some((c) => !expanded[c.id]);
              const next: Record<string, boolean> = {};
              EVALUATION_RUBRIC.forEach((c) => {
                next[c.id] = anyClosed;
              });
              setExpanded(next);
            }}
            className="text-xs text-[#C6A66B] hover:underline"
          >
            Toggle All Criteria
          </button>
        </div>

        {EVALUATION_RUBRIC.map((crit, idx) => {
          const isOpen = Boolean(expanded[crit.id]);
          return (
            <div key={crit.id} className="border border-[#2C2A27] bg-[#1B1B1B]">
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() => toggle(crit.id)}
                className="w-full px-6 py-4 flex items-center justify-between gap-4 text-left hover:bg-[#232220]/60 transition-colors"
              >
                <div className="space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs text-[#C6A66B]">
                      0{idx + 1}.
                    </span>
                    <span className="font-serif text-xl font-medium text-[#F3F0E9]">
                      {crit.label}
                    </span>
                    <span className="text-xs font-mono tabular-nums text-[#E4D4B5]">
                      · Default Weight {crit.defaultWeight}%
                    </span>
                  </div>
                  <p className="text-xs text-[#A09D96]">{crit.description}</p>
                </div>
                {isOpen ? (
                  <ChevronUp className="h-4 w-4 text-[#A09D96] shrink-0" />
                ) : (
                  <ChevronDown className="h-4 w-4 text-[#A09D96] shrink-0" />
                )}
              </button>

              {isOpen && (
                <div className="border-t border-[#2C2A27] divide-y divide-[#2C2A27]">
                  {crit.subcriteria.map((sub, sIdx) => (
                    <div key={sub.id} className="p-5 space-y-3">
                      <div className="space-y-1">
                        <div className="text-xs font-mono text-[#C6A66B]">
                          Subcriterion {idx + 1}.{sIdx + 1}
                        </div>
                        <h3 className="text-sm font-medium text-[#F3F0E9]">
                          {sub.label}
                        </h3>
                        <p className="text-xs text-[#A09D96]">{sub.description}</p>
                      </div>

                      <div className="grid gap-2 md:grid-cols-2 lg:grid-cols-3 text-xs">
                        {(['4', '3', '2', '1', '0', 'NA'] as const).map((key) => (
                          <div
                            key={key}
                            className="border border-[#2C2A27] bg-[#101010] p-3 space-y-1"
                          >
                            <div className="font-mono text-[#C6A66B]">
                              {key === 'NA'
                                ? 'N/A — Insufficient Evidence'
                                : `${key} — ${RATING_LABELS[Number(key) as 0 | 1 | 2 | 3 | 4]}`}
                            </div>
                            <p className="text-[11px] leading-relaxed text-[#A09D96]">
                              {sub.anchors[key]}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </section>
    </div>
  );
}

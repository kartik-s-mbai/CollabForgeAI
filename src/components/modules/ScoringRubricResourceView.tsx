import { useState } from 'react';
import { ArrowRight, ChevronDown, ChevronUp } from 'lucide-react';
import {
  EVALUATION_RUBRIC,
  HUMAN_ACADEMIC_EVALUATION_RUBRIC,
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
        description="Complete 6-criterion, 18-subcriterion ordinal rating specification alongside the 4-criterion blind Academic Comparative Evaluation rubric used in Experiment Lab. Numerical aggregation runs deterministically in application code, and N/A is never converted to zero."
        rightControls={
          <>
            <button
              type="button"
              onClick={onGoToMethodology}
              className="border border-[var(--cf-border)] bg-[var(--cf-surface)] px-4 py-2 text-xs text-[var(--cf-gold-soft-text)] hover:border-[var(--cf-gold)] transition-colors whitespace-nowrap"
            >
              View Methodology
            </button>
            <button
              type="button"
              onClick={onGoToEvaluate}
              className="inline-flex items-center gap-2 bg-[var(--cf-gold)] px-4 py-2 text-xs font-semibold uppercase tracking-wider text-[var(--cf-gold-on-bg)] hover:bg-[var(--cf-gold-hover)] transition-colors whitespace-nowrap"
            >
              Open Evaluate
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </>
        }
      />

      {/* Deterministic Formula & Ordinal Scale */}
      <section className="grid gap-4 md:grid-cols-2">
        <div className="border border-[var(--cf-border)] bg-[var(--cf-surface)] p-6 space-y-2.5">
          <div className="text-xs uppercase tracking-wider font-semibold text-[var(--cf-gold-text)]">
            Deterministic Calculation Formula
          </div>
          <div className="font-mono text-sm text-[var(--cf-text)]">
            Criterion Score = (Sum of 3 Subcriteria ÷ 12) × 100
          </div>
          <p className="text-xs leading-relaxed text-[var(--cf-text-secondary)]">
            Composite scores multiply each complete criterion score by its normalized weight (default 25 / 20 / 20 / 15 / 10 / 10%). If any weighted criterion has missing subcriteria (N/A), overall ranking stays marked Provisional: Incomplete Assessment rather than guessing or silently redistributing weight.
          </p>
        </div>

        <div className="border border-[var(--cf-border)] bg-[var(--cf-surface)] p-6 space-y-2.5">
          <div className="text-xs uppercase tracking-wider font-semibold text-[var(--cf-gold-text)]">
            Anchor-Calibrated Ordinal Scale
          </div>
          <div className="grid grid-cols-3 gap-2 text-xs">
            {([0, 1, 2, 3, 4] as const).map((score) => (
              <div
                key={score}
                className="border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] px-2.5 py-1.5 font-mono"
              >
                <span className="text-[var(--cf-gold-text)]">{score}</span> ·{' '}
                <span className="text-[var(--cf-text)]">{RATING_LABELS[score]}</span>
              </div>
            ))}
            <div className="border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] px-2.5 py-1.5 font-mono">
              <span className="text-[var(--cf-gold-soft-text)]">N/A</span> ·{' '}
              <span className="text-[var(--cf-text-muted)]">No Data</span>
            </div>
          </div>
          <p className="text-xs text-[var(--cf-text-secondary)]">
            Confidence (High / Moderate / Low / Insufficient Evidence) is assessed separately from strategic score.
          </p>
        </div>
      </section>

      {/* Expandable 6 Criteria × 18 Subcriteria */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-serif text-2xl font-medium text-[var(--cf-text)]">
            All 6 Strategic Criteria & 18 Subcriterion Anchors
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
            className="text-xs text-[var(--cf-gold-text)] hover:underline"
          >
            Toggle All Criteria
          </button>
        </div>

        {EVALUATION_RUBRIC.map((crit, idx) => {
          const isOpen = Boolean(expanded[crit.id]);
          return (
            <div key={crit.id} className="border border-[var(--cf-border)] bg-[var(--cf-surface)]">
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() => toggle(crit.id)}
                className="w-full px-6 py-4 flex items-center justify-between gap-4 text-left hover:bg-[var(--cf-surface-subtle)] transition-colors"
              >
                <div className="space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs text-[var(--cf-gold-text)]">
                      0{idx + 1}.
                    </span>
                    <span className="font-serif text-xl font-medium text-[var(--cf-text)]">
                      {crit.label}
                    </span>
                    <span className="text-xs font-mono tabular-nums text-[var(--cf-gold-soft-text)]">
                      · Default Weight {crit.defaultWeight}%
                    </span>
                  </div>
                  <p className="text-xs text-[var(--cf-text-secondary)]">{crit.description}</p>
                </div>
                {isOpen ? (
                  <ChevronUp className="h-4 w-4 text-[var(--cf-text-muted)] shrink-0" />
                ) : (
                  <ChevronDown className="h-4 w-4 text-[var(--cf-text-muted)] shrink-0" />
                )}
              </button>

              {isOpen && (
                <div className="border-t border-[var(--cf-border)] divide-y divide-[var(--cf-border)]">
                  {crit.subcriteria.map((sub, sIdx) => (
                    <div key={sub.id} className="p-5 space-y-3">
                      <div className="space-y-1">
                        <div className="text-xs font-mono text-[var(--cf-gold-text)]">
                          Subcriterion {idx + 1}.{sIdx + 1}
                        </div>
                        <h3 className="text-sm font-medium text-[var(--cf-text)]">
                          {sub.label}
                        </h3>
                        <p className="text-xs text-[var(--cf-text-secondary)]">{sub.description}</p>
                      </div>

                      <div className="grid gap-2 md:grid-cols-2 lg:grid-cols-3 text-xs">
                        {(['4', '3', '2', '1', '0', 'NA'] as const).map((key) => (
                          <div
                            key={key}
                            className="border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] p-3 space-y-1"
                          >
                            <div className="font-mono text-[var(--cf-gold-text)] font-semibold">
                              {key === 'NA'
                                ? 'N/A: Insufficient Evidence'
                                : `${key}: ${RATING_LABELS[Number(key) as 0 | 1 | 2 | 3 | 4]}`}
                            </div>
                            <p className="text-[11px] leading-relaxed text-[var(--cf-text-secondary)]">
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

      {/* Distinct 4-Criterion Blind Human Academic Rubric */}
      <section className="space-y-4 border-t border-[var(--cf-border)] pt-6">
        <div className="space-y-1">
          <h2 className="font-serif text-2xl font-medium text-[var(--cf-text)]">
            Experiment Lab: 4-Criterion Blind Academic Evaluation Rubric
          </h2>
          <p className="text-xs text-[var(--cf-text-secondary)]">
            Used exclusively by blind human evaluators in Experiment Lab to benchmark Human-Led, Collaborative, and AI-Led ideation runs without conflating scores with the 6-criterion strategic rubric above.
          </p>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          {HUMAN_ACADEMIC_EVALUATION_RUBRIC.map((item, i) => (
            <div
              key={item.id}
              className="border border-[var(--cf-border)] bg-[var(--cf-surface)] p-5 space-y-2 text-xs"
            >
              <div className="font-mono text-[var(--cf-gold-text)] font-semibold">
                0{i + 1}. {item.label} (0 to 4 or N/A)
              </div>
              <p className="text-[var(--cf-text)]">{item.description}</p>
              <div className="text-[11px] text-[var(--cf-text-secondary)] space-y-1 pt-1">
                <div>· 4: {item.anchors['4']}</div>
                <div>· 2: {item.anchors['2']}</div>
                <div>· 0: {item.anchors['0']}</div>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

export const PLATFORM_VERSION = '2.2.0';
export const PLATFORM_LABEL = 'CollabForgeAI';
export const PROTOTYPE_EXPERIMENT_TAG = 'CollabForgeAI-V2.2';

export interface ChangelogRelease {
  version: string;
  title: string;
  highlights: string[];
}

export const CHANGELOG_RELEASES: ChangelogRelease[] = [
  {
    version: 'V2.2.0',
    title: 'Authentic Brand Logos, Progressive Disclosure & Concise Executive Presentation',
    highlights: [
      'Free, zero-subscription authentic brand logo retrieval proxy with neutral Light/Dark containers, side-by-side pairing (×), non-endorsement notice, and graceful monogram fallbacks.',
      'Three-level progressive information hierarchy (Headline -> 10 to 20 word individually expandable findings -> collapsed supporting evidence, citations, contradictions, and assumptions).',
      'Redesigned collaboration cards with single primary CTA, 8 structured detail accordions, and interactive Side-by-Side Comparison view.',
      'Streamlined Discover, Evaluate, Devil’s Advocate, Refine, Prototype, and Report layouts with bumped prompt versions enforcing concise executive prose.',
    ],
  },
  {
    version: 'V2.1.0',
    title: 'Source Quality, Evidence Credibility, Blind Rating Packs & Experimental Rigor',
    highlights: [
      'Conservative 7-category source classification and 6-factor claim-level evidence quality assessment across Brand Discovery, Ideate, Evaluate, Devil’s Advocate, and Report.',
      'Evidence-quality guardrail preventing Strong (3) or Exceptional (4) ratings when evidence is Weak, Insufficient, or uncorroborated.',
      'Cross-browser Anonymized Rating Packs: organizer pack/mapping export, standalone blind reviewer scoring mode, and descriptive dispersion merge with IRR/inference caveats.',
      'Sequential Repeated Experimental Runs (x1, x3, x5) with multi-call confirmation, immediate per-run logging, mismatch warnings, and Standardized Experimental Brief management.',
      'Transparent Originality & Precedent Check per concept, pre-action API call count notices, opt-in Demo fallback on quota limits, and clean typographic polish.',
    ],
  },
  {
    version: 'V2.0.0',
    title: 'Consolidated Intelligence, Theme System, Refinement Controls & Experiment Upgrades',
    highlights: [
      'Light theme default (#F6F5F1 / #FFFFFF / #242424) with persistent Light & Dark mode switcher optimized for classroom projection and bright rooms.',
      'Partner Replacement Check, Creative Diversity portfolio checks, brief alignment & timeline conflict detection, and expandable creativity technique attribution.',
      'Conditional Feasibility, Strategic Validation Plan (assumptions + low-cost tests + recommended non-standard thresholds), and strict Engagement Funnel separation in Evaluate.',
      'Redesigned Refine workflow with Auto-Refine, Guided Refinement, and Manual Revision; programmatic Optimize / Reimagine / Strategic Pivot scopes with branching and comparability checks.',
      'Saved Demonstration Session loader with prominent non-live provenance labeling, simplified summary-first cards with Undo delete, and live elapsed-time loading telemetry.',
      'Experiment Lab upgrades: 4 distinct academic evaluation criteria (Originality, Practicality, Integrative Depth, Relevance to Brief), multi-evaluator rating JSON export/import, scope tagging, and duration/error logging.',
    ],
  },
  {
    version: 'V1.0.0 to V1.2.0',
    title: 'Grounded Research, Flexible Ideation & Evaluation Transparency',
    highlights: [
      'Two-stage Google Search grounding + deterministic 18-subcriterion scoring math where N/A never converts to zero.',
      'AI-Led, Human-Led, and Collaborative ideation pathways with origin-blind auditing and Service Blueprint prototyping.',
      'Provisional vs. complete assessment reporting and targeted single-criterion reassessment.',
    ],
  },
];
